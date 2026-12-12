"""Configurações persistentes do Vortex."""
import copy
import json
import os
import secrets
import sys
import threading
from pathlib import Path

from . import DATA_DIR_NAME

OTHER = "Outros"
PRIVATE = "Privado"

DEFAULT_CATEGORIES = {
    "Vídeos": ["mp4", "mkv", "avi", "mov", "wmv", "flv", "webm", "m4v", "mpg", "mpeg", "3gp", "ts"],
    "Músicas": ["mp3", "wav", "flac", "aac", "ogg", "m4a", "wma", "opus"],
    "Imagens": ["jpg", "jpeg", "png", "gif", "webp", "bmp", "svg", "tif", "tiff", "heic", "avif", "ico", "psd"],
    "Documentos": ["pdf", "doc", "docx", "xls", "xlsx", "ppt", "pptx", "txt", "odt", "ods", "odp",
                   "csv", "rtf", "epub"],
    "Compactados": ["zip", "rar", "7z", "tar", "gz", "bz2", "xz", "iso"],
    "Programas": ["exe", "msi", "apk", "msix", "appx", "jar", "bat"],
}

DEFAULT_PROFILES: list = []   # perfis por site são criados pelo usuário (Configurações › Organização)

DEFAULT_UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
              "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36")


def app_data_dir() -> Path:
    if sys.platform == "win32":
        base = Path(os.environ.get("APPDATA") or Path.home())
    else:
        base = Path(os.environ.get("XDG_CONFIG_HOME") or (Path.home() / ".config"))
    d = base / DATA_DIR_NAME
    d.mkdir(parents=True, exist_ok=True)
    return d


def _defaults() -> dict:
    return {
        # Geral
        "download_dir": str(Path.home() / "Downloads" / "Vortex"),
        "organize_by_category": True,
        "subfolder_by_extension": True,
        "categories": copy.deepcopy(DEFAULT_CATEGORIES),
        "connections": 8,
        "max_simultaneous": 3,
        "speed_limit_enabled": False,
        "speed_limit_kbps": 2048,
        "minimize_to_tray": True,
        "autostart": False,
        "show_mini_window": True,
        "clipboard_monitor": True,
        "copy_image_download": True,       # "Copiar endereço da imagem" no navegador baixa a imagem
        "game_mode": False,
        "group_by": "date",                # date | site | none
        # Redes sociais
        "social_folders": True,            # Instagram › Imagens / Vídeos, X › Imagens / Vídeos…
        "social_image_button": True,       # botão "Salvar imagem" e lote com prévia sobre os posts
        "social_skip_dupes": True,         # o que já foi baixado não baixa de novo
        "social_captions": True,           # legenda do post num .txt ao lado das mídias
        "social_shortcut": True,           # Alt+S salva a mídia sob o mouse
        # Vídeos
        "ask_video_options": True,         # mostrar painel de qualidade antes de baixar
        "always_best": False,              # sempre a melhor qualidade
        "remember_choices": True,
        "last": {"quality": "best", "video_container": "mp4", "audio_container": "mp3", "folder": ""},
        "site_profiles": copy.deepcopy(DEFAULT_PROFILES),
        "cookies_browser": "none",
        "cookies_file": "",
        "ffmpeg_path": "",
        "engine_auto_update": True,
        "lite_effects": False,
        "theme_color": "#ff0011",          # cor de tema (acento da interface, logo, bandeja e atalhos)
        "theme_icon_applied": "",          # cor já aplicada aos atalhos do Windows
        "side_collapsed": False,           # barra lateral recolhida (só ícones)
        # notificações próprias do Vortex
        "notify_start": True,
        "notify_finish": True,
        "notify_error": True,
        "notify_seconds": 1.5,             # avisos simples
        "notify_action_seconds": 4.0,      # avisos com botão (ex.: "Link copiado → Baixar")
        "notify_hover_pause": True,        # o aviso espera enquanto o mouse estiver em cima
        "notify_position": "br",           # br | tr | bl | tl
        "notify_received": True,           # imagem baixada / recebido do navegador
        "sound_finish": True,
        "sound_error": True,
        "sound_finish_file": "",
        "sound_error_file": "",
        # GIF, atualização e lista
        "gif_quality": "maxima",
        "update_auto_check": True,
        "update_skip": "",
        "update_checked_at": 0,
        "last_version_seen": "",
        "list_density": "comfortable",
        "list_thumb": 56,
        "list_details": True,
        "list_columns": ["size", "progress", "speed", "status", "started", "finished"],
        "list_sort": {"key": "added", "dir": "desc"},
        "drawer_width": 380,
        "settings_geom": None,             # posição e tamanho da janela de Configurações
        "list_view": "list",
        "grid_size": 210,
        # navegadores e rede Tor
        "browsers_asked": False,
        "tor_browser_dir": "",
        "tor_proxy": "socks5h://127.0.0.1:9150",
        "engine_last_check": 0,
        # Data e hora
        "timestamp_mode": "download",
        "prefix_datetime": False,
        # Navegador
        "server_port": 47321,
        "token": secrets.token_urlsafe(18),
        "confirm_browser_downloads": False,
        # Agendador
        "schedule_enabled": False,
        "schedule_start": "02:00",
        "schedule_stop": "07:00",
        "schedule_days": [0, 1, 2, 3, 4, 5, 6],
        "on_queue_done": "nothing",
        # Estado
        "first_run_done": False,
        "user_agent": DEFAULT_UA,
    }


class Settings:
    def __init__(self, path: Path | None = None):
        self.path = path or (app_data_dir() / "settings.json")
        self._lock = threading.RLock()
        self._data = _defaults()
        self._load()

    def _load(self):
        try:
            with open(self.path, "r", encoding="utf-8") as f:
                stored = json.load(f)
            if isinstance(stored, dict):
                last = {**self._data["last"], **(stored.get("last") or {})}
                self._data.update(stored)
                self._data["last"] = last
                # perfis automáticos de versões de teste antigas não existem mais (perfis agora são só por domínio)
                self._data["site_profiles"] = [p for p in self._data.get("site_profiles") or []
                                               if isinstance(p, dict) and not str(p.get("match", "")).startswith("@")]
        except (OSError, ValueError):
            pass
        self.save()

    def get(self, key, default=None):
        with self._lock:
            return copy.deepcopy(self._data.get(key, default))

    def all(self) -> dict:
        with self._lock:
            return copy.deepcopy(self._data)

    def set(self, key, value, save=True):
        with self._lock:
            self._data[key] = value
            if save:
                self.save()

    def update(self, values: dict):
        with self._lock:
            self._data.update(values)
            self.save()

    def save(self):
        with self._lock:
            tmp = self.path.with_suffix(".tmp")
            with open(tmp, "w", encoding="utf-8") as f:
                json.dump(self._data, f, ensure_ascii=False, indent=2)
            os.replace(tmp, self.path)
