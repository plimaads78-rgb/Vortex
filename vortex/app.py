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
                          media_key=service.media_key)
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
    if "--updated" in sys.argv or (seen and seen != VERSION) or (not seen and settings.get("first_run_done")):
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
    run("below_normal_priority", lambda: __import__("vortex.winapi", fromlist=["x"]).lower_priority())
    if "--network" in sys.argv:
        run("update_check", lambda: __import__("vortex.updater", fromlist=["x"]).Updater(_NoSettings()).check())
        run("probe_youtube", lambda: _probe("https://www.youtube.com/watch?v=jNQXAC9IVRw"))
    report["ok"] = all(c["ok"] for k, c in checks.items() if k != "probe_youtube")
    out = os.path.join(tempfile.gettempdir(), "vortex-selftest.json")
    with open(out, "w", encoding="utf-8") as f:
        json.dump(report, f, ensure_ascii=False, indent=2)
    return 0 if report["ok"] else 1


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


def _naming_check():
    from . import naming
    got = naming.build({"extractor_key": "Twitter", "uploader": "Brasil Paralelo", "uploader_id": "brasilparalelo",
                        "description": "Por que a história importa? https://t.co/x #historia", "id": "1"},
                       "https://x.com/brasilparalelo/status/1")
    if got != "@brasilparalelo - Por que a história importa #historia":
        raise AssertionError(got)
    return got


def _probe(url):
    from . import video_engine
    info = video_engine.probe(url, _NoSettings(), use_cache=False)
    return {"title": info.get("title"), "qualities": [q["id"] for q in info.get("qualities", [])]}


if __name__ == "__main__":
    sys.exit(main())
