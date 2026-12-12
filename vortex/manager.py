"""Gerenciador central: fila, agendador, perfis, preferências, persistência e finalização."""
import json
import os
import shutil
import subprocess
import sys
import threading
import time
import uuid
from datetime import datetime
from pathlib import Path

from . import gif, naming, thumbs, tor, winapi
from .config import app_data_dir
from .log import get_logger
from .http_engine import DownloadError, DownloadStopped, HttpDownloader, name_from_url
from .models import DownloadItem
from .ratelimit import TokenBucket
from .timestamps import datetime_prefix, stamp
from .utils import (CREATE_NO_WINDOW, category_for, destination_dir, hide_folder, sanitize_filename,
                    unique_path)
from .video_engine import AUDIO_CONTAINERS, VideoDownloader, find_ffmpeg, host_of, is_supported

log = get_logger("fila")

WAITING = ("queued", "scheduled")



def _rel(path, root) -> str | None:
    """Caminho de path relativo a root: "" quando é a própria root, None quando está fora (sem diferenciar
    maiúsculas/minúsculas no Windows). Mantém a grafia original das subpastas."""
    try:
        p, r = os.path.abspath(str(path)), os.path.abspath(str(root)).rstrip("\\/")
    except (OSError, ValueError, TypeError):
        return None
    if not r or not str(path) or not str(root):
        return None
    np_, nr = os.path.normcase(p), os.path.normcase(r)
    if np_ == nr:
        return ""
    if np_.startswith(nr + os.sep):
        return p[len(r) + 1:]
    return None


def _same_dir(a, b) -> bool:
    return _rel(a, b) == ""

class DownloadManager:
    def __init__(self, settings, store: Path | None = None):
        self.settings = settings
        self.store = store or (app_data_dir() / "downloads.json")
        self.items: list[DownloadItem] = []
        self.lock = threading.RLock()
        self.active: dict[str, dict] = {}
        self.bucket = TokenBucket(self.global_rate())
        self.on_event = None            # callable(kind: str, payload)
        self.game_paused = False
        self._dirty = False
        self._last_save = 0.0
        self._last_tick = time.monotonic()
        self._busy = False
        self._last_stop_completed = False
        self._running = True
        self._load()
        self._thread = threading.Thread(target=self._loop, name="vortex-manager", daemon=True)
        self._thread.start()

    # ------------------------------------------------------------ util
    def _emit(self, kind, payload=None):
        if self.on_event:
            try:
                self.on_event(kind, payload)
            except Exception:  # noqa: BLE001
                pass

    def global_rate(self) -> int:
        if self.settings.get("speed_limit_enabled"):
            return max(1, int(self.settings.get("speed_limit_kbps") or 0)) * 1024
        return 0

    def apply_speed_limit(self):
        self.bucket.set_rate(self.global_rate())

    def _video_rate(self) -> int:
        rate = self.global_rate()
        if not rate:
            return 0
        return max(16 * 1024, rate // max(1, len(self.active)))

    def temp_root(self) -> Path:
        root = Path(self.settings.get("download_dir")) / ".vortex-temp"
        if not root.exists():
            root.mkdir(parents=True, exist_ok=True)
            hide_folder(root)
        return root

    def get(self, item_id: str) -> DownloadItem | None:
        with self.lock:
            return next((i for i in self.items if i.id == item_id), None)

    def mark_dirty(self):
        self._dirty = True

    # ------------------------------------------------------------ persistência
    def _load(self):
        try:
            with open(self.store, "r", encoding="utf-8") as f:
                data = json.load(f)
        except (OSError, ValueError):
            return
        for raw in data.get("items", []):
            try:
                item = DownloadItem.from_dict(raw)
            except (TypeError, ValueError):
                continue
            if item.status == "downloading":
                item.status = "paused"
            self.items.append(item)

    def save(self):
        with self.lock:
            payload = {"version": 2, "items": [i.to_dict() for i in self.items]}
        tmp = self.store.with_suffix(".tmp")
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(payload, f, ensure_ascii=False)
        os.replace(tmp, self.store)
        self._dirty = False
        self._last_save = time.monotonic()

    # ------------------------------------------------------------ perfis e preferências
    def profile_for(self, url: str) -> dict | None:
        host = host_of(url)
        for prof in self.settings.get("site_profiles") or []:
            if not prof.get("enabled", True):
                continue
            match = (prof.get("match") or "").strip().lower()
            domains = [d.strip().lstrip("*.").removeprefix("www.") for d in match.split(",") if d.strip()]
            if any(host == d or host.endswith("." + d) for d in domains):
                return prof
        return None

    def video_choice(self, url: str) -> dict:
        """Qualidade, formato e pasta que serão usados para um vídeo (perfil > preferências)."""
        s = self.settings
        last = s.get("last") or {}
        quality = "best" if s.get("always_best") else (last.get("quality") or "best")
        container = last.get("video_container") or "mp4"
        if quality == "audio":
            container = last.get("audio_container") or "mp3"
        category = last.get("folder") or ""
        prof = self.profile_for(url)
        if prof:
            quality = prof.get("quality") or quality
            if prof.get("container"):
                container = prof["container"]
            if prof.get("category"):
                category = prof["category"]
        return {"quality": quality, "container": container, "category": category,
                "profile": prof.get("label") if prof else "", "ask": bool(s.get("ask_video_options")),
                "always_best": bool(s.get("always_best")), "remember": bool(s.get("remember_choices"))}

    def remember(self, quality: str = "", container: str = "", folder: str | None = None):
        if not self.settings.get("remember_choices"):
            return
        last = self.settings.get("last") or {}
        if quality:
            last["quality"] = quality
        if container:
            last["audio_container" if container in AUDIO_CONTAINERS else "video_container"] = container
        if folder is not None:
            last["folder"] = folder
        self.settings.set("last", last)

    def social_folder_for(self, *urls: str) -> str:
        """Pasta da rede social (Configurações › Redes sociais › Pasta própria para cada rede)."""
        if not self.settings.get("social_folders", True):
            return ""
        return naming.social_folder(*urls)

    def downloaded_keys(self, keys) -> list:
        """Mídias de posts já baixadas (arquivo ainda existe), pela chave estável de cada uma."""
        want = {str(k) for k in keys if k}
        if not want:
            return []
        found = set()
        with self.lock:
            for item in self.items:
                if item.video_id in want and item.status == "completed" and item.save_path and Path(item.save_path).exists():
                    found.add(item.video_id)
                elif item.video_id in want and item.status in ("queued", "downloading", "scheduled", "paused"):
                    found.add(item.video_id)
        return sorted(found)

    def find_duplicate(self, url: str, video_id: str = "") -> DownloadItem | None:
        with self.lock:
            for item in reversed(self.items):
                same = (video_id and item.video_id == video_id) or item.url == url
                if same and item.status == "completed" and item.save_path and Path(item.save_path).exists():
                    return item
        return None

    # ------------------------------------------------------------ API pública
    def add(self, url: str, filename: str = "", kind: str = "auto", quality: str = "", container: str = "",
            connections: int | None = None, save_dir: str = "", category: str = "", referer: str = "",
            cookies: str = "", user_agent: str = "", start_now: bool = True, scheduled_at: float = 0.0,
            meta: dict | None = None, convert: str = "", proxy: str = "", preinfo: dict | None = None) -> DownloadItem:
        url = url.strip()
        meta = meta or {}
        if kind == "auto":
            kind = "video" if is_supported(url) else "http"
        name = sanitize_filename(filename) if filename else ""
        guess = name or sanitize_filename(name_from_url(url), fallback="")
        item = DownloadItem(
            id=uuid.uuid4().hex[:12], url=url, kind=kind, filename=name, filename_locked=bool(name),
            referer=referer, page_url=meta.get("page_url") or referer, cookies=cookies, user_agent=user_agent,
            save_dir=save_dir or "", site=host_of(meta.get("page_url") or url),
            connections=int(connections or self.settings.get("connections") or 8),
            title=meta.get("title") or (guess if kind == "http" else ""), thumbnail=meta.get("thumbnail") or "",
            uploader=meta.get("uploader") or "", duration=int(meta.get("duration") or 0),
            video_id=meta.get("id") or "", page_title=str(meta.get("page_title") or "")[:300],
        )
        if kind == "http" and not name:
            nicer = naming.for_direct_file(guess, item.page_title)
            if nicer != guess:
                item.title = nicer
        item.convert = "gif" if convert == "gif" else ""
        item.proxy = proxy
        if kind == "telegram":
            item.tg = dict(meta.get("tg") or {}) or None
        item.caption = str(meta.get("caption") or "")[:5000]
        if kind == "video" and isinstance(preinfo, dict):
            item.preinfo = preinfo   # já validado pelo serviço (mídias de post lidas na página)
        prof = self.profile_for(url) or self.profile_for(item.page_url)
        social = "" if category or (prof and prof.get("category")) or kind == "telegram" else self.social_folder_for(url, item.page_url)
        if item.convert and kind == "video" and not quality:
            quality = {"leve": "480", "equilibrada": "720"}.get(str(self.settings.get("gif_quality")), "1080")
            container = "mp4"
        if kind == "video":
            choice = self.video_choice(url)
            item.video_quality = quality or choice["quality"]
            item.container = container or (choice["container"] if item.video_quality != "audio" else "")
            last = self.settings.get("last") or {}
            if item.video_quality == "audio" and item.container not in AUDIO_CONTAINERS:
                item.container = last.get("audio_container") or "mp3"
            elif item.video_quality != "audio" and (not item.container or item.container in AUDIO_CONTAINERS):
                item.container = last.get("video_container") or "mp4"
            item.dest_category = "" if social else (category or choice["category"])
            item.social = social
            item.category = item.dest_category or ("Músicas" if item.video_quality == "audio" else "Vídeos")
        elif kind == "telegram":
            item.dest_category = category or "Telegram"
            item.category = category_for(item.title or guess, self.settings.get("categories")) if item.title else "Vídeos"
        else:
            item.dest_category = category or (prof.get("category") if prof else "")
            item.social = social
            item.category = item.dest_category or category_for(guess, self.settings.get("categories"))
        item.temp_dir = str(self.temp_root() / item.id)
        if scheduled_at and scheduled_at > time.time():
            item.status, item.scheduled_at = "scheduled", float(scheduled_at)
        else:
            item.status = "queued"
            item.force = bool(start_now)
        with self.lock:
            self.items.append(item)
        self.mark_dirty()
        self._emit("added", item)
        return item

    def start(self, ids):
        with self.lock:
            for item in self._resolve(ids):
                if item.status in ("paused", "error", "queued", "scheduled"):
                    item.status, item.error, item.error_code, item.force = "queued", "", "", True
        self.mark_dirty()

    def pause(self, ids):
        with self.lock:
            for item in self._resolve(ids):
                if item.id in self.active:
                    self._stop(item.id, "pause")
                elif item.status in WAITING:
                    item.status = "paused"
        self.mark_dirty()

    def start_all(self):
        with self.lock:
            for item in self.items:
                if item.status in ("paused", "error"):
                    item.status, item.error, item.error_code = "queued", "", ""
        self.mark_dirty()

    def pause_all(self):
        self.pause([i.id for i in self.items])

    def restart(self, ids):
        with self.lock:
            for item in self._resolve(ids):
                if item.id in self.active:
                    self._stop(item.id, "restart")
                    continue
                self._reset(item)
                item.status, item.force = "queued", True
        self.mark_dirty()

    def remove(self, ids, delete_files: bool = False):
        with self.lock:
            targets = self._resolve(ids)
            for item in targets:
                if item.id in self.active:
                    self._stop(item.id, "remove")
            self.items = [i for i in self.items if i not in targets]
        for item in targets:
            rec = self.active.get(item.id)
            if rec:
                rec["thread"].join(timeout=5)
            shutil.rmtree(item.temp_dir, ignore_errors=True)
            thumbs.remove(item.id)
            if delete_files and item.save_path:
                try:
                    Path(item.save_path).unlink(missing_ok=True)
                except OSError:
                    pass
        self.mark_dirty()

    # ------------------------------------------------------------ mover arquivos já baixados
    def move_items(self, ids, folder: str) -> dict:
        """"Mover para outra pasta": o arquivo concluído vai para a pasta escolhida (com a legenda .txt do post) e o
        Vortex passa a apontar para o lugar novo (abrir, prévia, mostrar na pasta continuam funcionando). Downloads que
        ainda não terminaram só mudam de destino."""
        dest_dir = Path(folder)
        with self.lock:
            targets = self._resolve(ids)
        moved, retarget, failed = 0, 0, []
        for item in targets:
            if item.status != "completed":
                item.save_dir = str(dest_dir)
                retarget += 1
                continue
            err = self._move_file(item, dest_dir)
            if err:
                failed.append({"id": item.id, "name": item.display_name, "error": err})
            else:
                moved += 1
        self.mark_dirty()
        return {"moved": moved, "retarget": retarget, "failed": failed, "folder": str(dest_dir)}

    def root_items(self, old: str, new: str) -> list:
        """Downloads concluídos da lista cujo arquivo está dentro da pasta antiga (e não já dentro da nova)."""
        out = []
        with self.lock:
            items = list(self.items)
        for item in items:
            if item.status != "completed" or not item.save_path or _rel(item.save_path, new) is not None:
                continue
            if _rel(item.save_path, old) is not None and Path(item.save_path).is_file():
                out.append(item)
        return out

    def move_root(self, old: str, new: str) -> dict:
        """Pasta de downloads trocada: leva os arquivos da lista que estão na pasta antiga para a nova, com as mesmas
        subpastas (Instagram\\Vídeos, Vídeos\\MP4…). Destinos escolhidos dentro da pasta antiga acompanham. Arquivos que
        não estão na lista ficam onde estão; subpastas que ficarem vazias saem."""
        moved, failed, emptied = 0, [], set()
        if not old or not new or _same_dir(old, new):
            return {"moved": 0, "failed": [], "folder": new}
        for item in self.root_items(old, new):
            src = Path(item.save_path)
            rel = _rel(src.parent, old)
            err = self._move_file(item, Path(new) / rel if rel else Path(new))
            if err:
                failed.append({"id": item.id, "name": item.display_name, "error": err})
            else:
                moved += 1
                emptied.add(src.parent)
        with self.lock:
            for item in self.items:   # downloads por terminar com destino escolhido dentro da pasta antiga
                if item.status == "completed" or not item.save_dir or _rel(item.save_dir, new) is not None:
                    continue
                rel = _rel(item.save_dir, old)
                if rel is not None:
                    item.save_dir = str(Path(new) / rel if rel else Path(new))
        for d in sorted(emptied, key=lambda p: len(str(p)), reverse=True):
            while _rel(d, old):   # nunca a própria pasta antiga, só as subpastas que ficaram vazias
                try:
                    d.rmdir()
                except OSError:
                    break
                d = d.parent
        self.mark_dirty()
        return {"moved": moved, "failed": failed, "folder": new}

    def _move_file(self, item: DownloadItem, dest_dir: Path) -> str:
        """Move o arquivo de um download concluído; devolve o erro (texto) ou "" quando deu certo."""
        src = Path(item.save_path or "")
        if not item.save_path or not src.is_file():
            return "o arquivo não está mais no lugar"
        if _same_dir(src.parent, dest_dir):
            return ""
        try:
            dest_dir.mkdir(parents=True, exist_ok=True)
            dest = unique_path(dest_dir / src.name)
            for attempt in range(4):   # o player do Vortex pode estar soltando o arquivo
                try:
                    shutil.move(str(src), str(dest))
                    break
                except PermissionError:
                    if attempt == 3:
                        raise
                    time.sleep(0.4)
        except OSError as e:
            log.warning("não foi possível mover %s: %s", src, e)
            return "o arquivo está aberto em outro programa" if isinstance(e, PermissionError) else (e.strerror or str(e))
        stem = naming.caption_file_stem(src.stem)
        with self.lock:
            item.save_path, item.filename, item.save_dir = str(dest), dest.name, str(dest_dir)
            # a legenda do post vai junto; fica uma cópia se ainda servir a outra mídia do mesmo post na pasta antiga
            shared = any(o is not item and o.save_path and _same_dir(Path(o.save_path).parent, src.parent)
                         and naming.caption_file_stem(Path(o.save_path).stem) == stem for o in self.items)
        cap = src.with_name(stem + ".txt")
        cap_dest = dest_dir / (naming.caption_file_stem(dest.stem) + ".txt")
        try:
            if cap.is_file() and not cap_dest.exists():
                (shutil.copy2 if shared else shutil.move)(str(cap), str(cap_dest))
        except OSError:
            log.warning("legenda de %s não foi movida", src.name)
        return ""

    def clear_completed(self):
        with self.lock:
            done = [i for i in self.items if i.status == "completed"]
            self.items = [i for i in self.items if i.status != "completed"]
        for item in done:
            thumbs.remove(item.id)
        self.mark_dirty()

    def move_before(self, item_id: str, target_id: str | None):
        """Reordena a fila: coloca o item antes de outro (ou no fim, sem alvo)."""
        with self.lock:
            item = self.get(item_id)
            if not item or item_id == target_id:
                return
            self.items.remove(item)
            target = self.get(target_id) if target_id else None
            index = self.items.index(target) if target else len(self.items)
            self.items.insert(index, item)
        self.mark_dirty()

    def refresh_link(self, item_id: str) -> str:
        """Aguarda um link novo para o mesmo arquivo; devolve a página onde o usuário deve clicar de novo."""
        item = self.get(item_id)
        if not item:
            return ""
        if item.id in self.active:
            self._stop(item.id, "pause")
        item.refresh_pending = True
        self.mark_dirty()
        return item.page_url or item.referer

    def try_refresh(self, data: dict) -> DownloadItem | None:
        """Chamado quando o navegador envia um download: troca o link de um item que aguarda renovação."""
        name = str(data.get("filename") or name_from_url(str(data.get("url") or ""))).lower()
        size = int(data.get("fileSize") or 0)
        with self.lock:
            for item in self.items:
                if not item.refresh_pending:
                    continue
                if (name and item.filename.lower() == name) or (size and item.total and size == item.total):
                    item.url = str(data.get("url"))
                    item.cookies = str(data.get("cookies") or item.cookies)
                    item.referer = str(data.get("referer") or item.referer)
                    item.refresh_pending = False
                    item.status, item.error, item.error_code, item.force = "queued", "", "", True
                    self.mark_dirty()
                    return item
        return None

    def shutdown(self):
        self._running = False
        with self.lock:
            for item_id in list(self.active):
                self._stop(item_id, "pause")
            threads = [r["thread"] for r in self.active.values()]
        for t in threads:
            t.join(timeout=4)
        self.save()

    # ------------------------------------------------------------ internos
    def _resolve(self, ids):
        wanted = set(ids)
        return [i for i in self.items if i.id in wanted]

    def _reset(self, item: DownloadItem):
        shutil.rmtree(item.temp_dir, ignore_errors=True)
        with item.seg_lock:
            item.segments = []
            item.downloaded = 0
            item.total = 0
        item.error, item.error_code, item.speed, item.detail = "", "", 0.0, ""
        item._last_bytes = 0

    def _stop(self, item_id: str, reason: str):
        rec = self.active.get(item_id)
        if rec and not rec["stop"].is_set():
            rec["reason"] = reason
            rec["stop"].set()

    def _launch(self, item: DownloadItem):
        stop = threading.Event()
        rec = {"stop": stop, "reason": None}
        item.status, item.error, item.error_code, item.speed = "downloading", "", "", 0.0
        item._last_bytes = item.downloaded
        if not item.started_at:
            item.started_at = time.time()
        t = threading.Thread(target=self._run_item, args=(item, rec), name=f"dl-{item.id}", daemon=True)
        rec["thread"] = t
        self.active[item.id] = rec
        t.start()
        self._emit("started", item)

    def _run_item(self, item: DownloadItem, rec: dict):
        stop = rec["stop"]
        completed = False
        try:
            tor.check(item.proxy)
            if item.kind == "video":
                engine = VideoDownloader(item, self.settings, stop, self._video_rate)
            elif item.kind == "telegram":
                from .telegram import TelegramDownloader
                engine = TelegramDownloader(item, self.settings, self.bucket, stop)
            else:
                engine = HttpDownloader(item, self.settings, self.bucket, stop)
            try:
                path = engine.run()
            except DownloadError as e:
                # link que leva a uma página: procura o vídeo nela (yt-dlp); sem mídia, avisa em vez de salvar o HTML
                if getattr(e, "code", "") != "html_page" or item.kind != "http" or stop.is_set():
                    raise
                log.info("link é uma página, procurando mídia nela: %s", item.url)
                item.kind, item.detail = "video", "Procurando o vídeo na página…"
                try:
                    path = VideoDownloader(item, self.settings, stop, self._video_rate).run()
                except DownloadStopped:
                    raise
                except Exception as e2:  # noqa: BLE001
                    item.kind = "http"
                    raise DownloadError("Este link abre uma página da web, não um arquivo, e não encontrei vídeo nela. "
                                        "Abra a página e use o botão Baixar sobre o vídeo.", "html_page") from e2
            if stop.is_set():
                raise DownloadStopped()
            if item.convert == "gif":
                item.detail = "Convertendo para GIF…"
                try:
                    path = gif.convert(Path(path), self.settings, find_ffmpeg(self.settings))
                except gif.GifError as e:
                    raise DownloadError(str(e), "ffmpeg") from e
                item.filename = sanitize_filename(Path(item.filename or path.name).stem + ".gif")
            self._finalize(item, Path(path))
            threading.Thread(target=self._make_thumb, args=(item,), name=f"thumb-{item.id}", daemon=True).start()
            completed = True
            self._emit("completed", item)
        except DownloadStopped:
            pass
        except DownloadError as e:
            if not stop.is_set():
                item.status, item.error, item.error_code = "error", str(e), getattr(e, "code", "generic")
                log.warning("falha [%s] %s: %s", item.error_code, item.url, e)
                self._emit("error", item)
        except Exception as e:  # noqa: BLE001
            if not stop.is_set():
                item.status, item.error, item.error_code = "error", f"Erro inesperado: {e}", "generic"
                log.exception("erro inesperado em %s", item.url)
                self._emit("error", item)
        finally:
            reason = rec.get("reason")
            if not completed and stop.is_set():
                if reason in ("window", "game"):
                    item.status = "queued"
                elif reason == "restart":
                    self._reset(item)
                    item.status, item.force = "queued", True
                elif reason in ("pause", None):
                    item.status = "paused"
            item.speed, item.detail = 0.0, ""
            if item.status != "queued":
                item.force = False
            with self.lock:
                self.active.pop(item.id, None)
                self._last_stop_completed = completed
            self.mark_dirty()

    def _finalize(self, item: DownloadItem, temp_file: Path):
        now = time.time()
        name = sanitize_filename(item.filename or temp_file.name)
        if self.settings.get("prefix_datetime"):
            name = f"{datetime_prefix(now)} - {name}"
        folder = destination_dir(self.settings, name, item.save_dir or None, item.dest_category, item.social)
        folder.mkdir(parents=True, exist_ok=True)
        dest = unique_path(folder / name)
        shutil.move(str(temp_file), str(dest))
        self._write_caption(item, dest)
        # links da página expiram: não ficam guardados; fica só a posição no carrossel (para "Baixar de novo" pelo post)
        idx = (item.preinfo or {}).get("index") if isinstance(item.preinfo, dict) else None
        item.preinfo = {"index": idx} if idx else None
        use_server = self.settings.get("timestamp_mode") == "server" and item.last_modified
        stamp(dest, item.last_modified if use_server else now)
        shutil.rmtree(item.temp_dir, ignore_errors=True)
        with item.seg_lock:
            item.segments = []
            item.total = item.downloaded = dest.stat().st_size
        item.filename = dest.name
        item.save_path = str(dest)
        item.category = item.dest_category or category_for(dest.name, self.settings.get("categories"))
        item.cookies = ""
        item.completed_at = now
        item.status = "completed"

    def _write_caption(self, item: DownloadItem, dest: Path):
        """Legenda do post num .txt ao lado da mídia (uma vez por post: as outras mídias do carrossel reaproveitam)."""
        text = (item.caption or "").strip()
        if not text or not self.settings.get("social_captions", True):
            return
        try:
            txt = dest.with_name(naming.caption_file_stem(dest.stem) + ".txt")
            if not txt.exists():
                link = item.page_url or item.url
                txt.write_text(f"{text}\n\n{link}\n", encoding="utf-8")
        except OSError:
            log.warning("não foi possível salvar a legenda de %s", dest.name)

    def _make_thumb(self, item: DownloadItem):
        if thumbs.make(item, find_ffmpeg(self.settings)):
            item.thumb_local = True
            self.mark_dirty()

    def in_window(self) -> bool:
        s = self.settings
        if not s.get("schedule_enabled"):
            return True
        now = datetime.now()
        try:
            h1, m1 = map(int, s.get("schedule_start").split(":"))
            h2, m2 = map(int, s.get("schedule_stop").split(":"))
        except (ValueError, AttributeError):
            return True
        cur, start, stop = now.hour * 60 + now.minute, h1 * 60 + m1, h2 * 60 + m2
        if start <= stop:
            inside = start <= cur < stop
            day = now.weekday()
        else:
            inside = cur >= start or cur < stop
            day = now.weekday() if cur >= start else (now.weekday() - 1) % 7
        return inside and day in s.get("schedule_days", [])

    def _loop(self):
        while self._running:
            time.sleep(0.5)
            try:
                self._tick()
            except Exception:  # noqa: BLE001
                log.exception("erro no ciclo da fila")

    def _tick(self):
        now_m = time.monotonic()
        dt = max(0.05, now_m - self._last_tick)
        self._last_tick = now_m
        now = time.time()
        self.game_paused = bool(self.settings.get("game_mode")) and winapi.fullscreen_busy()
        with self.lock:
            for item in self.items:
                if item.id in self.active:
                    delta = max(0, item.downloaded - item._last_bytes)
                    item._last_bytes = item.downloaded
                    inst = delta / dt
                    item.speed = inst if item.speed <= 0 else item.speed * 0.7 + inst * 0.3
                if item.status == "scheduled" and item.scheduled_at and item.scheduled_at <= now:
                    item.status, item.force = "queued", True
                    self.mark_dirty()

            window = self.in_window()
            for item_id in list(self.active):
                item = self.get(item_id)
                if item and not item.force:
                    if not window:
                        self._stop(item_id, "window")
                    elif self.game_paused:
                        self._stop(item_id, "game")

            free = int(self.settings.get("max_simultaneous") or 3) - len(self.active)
            for item in self.items:
                if item.status != "queued" or item.id in self.active:
                    continue
                if item.force:
                    self._launch(item)
                    free -= 1
                elif window and not self.game_paused and free > 0:
                    self._launch(item)
                    free -= 1

            busy = any(i.status in ("downloading", "queued", "scheduled") for i in self.items)
            if busy:
                self._busy = True
            elif self._busy:
                self._busy = False
                if self._last_stop_completed:
                    self._queue_finished()

        if self._dirty and now_m - self._last_save > 2:
            self.save()

    def _queue_finished(self):
        action = self.settings.get("on_queue_done") or "nothing"
        self._emit("queue_done", action)
        if action == "nothing":
            return
        self.settings.set("on_queue_done", "nothing")
        if sys.platform != "win32" or action == "exit":
            return
        if action == "shutdown":
            subprocess.Popen(["shutdown", "/s", "/t", "60", "/c",
                              "Vortex: fila concluída. Desligando em 60 segundos (cancele com: shutdown /a)."],
                             creationflags=CREATE_NO_WINDOW)
        elif action == "sleep":
            subprocess.Popen(["rundll32.exe", "powrprof.dll,SetSuspendState", "0,1,0"],
                             creationflags=CREATE_NO_WINDOW)
