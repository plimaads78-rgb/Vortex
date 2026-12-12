"""Integrações com o Windows (sem efeito em outros sistemas)."""
import os
import shutil
import subprocess
import sys
from pathlib import Path

IS_WIN = sys.platform == "win32"

if IS_WIN:
    import ctypes
    from ctypes import wintypes

    _user32 = ctypes.WinDLL("user32", use_last_error=True)
    _kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)
    _user32.GetClipboardSequenceNumber.restype = wintypes.DWORD
    _user32.OpenClipboard.argtypes = [wintypes.HWND]
    _user32.GetClipboardData.restype = wintypes.HANDLE
    _user32.GetClipboardData.argtypes = [wintypes.UINT]
    _kernel32.GlobalLock.restype = wintypes.LPVOID
    _kernel32.GlobalLock.argtypes = [wintypes.HGLOBAL]
    _kernel32.GlobalUnlock.argtypes = [wintypes.HGLOBAL]
    _kernel32.DeviceIoControl.argtypes = [wintypes.HANDLE, wintypes.DWORD, wintypes.LPVOID, wintypes.DWORD,
                                          wintypes.LPVOID, wintypes.DWORD, ctypes.POINTER(wintypes.DWORD),
                                          wintypes.LPVOID]
    _kernel32.DeviceIoControl.restype = wintypes.BOOL
    _user32.SendMessageTimeoutW.argtypes = [wintypes.HWND, wintypes.UINT, wintypes.WPARAM, wintypes.LPARAM,
                                            wintypes.UINT, wintypes.UINT, ctypes.POINTER(ctypes.c_size_t)]
    _user32.SendMessageTimeoutW.restype = ctypes.c_size_t
    _kernel32.GetCurrentProcess.restype = wintypes.HANDLE
    _kernel32.SetPriorityClass.argtypes = [wintypes.HANDLE, wintypes.DWORD]
    _kernel32.SetPriorityClass.restype = wintypes.BOOL


def make_sparse(fileobj) -> bool:
    """Marca o arquivo como esparso (NTFS).

    Sem isso, gravar no meio de um arquivo pré-alocado obriga o Windows a preencher com zeros tudo o que vem
    antes, de uma só vez — num vídeo de vários GB o disco vai a 100% e o sistema inteiro trava.
    """
    if not IS_WIN:
        return False
    try:
        import msvcrt
        handle = msvcrt.get_osfhandle(fileobj.fileno())
        returned = wintypes.DWORD(0)
        FSCTL_SET_SPARSE = 0x000900C4
        return bool(_kernel32.DeviceIoControl(handle, FSCTL_SET_SPARSE, None, 0, None, 0,
                                              ctypes.byref(returned), None))
    except Exception:  # noqa: BLE001
        return False


# ---------------------------------------------------------------- janelas sem passar pelo .NET
# Mexer em propriedades dos formulários (ex.: TopMost) a partir de outra thread do Python segura o GIL enquanto o
# Windows espera a thread da interface — que, para responder, também precisa do GIL: o Vortex inteiro congelava.
# Aqui tudo é feito por chamadas assíncronas da API do Windows (não esperam ninguém).
SW_HIDE, SW_SHOWNOACTIVATE, SW_SHOW, SW_RESTORE = 0, 4, 5, 9
SWP_NOSIZE, SWP_NOMOVE, SWP_NOZORDER, SWP_NOACTIVATE, SWP_SHOWWINDOW, SWP_ASYNC = 0x1, 0x2, 0x4, 0x10, 0x40, 0x4000
HWND_TOPMOST, HWND_NOTOPMOST = -1, -2


def find_own_window(title: str) -> int:
    """HWND de uma janela deste processo pelo título exato (ou 0)."""
    if not IS_WIN:
        return 0
    found = []
    pid = os.getpid()
    WNDENUMPROC = ctypes.WINFUNCTYPE(wintypes.BOOL, wintypes.HWND, wintypes.LPARAM)

    def cb(hwnd, _):
        owner = wintypes.DWORD()
        ctypes.windll.user32.GetWindowThreadProcessId(hwnd, ctypes.byref(owner))
        if owner.value == pid:
            n = ctypes.windll.user32.GetWindowTextLengthW(hwnd)
            buf = ctypes.create_unicode_buffer(n + 1)
            ctypes.windll.user32.GetWindowTextW(hwnd, buf, n + 1)
            if buf.value == title:
                cls = ctypes.create_unicode_buffer(256)
                ctypes.windll.user32.GetClassNameW(hwnd, cls, 256)
                if cls.value.startswith("WindowsForms"):   # só os formulários do Vortex (não a bandeja)
                    found.append(hwnd)
                    return False
        return True
    try:
        ctypes.windll.user32.EnumWindows(WNDENUMPROC(cb), 0)
    except Exception:  # noqa: BLE001
        return 0
    return int(found[0]) if found else 0


def is_visible(hwnd: int) -> bool:
    return bool(IS_WIN and hwnd and ctypes.windll.user32.IsWindowVisible(wintypes.HWND(hwnd)))


def show_no_activate(hwnd: int):
    """Mostra sem roubar o foco (janelinha de progresso e avisos)."""
    if IS_WIN and hwnd:
        ctypes.windll.user32.ShowWindowAsync(wintypes.HWND(hwnd), SW_SHOWNOACTIVATE)


def hide_window(hwnd: int):
    if IS_WIN and hwnd:
        ctypes.windll.user32.ShowWindowAsync(wintypes.HWND(hwnd), SW_HIDE)


def move_window(hwnd: int, x: int, y: int):
    if IS_WIN and hwnd:
        ctypes.windll.user32.SetWindowPos(wintypes.HWND(hwnd), None, int(x), int(y), 0, 0,
                                          SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE | SWP_ASYNC)


def window_rect(hwnd: int) -> tuple[int, int, int, int] | None:
    if not IS_WIN or not hwnd:
        return None
    r = wintypes.RECT()
    if ctypes.windll.user32.GetWindowRect(wintypes.HWND(hwnd), ctypes.byref(r)):
        return r.left, r.top, r.right, r.bottom
    return None


def bring_to_front(hwnd: int):
    """Restaura e traz a janela para a frente sem bloquear (sem mexer no TopMost do formulário)."""
    if not IS_WIN or not hwnd:
        return
    u = ctypes.windll.user32
    h = wintypes.HWND(hwnd)
    u.ShowWindowAsync(h, SW_RESTORE if u.IsIconic(h) else SW_SHOW)
    flags = SWP_NOMOVE | SWP_NOSIZE | SWP_ASYNC
    u.SetWindowPos(h, wintypes.HWND(HWND_TOPMOST), 0, 0, 0, 0, flags)
    u.SetWindowPos(h, wintypes.HWND(HWND_NOTOPMOST), 0, 0, 0, 0, flags)
    if not u.SetForegroundWindow(h):
        class FLASHWINFO(ctypes.Structure):
            _fields_ = [("cbSize", wintypes.UINT), ("hwnd", wintypes.HWND), ("dwFlags", wintypes.DWORD),
                        ("uCount", wintypes.UINT), ("dwTimeout", wintypes.DWORD)]
        info = FLASHWINFO(ctypes.sizeof(FLASHWINFO), h, 0x3 | 0xC, 3, 0)  # pisca a barra de tarefas
        u.FlashWindowEx(ctypes.byref(info))


def play_sound(path: str) -> bool:
    """Toca um WAV ou MP3 sem travar nada (assíncrono)."""
    if not IS_WIN or not path or not os.path.isfile(path):
        return False
    try:
        if path.lower().endswith(".wav"):
            import winsound
            winsound.PlaySound(path, winsound.SND_FILENAME | winsound.SND_ASYNC | winsound.SND_NODEFAULT)
            return True
        mci = ctypes.windll.winmm.mciSendStringW
        mci("close vxsnd", None, 0, 0)
        if mci(f'open "{path}" type mpegvideo alias vxsnd', None, 0, 0) == 0:
            return mci("play vxsnd", None, 0, 0) == 0
    except Exception:  # noqa: BLE001
        pass
    return False


def work_area() -> tuple[int, int, int, int] | None:
    """Área útil da tela principal (sem a barra de tarefas): esquerda, topo, direita, base."""
    if not IS_WIN:
        return None
    try:
        rect = wintypes.RECT()
        SPI_GETWORKAREA = 0x0030
        if ctypes.windll.user32.SystemParametersInfoW(SPI_GETWORKAREA, 0, ctypes.byref(rect), 0):
            return rect.left, rect.top, rect.right, rect.bottom
    except Exception:  # noqa: BLE001
        pass
    return None


def lower_priority():
    """Prioridade "abaixo do normal" para o Vortex — e, por herança, para FFmpeg e Deno."""
    if not IS_WIN:
        return False
    try:
        BELOW_NORMAL_PRIORITY_CLASS = 0x00004000
        return bool(_kernel32.SetPriorityClass(_kernel32.GetCurrentProcess(), BELOW_NORMAL_PRIORITY_CLASS))
    except Exception:  # noqa: BLE001
        return False


def window_responds(hwnd: int, timeout_ms: int = 2500) -> bool:
    """False quando a janela não processa mensagens dentro do prazo (o "Não está respondendo")."""
    if not IS_WIN or not hwnd:
        return True
    SMTO_ABORTIFHUNG, WM_NULL = 0x0002, 0x0000
    result = ctypes.c_size_t(0)
    return bool(_user32.SendMessageTimeoutW(hwnd, WM_NULL, 0, 0, SMTO_ABORTIFHUNG, timeout_ms, ctypes.byref(result)))


def clipboard_sequence() -> int:
    if not IS_WIN:
        return 0
    return int(_user32.GetClipboardSequenceNumber())


def clipboard_text() -> str:
    if not IS_WIN:
        return ""
    CF_UNICODETEXT = 13
    if not _user32.OpenClipboard(None):
        return ""
    try:
        handle = _user32.GetClipboardData(CF_UNICODETEXT)
        if not handle:
            return ""
        ptr = _kernel32.GlobalLock(handle)
        if not ptr:
            return ""
        try:
            return ctypes.wstring_at(ptr)[:4096]
        finally:
            _kernel32.GlobalUnlock(handle)
    finally:
        _user32.CloseClipboard()


def fullscreen_busy() -> bool:
    """True quando um jogo, filme em tela cheia ou apresentação está em primeiro plano."""
    if not IS_WIN:
        return False
    try:
        state = ctypes.c_int(0)
        ctypes.windll.shell32.SHQueryUserNotificationState(ctypes.byref(state))
        return state.value in (2, 3, 4)  # BUSY, RUNNING_D3D_FULL_SCREEN, PRESENTATION_MODE
    except Exception:  # noqa: BLE001
        return False


def style_title_bar(hwnd: int, caption_hex: str = "#08080a", text_hex: str = "#ededf0"):
    """Barra de título escura no Windows 10/11 (cor personalizada no Windows 11)."""
    if not IS_WIN or not hwnd:
        return
    try:
        dwm = ctypes.windll.dwmapi
        on = ctypes.c_int(1)
        dwm.DwmSetWindowAttribute(wintypes.HWND(hwnd), 20, ctypes.byref(on), ctypes.sizeof(on))

        def colorref(h):
            h = h.lstrip("#")
            r, g, b = int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16)
            return ctypes.c_int(r | (g << 8) | (b << 16))

        cap, txt = colorref(caption_hex), colorref(text_hex)
        dwm.DwmSetWindowAttribute(wintypes.HWND(hwnd), 35, ctypes.byref(cap), ctypes.sizeof(cap))
        dwm.DwmSetWindowAttribute(wintypes.HWND(hwnd), 36, ctypes.byref(txt), ctypes.sizeof(txt))
    except Exception:  # noqa: BLE001
        pass


def find_browser() -> tuple[str, str] | None:
    """Localiza Chrome ou Edge instalados (nome, caminho)."""
    if not IS_WIN:
        path = shutil.which("google-chrome") or shutil.which("chromium")
        return ("Chrome", path) if path else None
    candidates = [
        ("Chrome", r"Google\Chrome\Application\chrome.exe"),
        ("Edge", r"Microsoft\Edge\Application\msedge.exe"),
        ("Brave", r"BraveSoftware\Brave-Browser\Application\brave.exe"),
    ]
    roots = [os.environ.get("PROGRAMFILES"), os.environ.get("PROGRAMFILES(X86)"), os.environ.get("LOCALAPPDATA")]
    for name, rel in candidates:
        for root in roots:
            if root and (Path(root) / rel).exists():
                return name, str(Path(root) / rel)
    return None


def open_extensions_page() -> str:
    """Abre a página de extensões do navegador; devolve o nome do navegador usado."""
    found = find_browser()
    if not found:
        return ""
    name, path = found
    page = "edge://extensions" if name == "Edge" else ("brave://extensions" if name == "Brave" else "chrome://extensions")
    try:
        subprocess.Popen([path, page])
    except OSError:
        return ""
    return name


def set_window_icon(hwnd: int, ico_path: str):
    """Troca o ícone da janela e da barra de tarefas (cor do tema)."""
    if not (IS_WIN and hwnd and ico_path):
        return
    try:
        u = ctypes.windll.user32
        u.LoadImageW.restype = wintypes.HANDLE
        big = u.LoadImageW(None, str(ico_path), 1, 32, 32, 0x10)     # IMAGE_ICON, LR_LOADFROMFILE
        small = u.LoadImageW(None, str(ico_path), 1, 16, 16, 0x10)
        if big:
            u.SendMessageTimeoutW(wintypes.HWND(hwnd), 0x0080, 1, wintypes.LPARAM(big), 0x0002, 500, None)    # WM_SETICON, ICON_BIG
        if small:
            u.SendMessageTimeoutW(wintypes.HWND(hwnd), 0x0080, 0, wintypes.LPARAM(small), 0x0002, 500, None)  # ICON_SMALL
    except Exception:  # noqa: BLE001
        pass
