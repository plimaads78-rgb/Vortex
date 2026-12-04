"""Serviço do Vortex: liga o gerenciador à interface, à extensão e ao Windows."""
import itertools
import json
import secrets
import threading
import time
import uuid
from collections import deque
from pathlib import Path

from . import VERSION, engine_update, winapi
from . import thumbs, tor
from .log import get_logger
from .updater import Updater
from .config import PRIVATE
from .http_engine import DownloadError, name_from_url
from .models import STATUS_LABELS
from .utils import category_for, file_ext, sanitize_filename
from .video_engine import find_deno, find_ffmpeg, host_of, is_supported, probe, ytdlp_version

MEDIA_EXT = {"m3u8", "mpd", "mp4", "webm", "mkv", "mov", "m4v", "mp3", "m4a", "ogg", "opus", "flac", "wav"}


log = get_logger("servico")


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


def _looks_like_page_only(url: str) -> bool:
    """Frames que são só a casca de um player (sem vídeo próprio para o extrator genérico)."""
    low = url.lower()
    return "youtube.googleapis.com/embed" in low or low.rstrip("/").endswith(("blogger.com", "about:blank"))


class VortexService:
    def __init__(self, settings, manager):
        self.settings = settings
        self.manager = manager
        self.events = deque(maxlen=300)
        self._event_ids = itertools.count(1)
        self._lock = threading.Lock()
        self.pair_requests: dict[str, dict] = {}
        self.ui_focused = False
        self.on_show_main = None          # callables definidos pelo app de desktop
        self.on_show_mini = None
        self.on_quit = None
        self.on_toast = None              # notificação própria do Vortex (cartão de 1,5 s + som)
        self._last_clip = ""
        self.media_base = ""              # http://127.0.0.1:<porta> — vídeos, áudios e miniaturas para a interface
        self.media_key = secrets.token_urlsafe(18)
        self.updated_from = ""            # preenchido quando o Vortex acabou de ser atualizado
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
            if kind == "started" and self.settings.get("show_mini_window") and not self.ui_focused:
                self._call(self.on_show_mini)
            if kind in ("started", "completed", "error"):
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
                "firstRun": not self.settings.get("first_run_done"),
                "updatedFrom": self.updated_from, "changelog": changelog_for(VERSION) if self.updated_from else "",
                "intent": self.startup_intent, "browsersAsked": bool(self.settings.get("browsers_asked"))}

    # ------------------------------------------------------------ análise de links
    def probe(self, url: str, candidates: list | None = None, page: str = "", page_title: str = "",
              proxy: str = "") -> dict:
        url = (url or "").strip()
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
            if u and u not in attempts:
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

    def _file_result(self, url: str, size: int = 0, page_title: str = "", page: str = "") -> dict:
        name = sanitize_filename(name_from_url(url), fallback="download")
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
        meta.setdefault("page_url", str(data.get("page") or data.get("referer") or ""))
        item = self.manager.add(str(data.get("url")), filename=str(data.get("filename") or ""), meta=meta,
                                convert=str(data.get("convert") or ""),
                                proxy=tor.proxy_for(data, str(data.get("url") or ""), self.settings), **common)
        return {"id": item.id}

    # ------------------------------------------------------------ ponte do navegador
    def bridge_add(self, data: dict) -> dict:
        res = self.add(data, from_browser=True)
        if not data.get("silent"):
            self.push("browser_added", {"name": data.get("filename") or data.get("meta", {}).get("title")
                                        or name_from_url(str(data.get("url")))})
            if not self.ui_focused:
                self._call(self.on_show_mini)
        return res

    def bridge_probe(self, data: dict) -> dict:
        res = self.probe(str(data.get("url") or ""), data.get("candidates") or [], str(data.get("page") or ""),
                         str(data.get("title") or "")[:300],
                         proxy=tor.proxy_for(data, str(data.get("url") or ""), self.settings))
        if data.get("network") == "tor":
            res["network"] = "tor"
        res["categories"] = self.info()["categories"]
        return res

    def bridge_prefs(self) -> dict:
        self.settings.set("extension_paired", True, save=False)
        return {"ok": True, "ask": bool(self.settings.get("ask_video_options")),
                "alwaysBest": bool(self.settings.get("always_best")), "categories": self.info()["categories"]}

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
                time.sleep(0.8)
                if not self.settings.get("clipboard_monitor"):
                    continue
                cur = winapi.clipboard_sequence()
                if cur == seq:
                    continue
                seq = cur
                text = winapi.clipboard_text().strip()
                if not text or "\n" in text or len(text) > 2048 or text == self._last_clip:
                    continue
                if not text.lower().startswith(("http://", "https://")):
                    continue
                self._last_clip = text
                if any(i.url == text for i in self.manager.items):
                    continue
                ext = file_ext(name_from_url(text))
                known = {e for exts in self.settings.get("categories").values() for e in exts}
                if is_supported(text) or (ext in known and ext not in ("html", "htm")):
                    self.push("clipboard", {"url": text, "site": host_of(text),
                                            "video": is_supported(text)})
                    if not self.ui_focused:
                        self._call(self.on_show_mini)

        threading.Thread(target=loop, name="clipboard", daemon=True).start()
