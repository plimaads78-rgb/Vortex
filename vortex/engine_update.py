"""Atualização automática do motor de vídeos (yt-dlp) sem reinstalar o Vortex.

Os sites mudam com frequência e o yt-dlp acompanha essas mudanças em novas versões.
O Vortex baixa a versão mais nova do PyPI para a pasta de dados e passa a usá-la
na próxima vez que abrir. A versão embutida no instalador continua como reserva.
"""
import io
import json
import shutil
import sys
import threading
import time
import urllib.request
import zipfile
from pathlib import Path

from .config import app_data_dir

PYPI = "https://pypi.org/pypi/{}/json"
PACKAGES = ("yt-dlp", "yt-dlp-ejs")
CHECK_INTERVAL = 24 * 3600

_status = {"active": None, "bundled": None, "latest": None, "pending": None, "checking": False,
           "error": "", "checked_at": 0}


def engine_root() -> Path:
    d = app_data_dir() / "engine"
    d.mkdir(parents=True, exist_ok=True)
    return d


def _vtuple(v: str) -> tuple:
    out = []
    for part in str(v or "0").split("."):
        digits = "".join(ch for ch in part if ch.isdigit())
        out.append(int(digits or 0))
    return tuple(out)


def bundled_version() -> str:
    try:
        from ._build_info import YTDLP_BUNDLED
        return YTDLP_BUNDLED
    except ImportError:
        pass
    try:
        from importlib.metadata import version
        return version("yt-dlp")
    except Exception:  # noqa: BLE001
        return "0"


def _current() -> dict:
    try:
        return json.loads((engine_root() / "current.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


def activate():
    """Chamado ANTES de qualquer import do yt_dlp: usa a versão baixada, se for mais nova."""
    bundled = bundled_version()
    _status["bundled"] = bundled
    _status["active"] = bundled
    cur = _current()
    path = engine_root() / cur.get("folder", "_")
    if cur.get("version") and _vtuple(cur["version"]) > _vtuple(bundled) and (path / "yt_dlp").is_dir():
        sys.path.insert(0, str(path))
        _status["active"] = cur["version"]


def status() -> dict:
    return dict(_status)


def _fetch_json(url: str) -> dict:
    req = urllib.request.Request(url, headers={"User-Agent": "Vortex"})
    with urllib.request.urlopen(req, timeout=20) as r:
        return json.load(r)


def _download_wheel(package: str) -> tuple[str, bytes]:
    data = _fetch_json(PYPI.format(package))
    version = data["info"]["version"]
    wheel = next((u for u in data["urls"] if u.get("packagetype") == "bdist_wheel"
                  and u["filename"].endswith("py3-none-any.whl")), None)
    if not wheel:
        raise RuntimeError(f"Pacote {package} sem wheel universal")
    req = urllib.request.Request(wheel["url"], headers={"User-Agent": "Vortex"})
    with urllib.request.urlopen(req, timeout=120) as r:
        return version, r.read()


def _extract(blob: bytes, dest: Path):
    dest_resolved = dest.resolve()
    with zipfile.ZipFile(io.BytesIO(blob)) as zf:
        for member in zf.namelist():
            target = (dest / member).resolve()
            if not str(target).startswith(str(dest_resolved)):
                raise RuntimeError("Arquivo inválido no pacote")
        zf.extractall(dest)


def check_and_update(settings, force: bool = False) -> dict:
    """Verifica o PyPI e baixa a versão nova. Retorna o status (a nova versão vale ao reabrir)."""
    if _status["checking"]:
        return status()
    now = time.time()
    if not force and (not settings.get("engine_auto_update")
                      or now - float(settings.get("engine_last_check") or 0) < CHECK_INTERVAL):
        return status()
    _status.update(checking=True, error="")
    try:
        latest = _fetch_json(PYPI.format("yt-dlp"))["info"]["version"]
        _status["latest"] = latest
        known = max((_status["active"] or "0", _current().get("version", "0")), key=_vtuple)
        if _vtuple(latest) > _vtuple(known):
            folder = f"yt-dlp-{latest}"
            dest = engine_root() / (folder + ".partial")
            shutil.rmtree(dest, ignore_errors=True)
            dest.mkdir(parents=True)
            for package in PACKAGES:
                _, blob = _download_wheel(package)
                _extract(blob, dest)
            final = engine_root() / folder
            shutil.rmtree(final, ignore_errors=True)
            dest.rename(final)
            (engine_root() / "current.json").write_text(json.dumps({"version": latest, "folder": folder}),
                                                        encoding="utf-8")
            for old in engine_root().iterdir():
                if old.is_dir() and old.name != folder and old.name != _active_folder():
                    shutil.rmtree(old, ignore_errors=True)
            _status["pending"] = latest
        settings.set("engine_last_check", now)
    except Exception as e:  # noqa: BLE001
        _status["error"] = f"Não foi possível verificar atualizações: {e}"
    finally:
        _status["checking"] = False
        _status["checked_at"] = now
    return status()


def _active_folder() -> str:
    for p in sys.path:
        if Path(p).parent == engine_root():
            return Path(p).name
    return ""


def start_background(settings, on_update=None):
    def loop():
        time.sleep(20)
        while True:
            before = _status.get("pending")
            check_and_update(settings)
            if on_update and _status.get("pending") and _status.get("pending") != before:
                on_update(status())
            time.sleep(3600)

    threading.Thread(target=loop, name="engine-update", daemon=True).start()
