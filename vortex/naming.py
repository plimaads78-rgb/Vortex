"""Nomes dos arquivos baixados.

- Redes sociais (X, Instagram, TikTok, Facebook, Threads, Reddit…): "@autor - resumo da publicação #tags".
- YouTube e os demais sites: o título do vídeo ou da página.
- Repetições viram "nome (2).mp4" no momento de salvar (feito pelo gerenciador).
"""
import re
import unicodedata
from urllib.parse import urlparse

SOCIAL_HOSTS = (
    "x.com", "twitter.com", "instagram.com", "tiktok.com", "facebook.com", "fb.watch", "threads.net", "threads.com",
    "reddit.com", "redd.it", "kwai.com", "pinterest.com", "bsky.app", "tumblr.com", "snapchat.com", "linkedin.com",
)
SOCIAL_EXTRACTORS = ("twitter", "instagram", "tiktok", "facebook", "threads", "reddit", "kwai", "pinterest",
                     "bluesky", "tumblr", "snapchat", "linkedin")

# Pasta própria de cada rede (Configurações › Redes sociais): Vortex\Instagram\Imagens, Vortex\X\Vídeos…
SOCIAL_FOLDERS = (
    (("instagram.com", "cdninstagram.com"), "Instagram"),
    (("x.com", "twitter.com", "twimg.com"), "X"),
    (("facebook.com", "fb.watch"), "Facebook"),
    (("threads.net", "threads.com"), "Threads"),
    (("reddit.com", "redd.it"), "Reddit"),
    (("bsky.app",), "Bluesky"),
    (("pinterest.com", "pinterest.com.br", "pin.it", "pinimg.com"), "Pinterest"),
    (("tumblr.com",), "Tumblr"),
    (("tiktok.com",), "TikTok"),
    (("kwai.com",), "Kwai"),
)

SUMMARY_MAX = 60      # caracteres do resumo
NAME_MAX = 120        # nome inteiro, sem a extensão

_URL = re.compile(r"https?://\S+|www\.\S+", re.I)
_TAG = re.compile(r"(?<![\w&])#(\w[\wÀ-ɏ]*)", re.U)
_MENTION_PREFIX = re.compile(r"^(?:@\w+[\s,]*)+")
_SPACES = re.compile(r"\s+")
_GENERIC = re.compile(r"^(?:page|index|video|watch|embed|player|videoplayback|download|media|file|untitled|sem título)"
                      r"(?:\s*\(\d+\))?$", re.I)
_SITE_SUFFIX = re.compile(r"\s*[|\-–—·:]\s*[^|\-–—·:]{2,40}$")


def win_safe(name: str) -> str:
    """Remove o que o Windows não aceita em nomes, sem trocar por "_" (fica mais legível)."""
    name = name.replace(":", " -").replace("/", "-").replace("\\", "-").replace("|", "-")
    name = re.sub(r'[<>"?*\x00-\x1f]', "", name)
    return _SPACES.sub(" ", name).strip(" .")


def host_of(url: str) -> str:
    try:
        return (urlparse(url).hostname or "").lower().removeprefix("www.")
    except ValueError:
        return ""


def social_folder(*urls: str) -> str:
    """Nome da pasta da rede social do primeiro endereço reconhecido ("" quando nenhum é de rede social)."""
    for url in urls:
        host = host_of(url) if "://" in str(url or "") else str(url or "").lower().removeprefix("www.")
        if not host:
            continue
        for hosts, folder in SOCIAL_FOLDERS:
            if any(host == h or host.endswith("." + h) for h in hosts):
                return folder
    return ""


def is_social(url: str = "", extractor: str = "") -> bool:
    host = host_of(url)
    if host and any(host == h or host.endswith("." + h) for h in SOCIAL_HOSTS):
        return True
    ex = (extractor or "").lower()
    return any(ex.startswith(s) for s in SOCIAL_EXTRACTORS)


def _clean(text: str) -> str:
    text = unicodedata.normalize("NFC", str(text or ""))
    text = "".join(ch for ch in text if unicodedata.category(ch)[0] != "C" or ch in "\n\t")
    return _SPACES.sub(" ", text).strip()


def _cut(text: str, limit: int) -> str:
    if len(text) <= limit:
        return text
    cut = text[:limit + 1]
    space = cut.rfind(" ")
    return (cut[:space] if space > limit * 0.55 else text[:limit]).rstrip(" ,.;:-–—")


def looks_generic(title: str, video_id: str = "") -> bool:
    """Títulos que não dizem nada: vazios, "embed", "video", ou só o código do vídeo."""
    t = _clean(title)
    if not t or _GENERIC.match(t):
        return True
    if video_id and t.replace(" ", "") in (video_id, f"[{video_id}]"):
        return True
    # códigos aleatórios (ex.: "IsaKFeQnhEW70CX3", "isSTwO8rlEX6i-eP"): uma palavra só, letras e números misturados
    return bool(re.fullmatch(r"[A-Za-z0-9_-]{10,}", t)) and bool(re.search(r"\d", t)) and bool(re.search(r"[a-z]", t)) \
        and bool(re.search(r"[A-Z]", t))


def clean_page_title(page_title: str) -> str:
    """Tira o nome do site do fim do título da aba ("Aula 3 - MeuSite.com" → "Aula 3")."""
    t = _clean(page_title)
    for _ in range(2):
        m = _SITE_SUFFIX.search(t)
        if not m or len(t) - len(m.group(0)) < 8:
            break
        tail = m.group(0).strip(" |-–—·:").lower()
        if re.search(r"\.(com|io|net|org|tv|br|to|me|cc)\b|tube|hub|youtube|vimeo|"
                     r"assistir|online|hd\b|grátis|gratis|watch|free|"
                     r"pinterest|instagram|facebook|reddit|tumblr|threads|bluesky|^x$|twitter|tiktok", tail):
            t = t[:m.start()].strip()
        else:
            break
    return t


_HANDLE = re.compile(r"[A-Za-z0-9_.]{2,40}")


def _author(info: dict) -> str:
    """@usuário quando existe (X: uploader_id; Instagram: channel; TikTok/Reddit: uploader); senão o nome exibido."""
    for key in ("uploader_id", "uploader", "channel"):
        v = str(info.get(key) or "").strip().lstrip("@")
        if v and _HANDLE.fullmatch(v) and not v.isdigit():
            return "@" + v
    return _clean(info.get("uploader") or info.get("channel") or "")


def social_name(info: dict) -> str:
    author = _author(info)
    text = _clean(info.get("description") or "")
    title = _clean(info.get("title") or "")
    if not text:
        # O X monta o título como "Nome - texto"; o Instagram como "Video by fulano".
        text = re.sub(r"^(video|reel|post|photo) by .+$", "", title, flags=re.I)
        uploader = _clean(info.get("uploader") or "")
        if uploader and text.lower().startswith(uploader.lower() + " - "):
            text = text[len(uploader) + 3:]
    tags = []
    for t in _TAG.findall(text):
        if t.lower() not in (x.lower() for x in tags):
            tags.append(t)
    for t in info.get("tags") or []:
        t = re.sub(r"\W+", "", str(t))
        if t and t.lower() not in (x.lower() for x in tags):
            tags.append(t)
    summary = _URL.sub("", text)
    summary = _TAG.sub("", summary)
    summary = _MENTION_PREFIX.sub("", _clean(summary))
    summary = _clean(summary.split("\n")[0])
    summary = _cut(summary, SUMMARY_MAX)
    if not author:
        return ""                              # sem autor (link que não é de um post): o título da página é melhor
    name = author + (f" - {summary}" if summary else "")
    for t in tags:
        piece = f" #{t}"
        if len(name) + len(piece) > NAME_MAX:
            break
        name += piece
    if name == author:
        vid = str(info.get("id") or "").strip()
        name = f"{author} - {vid}" if vid else author
    return name


def page_name(info: dict, page_title: str = "") -> str:
    title = _clean(info.get("title") or "")
    if looks_generic(title, str(info.get("id") or "")):
        alt = clean_page_title(page_title)
        if alt and not looks_generic(alt):
            title = alt
    return _cut(title, NAME_MAX) if title else ""


def build(info: dict, page_url: str = "", page_title: str = "") -> str:
    """Nome final (sem extensão) para um vídeo/áudio; "" quando não há o que usar."""
    url = str(info.get("webpage_url") or info.get("original_url") or "") or page_url
    if is_social(url, str(info.get("extractor_key") or info.get("extractor") or "")) or is_social(page_url):
        name = social_name(info)
        if name:
            return win_safe(name)
    return win_safe(page_name(info, page_title))


def post_media_name(post: dict, index: int = 1, total: int = 1, ext: str = "") -> str:
    """Nome de uma mídia de post (imagem ou vídeo direto): "@autor - resumo #tags (2 de 5).jpg"."""
    info = {"uploader_id": post.get("author") or "", "uploader": post.get("authorName") or post.get("author") or "",
            "description": post.get("text") or "", "title": post.get("title") or "", "id": post.get("id") or ""}
    base = social_name(info) or page_name({"title": post.get("title") or ""}, post.get("pageTitle") or "")
    if not base:
        site = social_folder(post.get("url") or "") or "Post"
        base = f"{site} {post.get('id') or ''}".strip()
    if total > 1:
        piece = f" ({index} de {total})"
        base = _cut(base, NAME_MAX - len(piece)) + piece
    ext = re.sub(r"[^a-z0-9]", "", str(ext or "").lower())[:5]
    return win_safe(base) + (f".{ext}" if ext else "")


_PART = re.compile(r"\s\(\d+ de \d+\)$")


def caption_file_stem(media_stem: str) -> str:
    """Nome do .txt da legenda: o da mídia sem o "(2 de 5)"."""
    return _PART.sub("", media_stem).strip() or media_stem


def for_direct_file(current: str, page_title: str) -> str:
    """Arquivos diretos com nome sem sentido ("videoplayback", "embed") ganham o título da página."""
    stem, dot, ext = current.rpartition(".")
    if not dot:
        stem, ext = current, ""
    if not looks_generic(stem):
        return current
    alt = clean_page_title(page_title)
    if not alt or looks_generic(alt):
        return current
    alt = win_safe(_cut(alt, NAME_MAX))
    return f"{alt}.{ext}" if ext else alt
