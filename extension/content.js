// Vortex — botão "Baixar" sobre os vídeos, leitura dos links de arquivos e "Copiar endereço da imagem".
(() => {
  if (window.__vortexOverlay) return;
  window.__vortexOverlay = true;

  /* Depois de uma atualização, a cópia antiga deste script continua na página aberta, mas desligada da extensão
     (o navegador corta a ligação). O fundo da extensão injeta a versão nova nas abas abertas: ela avisa a antiga, que
     sai de cena, e remove o botão antigo. Assim nenhuma aba fica com um botão "morto" acusando versão antiga. */
  document.dispatchEvent(new CustomEvent("vortex-takeover"));
  for (const el of document.querySelectorAll("vortex-overlay")) el.remove();
  const life = new AbortController();
  const LC = { capture: true, signal: life.signal }, L = { signal: life.signal };
  const hostEls = [];
  // só a cópia desligada sai: uma página não consegue derrubar o botão de quem ainda está ligado à extensão
  document.addEventListener("vortex-takeover", () => { if (alive()) return; life.abort(); for (const el of hostEls) el.remove(); });

  const MIN_W = 240, MIN_H = 135;
  const IS_TOP = window === window.top;
  // false quando a extensão foi atualizada/recarregada e esta cópia do script ficou para trás (sem ligação com ela)
  const alive = () => { try { return !!(chrome.runtime && chrome.runtime.id); } catch { return false; } };
  const send = (msg) => new Promise((res) => {
    if (!alive()) return res(null);
    try { chrome.runtime.sendMessage(msg, (r) => { try { void chrome.runtime.lastError; } catch { /* */ } res(r); }); } catch { res(null); }
  });
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  let hasFfmpeg = true;   // o Vortex informa (prefs): sem FFmpeg não dá para juntar vídeo e áudio separados
  const UPDATED_TEXT = "O Vortex foi atualizado depois que esta página abriu. Recarregue a página (F5) para usar a versão nova do botão.";
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const fmtSize = (n) => { if (!n) return ""; const u = ["B", "KB", "MB", "GB", "TB"]; let i = 0; while (n >= 1024 && i < 4) { n /= 1024; i++; } return i ? `${n.toFixed(n < 10 ? 2 : 1).replace(".", ",")} ${u[i]}` : `${n} B`; };
  const SVG = (d, w = 14) => `<svg width="${w}" height="${w}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const STAR = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#ff4d5a" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9"/></svg>';
  const DOTS = '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="12" cy="5" r="1.9"/><circle cx="12" cy="12" r="1.9"/><circle cx="12" cy="19" r="1.9"/></svg>';
  const X = SVG('<path d="M18 6 6 18"/><path d="m6 6 12 12"/>', 13);
  const GRID = SVG('<rect x="3.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.6"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.6"/>', 13);
  const SITE = location.hostname.replace(/^www\./, "");
  const pageUrl = () => (IS_TOP ? location.href : document.referrer || location.href);

  /* ---------------------------------------------------------- "Copiar endereço da imagem" e "Salvar imagem como" */
  // O Vortex só baixa sozinho a imagem cujo endereço você copiou pelo botão direito; "Salvar imagem como" fica com o navegador.
  document.addEventListener("contextmenu", (e) => {
    const img = e.composedPath().find((n) => n instanceof HTMLImageElement);
    if (!img) return;
    const urls = [...new Set([img.currentSrc, img.src].filter((u) => u && /^https?:/i.test(u)))];
    if (urls.length) send({ type: "ctx-image", urls, page: pageUrl() });
  }, LC);

  // popup: o que está tocando nesta aba
  chrome.runtime.onMessage.addListener((m, _s, reply) => {
    if (!m || m.type !== "vortex-now-playing" || !IS_TOP || life.signal.aborted) return;
    if (m.save) { NowPlaying.save().then(reply); return true; }
    reply(NowPlaying.info());
  });

  /* Menu do botão direito: sobre um link (mesmo com miniatura dentro), o Vortex mostra só "Baixar link" — sem "Salvar
     como GIF" nem "Baixar vídeo desta página". O aviso sai no aperto do botão (no Windows o menu abre ao soltar). */
  document.addEventListener("mousedown", (e) => {
    if (e.button !== 2) return;
    const link = e.composedPath().some((n) => n instanceof HTMLAnchorElement && /^https?:/i.test(n.href || ""));
    send({ type: "ctx-target", link });
  }, LC);

  /* ---------------------------------------------------------- áudio tocando agora (sites de música)
     Sabe qual áudio está tocando: pelos eventos dos players da página e pelo título/artista que o próprio site publica
     para os controles de mídia do Windows (MediaSession). O link da faixa vem do player do site (SoundCloud, Bandcamp,
     Audiomack, Mixcloud…) ou da própria página; o Vortex baixa pelo motor de vídeo, só o áudio, com o nome
     "Artista - Título". Mostra uma pílula discreta enquanto há som (sem vídeo à vista), responde ao popup e ao Alt+S. */
  const NowPlaying = (() => {
    if (!IS_TOP) return { info: () => null, active: () => false, save: async () => null };
    let lastEl = null, pillHost = null, pillDismissed = false, pillT = 0, hideT = 0;
    const isMedia = (n) => n instanceof HTMLMediaElement;
    const onEv = (e) => { if (isMedia(e.target)) { if (e.type === "play" || e.type === "playing") lastEl = e.target; schedule(); } };
    for (const ev of ["play", "playing", "pause", "ended", "emptied"]) document.addEventListener(ev, onEv, LC);
    const visibleVideoPlaying = () => [...document.getElementsByTagName("video")].some((v) => {
      if (v.paused || v.ended || !v.videoWidth) return false;
      const r = v.getBoundingClientRect();
      return r.width > 160 && r.height > 90 && r.bottom > 0 && r.top < innerHeight;
    });
    function trackUrl(title) {
      const abs = (h) => { try { return new URL(h, location.href).href; } catch { return ""; } };
      const pick = (sel) => { const a = document.querySelector(sel); return a && a.getAttribute("href") ? abs(a.getAttribute("href")) : ""; };
      const host = SITE;
      let u = "";
      if (/(^|\.)soundcloud\.com$/.test(host)) u = pick(".playbackSoundBadge__titleLink, a.playbackSoundBadge__title");
      else if (/(^|\.)bandcamp\.com$/.test(host)) u = pick("tr.current_track .title a, .track_row_view.current_track a[href*='/track/']") || (/\/(track|album)\//.test(location.pathname) ? location.href : "");
      else if (/(^|\.)audiomack\.com$/.test(host)) u = pick("[class*='Player'] a[href*='/song/'], [class*='player'] a[href*='/song/']");
      else if (/(^|\.)mixcloud\.com$/.test(host)) u = pick("[class*='PlayerControls'] a[href^='/'], [class*='player'] a[href^='/'][href$='/']");
      if (!u && title) {
        // link com o título da faixa dentro de uma barra fixa (o player do site)
        const want = title.trim().toLowerCase();
        for (const a of document.querySelectorAll("a[href]")) {
          if ((a.textContent || "").trim().toLowerCase() !== want) continue;
          let el = a, fixed = false;
          for (let d = 0; el && d < 12; d++, el = el.parentElement) { const pos = getComputedStyle(el).position; if (pos === "fixed" || pos === "sticky") { fixed = true; break; } }
          if (fixed) { u = abs(a.getAttribute("href")); break; }
        }
      }
      return u || location.href;
    }
    function info() {
      const ms = navigator.mediaSession, md = ms && ms.metadata;
      const el = lastEl && lastEl.isConnected !== false ? lastEl : null;
      const domPlaying = !!(el && !el.paused && !el.ended);
      const playing = domPlaying || (ms && ms.playbackState === "playing");
      if (!playing && !(el && el.currentTime > 0) && !md) return null;
      const title = (md && md.title) || "", artist = (md && md.artist) || "", album = (md && md.album) || "";
      const art = md && md.artwork && md.artwork.length ? String(md.artwork[md.artwork.length - 1].src || "") : "";
      const src = el && /^https?:/i.test(el.currentSrc || "") ? el.currentSrc : "";
      return { playing: !!playing, title, artist, album, art, src, time: el ? el.currentTime : 0,
        duration: el && Number.isFinite(el.duration) ? el.duration : 0, url: trackUrl(title), video: visibleVideoPlaying(), page: location.href,
        drm: !!(el && el.mediaKeys) };   // áudio protegido (DRM): não há arquivo que funcione fora do site
    }
    const active = () => { const i = info(); return !!(i && i.playing && !i.video && !i.drm); };
    const niceName = (i) => {
      const n = [i.artist, i.title].filter(Boolean).join(" - ").replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim();
      return n ? n.slice(0, 150) + ".mp3" : "";
    };
    async function save(i = info()) {
      if (!i) return null;
      if (i.drm) return { ok: false, error: "Este site protege o áudio (DRM): não dá para baixar." };
      const name = niceName(i);
      return send({ type: "add", payload: { url: i.url, page: i.page, referer: i.page, mode: "video", quality: "audio", container: "mp3",
        filename: name, meta: { title: name ? name.replace(/\.mp3$/, "") : document.title, thumbnail: i.art, page_url: i.page, page_title: document.title } } });
    }
    // pílula: "♪ Baixar o que está tocando" no canto, enquanto há som e nenhum vídeo à vista
    function pill() {
      if (pillHost) return pillHost;
      pillHost = document.createElement("vortex-np");
      pillHost.style.cssText = "all:initial;position:fixed;right:18px;bottom:18px;z-index:2147483646;";
      const root = pillHost.attachShadow({ mode: "closed" });
      root.innerHTML = `<style>
        .p{display:flex;align-items:center;gap:8px;height:38px;padding:0 6px 0 14px;border-radius:19px;background:rgba(14,14,17,.92);color:#fff;
          font:600 13px/1 "Segoe UI",system-ui,sans-serif;box-shadow:0 8px 28px rgba(0,0,0,.45),inset 0 0 0 1px rgba(255,255,255,.1);
          opacity:0;transform:translateY(8px);transition:opacity .2s,transform .2s;}
        .p.on{opacity:1;transform:none}
        .p button{all:unset;cursor:pointer}
        .go{display:flex;align-items:center;gap:8px;max-width:320px}
        .go i{font-style:normal;color:#ff4d5a;animation:b 1.2s ease-in-out infinite}
        .go span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
        .x{width:26px;height:26px;border-radius:13px;display:grid;place-items:center;color:#aaa;font-size:16px}
        .x:hover{background:rgba(255,255,255,.1);color:#fff}
        @keyframes b{50%{opacity:.45}}
      </style><div class="p"><button class="go" title="Baixar o áudio que está tocando com o Vortex (Alt+S)"><i>♪</i><span>Baixar o que está tocando</span></button><button class="x" title="Ocultar nesta página" aria-label="Ocultar">×</button></div>`;
      const p = root.querySelector(".p"), go = root.querySelector(".go span");
      root.querySelector(".go").addEventListener("click", async () => {
        go.textContent = "Enviando…";
        const r = await save();
        go.textContent = r && r.ok !== false && !r.error ? "Enviado ao Vortex ✓" : r && r.code === "offline" ? "Vortex fechado" : "Falhou";
        setTimeout(() => { go.textContent = "Baixar o que está tocando"; }, 2600);
      });
      root.querySelector(".x").addEventListener("click", () => { pillDismissed = true; p.classList.remove("on"); });
      pillHost._p = p;
      (document.body || document.documentElement).append(pillHost);
      return pillHost;
    }
    function refresh() {
      pillT = 0;
      // o botão do Vortex desligado ou oculto neste site: a pílula também fica de fora
      if (pillDismissed || !cfg || cfg.overlay === false || hiddenHere(cfg)) return;
      const on = active();
      if (on) { clearTimeout(hideT); const h = pill(); requestAnimationFrame(() => h._p.classList.add("on")); }
      else if (pillHost) { clearTimeout(hideT); hideT = setTimeout(() => pillHost && pillHost._p.classList.remove("on"), 4000); }
    }
    function schedule() { if (!pillT) pillT = setTimeout(refresh, 300); }
    // Alt+S em página sem o botão dos vídeos (site só de áudio): baixa o que está tocando
    document.addEventListener("keydown", (e) => {
      if (e.code !== "KeyS" || !e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || hostEls.some((h) => h.tagName === "VORTEX-OVERLAY" && h.isConnected)) return;
      const el = e.composedPath()[0] || e.target;
      if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName || ""))) return;
      if (!active()) return;
      e.preventDefault(); e.stopPropagation(); save();
    }, LC);
    const iv = setInterval(() => {
      if (life.signal.aborted) { clearInterval(iv); if (pillHost) pillHost.remove(); return; }   // cópia antiga do script
      if (!document.hidden) refresh();
    }, 2000);
    return { info, active, save };
  })();

  /* ---------------------------------------------------------- arquivos linkados na página */
  if (IS_TOP) {
    const FILE = /\.(pdf|zip|rar|7z|exe|msi|apk|iso|docx?|xlsx?|pptx?|epub|mp4|webm|mkv|mov|mp3|m4a|ogg|flac|wav)(\?|#|$)/i;
    const typeOf = (u) => /\.(mp4|webm|mkv|mov)(\?|#|$)/i.test(u) ? "video" : /\.(mp3|m4a|ogg|flac|wav)(\?|#|$)/i.test(u) ? "audio" : "doc";
    // Leve em feeds infinitos: na abertura lê a página uma vez; depois só os trechos novos que entraram.
    const seen = new Set();
    let pending = [];
    const take = (root, items) => {
      const anchors = root.tagName === "A" ? [root] : root.querySelectorAll ? root.querySelectorAll("a[href]") : [];
      for (const a of anchors) {
        const url = a.href; if (!url || seen.has(url) || !/^https?:/i.test(url)) continue;
        let path = ""; try { path = new URL(url).pathname; } catch { continue; }
        if (!FILE.test(path)) continue;
        seen.add(url); items.push({ url, type: typeOf(url), name: (a.download || decodeURIComponent(url.split("?")[0].split("/").pop()) || url).slice(0, 160) });
        if (seen.size > 300) return false;
      }
      return true;
    };
    const flush = () => {
      const items = []; const roots = pending; pending = [];
      for (const r of roots) if (r.isConnected && !take(r, items)) { obs.disconnect(); break; }
      if (items.length) send({ type: "links", items });
    };
    let t = null;
    const obs = new MutationObserver((records) => {
      for (const rec of records) for (const n of rec.addedNodes) if (n.nodeType === 1) pending.push(n);
      if (pending.length > 400) pending = [document.body || document.documentElement];
      clearTimeout(t); t = setTimeout(flush, 1500);
    });
    setTimeout(() => { if (life.signal.aborted) return; pending = [document.documentElement]; flush(); obs.observe(document.documentElement, { childList: true, subtree: true }); }, 1200);
    life.signal.addEventListener("abort", () => obs.disconnect());
  }

  /* ---------------------------------------------------------- o que aparece de verdade na tela
     Visualizadores de reels e carrosséis deixam as mídias vizinhas já carregadas fora da área visível (cortadas pelo
     bloco que as contém), transparentes, ou atrás da janela aberta (a grade do Explorar atrás do reel). O botão só vale
     para a parte que a pessoa enxerga. */
  const opacityOf = (s) => { const n = parseFloat(s.opacity); return Number.isFinite(n) ? n : 1; };
  const alphaOf = (c) => { const m = /rgba?\(([^)]+)\)/.exec(c || ""); if (!m) return 0; const p = m[1].split(/[\s,/]+/).filter(Boolean); return p.length > 3 ? Math.max(0, Math.min(1, parseFloat(p[3]) || 0)) : 1; };
  const makesBlock = (s) => s.transform !== "none" || s.perspective !== "none" || s.filter !== "none"
    || /paint|layout|strict|content/.test(s.contain || "") || /transform|perspective|filter/.test(s.willChange || "");
  const upOf = (el) => el.parentElement || (el.parentNode && el.parentNode.host) || null;   // atravessa shadow DOM
  // retângulo visível (janela ∩ blocos que cortam o conteúdo), ou null se não aparece
  function visibleBox(el) {
    if (!el || !el.isConnected) return null;
    const r = el.getBoundingClientRect();
    let L = Math.max(r.left, 0), T = Math.max(r.top, 0), R = Math.min(r.right, innerWidth), B = Math.min(r.bottom, innerHeight);
    if (R - L < 8 || B - T < 8) return null;
    const own = getComputedStyle(el);
    if (own.visibility === "hidden" || own.visibility === "collapse" || own.display === "none") return null;
    // a própria <img> transparente vale: o X mostra a foto num fundo ao lado e deixa a <img> invisível por cima
    let op = el.tagName === "IMG" ? 1 : opacityOf(own), pos = own.position;
    if (el === document.fullscreenElement || topLayer(el)) return { left: L, top: T, right: R, bottom: B, width: R - L, height: B - T };
    for (let a = upOf(el), n = 0; a && a !== document.body && a !== document.documentElement && n < 80; a = upOf(a), n++) {
      const s = getComputedStyle(a);
      op *= opacityOf(s);
      if (op < 0.05) return null;
      // um bloco "fixed"/"absolute" escapa do corte dos ancestrais que não o contêm
      const holds = pos === "fixed" ? makesBlock(s) : pos === "absolute" ? s.position !== "static" || makesBlock(s) : true;
      if (!holds) continue;
      if (s.overflowX !== "visible" || s.overflowY !== "visible") {
        const ar = a.getBoundingClientRect();
        if (s.overflowX !== "visible") { L = Math.max(L, ar.left); R = Math.min(R, ar.right); }
        if (s.overflowY !== "visible") { T = Math.max(T, ar.top); B = Math.min(B, ar.bottom); }
        if (R - L < 8 || B - T < 8) return null;
      }
      // tela cheia, <dialog> modal e popover ficam na camada de cima: os ancestrais deles não cortam nada
      if (a === document.fullscreenElement || topLayer(a)) break;
      pos = s.position;
    }
    return { left: L, top: T, right: R, bottom: B, width: R - L, height: B - T };
  }
  function topLayer(el) { try { return el.matches(":modal") || el.matches(":popover-open"); } catch { return false; } }
  const stackAt = (x, y) => { try { return document.elementsFromPoint(x, y).filter((el) => el.tagName !== "VORTEX-OVERLAY"); } catch { return []; } };
  /* Algo grande e opaco por cima da mídia nesse ponto: o fundo de uma janela do site (modal), com a página atrás.
     Camadas do próprio post/player (botões, legendas, gradientes, a camada que recebe os cliques) não contam. */
  function coveredAt(media, stack) {
    const mr = media.getBoundingClientRect(), ma = Math.max(1, mr.width * mr.height);
    for (const el of stack) {
      if (el === media || el.contains(media)) return false;    // chegou na mídia (ou no bloco dela) sem nada opaco antes
      if (media.contains(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.width * r.height < ma * 1.3) continue;
      // sobe até o ancestral comum; "lifted" = a camada (ou um bloco dela) está posicionada por cima do fluxo da página
      let lifted = /fixed|absolute|sticky/.test(getComputedStyle(el).position), c = upOf(el);
      while (c && !c.contains(media)) { if (!lifted && /fixed|absolute|sticky/.test(getComputedStyle(c).position)) lifted = true; c = upOf(c); }
      if (c) { const cr = c.getBoundingClientRect(); if (cr.width * cr.height <= ma * 2.5) continue; }   // mesmo post/player
      if (!lifted) continue;                                     // fundo da própria página, não uma janela por cima
      const s = getComputedStyle(el), o = opacityOf(s);
      if (alphaOf(s.backgroundColor) * o >= 0.3 || (s.backdropFilter && s.backdropFilter !== "none" && o > 0.3)) return true;
    }
    return false;
  }
  const areaOf = (b) => (b ? b.width * b.height : 0);
  // o vídeo principal da tela: o de maior parte visível (e não coberto)
  function mainVideo() {
    let best = null, ba = 0;
    for (const v of document.getElementsByTagName("video")) {
      const b = visibleBox(v); const a = areaOf(b);
      if (a <= ba || b.width < 120 || b.height < 80) continue;
      if (coveredAt(v, stackAt((b.left + b.right) / 2, (b.top + b.bottom) / 2))) continue;
      best = v; ba = a;
    }
    return best;
  }

  /* ---------------------------------------------------------- feeds: o vídeo pertence a um post, não à página */
  const IG_RESERVED = /^(?:audio|audios|explore|tagged|saved|stories|highlights|reels?|p|tv|accounts|direct|about|legal|locations?|tags?)$/i;
  const FEEDS = [
    { host: /(^|\.)(x|twitter)\.com$/, links: 'a[href*="/status/"]', page: /^\/[^/]+\/status\/\d+/,
      clean: (h) => { const m = /^(https?:\/\/[^/]+\/[^/]+\/status\/\d+)/.exec(h); return m ? m[1] : ""; } },
    // /reels/audio/ID/ (página do áudio do reel) e afins não são posts: o "código" seria a palavra "audio"
    { host: /(^|\.)instagram\.com$/, links: 'a[href*="/p/"], a[href*="/reel/"], a[href*="/reels/"], a[href*="/tv/"]', page: /^\/(?:[^/]+\/)?(p|reels?|tv)\/[\w-]+/, here: true,
      clean: (h) => { const m = /instagram\.com\/(?:[^/]+\/)?(p|reels?|tv)\/([\w-]+)/.exec(h); return m && !IG_RESERVED.test(m[2]) ? `https://www.instagram.com/${m[1] === "reels" ? "reel" : m[1]}/${m[2]}/` : ""; } },
    // TikTok: vídeos e posts de fotos (/photo/); no feed "Para você" o link é montado pelo ID do cartão (tkPost)
    { host: /(^|\.)tiktok\.com$/, links: 'a[href*="/video/"], a[href*="/photo/"]', page: /^\/@[^/]*\/(?:video|photo)\/\d+/, here: true,
      clean: (h) => { const m = /^(https?:\/\/[^/]+\/@[^/]*\/(?:video|photo)\/\d+)/.exec(h); return m ? m[1] : ""; } },
    { host: /(^|\.)facebook\.com$/, links: 'a[href*="/videos/"], a[href*="/reel/"], a[href*="/watch/?v="], a[href*="/watch?v="]', page: /^\/(reel\/\d+|watch|[^/]+\/videos\/\d+)/,
      clean: (h) => { try { const u = new URL(h); if (u.pathname.startsWith("/watch")) return u.searchParams.get("v") ? `${u.origin}/watch/?v=${u.searchParams.get("v")}` : ""; const m = /^\/(reel\/\d+|[^/]+\/videos\/(?:[^/]+\/)?\d+)/.exec(u.pathname); return m ? u.origin + m[0] : ""; } catch { return ""; } } },
    { host: /(^|\.)threads\.(net|com)$/, links: 'a[href*="/post/"]', page: /^\/@[^/]+\/post\/[\w-]+/,
      clean: (h) => { const m = /^(https?:\/\/[^/]+\/@[^/]+\/post\/[\w-]+)/.exec(h); return m ? m[1] : ""; } },
    { host: /(^|\.)reddit\.com$/, links: 'a[href*="/comments/"]', page: /^\/r\/[^/]+\/comments\/\w+/, attr: "permalink",
      clean: (h) => { const m = /^(https?:\/\/[^/]+\/r\/[^/]+\/comments\/\w+)/.exec(h); return m ? m[1] + "/" : ""; } },
    { host: /(^|\.)bsky\.app$/, links: 'a[href*="/post/"]', page: /^\/profile\/[^/]+\/post\/\w+/,
      clean: (h) => { const m = /^(https?:\/\/[^/]+\/profile\/[^/]+\/post\/\w+)/.exec(h); return m ? m[1] : ""; } },
    { host: /(^|\.)pinterest\.[a-z.]+$/, links: 'a[href*="/pin/"]', page: /^\/pin\/[\w-]+/,
      clean: (h) => { const m = /^(https?:\/\/[^/]+\/pin\/[\w-]+)/.exec(h); return m ? m[1] + "/" : ""; } },
    { host: /(^|\.)tumblr\.com$/, links: 'a[href*="tumblr.com/"], a[href*="/post/"]', page: /^\/([\w-]+\/\d+|post\/\d+)/,
      clean: (h) => { const m = /^(https?:\/\/(?:www\.)?tumblr\.com\/[\w-]+\/\d+)/.exec(h) || /^(https?:\/\/[\w-]+\.tumblr\.com\/post\/\d+)/.exec(h); return m ? m[1] : ""; } },
  ];
  const FEED = IS_TOP ? FEEDS.find((f) => f.host.test(SITE)) || null : null;

  /* TikTok: o ID do vídeo fica no id do player (xgwrapper-0-7312…) ou em atributos do cartão; o @ vem do link do
     autor no mesmo cartão (o yt-dlp aceita o link sem o @ também). */
  function tkPost(media) {
    let el = media;
    for (let depth = 0; el && el !== document.body && depth < 14; depth++, el = el.parentElement) {
      const attrs = [el.id, el.getAttribute?.("data-video-id"), el.getAttribute?.("data-item-id"), el.getAttribute?.("data-id")].filter(Boolean).join(" ");
      const m = /(?:^|\D)(7\d{17,19}|6\d{17,19})(?:\D|$)/.exec(attrs);
      if (m) {
        const card = el.closest('article, [data-e2e*="item"], [class*="DivItemContainer"]') || el.parentElement || el;
        const a = card.querySelector?.('a[href^="/@"], a[href*="tiktok.com/@"]');
        const user = a ? (/\/@([\w.\-]+)/.exec(a.getAttribute("href")) || [])[1] || "" : "";
        return { url: `https://www.tiktok.com/@${user}/video/${m[1]}`, box: card };
      }
    }
    return null;
  }

  /* Calculado na hora do clique, a partir do vídeo que está sob o botão: os feeds reaproveitam os elementos
     enquanto você rola, então nada fica guardado de antes. Na dúvida, devolve "" (melhor avisar que baixar o vídeo errado). */
  function postOf(media) {
    if (!FEED || !media) return { url: "", box: null };
    const abs = (h) => { try { return new URL(h, location.origin).href; } catch { return ""; } };
    const pm = FEED.page.exec(location.pathname);
    const here = pm ? FEED.clean(location.origin + pm[0]) : "";
    const viewer = (m) => m.closest?.('article, [role="dialog"], shreddit-post, [data-test-id="closeup-body"]') || null;
    // visualizador de reels/post (o endereço acompanha o que está na tela): o vídeo principal é o do endereço.
    // Os links dentro do reel (áudio, perfil) e os dos vizinhos já carregados não servem para identificá-lo.
    if (FEED.here && here && media.tagName === "VIDEO" && mainVideo() === media) return { url: here, box: viewer(media) };
    let el = media;
    for (let depth = 0; el && el !== document.body && depth < 30; depth++, el = el.parentElement) {
      if (FEED.attr) { const p = el.getAttribute?.(FEED.attr); if (p) { const u = FEED.clean(abs(p)); if (u) return { url: u, box: el }; } }
      if (!el.querySelectorAll) continue;
      const links = [...el.querySelectorAll(FEED.links)];
      if (el.matches?.(FEED.links)) links.push(el);   // a própria mídia dentro do link do post (grade do perfil)
      const uniq = [...new Set(links.map((a) => FEED.clean(a.href)).filter(Boolean))];
      if (uniq.length === 1) return { url: uniq[0], box: el };
      if (uniq.length > 1) {
        // vários posts no mesmo bloco (ex.: post com citação): vale o que tem a data/hora do próprio post
        const timed = [...new Set(links.filter((a) => a.querySelector("time")).map((a) => FEED.clean(a.href)).filter(Boolean))];
        if (timed.length === 1) return { url: timed[0], box: el };
        break;
      }
    }
    // TikTok "Para você"/"Seguindo": o cartão não tem link do post; o ID do vídeo está no próprio player
    if (/(^|\.)tiktok\.com$/.test(SITE)) { const t = tkPost(media); if (t) return t; }
    // página do próprio post ou visualizador de mídia. No Instagram, só para a mídia principal: um vizinho sem link
    // próprio ficaria com o endereço do reel aberto (baixaria o vídeo errado)
    if (!here) return { url: "", box: null };
    if (FEED.here && media.tagName === "VIDEO" && mainVideo() !== media) return { url: "", box: null };
    return { url: here, box: viewer(media) };
  }
  const postUrlFor = (media) => postOf(media).url;
  /* ---------------------------------------------------------- redes sociais: imagens, carrosséis e stories
     O botão também aparece sobre as imagens dos posts ("Salvar imagem"), e o ▦ abre a prévia de todas as mídias do
     post para baixar em lote. Instagram: lido pela API da própria página (carrossel completo, stories e destaques, na
     resolução original); X: fotos em "orig" e vídeos pelo yt-dlp; demais redes: as mídias do post na página. */
  const NETS = [
    ["instagram", /(^|\.)instagram\.com$/, "Instagram"], ["x", /(^|\.)(x|twitter)\.com$/, "X"],
    ["facebook", /(^|\.)facebook\.com$/, "Facebook"], ["threads", /(^|\.)threads\.(net|com)$/, "Threads"],
    ["reddit", /(^|\.)reddit\.com$/, "Reddit"], ["bluesky", /(^|\.)bsky\.app$/, "Bluesky"],
    ["pinterest", /(^|\.)pinterest\.[a-z.]+$/, "Pinterest"], ["tumblr", /(^|\.)tumblr\.com$/, "Tumblr"],
  ];
  const NET_ROW = IS_TOP ? NETS.find(([, re]) => re.test(SITE)) : null;
  const NET = NET_ROW ? NET_ROW[0] : "", NET_NAME = NET_ROW ? NET_ROW[2] : "";
  // Firefox: content.fetch faz a requisição como a própria página (com a sessão do site)
  const pageFetch = typeof content !== "undefined" && content && typeof content.fetch === "function" ? content.fetch.bind(content) : fetch.bind(window);
  const numbered = (items) => items.map((x, i, a) => ({ ...x, index: i + 1, total: a.length }));
  const fmtDur = (s) => { s = Math.round(s || 0); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
  const baseOf = (u) => { try { return new URL(u, location.href).pathname.split("/").pop() || ""; } catch { return ""; } };
  function extOf(u, def) {
    try {
      const x = new URL(u, location.href);
      const f = x.searchParams.get("format");
      if (f && /^(jpe?g|png|webp|gif)$/i.test(f)) return f.toLowerCase().replace("jpeg", "jpg");
      const m = /\.(jpe?g|png|webp|gif|heic|avif|mp4|mov|webm)$/i.exec(x.pathname) || /@(jpe?g|png|webp)$/i.exec(x.pathname);
      return m ? m[1].toLowerCase().replace("jpeg", "jpg") : def;
    } catch { return def; }
  }
  function bestSrc(img) {
    let best = img.currentSrc || img.src || "", bw = 0;
    for (const part of (img.srcset || "").split(/,\s+(?=https?:|\/)/)) {   // "url 640w, url 1080w" (ou 1x, 2x…)
      const [u, d] = part.trim().split(/\s+/);
      const w = parseFloat(d) || 0;
      if (u && w > bw) { bw = w; best = u; }
    }
    try { return new URL(best, location.href).href; } catch { return best; }
  }
  // versão original de cada rede
  function upgrade(u) {
    try {
      if (/^https?:\/\/pbs\.twimg\.com\/media\//.test(u)) {
        const x = new URL(u);
        const m = /\.(jpe?g|png|webp)$/i.exec(x.pathname);
        if (m) { x.pathname = x.pathname.slice(0, -m[0].length); if (!x.searchParams.get("format")) x.searchParams.set("format", m[1].toLowerCase()); }
        x.searchParams.set("name", "orig");
        return x.href;
      }
      const r = /^https?:\/\/preview\.redd\.it\/(?:[^/?#]*-v0-)?([a-z0-9]+\.(?:jpe?g|png|gif|webp))/i.exec(u);
      if (r) return `https://i.redd.it/${r[1]}`;
      if (/cdn\.bsky\.app\/img\/feed_thumbnail\//.test(u)) return u.replace("/feed_thumbnail/", "/feed_fullsize/");
    } catch { /* mantém */ }
    return u;
  }
  const loads = (u) => new Promise((res) => {
    const im = new Image(); const t = setTimeout(() => res(false), 3500);
    im.onload = () => { clearTimeout(t); res(im.naturalWidth > 0); }; im.onerror = () => { clearTimeout(t); res(false); };
    im.src = u;
  });
  async function pinOriginal(u) {     // Pinterest: "originals" quando existe; senão a maior variação (736x)
    if (!/i\.pinimg\.com\//.test(u) || /\/originals\//.test(u)) return u;
    const o = u.replace(/\/\d+x\d*\//, "/originals/");
    return o !== u && await loads(o) ? o : u.replace(/\/\d+x\d*\//, "/736x/");
  }

  /* --- Instagram: a API que a própria página usa (com a sessão do navegador), com reservas
     1) API (/api/v1/…) com os mesmos cabeçalhos do site; 2) ?__a=1; 3) os dados que o Instagram embute na página
     ao abrir um post ou story diretamente; 4) a mídia que está na tela. Cada falha fica no diagnóstico do aviso. */
  const IG_APP = "936619743392459";
  const igCache = new Map();
  function igHeaders() {
    const csrf = (/(?:^|;\s*)csrftoken=([^;]+)/.exec(document.cookie) || [])[1] || "";
    let claim = "0";
    try { claim = sessionStorage.getItem("www-claim-v2") || "0"; } catch { /* */ }
    const h = { "X-IG-App-ID": IG_APP, "X-ASBD-ID": "129477", "X-IG-WWW-Claim": claim, "X-Requested-With": "XMLHttpRequest", Accept: "*/*" };
    if (csrf) h["X-CSRFToken"] = decodeURIComponent(csrf);
    return h;
  }
  async function igJson(path) {
    const r = await pageFetch(new URL(path, location.origin).href, { credentials: "include", headers: igHeaders() });
    let j = null;
    try { j = await r.json(); } catch { /* veio HTML: login, bloqueio ou erro */ }
    if (!r.ok || !j || j.status === "fail") {
      const why = (j && (j.message || j.error_type)) || (!j ? "sem JSON" : "");
      const e = new Error(`${path.split("?")[0].replace(/\d{6,}/g, "…")} ${r.status}${why ? ` ${String(why).slice(0, 50)}` : ""}`);
      e.status = r.status;
      throw e;
    }
    return j;
  }
  // dados que o Instagram embute na página (vale ao abrir um post/story diretamente, inclusive com a API recusando)
  function igPageObjects(test, needle = /image_versions2|video_versions/) {
    const out = [];
    for (const s of document.querySelectorAll('script[type="application/json"]')) {
      const t = s.textContent || "";
      if (t.length > 8e6 || !needle.test(t)) continue;
      let root;
      try { root = JSON.parse(t); } catch { continue; }
      const stack = [root];
      for (let n = 0; stack.length && n < 300000; n++) {
        const o = stack.pop();
        if (!o || typeof o !== "object") continue;
        if (test(o)) { out.push(o); continue; }
        for (const k in o) { const v = o[k]; if (v && typeof v === "object") stack.push(v); }
      }
    }
    return out;
  }
  const igFail = (what, diag) => { const e = new Error(what); e.diag = diag.filter(Boolean).join(" · "); return e; };
  function igMediaId(code) {   // código do link (/p/CODIGO/) → número da mídia
    const A = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
    let id = 0n;
    for (const c of code.length > 28 ? code.slice(0, code.length - 28) : code) { const i = A.indexOf(c); if (i < 0) return ""; id = id * 64n + BigInt(i); }
    return id.toString();
  }
  function igCodeOf(pk) {      // número da mídia → código do link (/p/CODIGO/)
    const A = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
    let n; try { n = BigInt(String(pk || "").split("_")[0]); } catch { return ""; }
    if (n <= 0n) return "";
    let out = "";
    while (n > 0n) { out = A[Number(n % 64n)] + out; n /= 64n; }
    return out;
  }
  // Manifesto DASH do vídeo: as qualidades altas (ex.: 1080p) vêm só aqui, com vídeo e áudio separados
  function igDash(xml, duration) {
    if (typeof xml !== "string" || !/<MPD/i.test(xml)) return null;
    let doc;
    try { doc = new DOMParser().parseFromString(xml, "application/xml"); } catch { return null; }
    if (!doc || doc.getElementsByTagName("parsererror").length) return null;
    const out = { video: [], audio: [] };
    const fps = (v) => { if (!v) return 0; const [a, b] = String(v).split("/").map(Number); return b ? Math.round(a / b) : Math.round(a) || 0; };
    for (const r of doc.getElementsByTagName("Representation")) {
      const set = r.parentElement;
      const at = (k) => r.getAttribute(k) || (set && set.getAttribute(k)) || "";
      const base = (r.getElementsByTagName("BaseURL")[0]?.textContent || "").trim();
      if (!/^https:\/\//.test(base)) continue;
      const kind = `${at("mimeType")} ${at("contentType")}`;
      const tbr = Math.round((Number(r.getAttribute("bandwidth")) || 0) / 1000);
      const size = tbr && duration ? Math.round((tbr * 1000 / 8) * duration) : 0;
      if (/video/.test(kind)) out.video.push({ url: base, w: Number(at("width")) || 0, h: Number(at("height")) || 0, fps: fps(at("frameRate")), tbr, size, codecs: at("codecs") });
      else if (/audio/.test(kind)) out.audio.push({ url: base, tbr, size, codecs: at("codecs") });
    }
    out.video = out.video.filter((v) => v.h > 0).sort((a, b) => b.h * b.w - a.h * a.w || b.tbr - a.tbr);
    out.audio.sort((a, b) => b.tbr - a.tbr);
    return out.video.length ? out : null;
  }
  function igParse(it) {
    const list = it.carousel_media && it.carousel_media.length ? it.carousel_media : [it];
    return list.map((m) => {
      const imgs = [...(m.image_versions2?.candidates || [])].filter((c) => c && c.url).sort((a, b) => (b.width * b.height) - (a.width * a.height));
      const vid = [...(m.video_versions || [])].filter((c) => c && c.url).sort((a, b) => (b.width * b.height) - (a.width * a.height))[0];
      const best = imgs[0] || {};
      const small = [...imgs].reverse().find((c) => c.width >= 300) || best;
      const isVid = !!vid;
      const seenH = new Set();
      const versions = isVid ? [...(m.video_versions || [])].filter((c) => c && c.url).sort((a, b) => (b.width * b.height) - (a.width * a.height))
        .filter((c) => { const k = Math.min(c.width || 0, c.height || 0); if (seenH.has(k)) return false; seenH.add(k); return true; })
        .map((c) => ({ url: c.url, w: c.width || 0, h: c.height || 0 })) : [];
      const pk = String(m.pk || m.id || "").split("_")[0];
      return { key: `ig:${pk}`, type: isVid ? "video" : "image", via: "http", versions, code: m.code || igCodeOf(pk),
        dash: isVid ? igDash(m.video_dash_manifest, Number(m.video_duration) || 0) : null,
        url: isVid ? vid.url : best.url, thumb: small.url || best.url || "", ext: isVid ? "mp4" : extOf(best.url || "", "jpg"),
        w: (isVid ? vid.width : best.width) || 0, h: (isVid ? vid.height : best.height) || 0,
        duration: Number(m.video_duration) || 0, base: baseOf(best.url || ""), taken: m.taken_at || 0 };
    }).filter((x) => x.url);
  }
  function igFromGraphql(sm) {        // formato antigo (?__a=1) → o mesmo da API
    const conv = (n) => ({ pk: n.id, video_duration: n.video_duration,
      image_versions2: { candidates: (n.display_resources || [{ src: n.display_url, config_width: n.dimensions?.width, config_height: n.dimensions?.height }])
        .map((r) => ({ url: r.src, width: r.config_width || 0, height: r.config_height || 0 })) },
      video_versions: n.video_url ? [{ url: n.video_url, width: n.dimensions?.width || 0, height: n.dimensions?.height || 0 }] : [] });
    const kids = (sm.edge_sidecar_to_children?.edges || []).map((e) => conv(e.node));
    return { ...conv(sm), user: { username: sm.owner?.username, full_name: sm.owner?.full_name },
      caption: { text: sm.edge_media_to_caption?.edges?.[0]?.node?.text || "" }, carousel_media: kids };
  }
  function igPost(url) {
    const code = (/\/(?:p|reels?|tv)\/([\w-]+)/.exec(url) || [])[1];
    if (!code) return Promise.reject(new Error("post"));
    if (igCache.has(code)) return igCache.get(code);
    const job = (async () => {
      let it = null;
      const diag = [];
      const id = igMediaId(code);
      if (id) { try { it = (await igJson(`/api/v1/media/${id}/info/`)).items?.[0] || null; } catch (e) { diag.push(e.message); } }
      if (!it) {
        try {
          const j = await igJson(`/p/${code}/?__a=1&__d=dis`);
          it = j.items?.[0] || (j.graphql?.shortcode_media ? igFromGraphql(j.graphql.shortcode_media) : null);
        } catch (e) { diag.push(e.message); }
      }
      if (!it) {
        it = igPageObjects((o) => o.code === code && !!(o.image_versions2 || o.video_versions || o.carousel_media))[0] || null;
        if (!it) diag.push("página sem os dados do post");
      }
      if (!it) throw igFail("post", diag);
      return { post: { url, author: it.user?.username || "", authorName: it.user?.full_name || "", text: it.caption?.text || "", id: code, kind: "post" },
        items: numbered(igParse(it)) };
    })();
    igCache.set(code, job);
    job.catch(() => igCache.delete(code));
    setTimeout(() => igCache.delete(code), 10 * 60 * 1000);   // os links das mídias expiram
    return job;
  }
  function igStoryRef() {
    if (NET !== "instagram") return null;
    const m = /^\/stories\/(?:highlights\/(\d+)|([\w.]+)(?:\/(\d+))?)\/?/.exec(location.pathname);
    if (!m) return null;
    return m[1] ? { highlight: m[1], pk: new URLSearchParams(location.search).get("story_media_id")?.split("_")[0] || "" } : { user: m[2], pk: m[3] || "" };
  }
  async function igStory() {
    const ref = igStoryRef();
    if (!ref) throw new Error("story");
    const diag = [];
    let reel = null, current = null;
    // a mídia aberta: o número dela está no endereço (/stories/perfil/NÚMERO/)
    if (ref.pk) { try { current = (await igJson(`/api/v1/media/${ref.pk}/info/`)).items?.[0] || null; } catch (e) { diag.push(e.message); } }
    let reelId = ref.highlight ? `highlight:${ref.highlight}` : current?.user?.pk ? String(current.user.pk) : "";
    if (!reelId && ref.user && !(await igCaptured(ref))) reelId = await igUserId(ref.user, diag);
    // anúncios patrocinados vêm misturados aos stories na página: nunca entram (nem stories de outro perfil)
    const isAd = (i) => !!(i && (i.ad_id || i.ad_metadata || i.injected || i.is_ad || i.is_sponsored || i.ad_action || i.ad_header_style));
    const owner = (o, i) => String((i && i.user && i.user.username) || (o && o.user && o.user.username) || "");
    const mine = (o, i) => !ref.user || !owner(o, i) || owner(o, i) === ref.user;
    const clean = (o) => (o ? { ...o, items: (o.items || []).filter((i) => !isAd(i) && mine(o, i)) } : null);
    // 1º: os stories que a própria página carregou para mostrar (não depende da API, que às vezes responde 500)
    const seen = await igCaptured(ref);
    if (seen) { reel = clean(seen); if (!reel.items.length) reel = null; }
    if (!reel && reelId) {
      try {
        const j = await igJson(`/api/v1/feed/reels_media/?reel_ids=${encodeURIComponent(reelId)}`);
        reel = clean((j.reels && j.reels[reelId]) || (j.reels_media || [])[0] || null);
        if (!reel || !reel.items.length) { diag.push("story sem itens na API"); reel = null; }
      } catch (e) { diag.push(e.message); }
    }
    if (!reel) {
      const has = (i) => i && (i.image_versions2 || i.video_versions) && !isAd(i);
      const found = igPageObjects((o) => Array.isArray(o.items) && !isAd(o) && o.items.some(has)
        && (ref.highlight || (ref.user && owner(o, o.items.find(has)) === ref.user))
        && (!ref.pk || o.items.some((i) => String(i.pk || "").split("_")[0] === ref.pk)))[0] || null;
      reel = found && clean(found).items.length ? clean(found) : null;
      if (!reel) diag.push("página sem os dados do story deste perfil");
    }
    let partial = "";
    if (!reel && current) { reel = { items: [current], user: current.user }; partial = diag.join(" · "); }   // pelo menos a aberta
    if (!reel) throw igFail("story", diag);
    const items = numbered(reel.items.flatMap((it) => igParse(it)));
    const day = (ts) => { const d = ts ? new Date(ts * 1000) : new Date(); return `${String(d.getDate()).padStart(2, "0")}-${String(d.getMonth() + 1).padStart(2, "0")}-${d.getFullYear()}`; };
    const last = items[items.length - 1];
    const text = ref.highlight ? `Destaque ${reel.title || ""}`.trim() : `Story ${day(last && last.taken)}`;
    return { post: { url: location.origin + location.pathname, author: reel.user?.username || ref.user || "", authorName: reel.user?.full_name || "",
      text, id: ref.highlight || ref.pk || ref.user || "", kind: ref.highlight ? "highlight" : "story" },
    items, current: ref.pk ? items.findIndex((x) => x.key === `ig:${ref.pk}`) : -1, barIndex: ref.pk ? -1 : igStoryIndex(items.length), partial };
  }
  // stories guardados pelo igpage.js (no mundo da página; Chrome/Edge/Opera). Firefox: não há o gancho → null.
  const igCapturedCache = new Map();
  async function igCaptured(ref) {
    const k = `${ref.user || ""}|${ref.highlight || ""}`;
    if (igCapturedCache.has(k) && Date.now() - igCapturedCache.get(k).t < 1500) return igCapturedCache.get(k).d;
    let d = null;
    if (typeof window.wrappedJSObject === "undefined") {
      const raw = await Promise.race([send({ type: "ig-data", user: ref.user || "", highlight: ref.highlight || "" }), sleep(1500).then(() => "")]);
      try { d = JSON.parse(raw || "null"); } catch { d = null; }
      if (!d || !Array.isArray(d.items) || !d.items.length) d = null;
    }
    igCapturedCache.set(k, { d, t: Date.now() });
    return d;
  }
  /* Story aberto pela barra do feed (endereço sem o número da mídia): qual deles está na tela, pela barra de progresso
     do topo (um traço por story; os já vistos cheios, o atual pela metade). -1 quando não dá para ter certeza. */
  function igStoryIndex(total) {
    if (total < 1) return -1;
    if (total === 1) return 0;
    const bars = [...document.querySelectorAll("div")].filter((d) => {
      const r = d.getBoundingClientRect();
      return r.height >= 1 && r.height <= 4 && r.width >= 4 && r.top >= 0 && r.top < 160 && d.children.length <= 1;
    });
    const rows = new Map();   // agrupa os traços da mesma linha (mesmo pai)
    for (const b of bars) { const k = b.parentElement; if (!k) continue; if (!rows.has(k)) rows.set(k, []); rows.get(k).push(b); }
    for (const segs of rows.values()) {
      if (segs.length !== total) continue;
      const fill = segs.map((sg) => { const c = sg.firstElementChild; if (!c) return 0; const w = sg.getBoundingClientRect().width || 1;
        const cw = c.getBoundingClientRect().width; const tr = /translateX\((-?[\d.]+)%\)/.exec(c.style.transform || "");
        return tr ? 1 + Number(tr[1]) / 100 : cw / w; });
      const i = fill.findIndex((f) => f < 0.99);
      return i < 0 ? total - 1 : i;
    }
    return -1;
  }
  // número do perfil: dados da página → busca do site → web_profile_info (o mais sujeito a bloqueio); fica guardado
  const igUserIds = new Map();
  async function igUserId(user, diag) {
    if (igUserIds.has(user)) return igUserIds.get(user);
    let id = "";
    const o = igPageObjects((x) => x.username === user && (x.pk || x.id || x.pk_id) && !x.image_versions2, new RegExp(`"${user.replace(/[.]/g, "\\.")}"`))[0];
    if (o) id = String(o.pk || o.pk_id || o.id);
    if (!id) {
      try {
        const j = await igJson(`/web/search/topsearch/?context=blended&query=${encodeURIComponent(user)}`);
        const u = (j.users || []).map((x) => x.user).find((x) => x && x.username === user);
        id = u ? String(u.pk || u.pk_id || u.id || "") : "";
      } catch (e) { diag.push(e.message); }
    }
    if (!id) {
      try { id = String((await igJson(`/api/v1/users/web_profile_info/?username=${encodeURIComponent(user)}`)).data?.user?.id || ""); } catch (e) { diag.push(e.message); }
    }
    if (id) igUserIds.set(user, id);
    return id;
  }

  /* --- YouTube: as qualidades vêm dos dados do próprio player da página (na hora). O yt-dlp só entra no download.
     Chrome/Edge/Opera: o fundo da extensão lê o player no "mundo" da página (chrome.scripting); Firefox: wrappedJSObject.
     Qualquer dúvida (outro vídeo, ao vivo, protegido, sem dados) → análise completa de sempre. */
  const YT = /(^|\.)(youtube\.com|youtube-nocookie\.com)$/.test(location.hostname);
  function ytIdOf(u) {
    try {
      const x = new URL(u, location.href);
      const v = x.searchParams.get("v");
      if (v && /^[\w-]{11}$/.test(v)) return v;
      const m = /^\/(?:shorts|embed|live|v)\/([\w-]{11})/.exec(x.pathname);
      return m ? m[1] : "";
    } catch { return ""; }
  }
  const YT_LEVELS = { highres: 4320, hd2880: 2880, hd2160: 2160, hd1440: 1440, hd1080: 1080, hd720: 720, large: 480, medium: 360, small: 240, tiny: 144 };
  async function ytQuick(t) {
    if (!YT || !t || t.tagName !== "VIDEO" || /^\/clip\//.test(location.pathname)) return null;   // clipe: só o trecho (yt-dlp)
    const token = Math.random().toString(36).slice(2, 10);
    const holder = (t.closest && t.closest(".html5-video-player")) || t;
    let raw = "";
    try {
      holder.setAttribute("data-vortex-yt", token);
      if (typeof vortexYtData === "function" && typeof window.wrappedJSObject !== "undefined") raw = vortexYtData(token, document.wrappedJSObject) || "";
      else raw = (await Promise.race([send({ type: "yt-data", token }), sleep(2000).then(() => "")])) || "";
    } catch { raw = ""; } finally { holder.removeAttribute("data-vortex-yt"); }
    let d = null;
    try { d = JSON.parse(raw); } catch { return null; }
    const pr = (d && d.pr) || {}, vd = pr.videoDetails || {}, sd = pr.streamingData || {};
    const want = ytIdOf(location.href);
    if (!vd.videoId || (want ? vd.videoId !== want : !d.marked)) return null;   // dados de outro vídeo (anúncio, prévia…)
    const status = pr.playabilityStatus && pr.playabilityStatus.status;
    // ao vivo, privado, com restrição de idade ou clipe: a análise completa avisa na hora se precisar de login
    if (vd.isLive || vd.isUpcoming || vd.isPrivate || d.fs === false || d.clip || (status && status !== "OK")) return null;
    const all = [...(sd.formats || []).map((f) => [f, true]), ...(sd.adaptiveFormats || []).map((f) => [f, false])];
    if (all.some(([f]) => f && f.drmFamilies)) return null;
    let formats = all.filter(([f]) => f).map(([f, muxed]) => {
      const mime = String(f.mimeType || "");
      return { w: f.width || 0, h: f.height || 0, fps: f.fps || 0, size: Number(f.contentLength) || 0,
        tbr: Math.round((f.averageBitrate || f.bitrate || 0) / 1000), video: /^video\//.test(mime), audio: muxed || /^audio\//.test(mime) };
    });
    if (!formats.some((f) => f.video && f.h)) {   // sem a lista de formatos: as qualidades que o próprio player oferece
      const vw = t.videoWidth || 16, vh = t.videoHeight || 9;
      formats = (d.levels || []).map((l) => YT_LEVELS[l]).filter(Boolean).map((r) => (vh > vw
        ? { w: r, h: Math.round((r * vh) / vw), video: true } : { w: Math.round((r * vw) / vh), h: r, video: true }));
      if (formats.length) formats.push({ audio: true });
    }
    if (!formats.some((f) => f.video && f.h)) return null;
    const thumbs = (vd.thumbnail && vd.thumbnail.thumbnails) || [];
    return { site: "YouTube", id: vd.videoId, title: vd.title || "", uploader: vd.author || "", duration: Number(vd.lengthSeconds) || 0,
      thumbnail: (thumbs[thumbs.length - 1] || {}).url || "", formats };
  }

  /* --- X: dados que a página carregou (xpage.js, só nos navegadores baseados no Chrome) */
  function xItemsFromData(p) {
    const url = `https://x.com/${p.user || "i"}/status/${p.id}`;
    const nVideos = p.media.filter((m) => m.type === "video").length;
    const items = p.media.map((m) => (m.type === "image"
      ? { key: `x:${m.mid}`, type: "image", via: "http", url: m.url, thumb: m.thumb, ext: m.ext, base: m.mid, w: m.w, h: m.h }
      : { key: `x:v:${p.id}:${m.n}`, type: "video", via: m.url ? "http" : "video", url: m.url || (nVideos > 1 ? `${url}/video/${m.n}` : url),
        thumb: m.thumb, ext: "mp4", w: m.w, h: m.h, duration: m.duration, gif: !!m.gif, base: m.thumb ? baseOf(m.thumb) : "" }));
    return { post: { url, author: p.user, authorName: p.name, text: p.text, id: p.id, kind: "post" }, items: numbered(items), page: p.page, dom: false };
  }
  async function xCaptured(id) {
    if (!id) return null;
    let raw = ""; try { raw = await send({ type: "x-data", ids: [id] }); } catch { raw = ""; }
    let data = null; try { data = raw ? JSON.parse(raw) : null; } catch { data = null; }
    const p = data && Array.isArray(data.posts) ? data.posts.find((x) => x && x.id === id) : null;
    return p && Array.isArray(p.media) && p.media.length ? p : null;
  }
  // quantas mídias o post tem, pelos links de cada foto/vídeo (o carrossel do X só desenha parte delas)
  function xMediaCount(art, id) {
    let n = 0;
    for (const a of (art || document).querySelectorAll(`a[href*="/status/${id}/photo/"], a[href*="/status/${id}/video/"]`)) {
      const m = /\/(?:photo|video)\/(\d+)/.exec(a.getAttribute("href") || ""); if (m) n = Math.max(n, +m[1]);
    }
    return n;
  }
  /* --- X: fotos ("orig") e vídeos (yt-dlp: status/ID/video/N = mídia N do post) */
  function xPost(box, url) {
    const quote = box && box.closest ? box.closest('article div[role="link"]') : null;
    const art = quote || (box && box.closest ? box.closest("article") : null) || box || document.body;
    // só as mídias do próprio post (as de um post citado dentro dele ficam de fora, e vice-versa)
    const mine = (el) => { const o = el.closest('div[role="link"]'); return !(o && art.contains(o) && o !== art); };
    const id = (/status\/(\d+)/.exec(url) || [])[1] || "";
    let cells = [...art.querySelectorAll('[data-testid="tweetPhoto"], [data-testid="videoPlayer"], [data-testid="videoComponent"]')].filter(mine);
    // carrossel e layouts novos: cada mídia fica num link ".../status/ID/photo/N" (ou /video/N), mesmo sem o testid
    if (id) for (const a of art.querySelectorAll(`a[href*="/status/${id}/photo/"], a[href*="/status/${id}/video/"]`)) {
      if (mine(a) && !cells.some((c) => c.contains(a) || a.contains(c)) && a.querySelector('img[src*="pbs.twimg.com/"], video')) cells.push(a);
    }
    cells = cells.filter((c) => !cells.some((o) => o !== c && o.contains(c)));
    // na ordem do post (o número da mídia no link), senão na ordem da página
    const idx = (c) => { const a = c.matches("a") ? c : c.closest("a") || c.querySelector("a"); const m = a && /\/(?:photo|video)\/(\d+)/.exec(a.getAttribute("href") || ""); return m ? +m[1] : 0; };
    if (cells.every((c) => idx(c))) cells.sort((a, b) => idx(a) - idx(b));
    // GIF ou vídeo ainda sem o player montado: só a miniatura (tweet_video_thumb, ext_tw_video_thumb, amplify_video_thumb)
    const isVid = (c) => !!c.querySelector('video, img[src*="video_thumb/"]') || c.matches('[data-testid="videoPlayer"], [data-testid="videoComponent"]');
    const nVideos = cells.filter(isVid).length;
    const items = [];
    cells.forEach((c, i) => {
      const n = idx(c) || i + 1;
      if (isVid(c)) {
        const v = c.querySelector("video"), pic = c.querySelector('img[src*="video_thumb/"]');
        const poster = (v && v.poster) || (pic && pic.src) || "";
        items.push({ key: `x:v:${id}:${n}`, type: "video", via: "video", url: nVideos > 1 ? `${url}/video/${n}` : url,
          thumb: poster, ext: "mp4", base: poster ? baseOf(poster) : "", el: v || pic || c });
        return;
      }
      const img = c.querySelector('img[src*="pbs.twimg.com/media/"]');
      if (!img) return;
      const full = upgrade(img.src);
      const mid = (/\/media\/([\w-]+)/.exec(full) || [])[1] || baseOf(full);
      let small = img.src; try { const x = new URL(full); x.searchParams.set("name", "small"); small = x.href; } catch { /* */ }
      items.push({ key: `x:${mid}`, type: "image", via: "http", url: full, thumb: small, ext: extOf(full, "jpg"), base: mid, el: img });
    });
    const handle = (/^https?:\/\/[^/]+\/([^/]+)\/status/.exec(url) || [])[1] || "";
    const textEl = [...art.querySelectorAll('[data-testid="tweetText"]')].find(mine);
    const nameEl = [...art.querySelectorAll('[data-testid="User-Name"] span')].find(mine);
    return { post: { url, author: handle, authorName: (nameEl && nameEl.textContent) || "", text: (textEl && textEl.innerText) || "", id, kind: "post" },
      items: numbered(items) };
  }

  /* --- demais redes (e reserva para o Instagram): as mídias do post na página */
  function mediaItem(el, postUrl) {
    if (el.tagName === "IMG") {
      const full = upgrade(bestSrc(el));
      if (!/^https?:/i.test(full)) return null;
      return { key: `${NET || SITE}:${baseOf(full)}`, type: "image", via: "http", url: full, thumb: el.currentSrc || el.src,
        ext: extOf(full, "jpg"), base: baseOf(full), w: el.naturalWidth || 0, h: el.naturalHeight || 0, el };
    }
    const src = el.currentSrc || el.src || "";
    const direct = /^https?:/i.test(src) && !/\.m3u8|\.mpd/i.test(src);
    return { key: `${NET || SITE}:v:${direct ? baseOf(src) : postUrl || location.href}`, type: "video", via: direct ? "http" : "video",
      url: direct ? src : postUrl || location.href, thumb: el.poster || "", ext: "mp4", base: el.poster ? baseOf(el.poster) : "",
      duration: Number.isFinite(el.duration) ? el.duration : 0, el };
  }
  function domPost(box, postUrl) {
    const items = [], seen = new Set();
    for (const el of box.querySelectorAll("img, video")) {
      if (el.tagName === "IMG") {
        const r = el.getBoundingClientRect();
        const big = (r.width >= 120 && r.height >= 120) || (Math.max(el.naturalWidth, el.naturalHeight) >= 320 && r.width >= 40);
        if (!big || /emoji|\/avatar|profile_images|rsrc\.php|\.svg(\?|$)/i.test(el.currentSrc || el.src || "")) continue;
      }
      const it = mediaItem(el, postUrl);
      if (!it || seen.has(it.key)) continue;
      seen.add(it.key); items.push(it);
    }
    return items;
  }
  function genericMeta(box, url) {
    let path = ""; try { path = new URL(url || location.href).pathname; } catch { /* */ }
    const q = (sel) => (box && box.querySelector ? box.querySelector(sel) : null);
    let author = "", text = "", id = "", m;
    if (NET === "threads" && (m = /^\/@([\w.]+)\/post\/([\w-]+)/.exec(path))) [, author, id] = m;
    if (NET === "bluesky") { if ((m = /^\/profile\/([^/]+)\/post\/(\w+)/.exec(path))) [, author, id] = m; text = q('[data-testid="postText"]')?.innerText || ""; }
    if (NET === "reddit") {
      id = (/\/comments\/(\w+)/.exec(path) || [])[1] || "";
      const sp = (box && box.closest && box.closest("shreddit-post")) || q("shreddit-post") || (box && box.tagName === "SHREDDIT-POST" ? box : null);
      author = sp?.getAttribute("author") || ""; text = sp?.getAttribute("post-title") || q("h1, h3")?.innerText || "";
    }
    if (NET === "pinterest") { id = (/\/pin\/([\w-]+)/.exec(path) || [])[1] || ""; text = q("h1")?.innerText || ""; }
    if (NET === "tumblr") {
      if ((m = /^\/([\w-]+)\/(\d+)/.exec(path))) [, author, id] = m;
      else if ((m = /^\/post\/(\d+)/.exec(path))) { id = m[1]; try { author = new URL(url).hostname.split(".")[0]; } catch { /* */ } }
    }
    if (NET === "facebook") { text = q('[data-ad-preview="message"], [data-ad-comet-preview="message"]')?.innerText || ""; id = (/(\d{8,})/.exec(path + location.search) || [])[1] || ""; }
    return { url: url || location.href, author, text: (text || "").trim(), id, kind: "post" };
  }
  const BOXES = 'article, [role="article"], shreddit-post, [data-testid^="feedItem"], [data-testid^="postThreadItem"], [data-test-id="pin"], [data-test-id="closeup-body"]';

  // qual das mídias do post é a que está sob o botão
  function matchTarget(items, t) {
    if (!t) return -1;
    let i = items.findIndex((it) => it.el === t);
    if (i >= 0) return i;
    if (t.tagName === "IMG") {
      const b1 = baseOf(bestSrc(t)), b2 = baseOf(t.currentSrc || t.src);
      return items.findIndex((it) => it.base && (it.base === b1 || it.base === b2));
    }
    if (t.tagName === "VIDEO") {
      const sb = /^https?:/.test(t.currentSrc || t.src || "") ? baseOf(t.currentSrc || t.src) : "";
      if (sb) { i = items.findIndex((it) => baseOf(it.url) === sb || (it.versions || []).some((v) => baseOf(v.url) === sb)); if (i >= 0) return i; }
      const vids = items.map((it, k) => [it, k]).filter(([it]) => it.type === "video");
      if (vids.length === 1) return vids[0][1];
      const d = t.duration;
      if (Number.isFinite(d) && d > 0) { const m = vids.filter(([it]) => it.duration && Math.abs(it.duration - d) < 1.2); if (m.length === 1) return m[0][1]; }
      const p = t.poster ? baseOf(t.poster) : "";
      if (p) { i = items.findIndex((it) => it.base === p); if (i >= 0) return i; }
    }
    return -1;
  }

  /* Todas as mídias do post a que a mídia pertence: { post, items, current } */
  async function collectPost(target) {
    if (igStoryRef()) {
      try {
        const r = await igStory();
        if (r.current < 0) r.current = matchTarget(r.items, target);
        if (r.current < 0 && r.barIndex >= 0) r.current = r.barIndex;
        return r;
      } catch (e) {
        const own = target ? mediaItem(target, location.href) : null;   // reserva: a mídia que está na tela
        if (!own || own.via !== "http") throw e;
        const ref = igStoryRef();
        return { post: { url: location.origin + location.pathname, author: ref.user || "", text: ref.highlight ? "Destaque" : "Story",
          id: ref.pk || ref.highlight || "", kind: ref.highlight ? "highlight" : "story" }, items: numbered([own]), current: 0, partial: e.diag || e.message };
      }
    }
    const { url, box } = postOf(target);
    let igDiag = "";
    if (NET === "instagram" && url) {
      try { const r = await igPost(url); return { ...r, current: matchTarget(r.items, target) }; } catch (e) { igDiag = e.diag || e.message; }
    }
    if (NET === "x" && url && box) {
      const r = xPost(box, url);
      // a lista exata do post (fotos, GIFs e vídeos, com o tamanho original), nesta ordem: o que a própria página do X
      // carregou (inclusive os posts já na tela), o serviço público de embeds do X e, por último, a leitura da tela
      // (um GIF ainda sem player ou o carrossel mostram só parte das mídias)
      const art = box.closest ? box.closest("article") || box : box;
      const want = Math.max(r.items.length, xMediaCount(art, r.post.id));
      let data = await xCaptured(r.post.id);
      if (!data || data.media.length < want) {
        const emb = await send({ type: "x-tweet", id: r.post.id }).catch(() => null);
        if (emb && Array.isArray(emb.media) && emb.media.length > (data ? data.media.length : 0)) data = emb;
      }
      if (!data && want > r.items.length) r.partial = `${want} mídias no post; ${r.items.length} carregada${r.items.length === 1 ? "" : "s"} na tela`;
      if (data && data.media.length >= r.items.length) {
        const d = xItemsFromData(data);
        const els = r.items.filter((it) => it.el);
        for (const it of d.items) { const twin = els.find((e) => e.key === it.key || (it.base && e.base === it.base)); if (twin) it.el = twin.el; }
        if (d.items.length === 1 && els.length === 1 && !d.items[0].el) d.items[0].el = els[0].el;
        return { post: { ...r.post, ...d.post, author: r.post.author || d.post.author, text: r.post.text || d.post.text }, items: d.items, current: matchTarget(d.items, target) };
      }
      if (r.items.length) return { ...r, current: matchTarget(r.items, target) };
    }
    const area = box || (target && target.closest ? target.closest(BOXES) : null);
    let items = area ? domPost(area, url) : [];
    if (target && !items.some((it) => it.el === target)) { const own = mediaItem(target, url); if (own) items = area ? [...items, own] : [own]; }
    if (NET === "pinterest") for (const it of items) if (it.type === "image") it.url = await pinOriginal(it.url);
    items = numbered(items);
    if (igDiag && !items.some((i) => i.via === "http")) throw igFail("post", [igDiag]);
    return { post: genericMeta(area, url || location.href), items, current: items.findIndex((it) => it.el === target), partial: igDiag };
  }


  /* ---------------------------------------------------------- interface (shadow DOM isolado) */
  let cfg = null;
  const hiddenHere = (c) => (c.overlayHiddenSites || "").split(",").map((s) => s.trim().replace(/^www\./, "")).filter(Boolean)
    .some((h) => SITE === h || SITE.endsWith("." + h));
  send({ type: "config" }).then((c) => {
    cfg = c || {};
    if (cfg.overlay === false || hiddenHere(cfg)) return;
    if (/(^|\.)web\.telegram\.org$/.test(SITE)) { if (IS_TOP) initTelegram(); return; }   // Telegram Web: botão por mensagem
    if (NET) return init();                                  // redes sociais: imagens e vídeos dos posts
    if (IS_TOP && /(^|\.)tiktok\.com$/.test(SITE)) return init();   // TikTok: capas dos cartões (Explorar, perfil, busca)
    // Só monta o botão quando há vídeo neste frame (anúncios e frames vazios não pagam nada).
    const videos = document.getElementsByTagName("video");
    if (videos.length) return init();
    const wake = (e) => {
      if (!videos.length && !(e && e.target instanceof HTMLVideoElement)) return;
      document.removeEventListener("play", wake, true); document.removeEventListener("loadedmetadata", wake, true);
      clearInterval(poll); if (!life.signal.aborted) init();
    };
    document.addEventListener("play", wake, LC);
    document.addEventListener("loadedmetadata", wake, LC);
    let tries = 0; const poll = setInterval(() => { if (videos.length) wake(); else if (++tries > 20) clearInterval(poll); }, 1500);
    life.signal.addEventListener("abort", () => clearInterval(poll));
  });

  /* ---------------------------------------------------------- Telegram Web (versões K e A)
     O botão aparece sobre a mídia da mensagem (vídeo, foto, áudio, arquivo) e manda ao Vortex o chat e o número da
     mensagem; o Vortex baixa pela sua conta do Telegram (Configurações › Telegram). */
  function initTelegram() {
    const client = location.pathname.startsWith("/a") ? "a" : "k";
    const hostEl = document.createElement("vortex-overlay");
    hostEl.style.cssText = "all:initial;position:fixed;inset:0;pointer-events:none;z-index:2147483647;";
    const root = hostEl.attachShadow({ mode: "closed" });
    root.innerHTML = `<style>
      * { box-sizing: border-box; font-family: "Segoe UI", system-ui, sans-serif; }
      .pill { position: fixed; display: none; align-items: center; height: 30px; padding: 0 3px; border-radius: 15px; pointer-events: auto;
        border: 1px solid rgba(255,255,255,.22); background: rgba(10,10,12,.72); backdrop-filter: blur(14px); color: #fff; box-shadow: 0 8px 22px rgba(0,0,0,.35); }
      .pill:hover { border-color: rgba(255,77,90,.6); }
      .pill button { all: unset; display: inline-flex; align-items: center; gap: 7px; cursor: pointer; height: 24px; border-radius: 12px; color: #fff; }
      .pill .go { padding: 0 10px 0 8px; font: 700 12px "Segoe UI", system-ui, sans-serif; }
      .pill .x { width: 24px; justify-content: center; color: #cfcfd4; }
      .pill button:hover { background: rgba(255,255,255,.1); }
      .note { position: fixed; display: none; max-width: 300px; padding: 11px 13px; border-radius: 12px; pointer-events: auto;
        background: rgba(16,16,20,.94); border: 1px solid rgba(245,165,36,.35); color: #ffd28a; font: 600 12px/1.45 "Segoe UI", system-ui, sans-serif; box-shadow: 0 14px 34px rgba(0,0,0,.45); }
    </style><div class="pill"><button class="go" type="button" aria-label="Baixar esta mídia com o Vortex">${STAR}<span class="lbl">Baixar</span></button><button class="x" type="button" aria-label="Ocultar o botão nesta mensagem">${X}</button></div><div class="note" role="status"></div>`;
    document.documentElement.append(hostEl);
    hostEls.push(hostEl);
    const pill = root.querySelector(".pill"), lbl = root.querySelector(".lbl"), note = root.querySelector(".note");
    let cur = null, overUi = false, hideT = 0, last = 0;
    const hidden = new Set();
    const corner = () => (["tl", "tr", "bl", "br"].includes(cfg.overlayCorner) ? cfg.overlayCorner : "tl");
    chrome.storage.onChanged.addListener((ch, area) => { if (area === "local") for (const k of Object.keys(ch)) cfg[k] = ch[k].newValue; });

    const peerFromHash = () => location.hash.replace(/^#/, "").split("?")[0].split("/")[0].split("_")[0];
    function messageAt(target) {
      if (!(target instanceof Element)) return null;
      if (client === "k") {
        const bubble = target.closest(".bubble[data-mid]");
        if (!bubble || bubble.classList.contains("sticker") || bubble.classList.contains("emoji-big")) return null;
        const item = target.closest(".album-item[data-mid], .document-container[data-mid]");
        const media = item || bubble.querySelector(".media-container, .media-photo, .media-video, .document-container, .document, .audio, audio-element, video");
        if (!media) return null;
        const mid = Number((item || bubble).dataset.mid);
        if (!Number.isFinite(mid)) return null;
        const server = mid >= 4294967296 ? mid - 4294967296 : Math.floor(mid);   // número real da mensagem
        return { key: `k:${bubble.dataset.peerId}:${server}`, media, ref: { client, peer: bubble.dataset.peerId || peerFromHash(), msg: server, ts: Number(bubble.dataset.timestamp || 0) } };
      }
      const msgEl = target.closest(".Message[data-message-id], [id^='message-'][data-message-id]");
      if (!msgEl) return null;
      let id = Number(msgEl.dataset.messageId);
      const albumItem = target.closest("[id^='album-media-message-']");
      if (albumItem) { const m = /^album-media-message-(\d+)/.exec(albumItem.id); if (m) id = Number(m[1]); }
      if (!Number.isInteger(id) || id <= 0) return null;
      const media = albumItem || msgEl.querySelector(".media-inner, .Photo, .Video, .File, .Audio, .document, video, .full-media");
      if (!media) return null;
      return { key: `a:${peerFromHash()}:${id}`, media, ref: { client, peer: peerFromHash(), msg: id } };
    }
    function place() {
      if (!cur) return;
      const r = cur.media.getBoundingClientRect();
      if (r.width < 24 || r.bottom < 0 || r.top > innerHeight) return hide(true);
      const bw = pill.offsetWidth || 110, bh = pill.offsetHeight || 30, c = corner();
      const x = c[1] === "l" ? r.left + 8 : r.right - bw - 8;
      const y = c[0] === "t" ? r.top + 8 : r.bottom - bh - 8;
      pill.style.left = `${Math.max(6, Math.min(innerWidth - bw - 6, x))}px`;
      pill.style.top = `${Math.max(6, Math.min(innerHeight - bh - 6, y))}px`;
    }
    function show(m) { clearTimeout(hideT); if (!cur || cur.key !== m.key) { cur = m; lbl.textContent = "Baixar"; note.style.display = "none"; } pill.style.display = "flex"; place(); }
    function hide(now) { clearTimeout(hideT); const go = () => { if (overUi) return; pill.style.display = "none"; note.style.display = "none"; cur = null; }; if (now) { overUi = false; go(); } else hideT = setTimeout(go, 500); }
    const inZone = (m, x, y) => {
      const r = m.media.getBoundingClientRect();
      if (cfg.overlayMode !== "hotcorner" && cfg.overlayMode) return true;   // "ao passar o mouse" e "sempre": a mídia inteira
      const zw = Math.min(r.width, Math.max(140, r.width * 0.35)), zh = Math.min(r.height, Math.max(80, r.height * 0.35)), c = corner();
      return (c[1] === "l" ? x <= r.left + zw : x >= r.right - zw) && (c[0] === "t" ? y <= r.top + zh : y >= r.bottom - zh);
    };
    document.addEventListener("mousemove", (e) => {
      const now = Date.now(); if (now - last < 70) return; last = now;
      if (e.composedPath().includes(hostEl)) return;
      const m = messageAt(e.target);
      if (m && !hidden.has(m.key) && inZone(m, e.clientX, e.clientY)) show(m); else if (!overUi) hide();
    }, LC);
    window.addEventListener("scroll", () => place(), LC);
    window.addEventListener("resize", () => place(), L);
    for (const el of [pill, note]) { el.addEventListener("mouseenter", () => (overUi = true)); el.addEventListener("mouseleave", () => { overUi = false; hide(); }); }
    root.querySelector(".x").addEventListener("click", (e) => { e.stopPropagation(); if (cur) hidden.add(cur.key); hide(true); });
    function showNote(text) {
      const r = pill.getBoundingClientRect();
      note.textContent = text; note.style.display = "block";
      note.style.left = `${Math.max(6, Math.min(innerWidth - 306, r.left))}px`;
      note.style.top = `${r.bottom + 8 + 120 > innerHeight ? Math.max(6, r.top - note.offsetHeight - 8) : r.bottom + 8}px`;
    }
    root.querySelector(".go").addEventListener("click", async (e) => {
      e.stopPropagation();
      if (!cur) return;
      const mine = cur;
      if (!alive()) { showNote(UPDATED_TEXT); return; }
      lbl.textContent = "Enviando…";
      const res = await send({ type: "add", payload: { mode: "telegram", url: location.href, page: location.href, tg: mine.ref, meta: { page_title: document.title } } });
      if (cur !== mine) return;
      if (res && res.ok !== false && !res.error) { lbl.textContent = res.duplicate ? "Já está na lista" : "Enviado ✓"; setTimeout(() => { if (cur === mine) lbl.textContent = "Baixar"; }, 2400); return; }
      lbl.textContent = "Baixar";
      showNote(res && res.error ? res.error : res && res.code === "offline" ? "O Vortex está fechado. Abra-o e tente de novo." : "O Vortex não respondeu.");
    });
  }

  function init() {
    const hostEl = document.createElement("vortex-overlay");
    hostEl.style.cssText = "all:initial;position:fixed;inset:0;pointer-events:none;z-index:2147483647;";
    const root = hostEl.attachShadow({ mode: "closed" });
    root.innerHTML = `<style>
      :host { all: initial; }
      * { box-sizing: border-box; font-family: "Segoe UI", system-ui, sans-serif; }
      .pill { position: fixed; display: none; align-items: center; height: 32px; padding: 0 3px; border-radius: 16px;
        border: 1px solid rgba(255,255,255,.22); background: rgba(10,10,12,.66); backdrop-filter: blur(16px); -webkit-backdrop-filter: blur(16px);
        color: #fff; pointer-events: auto; box-shadow: 0 8px 24px rgba(0,0,0,.35); opacity: 0; transform: translateY(-3px);
        transition: opacity .14s, transform .14s, border-color .15s; }
      .pill.on { opacity: 1; transform: none; }
      .pill:hover { border-color: rgba(255,77,90,.6); background: rgba(16,16,20,.84); }
      .pill button { all: unset; display: inline-flex; align-items: center; justify-content: center; cursor: pointer; color: #d9d9de; height: 26px; border-radius: 13px; }
      .pill button:hover { background: rgba(255,255,255,.1); color: #fff; }
      .pill button:focus-visible { outline: 2px solid #ff4d5a; outline-offset: 1px; }
      .pill .menu-b, .pill .x-b { width: 26px; }
      .pill .go-b { gap: 7px; padding: 0 10px 0 8px; font: 700 12.5px "Segoe UI", system-ui, sans-serif; color: #fff; }
      .pill.ok .go-b { color: #fff; }
      .menu { position: fixed; display: none; min-width: 210px; padding: 6px; border-radius: 12px; background: rgba(16,16,20,.94);
        border: 1px solid rgba(255,255,255,.14); box-shadow: 0 18px 44px rgba(0,0,0,.5); pointer-events: auto; backdrop-filter: blur(20px); }
      .menu button { all: unset; display: block; width: 100%; box-sizing: border-box; padding: 8px 10px; border-radius: 8px; cursor: pointer;
        color: #ededf0; font: 600 12.5px "Segoe UI", system-ui, sans-serif; }
      .menu button:hover, .menu button:focus-visible { background: rgba(255,255,255,.08); }
      .menu small { display: block; color: #9a9aa2; font-weight: 500; font-size: 11px; margin-top: 1px; }
      .menu .cap { padding: 6px 10px 4px; color: #8f8f96; font: 700 10px "Segoe UI", system-ui, sans-serif; letter-spacing: .12em; }
      .menu .radio { display: flex; align-items: center; gap: 9px; }
      .menu .radio i { width: 12px; height: 12px; border-radius: 50%; border: 1.5px solid #6e6e75; flex-shrink: 0; }
      .menu .radio.on i { border: 4px solid #ff4d5a; }
      .menu hr { border: 0; border-top: 1px solid rgba(255,255,255,.1); margin: 5px 4px; }
      .menu .corners { display: grid; grid-template-columns: 1fr 1fr; gap: 4px; padding: 0 4px 4px; }
      .menu .corners button { display: flex; align-items: center; gap: 7px; padding: 7px 8px; font-size: 11.5px; border: 1px solid transparent; }
      .menu .corners button.on { background: rgba(229,32,46,.16); border-color: rgba(255,77,90,.5); }
      .menu .pos { position: relative; width: 18px; height: 12px; border: 1.5px solid #8f8f96; border-radius: 3px; flex-shrink: 0; }
      .menu .pos::after { content: ""; position: absolute; width: 5px; height: 4px; border-radius: 1px; background: #ff4d5a; }
      .menu .pos.tl::after { left: 1px; top: 1px; } .menu .pos.tr::after { right: 1px; top: 1px; }
      .menu .pos.bl::after { left: 1px; bottom: 1px; } .menu .pos.br::after { right: 1px; bottom: 1px; }
      .menu { min-width: 250px; }
      .menu .note { padding: 8px 10px; color: #ffd28a; font: 600 11.5px "Segoe UI", system-ui, sans-serif; line-height: 1.45; }
      .panel { position: fixed; display: none; width: 330px; max-height: min(640px, calc(100vh - 24px)); overflow-y: auto; padding: 16px; border-radius: 18px;
        background: rgba(16,16,20,.86); border: 1px solid rgba(255,255,255,.14); backdrop-filter: blur(28px); -webkit-backdrop-filter: blur(28px);
        box-shadow: 0 24px 60px rgba(0,0,0,.55); color: #ededf0; font-size: 13px; pointer-events: auto; flex-direction: column; gap: 12px; }
      /* nada encolhe quando a lista cresce (a análise completa acrescenta qualidades): o painel rola e o botão fica sempre à vista */
      .panel > * { flex-shrink: 0; }
      .panel > .go { position: sticky; bottom: 0; z-index: 1; box-shadow: 0 -14px 16px -4px rgba(16,16,20,.92), 0 16px 0 2px rgba(16,16,20,.97); }
      .head { display: flex; gap: 10px; align-items: flex-start; }
      .head .t { flex: 1; min-width: 0; }
      .head b { display: block; font-size: 13.5px; line-height: 1.35; overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
      .head span { color: #a9a9b0; font-size: 11.5px; }
      .x { background: none; border: 0; color: #a9a9b0; cursor: pointer; width: 26px; height: 26px; border-radius: 8px; font-size: 16px; line-height: 1; }
      .x:hover { background: rgba(255,255,255,.08); color: #fff; }
      .label { font-size: 10px; font-weight: 700; letter-spacing: .12em; color: #8f8f96; margin-bottom: 6px; }
      .opt { width: 100%; height: 36px; padding: 0 11px; border-radius: 10px; border: 1px solid transparent; background: none; color: #ededf0; display: flex;
        align-items: center; gap: 10px; font: 600 12.5px "Segoe UI", system-ui, sans-serif; cursor: pointer; text-align: left; }
      .opt:hover { background: rgba(255,255,255,.05); }
      .opt i { width: 12px; height: 12px; border-radius: 50%; border: 1.5px solid #6e6e75; flex-shrink: 0; }
      .opt small { margin-left: auto; color: #a9a9b0; font: 11px Consolas, monospace; }
      .opt.on { background: rgba(229,32,46,.16); border-color: rgba(255,77,90,.5); }
      .opt.on i { border: 4px solid #ff4d5a; }
      .chips { display: flex; gap: 6px; flex-wrap: wrap; }
      .chip { height: 28px; padding: 0 12px; border-radius: 14px; border: 1px solid rgba(255,255,255,.18); background: none; color: #d4d4d8;
        font: 700 10.5px "Segoe UI", system-ui, sans-serif; letter-spacing: .06em; cursor: pointer; }
      .chip.on { background: #ededf0; color: #0b0b0d; border-color: #ededf0; }
      select { width: 100%; height: 34px; border-radius: 10px; border: 1px solid rgba(255,255,255,.14); background: rgba(0,0,0,.35); color: #ededf0; padding: 0 10px; font: 600 12.5px "Segoe UI", system-ui, sans-serif; }
      select option { background: #141418; }
      label.ck { display: flex; align-items: center; gap: 8px; font-size: 12px; color: #d4d4d8; cursor: pointer; }
      label.ck input { accent-color: #e5202e; width: 15px; height: 15px; margin: 0; }
      .go { height: 40px; border-radius: 11px; border: 0; background: #e5202e; color: #fff; font: 700 13.5px "Segoe UI", system-ui, sans-serif; cursor: pointer; }
      .go:hover { background: #f0303d; }
      .sec { padding: 0 2px; }
      .muted { color: #a9a9b0; font-size: 12px; line-height: 1.5; }
      .skel { height: 12px; border-radius: 6px; background: linear-gradient(90deg, rgba(255,255,255,.05), rgba(255,255,255,.12), rgba(255,255,255,.05)); background-size: 200% 100%; animation: sh 1.1s linear infinite; }
      @keyframes sh { to { background-position: -200% 0; } }
      .err { border-radius: 12px; padding: 10px 12px; background: rgba(245,165,36,.08); border: 1px solid rgba(245,165,36,.3); color: #ffd28a; font-size: 12px; line-height: 1.5; }
      .pill .all-b { width: 28px; }
      .pill .all-b[hidden] { display: none; }
      .lot { position: fixed; display: none; flex-direction: column; gap: 12px; max-height: min(680px, calc(100vh - 24px)); padding: 16px; border-radius: 18px;
        background: rgba(16,16,20,.93); border: 1px solid rgba(255,255,255,.14); backdrop-filter: blur(28px); -webkit-backdrop-filter: blur(28px);
        box-shadow: 0 28px 70px rgba(0,0,0,.6); color: #ededf0; font-size: 13px; pointer-events: auto; }
      .lot .cap { color: #b9b9c0; font-size: 12px; line-height: 1.45; max-height: 2.9em; overflow: hidden; }
      .lot .warn { color: #ffd28a; font-size: 12px; line-height: 1.45; }
      .diag { display: block; margin-top: 4px; color: #a8a8b0; font: 10.5px/1.45 Consolas, monospace; word-break: break-word; }
      .lot .bar { display: flex; align-items: center; gap: 8px; }
      .lot .bar .chips { flex: 1; }
      .lot .lnk { all: unset; cursor: pointer; color: #ff8a93; font: 700 11.5px "Segoe UI", system-ui, sans-serif; padding: 4px 6px; border-radius: 6px; }
      .lot .lnk:hover { background: rgba(255,255,255,.06); }
      .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(128px, 1fr)); gap: 8px; overflow-y: auto; min-height: 120px; padding: 2px; }
      .tile { all: unset; position: relative; display: block; aspect-ratio: 4 / 5; border-radius: 12px; overflow: hidden; cursor: pointer; background: #1b1b20;
        outline: 2px solid transparent; outline-offset: -2px; transition: outline-color .12s; }
      .tile img { width: 100%; height: 100%; object-fit: cover; display: block; transition: opacity .12s; }
      .tile .ph { position: absolute; inset: 0; display: grid; place-items: center; color: #6e6e75; font-size: 24px; }
      .tile.on { outline-color: #ff4d5a; }
      .tile:not(.on) img { opacity: .42; }
      .tile:focus-visible { outline-color: #fff; }
      .tile .ck { position: absolute; top: 7px; left: 7px; width: 20px; height: 20px; border-radius: 6px; border: 1.5px solid rgba(255,255,255,.8); background: rgba(0,0,0,.35); box-sizing: border-box; }
      .tile.on .ck { background: #e5202e; border-color: #e5202e; }
      .tile.on .ck::after { content: ""; position: absolute; left: 5px; top: 1px; width: 5px; height: 10px; border: solid #fff; border-width: 0 2px 2px 0; transform: rotate(45deg); }
      .tile .num { position: absolute; top: 7px; right: 7px; min-width: 20px; height: 20px; padding: 0 6px; border-radius: 10px; background: rgba(0,0,0,.6); color: #fff; font: 700 10.5px/20px "Segoe UI", system-ui, sans-serif; text-align: center; box-sizing: border-box; }
      .tile .badge { position: absolute; left: 7px; bottom: 7px; padding: 2px 7px; border-radius: 8px; background: rgba(0,0,0,.66); color: #fff; font: 700 10.5px "Segoe UI", system-ui, sans-serif; }
      .tile .res { position: absolute; right: 7px; bottom: 7px; padding: 2px 6px; border-radius: 8px; background: rgba(0,0,0,.55); color: #d4d4d8; font: 10px Consolas, monospace; }
      .tile .dn { position: absolute; left: 6px; right: 6px; top: 50%; transform: translateY(-50%); padding: 4px 0; border-radius: 8px; background: rgba(0,0,0,.6); text-align: center; color: #fff; font: 700 11px "Segoe UI", system-ui, sans-serif; }
      .chip-sep { width: 1px; align-self: stretch; margin: 4px 2px; background: rgba(255,255,255,.16); }
      .lot .note-row { display: flex; align-items: center; gap: 8px; color: #b9b9c0; font-size: 12px; }
      .lot .note-row span { flex: 1; }
      .lot .lnk.wide { align-self: flex-start; }
      .grid .empty { grid-column: 1 / -1; padding: 18px 6px; color: #a8a8b0; font-size: 12.5px; line-height: 1.5; text-align: center; }
      .lot .foot { display: flex; align-items: center; gap: 10px; }
      .lot .foot .muted { flex: 1; font-size: 11.5px; }
      .lot .foot .go { padding: 0 18px; min-width: 150px; }
      .go[disabled] { opacity: .45; cursor: default; }
    </style>
    <div class="pill" role="group" aria-label="Vortex">
      <button class="menu-b" type="button" aria-label="Mais opções do botão" title="Mais opções">${DOTS}</button>
      <button class="go-b" type="button" aria-label="Baixar este vídeo com o Vortex">${STAR}<span class="lbl">Baixar</span></button>
      <button class="all-b" type="button" aria-label="Ver todas as mídias do post" title="Todas as mídias do post (prévia e lote)" hidden>${GRID}</button>
      <button class="x-b" type="button" aria-label="Ocultar o botão nesta mídia" title="Ocultar nesta mídia">${X}</button>
    </div>
    <div class="menu" role="menu"></div>
    <div class="panel" role="dialog" aria-label="Opções de download do Vortex"></div>
    <div class="lot" role="dialog" aria-label="Mídias do post"></div>`;
    (document.fullscreenElement || document.documentElement).append(hostEl);
    hostEls.push(hostEl);

    const pill = root.querySelector(".pill"), go = root.querySelector(".go-b"), lbl = root.querySelector(".lbl");
    const menu = root.querySelector(".menu"), panel = root.querySelector(".panel");
    const allB = root.querySelector(".all-b"), lotEl = root.querySelector(".lot");
    let target = null, hideTimer = null, panelOpen = false, menuOpen = false, overUi = false, state = null, shown = false;
    let lotOpen = false, lot = null, px = -1, py = -1;
    const hiddenVideos = new WeakSet();
    // Configurações › Redes sociais (no Vortex): botão sobre imagens e atalho Alt+S
    let social = { imageButton: true, shortcut: true };
    send({ type: "prefs" }).then((p) => { if (p && p.ok && p.social) social = { ...social, ...p.social }; if (p && p.ok && p.ffmpeg === false) hasFfmpeg = false; });
    const TK = /(^|\.)tiktok\.com$/.test(SITE);
    // TikTok (Explorar, perfil, busca): a capa do cartão leva ao post; o botão baixa o vídeo do post, não a capa
    const tkCard = (img) => TK && img && img.tagName === "IMG" ? FEED && img.closest(FEED.links) : null;
    const imagesOn = () => (!!NET && social.imageButton !== false) || TK;
    const kindOf = (t) => (t && t.tagName === "IMG" && !tkCard(t) ? "image" : "video");
    const labelFor = (t) => (kindOf(t) === "image" ? "Salvar imagem" : "Baixar");
    const MIN_IMG = 140;
    // imagem sob o mouse (mesmo coberta por camadas transparentes do site, como no Instagram)
    function imageAt(x, y, anywhere) {
      if (!imagesOn() || x < 0) return null;
      let els = [];
      try { els = document.elementsFromPoint(x, y); } catch { return null; }
      const stack = els.filter((el) => el !== hostEl);
      const ok = (img) => {
        if (!(img instanceof HTMLImageElement) || hiddenVideos.has(img)) return false;
        if (TK && !tkCard(img)) return false;
        const r = img.getBoundingClientRect();
        if (!(r.width >= MIN_IMG && r.height >= MIN_IMG && inside(r, x, y)) || /emoji|rsrc\.php/i.test(img.currentSrc || img.src || "")) return false;
        if (!img.complete || !img.naturalWidth) return false;                       // ainda carregando (tela entre stories)
        // só a parte que aparece: cortada pelo carrossel/visualizador, transparente ou atrás de uma janela = não vale
        const b = visibleBox(img);
        if (!b || b.width < 90 || b.height < 90 || !inside(b, x, y) || coveredAt(img, stack)) return false;
        // stories: só o story aberto (as prévias dos perfis ao lado são miniaturas de outros stories; na troca de
        // story a imagem que sai fica transparente)
        return !igStoryRef() || (r.height >= innerHeight * 0.45 && opacityOf(getComputedStyle(img)) > 0.05);
      };
      let img = els.find(ok);
      if (!img) {
        for (const el of els.slice(0, 5)) {
          if (el === hostEl || !el.parentElement) continue;
          img = [...el.parentElement.querySelectorAll(":scope > img, :scope > div > img, :scope > div > div > img")].find(ok);
          if (img) break;
        }
      }
      if (!img) return null;
      if (!anywhere && mode === "hotcorner" && !zoneHit(img, x, y)) return null;
      return img;
    }
    const onScreen = (t) => {
      if (!t || !t.isConnected) return false;
      if (t.tagName !== "IMG") return visibleVideos().includes(t);
      const b = visibleBox(t);
      return !!b && b.width >= 90 && b.height >= 90;
    };
    function refreshPill() {
      lbl.textContent = labelFor(target);
      go.setAttribute("aria-label", kindOf(target) === "image" ? "Salvar esta imagem com o Vortex" : "Baixar este vídeo com o Vortex");
      allB.hidden = TK || !(imagesOn() && target && (kindOf(target) === "image" || igStoryRef() || postUrlFor(target)));
    }

    /* Três modos (opções da extensão):
       "hotcorner" (padrão) — o botão surge quando o mouse chega perto do canto superior esquerdo do vídeo;
       "hover" — surge com o mouse em qualquer parte do vídeo; "always" — fica visível enquanto o vídeo estiver na tela. */
    const normMode = (m) => (m === "hover" || m === "always" ? m : "hotcorner");
    let mode = normMode(cfg.overlayMode);
    // canto do vídeo onde o botão fica: tl (padrão) | tr | bl | br
    const normCorner = (c) => (["tl", "tr", "bl", "br"].includes(c) ? c : "tl");
    let corner = normCorner(cfg.overlayCorner);
    chrome.storage.onChanged.addListener((ch, area) => {
      if (area !== "local") return;
      if (ch.overlayMode) { mode = normMode(ch.overlayMode.newValue); hide(true); }
      if (ch.overlayCorner) { corner = normCorner(ch.overlayCorner.newValue); place(); }
      if (ch.overlayHiddenSites && hiddenHere({ overlayHiddenSites: ch.overlayHiddenSites.newValue })) { closeAll(); hide(true); hostEl.remove(); }
      if (ch.overlay && ch.overlay.newValue === false) { closeAll(); hide(true); hostEl.remove(); }
    });

    // vídeos que aparecem de verdade (parte visível razoável, sem os vizinhos cortados/transparentes)
    const visibleVideos = () => [...document.getElementsByTagName("video")].filter((v) => {
      if (hiddenVideos.has(v)) return false;
      const r = v.getBoundingClientRect();
      if (r.width < MIN_W || r.height < MIN_H || r.bottom <= 0 || r.top >= innerHeight || r.right <= 0 || r.left >= innerWidth) return false;
      const b = visibleBox(v);
      return !!b && b.width >= 90 && b.height >= 60;
    });
    const inside = (r, x, y) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
    function zoneHit(v, x, y, box) {
      const b = box || visibleBox(v);
      if (!b) return false;
      if (mode !== "hotcorner") return inside(b, x, y);
      // parte visível da mídia e a zona do canto escolhido
      const zw = Math.min(b.width, Math.max(170, Math.min(b.width * 0.3, 260)));
      const zh = Math.min(b.height, Math.max(110, Math.min(b.height * 0.3, 180)));
      const inX = corner[1] === "l" ? x >= b.left && x <= b.left + zw : x <= b.right && x >= b.right - zw;
      const inY = corner[0] === "t" ? y >= b.top && y <= b.top + zh : y <= b.bottom && y >= b.bottom - zh;
      return inX && inY;
    }
    const uncovered = (v) => { const b = visibleBox(v); return !!b && !coveredAt(v, stackAt((b.left + b.right) / 2, (b.top + b.bottom) / 2)); };
    const largest = () => visibleVideos().filter(uncovered).sort((a, b) => (!a.paused - !b.paused) * -1e9 + (areaOf(visibleBox(b)) - areaOf(visibleBox(a))))[0] || null;

    let lastBox = null;
    function place() {
      if (!target || !target.isConnected) { if (!panelOpen && !menuOpen) hide(true); return; }
      // a parte visível da mídia (no carrossel/visualizador, a área cortada não conta)
      const vb = visibleBox(target) || (panelOpen || menuOpen ? lastBox : null);
      if (!vb) { hide(true); return; }
      lastBox = vb;
      const bw = pill.offsetWidth || 130, bh = pill.offsetHeight || 32;
      const L = vb.left, T = vb.top, R = vb.right, B = vb.bottom;
      // embaixo, fica acima da barra de controles do player
      const rawX = corner[1] === "l" ? L + 10 : R - bw - 10;
      const rawY = corner[0] === "t" ? T + 10 : B - bh - Math.min(58, Math.max(14, vb.height * 0.14));
      const x = Math.max(8, Math.min(innerWidth - bw - 8, rawX));
      const y = Math.max(8, Math.min(innerHeight - bh - 8, rawY));
      pill.style.left = `${x}px`; pill.style.top = `${y}px`;
      const preferBelow = corner[0] === "t";
      const fits = (h) => (preferBelow ? y + bh + 8 + h <= innerHeight - 8 : y - h - 8 < 8);
      const alignX = (w) => Math.max(8, Math.min(innerWidth - w - 8, corner[1] === "l" ? x : x + bw - w));
      if (lotOpen) placeLot();
      else if (panelOpen) {
        const ph = panel.offsetHeight || 300;
        panel.style.left = `${alignX(330)}px`;
        panel.style.top = `${fits(ph) ? Math.min(y + bh + 8, innerHeight - ph - 8) : Math.max(8, y - ph - 8)}px`;
      }
      if (menuOpen) {
        const mh = menu.offsetHeight || 120;
        menu.style.left = `${alignX(menu.offsetWidth || 220)}px`;
        menu.style.top = `${fits(mh) ? Math.min(y + bh + 6, innerHeight - mh - 8) : Math.max(8, y - mh - 6)}px`;
      }
    }
    function show(video) {
      clearTimeout(hideTimer);
      if (target !== video) { target = video; if (panelOpen || menuOpen) closeAll(); refreshPill(); prefetchSoon(video); }
      if (!shown) { pill.style.display = "flex"; shown = true; requestAnimationFrame(() => pill.classList.add("on")); }
      place();
    }
    function hide(now = false) {
      clearTimeout(hideTimer);
      const doIt = () => { if (panelOpen || menuOpen || overUi) return; pill.classList.remove("on"); pill.style.display = "none"; shown = false; };
      if (now) { overUi = false; doIt(); } else hideTimer = setTimeout(doIt, mode === "hotcorner" ? 450 : 700);
    }
    function closeAll() {
      if (lot && lot.page) stopPageLot();
      panelOpen = false; menuOpen = false; lotOpen = false; lot = null; panel.style.display = "none"; menu.style.display = "none"; lotEl.style.display = "none";
    }

    let last = 0;
    const allVideos = document.getElementsByTagName("video");
    let trail = 0;
    document.addEventListener("mousemove", (e) => {
      px = e.clientX; py = e.clientY;
      const now = Date.now();
      // no máximo a cada 60 ms, mas a posição final (onde o mouse parou) sempre é avaliada
      if (now - last < 60) { clearTimeout(trail); trail = setTimeout(() => { last = Date.now(); pick(px, py); }, 70); return; }
      last = now; clearTimeout(trail); pick(px, py);
    }, LC);
    function pick(x, y) {
      if ((!allVideos.length && !imagesOn()) || panelOpen || menuOpen) return;
      let v = null;
      if (allVideos.length) {
        let stack = null;
        const hits = [];
        [...allVideos].forEach((vid, order) => {
          if (hiddenVideos.has(vid)) return;
          const r = vid.getBoundingClientRect();
          if (r.width < MIN_W || r.height < MIN_H || !inside(r, x, y)) return;   // filtro barato antes do resto
          const b = visibleBox(vid);
          if (!b || b.width < 90 || b.height < 60 || !zoneHit(vid, x, y, b)) return;
          stack = stack || stackAt(x, y);
          if (coveredAt(vid, stack)) return;                                       // atrás da janela aberta no site
          hits.push({ vid, order, z: stack.indexOf(vid) });
        });
        // o de cima: primeiro na pilha do ponto; sem essa informação, o último na página (como antes)
        hits.sort((p, q) => (p.z < 0 ? 1e6 : p.z) - (q.z < 0 ? 1e6 : q.z) || q.order - p.order);
        v = hits.length ? hits[0].vid : null;
      }
      v = v || imageAt(x, y, false);
      if (v) show(v);
      else if (mode === "always") { if (!target || !visibleVideos().includes(target)) { const l = largest(); l ? show(l) : hide(); } }
      else if (!overUi) hide();
    }
    const alwaysPick = () => { if (mode !== "always" || panelOpen || menuOpen) return; const cur = target && visibleVideos().includes(target) ? target : largest(); cur ? show(cur) : hide(true); };
    document.addEventListener("play", (e) => { if (e.target instanceof HTMLVideoElement) setTimeout(alwaysPick, 50); }, LC);
    window.addEventListener("scroll", () => { place(); if (mode === "always" && kindOf(target) !== "image") alwaysPick(); else if (shown && !panelOpen && !menuOpen && target && !onScreen(target)) hide(true); }, LC);
    window.addEventListener("resize", place, L);
    document.addEventListener("fullscreenchange", () => {
      (document.fullscreenElement || document.documentElement).append(hostEl); setTimeout(place, 50);
      // botão de uma cópia antiga do script (de antes da atualização) que tente voltar junto com a tela cheia
      setTimeout(() => { for (const el of document.querySelectorAll("vortex-overlay")) if (!hostEls.includes(el)) el.remove(); }, 0);
    }, L);
    for (const el of [pill, panel, menu, lotEl]) { el.addEventListener("mouseenter", () => (overUi = true)); el.addEventListener("mouseleave", () => { overUi = false; if (!panelOpen && !menuOpen && mode !== "always") hide(); }); }
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && (panelOpen || menuOpen)) { closeAll(); hide(); } }, LC);
    document.addEventListener("mousedown", (e) => { if ((panelOpen || menuOpen) && !e.composedPath().includes(hostEl)) { closeAll(); hide(); } }, LC);
    setTimeout(alwaysPick, 400);

    /* ---------------------------------------------------- × e menu ⋮ */
    root.querySelector(".x-b").addEventListener("click", (e) => {
      e.preventDefault(); e.stopPropagation();
      if (target) hiddenVideos.add(target);
      closeAll(); hide(true); target = null;
    });
    root.querySelector(".menu-b").addEventListener("click", (e) => {
      e.preventDefault(); e.stopPropagation();
      if (menuOpen) { closeAll(); return; }
      panelOpen = false; panel.style.display = "none";
      const modes = [["hotcorner", "Ao chegar perto do canto"], ["hover", "Ao passar o mouse no vídeo"], ["always", "Sempre visível"]];
      const corners = [["tl", "Superior esquerdo"], ["tr", "Superior direito"], ["bl", "Inferior esquerdo"], ["br", "Inferior direito"]];
      menu.innerHTML = `<div class="cap">QUANDO O BOTÃO APARECE</div>
        ${modes.map(([k, t]) => `<button type="button" role="menuitemradio" aria-checked="${k === mode}" class="radio ${k === mode ? "on" : ""}" data-mode="${k}"><i></i>${t}</button>`).join("")}
        <div class="cap">CANTO DO VÍDEO</div>
        <div class="corners">${corners.map(([k, t]) => `<button type="button" role="menuitemradio" aria-checked="${k === corner}" aria-label="Canto ${t.toLowerCase()}" title="${t}" class="cn ${k === corner ? "on" : ""}" data-corner="${k}"><span class="pos ${k}"></span>${t}</button>`).join("")}</div>
        <hr><button type="button" role="menuitem" data-m="video">Ocultar ${kindOf(target) === "image" ? "nesta imagem" : "neste vídeo"}</button>
        <button type="button" role="menuitem" data-m="site">Ocultar em ${esc(SITE)}<small>Volta a aparecer pelo ícone do Vortex no navegador</small></button>
        <button type="button" role="menuitem" data-m="opts">Todas as opções da extensão…</button>`;
      menuOpen = true; menu.style.display = "block"; place();
    });
    menu.addEventListener("click", async (e) => {
      e.stopPropagation();
      const r = e.target.closest("[data-mode]");
      if (r) {   // salvo direto aqui (não depende de mais nada da extensão)
        mode = r.dataset.mode;
        try { await chrome.storage.local.set({ overlayMode: mode }); } catch { /* */ }
        closeAll(); flash("Salvo ✓"); return;
      }
      const cn = e.target.closest("[data-corner]");
      if (cn) {
        corner = cn.dataset.corner;
        try { await chrome.storage.local.set({ overlayCorner: corner }); } catch { /* */ }
        closeAll(); place(); flash("Salvo ✓"); return;
      }
      const b = e.target.closest("[data-m]"); if (!b) return;
      const m = b.dataset.m;
      if (m === "opts") {
        const ok = await Promise.race([send({ type: "open-options" }), sleep(1500).then(() => null)]);
        if (ok) { closeAll(); return; }
        menu.innerHTML = `<div class="note">${esc(alive() ? "A extensão não respondeu. Tente de novo em instantes." : UPDATED_TEXT)}</div>`; place(); return;
      }
      closeAll();
      if (m === "video") { if (target) hiddenVideos.add(target); hide(true); target = null; }
      if (m === "site") {
        const ok = await send({ type: "hide-site", host: SITE });
        if (!ok) {   // fundo da extensão desatualizado: grava direto
          try { const c = await chrome.storage.local.get("overlayHiddenSites"); const list = String(c.overlayHiddenSites || "").split(",").map((x) => x.trim()).filter(Boolean); if (!list.includes(SITE)) list.push(SITE); await chrome.storage.local.set({ overlayHiddenSites: list.join(", ") }); } catch { /* */ }
        }
        hide(true);
      }
    });

    /* ---------------------------------------------------- página aberta antes de atualizar o Vortex
       Só acusa quando é verdade: esta cópia do script perdeu a ligação com a extensão (atualizada ou recarregada com a
       página aberta) ou o fundo dela responde outra versão. Sem resposta (o fundo ainda acordando), pergunta de novo em
       vez de acusar versão antiga — era isso que fazia o aviso aparecer à toa. */
    let MY_VERSION = "";
    try { MY_VERSION = chrome.runtime.getManifest().version; } catch { /* */ }
    let versionOk = false;
    const pageOld = async () => {
      if (!alive()) return true;
      if (versionOk) return false;
      let v = await send({ type: "version", have: MY_VERSION });
      if (v == null && alive()) { await sleep(400); v = await send({ type: "version", have: MY_VERSION }); }
      if (!alive()) return true;
      if (typeof v === "string" && v && v !== MY_VERSION) return true;
      versionOk = typeof v === "string";
      return false;
    };
    function showUpdated() { closeAll(); panelOpen = true; panel.style.display = "flex"; renderError({ code: "stale", error: UPDATED_TEXT }); }

    /* ---------------------------------------------------- análise e envio */
    const genericTitle = (t) => !t || /^(page|index|video|watch|embed|player|videoplayback)(\s*\(\d+\))?$/i.test(t.trim());
    const ogImage = () => (IS_TOP && !FEED ? document.querySelector('meta[property="og:image"], meta[name="twitter:image"]')?.content || "" : "");
    const probeMsg = () => ({ type: "probe", page: pageUrl(), frame: location.href, post: postUrlFor(target), top: IS_TOP, feed: !!FEED });
    function payloadFrom(r, opts) {
      if (r.kind === "file") return { url: r.url, page: r.page || pageUrl(), mode: "http", meta: { title: r.title, page_title: r.pageTitle, thumbnail: ogImage() } };
      return { url: r.source || r.url, page: r.page || pageUrl(), mode: "video", quality: opts.quality, container: opts.container,
        category: opts.category, remember: opts.remember, alwaysBest: opts.alwaysBest, ask: opts.ask,
        meta: { title: genericTitle(r.title) ? (r.pageTitle || r.title) : r.title, page_title: r.pageTitle, thumbnail: r.thumbnail || ogImage(), id: r.id,
          duration: r.duration, uploader: r.uploader, uploader_id: r.uploader_id, channel: r.channel, description: r.description, tags: r.tags,
          social: r.social, page_url: r.page },
        entries: r.kind === "playlist" ? r.entries : undefined };
    }
    function flash(text) { lbl.textContent = text; pill.classList.add("ok"); setTimeout(() => { lbl.textContent = labelFor(target); pill.classList.remove("ok"); if (!overUi && mode !== "always") hide(); }, 2600); }
    const NO_POST = { code: "nopost", error: "Não identifiquei de qual post é este vídeo. Abra o post (clique na data ou no horário dele) e tente de novo." };
    // A análise responde em partes ("pending") para a conexão com a extensão não cair em vídeos lentos (ex.: o 1º
    // acesso a um vídeo do YouTube); aqui ela é perguntada de novo até chegar.
    async function analyze() {
      const msg = probeMsg();
      if (FEED && !msg.post) return NO_POST;     // num feed, nunca baixar "algum vídeo da aba"
      const quick = await ytQuick(target).catch(() => null);
      if (quick) {   // YouTube: painel na hora com os dados do player (sem esperar o yt-dlp)
        const r = await send({ ...msg, quick });
        if (r && (r.ok || ["offline", "unpaired"].includes(r.code))) return r;
      }
      const t0 = Date.now();
      let res = await send(msg), lost = 0;
      while ((!res && lost++ < 2) || (res && res.code === "pending" && Date.now() - t0 < 4 * 60 * 1000)) {
        const sub = panel.querySelector(".head .t span");
        if (sub) sub.textContent = "O primeiro acesso a este vídeo demora um pouco mais…";
        if (!res) await new Promise((r) => setTimeout(r, 600));
        res = await send(msg);
      }
      if (res && res.code === "pending") return { ok: false, error: "A análise está demorando demais. Tente de novo em instantes." };
      return res || { error: "O Vortex não respondeu." };
    }
    // pré-análise: com o mouse parado sobre um vídeo (fora dos feeds), o Vortex já começa a analisar
    const prefetched = new Set();
    let prefetchT = 0;
    function prefetchSoon(t) {
      clearTimeout(prefetchT);
      if (!t || t.tagName !== "VIDEO" || FEED || NET || YT) return;   // YouTube: o painel já abre na hora
      prefetchT = setTimeout(() => {
        if (target !== t || panelOpen) return;
        const key = pageUrl() + "|" + location.href;
        if (prefetched.has(key)) return;
        prefetched.add(key);
        send({ ...probeMsg(), prefetch: true });
      }, 700);
    }

    go.addEventListener("click", async (e) => {
      e.preventDefault(); e.stopPropagation();
      if (panelOpen) { closeAll(); return; }
      menuOpen = false; menu.style.display = "none";
      if (await pageOld()) return showUpdated();
      if (await useSocial(target) && (await socialSave(target)) !== false) return;
      const p = await send({ type: "prefs" });
      if (p && p.ok && p.social) social = { ...social, ...p.social };
      if (p && p.ok) hasFfmpeg = p.ffmpeg !== false;
      if (p && p.ok && p.ask === false) return quickVideo(p);   // sem perguntas: com as escolhas lembradas
      openPanel(p);
    });

    // Analisa primeiro (para achar o vídeo certo) e envia com as escolhas lembradas.
    async function quickVideo(p) {
      lbl.textContent = "Analisando…";
      const r = await analyze();
      if (!r || !r.ok) { lbl.textContent = labelFor(target); return openPanel(p || await send({ type: "prefs" }), r); }
      const c = r.choice || {};
      const res = await send({ type: "add", payload: payloadFrom(r, { quality: c.always_best ? "best" : (c.quality || "best"), container: c.container || "mp4" }) });
      return flash(res && res.ok ? "Enviado ✓" : "Falhou");
    }

    /* ---------------------------------------------------- redes sociais: Salvar imagem, lote com prévia, Alt+S */
    // Imagens, stories e vídeos de carrossel do Instagram vão direto (mídia original); os demais vídeos seguem o painel.
    async function useSocial(t) {
      if (!t || !NET) return false;
      if (kindOf(t) === "image") return true;
      if (NET !== "instagram") return false;
      if (igStoryRef()) return true;
      return !!postUrlFor(t);   // vídeos do Instagram: pela API da página (o yt-dlp fica de reserva)
    }
    const igProblem = (why) => `Não consegui ler as mídias ${igStoryRef() ? "deste story" : "deste post"}. `
      + (NET === "instagram" ? (igStoryRef() ? "Recarregue a página (F5) e abra o story de novo — depois de atualizar o Vortex, a aba precisa ser recarregada uma vez para o botão enxergar os stories. Se continuar, abra o story numa aba própria (clique na data dele)."
        : "Abra o post ou o story numa aba própria (clique na data dele) e tente de novo.") : "Abra o post e tente de novo.")
      + (why ? `\nDiagnóstico: ${why}` : "");
    function sendItems(r, items, extra = {}) {
      const batch = items.map(({ key, type, via, url, thumb, ext, index, total, done, force, quality, container, preinfo, duration }) =>
        ({ key, type, via, url, thumb, ext, index, total, force: !!(force || done), quality, container, preinfo, duration }));
      return send({ type: "add", payload: { mode: "batch", url: r.post.url || location.href, page: location.href,
        post: { ...r.post, pageTitle: document.title }, batch, ...extra } });
    }
    function flashResult(res) {
      if (!res || res.ok === false || res.error) return flash(res && res.code === "offline" ? "Vortex fechado" : res && res.code === "unpaired" ? "Conecte o Vortex" : "Falhou");
      if (res.duplicate) return flash("Já baixada ✓");
      const n = res.count || (res.ids || []).length;
      const k = res.skipped || 0;
      flash(k ? `${n} enviada${n === 1 ? "" : "s"} · ${k} já baixada${k === 1 ? "" : "s"}` : n > 1 ? `${n} enviadas ✓` : "Enviado ✓");
    }
    async function socialSave(t) {
      const mine = t;
      lbl.textContent = "Buscando…";
      let r = null, why = "";
      try { r = await collectPost(t); } catch (e) { r = null; why = e.diag || e.message || ""; }
      if ((!r || !r.items.length) && kindOf(t) === "image") {
        const own = mediaItem(t, postUrlFor(t));
        if (own) r = { post: genericMeta(null, postUrlFor(t) || location.href), items: numbered([own]), current: 0 };
      }
      if (target === mine) lbl.textContent = labelFor(target);
      if ((!r || !r.items.length) && kindOf(t) === "video" && !igStoryRef()) return false;   // vídeo: segue pelo caminho de sempre
      if (!r || !r.items.length) return openLot(null, igProblem(why));
      const it = r.current >= 0 ? r.items[r.current] : r.items.length === 1 ? r.items[0] : null;
      if (!it) return openLot(r);                    // não deu para saber qual delas: escolha na prévia
      if (it.type === "video" && NET === "instagram") return igVideo(r, it, mine);
      const res = await sendItems(r, [it]);
      if (target === mine) flashResult(res);
    }
    /* Vídeo do Instagram: o painel de sempre (qualidade, formato, pasta), montado na hora com as versões do vídeo e o
       manifesto DASH lidos da página — inclusive a qualidade mais alta, que o Instagram entrega com vídeo e áudio
       separados (o Vortex baixa os dois e junta). Se os links expirarem na fila, o Vortex lê de novo pelo link do post. */
    function igPermalink(r, it) {
      if (r.post.kind === "post" && /^https:\/\/www\.instagram\.com\/(p|reel|tv)\/[\w-]+\/$/.test(r.post.url || "")) return r.post.url;
      return it.code ? `https://www.instagram.com/p/${it.code}/` : "";
    }
    function igQuick(r, it) {
      const f = [];
      for (const v of (it.dash && it.dash.video) || []) f.push({ w: v.w, h: v.h, fps: v.fps, tbr: v.tbr, size: v.size, video: true });
      for (const a of (it.dash && it.dash.audio) || []) f.push({ tbr: a.tbr, size: a.size, audio: true });
      for (const v of it.versions || []) f.push({ w: v.w, h: v.h, video: true, audio: true });
      if (!f.length && it.w && it.h) f.push({ w: it.w, h: it.h, video: true, audio: true });
      const who = r.post.author ? `@${String(r.post.author).replace(/^@/, "")}` : "";
      const text = r.post.kind === "post" ? String(r.post.text || "").split("\n")[0].trim().slice(0, 140) : "";
      const kind = { story: "Story", highlight: "Destaque" }[r.post.kind] || "Vídeo";
      return { site: "Instagram", id: it.key, url: igPermalink(r, it), title: text || `${kind}${who ? ` de ${who}` : ""}`,
        uploader: who, thumbnail: it.thumb || "", duration: it.duration || 0, formats: f };
    }
    function igPreinfo(r, it) {
      const formats = [];
      ((it.dash && it.dash.video) || []).forEach((v, i) => formats.push({ format_id: `dash-v${i}`, url: v.url, ext: "mp4", vcodec: v.codecs || "avc1",
        acodec: "none", width: v.w, height: v.h, fps: v.fps || undefined, tbr: v.tbr || undefined }));
      ((it.dash && it.dash.audio) || []).forEach((a, i) => formats.push({ format_id: `dash-a${i}`, url: a.url, ext: "m4a", vcodec: "none",
        acodec: a.codecs || "mp4a.40.2", abr: a.tbr || undefined, tbr: a.tbr || undefined }));
      ((it.versions || []).length ? it.versions : [{ url: it.url, w: it.w, h: it.h }]).forEach((v, i) => formats.push({ format_id: `prog-${i}`,
        url: v.url, ext: "mp4", vcodec: "avc1", acodec: "mp4a.40.2", width: v.w || undefined, height: v.h || undefined }));
      return { formats, site: "Instagram", index: r.post.kind === "post" && it.total > 1 ? it.index : 0 };
    }
    const igAsVideo = (r, it, quality, container) => ({ ...it, via: "video", url: igPermalink(r, it) || r.post.url, quality, container,
      preinfo: igPreinfo(r, it) });
    // A versão com áudio embutido vai direto (motor HTTP, várias conexões); qualidade maior que ela (manifesto DASH),
    // só áudio ou outro formato vão pelo motor de vídeo, que baixa e junta vídeo e áudio.
    const shortSide = (v) => Math.min(v.w || v.h || 0, v.h || v.w || 0);
    function igItemFor(r, it, quality, container) {
      const vs = it.versions || [], dash = hasFfmpeg ? (it.dash && it.dash.video) || [] : [];
      if (!vs.length && !dash.length) return it;   // mídia lida da tela (sem os dados do Instagram): como está
      if (quality !== "audio" && (container || "mp4") === "mp4") {
        const pick = quality === "best" ? vs[0] : vs.find((v) => String(shortSide(v)) === String(quality));
        const better = pick && dash.some((d) => shortSide(d) > shortSide(pick) && (quality === "best" || shortSide(d) <= Number(quality)));
        if (pick && !better) return { ...it, via: "http", url: pick.url };
      }
      return igAsVideo(r, it, quality, container);
    }
    async function igVideo(r, it, mine) {
      const quick = igQuick(r, it);
      const usable = quick.url && quick.formats.some((f) => f.video && f.h);   // mídia lida só da tela: direto, como antes
      const res = usable ? await send({ ...probeMsg(), quick }) : null;
      if (!res || !res.ok) {
        if (res && ["offline", "unpaired"].includes(res.code)) { closeAll(); panelOpen = true; panel.style.display = "flex"; return renderError(res); }
        const out = await sendItems(r, [it]);   // sem o painel: a melhor versão direta, como antes
        if (target === mine) flashResult(out);
        return;
      }
      res.ig = { r, it };
      const c = res.choice || {};
      if (c.ask === false || c.always_best) {   // sem perguntas: a melhor (ou o que o perfil do Instagram em Configurações pedir)
        const viaProfile = !!c.profile && !c.always_best;
        const out = await sendItems(r, [igItemFor(r, it, viaProfile ? c.quality || "best" : "best", viaProfile ? c.container || "mp4" : "mp4")]);
        if (target === mine) flashResult(out);
        return;
      }
      res.diag = igDiagText(it);
      openPanel({ ok: true }, res);
      igMore(r, it, res);
    }
    // o que a página do Instagram entregou (aparece no painel: mostra se existe algo acima do que foi listado)
    function igDiagText(it) {
      const d = (it.dash && it.dash.video) || [], vs = it.versions || [];
      const all = [...d, ...vs].map(shortSide).filter(Boolean);
      return `Página: ${vs.length} arquivo${vs.length === 1 ? "" : "s"} + ${d.length} trilha${d.length === 1 ? "" : "s"} DASH${all.length ? `, até ${Math.max(...all)}p` : ""}`;
    }
    /* Com o painel já aberto, a análise completa do post (a das versões antigas, pelo motor de vídeo) roda por trás;
       o que ela achar a mais entra na lista. Essas qualidades são baixadas pelo motor de vídeo, pelo link do post. */
    async function igMore(r, it, res) {
      const url = igPermalink(r, it);
      if (!url) return;
      const live = () => state && state.res === res && panelOpen;
      res.more = "Buscando mais qualidades…";
      if (live()) render();
      const msg = { ...probeMsg(), post: url, feed: true };
      const t0 = Date.now();
      let a = await send(msg);
      while (a && a.code === "pending" && Date.now() - t0 < 120000 && live()) a = await send(msg);
      if (!live()) return;
      const num = (qs) => (qs || []).filter((q) => q.id !== "best" && q.id !== "audio");
      if (!a || !a.ok || a.kind !== "video") { res.more = `Análise completa: ${a && a.error ? String(a.error).slice(0, 90) : "sem resposta"}`; return render(); }
      const have = new Set(res.qualities.map((q) => q.id));
      const extra = num(a.qualities).filter((q) => !have.has(q.id)).map((q) => ({ ...q, engine: true }));
      if (!extra.length) { res.more = `Análise completa: nada além disso (até ${Math.max(0, ...num(a.qualities).map((q) => Number(q.id) || 0))}p)`; return render(); }
      const nums = [...num(res.qualities), ...extra].sort((x, y) => Number(y.id) - Number(x.id));
      res.qualities = [{ ...nums[0], id: "best", label: "Melhor disponível" }, ...nums, ...res.qualities.filter((q) => q.id === "audio")];
      res.more = `Análise completa achou mais: ${extra.map((q) => q.label).join(", ")}`;
      render();
    }
    allB.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); if (lotOpen) return closeAll(); openLot(); });

    function placeLot() {
      const w = Math.min(620, innerWidth - 24);
      lotEl.style.width = `${w}px`;
      const h = lotEl.offsetHeight || 420;
      lotEl.style.left = `${Math.round((innerWidth - w) / 2)}px`;
      lotEl.style.top = `${Math.max(12, Math.round((innerHeight - h) / 2))}px`;
    }
    async function openLot(known, problem) {
      const mine = target;
      closeAll(); panelOpen = true; lotOpen = true; lotEl.style.display = "flex";
      if (problem) {
        lotEl.innerHTML = `<div class="head"><div class="t"><b>Mídias do post</b></div><button class="x" data-x aria-label="Fechar">×</button></div><div class="err">${esc(problem).replace(/\n/g, '<br><span class="diag">')}${/\n/.test(problem) ? "</span>" : ""}</div>`;
        return placeLot();
      }
      lotEl.innerHTML = `<div class="head"><div class="t"><b>Lendo o post…</b><span>Buscando todas as mídias</span></div><button class="x" data-x aria-label="Fechar">×</button></div>
        <div class="skel" style="width:90%"></div><div class="skel" style="width:70%"></div><div class="skel" style="width:80%"></div>`;
      placeLot();
      let r = known, why = "";
      if (!r) { try { r = await collectPost(mine); } catch (e) { r = null; why = e.diag || e.message || ""; } }
      if (!lotOpen) return;
      if (!r || !r.items.length) return openLot(null, igProblem(why));
      const chk = await send({ type: "check", keys: r.items.map((i) => i.key) });
      if (!lotOpen) return;
      const done = new Set((chk && chk.done) || []);
      const skip = !chk || chk.skip !== false;
      r.items.forEach((it) => { it.done = done.has(it.key); it.sel = !(it.done && skip); });
      lot = { r, filter: "all" };
      renderLot();
    }
    const tileHtml = (it) => `<button class="tile ${it.sel ? "on" : ""}" type="button" data-i="${it.index - 1}" aria-pressed="${it.sel}" aria-label="${it.type === "video" ? "Vídeo" : "Imagem"} ${it.index} de ${it.total}${it.done ? ", já baixada" : ""}">
        ${it.thumb ? `<img src="${esc(it.thumb)}" alt="" loading="lazy" draggable="false">` : `<span class="ph">${it.type === "video" ? "▶" : "▢"}</span>`}
        <span class="ck"></span><span class="num">${it.index}</span>
        ${it.type === "video" ? `<span class="badge">▶ ${it.duration ? fmtDur(it.duration) : "Vídeo"}</span>` : ""}
        ${it.w && it.h ? `<span class="res">${it.w}×${it.h}</span>` : ""}
        ${it.done ? `<span class="dn">Já baixada</span>` : ""}</button>`;
    function renderLot() {
      if (!lot) return;
      const { r, filter } = lot;
      const nImg = r.items.filter((i) => i.type === "image").length, nVid = r.items.length - nImg;
      const shown = r.items.filter((it) => filter === "all" || it.type === filter);
      const sel = r.items.filter((i) => i.sel);
      const kind = { story: "Story", highlight: "Destaque" }[r.post.kind] || (r.items.length > 1 && NET === "instagram" ? "Carrossel" : "Post");
      const counts = [nImg && `${nImg} ${nImg === 1 ? "imagem" : "imagens"}`, nVid && `${nVid} ${nVid === 1 ? "vídeo" : "vídeos"}`].filter(Boolean).join(" e ");
      const who = r.post.author ? `@${String(r.post.author).replace(/^@/, "")}` : (r.post.authorName || NET_NAME || "Post");
      const where = NET_NAME ? `Salva em ${NET_NAME} › ${[nImg && "Imagens", nVid && "Vídeos"].filter(Boolean).join(" e ")}` : "";
      lotEl.innerHTML = `<div class="head"><div class="t"><b>${esc(who)}</b><span>${esc(`${kind} · ${counts}`)}</span></div><button class="x" data-x aria-label="Fechar">×</button></div>
        ${r.post.text && r.post.kind === "post" ? `<div class="cap">${esc(r.post.text.slice(0, 220))}</div>` : ""}
        ${r.partial && NET === "instagram" ? `<div class="warn">O Instagram não entregou a lista completa; aqui está a mídia que está na tela.<span class="diag">Diagnóstico: ${esc(r.partial)}</span></div>` : ""}
        ${r.partial && NET === "x" ? `<div class="warn">O X ainda não entregou todas as mídias deste post. Passe pelas fotos do carrossel (ou abra o post) e clique no lote de novo.<span class="diag">${esc(r.partial)}</span></div>` : ""}
        ${NET === "x" && r.post.kind === "post" ? `<button class="lnk wide" type="button" data-pagelot>Baixar em lote as mídias desta página (perfil, linha do tempo, busca…) →</button>` : ""}
        <div class="bar"><div class="chips">${(nImg && nVid ? [["all", "Tudo"], ["image", `Imagens · ${nImg}`], ["video", `Vídeos · ${nVid}`]] : [])
          .map(([k, l]) => `<button class="chip ${k === filter ? "on" : ""}" type="button" data-f="${k}">${l}</button>`).join("")}</div>
          <button class="lnk" type="button" data-all>${shown.length && shown.every((i) => i.sel) ? "Desmarcar todas" : "Marcar todas"}</button></div>
        <div class="grid" role="group" aria-label="Mídias">${shown.map(tileHtml).join("")}</div>
        <div class="foot"><span class="muted">${esc(where)}</span><button class="go" type="button" data-go ${sel.length ? "" : "disabled"}>${sel.length ? `Baixar ${sel.length}` : "Nada selecionado"}</button></div>`;
      placeLot();
    }
    lotEl.addEventListener("click", async (e) => {
      const b = e.target.closest("button"); if (!b) return;
      e.stopPropagation();
      if (b.hasAttribute("data-x")) return closeAll();
      if (b.hasAttribute("data-pagelot")) return openPageLot();
      if (!lot) return;
      if (lot.page) return pageLotClick(b);
      if (b.dataset.i !== undefined) { const it = lot.r.items[Number(b.dataset.i)]; if (it) it.sel = !it.sel; return renderLot(); }
      if (b.dataset.f) { lot.filter = b.dataset.f; return renderLot(); }
      if (b.hasAttribute("data-all")) {
        const shown = lot.r.items.filter((it) => lot.filter === "all" || it.type === lot.filter);
        const on = !shown.every((i) => i.sel);
        shown.forEach((i) => (i.sel = on));
        return renderLot();
      }
      if (b.hasAttribute("data-go")) {
        // vídeos do Instagram no lote: na qualidade mais alta (vídeo e áudio do manifesto, juntados pelo Vortex)
        const picked = lot.r.items.filter((i) => i.sel).map((i) => (NET === "instagram" && i.type === "video" ? igItemFor(lot.r, i, "best", "mp4") : i));
        if (!picked.length) return;
        b.textContent = "Enviando…"; b.disabled = true;
        const res = await sendItems(lot.r, picked);
        closeAll(); flashResult(res);
      }
    });

    /* ---------- X: lote da página. Várias postagens de uma vez: as mídias que o próprio X carregou nesta aba (guardadas
       pelo xpage.js: fotos originais e o MP4 de maior qualidade) mais as que estão na tela. A lista cresce enquanto a
       página rola; "Rolar e carregar" rola sozinho até o fim. Envia agrupado por post (nome "@autor - texto (1 de 3)"). */
    const X_PROFILE = /^\/([A-Za-z0-9_]{1,15})(?:\/(media|with_replies|highlights|articles|likes|superfollows))?\/?$/;
    const X_NOT_USER = /^(home|explore|search|notifications|messages|i|settings|compose|login|logout|signup|tos|privacy|jobs|premium|lists|communities|bookmarks|hashtag)$/i;
    function xProfile() {
      const m = X_PROFILE.exec(location.pathname);
      return m && !X_NOT_USER.test(m[1]) ? { user: m[1], likes: m[2] === "likes" } : null;
    }
    function xPageKey() {
      const p = location.pathname.replace(/\/+$/, "") || "/";
      let m;
      if ((m = /^\/([A-Za-z0-9_]{1,15})\/status\/(\d+)/.exec(p))) return `status:${m[2]}`;
      if ((m = /^\/i\/lists\/(\d+)/.exec(p))) return `list:${m[1]}`;
      if (/^\/i\/bookmarks/.test(p)) return "bookmarks";
      if (/^\/(home|search|explore|notifications)\b/.test(p)) return p.split("/")[1];
      if ((m = /^\/([A-Za-z0-9_]{1,15})(?:\/(media|with_replies|highlights|articles|likes|superfollows))?$/.exec(p))) return `user:${m[1].toLowerCase()}${m[2] === "likes" ? ":likes" : ""}`;
      return p;
    }
    const xTime = (id) => { try { return Number(BigInt(id) >> 22n) + 1288834974657; } catch { return 0; } };
    const strip = ({ el, ...rest }) => rest;
    // um post guardado pelo xpage.js → as mídias no formato do lote (mesmas chaves do botão: o "Já baixada" vale nos dois)
    const xFromData = (p) => ({ ...xItemsFromData(p), t: xTime(p.id) || p.t });   // ordem pelo número do post (mais novo primeiro)
    // os posts que estão na tela agora (também no Firefox, que não guarda os dados da página)
    function xFromDom() {
      const out = [], key = xPageKey();
      for (const art of document.querySelectorAll('article[data-testid="tweet"]')) {
        if (art.closest('[data-testid="placementTracking"]')) continue;        // anúncio
        const link = [...art.querySelectorAll('a[href*="/status/"]')].find((a) => a.querySelector("time") && !a.closest('div[role="link"]'));
        if (!link) continue;
        let url = ""; try { url = FEED.clean(new URL(link.getAttribute("href"), location.origin).href); } catch { /* */ }
        if (!url) continue;
        const r = xPost(art, url);
        if (r.items.length) out.push({ post: r.post, items: r.items.map(strip), t: xTime(r.post.id), page: key, dom: true });
      }
      return out;
    }
    async function openPageLot() {
      closeAll(); panelOpen = true; lotOpen = true; lotEl.style.display = "flex";
      const prof = xProfile();
      lot = { page: true, filter: "all", scope: prof && !prof.likes ? "owner" : "page", prof, key: xPageKey(), posts: new Map(), sel: new Map(),
        done: new Set(), skip: true, auto: null, timer: 0, end: false };
      lotEl.innerHTML = `<div class="head"><div class="t"><b>Lendo as mídias da página…</b><span>Posts que o X já carregou nesta aba</span></div><button class="x" data-x aria-label="Fechar">×</button></div>
        <div class="skel" style="width:90%"></div><div class="skel" style="width:70%"></div><div class="skel" style="width:80%"></div>`;
      placeLot();
      await pageLotRefresh();
      if (lot && lot.page) lot.timer = setInterval(pageLotRefresh, 1500);
    }
    function stopPageLot() {
      if (!lot) return;
      clearInterval(lot.timer); lot.timer = 0;
      if (lot.auto) { clearInterval(lot.auto.iv); lot.auto = null; }
    }
    let refreshing = false;
    async function pageLotRefresh() {
      if (!lotOpen || !lot || !lot.page || refreshing) return;
      refreshing = true;
      try {
        const cur = lot, raw = await send({ type: "x-data" });
        if (lot !== cur) return;
        let data = null; try { data = raw ? JSON.parse(raw) : null; } catch { data = null; }
        const put = (r) => { const old = cur.posts.get(r.post.id); if (!old || (old.dom && !r.dom)) cur.posts.set(r.post.id, r); };
        for (const p of (data && data.posts) || []) if (p && p.id && Array.isArray(p.media)) put(xFromData(p));
        for (const r of xFromDom()) put(r);
        cur.key = xPageKey();
        // mídias novas: já baixadas começam desmarcadas (como no lote do post)
        const fresh = [...cur.posts.values()].flatMap((r) => r.items).filter((it) => !cur.sel.has(it.key));
        for (let i = 0; i < fresh.length; i += 400) {
          const part = fresh.slice(i, i + 400);
          const chk = await send({ type: "check", keys: part.map((it) => it.key) });
          if (lot !== cur) return;
          if (chk) { cur.skip = chk.skip !== false; for (const k of chk.done || []) cur.done.add(k); }
          for (const it of part) cur.sel.set(it.key, !(cur.done.has(it.key) && cur.skip));
        }
        renderPageLot();
      } finally { refreshing = false; }
    }
    function pageLotView() {
      const { prof, scope, filter, key } = lot;
      const posts = [...lot.posts.values()].filter((r) => (scope === "owner" && prof
        ? String(r.post.author || "").toLowerCase() === prof.user.toLowerCase()
        : r.page === key || r.dom)).sort((a, b) => b.t - a.t);
      const all = posts.flatMap((r) => r.items.map((it) => ({ it, r })));
      const shown = all.filter(({ it }) => filter === "all" || it.type === filter);
      return { posts, all, shown };
    }
    const pageTile = (it, r, n) => `<button class="tile ${lot.sel.get(it.key) ? "on" : ""}" type="button" data-k="${esc(it.key)}" aria-pressed="${!!lot.sel.get(it.key)}"
        title="${esc(`@${r.post.author || ""}${r.post.text ? ` · ${r.post.text.slice(0, 120)}` : ""}`)}" aria-label="${it.type === "video" ? "Vídeo" : "Imagem"} ${n} de @${esc(r.post.author || "")}${lot.done.has(it.key) ? ", já baixada" : ""}">
        ${it.thumb ? `<img src="${esc(it.thumb)}" alt="" loading="lazy" draggable="false">` : `<span class="ph">${it.type === "video" ? "▶" : "▢"}</span>`}
        <span class="ck"></span><span class="num">${n}</span>
        ${it.type === "video" ? `<span class="badge">${it.gif ? "GIF" : `▶ ${it.duration ? fmtDur(it.duration) : "Vídeo"}`}</span>` : ""}
        ${lot.done.has(it.key) ? `<span class="dn">Já baixada</span>` : ""}</button>`;
    function renderPageLot() {
      if (!lot || !lot.page) return;
      const { posts, all, shown } = pageLotView();
      const nImg = all.filter(({ it }) => it.type === "image").length, nVid = all.length - nImg;
      const sel = all.filter(({ it }) => lot.sel.get(it.key));
      const counts = [nImg && `${nImg} ${nImg === 1 ? "imagem" : "imagens"}`, nVid && `${nVid} ${nVid === 1 ? "vídeo" : "vídeos"}`].filter(Boolean).join(" e ") || "nenhuma mídia ainda";
      const who = lot.scope === "owner" && lot.prof ? `@${lot.prof.user}` : "Esta página";
      const auto = lot.auto ? `Carregando… ${posts.length} posts` : lot.end ? "Chegou ao fim da página" : "Role a página para carregar mais: a lista cresce sozinha.";
      const frame = lotEl.querySelector(".grid[data-page]");
      if (!frame) {
        lotEl.innerHTML = `<div class="head"><div class="t"><b data-who></b><span data-sub></span></div><button class="x" data-x aria-label="Fechar">×</button></div>
          <div class="note-row"><span data-auto></span><button class="lnk" type="button" data-scroll></button></div>
          <div class="bar"><div class="chips" data-chips></div><button class="lnk" type="button" data-all></button></div>
          <div class="grid" data-page role="group" aria-label="Mídias"></div>
          <div class="foot"><span class="muted">Salva em X › Imagens e Vídeos · nomes “@autor - texto (1 de 3)”</span><button class="go" type="button" data-go></button></div>`;
      }
      const $ = (q) => lotEl.querySelector(q);
      $("[data-who]").textContent = who;
      $("[data-sub]").textContent = `${posts.length} ${posts.length === 1 ? "post" : "posts"} · ${counts}`;
      $("[data-auto]").textContent = auto;
      $("[data-scroll]").textContent = lot.auto ? "Parar" : "Rolar e carregar tudo";
      const scopeChips = lot.prof && !lot.prof.likes ? [["s:owner", `Só de @${lot.prof.user}`, lot.scope === "owner"], ["s:page", "Tudo nesta página", lot.scope === "page"]] : [];
      const typeChips = nImg && nVid ? [["f:all", "Tudo", lot.filter === "all"], ["f:image", `Imagens · ${nImg}`, lot.filter === "image"], ["f:video", `Vídeos · ${nVid}`, lot.filter === "video"]] : [];
      const chip = ([k, l, on]) => `<button class="chip ${on ? "on" : ""}" type="button" data-c="${k}">${esc(l)}</button>`;
      const chipHtml = scopeChips.map(chip).join("") + (scopeChips.length && typeChips.length ? `<span class="chip-sep" aria-hidden="true"></span>` : "") + typeChips.map(chip).join("");
      if ($("[data-chips]").innerHTML !== chipHtml) $("[data-chips]").innerHTML = chipHtml;
      $("[data-all]").textContent = shown.length && shown.every(({ it }) => lot.sel.get(it.key)) ? "Desmarcar todas" : "Marcar todas";
      const go = $("[data-go]");
      go.disabled = !sel.length; go.textContent = sel.length ? `Baixar ${sel.length}` : "Nada selecionado";
      // grade: só acrescenta/reordena o que mudou (as miniaturas não recarregam e a rolagem não volta ao topo)
      const grid = $("[data-page]"), have = new Map([...grid.children].map((el) => [el.dataset.k, el]));
      shown.forEach(({ it, r }, i) => {
        let el = have.get(it.key);
        const state = `${lot.sel.get(it.key) ? 1 : 0}${lot.done.has(it.key) ? 1 : 0}${i + 1}`;
        if (!el || el.dataset.s !== state) {
          const tmp = document.createElement("div"); tmp.innerHTML = pageTile(it, r, i + 1);
          const fresh = tmp.firstElementChild; fresh.dataset.s = state;
          if (el) { const img = el.querySelector("img"), nimg = fresh.querySelector("img"); if (img && nimg) nimg.replaceWith(img); el.replaceWith(fresh); }
          el = fresh;
        }
        have.delete(it.key);
        if (grid.children[i] !== el) grid.insertBefore(el, grid.children[i] || null);
      });
      for (const el of have.values()) el.remove();
      if (!shown.length && !grid.querySelector(".empty")) grid.insertAdjacentHTML("beforeend", `<div class="empty">${lot.posts.size ? "Nada neste filtro." : "Nenhuma mídia carregada ainda. Role a página (ou use “Rolar e carregar tudo”); se a aba já estava aberta antes de atualizar a extensão, recarregue com F5."}</div>`);
      else if (shown.length) grid.querySelector(".empty")?.remove();
      placeLot();
    }
    function autoScroll(on) {
      if (!lot || !lot.page) return;
      if (lot.auto) { clearInterval(lot.auto.iv); lot.auto = null; }
      if (on) {
        lot.end = false;
        const a = { idle: 0, n: lot.posts.size, h: document.documentElement.scrollHeight, started: Date.now() };
        a.iv = setInterval(() => {
          if (!lotOpen || !lot || lot.auto !== a) return clearInterval(a.iv);
          window.scrollBy(0, Math.round(innerHeight * 0.9));
          const n = lot.posts.size, h = document.documentElement.scrollHeight;
          a.idle = n === a.n && h === a.h ? a.idle + 1 : 0; a.n = n; a.h = h;
          // fim: nada novo e a página parou de crescer por ~6 s (ou 20 min rolando)
          if (a.idle >= 6 || Date.now() - a.started > 20 * 60e3) { clearInterval(a.iv); lot.auto = null; lot.end = true; renderPageLot(); }
        }, 1000);
        lot.auto = a;
      }
      renderPageLot();
    }
    async function pageLotClick(b) {
      if (b.dataset.k !== undefined) {
        lot.sel.set(b.dataset.k, !lot.sel.get(b.dataset.k));
        return renderPageLot();
      }
      if (b.dataset.c) {
        const [kind, v] = b.dataset.c.split(":");
        if (kind === "s") lot.scope = v; else lot.filter = v;
        lotEl.querySelector(".grid[data-page]").scrollTop = 0;
        return renderPageLot();
      }
      if (b.hasAttribute("data-scroll")) return autoScroll(!lot.auto);
      if (b.hasAttribute("data-all")) {
        const { shown } = pageLotView();
        const on = !shown.every(({ it }) => lot.sel.get(it.key));
        for (const { it } of shown) lot.sel.set(it.key, on);
        return renderPageLot();
      }
      if (b.hasAttribute("data-go")) {
        const { shown } = pageLotView();
        const groups = new Map();
        for (const { it, r } of shown) {
          if (!lot.sel.get(it.key)) continue;
          if (!groups.has(r.post.id)) groups.set(r.post.id, { post: { ...r.post, pageTitle: document.title }, batch: [] });
          const { key, type, via, url, thumb, ext, index, total, duration } = it;
          groups.get(r.post.id).batch.push({ key, type, via, url, thumb, ext, index, total, duration, force: lot.done.has(key) });
        }
        if (!groups.size) return;
        stopPageLot();
        b.textContent = "Enviando…"; b.disabled = true;
        const list = [...groups.values()];
        const res = await send({ type: "add", payload: { mode: "batch", url: location.href, page: location.href, groups: list,
          post: { url: location.href, author: lot.scope === "owner" && lot.prof ? lot.prof.user : "", kind: "page" } } });
        pageLotDone(res, list.length);
      }
    }
    // o resultado aparece no próprio painel (aberto pelo ícone da extensão, pode não haver botão na tela)
    function pageLotDone(res, nPosts) {
      if (!lotOpen || !lot) return;
      const ok = res && res.ok !== false && !res.error;
      const n = ok ? res.count || (res.ids || []).length : 0, k = ok ? res.skipped || 0 : 0;
      const title = !ok ? (res && res.code === "offline" ? "O Vortex está fechado" : res && res.code === "unpaired" ? "Conecte a extensão ao Vortex" : "Não foi possível enviar")
        : n ? `${n} ${n === 1 ? "mídia enviada" : "mídias enviadas"} ao Vortex ✓` : "Tudo já estava baixado ✓";
      const sub = !ok ? (res && res.error) || "Abra o Vortex e tente de novo." : `${nPosts} ${nPosts === 1 ? "post" : "posts"}${k ? ` · ${k} já ${k === 1 ? "baixada" : "baixadas"}` : ""}`;
      lotEl.innerHTML = `<div class="head"><div class="t"><b>${esc(title)}</b><span>${esc(sub)}</span></div><button class="x" data-x aria-label="Fechar">×</button></div>`;
      placeLot();
      const cur = lot;
      if (ok) setTimeout(() => { if (lot === cur) closeAll(); }, 2600);
    }
    // pedido do ícone da extensão (popup): abre o lote da página
    if (NET === "x" && IS_TOP) {
      try {
        chrome.runtime.onMessage.addListener((msg, sender, reply) => {
          if (!alive() || !msg || msg.type !== "vortex-page-lot") return;
          openPageLot(); reply({ ok: true });
        });
      } catch { /* extensão recarregada */ }
    }

    // Alt+S: salva a mídia que está sob o mouse (imagem ou vídeo), sem clicar no botão
    function mediaAt(x, y) {
      if (x < 0) return null;
      const vids = allVideos.length ? visibleVideos().filter((v) => inside(v.getBoundingClientRect(), x, y)) : [];
      return vids[vids.length - 1] || imageAt(x, y, true);
    }
    document.addEventListener("keydown", async (e) => {
      if (e.code !== "KeyS" || !e.altKey || e.ctrlKey || e.metaKey || social.shortcut === false) return;
      const el = e.composedPath()[0] || e.target;
      if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName || ""))) return;
      if (e.shiftKey) {   // Alt+Shift+S no X: lote das mídias da página
        if (NET !== "x" || !IS_TOP) return;
        e.preventDefault(); e.stopPropagation();
        return lotOpen && lot && lot.page ? closeAll() : openPageLot();
      }
      const t = mediaAt(px, py);
      if (!t) {   // nada sob o mouse: o áudio que está tocando (sites de música)
        if (!NowPlaying.active()) return;
        e.preventDefault(); e.stopPropagation();
        return NowPlaying.save();
      }
      e.preventDefault(); e.stopPropagation();
      closeAll(); show(t);
      if (await pageOld()) return showUpdated();
      if (await useSocial(t) && (await socialSave(t)) !== false) return;
      quickVideo();
    }, LC);

    async function openPanel(p, known) {
      panelOpen = true; panel.style.display = "flex";
      if (p && !p.ok) return renderError(p);
      if (known && !known.ok) return renderError(known);
      panel.innerHTML = `<div class="head"><div class="t"><b>Analisando o vídeo…</b><span>Buscando as qualidades disponíveis</span></div><button class="x" data-x aria-label="Fechar">×</button></div>
        <div class="skel" style="width:90%"></div><div class="skel" style="width:70%"></div><div class="skel" style="width:80%"></div>`;
      place();
      const res = known || await analyze();
      if (!panelOpen) return;
      if (!res || !res.ok) return renderError(res || { error: "O Vortex não respondeu." });
      const c = res.choice || {};
      const ids = (res.qualities || []).map((q) => q.id);
      state = { res, quality: c.always_best ? "best" : ids.includes(c.quality) ? c.quality : (ids[0] || "best"),
        container: c.container && !["mp3", "m4a", "opus"].includes(c.container) ? c.container : "mp4",
        audio: ["mp3", "m4a", "opus"].includes(c.container) ? c.container : "mp3", category: res.ig ? "" : c.category || "", remember: c.remember !== false, always: !!c.always_best };   // Instagram: Automático = pasta da rede
      render();
    }

    function renderError(res) {
      const unpaired = res.code === "unpaired", offline = res.code === "offline", nopost = res.code === "nopost";
      const title = unpaired ? "Conecte a extensão ao Vortex" : offline ? "O Vortex está fechado" : nopost ? "Abra o post do vídeo"
        : res.code === "stale" ? "Recarregue esta página" : res.code === "login" ? "Este post pede login"
        : res.code === "cookies" ? "Login do navegador indisponível" : res.code === "botcheck" ? "Verificação do YouTube" : "Vídeo não reconhecido";
      panel.innerHTML = `<div class="head"><div class="t"><b>${title}</b></div><button class="x" data-x aria-label="Fechar">×</button></div>
        <div class="err">${esc(unpaired ? "Clique em Conectar e aprove na janela do Vortex." : offline ? "Abra o Vortex e tente de novo." : res.error || "Não encontrei um vídeo nesta página.")}</div>
        ${unpaired ? `<button class="go" data-pair>Conectar</button>` : res.code === "stale" ? `<button class="go" data-reload>Recarregar página</button>`
          : offline || nopost || ["login", "cookies", "botcheck"].includes(res.code) ? "" : `<div class="muted">Dica: clique no ícone do Vortex na barra do navegador para ver todas as mídias capturadas nesta página.</div>`}`;
      place();
    }

    function render() {
      const { res } = state;
      if (res.kind === "file") {
        panel.innerHTML = `<div class="head"><div class="t"><b>${esc(res.title)}</b><span>${esc([res.site, fmtSize(res.size)].filter(Boolean).join(" · "))}</span></div><button class="x" data-x aria-label="Fechar">×</button></div>
          <div class="muted">Arquivo de mídia direto encontrado na página.</div><button class="go" data-go>Baixar${res.size ? " · " + fmtSize(res.size) : ""}</button>`;
        return place();
      }
      const best = (res.qualities || []).find((q) => q.id === "best");
      const qs = (res.qualities || []).filter((q) => !(best && best.height && q.id === String(best.height)));
      const audio = state.quality === "audio";
      const fmts = audio ? ["mp3", "m4a", "opus"] : ["mp4", "mkv", "webm"];
      const cur = audio ? state.audio : state.container;
      const sel = qs.find((q) => q.id === state.quality) || best;
      const cats = res.categories || [];
      panel.innerHTML = `
        <div class="head"><div class="t"><b>${esc(genericTitle(res.title) ? res.pageTitle || res.title || "Vídeo" : res.title)}</b><span>${esc([res.uploader, res.site, res.kind === "playlist" ? `${res.count} vídeos` : ""].filter(Boolean).join(" · "))}</span></div><button class="x" data-x aria-label="Fechar">×</button></div>
        ${res.duplicate ? `<div class="muted">Você já baixou este vídeo: ${esc(res.duplicate.name || "")}</div>` : ""}
        <div class="sec"><div class="label">QUALIDADE</div>${qs.map((q) => `<button class="opt ${q.id === state.quality ? "on" : ""}" data-q="${esc(q.id)}"><i></i>${esc(q.id === "best" && q.height ? `Melhor · ${q.res || q.height}p` : q.label)}<small>${q.size ? "≈ " + fmtSize(q.size) : ""}</small></button>`).join("")}</div>
        ${res.diag || res.more ? `<div class="diag">${esc([res.diag, res.more].filter(Boolean).join(" · "))}</div>` : ""}
        <div class="sec"><div class="label">FORMATO</div><div class="chips">${fmts.map((f) => `<button class="chip ${f === cur ? "on" : ""}" data-f="${f}">${f.toUpperCase()}</button>`).join("")}</div></div>
        <div class="sec"><div class="label">SALVAR EM</div><select data-cat><option value="">${res.ig ? "Automático (Instagram › Vídeos)" : "Automático"}</option>${cats.map((c) => `<option ${c === state.category ? "selected" : ""}>${esc(c)}</option>`).join("")}</select></div>
        <label class="ck"><input type="checkbox" data-remember ${state.remember ? "checked" : ""}>Lembrar estas escolhas</label>
        <label class="ck"><input type="checkbox" data-always ${state.always ? "checked" : ""}>Sempre a melhor qualidade, sem perguntar</label>
        <button class="go" data-go>${res.kind === "playlist" ? `Baixar ${res.count} vídeos` : `Baixar${sel && sel.size ? " · " + fmtSize(sel.size) : ""}`}</button>`;
      place();
    }

    panel.addEventListener("click", async (e) => {
      const t = e.target.closest("button"); if (!t) return;
      e.stopPropagation();
      if (t.hasAttribute("data-x")) { closeAll(); return; }
      if (t.hasAttribute("data-reload")) { location.reload(); return; }
      if (t.hasAttribute("data-pair")) { panel.innerHTML = `<div class="muted">Aprove a conexão na janela do Vortex…</div>`; const r = await send({ type: "pair" }); return r && r.ok ? openPanel(await send({ type: "prefs" })) : renderError(r || {}); }
      if (t.dataset.q) { state.quality = t.dataset.q; if (state.quality !== "best") state.always = false; return render(); }
      if (t.dataset.f) { state.quality === "audio" ? (state.audio = t.dataset.f) : (state.container = t.dataset.f); return render(); }
      if (t.hasAttribute("data-go")) {
        const r = state.res;
        const opts = { quality: state.always ? "best" : state.quality, container: state.quality === "audio" ? state.audio : state.container,
          category: state.category, remember: state.remember, alwaysBest: state.always, ask: state.always ? false : undefined };
        t.textContent = "Enviando…";
        if (r.ig) {   // vídeo do Instagram: vai com a mídia do post (nome e pasta da rede social) e os formatos lidos
          const q = (r.qualities || []).find((x) => x.id === opts.quality);
          const { r: post, it } = r.ig;
          const item = q && q.engine   // só a análise completa tem essa qualidade: o motor de vídeo lê o post de novo
            ? { ...it, via: "video", url: igPermalink(post, it) || post.post.url, quality: opts.quality, container: opts.container,
              preinfo: { formats: [], site: "Instagram", index: post.post.kind === "post" && it.total > 1 ? it.index : 0 } }
            : igItemFor(post, it, opts.quality, opts.container);
          const out = await sendItems(post, [{ ...item, force: true }], opts);
          closeAll(); return flashResult(out);
        }
        const res = await send({ type: "add", payload: payloadFrom(r, opts) });
        closeAll(); flash(res && res.ok ? "Enviado ✓" : "Falhou");
      }
    });
    panel.addEventListener("change", (e) => {
      const t = e.target;
      if (t.hasAttribute("data-cat")) state.category = t.value;
      if (t.hasAttribute("data-remember")) state.remember = t.checked;
      if (t.hasAttribute("data-always")) { state.always = t.checked; if (t.checked) state.quality = "best"; render(); }
    });
  }
})();
