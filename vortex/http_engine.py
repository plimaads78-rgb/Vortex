"""Motor de download HTTP multi-conexão.

- Divide o arquivo em segmentos e baixa cada um em uma conexão paralela.
- Divisão dinâmica: quando uma conexão termina, ela "rouba" metade do maior segmento restante.
- Retomada: o progresso de cada segmento é salvo e o download continua de onde parou.
"""
import mimetypes
import re
import shutil
import threading
from dataclasses import dataclass
from email.utils import parsedate_to_datetime
from pathlib import Path
from urllib.parse import unquote, urlparse

import requests
from requests.adapters import HTTPAdapter

from . import naming, winapi
from .log import get_logger
from .models import Segment
from .utils import sanitize_filename

log = get_logger("http")

CHUNK = 64 * 1024
MIN_SPLIT = 1024 * 1024      # nunca cria segmentos menores que 1 MiB
MAX_RETRIES = 8
TIMEOUT = (15, 30)
RETRYABLE = {408, 425, 429, 500, 502, 503, 504}


class DownloadStopped(Exception):
    """O download foi pausado/interrompido de propósito."""


HTML_TYPES = ("text/html", "application/xhtml+xml")
HTML_EXTS = (".html", ".htm", ".xhtml", ".mht", ".mhtml", ".shtml")


class DownloadError(Exception):
    """Falha definitiva do download, com um código que a interface usa para sugerir a solução."""

    def __init__(self, message: str = "", code: str = "generic"):
        super().__init__(message)
        self.code = code


def http_error(status: int) -> "DownloadError":
    code = {401: "expired", 403: "expired", 410: "expired", 404: "unavailable"}.get(status, "http")
    return DownloadError(http_error_message(status), code)


def http_error_message(code: int) -> str:
    if code in (401, 403):
        return f"Acesso negado ou link expirado (HTTP {code}). Gere o link novamente no site."
    if code == 404:
        return "Arquivo não encontrado no servidor (HTTP 404)."
    if code == 410:
        return "O link expirou (HTTP 410)."
    if code == 416:
        return "O servidor recusou a retomada (HTTP 416)."
    return f"O servidor respondeu com erro HTTP {code}."


def filename_from_cd(cd: str | None) -> str | None:
    if not cd:
        return None
    m = re.search(r"filename\*\s*=\s*([^']*)'[^']*'([^;]+)", cd, re.I)
    if m:
        try:
            return unquote(m.group(2).strip().strip('"'), encoding=m.group(1) or "utf-8")
        except LookupError:
            return unquote(m.group(2).strip().strip('"'))
    m = re.search(r'filename\s*=\s*"([^"]+)"', cd, re.I) or re.search(r"filename\s*=\s*([^;]+)", cd, re.I)
    if m:
        value = m.group(1).strip()
        try:
            value = value.encode("latin-1").decode("utf-8")
        except (UnicodeEncodeError, UnicodeDecodeError):
            pass
        return value
    return None


def name_from_url(url: str) -> str:
    path = unquote(urlparse(url).path or "")
    return path.rstrip("/").rsplit("/", 1)[-1] if path else ""


@dataclass
class ProbeResult:
    url: str
    total: int
    resumable: bool
    filename: str
    last_modified: float
    content_type: str


class HttpDownloader:
    def __init__(self, item, settings, bucket, stop_event: threading.Event):
        self.item = item
        self.settings = settings
        self.bucket = bucket
        self.stop = stop_event
        self.abort = threading.Event()
        self.lock = item.seg_lock
        self.error: Exception | None = None
        self.session = requests.Session()
        pool = max(16, int(item.connections) + 4)
        adapter = HTTPAdapter(pool_connections=4, pool_maxsize=pool, max_retries=0)
        self.session.mount("http://", adapter)
        self.session.mount("https://", adapter)
        if getattr(item, "proxy", ""):
            self.session.proxies = {"http": item.proxy, "https": item.proxy}
            self.session.trust_env = False

    # ------------------------------------------------------------ helpers
    def _halted(self) -> bool:
        return self.stop.is_set() or self.abort.is_set()

    def _headers(self) -> dict:
        h = {
            "User-Agent": self.item.user_agent or self.settings.get("user_agent"),
            "Accept": "*/*",
            "Accept-Encoding": "identity",
        }
        if self.item.referer:
            h["Referer"] = self.item.referer
        if self.item.cookies:
            h["Cookie"] = self.item.cookies
        return h

    def _sleep(self, seconds: float):
        self.stop.wait(seconds)

    # ------------------------------------------------------------ probe
    def probe(self) -> ProbeResult:
        attempt = 0
        while True:
            try:
                return self._probe_once()
            except DownloadError:
                raise
            except requests.RequestException as e:
                attempt += 1
                if attempt >= 4 or self.stop.is_set():
                    raise DownloadError(f"Não foi possível conectar: {e}", "network") from e
                self._sleep(2 * attempt)

    def _probe_once(self) -> ProbeResult:
        h = self._headers()
        h["Range"] = "bytes=0-"
        r = self.session.get(self.item.url, headers=h, stream=True, timeout=TIMEOUT, allow_redirects=True)
        try:
            if r.status_code >= 400:
                raise http_error(r.status_code)
            total, resumable = 0, False
            if r.status_code == 206:
                m = re.search(r"/(\d+)\s*$", r.headers.get("Content-Range", ""))
                if m:
                    total, resumable = int(m.group(1)), True
            else:
                total = int(r.headers.get("Content-Length") or 0)
            ctype = r.headers.get("Content-Type", "").split(";")[0].strip().lower()
            cd_name = filename_from_cd(r.headers.get("Content-Disposition"))
            name = cd_name or name_from_url(r.url) or name_from_url(self.item.url) or "download"
            # link que abre uma página (aviso, login, redirecionamento) em vez de um arquivo: não salva o HTML
            if ctype in HTML_TYPES and not cd_name and not name.lower().endswith(HTML_EXTS) \
                    and not str(getattr(self.item, "filename", "") or "").lower().endswith(HTML_EXTS):
                raise DownloadError("Este link abre uma página da web, não um arquivo.", "html_page")
            if not Path(name).suffix and ctype and ctype != "application/octet-stream":
                ext = mimetypes.guess_extension(ctype)
                if ext:
                    name += ext
            lm = 0.0
            if r.headers.get("Last-Modified"):
                try:
                    lm = parsedate_to_datetime(r.headers["Last-Modified"]).timestamp()
                except (TypeError, ValueError):
                    lm = 0.0
            return ProbeResult(r.url, total, resumable, sanitize_filename(name), lm, ctype)
        finally:
            r.close()

    # ------------------------------------------------------------ run
    def run(self) -> Path:
        item = self.item
        tmp = Path(item.temp_dir)
        tmp.mkdir(parents=True, exist_ok=True)
        part = tmp / "data.vtxpart"

        info = self.probe()
        if self.stop.is_set():
            raise DownloadStopped()

        if item.filename_locked:
            if not Path(item.filename).suffix and Path(info.filename).suffix:
                item.filename = sanitize_filename(item.filename + Path(info.filename).suffix)
        else:
            item.filename = naming.for_direct_file(info.filename, getattr(item, "page_title", ""))
        item.last_modified = info.last_modified
        self._check_space(tmp, info.total - (item.downloaded if info.resumable else 0))

        with self.lock:
            same_file = item.segments and info.resumable and info.total == item.total and part.exists()
            if not same_file:
                item.segments = []
                item.downloaded = 0
            item.total = info.total
            item.resumable = info.resumable

        if info.resumable and info.total > 0:
            if not item.segments:
                n = max(1, min(int(item.connections), info.total // MIN_SPLIT or 1))
                size = info.total // n
                segs = [Segment(i * size, (i + 1) * size - 1 if i < n - 1 else info.total - 1) for i in range(n)]
                with open(part, "wb") as f:
                    sparse = winapi.make_sparse(f)
                    f.truncate(info.total)
                log.info("pré-alocado %s (%d bytes, esparso=%s, %d conexões)", part.name, info.total, sparse, n)
                with self.lock:
                    item.segments = segs
                    item.downloaded = 0
            with self.lock:
                item.downloaded = sum(s.done for s in item.segments)
            self._run_segmented(info.url, part)
        else:
            self._run_single(info.url, part)

        if self.stop.is_set():
            raise DownloadStopped()
        if self.error:
            raise self.error
        return part

    @staticmethod
    def _check_space(folder: Path, needed: int):
        if needed <= 0:
            return
        try:
            free = shutil.disk_usage(folder).free
        except OSError:
            return
        if free < needed + 50 * 1024 * 1024:
            from .utils import human_size
            raise DownloadError(f"Espaço insuficiente no disco: faltam {human_size(needed - free + 50 * 1024 * 1024)}.",
                                "disk")

    # ------------------------------------------------------------ segmentado
    def _run_segmented(self, url: str, part: Path):
        with self.lock:
            for s in self.item.segments:
                s.owned = False
            pending = sum(1 for s in self.item.segments if s.remaining > 0)
        workers = []
        for _ in range(min(int(self.item.connections), pending)):
            t = threading.Thread(target=self._worker, args=(url, part), daemon=True)
            t.start()
            workers.append(t)
        for t in workers:
            t.join()
        if not self._halted():
            with self.lock:
                missing = sum(s.remaining for s in self.item.segments)
            if missing and not self.error:
                self.error = DownloadError("Download incompleto: o servidor encerrou as conexões.")

    def _next_segment(self) -> Segment | None:
        with self.lock:
            segs = self.item.segments
            for s in segs:
                if not s.owned and s.remaining > 0:
                    s.owned = True
                    return s
            candidates = [s for s in segs if s.owned and s.remaining >= 2 * MIN_SPLIT]
            if not candidates:
                return None
            big = max(candidates, key=lambda s: s.remaining)
            pos = big.start + big.done
            mid = pos + big.remaining // 2
            new = Segment(mid, big.end)
            new.owned = True
            big.end = mid - 1
            segs.append(new)
            segs.sort(key=lambda s: s.start)
            return new

    def _worker(self, url: str, part: Path):
        while not self._halted():
            seg = self._next_segment()
            if seg is None:
                return
            try:
                self._download_segment(url, part, seg)
            except Exception as e:  # noqa: BLE001
                with self.lock:
                    if self.error is None:
                        self.error = e if isinstance(e, DownloadError) else DownloadError(str(e))
                self.abort.set()
                return

    def _download_segment(self, url: str, part: Path, seg: Segment):
        retries = 0
        while not self._halted():
            with self.lock:
                pos, end = seg.start + seg.done, seg.end
            if pos > end:
                return
            try:
                h = self._headers()
                h["Range"] = f"bytes={pos}-{end}"
                with self.session.get(url, headers=h, stream=True, timeout=TIMEOUT) as r:
                    if r.status_code == 200 and pos == 0:
                        pass  # servidor ignorou Range, mas estamos no início: serve
                    elif r.status_code != 206:
                        if r.status_code in RETRYABLE:
                            raise requests.ConnectionError(f"HTTP {r.status_code}")
                        if r.status_code >= 400:
                            raise http_error(r.status_code)
                        raise DownloadError("O servidor deixou de aceitar download em partes.")
                    with open(part, "r+b") as f:
                        f.seek(pos)
                        for chunk in r.iter_content(CHUNK):
                            if self._halted():
                                return
                            if not chunk:
                                continue
                            with self.lock:
                                cur, end = seg.start + seg.done, seg.end
                            if cur > end:
                                return
                            if len(chunk) > end - cur + 1:
                                chunk = chunk[: end - cur + 1]
                            self.bucket.consume(len(chunk), self.stop)
                            f.write(chunk)
                            with self.lock:
                                seg.done += len(chunk)
                                self.item.downloaded += len(chunk)
                            retries = 0
                with self.lock:
                    if seg.start + seg.done > seg.end:
                        return
                raise requests.ConnectionError("conexão encerrada antes do fim do segmento")
            except DownloadError:
                raise
            except (requests.RequestException, OSError) as e:
                retries += 1
                if retries > MAX_RETRIES:
                    raise DownloadError(f"Falha de conexão após várias tentativas: {e}", "network") from e
                self._sleep(min(2 ** retries, 30))

    # ------------------------------------------------------------ fluxo único
    def _run_single(self, url: str, part: Path):
        """Servidor sem suporte a partes: baixa em uma conexão (retomada reinicia do zero)."""
        retries = 0
        while not self._halted():
            with self.lock:
                self.item.downloaded = 0
            try:
                with self.session.get(url, headers=self._headers(), stream=True, timeout=TIMEOUT) as r:
                    if r.status_code >= 400:
                        if r.status_code in RETRYABLE:
                            raise requests.ConnectionError(f"HTTP {r.status_code}")
                        raise http_error(r.status_code)
                    with open(part, "wb") as f:
                        for chunk in r.iter_content(CHUNK):
                            if self._halted():
                                return
                            if not chunk:
                                continue
                            self.bucket.consume(len(chunk), self.stop)
                            f.write(chunk)
                            with self.lock:
                                self.item.downloaded += len(chunk)
                total = self.item.total
                if total and self.item.downloaded < total:
                    raise requests.ConnectionError("conexão encerrada antes do fim")
                if not total:
                    self.item.total = self.item.downloaded
                return
            except DownloadError:
                raise
            except (requests.RequestException, OSError) as e:
                retries += 1
                if retries > MAX_RETRIES:
                    raise DownloadError(f"Falha de conexão após várias tentativas: {e}", "network") from e
                self._sleep(min(2 ** retries, 30))
