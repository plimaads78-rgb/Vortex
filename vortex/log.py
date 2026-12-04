"""Registro de diagnóstico do Vortex (%APPDATA%\\VortexDownloader\\logs\\vortex.log, com rotação)."""
import logging
import sys
import threading
import traceback
from logging.handlers import RotatingFileHandler

_ready = False
_lock = threading.Lock()


def log_dir():
    from .config import app_data_dir
    d = app_data_dir() / "logs"
    d.mkdir(parents=True, exist_ok=True)
    return d


def setup():
    """Liga o arquivo de log e a captura de exceções de threads. Pode ser chamado mais de uma vez."""
    global _ready
    with _lock:
        if _ready:
            return
        _ready = True
        root = logging.getLogger("vortex")
        root.setLevel(logging.INFO)
        try:
            h = RotatingFileHandler(log_dir() / "vortex.log", maxBytes=1_000_000, backupCount=3, encoding="utf-8")
            h.setFormatter(logging.Formatter("%(asctime)s %(levelname)-7s %(name)s [%(threadName)s] %(message)s"))
            root.addHandler(h)
        except OSError:
            root.addHandler(logging.NullHandler())

        def thread_hook(args):
            root.error("erro não tratado na thread %s:\n%s", args.thread.name if args.thread else "?",
                       "".join(traceback.format_exception(args.exc_type, args.exc_value, args.exc_traceback)))
        threading.excepthook = thread_hook


def get_logger(name: str) -> logging.Logger:
    return logging.getLogger(f"vortex.{name}")


def dump_threads(reason: str):
    """Grava no log o que cada thread estava fazendo — usado quando a janela para de responder."""
    frames = sys._current_frames()  # noqa: SLF001
    names = {t.ident: t.name for t in threading.enumerate()}
    out = [f"=== {reason} ==="]
    for ident, frame in frames.items():
        out.append(f"--- thread {names.get(ident, ident)}")
        out.extend(line.rstrip() for line in traceback.format_stack(frame)[-12:])
    get_logger("watchdog").warning("\n".join(out))
