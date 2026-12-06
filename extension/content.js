// Vortex — botão "Baixar" sobre os vídeos, leitura dos links de arquivos e "Copiar endereço da imagem".
(() => {
  if (window.__vortexOverlay) return;
  window.__vortexOverlay = true;

  const MIN_W = 240, MIN_H = 135;
  const IS_TOP = window === window.top;
  const send = (msg) => new Promise((res) => { try { chrome.runtime.sendMessage(msg, res); } catch { res(null); } });
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const fmtSize = (n) => { if (!n) return ""; const u = ["B", "KB", "MB", "GB", "TB"]; let i = 0; while (n >= 1024 && i < 4) { n /= 1024; i++; } return i ? `${n.toFixed(n < 10 ? 2 : 1).replace(".", ",")} ${u[i]}` : `${n} B`; };
  const SVG = (d, w = 14) => `<svg width="${w}" height="${w}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const STAR = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#ff4d5a" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9"/></svg>';
  const DOTS = '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="12" cy="5" r="1.9"/><circle cx="12" cy="12" r="1.9"/><circle cx="12" cy="19" r="1.9"/></svg>';
  const X = SVG('<path d="M18 6 6 18"/><path d="m6 6 12 12"/>', 13);
  const SITE = location.hostname.replace(/^www\./, "");
  const pageUrl = () => (IS_TOP ? location.href : document.referrer || location.href);

  /* ---------------------------------------------------------- "Copiar endereço da imagem" e "Salvar imagem como" */
  // O Vortex só baixa sozinho a imagem cujo endereço você copiou pelo botão direito; "Salvar imagem como" fica com o navegador.
  document.addEventListener("contextmenu", (e) => {
    const img = e.composedPath().find((n) => n instanceof HTMLImageElement);
    if (!img) return;
    const urls = [...new Set([img.currentSrc, img.src].filter((u) => u && /^https?:/i.test(u)))];
    if (urls.length) send({ type: "ctx-image", urls, page: pageUrl() });
  }, true);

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
    setTimeout(() => { pending = [document.documentElement]; flush(); obs.observe(document.documentElement, { childList: true, subtree: true }); }, 1200);
  }

  /* ---------------------------------------------------------- feeds: o vídeo pertence a um post, não à página */
  const FEEDS = [
    { host: /(^|\.)(x|twitter)\.com$/, links: 'a[href*="/status/"]', page: /^\/[^/]+\/status\/\d+/,
      clean: (h) => { const m = /^(https?:\/\/[^/]+\/[^/]+\/status\/\d+)/.exec(h); return m ? m[1] : ""; } },
    { host: /(^|\.)instagram\.com$/, links: 'a[href*="/p/"], a[href*="/reel/"], a[href*="/reels/"], a[href*="/tv/"]', page: /^\/(?:[^/]+\/)?(p|reels?|tv)\/[\w-]+/,
      clean: (h) => { const m = /instagram\.com\/(?:[^/]+\/)?(p|reels?|tv)\/([\w-]+)/.exec(h); return m ? `https://www.instagram.com/${m[1] === "reels" ? "reel" : m[1]}/${m[2]}/` : ""; } },
    { host: /(^|\.)tiktok\.com$/, links: 'a[href*="/video/"]', page: /^\/@[^/]+\/video\/\d+/,
      clean: (h) => { const m = /^(https?:\/\/[^/]+\/@[^/]+\/video\/\d+)/.exec(h); return m ? m[1] : ""; } },
    { host: /(^|\.)facebook\.com$/, links: 'a[href*="/videos/"], a[href*="/reel/"], a[href*="/watch/?v="], a[href*="/watch?v="]', page: /^\/(reel\/\d+|watch|[^/]+\/videos\/\d+)/,
      clean: (h) => { try { const u = new URL(h); if (u.pathname.startsWith("/watch")) return u.searchParams.get("v") ? `${u.origin}/watch/?v=${u.searchParams.get("v")}` : ""; const m = /^\/(reel\/\d+|[^/]+\/videos\/(?:[^/]+\/)?\d+)/.exec(u.pathname); return m ? u.origin + m[0] : ""; } catch { return ""; } } },
    { host: /(^|\.)threads\.(net|com)$/, links: 'a[href*="/post/"]', page: /^\/@[^/]+\/post\/[\w-]+/,
      clean: (h) => { const m = /^(https?:\/\/[^/]+\/@[^/]+\/post\/[\w-]+)/.exec(h); return m ? m[1] : ""; } },
    { host: /(^|\.)reddit\.com$/, links: 'a[href*="/comments/"]', page: /^\/r\/[^/]+\/comments\/\w+/, attr: "permalink",
      clean: (h) => { const m = /^(https?:\/\/[^/]+\/r\/[^/]+\/comments\/\w+)/.exec(h); return m ? m[1] + "/" : ""; } },
    { host: /(^|\.)bsky\.app$/, links: 'a[href*="/post/"]', page: /^\/profile\/[^/]+\/post\/\w+/,
      clean: (h) => { const m = /^(https?:\/\/[^/]+\/profile\/[^/]+\/post\/\w+)/.exec(h); return m ? m[1] : ""; } },
  ];
  const FEED = IS_TOP ? FEEDS.find((f) => f.host.test(SITE)) || null : null;

  /* Calculado na hora do clique, a partir do vídeo que está sob o botão: os feeds reaproveitam os elementos
     enquanto você rola, então nada fica guardado de antes. Na dúvida, devolve "" (melhor avisar que baixar o vídeo errado). */
  function postUrlFor(video) {
    if (!FEED || !video) return "";
    const abs = (h) => { try { return new URL(h, location.origin).href; } catch { return ""; } };
    let el = video;
    for (let depth = 0; el && el !== document.body && depth < 30; depth++, el = el.parentElement) {
      if (FEED.attr) { const p = el.getAttribute?.(FEED.attr); if (p) { const u = FEED.clean(abs(p)); if (u) return u; } }
      if (!el.querySelectorAll) continue;
      const links = [...el.querySelectorAll(FEED.links)];
      const uniq = [...new Set(links.map((a) => FEED.clean(a.href)).filter(Boolean))];
      if (uniq.length === 1) return uniq[0];
      if (uniq.length > 1) {
        // vários posts no mesmo bloco (ex.: post com citação): vale o que tem a data/hora do próprio post
        const timed = [...new Set(links.filter((a) => a.querySelector("time")).map((a) => FEED.clean(a.href)).filter(Boolean))];
        if (timed.length === 1) return timed[0];
        break;
      }
    }
    const m = FEED.page.exec(location.pathname);   // página do próprio post ou visualizador de mídia
    return m ? FEED.clean(location.origin + m[0]) : "";
  }

  /* ---------------------------------------------------------- interface (shadow DOM isolado) */
  let cfg = null;
  const hiddenHere = (c) => (c.overlayHiddenSites || "").split(",").map((s) => s.trim().replace(/^www\./, "")).filter(Boolean)
    .some((h) => SITE === h || SITE.endsWith("." + h));
  send({ type: "config" }).then((c) => {
    cfg = c || {};
    if (cfg.overlay === false || hiddenHere(cfg)) return;
    if (/(^|\.)web\.telegram\.org$/.test(SITE)) { if (IS_TOP) initTelegram(); return; }   // Telegram Web: botão por mensagem
    // Só monta o botão quando há vídeo neste frame (anúncios e frames vazios não pagam nada).
    const videos = document.getElementsByTagName("video");
    if (videos.length) return init();
    const wake = (e) => {
      if (!videos.length && !(e && e.target instanceof HTMLVideoElement)) return;
      document.removeEventListener("play", wake, true); document.removeEventListener("loadedmetadata", wake, true);
      clearInterval(poll); init();
    };
    document.addEventListener("play", wake, true);
    document.addEventListener("loadedmetadata", wake, true);
    let tries = 0; const poll = setInterval(() => { if (videos.length) wake(); else if (++tries > 20) clearInterval(poll); }, 1500);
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
    }, true);
    window.addEventListener("scroll", () => place(), true);
    window.addEventListener("resize", () => place());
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
      .panel { position: fixed; display: none; width: 330px; max-height: min(520px, calc(100vh - 24px)); overflow-y: auto; padding: 16px; border-radius: 18px;
        background: rgba(16,16,20,.86); border: 1px solid rgba(255,255,255,.14); backdrop-filter: blur(28px); -webkit-backdrop-filter: blur(28px);
        box-shadow: 0 24px 60px rgba(0,0,0,.55); color: #ededf0; font-size: 13px; pointer-events: auto; flex-direction: column; gap: 12px; }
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
    </style>
    <div class="pill" role="group" aria-label="Vortex">
      <button class="menu-b" type="button" aria-label="Mais opções do botão" title="Mais opções">${DOTS}</button>
      <button class="go-b" type="button" aria-label="Baixar este vídeo com o Vortex">${STAR}<span class="lbl">Baixar</span></button>
      <button class="x-b" type="button" aria-label="Ocultar o botão neste vídeo" title="Ocultar neste vídeo">${X}</button>
    </div>
    <div class="menu" role="menu"></div>
    <div class="panel" role="dialog" aria-label="Opções de download do Vortex"></div>`;
    (document.fullscreenElement || document.documentElement).append(hostEl);

    const pill = root.querySelector(".pill"), go = root.querySelector(".go-b"), lbl = root.querySelector(".lbl");
    const menu = root.querySelector(".menu"), panel = root.querySelector(".panel");
    let target = null, hideTimer = null, panelOpen = false, menuOpen = false, overUi = false, state = null, shown = false;
    const hiddenVideos = new WeakSet();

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

    const visibleVideos = () => [...document.querySelectorAll("video")].filter((v) => {
      if (hiddenVideos.has(v)) return false;
      const r = v.getBoundingClientRect();
      return r.width >= MIN_W && r.height >= MIN_H && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth
        && getComputedStyle(v).visibility !== "hidden";
    });
    const inside = (r, x, y) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
    function zoneHit(v, x, y) {
      const r = v.getBoundingClientRect();
      if (mode !== "hotcorner") return inside(r, x, y);
      // parte visível do vídeo e a zona do canto escolhido
      const L = Math.max(r.left, 0), T = Math.max(r.top, 0), R = Math.min(r.right, innerWidth), B = Math.min(r.bottom, innerHeight);
      const zw = Math.min(R - L, Math.max(170, Math.min(r.width * 0.3, 260)));
      const zh = Math.min(B - T, Math.max(110, Math.min(r.height * 0.3, 180)));
      const inX = corner[1] === "l" ? x >= L && x <= L + zw : x <= R && x >= R - zw;
      const inY = corner[0] === "t" ? y >= T && y <= T + zh : y <= B && y >= B - zh;
      return inX && inY && inside(r, x, y);
    }
    const largest = () => visibleVideos().sort((a, b) => (!a.paused - !b.paused) * -1e9 + (b.clientWidth * b.clientHeight - a.clientWidth * a.clientHeight))[0] || null;

    function place() {
      if (!target || !target.isConnected) { if (!panelOpen && !menuOpen) hide(true); return; }
      const r = target.getBoundingClientRect();
      const bw = pill.offsetWidth || 130, bh = pill.offsetHeight || 32;
      const L = Math.max(r.left, 0), T = Math.max(r.top, 0), R = Math.min(r.right, innerWidth), B = Math.min(r.bottom, innerHeight);
      // embaixo, fica acima da barra de controles do player
      const rawX = corner[1] === "l" ? L + 10 : R - bw - 10;
      const rawY = corner[0] === "t" ? T + 10 : B - bh - Math.min(58, Math.max(14, r.height * 0.14));
      const x = Math.max(8, Math.min(innerWidth - bw - 8, rawX));
      const y = Math.max(8, Math.min(innerHeight - bh - 8, rawY));
      pill.style.left = `${x}px`; pill.style.top = `${y}px`;
      const preferBelow = corner[0] === "t";
      const fits = (h) => (preferBelow ? y + bh + 8 + h <= innerHeight - 8 : y - h - 8 < 8);
      const alignX = (w) => Math.max(8, Math.min(innerWidth - w - 8, corner[1] === "l" ? x : x + bw - w));
      if (panelOpen) {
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
      if (target !== video) { target = video; if (panelOpen || menuOpen) closeAll(); }
      if (!shown) { pill.style.display = "flex"; shown = true; requestAnimationFrame(() => pill.classList.add("on")); }
      place();
    }
    function hide(now = false) {
      clearTimeout(hideTimer);
      const doIt = () => { if (panelOpen || menuOpen || overUi) return; pill.classList.remove("on"); pill.style.display = "none"; shown = false; };
      if (now) { overUi = false; doIt(); } else hideTimer = setTimeout(doIt, mode === "hotcorner" ? 450 : 700);
    }
    function closeAll() { panelOpen = false; menuOpen = false; panel.style.display = "none"; menu.style.display = "none"; }

    let last = 0;
    const allVideos = document.getElementsByTagName("video");
    document.addEventListener("mousemove", (e) => {
      const now = Date.now(); if (now - last < 60) return; last = now;
      if (!allVideos.length || panelOpen || menuOpen) return;
      const hits = visibleVideos().filter((v) => zoneHit(v, e.clientX, e.clientY));
      const v = hits[hits.length - 1];          // o de cima, quando há vídeos sobrepostos
      if (v) show(v);
      else if (mode === "always") { if (!target || !visibleVideos().includes(target)) { const l = largest(); l ? show(l) : hide(); } }
      else if (!overUi) hide();
    }, true);
    const alwaysPick = () => { if (mode !== "always" || panelOpen || menuOpen) return; const cur = target && visibleVideos().includes(target) ? target : largest(); cur ? show(cur) : hide(true); };
    document.addEventListener("play", (e) => { if (e.target instanceof HTMLVideoElement) setTimeout(alwaysPick, 50); }, true);
    window.addEventListener("scroll", () => { place(); if (mode === "always") alwaysPick(); else if (shown && !panelOpen && !menuOpen && target && !visibleVideos().includes(target)) hide(true); }, true);
    window.addEventListener("resize", place);
    document.addEventListener("fullscreenchange", () => { (document.fullscreenElement || document.documentElement).append(hostEl); setTimeout(place, 50); });
    for (const el of [pill, panel, menu]) { el.addEventListener("mouseenter", () => (overUi = true)); el.addEventListener("mouseleave", () => { overUi = false; if (!panelOpen && !menuOpen && mode !== "always") hide(); }); }
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && (panelOpen || menuOpen)) { closeAll(); hide(); } }, true);
    document.addEventListener("mousedown", (e) => { if ((panelOpen || menuOpen) && !e.composedPath().includes(hostEl)) { closeAll(); hide(); } }, true);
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
        <hr><button type="button" role="menuitem" data-m="video">Ocultar neste vídeo</button>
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
        const ok = await Promise.race([send({ type: "open-options" }), new Promise((res) => setTimeout(() => res(null), 1500))]);
        if (ok) { closeAll(); return; }
        menu.innerHTML = `<div class="note">${esc(STALE_TEXT)}</div>`; place(); return;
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

    /* ---------------------------------------------------- versão (depois de atualizar o Vortex) */
    const MY_VERSION = chrome.runtime.getManifest().version;
    const STALE_TEXT = "O navegador ainda está usando a parte antiga da extensão. Feche e abra o navegador de novo (ou recarregue a extensão do Vortex na página de extensões).";
    let stale = null;
    const isStale = async () => {
      if (stale === null) { const v = await send({ type: "version", have: MY_VERSION }); stale = v !== MY_VERSION; if (!stale) return false; setTimeout(() => (stale = null), 4000); }
      return stale;
    };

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
    function flash(text) { lbl.textContent = text; pill.classList.add("ok"); setTimeout(() => { lbl.textContent = "Baixar"; pill.classList.remove("ok"); if (!overUi && mode !== "always") hide(); }, 2400); }
    const NO_POST = { code: "nopost", error: "Não identifiquei de qual post é este vídeo. Abra o post (clique na data ou no horário dele) e tente de novo." };
    async function analyze() {
      const msg = probeMsg();
      if (FEED && !msg.post) return NO_POST;     // num feed, nunca baixar "algum vídeo da aba"
      return (await send(msg)) || { error: "O Vortex não respondeu." };
    }

    go.addEventListener("click", async (e) => {
      e.preventDefault(); e.stopPropagation();
      if (panelOpen) { closeAll(); return; }
      menuOpen = false; menu.style.display = "none";
      if (await isStale()) { panelOpen = true; panel.style.display = "flex"; return renderError({ code: "stale", error: STALE_TEXT }); }
      const p = await send({ type: "prefs" });
      if (p && p.ok && p.ask === false) {
        // Sem perguntas: analisa primeiro (para achar o vídeo certo) e envia com as escolhas lembradas.
        lbl.textContent = "Analisando…";
        const r = await analyze();
        if (!r || !r.ok) { lbl.textContent = "Baixar"; return openPanel(p, r); }
        const c = r.choice || {};
        const res = await send({ type: "add", payload: payloadFrom(r, { quality: c.always_best ? "best" : (c.quality || "best"), container: c.container || "mp4" }) });
        return flash(res && res.ok ? "Enviado ✓" : "Falhou");
      }
      openPanel(p);
    });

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
        audio: ["mp3", "m4a", "opus"].includes(c.container) ? c.container : "mp3", category: c.category || "", remember: true, always: !!c.always_best };
      render();
    }

    function renderError(res) {
      const unpaired = res.code === "unpaired", offline = res.code === "offline", nopost = res.code === "nopost";
      const title = unpaired ? "Conecte a extensão ao Vortex" : offline ? "O Vortex está fechado" : nopost ? "Abra o post do vídeo"
        : res.code === "stale" ? "Extensão atualizada" : res.code === "login" ? "Este post pede login" : "Vídeo não reconhecido";
      panel.innerHTML = `<div class="head"><div class="t"><b>${title}</b></div><button class="x" data-x aria-label="Fechar">×</button></div>
        <div class="err">${esc(unpaired ? "Clique em Conectar e aprove na janela do Vortex." : offline ? "Abra o Vortex e tente de novo." : res.error || "Não encontrei um vídeo nesta página.")}</div>
        ${unpaired ? `<button class="go" data-pair>Conectar</button>` : offline || nopost || res.code === "stale" || res.code === "login" ? "" : `<div class="muted">Dica: clique no ícone do Vortex na barra do navegador para ver todas as mídias capturadas nesta página.</div>`}`;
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
        <div class="sec"><div class="label">QUALIDADE</div>${qs.map((q) => `<button class="opt ${q.id === state.quality ? "on" : ""}" data-q="${esc(q.id)}"><i></i>${esc(q.id === "best" && q.height ? `Melhor · ${q.height}p` : q.label)}<small>${q.size ? "≈ " + fmtSize(q.size) : ""}</small></button>`).join("")}</div>
        <div class="sec"><div class="label">FORMATO</div><div class="chips">${fmts.map((f) => `<button class="chip ${f === cur ? "on" : ""}" data-f="${f}">${f.toUpperCase()}</button>`).join("")}</div></div>
        <div class="sec"><div class="label">SALVAR EM</div><select data-cat><option value="">Automático</option>${cats.map((c) => `<option ${c === state.category ? "selected" : ""}>${esc(c)}</option>`).join("")}</select></div>
        <label class="ck"><input type="checkbox" data-remember ${state.remember ? "checked" : ""}>Lembrar estas escolhas</label>
        <label class="ck"><input type="checkbox" data-always ${state.always ? "checked" : ""}>Sempre a melhor qualidade, sem perguntar</label>
        <button class="go" data-go>${res.kind === "playlist" ? `Baixar ${res.count} vídeos` : `Baixar${sel && sel.size ? " · " + fmtSize(sel.size) : ""}`}</button>`;
      place();
    }

    panel.addEventListener("click", async (e) => {
      const t = e.target.closest("button"); if (!t) return;
      e.stopPropagation();
      if (t.hasAttribute("data-x")) { closeAll(); return; }
      if (t.hasAttribute("data-pair")) { panel.innerHTML = `<div class="muted">Aprove a conexão na janela do Vortex…</div>`; const r = await send({ type: "pair" }); return r && r.ok ? openPanel(await send({ type: "prefs" })) : renderError(r || {}); }
      if (t.dataset.q) { state.quality = t.dataset.q; if (state.quality !== "best") state.always = false; return render(); }
      if (t.dataset.f) { state.quality === "audio" ? (state.audio = t.dataset.f) : (state.container = t.dataset.f); return render(); }
      if (t.hasAttribute("data-go")) {
        const r = state.res;
        const payload = payloadFrom(r, { quality: state.always ? "best" : state.quality,
          container: state.quality === "audio" ? state.audio : state.container, category: state.category, remember: state.remember,
          alwaysBest: state.always, ask: state.always ? false : undefined });
        t.textContent = "Enviando…";
        const res = await send({ type: "add", payload });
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
