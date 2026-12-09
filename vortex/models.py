"""Modelo de dados de um download."""
import threading
import time

STATUS_LABELS = {
    "queued": "Na fila",
    "downloading": "Baixando",
    "paused": "Pausado",
    "completed": "Concluído",
    "error": "Erro",
    "scheduled": "Agendado",
}


class Segment:
    __slots__ = ("start", "end", "done", "owned")

    def __init__(self, start: int, end: int, done: int = 0):
        self.start = start
        self.end = end
        self.done = done
        self.owned = False

    @property
    def remaining(self) -> int:
        return max(0, self.end - (self.start + self.done) + 1)

    def to_list(self):
        return [self.start, self.end, self.done]


class DownloadItem:
    FIELDS = {
        "id": "", "url": "", "kind": "http", "filename": "", "filename_locked": False, "title": "",
        "status": "queued", "total": 0, "downloaded": 0, "error": "", "error_code": "", "category": "",
        "dest_category": "", "save_path": "", "save_dir": "", "temp_dir": "", "referer": "", "page_url": "",
        "cookies": "", "user_agent": "", "connections": 8, "resumable": False, "created_at": 0.0,
        "completed_at": 0.0, "scheduled_at": 0.0, "video_quality": "", "container": "", "last_modified": 0.0,
        "thumbnail": "", "site": "", "uploader": "", "duration": 0, "video_id": "", "refresh_pending": False,
        "page_title": "", "started_at": 0.0, "convert": "", "thumb_local": False, "proxy": "",
        "tg": None,   # mensagem do Telegram: {"username"|"channel"|"chat"|"user"|..., "msg": id}
        "social": "",    # pasta da rede social (Instagram, X…): Vortex\<rede>\<tipo>
        "caption": "",   # legenda do post, salva num .txt ao lado (Configurações › Redes sociais)
        "preinfo": None,  # formatos já lidos na página pela extensão (Instagram): baixa sem consultar o site de novo
    }

    def __init__(self, **kw):
        for key, default in self.FIELDS.items():
            setattr(self, key, kw.get(key, default))
        if not self.created_at:
            self.created_at = time.time()
        self.segments: list[Segment] = []
        self.seg_lock = threading.Lock()
        # Estado em memória (não persistido)
        self.speed = 0.0
        self.force = False
        self.detail = ""
        self._last_bytes = self.downloaded

    @property
    def display_name(self) -> str:
        return self.filename or self.title or self.url

    @property
    def progress(self) -> float:
        if self.status == "completed":
            return 1.0
        return min(1.0, self.downloaded / self.total) if self.total else 0.0

    @property
    def eta(self):
        if self.status != "downloading" or not self.total or self.speed < 1:
            return None
        return (self.total - self.downloaded) / self.speed

    def segment_view(self) -> list:
        """Progresso de cada conexão, em frações do arquivo, para a interface."""
        if not self.total:
            return []
        with self.seg_lock:
            segs = [(s.start, s.end, s.done) for s in self.segments]
        out = []
        for start, end, done in segs:
            size = end - start + 1 + 0.0
            out.append({"from": start / self.total, "size": size / self.total,
                        "done": min(1.0, done / size) if size else 1.0})
        return out

    def to_dict(self) -> dict:
        with self.seg_lock:
            data = {k: getattr(self, k) for k in self.FIELDS}
            data["segments"] = [s.to_list() for s in self.segments]
        return data

    @classmethod
    def from_dict(cls, data: dict) -> "DownloadItem":
        item = cls(**{k: data[k] for k in cls.FIELDS if k in data})
        item.segments = [Segment(*s) for s in data.get("segments", [])]
        return item
