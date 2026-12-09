"""Navegadores do computador e instalação da extensão do Vortex em cada um.

- Chrome, Edge, Brave, Opera, Opera GX e Vivaldi: o Windows só permite extensões fora da loja pelo "modo do
  desenvolvedor", então a instalação é guiada (o Vortex abre a página certa, a pasta e copia o caminho).
- Tor Browser e Firefox ESR/Developer/Nightly: instalação automática — o Vortex grava a extensão no perfil, já
  conectada, e liga a preferência que aceita extensões não publicadas na loja da Mozilla.
- Firefox comum: a Mozilla só aceita extensões assinadas; fica o caminho manual (temporário).
"""
import json
import os
import re
import shutil
import subprocess
import sys
import zipfile
from configparser import ConfigParser
from pathlib import Path

from .log import get_logger
from .utils import resource_path

log = get_logger("navegadores")
IS_WIN = sys.platform == "win32"

FIREFOX_ID = "vortex@vortex.local"
TOR_ID = "vortex-tor@vortex.local"

CHROMIUM = [
    # chave, nome, caminhos relativos (Program Files / Program Files (x86) / AppData\Local), página de extensões
    ("chrome", "Google Chrome", [r"Google\Chrome\Application\chrome.exe"], "chrome://extensions"),
    ("edge", "Microsoft Edge", [r"Microsoft\Edge\Application\msedge.exe"], "edge://extensions"),
    ("brave", "Brave", [r"BraveSoftware\Brave-Browser\Application\brave.exe"], "brave://extensions"),
    ("opera", "Opera", [r"Programs\Opera\opera.exe", r"Opera\opera.exe"], "opera://extensions"),
    ("operagx", "Opera GX", [r"Programs\Opera GX\opera.exe", r"Opera GX\opera.exe"], "opera://extensions"),
    ("vivaldi", "Vivaldi", [r"Vivaldi\Application\vivaldi.exe"], "vivaldi://extensions"),
]
# pasta de dados (perfis) de cada navegador baseado no Chromium: (variável de ambiente, caminho)
USER_DATA = {
    "chrome": ("LOCALAPPDATA", r"Google\Chrome\User Data"),
    "edge": ("LOCALAPPDATA", r"Microsoft\Edge\User Data"),
    "brave": ("LOCALAPPDATA", r"BraveSoftware\Brave-Browser\User Data"),
    "vivaldi": ("LOCALAPPDATA", r"Vivaldi\User Data"),
    "opera": ("APPDATA", r"Opera Software\Opera Stable"),
    "operagx": ("APPDATA", r"Opera Software\Opera GX Stable"),
}
FIREFOXES = [
    ("firefox", "Mozilla Firefox", "Mozilla Firefox"),
    ("firefoxdev", "Firefox Developer Edition", "Firefox Developer Edition"),
    ("firefoxnightly", "Firefox Nightly", "Firefox Nightly"),
]


def _roots() -> list[Path]:
    out = []
    for var in ("PROGRAMFILES", "PROGRAMFILES(X86)", "LOCALAPPDATA", "PROGRAMW6432"):
        v = os.environ.get(var)
        if v and Path(v) not in out:
            out.append(Path(v))
    return out


def _home() -> Path:
    return Path(os.environ.get("USERPROFILE") or Path.home())


def extension_dirs() -> dict:
    """Pastas e pacotes da extensão que acompanham o Vortex."""
    base = Path(sys.executable).parent if getattr(sys, "frozen", False) else resource_path(".")
    chromium = base / "extension"
    if not chromium.exists():
        chromium = resource_path("extension")
    firefox = base / "extension-firefox"
    return {"chromium": chromium, "firefox": firefox,
            "xpi_firefox": base / "extension-firefox.xpi", "xpi_tor": base / "extension-tor.xpi"}


# ------------------------------------------------------------------ detecção
def _firefox_channel(install_dir: Path) -> str:
    try:
        text = (install_dir / "defaults" / "pref" / "channel-prefs.js").read_text(encoding="utf-8", errors="ignore")
        m = re.search(r'"app\.update\.channel"\s*,\s*"([^"]+)"', text)
        return m.group(1) if m else "release"
    except OSError:
        return "release"


def _firefox_profile() -> Path | None:
    base = Path(os.environ.get("APPDATA", "")) / "Mozilla" / "Firefox"
    ini = base / "profiles.ini"
    if not ini.exists():
        return None
    cp = ConfigParser(strict=False)
    cp.read(ini, encoding="utf-8")
    chosen = None
    for sec in cp.sections():          # [Install...] Default= aponta o perfil em uso pela instalação
        if sec.startswith("Install") and cp.get(sec, "Default", fallback=""):
            chosen = cp.get(sec, "Default")
            break
    if not chosen:
        for sec in cp.sections():
            if sec.startswith("Profile") and cp.get(sec, "Default", fallback="0") == "1":
                chosen = cp.get(sec, "Path", fallback="")
                if cp.get(sec, "IsRelative", fallback="1") == "1":
                    chosen = str(base / chosen)
                break
    if not chosen:
        return None
    p = Path(chosen)
    return p if p.is_absolute() else base / chosen


def find_tor(extra: str = "") -> Path | None:
    """Pasta do Tor Browser (ele é portátil: fica onde o usuário extraiu)."""
    home = _home()
    candidates = [Path(extra)] if extra else []
    for sub in ("Desktop", "OneDrive/Desktop", "OneDrive/Área de Trabalho", "Área de Trabalho", "Downloads", "", "Documents"):
        candidates.append(home / sub / "Tor Browser")
    for root in _roots() + [Path("C:/")]:
        candidates.append(root / "Tor Browser")
    for c in candidates:
        if c and (c / "Browser" / "firefox.exe").exists():
            return c
        if c and c.name.lower() == "browser" and (c / "firefox.exe").exists():
            return c.parent
    return None


def tor_profile(root: Path) -> Path:
    return root / "Browser" / "TorBrowser" / "Data" / "Browser" / "profile.default"


def profile_in_use(profile: Path) -> bool:
    """O Firefox/Tor segura o arquivo parent.lock enquanto está aberto."""
    lock = profile / "parent.lock"
    if not lock.exists():
        return False
    try:
        fd = os.open(str(lock), os.O_RDWR)
        os.close(fd)
        return False
    except OSError:
        return True


def _installed_xpi(profile: Path | None, ext_id: str) -> bool:
    return bool(profile) and (profile / "extensions" / f"{ext_id}.xpi").exists()


# ------------------------------------------------------------------ perfis dos navegadores Chromium
def _read_json(path: Path) -> dict:
    try:
        return json.loads(path.read_text(encoding="utf-8", errors="ignore"))
    except (OSError, ValueError):
        return {}


def _same_path(a: str, b: Path) -> bool:
    try:
        return os.path.normcase(os.path.normpath(str(a))) == os.path.normcase(os.path.normpath(str(b)))
    except (TypeError, ValueError):
        return False


def extension_state(profile_dir: Path, ext_folder: Path) -> str:
    """Situação da extensão do Vortex num perfil (só leitura das preferências do navegador):
    "installed", "disabled", "old" (instalada de outra pasta, ex.: versão antiga) ou "" (não instalada)."""
    other = False
    for name in ("Secure Preferences", "Preferences"):
        settings = ((_read_json(profile_dir / name).get("extensions") or {}).get("settings") or {})
        for entry in settings.values():
            if not isinstance(entry, dict):
                continue
            path = str(entry.get("path") or "")
            if not path:
                continue
            if _same_path(path, ext_folder):
                reasons = entry.get("disable_reasons")
                return "disabled" if (reasons and reasons != [0]) or entry.get("state") == 0 else "installed"
            manifest_name = str((entry.get("manifest") or {}).get("name") or "")
            if "vortex" in path.lower() or manifest_name.lower().startswith("vortex"):
                other = True
    return "old" if other else ""


def _side_profile_name(folder: Path, n: int) -> str:
    for f in folder.glob("*_sideprofile.json"):
        data = _read_json(f)
        for k in ("name", "profile_name", "title", "display_name"):
            if isinstance(data.get(k), str) and data[k].strip():
                return data[k].strip()
    return f"Perfil {n}"


def chromium_profiles(key: str, ext_folder: Path | None = None) -> list[dict]:
    """Perfis de um navegador Chromium, com a situação da extensão em cada um.

    Chrome, Edge, Brave e Vivaldi: "Local State" › profile.info_cache, aberto com --profile-directory.
    Opera e Opera GX: o perfil principal e os perfis extras em _side_profiles, abertos com --side-profile-name."""
    if key not in USER_DATA:
        return []
    env, rel = USER_DATA[key]
    root = Path(os.environ.get(env) or "") / rel
    if not root.is_dir():
        return []
    ext_folder = ext_folder or extension_dirs()["chromium"]
    out = []

    def add(pid: str, name: str, folder: Path, args: list, is_open=None, last=False):
        if (folder / "Preferences").exists() or (folder / "Secure Preferences").exists():
            out.append({"id": pid, "name": name, "args": args, "open": is_open, "last": last,
                        "ext": extension_state(folder, ext_folder)})

    state = (_read_json(root / "Local State").get("profile") or {})
    if key.startswith("opera"):
        main = root / "Default" if (root / "Default" / "Preferences").exists() else root
        add("", "Perfil principal", main, [], last=True)
        for base in {main / "_side_profiles", root / "_side_profiles"}:
            if base.is_dir():
                for n, d in enumerate(sorted(p for p in base.iterdir() if p.is_dir()), start=2):
                    add(d.name, _side_profile_name(d, n), d, [f"--side-profile-name={d.name}", "--with-feature:side-profiles"])
    else:
        cache = state.get("info_cache") or {}
        active = set(state.get("last_active_profiles") or [])
        last_used = state.get("last_used") or ""
        for pid, meta in cache.items():
            name = str((meta or {}).get("name") or (meta or {}).get("shortcut_name") or pid)
            add(pid, name, root / pid, [f"--profile-directory={pid}"], pid in active, pid == last_used)
        if not out:
            add("Default", "Padrão", root / "Default", ["--profile-directory=Default"])
    out.sort(key=lambda p: (not p["open"], not p["last"], p["name"].lower()))
    return out


def detect(settings=None) -> list[dict]:
    out = []
    if IS_WIN:
        for key, name, rels, page in CHROMIUM:
            exe = next((r / rel for r in _roots() for rel in rels if (r / rel).exists()), None)
            if exe:
                out.append({"key": key, "name": name, "family": "chromium", "exe": str(exe), "page": page,
                            "auto": False, "found": True, "profiles": chromium_profiles(key)})
        for key, name, folder in FIREFOXES:
            exe = next((r / folder / "firefox.exe" for r in _roots() if (r / folder / "firefox.exe").exists()), None)
            if exe:
                channel = _firefox_channel(exe.parent)
                prof = _firefox_profile()
                auto = channel != "release" and prof is not None
                out.append({"key": key, "name": name + (" ESR" if channel == "esr" else ""), "family": "firefox",
                            "exe": str(exe), "channel": channel, "profile": str(prof or ""), "auto": auto,
                            "installed": _installed_xpi(prof, FIREFOX_ID), "running": bool(prof) and profile_in_use(prof),
                            "found": True})
    tor = find_tor(settings.get("tor_browser_dir") if settings else "")
    if tor:
        prof = tor_profile(tor)
        out.append({"key": "tor", "name": "Tor Browser", "family": "tor", "exe": str(tor / "Browser" / "firefox.exe"),
                    "root": str(tor), "profile": str(prof), "auto": True, "installed": _installed_xpi(prof, TOR_ID),
                    "running": profile_in_use(prof), "found": True})
    else:
        out.append({"key": "tor", "name": "Tor Browser", "family": "tor", "found": False, "auto": True,
                    "note": "Não encontrei a pasta do Tor Browser. Indique onde ele está."})
    return out


# ------------------------------------------------------------------ instalação
def open_chromium(info: dict, profile: dict | None = None) -> dict:
    """Abre a página de extensões do navegador, no perfil escolhido (ou no aberto/mais recente), e devolve o caminho
    da extensão para colar. O Chromium não deixa programas instalarem extensões fora da loja sozinhos: o
    "Carregar sem compactação" é do próprio usuário."""
    folder = extension_dirs()["chromium"]
    profiles = info.get("profiles") or []
    prof = profile or (profiles[0] if profiles else None)
    args = list(prof.get("args") or []) if prof else []
    try:
        subprocess.Popen([info["exe"], *args, info["page"]])
    except OSError as e:
        log.warning("não abriu %s: %s", info.get("name"), e)
        return {"ok": False, "error": f"Não consegui abrir o {info.get('name')}."}
    return {"ok": True, "path": str(folder), "page": info["page"], "profile": (prof or {}).get("name", "")}


def _write_prefs(profile: Path, prefs: dict):
    """Acrescenta/atualiza preferências no user.js do perfil (lido a cada abertura do navegador)."""
    path = profile / "user.js"
    text = path.read_text(encoding="utf-8", errors="ignore") if path.exists() else ""
    lines = [ln for ln in text.splitlines() if not any(f'"{k}"' in ln for k in prefs)]
    lines.append("// Vortex: permite a extensão do Vortex (instalada pelo próprio programa)")
    for k, v in prefs.items():
        lines.append(f'user_pref("{k}", {json.dumps(v)});')
    path.write_text("\n".join(lines).strip() + "\n", encoding="utf-8")


def _xpi_with_pairing(src: Path, dest: Path, token: str, port: int):
    """Copia o pacote acrescentando o token: a extensão já chega conectada ao Vortex."""
    tmp = dest.with_suffix(".tmp")
    with zipfile.ZipFile(src) as zin, zipfile.ZipFile(tmp, "w", zipfile.ZIP_DEFLATED) as zout:
        for item in zin.infolist():
            if item.filename != "pair.json":
                zout.writestr(item, zin.read(item.filename))
        zout.writestr("pair.json", json.dumps({"token": token, "port": port}))
    os.replace(tmp, dest)


def install_gecko(info: dict, settings) -> dict:
    """Instala no Tor Browser ou no Firefox ESR/Developer/Nightly (navegador precisa estar fechado)."""
    profile = Path(info.get("profile") or "")
    if not profile.exists():
        return {"ok": False, "error": "Abra o navegador uma vez (para ele criar o perfil) e tente de novo."}
    if profile_in_use(profile):
        return {"ok": False, "code": "running", "error": f"Feche o {info['name']} e clique em Instalar de novo."}
    tor = info["family"] == "tor"
    xpis = extension_dirs()
    src = xpis["xpi_tor" if tor else "xpi_firefox"]
    if not src.exists():
        return {"ok": False, "error": "O pacote da extensão não foi encontrado. Reinstale o Vortex."}
    ext_dir = profile / "extensions"
    ext_dir.mkdir(exist_ok=True)
    ext_id = TOR_ID if tor else FIREFOX_ID
    _xpi_with_pairing(src, ext_dir / f"{ext_id}.xpi", str(settings.get("token")), int(settings.get("server_port")))
    _write_prefs(profile, {"xpinstall.signatures.required": False, "extensions.autoDisableScopes": 0,
                           "extensions.enabledScopes": 15})
    _allow_private_windows(profile, ext_id)
    # o navegador relê a pasta de extensões ao abrir (a lista das outras extensões, como a do Tor, fica intacta)
    try:
        (profile / "addonStartup.json.lz4").unlink()
    except OSError:
        pass
    log.info("extensão instalada em %s (%s)", info["name"], profile)
    return {"ok": True, "auto": True}


def _allow_private_windows(profile: Path, ext_id: str):
    """O Tor Browser só abre janelas privadas; sem esta permissão a extensão não age nas páginas dele.
    É a mesma marca que o Firefox grava ao ligar "Executar em janelas privadas" em about:addons."""
    path = profile / "extension-preferences.json"
    try:
        data = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}
        if not isinstance(data, dict):
            data = {}
    except (OSError, ValueError):
        data = {}
    rec = data.get(ext_id) if isinstance(data.get(ext_id), dict) else {}
    perms = list(rec.get("permissions") or [])
    if "internal:privateBrowsingAllowed" not in perms:
        perms.append("internal:privateBrowsingAllowed")
    data[ext_id] = {"permissions": perms, "origins": list(rec.get("origins") or []),
                    "data_collection": list(rec.get("data_collection") or [])}
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
    os.replace(tmp, path)


def launch(info: dict):
    try:
        subprocess.Popen([info["exe"]], cwd=str(Path(info["exe"]).parent))
    except OSError:
        pass


def remove_gecko(info: dict) -> bool:
    profile = Path(info.get("profile") or "")
    ext_id = TOR_ID if info.get("family") == "tor" else FIREFOX_ID
    try:
        (profile / "extensions" / f"{ext_id}.xpi").unlink()
        return True
    except OSError:
        return False


def copy_folder(src: Path, dest: Path):
    shutil.copytree(src, dest, dirs_exist_ok=True)
