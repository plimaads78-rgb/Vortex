"""Carimbo de data/hora dos arquivos.

Define data de criação, modificação e acesso iguais ao momento escolhido, para que o
Windows Explorer ordene os downloads na ordem real em que chegaram.
"""
import os
import sys
from datetime import datetime


def stamp(path, ts: float):
    path = str(path)
    os.utime(path, (ts, ts))
    if sys.platform == "win32":
        _set_creation_time_windows(path, ts)


def _set_creation_time_windows(path: str, ts: float):
    import ctypes
    from ctypes import wintypes

    kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)
    kernel32.CreateFileW.restype = wintypes.HANDLE
    kernel32.CreateFileW.argtypes = [wintypes.LPCWSTR, wintypes.DWORD, wintypes.DWORD, wintypes.LPVOID,
                                     wintypes.DWORD, wintypes.DWORD, wintypes.HANDLE]

    class FILETIME(ctypes.Structure):
        _fields_ = [("low", wintypes.DWORD), ("high", wintypes.DWORD)]

    kernel32.SetFileTime.argtypes = [wintypes.HANDLE, ctypes.POINTER(FILETIME),
                                     ctypes.POINTER(FILETIME), ctypes.POINTER(FILETIME)]
    kernel32.CloseHandle.argtypes = [wintypes.HANDLE]

    FILE_WRITE_ATTRIBUTES = 0x100
    OPEN_EXISTING = 3
    FILE_FLAG_BACKUP_SEMANTICS = 0x02000000
    INVALID = wintypes.HANDLE(-1).value

    handle = kernel32.CreateFileW(path, FILE_WRITE_ATTRIBUTES, 0x7, None, OPEN_EXISTING,
                                  FILE_FLAG_BACKUP_SEMANTICS, None)
    if not handle or handle == INVALID:
        return
    try:
        value = int(ts * 10_000_000) + 116444736000000000
        ft = FILETIME(value & 0xFFFFFFFF, value >> 32)
        kernel32.SetFileTime(handle, ctypes.byref(ft), ctypes.byref(ft), ctypes.byref(ft))
    finally:
        kernel32.CloseHandle(handle)


def datetime_prefix(ts: float) -> str:
    return datetime.fromtimestamp(ts).strftime("%Y-%m-%d %H-%M-%S")
