"""Downloads pela rede Tor (vindos do Tor Browser ou links .onion)."""
import socket
from urllib.parse import urlparse

from .http_engine import DownloadError


def is_onion(url: str) -> bool:
    try:
        return (urlparse(url).hostname or "").endswith(".onion")
    except ValueError:
        return False


def proxy_for(data: dict, url: str, settings) -> str:
    if str(data.get("network") or "") == "tor" or is_onion(url):
        return str(settings.get("tor_proxy") or "socks5h://127.0.0.1:9150")
    return ""


def check(proxy: str):
    """Confere se o Tor está aberto antes de começar (mensagem clara em vez de erro de rede)."""
    if not proxy:
        return
    p = urlparse(proxy)
    try:
        with socket.create_connection((p.hostname or "127.0.0.1", p.port or 9150), timeout=2):
            return
    except OSError:
        raise DownloadError("Este download vai pela rede Tor: abra o Tor Browser (ele cria a conexão) e tente de novo.",
                            "tor") from None
