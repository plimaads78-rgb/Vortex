// Vortex — botão "Baixar" sobre os vídeos e leitura dos links de arquivos da página.
(() => {
  if (window.__vortexOverlay) return;
  window.__vortexOverlay = true;

  const MIN_W = 240, MIN_H = 135;
  const IS_TOP = window === window.top;
  const send = (msg) => new Promise((res) => { try { chrome.runtime.sendMessage(msg, res); } catch { res(null); } });
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const fmtSize = (n) => { if (!n) return ""; const u = ["B", "KB", "MB", "GB", "TB"]; let i = 0; while (n >= 1024 && i < 4) { n /= 1024; i++; } return i ? `${n.toFixed(n < 10 ? 2 : 1).replace(".", ",")} ${u[i]}` : `${n} B`; };
  const STAR = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#ff4d5a" stroke-width="2.6" stroke-linecap="round"><path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9"/></svg>';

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

  /* ---------------------------------------------------------- interface (shadow DOM isolado) */
  let cfg = null;
  send({ type: "config" }).then((c) => {
    cfg = c || {};
    const host = location.hostname.replace(/^www\./, "");
    const hidden = (cfg.overlayHiddenSites || "").split(",").map((s) => s.trim().replace(/^www\./, "")).filter(Boolean);
    if (cfg.overlay === false || hidden.some((h) => host === h || host.endsWith("." + h))) return;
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

  function init() {
    const hostEl = document.createElement("vortex-overlay");
    hostEl.style.cssText = "all:initial;position:fixed;inset:0;pointer-events:none;z-index:2147483647;";
    const root = hostEl.attachShadow({ mode: "closed" });
    root.innerHTML = `<style>
      :host { all: initial; }
      * { box-sizing: border-box; font-family: "Segoe UI", system-ui, sans-serif; }
      .btn { position: fixed; display: none; align-items: center; gap: 7px; height: 34px; padding: 0 12px 0 10px; border-radius: 17px;
        border: 1px solid rgba(255,255,255,.22); background: rgba(10,10,12,.62); backdrop-filter: blur(16px); -webkit-backdrop-filter: blur(16px);
        color: #fff; font: 700 12.5px "Segoe UI", system-ui, sans-serif; cursor: pointer; pointer-events: auto; box-shadow: 0 8px 24px rgba(0,0,0,.35);
        transition: opacity .15s, transform .15s; }
      .btn:hover { background: rgba(20,20,24,.82); border-color: rgba(255,77,90,.6); }
      .btn.ok { border-color: rgba(255,255,255,.5); }
      .btn.float { cursor: grab; touch-action: none; }
      .btn.float::before { content: ""; width: 4px; height: 14px; margin-right: 1px; opacity: .55;
        background: radial-gradient(circle, #fff 1px, transparent 1.4px) 0 0 / 4px 4.6px; }
      .btn.dragging { cursor: grabbing; transform: scale(1.04); box-shadow: 0 14px 34px rgba(0,0,0,.5); transition: none; }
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
      .alt { height: 34px; border-radius: 10px; border: 1px solid rgba(255,255,255,.18); background: none; color: #ededf0; font: 600 12.5px "Segoe UI", system-ui, sans-serif; cursor: pointer; }
    </style>
    <button class="btn" part="btn" aria-label="Baixar este vídeo com o Vortex">${STAR}<span class="lbl">Baixar</span></button>
    <div class="panel" role="dialog" aria-label="Opções de download do Vortex"></div>`;
    (document.fullscreenElement || document.documentElement).append(hostEl);

    const btn = root.querySelector(".btn"), lbl = root.querySelector(".lbl"), panel = root.querySelector(".panel");
    let target = null, hideTimer = null, panelOpen = false, overUi = false, state = null;

    const visibleVideos = () => [...document.querySelectorAll("video")].filter((v) => {
      const r = v.getBoundingClientRect();
      return r.width >= MIN_W && r.height >= MIN_H && r.bottom > 0 && r.top < innerHeight && getComputedStyle(v).visibility !== "hidden";
    });
    /* Três modos (opções da extensão): "float" — flutuante, arraste para onde quiser (lembrado por site);
       "player" — preso ao canto do player; "corner" — fixo no canto da página. */
    let mode = cfg.overlayMode || "float";
    const SITE = location.hostname.replace(/^www\./, "");
    let saved = null;   // posição arrastada no modo flutuante: { x, y } em frações da janela
    chrome.storage.local.get(`pos:${SITE}`).then((r) => { saved = r[`pos:${SITE}`] || null; place(); }).catch(() => {});
    chrome.storage.onChanged.addListener((ch) => {
      if (ch.overlayMode) { mode = ch.overlayMode.newValue || "float"; place(); }
      if (ch[`pos:${SITE}`]) { saved = ch[`pos:${SITE}`].newValue || null; place(); }
    });
    function anchor() {
      const bw = btn.offsetWidth || 96, bh = btn.offsetHeight || 34;
      if (mode === "corner") return { x: innerWidth - bw - 20, y: innerHeight - bh - 20 };
      if (mode === "float" && saved) return { x: saved.x * innerWidth, y: saved.y * innerHeight };
      const r = target.getBoundingClientRect();
      return { x: r.right - bw - 12, y: r.top + 12 };
    }
    function place() {
      if (!target || !target.isConnected) { if (!panelOpen) hide(); return; }
      const bw = btn.offsetWidth || 96, bh = btn.offsetHeight || 34;
      const a = anchor();
      const x = Math.max(8, Math.min(innerWidth - bw - 8, a.x)), y = Math.max(8, Math.min(innerHeight - bh - 8, a.y));
      btn.style.left = `${x}px`; btn.style.top = `${y}px`;
      btn.classList.toggle("float", mode === "float");
      if (panelOpen) {
        const pw = 330, ph = panel.offsetHeight || 300;
        const below = y + bh + 10 + ph <= innerHeight - 8;
        panel.style.left = `${Math.max(8, Math.min(innerWidth - pw - 8, x + bw - pw))}px`;
        panel.style.top = `${below ? y + bh + 10 : Math.max(8, y - ph - 10)}px`;
      }
    }
    // Arrastar o botão (modo flutuante). Clique simples continua abrindo o painel.
    let drag = null, dragged = false;
    btn.addEventListener("pointerdown", (e) => {
      if (mode !== "float" || e.button !== 0) return;
      const r = btn.getBoundingClientRect();
      drag = { dx: e.clientX - r.left, dy: e.clientY - r.top, sx: e.clientX, sy: e.clientY }; dragged = false;
      btn.setPointerCapture(e.pointerId);
    });
    btn.addEventListener("pointermove", (e) => {
      if (!drag) return;
      if (!dragged && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 5) return;
      dragged = true; btn.classList.add("dragging");
      saved = { x: (e.clientX - drag.dx) / innerWidth, y: (e.clientY - drag.dy) / innerHeight };
      place();
    });
    btn.addEventListener("pointerup", () => {
      if (!drag) return;
      drag = null; btn.classList.remove("dragging");
      if (dragged) chrome.storage.local.set({ [`pos:${SITE}`]: saved }).catch(() => {});
    });
    btn.addEventListener("contextmenu", (e) => {   // botão direito: volta para o canto do player
      if (mode !== "float") return;
      e.preventDefault(); saved = null; chrome.storage.local.remove(`pos:${SITE}`).catch(() => {}); place();
    });
    function show(video, ms = 0) {
      target = video; clearTimeout(hideTimer);
      btn.style.display = "flex"; place();
      if (ms) hideTimer = setTimeout(() => { if (!overUi && !panelOpen) hide(); }, ms);
    }
    function hide() {
      if (panelOpen) return;
      if (mode !== "player" && visibleVideos().some((v) => !v.paused)) return;   // flutuante/canto: fica enquanto toca
      btn.style.display = "none";
    }

    let last = 0;
    const allVideos = document.getElementsByTagName("video");
    document.addEventListener("mousemove", (e) => {
      const now = Date.now(); if (now - last < 90) return; last = now;
      if (!allVideos.length && !panelOpen) return;
      const v = visibleVideos().find((x) => { const r = x.getBoundingClientRect(); return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom; });
      if (v) show(v);
      else if (!overUi && !panelOpen) { clearTimeout(hideTimer); hideTimer = setTimeout(hide, 700); }
    }, true);
    document.addEventListener("play", (e) => { if (e.target instanceof HTMLVideoElement && visibleVideos().includes(e.target)) show(e.target, 3500); }, true);
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    document.addEventListener("fullscreenchange", () => { (document.fullscreenElement || document.documentElement).append(hostEl); setTimeout(place, 50); });
    btn.addEventListener("mouseenter", () => (overUi = true));
    btn.addEventListener("mouseleave", () => (overUi = false));
    panel.addEventListener("mouseenter", () => (overUi = true));
    panel.addEventListener("mouseleave", () => (overUi = false));
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && panelOpen) closePanel(); }, true);
    document.addEventListener("mousedown", (e) => { if (panelOpen && !e.composedPath().includes(hostEl)) closePanel(); }, true);

    const genericTitle = (t) => !t || /^(page|index|video|watch|embed|player)(\s*\(\d+\))?$/i.test(t.trim());
    const pageUrl = () => (IS_TOP ? location.href : document.referrer || location.href);

    /* Em feeds (X, Instagram, Reddit, TikTok) a página não é o vídeo: o link certo é o do post que contém o player. */
    function postUrlFor(video) {
      if (!video || !IS_TOP) return "";
      const host = location.hostname.replace(/^www\./, "");
      const clean = (h) => h.replace(/[?#].*$/, "").replace(/\/(photo|video|analytics|likes|retweets|quotes)(\/.*)?$/, "");
      let el = video;
      for (let depth = 0; el && el !== document.body && depth < 40; depth++, el = el.parentElement) {
        if (/(^|\.)(x|twitter)\.com$/.test(host)) {
          const a = el.querySelector?.('a[href*="/status/"] time')?.closest("a");
          if (a) return clean(a.href);
          if (el.tagName === "ARTICLE") { const b = el.querySelector('a[href*="/status/"]'); return b ? clean(b.href) : ""; }
        } else if (/(^|\.)instagram\.com$/.test(host)) {
          const a = el.querySelector?.('a[href*="/p/"], a[href*="/reel/"]');
          if (a) return clean(a.href);
          if (el.tagName === "ARTICLE") return "";
        } else if (/(^|\.)reddit\.com$/.test(host)) {
          const permalink = el.getAttribute?.("permalink");
          if (permalink) return new URL(permalink, location.origin).href;
        } else if (/(^|\.)tiktok\.com$/.test(host)) {
          const a = el.querySelector?.('a[href*="/video/"]');
          if (a) return clean(a.href);
        } else {
          return "";
        }
      }
      return "";
    }
    const ogImage = () => (IS_TOP ? document.querySelector('meta[property="og:image"], meta[name="twitter:image"]')?.content || "" : "");
    const probeMsg = () => ({ type: "probe", page: pageUrl(), frame: location.href, post: postUrlFor(target), top: IS_TOP });
    function payloadFrom(r, opts) {
      if (r.kind === "file") return { url: r.url, page: r.page || pageUrl(), mode: "http", meta: { title: r.title, page_title: r.pageTitle, thumbnail: ogImage() } };
      return { url: r.source || r.url, page: r.page || pageUrl(), mode: "video", quality: opts.quality, container: opts.container,
        category: opts.category, remember: opts.remember, alwaysBest: opts.alwaysBest, ask: opts.ask,
        meta: { title: genericTitle(r.title) ? (r.pageTitle || r.title) : r.title, page_title: r.pageTitle, thumbnail: r.thumbnail || ogImage(), id: r.id,
          duration: r.duration, uploader: r.uploader, uploader_id: r.uploader_id, description: r.description, tags: r.tags,
          social: r.social, page_url: r.page },
        entries: r.kind === "playlist" ? r.entries : undefined };
    }
    function flash(text) { lbl.textContent = text; btn.classList.add("ok"); setTimeout(() => { lbl.textContent = "Baixar"; btn.classList.remove("ok"); }, 2600); }
    function closePanel() { panelOpen = false; panel.style.display = "none"; }

    btn.addEventListener("click", async (e) => {
      e.preventDefault(); e.stopPropagation();
      if (dragged) { dragged = false; return; }   // foi um arraste, não um clique
      if (panelOpen) return closePanel();
      const p = await send({ type: "prefs" });
      if (p && p.ok && p.ask === false) {
        // Sem perguntas: analisa primeiro (para achar o vídeo certo) e envia com as escolhas lembradas.
        lbl.textContent = "Analisando…";
        const r = await send(probeMsg());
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
      panel.innerHTML = `<div class="head"><div class="t"><b>Analisando o vídeo…</b><span>Buscando as qualidades disponíveis</span></div><button class="x" data-x aria-label="Fechar">×</button></div>
        <div class="skel" style="width:90%"></div><div class="skel" style="width:70%"></div><div class="skel" style="width:80%"></div>`;
      place();
      const res = known || await send(probeMsg());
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
      const unpaired = res.code === "unpaired", offline = res.code === "offline";
      panel.innerHTML = `<div class="head"><div class="t"><b>${unpaired ? "Conecte a extensão ao Vortex" : offline ? "O Vortex está fechado" : "Vídeo não reconhecido"}</b></div><button class="x" data-x aria-label="Fechar">×</button></div>
        <div class="err">${esc(unpaired ? "Clique em Conectar e aprove na janela do Vortex." : offline ? "Abra o Vortex e tente de novo." : res.error || "Não encontrei um vídeo nesta página.")}</div>
        ${unpaired ? `<button class="go" data-pair>Conectar</button>` : offline ? "" : `<div class="muted">Dica: clique no ícone do Vortex na barra do navegador para ver todas as mídias capturadas nesta página.</div>`}`;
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
      if (t.hasAttribute("data-x")) return closePanel();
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
        closePanel(); flash(res && res.ok ? "Enviado ✓" : "Falhou");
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
