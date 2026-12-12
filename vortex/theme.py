"""Cor de tema: o ícone do Vortex (bandeja, janela e atalhos) na cor escolhida pelo usuário.

O .exe guarda o ícone gravado no build e não muda; a bandeja, a janela e os atalhos do Menu Iniciar e da Área de
trabalho passam a usar um .ico gerado na hora, com a cor do tema. Cada cor ganha um arquivo próprio (caminho novo = o
Windows não reaproveita o ícone antigo guardado em cache)."""
from __future__ import annotations

import colorsys
import os
import re
import subprocess
import sys
from pathlib import Path

from .utils import resource_path

DEFAULT = "#ff0011"
PALETTE = [
    ("Vermelho vivo", "#ff0011"), ("Vortex clássico", "#f0303d"), ("Rubi", "#e0115f"), ("Rosa neon", "#ff3d8b"),
    ("Âmbar", "#ff7a00"), ("Violeta", "#9b5cff"), ("Azul elétrico", "#2f7bff"), ("Menta", "#14d39a"),
]


def clean(color: str) -> str:
    c = str(color or "").strip().lower()
    if re.fullmatch(r"#[0-9a-f]{3}", c):
        c = "#" + "".join(ch * 2 for ch in c[1:])
    return c if re.fullmatch(r"#[0-9a-f]{6}", c) else DEFAULT


def _rgb(color: str) -> tuple[int, int, int]:
    c = clean(color)
    return int(c[1:3], 16), int(c[3:5], 16), int(c[5:7], 16)


def tinted(color: str):
    """O ícone padrão com a parte colorida trocada pela cor do tema (o preto e o brilho ficam)."""
    from PIL import Image
    base = Image.open(resource_path("assets/vortex.png")).convert("RGBA")
    th, ts, tv = colorsys.rgb_to_hsv(*(v / 255 for v in _rgb(color)))
    # o vermelho original (#ff4d5a) tem S≈0,7 e V=1: a cor nova mantém a mesma relação de claridade
    src = []
    for r, g, b, a in base.getdata() if not hasattr(base, "get_flattened_data") else base.get_flattened_data():
        h, s, v = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
        if a and s > 0.3 and v > 0.03 and (h < 0.08 or h > 0.9):
            k = s / 0.7
            nr, ng, nb = colorsys.hsv_to_rgb(th, min(1.0, ts * k), min(1.0, v * max(tv, 0.55)))
            src.append((round(nr * 255), round(ng * 255), round(nb * 255), a))
        else:
            src.append((r, g, b, a))
    out = Image.new("RGBA", base.size)
    out.putdata(src)
    return out


def icon_dir() -> Path:
    root = Path(os.environ.get("APPDATA") or Path.home()) / "Vortex" / "icons"
    root.mkdir(parents=True, exist_ok=True)
    return root


def icon_file(color: str) -> Path:
    """O .ico da cor (gerado uma vez); os de cores antigas são apagados."""
    c = clean(color)
    target = icon_dir() / f"vortex-{c[1:]}.ico"
    if not target.exists():
        img = tinted(c)
        img.save(target, sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
    for old in icon_dir().glob("vortex-*.ico"):
        if old != target:
            try:
                old.unlink()
            except OSError:
                pass
    return target


def shortcut_paths() -> list[Path]:
    out = []
    for env in ("APPDATA", "PROGRAMDATA"):
        base = os.environ.get(env)
        if base:
            out.append(Path(base) / "Microsoft" / "Windows" / "Start Menu" / "Programs" / "Vortex.lnk")
    for env in ("USERPROFILE", "PUBLIC"):
        base = os.environ.get(env)
        if base:
            out.append(Path(base) / "Desktop" / "Vortex.lnk")
    return [p for p in out if p.exists()]


def update_shortcuts(ico: Path) -> int:
    """Aponta os atalhos do Vortex para o ícone da cor. Atalho sem permissão de escrita fica como está."""
    if sys.platform != "win32":
        return 0
    links = shortcut_paths()
    if not links:
        return 0
    ps = "; ".join(
        f"try {{ $s = $w.CreateShortcut('{str(p).replace(chr(39), chr(39) * 2)}'); "
        f"$s.IconLocation = '{str(ico).replace(chr(39), chr(39) * 2)},0'; $s.Save() }} catch {{ }}" for p in links)
    try:
        subprocess.run(["powershell", "-NoProfile", "-NonInteractive", "-Command", f"$w = New-Object -ComObject WScript.Shell; {ps}"],
                       capture_output=True, timeout=20, creationflags=0x08000000)
        subprocess.run(["ie4uinit.exe", "-show"], capture_output=True, timeout=20, creationflags=0x08000000)
    except (OSError, subprocess.SubprocessError):
        return 0
    return len(links)
