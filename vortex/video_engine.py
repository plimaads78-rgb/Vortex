"""Vídeos e áudios via yt-dlp: análise de qualidades e formatos, playlists e download."""
import copy
import os
import shutil
import sys
import tempfile
import threading
import time
from contextlib import contextmanager
from pathlib import Path
from urllib.parse import urlparse

from . import naming
from .log import get_logger
from .http_engine import DownloadError, DownloadStopped
from .utils import resource_path, sanitize_filename

log = get_logger("video")

VIDEO_CONTAINERS = ["mp4", "mkv", "webm"]
AUDIO_CONTAINERS = ["mp3", "m4a", "opus"]
QUALITY_LABELS = {"best": "Melhor disponível", "audio": "Somente áudio"}

_extractors = None
_ext_lock = threading.Lock()
_probe_cache: dict[str, tuple[float, dict]] = {}
PROBE_TTL = 600


# ------------------------------------------------------------------ utilidades
def host_of(url: str) -> str:
    host = (urlparse(url).hostname or "").lower()
    return host[4:] if host.startswith("www.") else host


def _extractor_classes():
    global _extractors
    with _ext_lock:
        if _extractors is None:
            from yt_dlp.extractor import gen_extractor_classes
            _extractors = [ie for ie in gen_extractor_classes() if ie.ie_key() != "Generic"]
    return _extractors


def warm_up():
    """Carrega a lista de sites suportados em segundo plano (deixa a 1ª detecção instantânea)."""
    threading.Thread(target=lambda: is_supported("https://example.com/"), daemon=True).start()


def is_supported(url: str) -> bool:
    """True quando o yt-dlp tem um extrator específico para o link (YouTube, Vimeo, redes sociais e +1.800)."""
    if not url.lower().startswith(("http://", "https://")):
        return False
    try:
        return any(ie.suitable(url) for ie in _extractor_classes())
    except Exception:  # noqa: BLE001
        return False


def find_ffmpeg(settings) -> str | None:
    custom = (settings.get("ffmpeg_path") or "").strip().strip('"')
    if custom:
        p = Path(custom)
        if p.is_dir():
            p = p / ("ffmpeg.exe" if sys.platform == "win32" else "ffmpeg")
        if p.exists():
            return str(p)
    return _find_tool("ffmpeg")


def find_deno() -> str | None:
    """Motor JavaScript exigido pelo yt-dlp para extrair vídeos do YouTube."""
    return _find_tool("deno")


def _find_tool(name: str) -> str | None:
    exe = f"{name}.exe" if sys.platform == "win32" else name
    for candidate in (Path(sys.executable).parent / exe, Path(sys.executable).parent / "bin" / exe,
                      resource_path("bin") / exe):
        if candidate.exists():
            return str(candidate)
    return shutil.which(name)


def ytdlp_version() -> str | None:
    try:
        from yt_dlp.version import __version__
        return __version__
    except Exception:  # noqa: BLE001
        return None


class _Logger:
    def __init__(self):
        self.errors: list[str] = []

    def debug(self, msg):
        pass

    def info(self, msg):
        pass

    def warning(self, msg):
        pass

    def error(self, msg):
        self.errors.append(str(msg))


_COOKIE_READ_FAIL = ("cookie database", "cookies database", "failed to load cookies", "dpapi", "failed to decrypt",
                     "keyring", "local state file", "cookies are no longer valid", "unsupported browser")


def classify_error(text: str) -> tuple[str, str]:
    """Converte erros do yt-dlp em (código, mensagem clara em português)."""
    low = (text or "").lower()
    if "drm" in low:
        return "drm", "Este vídeo é protegido por DRM e não pode ser baixado."
    if "unsupported url" in low:
        return "unsupported", "Este site não foi reconhecido como site de vídeo."
    # falha ao LER o login do navegador (navegador aberto, criptografia nova do Chrome…): não é o site pedindo login
    if any(k in low for k in _COOKIE_READ_FAIL):
        return "cookies", ("Não consegui usar o login do navegador escolhido em Configurações › Vídeos (com o navegador "
                           "aberto, o Windows bloqueia o arquivo). Feche o navegador ou escolha “Não usar”.")
    if "not a bot" in low:
        return "botcheck", ("O YouTube pediu uma verificação anti-robô para esta conexão. Tente de novo em alguns minutos; "
                            "se continuar, escolha o navegador em que você está logado em Configurações › Vídeos.")
    if any(k in low for k in ("sign in", "login", "log in", "private video", "age-restricted",
                              "age restricted", "confirm you", "members-only", "premium")):
        return "login", "O site pede login para este conteúdo. Entre na sua conta no navegador e tente de novo."
    if "ffmpeg" in low:
        return "ffmpeg", "O FFmpeg é necessário para esta qualidade e não foi encontrado."
    if "http error 429" in low or "too many requests" in low:
        return "ratelimit", "O site limitou as requisições. Aguarde alguns minutos."
    if "not available in your country" in low or "geo" in low and "restrict" in low:
        return "geo", "Este vídeo não está disponível no seu país."
    if "no video" in low or "no media" in low or "no formats" in low:
        return "novideo", "Nenhum vídeo foi encontrado neste link."
    if "unavailable" in low or "removed" in low or "deleted" in low or "404" in low:
        return "unavailable", "O vídeo está indisponível ou foi removido."
    if "403" in low or "forbidden" in low:
        return "expired", "O site recusou o acesso (link expirado ou bloqueado)."
    text = (text or "").replace("ERROR: ", "").strip()
    return "generic", (text[:280] or "Falha ao baixar o vídeo.")


# ------------------------------------------------------------------ login do navegador (só em memória)
# Posts restritos no X, perfis privados etc. só abrem logado. A extensão manda os cookies do próprio
# navegador para esses sites; o Vortex guarda só na memória e grava um arquivo temporário apenas durante a análise ou
# o download, apagado em seguida. Nada disso vai para o disco de forma permanente.
_site_cookies: dict[str, tuple[float, list]] = {}
_COOKIE_TTL = 6 * 3600
_cookie_lock = threading.Lock()


def remember_cookies(jar) -> None:
    if not isinstance(jar, list):
        return
    by_domain: dict[str, list] = {}
    for c in jar[:400]:
        if not isinstance(c, dict) or not c.get("name"):
            continue
        dom = str(c.get("domain") or "").lstrip(".").lower()
        if dom:
            by_domain.setdefault(dom, []).append(c)
    now = time.time()
    with _cookie_lock:
        for dom, cookies in by_domain.items():
            _site_cookies[dom] = (now, cookies)


def _cookies_for(url: str) -> list:
    host = host_of(url)
    if not host:
        return []
    now = time.time()
    out = []
    with _cookie_lock:
        for dom, (t, cookies) in list(_site_cookies.items()):
            if now - t > _COOKIE_TTL:
                _site_cookies.pop(dom, None)
                continue
            if host == dom or host.endswith("." + dom) or dom.endswith("." + host):
                out.extend(cookies)
        # o X responde por x.com e twitter.com
        if host.endswith(("x.com", "twitter.com")):
            for dom in ("x.com", "twitter.com"):
                hit = _site_cookies.get(dom)
                if hit and now - hit[0] <= _COOKIE_TTL:
                    out.extend(c for c in hit[1] if c not in out)
    return out


@contextmanager
def _cookie_file(url: str):
    jar = _cookies_for(url)
    if not jar:
        yield None
        return
    fd, path = tempfile.mkstemp(prefix="vx-", suffix=".txt")
    try:
        with os.fdopen(fd, "w", encoding="utf-8", newline="\n") as f:
            f.write("# Netscape HTTP Cookie File\n")
            for c in jar:
                dom = str(c.get("domain") or "")
                host_only = bool(c.get("hostOnly")) or not dom.startswith(".")
                dom = dom.lstrip(".") if host_only else "." + dom.lstrip(".")
                name = str(c.get("name")).replace("\t", " ").replace("\n", " ")
                value = str(c.get("value") or "").replace("\t", " ").replace("\n", " ")
                f.write("\t".join([dom, "FALSE" if host_only else "TRUE", str(c.get("path") or "/"),
                                   "TRUE" if c.get("secure") else "FALSE", str(int(c.get("expirationDate") or 0)),
                                   name, value]) + "\n")
        yield path
    finally:
        try:
            os.remove(path)
        except OSError:
            pass


def _base_options(settings, logger: _Logger, proxy: str = "") -> dict:
    opts = {
        "quiet": True,
        "no_warnings": True,
        "noprogress": True,
        "noplaylist": True,
        "logger": logger,
        "retries": 10,
        "fragment_retries": 10,
        "socket_timeout": 30,
    }
    deno = find_deno()
    if deno:
        opts["js_runtimes"] = {"deno": {"path": deno}}
    ffmpeg = find_ffmpeg(settings)
    if ffmpeg:
        opts["ffmpeg_location"] = ffmpeg
    browser = settings.get("cookies_browser") or "none"
    if browser != "none":
        opts["cookiesfrombrowser"] = (browser,)
    cookie_file = (settings.get("cookies_file") or "").strip()
    if cookie_file and Path(cookie_file).exists():
        opts["cookiefile"] = cookie_file
    if proxy:
        opts["proxy"] = proxy
        opts.pop("cookiesfrombrowser", None)   # cookies de outro navegador não vão para a rede Tor
    return opts


_RETRY_WITHOUT_COOKIES = ("cookies", "login", "botcheck", "generic", "expired", "unavailable")


def _without_settings_cookies(opts: dict, settings, url: str) -> dict | None:
    """As mesmas opções sem o login do navegador/arquivo de cookies das Configurações (None se não havia)."""
    if _cookies_for(url):            # o login veio da extensão (X, Instagram…): esse vale
        return None
    file = (settings.get("cookies_file") or "").strip()
    uses_file = bool(file) and opts.get("cookiefile") == file
    if not opts.get("cookiesfrombrowser") and not uses_file:
        return None
    alt = dict(opts)
    alt.pop("cookiesfrombrowser", None)
    if uses_file:
        alt.pop("cookiefile", None)
    return alt


# ------------------------------------------------------------------ análise
def _size(f: dict, duration: float) -> int:
    size = f.get("filesize") or f.get("filesize_approx")
    if not size and duration and f.get("tbr"):
        size = f["tbr"] * 1000 / 8 * duration
    return int(size or 0)


def _thumb(info: dict) -> str:
    if info.get("thumbnail"):
        return info["thumbnail"]
    thumbs = [t for t in (info.get("thumbnails") or []) if t.get("url")]
    return thumbs[-1]["url"] if thumbs else ""


def probe(url: str, settings, use_cache: bool = True, proxy: str = "") -> dict:
    """Analisa o link e devolve título, miniatura, qualidades reais e tamanhos estimados."""
    now = time.time()
    if use_cache and url in _probe_cache and now - _probe_cache[url][0] < PROBE_TTL:
        return _probe_cache[url][1]
    try:
        import yt_dlp
    except ImportError as e:
        raise DownloadError("O componente yt-dlp não está instalado.") from e

    logger = _Logger()
    opts = _base_options(settings, logger, proxy)
    opts.update({"skip_download": True, "extract_flat": "in_playlist", "playlistend": 300})

    def extract(o):
        with _cookie_file(url) as cookie_path:
            if cookie_path:
                o = {**o, "cookiefile": cookie_path}
                o.pop("cookiesfrombrowser", None)
            with yt_dlp.YoutubeDL(o) as ydl:
                return ydl.extract_info(url, download=False)
    try:
        info = extract(opts)
    except Exception as e:  # noqa: BLE001
        code, msg = classify_error(logger.errors[-1] if logger.errors else str(e))
        alt = _without_settings_cookies(opts, settings, url) if code in _RETRY_WITHOUT_COOKIES else None
        if alt is None:
            err = DownloadError(msg)
            err.code = code
            raise err from e
        # O login do navegador (Configurações › Vídeos) falhou ou foi recusado: tenta sem ele, como um visitante
        log.warning("análise com o login do navegador falhou (%s): tentando sem ele", code)
        logger = _Logger()
        alt["logger"] = logger
        try:
            info = extract(alt)
        except Exception as e2:  # noqa: BLE001
            code2, msg2 = classify_error(logger.errors[-1] if logger.errors else str(e2))
            err = DownloadError(msg if code2 in ("login", "botcheck") and code == "cookies" else msg2)
            err.code = code if code2 in ("login", "botcheck") and code == "cookies" else code2
            raise err from e2
    if not info:
        err = DownloadError("Nenhum vídeo foi encontrado neste link.")
        err.code = "novideo"
        raise err

    base = {
        "url": info.get("webpage_url") or url,
        "title": info.get("title") or "",
        "thumbnail": _thumb(info),
        "site": info.get("extractor_key") or host_of(url),
        "uploader": info.get("uploader") or info.get("channel") or "",
    }

    if info.get("_type") in ("playlist", "multi_video") or info.get("entries") is not None:
        entries = []
        for e in list(info.get("entries") or [])[:300]:
            if not e:
                continue
            entry_url = e.get("webpage_url") or e.get("url")
            if not entry_url:
                continue
            entries.append({"url": entry_url, "title": e.get("title") or entry_url,
                            "duration": e.get("duration") or 0, "id": e.get("id") or "",
                            "thumbnail": _thumb(e)})
        result = {**base, "kind": "playlist", "count": len(entries), "entries": entries}
        _probe_cache[url] = (now, result)
        return result

    duration = info.get("duration") or 0
    has_ffmpeg = bool(find_ffmpeg(settings))
    qualities = build_qualities(info.get("formats") or [info], duration, has_ffmpeg)
    result = {**base, "kind": "video", "id": info.get("id") or "", "duration": duration,
              "qualities": qualities, "video_containers": VIDEO_CONTAINERS,
              "audio_containers": AUDIO_CONTAINERS, "ffmpeg": has_ffmpeg}
    _probe_cache[url] = (now, result)
    return result


def build_qualities(formats: list, duration: float, has_ffmpeg: bool) -> list:
    """Qualidades do painel a partir dos formatos (do yt-dlp ou lidos da própria página do site).

    Tudo pelo lado menor do vídeo, como os sites mostram: em pé, 1080×1920 = "1080p" (id "1080"), e o mesmo id vale
    para vídeos deitados (format_options ordena por "res", o lado menor)."""
    formats = [f for f in formats if isinstance(f, dict)]
    videos = [f for f in formats if f.get("vcodec") not in (None, "none") and (f.get("height") or 0) > 0]
    audios = [f for f in formats if f.get("vcodec") in (None, "none") and f.get("acodec") not in (None, "none")]
    best_audio = max(audios, key=lambda f: f.get("abr") or f.get("tbr") or 0, default=None)
    audio_size = _size(best_audio, duration) if best_audio else 0

    groups: dict[int, list] = {}
    for f in videos:
        h = int(f["height"])
        groups.setdefault(min(h, int(f.get("width") or h)), []).append(f)
    qualities = []
    for short in sorted(groups, reverse=True):
        if short < 240:
            continue
        candidates = groups[short]
        if not has_ffmpeg:
            candidates = [f for f in candidates if f.get("acodec") not in (None, "none")] or candidates
        top = max(candidates, key=lambda f: f.get("tbr") or 0)
        size = _size(top, duration)
        if top.get("acodec") in (None, "none"):
            size += audio_size
        qualities.append({"id": str(short), "label": f"{short}p", "height": short, "size": size,
                          "fps": int(top.get("fps") or 0)})
        if len(qualities) >= 7:
            break
    if qualities:
        qualities.insert(0, {**qualities[0], "id": "best", "label": QUALITY_LABELS["best"]})
    elif formats and (not audios or [f for f in formats if f.get("vcodec") not in (None, "none")]):
        qualities.append({"id": "best", "label": QUALITY_LABELS["best"], "height": 0,
                          "size": _size(formats[-1], duration), "fps": 0})
    if audios or qualities:
        qualities.append({"id": "audio", "label": QUALITY_LABELS["audio"], "height": 0,
                          "size": audio_size or (qualities[-1]["size"] if qualities else 0), "fps": 0})
    return qualities


def page_formats(items: list) -> list:
    """Formatos lidos da própria página do site (YouTube: dados do player; Instagram: versões e manifesto DASH),
    no mesmo formato do yt-dlp — só para montar o painel na hora, sem esperar a análise."""
    def num(v, hi):
        try:
            x = float(v or 0)
        except (TypeError, ValueError, OverflowError):
            return None
        return None if x != x or x < 0 or x > hi else x       # NaN, negativos, infinito e absurdos: descartados

    out = []
    for f in items[:120] if isinstance(items, list) else []:
        if not isinstance(f, dict):
            continue
        vals = [num(f.get("w"), 16384), num(f.get("h"), 16384), num(f.get("size"), 1e13), num(f.get("tbr"), 1e6), num(f.get("fps"), 1000)]
        if None in vals:
            continue
        w, h, size, tbr, fps = int(vals[0]), int(vals[1]), int(vals[2]), vals[3], vals[4]
        video, audio = bool(f.get("video")), bool(f.get("audio"))
        if not (video or audio) or (video and h <= 0):
            continue
        out.append({"width": w or None, "height": h or None, "vcodec": "page" if video else "none",
                    "acodec": "page" if audio else "none", "tbr": tbr or None, "abr": tbr if audio and not video else None,
                    "filesize": size or None, "fps": fps or None})
    return out


# ------------------------------------------------------------------ download
def format_options(quality: str, container: str, has_ffmpeg: bool) -> dict:
    """Formato do yt-dlp para a qualidade escolhida. A qualidade é o lado menor do vídeo, como os sites mostram
    ("1080" = 1080p, com o vídeo deitado ou em pé): o yt-dlp ordena por "res" (o lado menor) e fica com o maior até esse
    limite — ou o menor acima dele, se não houver. Assim a mesma escolha vale para vídeos deitados e em pé."""
    quality = quality or "best"
    if quality == "audio":
        container = container if container in AUDIO_CONTAINERS else "mp3"
        if not has_ffmpeg:
            return {"format": "ba[ext=m4a]/ba/b"}
        return {"format": "ba/b", "postprocessors": [{"key": "FFmpegExtractAudio", "preferredcodec": container,
                                                      "preferredquality": "192"}]}
    container = container if container in VIDEO_CONTAINERS else "mp4"
    try:
        limit = 0 if quality == "best" else max(0, int(quality))
    except (TypeError, ValueError):
        limit = 0
    res = [f"res:{limit}"] if limit else []
    if not has_ffmpeg:
        opts = {"format": f"b[ext={container}]/b"}
        if res:
            opts["format_sort"] = res
        return opts
    if container == "mp4":
        return {"format": "bv*+ba/b", "format_sort": (res or ["res"]) + ["fps", "vcodec:h264", "acodec:m4a"],
                "merge_output_format": "mp4/mkv", "postprocessors": [{"key": "FFmpegVideoRemuxer", "preferedformat": "mp4"}]}
    if container == "webm":
        opts = {"format": "bv*[ext=webm]+ba[ext=webm]/bv*+ba/b", "merge_output_format": "webm/mkv"}
    else:
        opts = {"format": "bv*+ba/b", "merge_output_format": "mkv",
                "postprocessors": [{"key": "FFmpegVideoRemuxer", "preferedformat": "mkv"}]}
    if res:
        opts["format_sort"] = res
    return opts


class _Cancelled(Exception):
    pass


class VideoDownloader:
    def __init__(self, item, settings, stop_event: threading.Event, rate_fn):
        self.item = item
        self.settings = settings
        self.stop = stop_event
        self.rate_fn = rate_fn
        self.final: str | None = None
        self.completed_bytes = 0
        self.info: dict = {}
        self.nice_name = ""

    def _options(self, tmp: Path, logger: _Logger) -> dict:
        opts = _base_options(self.settings, logger, getattr(self.item, "proxy", ""))
        opts.update({
            "paths": {"home": str(tmp), "temp": str(tmp)},
            "outtmpl": {"default": "%(title).120B.%(ext)s"},   # o nome final é decidido pelo Vortex (naming)
            "updatetime": False,          # o Vortex carimba a data correta ao concluir
            "continuedl": True,
            "windowsfilenames": True,
            "concurrent_fragment_downloads": max(1, min(int(self.item.connections or 4), 8)),
            "progress_hooks": [self._hook],
            "post_hooks": [self._post],
        })
        opts.update(format_options(self.item.video_quality, self.item.container,
                                   bool(opts.get("ffmpeg_location"))))
        rate = self.rate_fn()
        if rate:
            opts["ratelimit"] = rate
        return opts

    def _hook(self, d: dict):
        if self.stop.is_set():
            raise _Cancelled()
        info = d.get("info_dict") or {}
        if info and not self.info:
            self.info = info
            try:
                self.nice_name = naming.build(info, self.item.page_url or self.item.url,
                                              getattr(self.item, "page_title", ""))
            except Exception:  # noqa: BLE001
                log.exception("nome do arquivo")
                self.nice_name = ""
            if self.nice_name:
                self.item.title = self.nice_name
            # legenda do post (redes sociais): vira um .txt ao lado do vídeo, se ligado em Configurações › Redes sociais
            if not getattr(self.item, "caption", "") and naming.is_social(self.item.page_url or self.item.url,
                                                                         str(info.get("extractor_key") or "")):
                self.item.caption = str(info.get("description") or "")[:5000]
        if info.get("title") and not self.item.title:
            self.item.title = info["title"]
        if not self.item.thumbnail:
            self.item.thumbnail = _thumb(info)
        status = d.get("status")
        if status == "downloading":
            done = d.get("downloaded_bytes") or 0
            total = d.get("total_bytes") or d.get("total_bytes_estimate") or 0
            self.item.downloaded = int(self.completed_bytes + done)
            self.item.total = int(self.completed_bytes + total) if total else 0
            self.item.detail = ""
        elif status == "finished":
            self.completed_bytes += d.get("total_bytes") or d.get("downloaded_bytes") or 0
            self.item.detail = "Finalizando…"

    def _post(self, filename: str):
        self.final = filename

    _PRE_KEYS = ("format_id", "url", "ext", "vcodec", "acodec", "width", "height", "fps", "tbr", "abr", "filesize")

    def _preinfo(self) -> dict | None:
        """Formatos que a extensão já leu na página (Instagram: as versões do vídeo e o manifesto DASH, com os links da
        CDN). O yt-dlp baixa e junta vídeo e áudio direto deles, sem consultar o site de novo — é o que permite a
        qualidade mais alta (o vídeo em 1080p vem separado do áudio) sem depender da API do site."""
        pre = getattr(self.item, "preinfo", None)
        if not isinstance(pre, dict) or not isinstance(pre.get("formats"), list):
            return None
        headers = {"Referer": str(pre.get("referer") or self.item.page_url or "")[:2000]}
        if self.item.user_agent:
            headers["User-Agent"] = self.item.user_agent
        formats = []
        for i, f in enumerate(pre["formats"][:60]):
            if not isinstance(f, dict) or not str(f.get("url") or "").startswith("https://") or len(str(f["url"])) > 8192:
                continue
            g = {k: f[k] for k in self._PRE_KEYS if f.get(k) not in (None, "")}
            for k in ("width", "height", "fps", "tbr", "abr", "filesize"):
                if k in g and not isinstance(g[k], (int, float)):
                    g.pop(k)
            g["format_id"] = str(g.get("format_id") or f"f{i}")[:40]
            g.setdefault("ext", "mp4")
            g.setdefault("vcodec", "none")
            g.setdefault("acodec", "none")
            g["protocol"] = "https"
            g["http_headers"] = dict(headers)
            formats.append(g)
        if not formats:
            return None
        title = self.item.title or self.item.page_title or self.item.video_id or "video"
        return {"id": str(pre.get("id") or self.item.video_id or self.item.id)[:80].replace(":", "-"), "title": title,
                "formats": formats, "duration": self.item.duration or None, "thumbnail": self.item.thumbnail or None,
                "uploader": self.item.uploader or None, "description": self.item.caption or None,
                "webpage_url": self.item.page_url or self.item.url, "original_url": self.item.url,
                "extractor": str(pre.get("site") or "page").lower(), "extractor_key": str(pre.get("site") or "Page")}

    def run(self) -> Path:
        import importlib.util
        if importlib.util.find_spec("yt_dlp") is None:
            raise DownloadError("O componente yt-dlp não está instalado.")
        tmp = Path(self.item.temp_dir)
        tmp.mkdir(parents=True, exist_ok=True)
        pre = self._preinfo()
        if pre is not None:
            try:
                return self._run(tmp, pre)
            except DownloadStopped:
                raise
            except DownloadError as e:
                if self.stop.is_set():
                    raise DownloadStopped() from e
                # links da página expirados (ex.: ficou muito tempo na fila): lê de novo pelo link do post
                log.warning("download pelos links lidos na página falhou (%s): tentando pelo link do post", e)
                for p in tmp.iterdir():
                    if p.is_file():
                        try:
                            p.unlink()
                        except OSError:
                            pass
                self.final, self.completed_bytes, self.info = None, 0, {}
        return self._run(tmp, None)

    def _run(self, tmp: Path, pre: dict | None) -> Path:
        import yt_dlp
        logger = _Logger()
        self.item.detail = "Preparando…" if pre else "Analisando link…"
        index = (getattr(self.item, "preinfo", None) or {}).get("index") if pre is None else None
        index = index if isinstance(index, int) and 0 < index <= 1000 else None

        def fetch(o):
            if index:
                o = {**o, "playlist_items": str(int(index))}   # mídia N de um carrossel
            with _cookie_file(self.item.url) as cookie_path:
                if cookie_path:
                    o = {**o, "cookiefile": cookie_path}
                    o.pop("cookiesfrombrowser", None)
                with yt_dlp.YoutubeDL(o) as ydl:
                    if pre is not None:
                        ydl.process_ie_result(copy.deepcopy(pre), download=True)
                    else:
                        ydl.download([self.item.url])
        opts = None
        try:
            opts = self._options(tmp, logger)
            fetch(opts)
        except Exception as e:  # noqa: BLE001
            if self.stop.is_set():
                raise DownloadStopped() from e
            code, msg = classify_error(logger.errors[-1] if logger.errors else str(e))
            alt = (_without_settings_cookies(opts, self.settings, self.item.url)
                   if opts and code in _RETRY_WITHOUT_COOKIES and not self.final else None)
            if alt is None:
                err = DownloadError(msg)
                err.code = code
                raise err from e
            # o login do navegador falhou: baixa sem ele (vídeos públicos não precisam)
            log.warning("download com o login do navegador falhou (%s): tentando sem ele", code)
            self.item.detail = "Tentando sem o login do navegador…"
            logger = _Logger()
            alt["logger"] = logger
            try:
                fetch(alt)
            except Exception as e2:  # noqa: BLE001
                if self.stop.is_set():
                    raise DownloadStopped() from e2
                code2, msg2 = classify_error(logger.errors[-1] if logger.errors else str(e2))
                keep = code == "cookies" and code2 in ("login", "botcheck")
                err = DownloadError(msg if keep else msg2)
                err.code = code if keep else code2
                raise err from e2
        if self.stop.is_set():
            raise DownloadStopped()

        path = Path(self.final) if self.final else None
        if not path or not path.exists():
            files = [p for p in tmp.iterdir() if p.is_file() and p.suffix not in (".part", ".ytdl")]
            if not files:
                code, msg = classify_error(logger.errors[-1] if logger.errors else "")
                err = DownloadError(msg)
                err.code = code
                raise err
            path = max(files, key=lambda p: p.stat().st_mtime)
        self.item.detail = ""
        size = path.stat().st_size
        self.item.total = self.item.downloaded = size
        if self.item.filename_locked:
            self.item.filename = sanitize_filename(Path(self.item.filename).stem + path.suffix)
        elif self.nice_name:
            self.item.filename = sanitize_filename(self.nice_name + path.suffix)
        else:
            self.item.filename = sanitize_filename(path.name)
        return path
