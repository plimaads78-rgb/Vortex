"""Serviço do Vortex: liga o gerenciador à interface, à extensão e ao Windows."""
import itertools
import json
import re
import secrets
import threading
import time
import uuid
from collections import deque
from pathlib import Path

from . import VERSION, engine_update, winapi
from . import naming, telegram, thumbs, tor
from .log import get_logger
from .updater import Updater
from .config import PRIVATE
from .http_engine import DownloadError, name_from_url
from .models import STATUS_LABELS
from .utils import category_for, file_ext, sanitize_filename
from .video_engine import (AUDIO_CONTAINERS, VIDEO_CONTAINERS, build_qualities, find_deno, find_ffmpeg, host_of,
                           is_supported, page_formats, probe, remember_cookies, ytdlp_version)

MEDIA_EXT = {"m3u8", "mpd", "mp4", "webm", "mkv", "mov", "m4v", "mp3", "m4a", "ogg", "opus", "flac", "wav"}


log = get_logger("servico")


def _num(v, lo: float, hi: float) -> float:
    """Número vindo da extensão/página, limitado (texto, NaN, infinito e absurdos viram o mínimo)."""
    try:
        f = float(v or 0)
    except (TypeError, ValueError, OverflowError):
        return lo
    if f != f or f in (float("inf"), float("-inf")):
        return lo
    return max(lo, min(hi, f))


def changelog_all() -> list[dict]:
    """Todas as versões do CHANGELOG.md (a mais nova primeiro): versão, data e o que mudou."""
    from .utils import resource_path
    try:
        text = resource_path("CHANGELOG.md").read_text(encoding="utf-8")
    except OSError:
        return []
    out, cur = [], None
    for line in text.splitlines():
        if line.startswith("## "):
            head = line[3:].strip()
            version, _, date = head.partition("—")
            cur = {"version": version.strip(), "date": date.strip(), "lines": []}
            out.append(cur)
        elif cur is not None:
            cur["lines"].append(line)
    return [{"version": v["version"], "date": v["date"], "notes": "\n".join(v["lines"]).strip()} for v in out]


def changelog_for(version: str) -> str:
    """Trecho do CHANGELOG.md da versão (mostrado depois de uma atualização)."""
    return next((v["notes"] for v in changelog_all() if v["version"] == version), "")


IMAGE_EXT = {"jpg", "jpeg", "png", "gif", "webp", "avif", "bmp", "svg", "jfif", "heic"}


def _looks_like_image(url: str) -> bool:
    low = url.lower()
    return (file_ext(name_from_url(url)) in IMAGE_EXT or bool(re.search(r"[?&](format|fm)=(jpe?g|png|webp|gif|avif)", low))
            or any(h in low for h in ("pbs.twimg.com/media", "cdninstagram.com", "fbcdn.net", "/images/", "/img/")))


def _looks_like_page_only(url: str) -> bool:
    """Frames que são só a casca de um player (sem vídeo próprio para o extrator genérico)."""
    low = url.lower()
    return "youtube.googleapis.com/embed" in low or low.rstrip("/").endswith(("blogger.com", "about:blank"))


# palavras do Instagram que aparecem no lugar do código do post e não são posts (/reels/audio/ID/, /p/explore/...)
_IG_WORDS = r"(?:audio|audios|explore|tagged|saved|stories|highlights|reels?|p|tv|accounts|direct)"
_IG_NOT_POST = re.compile(r"https?://(?:www\.)?instagram\.com/(?:[^/?#]+/)?(?:p|reels?|tv)/" + _IG_WORDS + r"(?:[/?#]|$)", re.I)

class VortexService:
    def __init__(self, settings, manager):
        self.settings = settings
        self.manager = manager
        self._probe_jobs: dict = {}            # análises pedidas pela extensão (pré-análise e respostas em partes)
        self._probe_lock = threading.Lock()
        self.events = deque(maxlen=300)
        self._event_ids = itertools.count(1)
        self._lock = threading.Lock()
        self.pair_requests: dict[str, dict] = {}
        self.ui_focused = False
        self.on_show_main = None          # callables definidos pelo app de desktop
        self.on_show_mini = None
        self.on_quit = None
        self.on_toast = None              # notificação própria do Vortex (cartão de 1,5 s + som)
        self.on_notice = None             # avisos sem download por trás: link copiado, imagem baixada…
        self._last_clip = ""
        self._hints: dict[str, tuple[float, dict]] = {}   # imagens clicadas com o botão direito no navegador
        self._offered: dict[str, float] = {}               # links já oferecidos (não repetir o aviso)
        self._clip_ignore: dict[str, float] = {}           # copiados pelo próprio Vortex
        self.extensions_seen: dict[str, dict] = {}         # navegador -> versão e permissões da extensão
        self._quiet: set[str] = set()                      # downloads que não avisam ao começar (imagens copiadas)
        self.media_base = ""              # http://127.0.0.1:<porta> — vídeos, áudios e miniaturas para a interface
        self.media_key = secrets.token_urlsafe(18)
        self.updated_from = ""            # preenchido quando o Vortex acabou de ser atualizado
        self.fresh_install = False        # aberto pelo instalador numa instalação nova (mostra o assistente)
        self.updater = Updater(settings, on_event=self._update_event)
        self.startup_intent = None        # ex.: abrir "Onde usar o Vortex" (atalho do Tor Browser)
        manager.on_event = self._manager_event

    # ------------------------------------------------------------ eventos
    def push(self, kind: str, data: dict | None = None):
        with self._lock:
            self.events.append({"id": next(self._event_ids), "kind": kind, "data": data or {}})

    def events_since(self, last_id: int) -> list:
        with self._lock:
            return [e for e in self.events if e["id"] > last_id]

    def _manager_event(self, kind: str, payload):
        if kind in ("started", "completed", "error", "added"):
            self.push(kind, {"id": payload.id, "name": payload.display_name, "error": payload.error,
                             "code": payload.error_code})
            quiet = kind == "started" and payload.id in self._quiet
            if kind == "started" and self.settings.get("show_mini_window") and not self.ui_focused and not quiet:
                self._call(self.on_show_mini)
            if kind in ("started", "completed", "error") and not quiet:
                self._call(self.on_toast, kind, self.item_view(payload))
        elif kind == "queue_done":
            self.push("queue_done", {"action": payload})
            if payload == "exit":
                self._call(self.on_quit)

    def show_request(self, data: dict | None = None):
        """Outra cópia do Vortex (ou um atalho) pediu para mostrar a janela, talvez com uma ação."""
        if data and data.get("open") == "browsers":
            self.push("open_browsers", {"focus": str(data.get("focus") or "")})
        self._call(self.on_show_main)

    def _update_event(self, kind: str, data: dict):
        if kind == "update_quit":
            self._call(self.on_quit)
        else:
            self.push(kind, data)

    def media_path(self, item_id: str, kind: str) -> str:
        item = self.manager.get(item_id)
        if not item:
            return ""
        if kind == "thumb":
            p = thumbs.path_for(item_id)
            return str(p) if p.exists() else ""
        if item.status == "completed" and item.save_path and Path(item.save_path).exists():
            return item.save_path
        return ""

    def _thumb_url(self, item) -> str:
        if item.thumb_local and self.media_base:
            return f"{self.media_base}/thumb/{item.id}?k={self.media_key}"
        return item.thumbnail or ""

    @staticmethod
    def _call(fn, *args):
        if fn:
            try:
                fn(*args)
            except Exception:  # noqa: BLE001
                pass

    # ------------------------------------------------------------ estado para a interface
    def item_view(self, item) -> dict:
        media = (f"{self.media_base}/media/{item.id}?k={self.media_key}"
                 if self.media_base and item.status == "completed" and item.save_path else "")
        return {
            "media": media, "started": item.started_at, "pageTitle": item.page_title, "convert": item.convert,
            "id": item.id, "name": item.display_name, "url": item.url, "kind": item.kind,
            "status": item.status, "statusLabel": STATUS_LABELS.get(item.status, item.status),
            "total": item.total, "downloaded": item.downloaded, "progress": item.progress,
            "speed": item.speed, "eta": item.eta, "category": item.category, "site": item.site,
            "thumbnail": self._thumb_url(item), "created": item.created_at, "completed": item.completed_at,
            "scheduled": item.scheduled_at, "error": item.error, "errorCode": item.error_code,
            "path": item.save_path, "quality": item.video_quality, "container": item.container,
            "connections": item.connections, "detail": item.detail, "page": item.page_url or item.referer,
            "refreshPending": item.refresh_pending, "uploader": item.uploader, "duration": item.duration,
            "segments": item.segment_view() if item.status == "downloading" and item.kind == "http" else [],
        }

    def state(self, last_event: int = 0, known_sig: str = "") -> dict:
        items = list(self.manager.items)
        active = [i for i in items if i.status == "downloading"]
        views = [self.item_view(i) for i in items]
        pos = 0
        for v in views:
            if v["status"] in ("queued", "paused"):
                pos += 1
                v["queuePos"] = pos
        # A interface só recebe (e só redesenha) a lista quando algo mudou de fato.
        sig = format(hash(json.dumps(views, sort_keys=True, default=str)) & 0xFFFFFFFFFFFF, "x")
        return {
            "sig": sig,
            "items": None if known_sig and known_sig == sig else views,
            "events": self.events_since(int(last_event or 0)),
            "stats": {
                "speed": sum(i.speed for i in active),
                "active": len(active),
                "queued": sum(1 for i in items if i.status in ("queued", "paused")),
                "completed": sum(1 for i in items if i.status == "completed"),
            },
            "limit": {"enabled": bool(self.settings.get("speed_limit_enabled")),
                      "kbps": int(self.settings.get("speed_limit_kbps") or 0)},
            "game": self.manager.game_paused,
            "schedule": {"enabled": bool(self.settings.get("schedule_enabled")),
                         "inside": self.manager.in_window()},
            "folder": self.settings.get("download_dir"),
            "engine": engine_update.status(),
            "update": dict(self.updater.state) if self.updater.state.get("stage") != "idle" else None,
        }

    def info(self) -> dict:
        return {"version": VERSION, "ytdlp": ytdlp_version(), "ffmpeg": bool(find_ffmpeg(self.settings)),
                "deno": bool(find_deno()), "categories": list(self.settings.get("categories").keys()) + [PRIVATE],
                "firstRun": not self.settings.get("first_run_done") or self.fresh_install,
                "updatedFrom": self.updated_from, "changelog": changelog_for(VERSION) if self.updated_from else "",
                "intent": self.startup_intent, "browsersAsked": bool(self.settings.get("browsers_asked"))}

    # ------------------------------------------------------------ análise de links
    def probe(self, url: str, candidates: list | None = None, page: str = "", page_title: str = "",
              proxy: str = "") -> dict:
        url = (url or "").strip()
        tg_ref = telegram.parse_link(url)
        if tg_ref and telegram.service().logged():
            info = telegram.service().info(tg_ref)
            if not info.get("ok"):
                return {"ok": False, "code": info.get("code", "telegram"), "error": info.get("error")}
            return {"ok": True, "kind": "file", "telegram": True, "url": url, "title": info["filename"],
                    "size": info["size"], "site": "Telegram", "pageTitle": info["chat"], "page": url}
        if not url.lower().startswith(("http://", "https://")):
            return {"ok": False, "code": "invalid", "error": "Informe um link começando com http:// ou https://"}
        cands = []
        for c in candidates or []:
            if isinstance(c, dict) and str(c.get("url") or "").lower().startswith(("http://", "https://")):
                cands.append(c)
            elif isinstance(c, str) and c.lower().startswith(("http://", "https://")):
                cands.append({"url": c, "type": "video"})
        # Ordem: post do feed → a própria página → frames de players conhecidos (ex.: Blogger) →
        # o frame do player (extrator genérico) → mídias capturadas pela extensão.
        attempts: list[str] = []

        def want(u):
            # /reels/audio/ID/ e afins não são posts (a extensão antiga mandava "reel/audio" como se fosse um)
            if u and u not in attempts and not _IG_NOT_POST.match(u):
                attempts.append(u)
        for c in cands:
            if c.get("type") == "post" and is_supported(c["url"]):
                want(c["url"])
        if is_supported(url):
            want(url)
        for c in cands:
            if c.get("type") == "frame" and is_supported(c["url"]):
                want(c["url"])
        for c in cands:
            if c.get("type") == "frame" and c.get("own") and not _looks_like_page_only(c["url"]):
                want(c["url"])
        for c in cands:
            if c.get("type") in ("stream", "video", "audio"):
                want(c["url"])
        if not attempts and not cands:
            ext = file_ext(name_from_url(url))
            if ext and ext not in ("html", "htm", "php", "asp", "aspx") and ext not in MEDIA_EXT:
                return self._file_result(url, page_title=page_title)
            want(url)  # tenta o extrator genérico (players embutidos em blogs etc.)
        last_error = None
        for attempt in attempts:
            try:
                tor.check(proxy)
                info = probe(attempt, self.settings, proxy=proxy)
            except DownloadError as e:
                last_error = e
                log.info("análise falhou em %s: %s", attempt, e)
                continue
            info = dict(info)
            info["ok"] = True
            info["source"] = attempt
            info["page"] = page or url
            info["pageTitle"] = page_title
            info["choice"] = self.manager.video_choice(page or url)
            dup = self.manager.find_duplicate(info.get("url") or attempt, info.get("id") or "")
            if dup:
                info["duplicate"] = {"id": dup.id, "name": dup.display_name, "when": dup.completed_at,
                                     "path": dup.save_path}
            return info
        # Último recurso: um arquivo de vídeo/áudio de verdade capturado pela extensão — nunca uma página.
        files = [c for c in cands if c.get("type") in ("video", "audio")
                 and not str(c.get("mime") or "").lower().startswith(("text/", "application/json"))]
        if files:
            best = max(files, key=lambda c: c.get("size") or 0)
            return self._file_result(best["url"], size=best.get("size") or 0, page_title=page_title, page=page)
        code = getattr(last_error, "code", "generic") if last_error else "novideo"
        return {"ok": False, "code": code, "error": str(last_error) if last_error else
                "Nenhum vídeo foi encontrado nesta página."}

    _YT_ID = re.compile(r"[A-Za-z0-9_-]{11}")
    _IG_POST = re.compile(r"https://www\.instagram\.com/(?:p|reel|tv)/(?!" + _IG_WORDS + r"/)[A-Za-z0-9_-]{1,64}/", re.I)

    def quick_probe(self, data: dict) -> dict | None:
        """Painel na hora, com os dados que a extensão leu na própria página: YouTube (dados do player) e Instagram
        (versões do vídeo e manifesto DASH). Não espera a análise do yt-dlp — o download continua pelo yt-dlp.
        None quando os dados não servem (ao vivo, protegido, sem qualidades): aí vale a análise completa."""
        q = data.get("quick")
        if not isinstance(q, dict) or q.get("live") or q.get("drm"):
            return None
        site, vid = str(q.get("site") or ""), str(q.get("id") or "")[:120]
        if site == "YouTube" and self._YT_ID.fullmatch(vid):
            url = f"https://www.youtube.com/watch?v={vid}"
        elif site == "Instagram" and self._IG_POST.fullmatch(str(q.get("url") or "")) and re.fullmatch(r"ig:\d{1,30}", vid):
            url = str(q["url"])
        else:
            return None
        duration = _num(q.get("duration"), 0, 30 * 86400)
        has_ffmpeg = bool(find_ffmpeg(self.settings))
        qualities = build_qualities(page_formats(q.get("formats")), duration, has_ffmpeg)
        if not [x for x in qualities if x["id"] not in ("best", "audio")]:
            return None
        page = str(data.get("page") or url)
        thumb = str(q.get("thumbnail") or "")
        res = {"ok": True, "kind": "video", "quick": True, "url": url, "source": url, "id": vid, "site": site,
               "title": str(q.get("title") or "")[:300], "uploader": str(q.get("uploader") or "")[:200],
               "thumbnail": thumb[:4096] if thumb.startswith("https://") else "", "duration": duration,
               "qualities": qualities, "video_containers": VIDEO_CONTAINERS, "audio_containers": AUDIO_CONTAINERS,
               "ffmpeg": has_ffmpeg, "page": page, "pageTitle": str(data.get("title") or "")[:300],
               "choice": self.manager.video_choice(page)}
        # Instagram: as mídias de um carrossel têm o mesmo link (o do post); só o número da mídia identifica cada uma
        dup = self.manager.find_duplicate("" if site == "Instagram" else url, vid)
        if dup:
            res["duplicate"] = {"id": dup.id, "name": dup.display_name, "when": dup.completed_at, "path": dup.save_path}
        return res

    def _categories(self) -> list:
        return list(self.settings.get("categories").keys()) + [PRIVATE]

    def _file_result(self, url: str, size: int = 0, page_title: str = "", page: str = "") -> dict:
        name = sanitize_filename(naming.for_direct_file(name_from_url(url), page_title), fallback="download")
        dup = self.manager.find_duplicate(url)
        res = {"ok": True, "kind": "file", "url": url, "title": name, "size": size, "pageTitle": page_title,
               "page": page, "category": category_for(name, self.settings.get("categories")),
               "site": host_of(page or url)}
        if dup:
            res["duplicate"] = {"id": dup.id, "name": dup.display_name, "when": dup.completed_at,
                                "path": dup.save_path}
        return res

    # ------------------------------------------------------------ adicionar
    def add(self, data: dict, from_browser: bool = False) -> dict:
        if from_browser:
            refreshed = self.manager.try_refresh(data)
            if refreshed:
                self.push("refreshed", {"id": refreshed.id, "name": refreshed.display_name})
                return {"id": refreshed.id, "refreshed": True}
        entries = data.get("entries") or []
        quality = str(data.get("quality") or "")
        container = str(data.get("container") or "")
        category = str(data.get("category") or "")
        save_dir = str(data.get("folder") or "")
        if data.get("remember"):
            self.manager.remember(quality, container, folder=save_dir or category)
        if data.get("alwaysBest") is not None:
            self.settings.set("always_best", bool(data.get("alwaysBest")))
        if data.get("ask") is not None:
            self.settings.set("ask_video_options", bool(data.get("ask")))
        tg_res = self._add_telegram(data)
        if tg_res is not None:
            return tg_res
        if isinstance(data.get("groups"), list):
            return self._add_post_groups(data)
        if isinstance(data.get("batch"), list):
            return self._add_post_media(data)
        mode = data.get("mode") if data.get("mode") in ("video", "http") else "auto"
        common = dict(kind=mode, quality=quality, container=container, category=category, save_dir=save_dir,
                      referer=str(data.get("referer") or (data.get("page") if mode == "http" else "") or ""),
                      cookies=str(data.get("cookies") or ""),
                      user_agent=str(data.get("userAgent") or ""), start_now=data.get("startNow", True) is not False,
                      scheduled_at=float(data.get("scheduledAt") or 0),
                      connections=int(data.get("connections") or 0) or None)
        if entries:
            ids = []
            for e in entries[:300]:
                item = self.manager.add(str(e.get("url")), meta={"title": e.get("title"), "thumbnail": e.get("thumbnail"),
                                                                 "id": e.get("id"), "duration": e.get("duration")},
                                        proxy=tor.proxy_for(data, str(e.get("url") or ""), self.settings),
                                        **{**common, "kind": "video"})
                ids.append(item.id)
            return {"ids": ids}
        meta = dict(data.get("meta") or {})
        meta.pop("preinfo", None)    # formatos lidos na página só entram pelas mídias de post (validados lá)
        meta.setdefault("page_url", str(data.get("page") or data.get("referer") or ""))
        item = self.manager.add(str(data.get("url")), filename=str(data.get("filename") or ""), meta=meta,
                                convert=str(data.get("convert") or ""),
                                proxy=tor.proxy_for(data, str(data.get("url") or ""), self.settings), **common)
        return {"id": item.id}

    def _add_post_media(self, data: dict) -> dict:
        """Mídias de um post de rede social (imagem, carrossel, story), escolhidas no botão ou no painel de lote.

        Imagens e vídeos diretos são baixados pelo motor HTTP com o nome "@autor - resumo (2 de 5).jpg"; vídeos que
        precisam do yt-dlp (ex.: X) vão pelo motor de vídeo. O que já foi baixado não baixa de novo (Configurações ›
        Redes sociais), a não ser que o item venha marcado com "force"."""
        post = {k: str(v or "")[:5000] for k, v in dict(data.get("post") or {}).items()
                if k in ("url", "author", "authorName", "text", "id", "title", "pageTitle", "kind")}
        post_url = post.get("url") or str(data.get("page") or data.get("url") or "")
        post["url"] = post_url
        entries = [e for e in data.get("batch") or [] if isinstance(e, dict)][:200]
        keys = [str(e.get("key") or "")[:200] for e in entries]
        skip = bool(self.settings.get("social_skip_dupes", True))
        done = set(self.manager.downloaded_keys(keys)) if skip else set()
        ids, skipped = [], 0
        for e, key in zip(entries, keys):
            url = str(e.get("url") or "").strip()
            if not url.lower().startswith(("http://", "https://")) or len(url) > 8192:
                continue
            if key and key in done and not e.get("force"):
                skipped += 1
                continue
            try:
                index, total = max(1, int(e.get("index") or 1)), max(1, int(e.get("total") or 1))
            except (TypeError, ValueError):
                index, total = 1, 1
            via = "video" if e.get("via") == "video" else "http"
            is_video = e.get("type") == "video"
            meta = {"page_url": post_url, "thumbnail": str(e.get("thumb") or "")[:4096], "id": key,
                    "caption": post.get("text", ""), "uploader": post.get("author", ""),
                    "page_title": post.get("pageTitle", "")[:300]}
            pre = self._post_preinfo(e, key, post_url) if is_video and via == "video" else None
            filename = ""
            if via == "http" or pre:
                ext = "mp4" if pre else str(e.get("ext") or "") or file_ext(name_from_url(url)) or ("mp4" if is_video else "jpg")
                filename = naming.post_media_name(post, index, total, ext)
                meta["title"] = filename.rsplit(".", 1)[0]
            if pre:
                meta["duration"] = int(_num(e.get("duration"), 0, 30 * 86400))
            quality = str(e.get("quality") or "")[:10] if via == "video" else ""
            container = str(e.get("container") or "")[:10] if via == "video" else ""
            item = self.manager.add(url, filename=filename, kind=via, meta=meta, quality=quality, container=container,
                                    category=str(data.get("category") or "")[:100], preinfo=pre,
                                    referer=post_url if via == "http" else "", user_agent=str(data.get("userAgent") or ""),
                                    start_now=data.get("startNow", True) is not False,
                                    proxy=tor.proxy_for(data, url, self.settings))
            ids.append(item.id)
            if key:
                done.add(key)
        return {"ok": True, "ids": ids, "count": len(ids), "skipped": skipped,
                "duplicate": not ids and skipped > 0}

    def _add_post_groups(self, data: dict) -> dict:
        """Lote de várias postagens (ex.: o lote da página do X): cada grupo é um post com as mídias escolhidas dele, e
        cada mídia ganha o nome do próprio post ("@autor - texto (1 de 3).jpg")."""
        ids, skipped, total = [], 0, 0
        for g in data.get("groups") or []:
            if not isinstance(g, dict) or not isinstance(g.get("batch"), list) or not isinstance(g.get("post"), dict):
                continue
            batch = [e for e in g["batch"] if isinstance(e, dict)][:40]
            if total + len(batch) > 3000:     # um lote enorme por engano não trava o Vortex
                break
            total += len(batch)
            res = self._add_post_media({**data, "post": g["post"], "batch": batch, "groups": None})
            ids += res.get("ids") or []
            skipped += res.get("skipped") or 0
        return {"ok": True, "ids": ids, "count": len(ids), "skipped": skipped, "duplicate": not ids and skipped > 0}

    @staticmethod
    def _post_preinfo(e: dict, key: str, post_url: str) -> dict | None:
        """Formatos do vídeo lidos pela extensão na página (só links https; o resto é descartado)."""
        pre = e.get("preinfo")
        if not isinstance(pre, dict) or not isinstance(pre.get("formats"), list):
            return None
        formats = []
        for f in pre["formats"][:60]:
            if not isinstance(f, dict) or not str(f.get("url") or "").startswith("https://") or len(str(f["url"])) > 8192:
                continue
            g = {k: str(f[k])[:60] for k in ("format_id", "ext", "vcodec", "acodec") if isinstance(f.get(k), str) and f[k]}
            g["url"] = str(f["url"])
            for k, hi in (("width", 16384), ("height", 16384), ("fps", 1000), ("tbr", 1e6), ("abr", 1e6), ("filesize", 1e13)):
                v = _num(f.get(k), 0, hi)
                if v > 0:
                    g[k] = int(v) if k in ("width", "height", "filesize") else v
            formats.append(g)
        index = int(_num(pre.get("index"), 0, 1000))
        if not formats:   # qualidade achada só pela análise completa: o motor lê o post de novo (fica a posição no carrossel)
            return {"formats": [], "site": str(pre.get("site") or "")[:40], "id": key, "referer": post_url,
                    "index": index or None}
        return {"formats": formats, "site": str(pre.get("site") or "")[:40], "id": key, "referer": post_url,
                "index": index or None}

    def bridge_check(self, data: dict) -> dict:
        """Quais mídias (pela chave) já foram baixadas: o painel de lote marca e desmarca essas."""
        keys = [str(k)[:200] for k in (data.get("keys") or [])][:500]
        return {"ok": True, "done": self.manager.downloaded_keys(keys),
                "skip": bool(self.settings.get("social_skip_dupes", True))}

    def _add_telegram(self, data: dict) -> dict | None:
        url = str(data.get("url") or "").strip()
        tg = telegram.service()
        if data.get("mode") == "telegram":
            ref = telegram.web_ref(data.get("tg") or {}) or telegram.parse_link(url)
            if not ref:
                return {"ok": False, "error": "Não identifiquei a mensagem do Telegram."}
        else:
            ref = telegram.parse_link(url)
            if not ref or not tg.logged():
                return None                       # sem conta conectada, links públicos seguem pelo yt-dlp
        if not tg.logged():
            return {"ok": False, "code": "telegram_login",
                    "error": "Entre na sua conta do Telegram no Vortex (Configurações › Telegram)."}
        link = telegram.ref_url(ref) if data.get("mode") == "telegram" or not url else url
        dup = next((i for i in self.manager.items if i.kind == "telegram" and i.tg == ref and i.status != "error"), None)
        if dup:
            return {"ok": True, "id": dup.id, "duplicate": True}
        meta = dict(data.get("meta") or {})
        meta["tg"] = ref
        meta.setdefault("page_url", str(data.get("page") or link))
        item = self.manager.add(link, filename=str(data.get("filename") or ""), kind="telegram", meta=meta,
                                category=str(data.get("category") or ""), save_dir=str(data.get("folder") or ""),
                                start_now=data.get("startNow", True) is not False,
                                scheduled_at=float(data.get("scheduledAt") or 0))
        return {"ok": True, "id": item.id}

    # ------------------------------------------------------------ ponte do navegador
    def bridge_add(self, data: dict) -> dict:
        remember_cookies(data.get("cookieJar"))
        self._mark_seen(str(data.get("url") or ""))
        res = self.add(data, from_browser=True)
        if not data.get("silent") and (res.get("id") or res.get("ids")) and not res.get("duplicate"):
            if isinstance(data.get("batch"), list) or isinstance(data.get("groups"), list):
                n = len(res.get("ids") or [])
                author = str((data.get("post") or {}).get("author") or "").lstrip("@")
                posts = len([g for g in data.get("groups") or [] if isinstance(g, dict)])
                name = (f"{n} mídias" if n > 1 else "1 mídia") + (f" de @{author}" if author else f" de {posts} posts" if posts > 1 else "")
            else:
                name = data.get("filename") or data.get("meta", {}).get("title") or name_from_url(str(data.get("url")))
            self.push("browser_added", {"name": name})
            if not self.ui_focused:
                self._call(self.on_show_mini)
        return res

    PROBE_WAIT = 18      # s: o navegador derruba a extensão se uma resposta demorar mais de ~30 s

    def bridge_probe(self, data: dict) -> dict:
        """Análise pedida pela extensão. Roda numa tarefa própria: se passar de PROBE_WAIT, responde "pending" e a
        extensão pergunta de novo (a mesma tarefa continua; nada é analisado duas vezes). Também serve para a
        pré-análise ao passar o mouse sobre o vídeo (prefetch)."""
        remember_cookies(data.get("cookieJar"))
        if data.get("quick") and not data.get("prefetch"):
            res = self.quick_probe(data)
            if not res:     # dados da página não servem: a extensão pede a análise completa (sem esperar aqui)
                return {"ok": False, "code": "noquick", "error": "Os dados da página não bastam para montar o painel."}
            if data.get("network") == "tor":
                res["network"] = "tor"
            res["categories"] = self._categories()
            return res
        url = str(data.get("url") or "")
        # chave estável: página + post + frames (as mídias capturadas mudam a cada segundo e não entram)
        key = json.dumps([url, sorted(str(c.get("url")) for c in data.get("candidates") or []
                                      if isinstance(c, dict) and c.get("type") in ("post", "frame")), data.get("network") or ""])
        with self._probe_lock:
            now = time.time()
            for k in [k for k, j in self._probe_jobs.items() if now - j["t"] > 600]:
                self._probe_jobs.pop(k, None)
            job = self._probe_jobs.get(key)
            busy = sum(1 for j in self._probe_jobs.values() if not j["done"].is_set())
            if job is None and data.get("prefetch") and busy >= 2:
                return {"ok": True, "code": "busy"}     # pré-análise não disputa o computador com análises em curso
            if job is None or (job["done"].is_set() and not (job["result"] or {}).get("ok") and now - job["t"] > 15):
                job = {"t": now, "done": threading.Event(), "result": None}
                self._probe_jobs[key] = job

                def run(job=job):
                    try:
                        res = self.probe(url, data.get("candidates") or [], str(data.get("page") or ""),
                                         str(data.get("title") or "")[:300],
                                         proxy=tor.proxy_for(data, url, self.settings))
                    except Exception as e:  # noqa: BLE001
                        log.exception("análise")
                        res = {"ok": False, "error": str(e)}
                    job["result"] = res
                    job["done"].set()
                threading.Thread(target=run, daemon=True, name="analise").start()
        if data.get("prefetch"):
            return {"ok": True, "code": "started"}
        if not job["done"].wait(self.PROBE_WAIT):
            return {"ok": False, "code": "pending", "error": "Ainda analisando o vídeo…"}
        res = dict(job["result"] or {"ok": False, "error": "A análise falhou."})
        if data.get("network") == "tor":
            res["network"] = "tor"
        res["categories"] = self._categories()
        return res

    def bridge_prefs(self, data: dict | None = None) -> dict:
        self.settings.set("extension_paired", True, save=False)
        if data and data.get("hello"):
            browser = str(data.get("browser") or "navegador")[:40]
            self.extensions_seen[browser] = {"version": str(data.get("version") or "")[:20], "at": time.time(),
                                             "incognito": data.get("incognito")}
            log.info("extensão ativa: %s %s (janelas privadas: %s)", browser, data.get("version"), data.get("incognito"))
            # Firefox e Tor usam uma cópia da extensão no perfil: depois de atualizar o Vortex, é preciso reinstalar
            key = {"Tor Browser": "tor", "Firefox": "firefox"}.get(browser)
            if key and str(data.get("version") or "") != VERSION:
                self.push("extension_outdated", {"browser": browser, "key": key, "version": str(data.get("version") or "")})
        s = self.settings
        return {"ok": True, "ask": bool(s.get("ask_video_options")), "ffmpeg": bool(find_ffmpeg(self.settings)),
                "alwaysBest": bool(s.get("always_best")), "categories": self.info()["categories"],
                "social": {"imageButton": bool(s.get("social_image_button", True)), "shortcut": bool(s.get("social_shortcut", True)),
                           "skipDupes": bool(s.get("social_skip_dupes", True)), "captions": bool(s.get("social_captions", True)),
                           "folders": bool(s.get("social_folders", True))}}

    def bridge_hint(self, data: dict) -> dict:
        """A extensão avisa: o usuário abriu o menu do botão direito numa imagem (talvez vá copiar o endereço)."""
        urls = [str(u or "").strip() for u in (data.get("urls") or [data.get("url")])][:4]
        now = time.time()
        with self._lock:
            for u, (t, _) in list(self._hints.items()):
                if now - t > 90:
                    self._hints.pop(u, None)
            for url in urls:
                if url.lower().startswith(("http://", "https://")) and len(url) < 4096:
                    self._hints[url] = (now, {**data, "url": url})
        return {"ok": True}

    def ignore_clipboard(self, text: str):
        """Links que o próprio Vortex coloca na área de transferência não viram aviso."""
        self._clip_ignore[str(text or "").strip()] = time.time()

    def _mark_seen(self, url: str):
        if url:
            self._offered[url] = time.time()

    def _take_hint(self, text: str) -> dict | None:
        now = time.time()
        with self._lock:
            hit = self._hints.get(text)
            if hit and now - hit[0] <= 60:
                for u, (_, d) in list(self._hints.items()):    # as outras versões da mesma imagem também saem
                    if d.get("urls") == hit[1].get("urls"):
                        self._hints.pop(u, None)
                return hit[1]
        return None

    def request_pair(self, origin: str, browser: str, answer):
        now = time.time()
        with self._lock:
            # a extensão pode pedir mais de uma vez (ao instalar e ao clicar em Conectar): vira um pedido só
            for rid, req in list(self.pair_requests.items()):
                if now - req["time"] > 125:
                    self.pair_requests.pop(rid, None)
                elif req["origin"] == origin:
                    req["answers"].append(answer)
                    return
            req_id = uuid.uuid4().hex[:8]
            self.pair_requests[req_id] = {"answers": [answer], "origin": origin, "time": now, "browser": browser}
        log.info("pedido de conexão: %s (%s)", browser, origin)
        self.push("pair", {"id": req_id, "browser": browser, "origin": origin})
        self._call(self.on_show_main)

    def pair_answer(self, req_id: str, allowed: bool):
        with self._lock:
            req = self.pair_requests.pop(req_id, None)
        if req:
            for answer in req["answers"]:
                answer(bool(allowed))
            if allowed:
                self._remember_browser(req.get("browser", ""), req["origin"])
                self.push("paired", {"browser": req.get("browser", "")})

    def _remember_browser(self, browser: str, origin: str):
        known = [p for p in (self.settings.get("paired_browsers") or []) if p.get("origin") != origin]
        known.append({"browser": browser, "origin": origin, "at": time.time()})
        self.settings.set("paired_browsers", known[-20:])

    # ------------------------------------------------------------ área de transferência
    def start_clipboard_monitor(self):
        if not winapi.IS_WIN:
            return

        def loop():
            seq = winapi.clipboard_sequence()
            while True:
                time.sleep(0.6)
                cur = winapi.clipboard_sequence()
                if cur == seq:
                    continue
                seq = cur
                try:
                    self.clipboard_changed(winapi.clipboard_text())
                except Exception:  # noqa: BLE001
                    log.exception("área de transferência")

        threading.Thread(target=loop, name="clipboard", daemon=True).start()

    def clipboard_changed(self, text: str):
        """Um texto novo foi copiado. Imagem copiada pelo botão direito no navegador: baixa sozinha.
        Link de vídeo ou arquivo: oferece o download uma única vez."""
        text = (text or "").strip()
        if not text or "\n" in text or len(text) > 4096 or not text.lower().startswith(("http://", "https://")):
            return
        now = time.time()
        for store, ttl in ((self._offered, 1800), (self._clip_ignore, 120)):
            for u, t in list(store.items()):
                if now - t > ttl:
                    store.pop(u, None)
        hint = self._take_hint(text)
        if hint is None:
            # A dica ("botão direito numa imagem") pode chegar depois da cópia, quando o navegador acorda a extensão.
            # Links de imagem (como os do X, que não terminam em .jpg) esperam um pouco mais.
            wait = 2.0 if _looks_like_image(text) else 0.5
            t_end = time.time() + wait
            while hint is None and time.time() < t_end:
                time.sleep(0.1)
                hint = self._take_hint(text)
        if hint is not None:
            if self.settings.get("copy_image_download", True):
                self._download_copied_image(text, hint)
            return
        if not self.settings.get("clipboard_monitor") or text == self._last_clip:
            return
        self._last_clip = text
        if text in self._offered or text in self._clip_ignore or any(i.url == text for i in self.manager.items):
            return
        ext = file_ext(name_from_url(text))
        known = {e for exts in self.settings.get("categories").values() for e in exts}
        video = is_supported(text) or bool(telegram.parse_link(text) and telegram.service().logged())
        if video or (ext in known and ext not in ("html", "htm")):
            self._offered[text] = now
            data = {"url": text, "site": host_of(text), "video": video}
            self.push("clipboard", data)
            if not self.ui_focused:
                self._call(self.on_notice, "offer", data)

    def _download_copied_image(self, url: str, hint: dict):
        if "pbs.twimg.com/media/" in url:       # X: o endereço copiado costuma ser a versão reduzida
            url = re.sub(r"([?&]name=)[^&#]+", r"\1orig", url) if "name=" in url else url + ("&" if "?" in url else "?") + "name=orig"
        site = host_of(str(hint.get("page") or "") or url)
        dup = next((i for i in self.manager.items if i.url == url), None)
        if dup:
            data = {"id": dup.id, "name": dup.display_name, "site": site, "already": True}
        else:
            cats = self.settings.get("categories") or {}
            social = self.manager.social_folder_for(str(hint.get("page") or ""), url)
            m = re.search(r"pbs\.twimg\.com/media/([\w-]+)", url)
            res = self.add({"url": url, "mode": "http", "page": hint.get("page") or "", "referer": hint.get("referer") or "",
                            "cookies": hint.get("cookies") or "", "userAgent": hint.get("userAgent") or "",
                            "network": hint.get("network") or "",
                            "category": "" if social else ("Imagens" if "Imagens" in cats else ""),
                            "meta": {"page_title": str(hint.get("title") or "")[:300], "page_url": hint.get("page") or "",
                                     "id": f"x:{m.group(1)}" if m else ""}})
            item = self.manager.get(res.get("id", ""))
            if item:
                self._quiet.add(item.id)
            data = {"id": res.get("id", ""), "name": item.display_name if item else name_from_url(url), "site": site}
        self._mark_seen(url)
        self.push("image_saved", data)
        if not self.ui_focused:
            self._call(self.on_notice, "image", data)
