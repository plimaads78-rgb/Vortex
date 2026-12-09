"""Funções utilitárias: nomes de arquivo, pastas, formatação e integração com o Windows."""
import os
import re
import subprocess
import sys
from pathlib import Path

from .config import OTHER

_INVALID = re.compile(r'[<>:"/\\|?*\x00-\x1f]')
_RESERVED = {"CON", "PRN", "AUX", "NUL", *(f"COM{i}" for i in range(1, 10)), *(f"LPT{i}" for i in range(1, 10))}
CREATE_NO_WINDOW = 0x08000000


# ---------------------------------------------------------------- arquivos

def resource_path(rel: str) -> Path:
    base = Path(getattr(sys, "_MEIPASS", Path(__file__).resolve().parent.parent))
    return base / rel


def file_ext(name: str) -> str:
    return Path(name or "").suffix.lower().lstrip(".")


def sanitize_filename(name: str, fallback: str = "download") -> str:
    name = _INVALID.sub("_", name or "").strip().rstrip(". ")
    if not name:
        name = fallback
    if Path(name).stem.upper() in _RESERVED:
        name = "_" + name
    if len(name) > 180:
        suffix = Path(name).suffix[:15]
        name = Path(name).stem[: 180 - len(suffix)] + suffix
    return name


def category_for(filename: str, categories: dict) -> str:
    ext = file_ext(filename)
    if ext:
        for cat, exts in categories.items():
            if ext in {e.lower().strip().lstrip(".") for e in exts}:
                return cat
    return OTHER


def destination_dir(settings, filename: str, override: str | None = None, category: str = "", social: str = "") -> Path:
    if override:
        return Path(override)
    base = Path(settings.get("download_dir"))
    if social and not category:   # rede social: Vortex\Instagram\Imagens, Vortex\X\Vídeos…
        return base / sanitize_filename(social) / category_for(filename, settings.get("categories"))
    if category:
        cat_path = Path(category)
        if cat_path.is_absolute():
            return cat_path
        folder = base / sanitize_filename(category)
        ext = file_ext(filename)
        if settings.get("subfolder_by_extension") and ext:
            folder = folder / ext.upper()
        return folder
    if not settings.get("organize_by_category"):
        return base
    folder = base / category_for(filename, settings.get("categories"))
    ext = file_ext(filename)
    if settings.get("subfolder_by_extension") and ext:
        folder = folder / ext.upper()
    return folder


def unique_path(path: Path) -> Path:
    if not path.exists():
        return path
    i = 2  # igual ao Windows Explorer: "nome (2).mp4"
    while True:
        candidate = path.with_name(f"{path.stem} ({i}){path.suffix}")
        if not candidate.exists():
            return candidate
        i += 1


def hide_folder(path: Path):
    if sys.platform == "win32":
        try:
            import ctypes
            ctypes.windll.kernel32.SetFileAttributesW(str(path), 0x02)
        except Exception:
            pass


# ---------------------------------------------------------------- formatação

def _num(v: float, decimals: int = 1) -> str:
    return f"{v:.{decimals}f}".replace(".", ",")


def human_size(n: float) -> str:
    if not n or n <= 0:
        return "—"
    units = ["B", "KB", "MB", "GB", "TB"]
    i = 0
    while n >= 1024 and i < len(units) - 1:
        n /= 1024
        i += 1
    return f"{int(n)} {units[i]}" if i == 0 else f"{_num(n, 2 if n < 10 else 1)} {units[i]}"


def human_speed(bps: float) -> str:
    return "" if not bps or bps < 1 else human_size(bps) + "/s"


def human_eta(seconds: float | None) -> str:
    if seconds is None or seconds < 0 or seconds > 99 * 3600:
        return ""
    s = int(seconds)
    if s < 60:
        return f"{s}s"
    if s < 3600:
        return f"{s // 60}m {s % 60:02d}s"
    return f"{s // 3600}h {(s % 3600) // 60:02d}m"


# ---------------------------------------------------------------- sistema

def open_path(path: str):
    if sys.platform == "win32":
        os.startfile(path)  # noqa: S606
    elif sys.platform == "darwin":
        subprocess.Popen(["open", path])
    else:
        subprocess.Popen(["xdg-open", path])


def reveal_in_folder(path: str):
    p = Path(path)
    if sys.platform == "win32":
        if p.is_file():
            subprocess.Popen(f'explorer /select,"{p}"')
        else:
            os.startfile(str(p if p.exists() else p.parent))  # noqa: S606
    else:
        open_path(str(p if p.is_dir() else p.parent))


def set_autostart(enabled: bool) -> bool:
    """Registra o Vortex para iniciar com o Windows (HKCU\\...\\Run)."""
    if sys.platform != "win32":
        return False
    try:
        import winreg
        key = winreg.OpenKey(winreg.HKEY_CURRENT_USER,
                             r"Software\Microsoft\Windows\CurrentVersion\Run", 0, winreg.KEY_SET_VALUE)
        with key:
            if enabled:
                if getattr(sys, "frozen", False):
                    cmd = f'"{sys.executable}" --minimized'
                else:
                    pyw = Path(sys.executable).with_name("pythonw.exe")
                    cmd = f'"{pyw}" -m vortex --minimized'
                winreg.SetValueEx(key, "Vortex", 0, winreg.REG_SZ, cmd)
            else:
                try:
                    winreg.DeleteValue(key, "Vortex")
                except FileNotFoundError:
                    pass
        return True
    except OSError:
        return False
