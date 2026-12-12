"""Aplicativo de desktop: janelas (pywebview / WebView2), bandeja e a API usada pela interface."""
import json
import queue
import subprocess
import sys
import threading
import time
import webbrowser
from pathlib import Path

from . import APP_NAME, engine_update, log, theme, winapi
from .utils import open_path, resource_path, reveal_in_folder, set_autostart

logger = log.get_logger("janela")
TOAST_W, TOAST_H = 356, 92
MINI_TITLE, TOAST_TITLE = "Vortex — progresso", "Vortex — aviso"


def _fmt_size(n: float) -> str:
    if not n:
        return ""
    units = ["B", "KB", "MB", "GB", "TB"]
    i = 0
    while n >= 1024 and i < len(units) - 1:
        n /= 1024
        i += 1
    return f"{n:.1f} {units[i]}".replace(".", ",") if i else f"{int(n)} B"

UI_DIR = resource_path("vortex/ui")


class Api:
    """Métodos chamados pelo JavaScript (window.pywebview.api.*). Atributos privados não são expostos."""

    def __init__(self, app: "DesktopApp"):
        self._app = app
        self._svc = app.service
        self._m = app.service.manager
        self._s = app.service.settings

    # estado
    def state(self, last_event=0, known_sig=""):
        return self._svc.state(last_event, known_sig)

    def info(self):
        return self._svc.info()

    def mini_state(self, last_event=0):
        active = [self._svc.item_view(i) for i in self._m.items if i.status == "downloading"]
        events = []   # avisos ficam no cartão de notificação; a mini-janela mostra só o progresso
        return {"items": active, "events": events, "visible": self._app._mini_visible}

    # downloads
    def probe(self, url):
        return self._svc.probe(url)

    def add(self, data):
        return self._svc.add(data or {})

    def start(self, ids):
        self._m.start(ids)
        return True

    def pause(self, ids):
        self._m.pause(ids)
        return True

    def restart(self, ids):
        self._m.restart(ids)
        return True

    def remove(self, ids, delete_files=False):
        self._m.remove(ids, bool(delete_files))
        return True

    def start_all(self):
        self._m.start_all()
        return True

    def pause_all(self):
        self._m.pause_all()
        return True

    def clear_completed(self):
        self._m.clear_completed()
        return True

    def move_before(self, item_id, target_id=None):
        self._m.move_before(item_id, target_id)
        return True

    def refresh_link(self, item_id):
        page = self._m.refresh_link(item_id)
        if page:
            webbrowser.open(page)
        return page

    def retry_as(self, item_id, kind):
        item = self._m.get(item_id)
        if item and kind in ("http", "video"):
            item.kind = kind
            self._m.restart([item_id])
        return True

    # arquivos e pastas
    def open_file(self, item_id):
        item = self._m.get(item_id)
        if item and item.save_path and Path(item.save_path).exists():
            open_path(item.save_path)
        return True

    def open_folder(self, item_id):
        item = self._m.get(item_id)
        if item and item.save_path:
            reveal_in_folder(item.save_path)
        return True

    def open_downloads(self):
        folder = Path(self._s.get("download_dir"))
        folder.mkdir(parents=True, exist_ok=True)
        open_path(str(folder))
        return True

    def open_url(self, url):
        if str(url).lower().startswith(("http://", "https://")):
            webbrowser.open(url)
        return True

    def pick_folder(self):
        import webview
        res = self._app.main.create_file_dialog(webview.FOLDER_DIALOG)
        return res[0] if res else ""

    def _ask_folder(self, start: str = "") -> str:
        import webview
        start = start if start and Path(start).is_dir() else ""
        try:
            res = self._app.main.create_file_dialog(webview.FOLDER_DIALOG, directory=start)
        except TypeError:   # versões do pywebview sem "directory"
            res = self._app.main.create_file_dialog(webview.FOLDER_DIALOG)
        if not res:
            return ""
        return res[0] if isinstance(res, (list, tuple)) else str(res)

    def move_items(self, ids):
        """"Mover para outra pasta…": pergunta a pasta (abre na pasta atual do primeiro) e move."""
        items = [i for i in (self._m.get(x) for x in (ids or [])) if i]
        if not items:
            return {"ok": False, "cancelled": True}
        first = items[0]
        start = str(Path(first.save_path).parent) if first.save_path else first.save_dir or str(self._s.get("download_dir"))
        folder = self._ask_folder(start)
        if not folder:
            return {"ok": False, "cancelled": True}
        return {"ok": True, **self._m.move_items([i.id for i in items], folder)}

    def download_dir_plan(self, old, new):
        """Quantos downloads da lista estão na pasta antiga (para perguntar se vão junto para a nova)."""
        items = self._m.root_items(str(old or ""), str(new or ""))
        size = 0
        for i in items:
            try:
                size += Path(i.save_path).stat().st_size
            except OSError:
                pass
        return {"count": len(items), "size": size}

    def download_dir_move(self, old, new):
        return {"ok": True, **self._m.move_root(str(old or ""), str(new or ""))}

    def pick_file(self):
        import webview
        res = self._app.main.create_file_dialog(webview.OPEN_DIALOG, file_types=("Cookies (*.txt)", "Todos (*.*)"))
        return res[0] if res else ""

    def copy_text(self, text):
        self._svc.ignore_clipboard(str(text or ""))
        if winapi.IS_WIN:
            subprocess.run("clip", input=str(text).encode("utf-16-le"), check=False,
                           creationflags=0x08000000)
        return True

    # configurações
    def settings_get(self):
        return self._s.all()

    def settings_save(self, values):
        values = dict(values or {})
        if "autostart" in values and bool(values["autostart"]) != bool(self._s.get("autostart")):
            set_autostart(bool(values["autostart"]))
        self._s.update(values)
        self._m.apply_speed_limit()
        return True

    def toggle_limit(self):
        self._s.set("speed_limit_enabled", not self._s.get("speed_limit_enabled"))
        self._m.apply_speed_limit()
        return True

    def first_run_done(self):
        self._s.set("first_run_done", True)
        return True

    def theme_apply(self, color):
        """Cor de tema: grava e repinta bandeja, janela e atalhos (em segundo plano)."""
        c = theme.clean(color)
        self._s.set("theme_color", c)
        threading.Thread(target=self._app.apply_theme, args=(c, True), name="theme", daemon=True).start()
        return c

    # extensão
    def pair_answer(self, req_id, allowed):
        self._svc.pair_answer(req_id, bool(allowed))
        if allowed:
            self._s.set("extension_paired", True)
        return True

    def extension_setup(self):
        folder = Path(sys.executable).parent / "extension"
        if not folder.exists():
            folder = resource_path("extension")
        browser = winapi.open_extensions_page()
        if winapi.IS_WIN and folder.exists():
            subprocess.Popen(f'explorer "{folder}"')
        self.copy_text(str(folder))
        return {"browser": browser, "path": str(folder)}

    def open_logs(self):
        open_path(str(log.log_dir()))
        return True

    # navegadores
    def browsers_list(self):
        from . import browsers
        found = browsers.detect(self._s)
        paired = {p.get("browser") for p in (self._s.get("paired_browsers") or [])}
        for b in found:
            b["paired"] = b["name"].replace(" ESR", "") in paired or (b["key"] == "tor" and "Tor Browser" in paired)
        dirs = browsers.extension_dirs()
        return {"browsers": found, "manual": {"chromium": str(dirs["chromium"]), "firefox": str(dirs["firefox"]),
                                               "xpi": str(dirs["xpi_firefox"]), "xpi_tor": str(dirs["xpi_tor"])}}

    def browsers_install(self, key, launch=True, profile_id=None):
        from . import browsers
        info = next((b for b in browsers.detect(self._s) if b["key"] == key and b.get("found")), None)
        if not info:
            return {"ok": False, "error": "Navegador não encontrado."}
        self._s.set("browsers_asked", True)
        if info["family"] == "chromium":
            prof = None
            if profile_id is not None:
                prof = next((p for p in info.get("profiles") or [] if p["id"] == profile_id), None)
                if prof is None:
                    return {"ok": False, "error": "Esse perfil não foi encontrado. Atualize a lista."}
            res = browsers.open_chromium(info, prof)
            if res.get("ok"):
                self.copy_text(res["path"])
            return res
        if not info.get("auto"):
            return {"ok": False, "code": "signed", "error": "O Firefox comum só aceita extensões assinadas pela Mozilla."}
        res = browsers.install_gecko(info, self._s)
        if res.get("ok"):
            self._svc._remember_browser(info["name"].replace(" ESR", ""), f"vortex-install:{key}")
            if launch:
                browsers.launch(info)
        return res

    def browsers_pick_tor(self):
        import webview
        res = self._app.main.create_file_dialog(webview.FOLDER_DIALOG)
        if not res:
            return {"ok": False}
        from . import browsers
        root = browsers.find_tor(res[0])
        if not root:
            return {"ok": False, "error": "Essa pasta não tem o Tor Browser (procure a pasta que contém “Browser”)."}
        self._s.set("tor_browser_dir", str(root))
        return {"ok": True, "path": str(root)}

    def browsers_done(self):
        self._s.set("browsers_asked", True)
        return True

    def open_path(self, path):
        p = Path(str(path))
        if p.exists():
            if p.is_file():
                reveal_in_folder(str(p))
            else:
                open_path(str(p))
        return True

    def engine_check(self):
        return engine_update.check_and_update(self._s, force=True)

    # janelas
    def set_fullscreen(self, on):
        """Tela cheia de verdade para o player (some a barra de título e o X da janela)."""
        on = bool(on)
        win = self._app.main
        if win is None or bool(getattr(self._app, "_fullscreen", False)) == on:
            return on
        try:
            win.toggle_fullscreen()
            self._app._fullscreen = on
        except Exception:  # noqa: BLE001
            logger.exception("tela cheia")
        return bool(getattr(self._app, "_fullscreen", False))

    def set_focus(self, focused):
        self._svc.ui_focused = bool(focused)
        if focused:
            self._app.hide_mini()
        return True

    def show_main(self):
        self._app.show_main()
        return True

    def mini_hide(self):
        self._app.hide_mini()
        return True

    def mini_download(self, url):
        self._app.show_main()
        self._svc.push("open_add", {"url": url})
        return True

    # notificações
    def toast_hover(self, on=False):
        self._app.toast_hover(bool(on))
        return True

    def toast_action(self, kind="", value=""):
        """Botão do cartão: "Baixar" no aviso de link copiado."""
        self._app.hide_toast()
        if kind == "offer" and value:
            self._app.show_main()
            self._svc.push("open_add", {"url": str(value)})
        return True

    def toast_click(self, item_id="", kind=""):
        self._app.hide_toast()
        if kind == "offer":
            return self.toast_action("offer", item_id)
        item = self._m.get(item_id) if item_id else None
        if item and kind == "completed" and item.save_path and Path(item.save_path).exists():
            open_path(item.save_path)
        else:
            self._app.show_main()
            if item_id:
                self._svc.push("select", {"id": item_id})
        return True

    def test_notification(self, kind="completed"):
        if kind == "offer":
            self._app.on_notice("offer", {"url": "https://exemplo.com/video.mp4", "site": "exemplo.com", "video": True}, force=True)
            return True
        fake = {"id": "", "name": "Exemplo de notificação.mp4", "site": "vortex", "total": 52_428_800,
                "thumbnail": "", "error": "Link expirado", "status": kind}
        self._app.on_toast(kind, fake, force=True)
        return True

    def pick_sound(self):
        import webview
        res = self._app.main.create_file_dialog(webview.OPEN_DIALOG, file_types=("Sons (*.wav;*.mp3)", "Todos (*.*)"))
        return res[0] if res else ""

    # atualização do Vortex
    def update_check(self):
        return self._svc.updater.check(manual=True)

    def changelog(self):
        from .service import changelog_all
        return changelog_all()

    # Telegram (conta do usuário dentro do Vortex)
    def telegram_status(self):
        from . import telegram
        return telegram.service().status()

    def telegram_credentials(self, api_id="", api_hash=""):
        from . import telegram
        return telegram.service().set_credentials(api_id, api_hash)

    def telegram_login_qr(self):
        from . import telegram
        return telegram.service().login_qr()

    def telegram_login_phone(self, phone=""):
        from . import telegram
        return telegram.service().login_phone(phone)

    def telegram_login_code(self, code=""):
        from . import telegram
        return telegram.service().login_code(code)

    def telegram_login_password(self, password=""):
        from . import telegram
        return telegram.service().login_password(password)

    def telegram_login_cancel(self):
        from . import telegram
        return telegram.service().login_cancel()

    def telegram_logout(self):
        from . import telegram
        return telegram.service().logout()

    def telegram_open_apps(self):
        from . import telegram
        webbrowser.open(telegram.APPS_URL)
        return True

    def open_releases(self):
        webbrowser.open("https://github.com/plimaads78-rgb/Vortex/releases/latest")
        return True

    def update_begin(self):
        return self._svc.updater.begin()

    def update_skip(self, version):
        self._s.set("update_skip", str(version or ""))
        return True


class DesktopApp:
    def __init__(self, service, start_hidden: bool = False):
        self.service = service
        self.start_hidden = start_hidden
        self.main = None
        self.mini = None
        self.tray = None
        self.quitting = False
        self._mini_visible = False
        self._hwnd = 0
        # Operações de janela nunca bloqueiam quem as pede (fila, servidor, área de transferência):
        # uma única thread as entrega à interface, em ordem.
        self._ui_jobs: queue.Queue = queue.Queue()
        threading.Thread(target=self._ui_worker, name="ui-jobs", daemon=True).start()
        self.toast = None
        self._hwnds: dict[str, int] = {}
        self._toast_visible = False
        self._toast_timer = None
        self._toast_deadline = 0.0
        self._toast_left = 0.0
        service.on_show_main = self.show_main
        service.on_show_mini = self.show_mini
        service.on_quit = self.quit
        service.on_toast = self.on_toast
        service.on_notice = self.on_notice

    # ------------------------------------------------------------ janelas
    def run(self, debug: bool = False):
        import webview

        api = Api(self)
        width, height, pos = 1320, 820, {}
        try:
            screen = webview.screens[0]
            width, height = min(width, int(screen.width * 0.94)), min(height, int(screen.height * 0.88))
            pos = {"x": max(0, (screen.width - width) // 2), "y": max(0, (screen.height - height) // 2 - 20)}
        except Exception:  # noqa: BLE001
            pass
        self.main = webview.create_window(
            APP_NAME, url=str(UI_DIR / "index.html"), js_api=api, width=width, height=height, min_size=(900, 580), **pos,
            background_color="#08080a", hidden=self.start_hidden, text_select=False)
        x, y = self._mini_position()
        self.mini = webview.create_window(
            MINI_TITLE, url=str(UI_DIR / "mini.html"), js_api=api, width=360, height=140, x=x, y=y,
            frameless=True, on_top=True, hidden=True, resizable=False, background_color="#0e0e12",
            focus=False)
        tx, ty = self._toast_position(False)
        self.toast = webview.create_window(
            TOAST_TITLE, url=str(UI_DIR / "toast.html"), js_api=api, width=TOAST_W, height=TOAST_H, x=tx, y=ty,
            frameless=True, on_top=True, hidden=True, resizable=False, background_color="#0e0e12", focus=False)
        self.main.events.closing += self._on_closing
        self.main.events.shown += self._on_shown
        self._start_tray()
        if "--uitest" in sys.argv:
            threading.Thread(target=self._uitest, daemon=True).start()
        storage = _storage_dir()
        _purge_stale_ui_cache(storage)
        _serve_ui_without_cache()
        webview.start(debug=debug, private_mode=False, storage_path=str(storage))

    @staticmethod
    def _mini_position():
        try:
            import webview
            screen = webview.screens[0]
            return screen.width - 360 - 18, screen.height - 140 - 64
        except Exception:  # noqa: BLE001
            return None, None

    @staticmethod
    def _toast_position(above_mini: bool):
        try:
            import webview
            screen = webview.screens[0]
            y = screen.height - TOAST_H - 64 - ((140 + 10) if above_mini else 0)
            return screen.width - TOAST_W - 18, y
        except Exception:  # noqa: BLE001
            return None, None

    # ------------------------------------------------------------ notificações (cartão de 1,5 s + som)
    def on_toast(self, kind: str, view: dict, force: bool = False):
        s = self.service.settings
        if kind == "completed" and s.get("sound_finish"):
            winapi.play_sound(s.get("sound_finish_file") or str(resource_path("assets/sounds/concluido.wav")))
        elif kind == "error" and s.get("sound_error"):
            winapi.play_sound(s.get("sound_error_file") or str(resource_path("assets/sounds/erro.wav")))
        wanted = {"started": "notify_start", "completed": "notify_finish", "error": "notify_error"}.get(kind)
        if not self.toast or not wanted or (not s.get(wanted) and not force):
            return
        if self.service.ui_focused and not force:
            return  # a janela principal já mostra o aviso dentro dela
        name = view.get("name") or ""
        data = {"id": view.get("id", ""), "kind": kind, "name": name, "site": view.get("site", ""),
                "size": _fmt_size(view.get("total") or 0), "thumbnail": view.get("thumbnail", ""),
                "error": view.get("error", ""),
                "ext": (Path(name).suffix[1:5].upper() if Path(name).suffix else "")}
        # concluído e erro têm o que fazer (abrir, ver detalhes): ficam o tempo dos avisos com botão
        self._show_card(data, self._seconds(action=kind in ("completed", "error")))

    def on_notice(self, kind: str, data: dict, force: bool = False):
        """Avisos sem download em andamento: link copiado (com "Baixar") e imagem baixada pelo endereço copiado."""
        s = self.service.settings
        if not self.toast or (self.service.ui_focused and not force):
            return
        if kind == "image" and not s.get("notify_received", True) and not force:
            return
        if kind == "offer":
            card = {"id": data.get("url", ""), "kind": "offer", "name": data.get("site") or data.get("url", ""),
                    "site": data.get("url", ""), "video": bool(data.get("video")), "action": "Baixar"}
            self._show_card(card, self._seconds(action=True))
        elif kind == "image":
            card = {"id": data.get("id", ""), "kind": "image", "name": data.get("name", ""),
                    "site": ("já estava na sua lista · " if data.get("already") else "") + str(data.get("site") or ""), "ext": "IMG"}
            self._show_card(card, self._seconds(action=False))

    def _seconds(self, action: bool) -> float:
        s = self.service.settings
        if action:
            return max(2.0, min(15.0, float(s.get("notify_action_seconds") or 4)))
        return max(0.8, min(10.0, float(s.get("notify_seconds") or 1.5)))

    def _show_card(self, data: dict, seconds: float):
        data = {**data, "seconds": seconds}
        payload = json.dumps(data, ensure_ascii=False)
        corner = str(self.service.settings.get("notify_position") or "br")

        def _show():
            hwnd = self._hwnd_of("toast")
            stack = 0
            if self._mini_visible and corner == "br":
                mini = winapi.window_rect(self._hwnd_of("mini"))
                stack = (mini[3] - mini[1] + 10) if mini else 0
            pos = self._corner_position(hwnd, stack, corner)
            if pos:
                winapi.move_window(hwnd, *pos)
            self.toast.evaluate_js(f"window.vxShow && window.vxShow({payload})")
            if not self._toast_visible:
                self._toast_visible = True
                winapi.show_no_activate(hwnd) if hwnd else self.toast.show()
        self._ui(_show)
        self._arm_toast(seconds)

    def _arm_toast(self, seconds: float):
        if self._toast_timer:
            self._toast_timer.cancel()
        self._toast_deadline = time.monotonic() + seconds
        self._toast_timer = threading.Timer(seconds, self.hide_toast)
        self._toast_timer.daemon = True
        self._toast_timer.start()

    def toast_hover(self, on: bool):
        """Com o mouse em cima o aviso espera; ao sair, termina o tempo que faltava."""
        if not self._toast_visible or not self.service.settings.get("notify_hover_pause", True):
            return
        if on:
            if self._toast_timer:
                self._toast_timer.cancel()
                self._toast_timer = None
            self._toast_left = max(0.6, self._toast_deadline - time.monotonic())
        else:
            self._arm_toast(max(1.0, self._toast_left or 1.0))

    def hide_toast(self):
        if self.toast and self._toast_visible:
            self._toast_visible = False

            def _do():
                hwnd = self._hwnd_of("toast")
                winapi.hide_window(hwnd) if hwnd else self.toast.hide()
            self._ui(_do)

    def _on_shown(self):
        try:
            hwnd = winapi.find_own_window(APP_NAME) or int(self.main.native.Handle.ToInt64())
            winapi.style_title_bar(hwnd)
            if not self._hwnd:
                self._hwnd = hwnd
                threading.Thread(target=self._watchdog, name="watchdog", daemon=True).start()
                threading.Thread(target=self.apply_theme, args=(self.service.settings.get("theme_color"),),
                                 name="theme", daemon=True).start()
        except Exception:  # noqa: BLE001
            pass

    def apply_theme(self, color, shortcuts: bool = False):
        """Ícone na cor do tema: bandeja e janela sempre; atalhos quando a cor muda (ou ainda apontam para outra)."""
        c = theme.clean(color)
        try:
            ico = theme.icon_file(c)
        except Exception:  # noqa: BLE001
            return
        try:
            if self.tray:
                self.tray.icon = theme.tinted(c)
        except Exception:  # noqa: BLE001
            pass
        winapi.set_window_icon(self._hwnd, str(ico))
        if shortcuts or self.service.settings.get("theme_icon_applied") != c:
            if c == theme.DEFAULT and not self.service.settings.get("theme_icon_applied"):
                return   # cor padrão e atalhos nunca mexidos: ficam com o ícone do instalador
            theme.update_shortcuts(ico)
            self.service.settings.set("theme_icon_applied", c)

    def _ui_worker(self):
        while True:
            fn = self._ui_jobs.get()
            try:
                fn()
            except Exception:  # noqa: BLE001
                logger.exception("operação de janela falhou")

    def _ui(self, fn):
        self._ui_jobs.put(fn)

    def _watchdog(self):
        """Registra no log quando a janela para de responder, com o que cada thread fazia naquele momento."""
        hung_since = 0.0
        while not self.quitting:
            time.sleep(2)
            ok = winapi.window_responds(self._hwnd, 2500)
            if not ok and not hung_since:
                hung_since = time.monotonic()
                log.dump_threads("a janela principal parou de responder")
            elif ok and hung_since:
                logger.warning("a janela voltou a responder após %.1f s", time.monotonic() - hung_since)
                hung_since = 0.0

    def _on_closing(self):
        if self.quitting:
            return True
        if self.tray and self.service.settings.get("minimize_to_tray"):
            self._ui(self.main.hide)     # chamada segura do próprio WebView
            self.service.ui_focused = False
            return False
        self.quit()
        return False

    # ------------------------------------------------------------ janelas (sempre pela API do Windows, sem bloquear)
    def _hwnd_of(self, which: str) -> int:
        cached = self._hwnds.get(which)
        if cached:
            return cached
        title = {"main": APP_NAME, "mini": MINI_TITLE, "toast": TOAST_TITLE}[which]
        hwnd = (self._hwnd if which == "main" else 0) or winapi.find_own_window(title)
        if hwnd:
            self._hwnds[which] = hwnd
        return hwnd

    def show_main(self):
        if not self.main:
            return

        def _do():
            hwnd = self._hwnd_of("main")
            if hwnd and not winapi.is_visible(hwnd):
                self.main.show()          # escondida na bandeja: reabre pelo próprio WebView (chamada segura)
            if hwnd:
                winapi.bring_to_front(hwnd)
            else:
                self.main.show()
        self._ui(_do)

    def show_mini(self):
        if self.mini and not self._mini_visible and self.service.settings.get("show_mini_window"):
            self._mini_visible = True

            def _do():
                hwnd = self._hwnd_of("mini")
                pos = self._corner_position(hwnd, 0)
                if pos:
                    winapi.move_window(hwnd, *pos)
                winapi.show_no_activate(hwnd) if hwnd else self.mini.show()
                self.mini.evaluate_js("window.vxWake && window.vxWake()")
            self._ui(_do)

    def hide_mini(self):
        if self.mini and self._mini_visible:
            self._mini_visible = False

            def _do():
                hwnd = self._hwnd_of("mini")
                winapi.hide_window(hwnd) if hwnd else self.mini.hide()
            self._ui(_do)

    def _corner_position(self, hwnd: int, stack: int, corner: str = "br"):
        """Canto escolhido da área útil (fora da barra de tarefas), em pixels reais da tela."""
        area, rect = winapi.work_area(), winapi.window_rect(hwnd)
        if not area or not rect:
            return None
        w, h = rect[2] - rect[0], rect[3] - rect[1]
        margin = max(12, round(h * 0.18))
        x = area[0] + margin if corner in ("bl", "tl") else area[2] - w - margin
        y = area[1] + margin if corner in ("tr", "tl") else area[3] - h - margin - stack
        return x, y

    def _uitest_move(self) -> str:
        import shutil
        import tempfile
        from .models import DownloadItem
        m = self.service.manager
        base = Path(tempfile.mkdtemp(prefix="vortex-mover-"))
        item = None
        try:
            src = base / "Antiga" / "Instagram" / "Vídeos" / "teste-mover.mp4"
            src.parent.mkdir(parents=True)
            src.write_bytes(b"vortex")
            src.with_name("teste-mover.txt").write_text("legenda", encoding="utf-8")
            item = DownloadItem(id="uitest-mover", url="http://127.0.0.1:9/teste-mover.mp4", filename=src.name,
                                status="completed", save_path=str(src), total=6, downloaded=6)
            with m.lock:
                m.items.append(item)
            r1 = m.move_items([item.id], str(base / "Antiga" / "Escolhida"))
            p1 = Path(item.save_path)
            if r1["moved"] != 1 or p1 != base / "Antiga" / "Escolhida" / src.name or not p1.is_file() or src.exists():
                return f"mover: {r1} {item.save_path}"
            if not (p1.parent / "teste-mover.txt").is_file():
                return "mover: legenda ficou para trás"
            r2 = m.move_root(str(base / "Antiga").upper(), str(base / "Nova"))   # maiúsculas diferentes: mesma pasta
            p2 = Path(item.save_path)
            if r2["moved"] != 1 or p2 != base / "Nova" / "Escolhida" / src.name or not p2.is_file():
                return f"pasta: {r2} {item.save_path}"
            if (base / "Antiga" / "Escolhida").exists() or not (p2.parent / "teste-mover.txt").is_file():
                return "pasta: subpasta vazia ficou ou a legenda não foi junto"
            return "ok"
        except Exception as e:  # noqa: BLE001
            return f"{type(e).__name__}: {e}"
        finally:
            if item is not None:
                with m.lock:
                    m.items = [i for i in m.items if i.id != item.id]
            shutil.rmtree(base, ignore_errors=True)

    def _uitest(self):
        """Teste automático no Windows: confere a ponte interface <-> Python e grava um JSON no TEMP."""
        import json
        import os
        import tempfile
        import time
        report = {"checks": {}}
        try:
            time.sleep(8)
            w = self.main
            js = w.evaluate_js
            report["checks"]["api_ready"] = js("!!(window.pywebview && window.pywebview.api && window.pywebview.api.state)")
            from . import VERSION
            report["checks"]["ui_build"] = js("window.VORTEX_UI_BUILD || ''")
            report["checks"]["ui_is_current"] = report["checks"]["ui_build"] == VERSION
            report["checks"]["setup_modal"] = js("!!document.querySelector('.overlay .steps')")
            js("document.querySelector('.overlay') && document.querySelector('.overlay').remove()")
            real = os.environ.get("VORTEX_UITEST_URL", "")
            if real:
                js("window.pywebview.api.settings_save({speed_limit_enabled: true, speed_limit_kbps: 3072})")
                js(f"window.pywebview.api.add({{url: {json.dumps(real)}, startNow: true}})")
            js("window.pywebview.api.add({url:'http://127.0.0.1:9/relatorio-final.pdf', startNow:false})")
            js("window.pywebview.api.add({url:'https://www.youtube.com/watch?v=jNQXAC9IVRw', startNow:false, mode:'video', meta:{title:'Me at the zoo'}})")
            time.sleep(4)
            report["checks"]["python_items"] = [i.display_name for i in self.service.manager.items]
            report["checks"]["rows_rendered"] = js("document.querySelectorAll('.row').length")
            report["checks"]["subtitle"] = js("document.querySelector('#view-sub').textContent")
            report["checks"]["fonts"] = js("document.fonts.check('600 14px Manrope')")
            st1 = self.service.state(0)
            st2 = self.service.state(0, st1["sig"])
            report["checks"]["unchanged_list_not_resent"] = st2["items"] is None
            time.sleep(6)  # deixa o download real andar com 8 conexões (arquivo esparso)
            try:
                text = (log.log_dir() / "vortex.log").read_text(encoding="utf-8", errors="replace")
            except OSError:
                text = ""
            report["checks"]["ui_hangs"] = text.count("parou de responder")
            report["checks"]["list_columns"] = js("document.querySelectorAll('.list-cols .hc').length")
            self.on_toast("completed", {"id": "", "name": "Teste do aviso.mp4", "site": "vortex", "total": 1024}, force=True)
            time.sleep(1.0)
            report["checks"]["toast"] = self.toast.evaluate_js("document.getElementById('n').textContent") if self.toast else None
            # aviso com botão ("Link copiado → Baixar") e o mesmo link copiado de novo não repete o aviso
            self.on_notice("offer", {"url": "https://exemplo.com/video.mp4", "site": "exemplo.com", "video": True}, force=True)
            time.sleep(0.8)
            report["checks"]["toast_action"] = self.toast.evaluate_js("document.getElementById('act').hidden ? '' : document.getElementById('act').textContent") if self.toast else None
            last_id = self.service.events[-1]["id"] if self.service.events else 0
            self.service.clipboard_changed("https://exemplo.com/arquivo-teste.zip")
            self.service.clipboard_changed("https://exemplo.com/outro.zip")
            self.service.clipboard_changed("https://exemplo.com/arquivo-teste.zip")
            report["checks"]["clipboard_offers"] = sum(1 for e in self.service.events_since(last_id) if e["kind"] == "clipboard")
            self.service.bridge_hint({"urls": ["http://127.0.0.1:9/imagem-teste.jpg"], "page": "http://127.0.0.1:9/", "title": "Página"})
            self.service.clipboard_changed("http://127.0.0.1:9/imagem-teste.jpg")
            report["checks"]["copied_image_added"] = any(i.url == "http://127.0.0.1:9/imagem-teste.jpg" for i in self.service.manager.items)
            report["checks"]["update_check"] = self.service.updater.check(manual=False)
            # 1.6.0: mover arquivo já baixado e trocar a pasta de downloads (caminhos do Windows, sem diferenciar
            # maiúsculas): o item passa a apontar para o lugar novo e as subpastas são mantidas
            report["checks"]["move_files"] = self._uitest_move()
            # 1.8.0: painel "Luz líquida" (canvas) e cor de tema: interface, ícone da janela/bandeja gerado na cor
            report["checks"]["hero_canvas"] = js("(() => { const c = document.querySelector('#hero canvas.hbars'); return !!c && c.width > 0; })()")
            js("applyTheme('#2f7bff')")
            report["checks"]["theme_css"] = js("getComputedStyle(document.documentElement).getPropertyValue('--acc').trim()")
            try:
                self.apply_theme("#2f7bff")
                report["checks"]["theme_icon"] = theme.icon_file("#2f7bff").exists()
            except Exception as e:  # noqa: BLE001
                report["checks"]["theme_icon"] = f"erro: {e}"
            js("applyTheme('#ff0011')")
            self.apply_theme("#ff0011")
            # pedido de conexão de uma extensão: a janela tem de vir para a frente sem congelar
            answers = []
            self.service.request_pair("chrome-extension://teste-ci", "Navegador de teste", answers.append)
            self.service.request_pair("chrome-extension://teste-ci", "Navegador de teste", answers.append)
            time.sleep(3)
            report["checks"]["responds_after_pair"] = winapi.window_responds(self._hwnd, 3000)
            report["checks"]["pair_modals"] = js("document.querySelectorAll('.overlay [data-x=\"yes\"]').length")
            js("document.querySelector('.overlay [data-x=\"no\"]') && document.querySelector('.overlay [data-x=\"no\"]').click()")
            time.sleep(1)
            report["checks"]["pair_answers"] = answers
            self.show_mini()
            time.sleep(1.5)
            report["checks"]["mini_visible"] = winapi.is_visible(self._hwnd_of("mini"))
            self.hide_mini()
            time.sleep(0.8)
            report["checks"]["mini_hidden"] = not winapi.is_visible(self._hwnd_of("mini"))
            report["checks"]["responds_end"] = winapi.window_responds(self._hwnd, 3000)
            report["checks"]["sparse_logged"] = "esparso=True" in text
            report["ok"] = (bool(report["checks"]["api_ready"]) and report["checks"]["ui_is_current"]
                            and report["checks"]["rows_rendered"] >= 2
                            and report["checks"]["unchanged_list_not_resent"] and report["checks"]["ui_hangs"] == 0
                            and report["checks"]["list_columns"] >= 3 and report["checks"]["toast"] == "Teste do aviso.mp4"
                            and report["checks"]["toast_action"] == "Baixar" and report["checks"]["clipboard_offers"] == 2
                            and report["checks"]["copied_image_added"]
                            and report["checks"]["hero_canvas"] is True and report["checks"]["theme_css"] == "#2f7bff"
                            and report["checks"]["theme_icon"] is True
                            and report["checks"]["responds_after_pair"] and report["checks"]["pair_modals"] == 1
                            and report["checks"]["pair_answers"] == [False, False] and report["checks"]["responds_end"]
                            and report["checks"]["move_files"] == "ok")
            open(os.path.join(tempfile.gettempdir(), "vortex-uitest-ready"), "w").close()
            time.sleep(10)  # tempo para a captura de tela do teste
        except Exception as e:  # noqa: BLE001
            report["error"] = f"{type(e).__name__}: {e}"
            report["ok"] = False
        with open(os.path.join(tempfile.gettempdir(), "vortex-uitest.json"), "w", encoding="utf-8") as f:
            json.dump(report, f, ensure_ascii=False, indent=2)
        self.quit()

    # ------------------------------------------------------------ bandeja
    def _start_tray(self):
        try:
            import pystray
            from PIL import Image
        except Exception:  # noqa: BLE001
            return
        try:
            image = theme.tinted(self.service.settings.get("theme_color"))
        except Exception:  # noqa: BLE001
            try:
                image = Image.open(resource_path("assets/vortex.png"))
            except OSError:
                return
        m = self.service.manager

        def new_download(icon=None, item=None):
            self.show_main()
            self.service.push("open_add", {})

        menu = pystray.Menu(
            pystray.MenuItem("Abrir Vortex", lambda: self.show_main(), default=True),
            pystray.MenuItem("Novo download…", new_download),
            pystray.Menu.SEPARATOR,
            pystray.MenuItem("Retomar tudo", lambda: m.start_all()),
            pystray.MenuItem("Pausar tudo", lambda: m.pause_all()),
            pystray.Menu.SEPARATOR,
            pystray.MenuItem("Sair", lambda: self.quit()),
        )
        try:
            self.tray = pystray.Icon("Vortex", image, APP_NAME, menu)
            threading.Thread(target=self.tray.run, name="tray", daemon=True).start()
        except Exception:  # noqa: BLE001
            self.tray = None

    # ------------------------------------------------------------ sair
    def quit(self):
        if self.quitting:
            return
        self.quitting = True

        def _do():
            try:
                self.service.manager.shutdown()
            finally:
                if self.tray:
                    try:
                        self.tray.stop()
                    except Exception:  # noqa: BLE001
                        pass
                import webview
                for w in list(webview.windows):
                    try:
                        w.destroy()
                    except Exception:  # noqa: BLE001
                        pass

        threading.Thread(target=_do, daemon=True).start()


def _storage_dir() -> Path:
    from .config import app_data_dir
    d = app_data_dir() / "webview"
    d.mkdir(parents=True, exist_ok=True)
    return d


# A interface é servida pelo pywebview em http://127.0.0.1:42001 (porta fixa, perfil persistente). O cabeçalho
# "no-store" que ele define se perde no bottle.static_file, e o WebView2 guardava app.js/app.css por horas: depois de
# uma atualização, a janela podia mostrar a tela da versão anterior.
def _serve_ui_without_cache() -> None:
    try:
        import bottle
    except ImportError:
        return
    original = bottle.static_file
    if getattr(original, "_vortex_no_store", False):
        return

    def static_file(*args, **kwargs):
        resp = original(*args, **kwargs)
        try:
            resp.set_header("Cache-Control", "no-store")
        except Exception:  # noqa: BLE001
            pass
        return resp

    static_file._vortex_no_store = True
    bottle.static_file = static_file


def _purge_stale_ui_cache(storage: Path) -> None:
    """Na primeira abertura de cada versão, apaga só o cache HTTP do WebView2 (os dados do perfil ficam)."""
    import shutil
    from . import VERSION
    stamp = storage / "ui-version"
    try:
        if stamp.read_text(encoding="utf-8").strip() == VERSION:
            return
    except OSError:
        pass
    profile = storage / "EBWebView" / "Default"
    caches = [profile / "Cache", profile / "Code Cache", profile / "GPUCache"]
    for _ in range(10):   # o WebView2 da versão anterior pode levar um instante para fechar
        for c in caches:
            shutil.rmtree(c, ignore_errors=True)
        if not any(c.exists() for c in caches):
            break
        time.sleep(0.5)
    else:
        logger.warning("cache da interface não pôde ser limpo agora; nova tentativa na próxima abertura")
        return
    try:
        stamp.write_text(VERSION, encoding="utf-8")
    except OSError:
        pass
