"""Ponte local (127.0.0.1) entre o Vortex e a extensão do navegador.

Segurança:
- escuta só em 127.0.0.1;
- toda ação exige o token secreto (exceto /ping e /pair);
- /pair só aceita extensões de navegador e depende da aprovação do usuário na janela do Vortex;
- requisições vindas de páginas web (Origin http/https) são recusadas.
"""
import hmac
import json
import mimetypes
import os
import re
import sys
import threading
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlsplit

from . import APP_NAME, VERSION


EXTENSION_SCHEMES = ("chrome-extension://", "moz-extension://", "extension://")
MEDIA_TYPES = {".mp4": "video/mp4", ".m4v": "video/mp4", ".webm": "video/webm", ".mkv": "video/x-matroska",
               ".mov": "video/quicktime", ".mp3": "audio/mpeg", ".m4a": "audio/mp4", ".opus": "audio/ogg",
               ".ogg": "audio/ogg", ".wav": "audio/wav", ".flac": "audio/flac", ".jpg": "image/jpeg",
               ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".gif": "image/gif"}


class _Server(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = sys.platform != "win32"


class _Handler(BaseHTTPRequestHandler):
    server_version = APP_NAME

    def log_message(self, *args):
        pass

    def _ext_origin(self) -> str:
        origin = self._origin()
        return origin if origin.startswith(EXTENSION_SCHEMES) else ""

    def _send(self, code: int, obj: dict):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        if self._ext_origin():   # Firefox/Tor podem exigir CORS mesmo para extensões
            self.send_header("Access-Control-Allow-Origin", self._ext_origin())
        self.end_headers()
        self.wfile.write(body)

    def _origin(self) -> str:
        return self.headers.get("Origin", "")

    def _from_web_page(self) -> bool:
        origin = self._origin()
        return origin.startswith(("http://", "https://")) or origin == "null"

    def _read_json(self) -> dict | None:
        length = int(self.headers.get("Content-Length") or 0)
        if length > 2_000_000:
            return None
        try:
            data = json.loads(self.rfile.read(length) or b"{}")
            return data if isinstance(data, dict) else None
        except ValueError:
            return None

    def _local_path(self):
        """Pedidos que chegam no formato de proxy ("POST http://127.0.0.1:porta/rota"): a extensão do Tor Browser
        usa o próprio Vortex como proxy para sair direto, sem passar pela rede Tor. Só as rotas do Vortex respondem."""
        if self.path.startswith(("http://", "https://")):
            parts = urlsplit(self.path)
            if parts.hostname not in ("127.0.0.1", "localhost") or (parts.port or 80) != self.server.bridge.port:
                self.path = "/__recusado__"
            else:
                self.path = parts.path + (f"?{parts.query}" if parts.query else "")

    def do_OPTIONS(self):  # noqa: N802
        self._local_path()
        origin = self._ext_origin()
        self.send_response(204 if origin else 403)
        if origin:   # pré-verificação só para extensões; páginas da web continuam bloqueadas
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Access-Control-Allow-Methods", "GET, POST")
            self.send_header("Access-Control-Allow-Headers", "Content-Type, X-Vortex-Token")
            self.send_header("Access-Control-Max-Age", "600")
        self.end_headers()

    def do_GET(self):  # noqa: N802
        self._local_path()
        route, _, query = self.path.partition("?")
        if route == "/ping" and not self._from_web_page():
            return self._send(200, {"app": APP_NAME, "version": VERSION, "ok": True})
        if route.startswith(("/media/", "/thumb/")):
            return self._serve_media(route, query)
        self._send(404, {"ok": False})

    def _serve_media(self, route: str, query: str):
        """Arquivos baixados para o player e as miniaturas da interface (com suporte a avançar/voltar)."""
        bridge = self.server.bridge
        key = parse_qs(query).get("k", [""])[0]
        if self._from_web_page() or not bridge.media_key or not hmac.compare_digest(key.encode(), bridge.media_key.encode()):
            return self._send(403, {"ok": False})
        kind, _, item_id = route.strip("/").partition("/")
        path = bridge.media_path(item_id, "thumb" if kind == "thumb" else "media") if bridge.media_path else ""
        if not path or not os.path.isfile(path):
            return self._send(404, {"ok": False})
        size = os.path.getsize(path)
        ctype = MEDIA_TYPES.get(os.path.splitext(path)[1].lower()) or mimetypes.guess_type(path)[0] or "application/octet-stream"
        start, end = 0, size - 1
        rng = re.match(r"bytes=(\d*)-(\d*)", self.headers.get("Range", ""))
        partial = bool(rng) and size > 0
        if partial:
            a, b = rng.group(1), rng.group(2)
            if a:
                start = int(a)
                end = min(int(b), size - 1) if b else size - 1
            elif b:
                start = max(0, size - int(b))
            if start > end or start >= size:
                self.send_response(416)
                self.send_header("Content-Range", f"bytes */{size}")
                self.end_headers()
                return
        self.send_response(206 if partial else 200)
        self.send_header("Content-Type", ctype)
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Content-Length", str(end - start + 1))
        if partial:
            self.send_header("Content-Range", f"bytes {start}-{end}/{size}")
        self.send_header("Cache-Control", "max-age=3600" if kind == "thumb" else "no-store")
        self.end_headers()
        try:
            with open(path, "rb") as f:
                f.seek(start)
                left = end - start + 1
                while left > 0:
                    chunk = f.read(min(256 * 1024, left))
                    if not chunk:
                        break
                    self.wfile.write(chunk)
                    left -= len(chunk)
        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
            pass

    def do_POST(self):  # noqa: N802
        self._local_path()
        bridge = self.server.bridge
        if self._from_web_page():
            return self._send(403, {"ok": False, "error": "Origem não permitida."})
        route = self.path.split("?")[0]
        data = self._read_json()
        if data is None:
            return self._send(400, {"ok": False, "error": "Requisição inválida."})

        if route == "/pair":
            origin = self._origin()
            if not origin.startswith(EXTENSION_SCHEMES):
                return self._send(403, {"ok": False, "error": "Somente extensões podem se conectar."})
            allowed = bridge.request_pair(origin, str(data.get("browser") or "navegador"))
            if not allowed:
                return self._send(403, {"ok": False, "error": "Conexão recusada no Vortex."})
            return self._send(200, {"ok": True, "token": bridge.settings.get("token")})

        token = self.headers.get("X-Vortex-Token", "")
        if not hmac.compare_digest(token.encode(), str(bridge.settings.get("token")).encode()):
            return self._send(401, {"ok": False, "error": "Extensão não conectada ao Vortex."})

        try:
            if route == "/add":
                url = str(data.get("url", "")).strip()
                if not url.lower().startswith(("http://", "https://")):
                    return self._send(400, {"ok": False, "error": "Link inválido."})
                return self._send(200, {"ok": True, **(bridge.on_add(data) or {})})
            if route == "/probe":
                return self._send(200, bridge.on_probe(data))
            if route == "/prefs":
                return self._send(200, bridge.on_prefs(data))
            if route == "/hint":
                return self._send(200, bridge.on_hint(data) or {"ok": True})
            if route == "/check":
                return self._send(200, bridge.on_check(data) or {"ok": True, "done": []})
            if route == "/show":
                bridge.on_show(data) if data else bridge.on_show()
                return self._send(200, {"ok": True})
        except Exception as e:  # noqa: BLE001
            return self._send(500, {"ok": False, "error": str(e)})
        self._send(404, {"ok": False})


class BridgeServer:
    def __init__(self, settings, on_add, on_show, on_probe=None, on_pair=None, on_prefs=None,
                 media_path=None, media_key: str = "", on_hint=None, on_check=None):
        self.settings = settings
        self.media_path = media_path
        self.media_key = media_key
        self.on_prefs = on_prefs or (lambda data=None: {"ok": True})
        self.on_hint = on_hint or (lambda data: {"ok": True})
        self.on_check = on_check or (lambda data: {"ok": True, "done": []})
        self.on_add = on_add
        self.on_show = on_show
        self.on_probe = on_probe or (lambda data: {"ok": False})
        self.on_pair = on_pair
        self.port = int(settings.get("server_port"))
        self.httpd = None

    def request_pair(self, origin: str, browser: str) -> bool:
        if not self.on_pair:
            return False
        decision = {"allowed": False}
        done = threading.Event()

        def answer(allowed: bool):
            decision["allowed"] = bool(allowed)
            done.set()

        self.on_pair(origin, browser, answer)
        done.wait(timeout=120)
        return decision["allowed"]

    def start(self):
        self.httpd = _Server(("127.0.0.1", self.port), _Handler)
        self.httpd.bridge = self
        threading.Thread(target=self.httpd.serve_forever, name="vortex-bridge", daemon=True).start()

    def stop(self):
        if self.httpd:
            self.httpd.shutdown()
            self.httpd.server_close()

    @staticmethod
    def ping(port: int) -> bool:
        try:
            with urllib.request.urlopen(f"http://127.0.0.1:{port}/ping", timeout=1.5) as r:
                return json.load(r).get("app") == APP_NAME
        except Exception:  # noqa: BLE001
            return False

    @staticmethod
    def request_show(port: int, token: str, intent: dict | None = None):
        body = json.dumps(intent or {}).encode()
        req = urllib.request.Request(f"http://127.0.0.1:{port}/show", data=body, method="POST",
                                     headers={"X-Vortex-Token": token, "Content-Type": "application/json"})
        try:
            urllib.request.urlopen(req, timeout=1.5).close()
        except Exception:  # noqa: BLE001
            pass
