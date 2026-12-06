"""Integração com o Telegram: a sua conta, dentro do Vortex.

O Vortex conversa com o Telegram pelo MTProto (o protocolo dos aplicativos oficiais), com a biblioteca Telethon.
- api_id / api_hash: do próprio usuário (my.telegram.org/apps). Nada disso fica no código do Vortex.
- Sessão (o "crachá" que mantém você logado): guardada com DPAPI em %APPDATA%\\VortexDownloader\\telegram.bin.
  "Sair" encerra a sessão no Telegram e apaga o arquivo.
- Chats com "salvar conteúdo restrito" ligado pelo dono não são baixados.
- O download usa várias partes em paralelo, com retomada (as partes ficam no item, como nos downloads comuns).
"""
import asyncio
import re
import threading
import time
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

from . import VERSION, secure
from .config import app_data_dir
from .log import get_logger
from .models import Segment
from .utils import sanitize_filename

log = get_logger("telegram")
APPS_URL = "https://my.telegram.org/apps"
CHUNK = 512 * 1024                      # tamanho de cada pedido (máximo aceito pelo Telegram)
MAX_PARTS = 4                           # partes simultâneas por arquivo (o Telegram limita conexões por conta)
STORE_NAME = "telegram.bin"


class TelegramError(Exception):
    def __init__(self, message: str, code: str = "telegram"):
        super().__init__(message)
        self.code = code


# ------------------------------------------------------------------ links e referências
_TME = re.compile(r"^(?:https?://)?(?:www\.)?(?:t\.me|telegram\.me|telegram\.dog)/(.+)$", re.I)
_USERNAME = re.compile(r"[A-Za-z][A-Za-z0-9_]{3,31}")
_RESERVED = {"joinchat", "addstickers", "addemoji", "share", "proxy", "socks", "iv", "boost", "c", "s", "m", "addlist"}


def parse_link(url: str) -> dict | None:
    """t.me/canal/123, t.me/canal/topico/123, t.me/c/123456/789, t.me/s/canal/123, tg://resolve e tg://privatepost."""
    url = (url or "").strip()
    try:
        if url.lower().startswith("tg://"):
            u = urlsplit(url)
            q = parse_qs(u.query)
            if u.netloc == "resolve" and q.get("domain") and q.get("post"):
                return {"username": q["domain"][0], "msg": int(q["post"][0])}
            if u.netloc == "privatepost" and q.get("channel") and q.get("post"):
                return {"channel": int(q["channel"][0]), "msg": int(q["post"][0])}
            return None
        m = _TME.match(url)
        if not m:
            return None
        parts = m.group(1).split("?")[0].split("#")[0].strip("/").split("/")
        if parts and parts[0] == "s":
            parts = parts[1:]
        if len(parts) >= 3 and parts[0] == "c" and parts[1].isdigit() and parts[-1].isdigit():
            return {"channel": int(parts[1]), "msg": int(parts[-1])}
        if len(parts) >= 2 and _USERNAME.fullmatch(parts[0]) and parts[0].lower() not in _RESERVED and parts[-1].isdigit():
            return {"username": parts[0], "msg": int(parts[-1])}
    except ValueError:
        return None
    return None


def web_ref(data: dict) -> dict | None:
    """Referência enviada pela extensão no Telegram Web.
    Versão K: peer = -id para canais e grupos (sem o -100), id positivo para pessoas; a extensão já converte o
    número interno da mensagem no número real. Versão A: peer = -100id (canal), -id (grupo) ou id (pessoa)."""
    try:
        msg = int(data.get("msg") or 0)
    except (TypeError, ValueError):
        return None
    if msg <= 0:
        return None
    peer = str(data.get("peer") or "").strip()
    ref: dict = {"msg": msg}
    try:
        ts = int(float(data.get("ts") or 0))
        if ts > 0:
            ref["ts"] = ts
    except (TypeError, ValueError):
        pass
    if peer.startswith("@") and _USERNAME.fullmatch(peer[1:]):
        ref["username"] = peer[1:]
        return ref
    if not re.fullmatch(r"-?\d{1,20}", peer):
        return None
    n = int(peer)
    if data.get("client") == "a":
        if peer.startswith("-100") and len(peer) > 4:
            ref["channel"] = int(peer[4:])
        elif n < 0:
            ref["chat"] = -n
        else:
            ref["user"] = n
    elif n < 0:
        ref["channel_or_chat"] = -n
    else:
        ref["user"] = n
    return ref


def ref_url(ref: dict) -> str:
    """Endereço legível do item (também usado para reconhecer repetidos)."""
    if ref.get("username"):
        return f"https://t.me/{ref['username']}/{ref['msg']}"
    if ref.get("channel"):
        return f"https://t.me/c/{ref['channel']}/{ref['msg']}"
    peer = ref.get("channel_or_chat") or ref.get("chat") or ref.get("user") or 0
    return f"tg://mensagem?peer={peer}&id={ref['msg']}"


def available() -> bool:
    import importlib.util
    return importlib.util.find_spec("telethon") is not None


def _qr_data_uri(text: str) -> str:
    try:
        import segno
        return segno.make(text, error="m").svg_data_uri(scale=6, dark="#0b0b0d", light="#ffffff", border=2)
    except Exception:  # noqa: BLE001
        return ""


# ------------------------------------------------------------------ serviço (um loop asyncio próprio)
class TelegramService:
    def __init__(self):
        self.path = app_data_dir() / STORE_NAME
        self.data: dict = secure.load_json(self.path)
        self._loop: asyncio.AbstractEventLoop | None = None
        self._client = None
        self._login_client = None
        self._login: dict = {}
        self._lock = threading.Lock()

    # ---------------------------------------------------- infraestrutura
    def _loop_ready(self) -> asyncio.AbstractEventLoop:
        with self._lock:
            if self._loop is None:
                loop = asyncio.new_event_loop()
                threading.Thread(target=loop.run_forever, name="telegram", daemon=True).start()
                self._loop = loop
            return self._loop

    def submit(self, coro):
        return asyncio.run_coroutine_threadsafe(coro, self._loop_ready())

    def call(self, coro, timeout: float = 60):
        return self.submit(coro).result(timeout)

    def _save(self):
        secure.save_json(self.path, self.data)

    def _make_client(self, updates: bool = False):
        from telethon import TelegramClient
        from telethon.sessions import StringSession
        if not self.configured():
            raise TelegramError("Informe o api_id e o api_hash em Configurações › Telegram.", "telegram_setup")
        return TelegramClient(StringSession(self.data.get("session") or ""), int(self.data["api_id"]),
                              str(self.data["api_hash"]), device_model="Vortex", system_version="Windows",
                              app_version=VERSION, lang_code="pt", system_lang_code="pt-BR",
                              receive_updates=updates, flood_sleep_threshold=60, request_retries=4)

    async def _client_ready(self):
        if not self.logged():
            raise TelegramError("Entre na sua conta do Telegram em Configurações › Telegram.", "telegram_login")
        if self._client is None:
            self._client = self._make_client()
        if not self._client.is_connected():
            await self._client.connect()
        if not await self._client.is_user_authorized():
            self.data.pop("session", None)
            self.data.pop("me", None)
            self._save()
            self._client = None
            raise TelegramError("A sessão do Telegram expirou. Entre de novo em Configurações › Telegram.", "telegram_login")
        return self._client

    # ---------------------------------------------------- estado e credenciais
    def configured(self) -> bool:
        return bool(self.data.get("api_id")) and bool(self.data.get("api_hash"))

    def logged(self) -> bool:
        return self.configured() and bool(self.data.get("session")) and bool(self.data.get("me"))

    def status(self) -> dict:
        return {"available": available(), "configured": self.configured(), "logged": self.logged(),
                "me": self.data.get("me") or {}, "apiId": str(self.data.get("api_id") or ""), "appsUrl": APPS_URL,
                "login": {k: v for k, v in self._login.items() if k in ("state", "error", "qr", "hint")}}

    def set_credentials(self, api_id: str, api_hash: str) -> dict:
        api_id, api_hash = str(api_id or "").strip(), str(api_hash or "").strip().lower()
        if not re.fullmatch(r"\d{3,12}", api_id):
            return {"ok": False, "error": "O api_id é um número (ex.: 1234567)."}
        if not re.fullmatch(r"[0-9a-f]{32}", api_hash):
            return {"ok": False, "error": "O api_hash tem 32 letras e números (0-9, a-f)."}
        if (str(self.data.get("api_id")), self.data.get("api_hash")) != (api_id, api_hash):
            self._forget_session()
        self.data.update({"api_id": int(api_id), "api_hash": api_hash})
        self._save()
        return {"ok": True}

    def _forget_session(self):
        for k in ("session", "me", "peers"):
            self.data.pop(k, None)
        self._client = None

    # ---------------------------------------------------- login
    async def _login_client_ready(self):
        if self._login_client is None:
            self.data.pop("session", None)
            self._login_client = self._make_client(updates=True)   # o QR code chega como atualização
        if not self._login_client.is_connected():
            await self._login_client.connect()
        return self._login_client

    async def _finish_login(self):
        client = self._login_client
        me = await client.get_me()
        self.data["session"] = client.session.save()
        self.data["me"] = {"id": me.id, "name": " ".join(x for x in (me.first_name, me.last_name) if x) or "Conta",
                           "username": me.username or "", "phone": (me.phone or "")[-4:]}
        self._save()
        self._login = {"state": "done"}
        await client.disconnect()
        self._login_client = None
        self._client = None
        log.info("Telegram conectado como %s", self.data["me"].get("username") or self.data["me"].get("name"))

    def login_qr(self) -> dict:
        try:
            return self.call(self._login_qr(), 40)
        except Exception as e:  # noqa: BLE001
            return {"ok": False, "error": _friendly(e)}

    async def _login_qr(self):
        client = await self._login_client_ready()
        qr = await client.qr_login()
        self._login = {"state": "qr", "qr": _qr_data_uri(qr.url), "started": time.time()}

        async def wait():
            from telethon.errors import SessionPasswordNeededError
            while time.time() - self._login.get("started", 0) < 300 and self._login.get("state") == "qr":
                try:
                    await qr.wait(timeout=max(5, (qr.expires.timestamp() - time.time()) if qr.expires else 30))
                    await self._finish_login()
                    return
                except asyncio.TimeoutError:
                    await qr.recreate()
                    self._login["qr"] = _qr_data_uri(qr.url)
                except SessionPasswordNeededError:
                    self._login = {"state": "password", "hint": await _password_hint(client)}
                    return
                except Exception as e:  # noqa: BLE001
                    self._login = {"state": "error", "error": _friendly(e)}
                    return
            if self._login.get("state") == "qr":
                self._login = {"state": "error", "error": "O QR code expirou. Tente de novo."}

        asyncio.ensure_future(wait())
        return {"ok": True, "qr": self._login["qr"]}

    def login_phone(self, phone: str) -> dict:
        phone = re.sub(r"[^\d+]", "", str(phone or ""))
        if len(re.sub(r"\D", "", phone)) < 10:
            return {"ok": False, "error": "Informe o número com DDI e DDD (ex.: +55 63 99999-0000)."}
        try:
            return self.call(self._login_phone(phone), 60)
        except Exception as e:  # noqa: BLE001
            return {"ok": False, "error": _friendly(e)}

    async def _login_phone(self, phone):
        client = await self._login_client_ready()
        await client.send_code_request(phone)
        self._login = {"state": "code", "phone": phone}
        return {"ok": True}

    def login_code(self, code: str) -> dict:
        code = re.sub(r"\D", "", str(code or ""))
        if not code or "phone" not in self._login:
            return {"ok": False, "error": "Digite o código que o Telegram enviou."}
        try:
            return self.call(self._login_code(code), 60)
        except Exception as e:  # noqa: BLE001
            return {"ok": False, "error": _friendly(e)}

    async def _login_code(self, code):
        from telethon.errors import SessionPasswordNeededError
        client = await self._login_client_ready()
        try:
            await client.sign_in(self._login["phone"], code)
        except SessionPasswordNeededError:
            self._login = {"state": "password", "hint": await _password_hint(client)}
            return {"ok": True, "password": True}
        await self._finish_login()
        return {"ok": True}

    def login_password(self, password: str) -> dict:
        if not password:
            return {"ok": False, "error": "Digite a senha de verificação em duas etapas."}
        try:
            return self.call(self._login_password(str(password)), 60)
        except Exception as e:  # noqa: BLE001
            return {"ok": False, "error": _friendly(e)}

    async def _login_password(self, password):
        client = await self._login_client_ready()
        await client.sign_in(password=password)
        await self._finish_login()
        return {"ok": True}

    def login_cancel(self) -> dict:
        self._login = {}
        if self._login_client is not None:
            client, self._login_client = self._login_client, None
            try:
                self.call(client.disconnect(), 10)
            except Exception:  # noqa: BLE001
                pass
        return {"ok": True}

    def logout(self) -> dict:
        if self.logged():
            try:
                self.call(self._logout(), 20)
            except Exception as e:  # noqa: BLE001
                log.info("saída do Telegram: %s", e)
        self._forget_session()
        self._save()
        return {"ok": True}

    async def _logout(self):
        client = await self._client_ready()
        await client.log_out()

    # ---------------------------------------------------- chats e mensagens
    async def _entity(self, ref: dict):
        from telethon.tl.types import InputPeerChannel, InputPeerChat, InputPeerUser, PeerChannel, PeerUser
        client = await self._client_ready()
        if ref.get("username"):
            return await client.get_input_entity(ref["username"])
        known = self.data.get("peers") or {}
        tries = []
        if ref.get("channel"):
            tries = [("channel", ref["channel"])]
        elif ref.get("chat"):
            tries = [("chat", ref["chat"])]
        elif ref.get("user"):
            tries = [("user", ref["user"])]
        elif ref.get("channel_or_chat"):
            tries = [("channel", ref["channel_or_chat"]), ("chat", ref["channel_or_chat"])]
        for kind, pid in tries:
            saved = known.get(f"{kind}:{pid}")
            if kind == "chat":
                if len(tries) == 1:
                    return InputPeerChat(pid)        # grupo comum: não precisa de chave de acesso
                continue                             # canal ou grupo? decide pelos chats da conta
            if saved is not None:
                return InputPeerChannel(pid, int(saved)) if kind == "channel" else InputPeerUser(pid, int(saved))
            peer = PeerChannel(pid) if kind == "channel" else PeerUser(pid)
            try:
                return await client.get_input_entity(peer)
            except (ValueError, TypeError):
                pass
        # Ainda não conhecido nesta sessão: procura entre os chats da conta (uma vez; depois fica guardado).
        wanted = {f"{k}:{p}" for k, p in tries}
        async for dialog in client.iter_dialogs():
            ent = dialog.entity
            kind = "channel" if ent.__class__.__name__ == "Channel" else "chat" if ent.__class__.__name__ == "Chat" else "user"
            key = f"{kind}:{ent.id}"
            if key in wanted:
                if kind != "chat" and getattr(ent, "access_hash", None) is not None:
                    known[key] = str(ent.access_hash)
                    self.data["peers"] = dict(list(known.items())[-500:])
                    self._save()
                return await client.get_input_entity(ent)
        chat_try = next((p for k, p in tries if k == "chat"), None)
        if chat_try:
            return InputPeerChat(chat_try)
        raise TelegramError("Não encontrei este chat na sua conta. Entre no canal ou grupo, ou use “Copiar link” "
                            "da mensagem e cole no Vortex.", "telegram_chat")

    async def _message(self, ref: dict):
        client = await self._client_ready()
        entity = await self._entity(ref)
        msg = await client.get_messages(entity, ids=int(ref["msg"]))
        ts = ref.get("ts")
        if (msg is None or not msg.media) and ts:
            # número da mensagem não confere: acha pela data e hora exibidas
            async for m in client.iter_messages(entity, offset_date=ts + 2, limit=30):
                if m.media and abs(m.date.timestamp() - ts) <= 2:
                    msg = m
                    break
        if msg is None:
            raise TelegramError("Mensagem não encontrada (apagada ou sem acesso).", "telegram_msg")
        chat = await msg.get_chat()
        if getattr(msg, "noforwards", False) or getattr(chat, "noforwards", False):
            raise TelegramError("O dono deste chat restringiu salvar o conteúdo. O Vortex não baixa essa mídia.",
                                "telegram_protected")
        if not msg.file or not (msg.document or msg.photo):
            raise TelegramError("Esta mensagem não tem vídeo, foto, áudio ou arquivo.", "telegram_nomedia")
        return msg, chat

    @staticmethod
    def describe(msg, chat) -> dict:
        f = msg.file
        title = getattr(chat, "title", None) or " ".join(
            x for x in (getattr(chat, "first_name", ""), getattr(chat, "last_name", "")) if x) or "Telegram"
        ext = (f.ext or "").lower() or (".jpg" if msg.photo else "")
        if f.name:
            name = f.name
        else:
            caption = re.sub(r"\s+", " ", re.sub(r"https?://\S+", "", msg.message or "")).strip()
            stem = f"{title} - {caption[:60].rstrip(' ,.;:-')}" if caption else f"{title} - {msg.id}"
            name = stem + ext
        kind = "photo" if msg.photo else "video" if (f.mime_type or "").startswith("video/") else \
            "audio" if (f.mime_type or "").startswith("audio/") else "document"
        return {"filename": sanitize_filename(name, fallback=f"telegram-{msg.id}{ext}"), "size": int(f.size or 0),
                "kind": kind, "chat": title, "id": msg.id, "mime": f.mime_type or "",
                "duration": int(getattr(f, "duration", 0) or 0)}

    def info(self, ref: dict) -> dict:
        try:
            msg, chat = self.call(self._message(ref), 60)
            return {"ok": True, **self.describe(msg, chat)}
        except Exception as e:  # noqa: BLE001
            return {"ok": False, "error": _friendly(e), "code": getattr(e, "code", "telegram")}

    # ---------------------------------------------------- download em partes paralelas
    async def download(self, ref: dict, item, part: Path, stop: threading.Event, bucket=None) -> dict:
        from telethon.errors import FileReferenceExpiredError, FloodWaitError
        client = await self._client_ready()
        msg, chat = await self._message(ref)
        info = self.describe(msg, chat)
        size = info["size"]
        item.total = size
        loop = asyncio.get_running_loop()

        if msg.photo or not msg.document or size <= 2 * CHUNK:
            def progress(done, total):
                item.downloaded = int(done)
                item.total = int(total or size)
            out = await client.download_media(msg, file=str(part), progress_callback=progress)
            if out and Path(out) != part:
                Path(out).replace(part)
            item.downloaded = item.total = part.stat().st_size
            return info

        fresh = not item.segments or item.segments[-1].end != size - 1 or not part.exists() \
            or part.stat().st_size != size
        if fresh:
            n = max(1, min(int(item.connections or MAX_PARTS), MAX_PARTS, size // (2 * CHUNK) or 1))
            per = -(-size // n)
            per = -(-per // CHUNK) * CHUNK          # partes alinhadas ao tamanho do pedido
            with item.seg_lock:
                item.segments = [Segment(s, min(size, s + per) - 1) for s in range(0, size, per)]
            with open(part, "wb") as f:
                f.truncate(size)
        item.resumable = True
        doc = {"value": msg.document}

        async def worker(seg: Segment):
            while True:
                done = seg.done - (seg.done % CHUNK)      # recomeça do último pedaço completo
                pos = seg.start + done
                seg.done = done
                if pos > seg.end:
                    return
                limit = -(-(seg.end - pos + 1) // CHUNK)
                try:
                    with open(part, "r+b") as f:
                        async for chunk in client.iter_download(doc["value"], offset=pos, request_size=CHUNK,
                                                                limit=limit, file_size=size):
                            if stop.is_set():
                                return
                            data = chunk[: seg.end - pos + 1]
                            f.seek(pos)
                            f.write(data)
                            pos += len(data)
                            seg.done = pos - seg.start
                            if bucket is not None and bucket.rate:
                                await loop.run_in_executor(None, bucket.consume, len(data), stop)
                            if pos > seg.end:
                                return
                    if pos > seg.end:
                        return
                except FileReferenceExpiredError:
                    fresh = await client.get_messages(await self._entity(ref), ids=msg.id)
                    if not fresh or not fresh.document:
                        raise TelegramError("O arquivo deixou de existir no Telegram.", "telegram_msg")
                    doc["value"] = fresh.document
                except FloodWaitError as e:
                    if e.seconds > 300:
                        raise TelegramError(f"O Telegram pediu uma pausa de {e.seconds // 60} min. Tente mais tarde.",
                                            "telegram_flood") from e
                    item.detail = f"O Telegram pediu uma pausa de {e.seconds} s…"
                    await asyncio.sleep(e.seconds)
                    item.detail = ""

        async def progress_loop():
            while True:
                with item.seg_lock:
                    item.downloaded = sum(s.done for s in item.segments)
                await asyncio.sleep(0.25)

        ticker = asyncio.ensure_future(progress_loop())
        try:
            await asyncio.gather(*(worker(s) for s in list(item.segments)))
        finally:
            ticker.cancel()
            with item.seg_lock:
                item.downloaded = sum(s.done for s in item.segments)
        return info


async def _password_hint(client) -> str:
    try:
        from telethon.tl.functions.account import GetPasswordRequest
        pwd = await client(GetPasswordRequest())
        return pwd.hint or ""
    except Exception:  # noqa: BLE001
        return ""


def _friendly(e: Exception) -> str:
    """Mensagens do Telegram em português."""
    if isinstance(e, TelegramError):
        return str(e)
    name = e.__class__.__name__
    table = {
        "PhoneNumberInvalidError": "Número de telefone inválido.",
        "PhoneCodeInvalidError": "Código incorreto. Confira e digite de novo.",
        "PhoneCodeExpiredError": "O código expirou. Peça um novo.",
        "PasswordHashInvalidError": "Senha de verificação em duas etapas incorreta.",
        "ApiIdInvalidError": "api_id ou api_hash inválidos. Confira em my.telegram.org/apps.",
        "FloodWaitError": "O Telegram pediu uma pausa. Tente de novo daqui a pouco.",
        "PhoneNumberBannedError": "Este número está bloqueado no Telegram.",
        "AuthKeyUnregisteredError": "A sessão do Telegram expirou. Entre de novo.",
        "ChannelPrivateError": "Este canal é privado e sua conta não tem acesso.",
        "UsernameNotOccupiedError": "Esse @ não existe no Telegram.",
        "UsernameInvalidError": "Esse @ não existe no Telegram.",
        "TimeoutError": "O Telegram não respondeu a tempo. Tente de novo.",
        "ConnectionError": "Sem conexão com o Telegram.",
    }
    if name in table:
        return table[name]
    if name == "FloodWaitError" and getattr(e, "seconds", 0):
        return f"O Telegram pediu uma pausa de {e.seconds} s."
    return str(e) or name


_service: TelegramService | None = None
_service_lock = threading.Lock()


def service() -> TelegramService:
    global _service
    with _service_lock:
        if _service is None:
            _service = TelegramService()
        return _service


# ------------------------------------------------------------------ motor de download (mesma interface dos outros)
class TelegramDownloader:
    def __init__(self, item, settings, bucket, stop_event: threading.Event):
        self.item = item
        self.settings = settings
        self.bucket = bucket
        self.stop = stop_event

    def run(self) -> Path:
        from .http_engine import DownloadError, DownloadStopped
        svc = service()
        ref = dict(self.item.tg or {}) or parse_link(self.item.url)
        if not ref:
            raise DownloadError("Link do Telegram não reconhecido.", "telegram")
        if not available():
            raise DownloadError("Componente do Telegram ausente. Reinstale o Vortex.", "telegram")
        if not svc.logged():
            raise DownloadError("Entre na sua conta do Telegram em Configurações › Telegram.", "telegram_login")
        folder = Path(self.item.temp_dir)
        folder.mkdir(parents=True, exist_ok=True)
        part = folder / "telegram.part"
        self.item.detail = "Conectando ao Telegram…"
        fut = svc.submit(svc.download(ref, self.item, part, self.stop, self.bucket))
        while True:
            try:
                info = fut.result(timeout=0.3)
                break
            except TimeoutError:
                if self.stop.is_set():
                    fut.cancel()
                    raise DownloadStopped()
                if self.item.detail == "Conectando ao Telegram…" and self.item.total:
                    self.item.detail = ""
            except Exception as e:  # noqa: BLE001
                if self.stop.is_set():
                    raise DownloadStopped() from e
                raise DownloadError(_friendly(e), getattr(e, "code", "telegram")) from e
        if self.stop.is_set():
            raise DownloadStopped()
        self.item.detail = ""
        if not self.item.filename_locked:
            self.item.filename = info["filename"]
        self.item.title = self.item.title or info["filename"]
        final = folder / sanitize_filename(self.item.filename or info["filename"])
        part.replace(final)
        return final
