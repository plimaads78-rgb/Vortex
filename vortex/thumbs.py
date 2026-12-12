"""Miniaturas guardadas no computador (não expiram como os links de Instagram/X).

Ordem: miniatura do site de origem → quadro do próprio vídeo (FFmpeg) → a própria imagem (Pillow).
"""
import subprocess
import sys
from pathlib import Path

import requests

from .config import app_data_dir
from .log import get_logger
from .utils import CREATE_NO_WINDOW

log = get_logger("miniaturas")

VIDEO_EXT = {".mp4", ".mkv", ".webm", ".mov", ".m4v", ".avi", ".flv", ".ts", ".wmv", ".3gp"}
IMAGE_EXT = {".jpg", ".jpeg", ".png", ".webp", ".gif", ".bmp", ".avif"}
AUDIO_EXT = {".mp3", ".m4a", ".flac", ".ogg", ".opus", ".wav", ".aac", ".wma"}
WIDTH = 480


def folder() -> Path:
    d = app_data_dir() / "thumbs"
    d.mkdir(parents=True, exist_ok=True)
    return d


def path_for(item_id: str) -> Path:
    return folder() / f"{item_id}.jpg"


def _save_image(src, dest: Path) -> bool:
    from PIL import Image
    with Image.open(src) as im:
        im.seek(0)
        im = im.convert("RGB")
        if im.width > WIDTH:
            im = im.resize((WIDTH, max(1, round(im.height * WIDTH / im.width))), Image.LANCZOS)
        im.save(dest, "JPEG", quality=84)
    return True


def make(item, ffmpeg: str | None) -> bool:
    """Gera a miniatura local de um download concluído. Devolve True se conseguiu."""
    dest = path_for(item.id)
    if dest.exists():
        return True
    remote = item.thumbnail if str(item.thumbnail or "").startswith(("http://", "https://")) else ""
    if remote:
        try:
            r = requests.get(remote, timeout=12, headers={"User-Agent": "Mozilla/5.0", "Referer": item.page_url or ""})
            if r.ok and r.content:
                tmp = dest.with_suffix(".src")
                tmp.write_bytes(r.content)
                try:
                    return _save_image(tmp, dest)
                finally:
                    tmp.unlink(missing_ok=True)
        except Exception as e:  # noqa: BLE001
            log.info("miniatura remota falhou (%s): %s", item.id, e)
    path = Path(item.save_path or "")
    if not path.exists():
        return False
    ext = path.suffix.lower()
    try:
        if ext in IMAGE_EXT:
            return _save_image(path, dest)
        if ext in VIDEO_EXT and ffmpeg:
            at = max(1.0, min(30.0, (item.duration or 10) * 0.15))
            cmd = [ffmpeg, "-hide_banner", "-loglevel", "error", "-y", "-ss", f"{at:.1f}", "-i", str(path),
                   "-frames:v", "1", "-vf", f"scale='min({WIDTH},iw)':-2", str(dest)]
            subprocess.run(cmd, capture_output=True, timeout=60,
                           creationflags=CREATE_NO_WINDOW if sys.platform == "win32" else 0)
            if not dest.exists():  # vídeo curto: tenta o primeiro quadro
                cmd[cmd.index("-ss") + 1] = "0"
                subprocess.run(cmd, capture_output=True, timeout=60,
                               creationflags=CREATE_NO_WINDOW if sys.platform == "win32" else 0)
            return dest.exists()
        if ext in AUDIO_EXT and ffmpeg:
            # capa embutida no arquivo de áudio (ID3/MP4/FLAC): vira a miniatura da lista e a capa do player
            cmd = [ffmpeg, "-hide_banner", "-loglevel", "error", "-y", "-i", str(path), "-an", "-frames:v", "1",
                   "-vf", f"scale='min({WIDTH},iw)':-2", str(dest)]
            subprocess.run(cmd, capture_output=True, timeout=60,
                           creationflags=CREATE_NO_WINDOW if sys.platform == "win32" else 0)
            return dest.exists() and dest.stat().st_size > 0
    except Exception as e:  # noqa: BLE001
        log.info("miniatura local falhou (%s): %s", item.id, e)
    return False


def remove(item_id: str):
    path_for(item_id).unlink(missing_ok=True)
