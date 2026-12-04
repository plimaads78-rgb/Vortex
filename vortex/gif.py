"""Conversão para GIF ("Salvar como GIF" no menu do navegador).

Imagens animadas (WEBP, APNG, GIF) e estáticas passam pelo Pillow; vídeos (MP4, WEBM, MKV…) pelo FFmpeg, com
paleta otimizada em duas etapas para cores fiéis.
"""
import subprocess
import sys
from pathlib import Path

from .log import get_logger
from .utils import CREATE_NO_WINDOW

log = get_logger("gif")

# largura máxima, quadros por segundo, duração máxima (s)
PRESETS = {
    "leve": (480, 12, 20),
    "equilibrada": (720, 15, 30),
    "maxima": (1080, 24, 60),
}
IMAGE_EXT = {".webp", ".png", ".apng", ".jpg", ".jpeg", ".bmp", ".gif"}


class GifError(Exception):
    pass


def preset(settings) -> tuple[int, int, int]:
    return PRESETS.get(str(settings.get("gif_quality") or "maxima"), PRESETS["maxima"])


def convert(src: Path, settings, ffmpeg: str | None) -> Path:
    src = Path(src)
    out = src.with_suffix(".gif")
    if src.suffix.lower() == ".gif":
        return src
    max_w, fps, max_s = preset(settings)
    if src.suffix.lower() in IMAGE_EXT:
        try:
            return _with_pillow(src, out, max_w, max_s)
        except Exception as e:  # noqa: BLE001 — formatos que o Pillow não abre vão para o FFmpeg
            log.info("Pillow não converteu %s (%s); tentando o FFmpeg", src.name, e)
    if not ffmpeg:
        raise GifError("O FFmpeg não foi encontrado; reinstale o Vortex para converter vídeos em GIF.")
    return _with_ffmpeg(src, out, ffmpeg, max_w, fps, max_s)


def _with_pillow(src: Path, out: Path, max_w: int, max_s: int) -> Path:
    from PIL import Image, ImageSequence
    with Image.open(src) as im:
        frames, durations, total = [], [], 0
        for frame in ImageSequence.Iterator(im):
            d = int(frame.info.get("duration") or im.info.get("duration") or 100)
            if frames and total + d > max_s * 1000:
                break
            f = frame.convert("RGBA")
            if f.width > max_w:
                f = f.resize((max_w, round(f.height * max_w / f.width)), Image.LANCZOS)
            frames.append(f)
            durations.append(max(20, d))
            total += d
        if not frames:
            raise GifError("Imagem vazia.")
        frames[0].save(out, save_all=True, append_images=frames[1:], loop=0, duration=durations,
                       disposal=2, optimize=False)
    return out


def _with_ffmpeg(src: Path, out: Path, ffmpeg: str, max_w: int, fps: int, max_s: int) -> Path:
    graph = (f"fps={fps},scale='min({max_w},iw)':-2:flags=lanczos,split[a][b];"
             "[a]palettegen=max_colors=256:stats_mode=diff[p];[b][p]paletteuse=dither=sierra2_4a:diff_mode=rectangle")
    cmd = [ffmpeg, "-hide_banner", "-loglevel", "error", "-y", "-t", str(max_s), "-i", str(src),
           "-filter_complex", graph, "-loop", "0", str(out)]
    r = subprocess.run(cmd, capture_output=True, text=True, creationflags=CREATE_NO_WINDOW if sys.platform == "win32" else 0,
                       timeout=900)
    if r.returncode != 0 or not out.exists() or out.stat().st_size == 0:
        raise GifError("Não foi possível converter para GIF: " + (r.stderr or "").strip()[-300:])
    return out
