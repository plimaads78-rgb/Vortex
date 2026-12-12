"""Ponto de entrada do Vortex."""
import json
import os
import sys
import tempfile
import time

from . import APP_NAME, VERSION, engine_update


def main():
    # O motor de vídeo atualizado precisa entrar no caminho antes de qualquer import do yt-dlp.
    engine_update.activate()

    if "--selftest" in sys.argv:
        return selftest()
    if "--geckotest" in sys.argv:
        return geckotest(sys.argv[sys.argv.index("--geckotest") + 1])

    from . import log, winapi
    log.setup()
    logger = log.get_logger("app")

    if sys.platform == "win32":
        try:
            import ctypes
            ctypes.windll.shell32.SetCurrentProcessExplicitAppUserModelID("Vortex.DownloadManager")
        except Exception:  # noqa: BLE001
            pass
        # Downloads, junções do FFmpeg e o Deno nunca devem disputar o processador com o que você está usando.
        winapi.lower_priority()

    from .config import Settings
    from .manager import DownloadManager
    from .server import BridgeServer
    from .service import VortexService
    from .video_engine import warm_up

    settings = Settings()
    port = int(settings.get("server_port"))
    intent = _browsers_intent()
    if BridgeServer.ping(port):
        BridgeServer.request_show(port, settings.get("token"), intent)
        return 0

    logger.info("Vortex %s iniciando (python %s)", VERSION, sys.version.split()[0])
    manager = DownloadManager(settings)
    service = VortexService(settings, manager)
    service.startup_intent = intent
    server = BridgeServer(settings, on_add=service.bridge_add, on_show=service.show_request,
                          on_probe=service.bridge_probe, on_pair=service.request_pair,
                          on_prefs=service.bridge_prefs, media_path=service.media_path,
                          media_key=service.media_key, on_hint=service.bridge_hint, on_check=service.bridge_check)
    try:
        server.start()
        service.media_base = f"http://127.0.0.1:{port}"
    except OSError:
        service.push("error", {"id": "", "name": "Integração com o navegador",
                               "error": f"A porta {port} está em uso. Altere em Configurações › Navegador.",
                               "code": "port"})
        server = None

    from . import updater
    seen = str(settings.get("last_version_seen") or "")
    # quem já usava o Vortex (assistente concluído) e ainda não tinha a versão anotada também está atualizando
    # aberto pelo instalador numa instalação nova (não atualização): o assistente com o tutorial da extensão no lugar do
    # changelog, mesmo que configurações de uma instalação antiga tenham ficado no computador
    fresh = "--installed" in sys.argv and "--updated" not in sys.argv
    service.fresh_install = fresh
    if not fresh and ("--updated" in sys.argv or (seen and seen != VERSION) or (not seen and settings.get("first_run_done"))):
        # a interface mostra as novidades desta versão (as betas anteriores à 1.0.0 tinham números maiores)
        beta = seen and updater.parse_version(seen) > updater.parse_version(VERSION)
        service.updated_from = "versão de testes" if beta else (seen or "anterior")
    updater.cleanup()                                # apaga instaladores baixados por atualizações
    settings.set("last_version_seen", VERSION)
    service.updater.start_background()

    warm_up()
    service.start_clipboard_monitor()
    engine_update.start_background(settings, on_update=lambda st: service.push("engine", st))

    from .desktop import DesktopApp
    app = DesktopApp(service, start_hidden="--minimized" in sys.argv)
    try:
        app.run(debug="--debug" in sys.argv)
    finally:
        if not app.quitting:
            manager.shutdown()
        if server:
            server.stop()
    return 0


def _browsers_intent() -> dict | None:
    """--browsers [tor|firefox|chrome…]: abre a janela "Onde usar o Vortex" (atalho do Tor Browser no menu Iniciar)."""
    if "--browsers" not in sys.argv:
        return None
    i = sys.argv.index("--browsers")
    focus = sys.argv[i + 1] if i + 1 < len(sys.argv) and not sys.argv[i + 1].startswith("--") else ""
    return {"open": "browsers", "focus": focus}


def selftest() -> int:
    """Verificação usada pelo teste automático do instalador (grava um JSON no TEMP)."""
    report = {"app": APP_NAME, "version": VERSION, "checks": {}}
    checks = report["checks"]

    def run(name, fn):
        t0 = time.time()
        try:
            checks[name] = {"ok": True, "value": fn()}
        except Exception as e:  # noqa: BLE001
            checks[name] = {"ok": False, "error": f"{type(e).__name__}: {e}"}
        checks[name]["ms"] = int((time.time() - t0) * 1000)

    from . import video_engine
    run("yt_dlp", lambda: video_engine.ytdlp_version())
    run("ffmpeg", lambda: video_engine.find_ffmpeg(_NoSettings()) or "")
    run("deno", lambda: video_engine.find_deno() or "")
    run("site_detection", lambda: {u: video_engine.is_supported(u) for u in (
        "https://www.youtube.com/watch?v=jNQXAC9IVRw", "https://vimeo.com/76979871",
        "https://x.com/a/status/1", "https://example.com/file.zip")})
    run("webview", lambda: __import__("webview").__name__)
    run("pystray", lambda: __import__("pystray").__name__ if sys.platform == "win32" else "n/a")
    run("ui_files", lambda: all((video_engine.resource_path("vortex/ui") / f).exists()
                                for f in ("index.html", "app.js", "app.css", "mini.html")))
    run("extension_folder", lambda: str(_extension_dir()))
    run("sparse_file", _sparse_check)
    run("naming", lambda: _naming_check())
    run("social", lambda: _social_check())
    run("telegram", _telegram_check)
    run("below_normal_priority", lambda: __import__("vortex.winapi", fromlist=["x"]).lower_priority())
    if "--network" in sys.argv:
        run("update_check", lambda: __import__("vortex.updater", fromlist=["x"]).Updater(_NoSettings()).check())
        run("probe_youtube", lambda: _probe("https://www.youtube.com/watch?v=jNQXAC9IVRw"))
    report["ok"] = all(c["ok"] for k, c in checks.items() if k != "probe_youtube")
    out = os.path.join(tempfile.gettempdir(), "vortex-selftest.json")
    with open(out, "w", encoding="utf-8") as f:
        json.dump(report, f, ensure_ascii=False, indent=2)
    return 0 if report["ok"] else 1


def geckotest(root: str) -> int:
    """Teste automático com um Tor Browser de verdade (sem a rede Tor ligada, como quem ainda não conectou):
    instala a extensão pelo mesmo caminho do botão "Instalar", abre o navegador e confere se ela fala com o Vortex.
    Grava vortex-geckotest.json no TEMP."""
    import subprocess
    from pathlib import Path

    from . import browsers, log
    from .config import Settings
    from .server import BridgeServer
    log.setup()
    report: dict = {"root": root, "ok": False}
    out = os.path.join(tempfile.gettempdir(), "vortex-geckotest.json")

    def finish(code: int) -> int:
        with open(out, "w", encoding="utf-8") as f:
            json.dump(report, f, ensure_ascii=False, indent=2)
        return code

    settings = Settings()
    hits: list = []
    server = BridgeServer(settings, on_add=lambda d: {}, on_show=lambda *a: None,
                          on_prefs=lambda data=None: (hits.append(dict(data or {})), {"ok": True, "ask": True})[1])
    try:
        server.start()
    except OSError as e:
        report["error"] = f"porta ocupada: {e}"
        return finish(1)
    tor_root = Path(root)
    exe = tor_root / "Browser" / "firefox.exe"
    profile = browsers.tor_profile(tor_root)
    env = dict(os.environ, TOR_SKIP_LAUNCH="1", TOR_SKIP_CONTROLPORTTEST="1", MOZ_HEADLESS="1")
    flags = 0x08000000 if sys.platform == "win32" else 0

    console = Path(tempfile.gettempdir()) / "vortex-geckotest-firefox.log"

    def run_browser(seconds: float, until=None):
        with open(console, "ab") as out_f:
            proc = subprocess.Popen([str(exe), "-headless", "-no-remote", "-profile", str(profile), "about:blank"],
                                    env=env, creationflags=flags, stdout=out_f, stderr=subprocess.STDOUT)
        t0 = time.time()
        while time.time() - t0 < seconds and not (until and until()):
            time.sleep(1)
        subprocess.run(["taskkill", "/F", "/T", "/PID", str(proc.pid)], capture_output=True, check=False) \
            if sys.platform == "win32" else proc.kill()
        time.sleep(3)
        return round(time.time() - t0, 1)

    if not profile.exists() or not (profile / "prefs.js").exists():   # primeira abertura cria o perfil
        profile.mkdir(parents=True, exist_ok=True)
        report["first_run_s"] = run_browser(25, until=lambda: (profile / "prefs.js").exists())
    info = {"key": "tor", "name": "Tor Browser", "family": "tor", "profile": str(profile)}
    report["install"] = browsers.install_gecko(info, settings)
    # só no teste: mensagens do navegador e das extensões vão para o log (diagnóstico quando algo falha)
    with open(profile / "user.js", "a", encoding="utf-8") as f:
        for k in ("browser.dom.window.dump.enabled", "devtools.console.stdout.chrome", "devtools.console.stdout.content",
                  "extensions.logging.enabled"):
            f.write(f'user_pref("{k}", true);\n')
    console.write_bytes(b"")
    try:
        report["permissions_file"] = json.loads((profile / "extension-preferences.json").read_text(encoding="utf-8"))
    except (OSError, ValueError) as e:
        report["permissions_file"] = str(e)
    report["browser_s"] = run_browser(90, until=lambda: bool(hits))
    report["hello"] = hits[:3]
    try:
        addons = json.loads((profile / "extensions.json").read_text(encoding="utf-8")).get("addons", [])
        report["addon"] = next(({k: a.get(k) for k in ("id", "version", "active", "userDisabled", "appDisabled", "softDisabled",
                                                       "signedState", "location", "type", "visible", "path")}
                                for a in addons if a.get("id") == "vortex-tor@vortex.local"), "não encontrada no extensions.json")
    except (OSError, ValueError) as e:
        report["addon"] = f"extensions.json: {e}"
    try:
        lines = console.read_text(encoding="utf-8", errors="replace").splitlines()
        keys = ("vortex", "Vortex", "addons.", "XPI", "WebExtension", "proxy", "signature", "Extension", "error", "Error")
        report["console"] = [ln[:300] for ln in lines if any(k in ln for k in keys)][-80:]
        report["console_lines"] = len(lines)
    except OSError:
        report["console"] = []
    report["connected"] = bool(hits)
    report["private_windows"] = bool(hits) and hits[0].get("incognito") is True
    report["ok"] = report["connected"] and report["private_windows"] and bool(report["install"].get("ok"))
    server.stop()
    return finish(0 if report["ok"] else 1)


class _NoSettings:
    def get(self, key, default=None):
        return default

    def set(self, key, value):
        pass


def _extension_dir():
    from pathlib import Path
    from .utils import resource_path
    for p in (resource_path("extension"), Path(sys.executable).parent / "extension"):
        if p.exists():
            return p
    raise FileNotFoundError("pasta extension não encontrada")


def _sparse_check():
    """O arquivo pré-alocado precisa ser esparso no NTFS (senão o disco trava ao baixar arquivos grandes)."""
    from . import winapi
    path = os.path.join(tempfile.gettempdir(), "vortex-sparse-test.part")
    try:
        with open(path, "wb") as f:
            ok = winapi.make_sparse(f)
            f.truncate(512 * 1024 * 1024)
            f.seek(500 * 1024 * 1024)
            t0 = time.time()
            f.write(b"x" * 65536)
            f.flush()
            ms = int((time.time() - t0) * 1000)
        return {"sparse": ok, "write_far_ms": ms} if sys.platform == "win32" else {"sparse": "n/a"}
    finally:
        try:
            os.remove(path)
        except OSError:
            pass


def _telegram_check():
    """Componentes da integração com o Telegram presentes no programa instalado."""
    import telethon
    from . import secure, telegram
    cases = {"https://t.me/canal_teste/123": {"username": "canal_teste", "msg": 123},
             "https://t.me/c/1234567890/45": {"channel": 1234567890, "msg": 45},
             "https://t.me/canal_teste/7/89": {"username": "canal_teste", "msg": 89},
             "https://t.me/joinchat/abc": None}
    for url, want in cases.items():
        got = telegram.parse_link(url)
        if got != want:
            raise AssertionError(f"{url}: {got}")
    if telegram.web_ref({"client": "k", "peer": "-1234567890", "msg": 5}) != {"msg": 5, "channel_or_chat": 1234567890}:
        raise AssertionError("referência do Telegram Web K")
    if not telegram._qr_data_uri("tg://login?token=teste").startswith("data:image/svg+xml"):
        raise AssertionError("QR code")
    if secure.unprotect(secure.protect(b"vortex")) != b"vortex":
        raise AssertionError("DPAPI")
    import importlib.util
    return {"telethon": telethon.__version__, "cryptg": importlib.util.find_spec("cryptg") is not None}


def _naming_check():
    from . import naming
    got = naming.build({"extractor_key": "Twitter", "uploader": "Brasil Paralelo", "uploader_id": "brasilparalelo",
                        "description": "Por que a história importa? https://t.co/x #historia", "id": "1"},
                       "https://x.com/brasilparalelo/status/1")
    if got != "@brasilparalelo - Por que a história importa #historia":
        raise AssertionError(got)
    return got


def _social_check():
    """Redes sociais: nome das mídias de um post, pasta de cada rede e o .txt da legenda."""
    from pathlib import PurePath
    from . import naming
    from .config import DEFAULT_CATEGORIES
    from .utils import destination_dir
    post = {"url": "https://www.instagram.com/p/ABC/", "author": "perfil", "text": "Dia de sol #praia", "id": "ABC"}
    name = naming.post_media_name(post, 2, 5, "jpg")
    if name != "@perfil - Dia de sol #praia (2 de 5).jpg":
        raise AssertionError(name)
    folders = [naming.social_folder(u) for u in ("https://www.instagram.com/p/x/", "https://x.com/a/status/1",
                                                  "https://pbs.twimg.com/media/a", "https://example.com/")]
    if folders != ["Instagram", "X", "X", ""]:
        raise AssertionError(folders)
    conf = {"download_dir": "C:/Vortex", "categories": DEFAULT_CATEGORIES}

    class _S:
        def get(self, k, d=None):
            return conf.get(k, d)
    dest = destination_dir(_S(), name, None, "", "Instagram")
    if PurePath(dest).parts[-2:] != ("Instagram", "Imagens"):
        raise AssertionError(str(dest))
    if naming.caption_file_stem("@perfil - Dia de sol #praia (2 de 5)") != "@perfil - Dia de sol #praia":
        raise AssertionError("legenda")
    return {"name": name, "folder": str(PurePath(*PurePath(dest).parts[-2:]))}


def _probe(url):
    from . import video_engine
    info = video_engine.probe(url, _NoSettings(), use_cache=False)
    return {"title": info.get("title"), "qualities": [q["id"] for q in info.get("qualities", [])]}


if __name__ == "__main__":
    sys.exit(main())
