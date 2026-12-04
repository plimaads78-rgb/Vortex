"""Atualização do próprio Vortex.

As versões são publicadas nos Releases do repositório do Vortex no GitHub, depois de passar pelos testes automáticos
num Windows real.
Fluxo: verificar → perguntar ao usuário → baixar (com progresso) → conferir SHA-256 → instalar em silêncio →
o instalador reabre o Vortex com --updated → a interface mostra as novidades e os arquivos baixados são apagados.
"""
import hashlib
import os
import re
import shutil
import subprocess
import sys
import tempfile
import threading
import time
from pathlib import Path

import requests

from . import VERSION
from .log import get_logger

log = get_logger("atualizacao")

REPO = "plimaads78-rgb/Vortex"
API = f"https://api.github.com/repos/{REPO}"
CHECK_EVERY = 6 * 3600
HEADERS = {"Accept": "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "User-Agent": f"Vortex/{VERSION}"}


def parse_version(v: str) -> tuple:
    nums = re.findall(r"\d+", v or "")
    return tuple(int(n) for n in nums[:3]) + (0,) * (3 - len(nums[:3]))


def work_dir() -> Path:
    return Path(tempfile.gettempdir()) / "VortexUpdate"


def cleanup():
    """Apaga instaladores baixados em atualizações anteriores."""
    shutil.rmtree(work_dir(), ignore_errors=True)


class Updater:
    def __init__(self, settings, on_event=None):
        self.settings = settings
        self.on_event = on_event or (lambda kind, data: None)
        self.available: dict | None = None
        self.state = {"stage": "idle", "progress": 0.0, "error": "", "version": ""}
        self._lock = threading.Lock()
        self._thread = None

    # ------------------------------------------------------------ verificação
    def check(self, manual: bool = False) -> dict:
        try:
            r = requests.get(f"{API}/releases/latest", timeout=12, headers=HEADERS)
            if r.status_code == 404:          # nenhuma versão publicada ainda
                return {"ok": True, "latest": VERSION, "newer": False}
            r.raise_for_status()
            rel = r.json()
        except Exception as e:  # noqa: BLE001
            log.info("verificação de atualização falhou: %s", e)
            return {"ok": False, "error": "Não foi possível verificar agora. Confira a internet e tente de novo."}
        latest = str(rel.get("tag_name") or "").lstrip("v")
        assets = {a.get("name", ""): a for a in rel.get("assets") or []}
        setup = next((a for n, a in assets.items() if n.lower().startswith("vortex-setup") and n.lower().endswith(".exe")), None)
        sha = next((a for n, a in assets.items() if n.lower().endswith(".sha256")), None)
        newer = bool(setup) and parse_version(latest) > parse_version(VERSION)
        info = {"ok": True, "latest": latest, "newer": newer}
        if newer:
            self.available = {"version": latest, "notes": rel.get("body") or "", "url": setup["browser_download_url"],
                              "size": int(setup.get("size") or 0), "sha_url": sha["browser_download_url"] if sha else ""}
            info.update({k: v for k, v in self.available.items() if k not in ("url", "sha_url")})
            skipped = self.settings.get("update_skip") == latest
            if manual or not skipped:
                self.on_event("update", {k: v for k, v in self.available.items() if k not in ("url", "sha_url")})
        self.settings.set("update_checked_at", time.time())
        return info

    def start_background(self):
        def loop():
            time.sleep(25)
            while True:
                if self.settings.get("update_auto_check", True) and self.state["stage"] == "idle":
                    last = float(self.settings.get("update_checked_at") or 0)
                    if time.time() - last > CHECK_EVERY:
                        self.check()
                time.sleep(600)
        threading.Thread(target=loop, name="atualizacao", daemon=True).start()

    # ------------------------------------------------------------ download e instalação
    def _set(self, **kw):
        with self._lock:
            self.state.update(kw)

    def begin(self) -> bool:
        if not self.available or (self._thread and self._thread.is_alive()):
            return False
        self._set(stage="download", progress=0.0, error="", version=self.available["version"])
        self._thread = threading.Thread(target=self._run, name="atualizacao-download", daemon=True)
        self._thread.start()
        return True

    def _run(self):
        info = self.available
        folder = work_dir()
        folder.mkdir(parents=True, exist_ok=True)
        target = folder / f"Vortex-Setup-{info['version']}.exe"
        try:
            with requests.get(info["url"], stream=True, timeout=(15, 60), headers={"User-Agent": HEADERS["User-Agent"]}) as r:
                r.raise_for_status()
                total = int(r.headers.get("Content-Length") or info.get("size") or 0)
                done = 0
                digest = hashlib.sha256()
                with open(target, "wb") as f:
                    for chunk in r.iter_content(256 * 1024):
                        f.write(chunk)
                        digest.update(chunk)
                        done += len(chunk)
                        if total:
                            self._set(progress=min(1.0, done / total))
            self._set(stage="verify", progress=1.0)
            if info.get("sha_url"):
                expected = requests.get(info["sha_url"], timeout=15).text.split()[0].strip().lower()
                if expected != digest.hexdigest().lower():
                    raise RuntimeError("O arquivo baixado não confere com o publicado (SHA-256). Nada foi instalado.")
            self._set(stage="install")
            log.info("instalando atualização %s", info["version"])
            time.sleep(1.2)  # dá tempo da interface mostrar a etapa
            self.launch_installer(target)
            self._set(stage="restart")
            self.on_event("update_quit", {})
        except Exception as e:  # noqa: BLE001
            log.warning("atualização falhou: %s", e)
            self._set(stage="error", error=str(e) or "Falha ao baixar a atualização.")

    @staticmethod
    def launch_installer(path: Path):
        args = [str(path), "/VERYSILENT", "/SUPPRESSMSGBOXES", "/NORESTART", "/UPDATE"]
        if sys.platform == "win32":
            DETACHED, NEW_GROUP = 0x00000008, 0x00000200
            subprocess.Popen(args, creationflags=DETACHED | NEW_GROUP, close_fds=True, cwd=os.path.dirname(path))
        else:
            log.info("instalador (simulado fora do Windows): %s", " ".join(args))
