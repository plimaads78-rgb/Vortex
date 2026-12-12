"""Cor de tema: só a interface do Vortex muda de cor.

O ícone do Windows (barra de tarefas, atalhos, bandeja, janela) fica sempre o do instalador: trocar o ícone em tempo de
execução fazia o Windows mostrar um segundo botão na barra de tarefas quando o Vortex estava fixado e podia deixar o
atalho fixado sem ícone. A 1.8.0 fazia isso; `repair_shortcuts` desfaz o que ela mudou (uma vez)."""
from __future__ import annotations

import os
import re
import shutil
import subprocess
import sys
from pathlib import Path

DEFAULT = "#ff0011"


def clean(color: str) -> str:
    c = str(color or "").strip().lower()
    if re.fullmatch(r"#[0-9a-f]{3}", c):
        c = "#" + "".join(ch * 2 for ch in c[1:])
    return c if re.fullmatch(r"#[0-9a-f]{6}", c) else DEFAULT


def legacy_icon_dir() -> Path:
    """Pasta onde a 1.8.0 gerava os ícones coloridos."""
    return Path(os.environ.get("APPDATA") or Path.home()) / "Vortex" / "icons"


def _shortcuts() -> list[Path]:
    out: list[Path] = []
    appdata, programdata = os.environ.get("APPDATA"), os.environ.get("PROGRAMDATA")
    for base in (appdata, programdata):
        if base:
            out.append(Path(base) / "Microsoft" / "Windows" / "Start Menu" / "Programs" / "Vortex.lnk")
    for env in ("USERPROFILE", "PUBLIC"):
        base = os.environ.get(env)
        if base:
            out.append(Path(base) / "Desktop" / "Vortex.lnk")
    if appdata:   # atalhos fixados na barra de tarefas
        pinned = Path(appdata) / "Microsoft" / "Internet Explorer" / "Quick Launch" / "User Pinned" / "TaskBar"
        if pinned.is_dir():
            out += sorted(pinned.glob("*.lnk"))
    return [p for p in out if p.exists()]


def repair_shortcuts(app_dir: Path) -> int:
    """Atalhos que a 1.8.0 apontou para um ícone colorido voltam para o ícone do Vortex. Devolve quantos mudaram."""
    if sys.platform != "win32":
        return 0
    ico = Path(app_dir) / "Vortex.ico"
    target = f"{ico if ico.exists() else Path(app_dir) / 'Vortex.exe'},0"
    links = _shortcuts()
    q = lambda s: str(s).replace("'", "''")  # noqa: E731
    fixed = 0
    if links:
        ps = "; ".join(
            f"try {{ $s = $w.CreateShortcut('{q(p)}'); if ($s.IconLocation -like '*\\Vortex\\icons\\*') "
            f"{{ $s.IconLocation = '{q(target)}'; $s.Save(); 'x' }} }} catch {{ }}" for p in links)
        try:
            r = subprocess.run(["powershell", "-NoProfile", "-NonInteractive", "-Command", f"$w = New-Object -ComObject WScript.Shell; {ps}"],
                               capture_output=True, text=True, timeout=30, creationflags=0x08000000)
            fixed = r.stdout.count("x")
        except (OSError, subprocess.SubprocessError):
            return 0
    if fixed:
        try:
            subprocess.run(["ie4uinit.exe", "-show"], capture_output=True, timeout=20, creationflags=0x08000000)
        except (OSError, subprocess.SubprocessError):
            pass
    shutil.rmtree(legacy_icon_dir(), ignore_errors=True)
    return fixed
