"""Guarda de dados sensíveis no próprio Windows (DPAPI): só a sua conta deste computador consegue ler.

Usado para a sessão e a chave de API do Telegram. Fora do Windows (desenvolvimento), grava em texto simples.
"""
import base64
import ctypes
import json
import os
import sys
from pathlib import Path

IS_WIN = sys.platform == "win32"
_ENTROPY = b"Vortex/secure/v1"


if IS_WIN:
    from ctypes import wintypes

    class _Blob(ctypes.Structure):
        _fields_ = [("cbData", wintypes.DWORD), ("pbData", ctypes.POINTER(ctypes.c_char))]

    def _blob(data: bytes) -> _Blob:
        buf = ctypes.create_string_buffer(data, len(data))
        return _Blob(len(data), ctypes.cast(buf, ctypes.POINTER(ctypes.c_char)))

    def _take(blob: _Blob) -> bytes:
        try:
            return ctypes.string_at(blob.pbData, blob.cbData)
        finally:
            ctypes.windll.kernel32.LocalFree(blob.pbData)

    def protect(data: bytes) -> bytes:
        src, ent, out = _blob(data), _blob(_ENTROPY), _Blob()
        if not ctypes.windll.crypt32.CryptProtectData(ctypes.byref(src), None, ctypes.byref(ent), None, None,
                                                      0x01, ctypes.byref(out)):   # sem janela de interface
            raise OSError("Não foi possível proteger os dados (DPAPI).")
        return _take(out)

    def unprotect(data: bytes) -> bytes:
        src, ent, out = _blob(data), _blob(_ENTROPY), _Blob()
        if not ctypes.windll.crypt32.CryptUnprotectData(ctypes.byref(src), None, ctypes.byref(ent), None, None,
                                                        0x01, ctypes.byref(out)):
            raise OSError("Não foi possível ler os dados protegidos (DPAPI).")
        return _take(out)
else:
    def protect(data: bytes) -> bytes:
        return b"plain:" + base64.b64encode(data)

    def unprotect(data: bytes) -> bytes:
        if data.startswith(b"plain:"):
            return base64.b64decode(data[6:])
        raise OSError("Formato desconhecido.")


def save_json(path: Path, obj: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_bytes(protect(json.dumps(obj, ensure_ascii=False).encode("utf-8")))
    os.replace(tmp, path)


def load_json(path: Path) -> dict:
    try:
        return json.loads(unprotect(path.read_bytes()).decode("utf-8"))
    except (OSError, ValueError):
        return {}


def wipe(path: Path) -> None:
    try:
        path.unlink()
    except OSError:
        pass
