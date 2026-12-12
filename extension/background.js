// Chrome/Edge/Brave/Opera/Vivaldi carregam os scripts por aqui; Firefox e Tor pelo manifesto.
if (typeof importScripts === "function") importScripts("build.js", "common.js", "ytdata.js");

const MY_ID = chrome.runtime.id;
const tabs = new Map(); // tabId -> Map(key -> mídia)
// Firefox e Tor usam o pacote Manifest V2 (permissões de site garantidas na instalação): mesmas funções, outros nomes.
const ACTION = chrome.action || chrome.browserAction;
const SESSION = chrome.storage.session || chrome.storage.local;

/* Configuração em memória: o capturador roda a cada resposta da rede e não pode ler o disco toda vez. */
let cfgCache = null;
async function cachedConfig() { return cfgCache || (cfgCache = await getConfig()); }
chrome.storage.onChanged.addListener((_, area) => { if (area === "local") cfgCache = null; });

/* ------------------------------------------------------------ captura de mídias */
const DOC_EXT = /\.(pdf|zip|rar|7z|exe|msi|apk|iso|docx?|xlsx?|pptx?|epub|tar|gz|dmg|csv|txt)$/i;
const VIDEO_EXT = /\.(mp4|webm|mkv|mov|m4v|flv|avi)$/i;
const AUDIO_EXT = /\.(mp3|m4a|ogg|opus|wav|flac|aac)$/i;
const SEGMENT = /\.(ts|m4s|vtt|webvtt|key|init)(\?|$)|[/_-](seg|chunk|frag|fragment)[-_]?\d+|videoplayback|\/range\/|bytestart=/i;

// Vídeos do Blogger/Google Drive tocam direto de googlevideo.com (arquivo inteiro, não fragmentos do YouTube).
const GOOGLE_PROGRESSIVE = /googlevideo\.com\/videoplayback\?.*[?&]source=(blogger|docs|drive|picasa)\b/i;

function classify(url, ct, disposition) {
  let path = "";
  try { path = new URL(url).pathname.toLowerCase(); } catch { return null; }
  ct = (ct || "").toLowerCase();
  if (/\.m3u8$/.test(path) || /mpegurl/.test(ct)) {
    // Playlists só de áudio (ex.: X/Twitter "/pl/mp4a/32000/") nunca são o vídeo.
    return /\/mp4a\/|[/_-]audio[/_-]/i.test(path) ? "audio" : "stream";
  }
  if (/\.mpd$/.test(path) || /dash\+xml/.test(ct)) return "stream";
  if (/^text\/html|^application\/(json|javascript)|^text\//.test(ct)) return null;
  if (GOOGLE_PROGRESSIVE.test(url) && /^video\//.test(ct)) return "video";
  if (SEGMENT.test(url)) return null;
  if (ct.startsWith("video/") || VIDEO_EXT.test(path)) return "video";
  if (ct.startsWith("audio/") || AUDIO_EXT.test(path)) return "audio";
  if (ct.startsWith("image/")) return "image";
  if (/attachment/i.test(disposition || "") || DOC_EXT.test(path)) return "doc";
  return null;
}

function nameFrom(url, disposition) {
  const m = /filename\*?=(?:UTF-8'')?"?([^";]+)/i.exec(disposition || "");
  if (m) { try { return decodeURIComponent(m[1]); } catch { return m[1]; } }
  try { return decodeURIComponent(new URL(url).pathname.split("/").filter(Boolean).pop() || hostOf(url)); } catch { return url; }
}

async function tabMedia(tabId) {
  if (!tabs.has(tabId)) {
    const saved = (await SESSION.get(`media:${tabId}`))[`media:${tabId}`] || [];
    tabs.set(tabId, new Map(saved.map((m) => [m.key, m])));
  }
  return tabs.get(tabId);
}

const saveTimers = new Map();   // um temporizador por aba (antes, uma aba apagava o salvamento da outra)
function persist(tabId) {
  clearTimeout(saveTimers.get(tabId));
  saveTimers.set(tabId, setTimeout(async () => {
    saveTimers.delete(tabId);
    const map = tabs.get(tabId); if (!map) return;
    await SESSION.set({ [`media:${tabId}`]: [...map.values()].slice(-200) });
    const n = [...map.values()].filter((m) => m.type === "video" || m.type === "stream" || m.type === "audio").length;
    ACTION.setBadgeText({ tabId, text: n ? String(n) : "" });
    ACTION.setBadgeBackgroundColor({ tabId, color: "#e5202e" });
  }, 300));
}

async function record(tabId, item) {
  if (tabId < 0) return;
  const map = await tabMedia(tabId);
  let key = item.url;
  if (item.type === "stream") { try { key = new URL(item.url).origin + new URL(item.url).pathname; } catch { /* mantém */ } }
  const prev = map.get(key);
  if (prev) { prev.size = Math.max(prev.size || 0, item.size || 0); return; }
  if (item.type === "stream" && [...map.values()].filter((m) => m.type === "stream").length >= 4) return;
  map.set(key, { key, ...item, time: Date.now() });
  persist(tabId);
}

chrome.webRequest.onHeadersReceived.addListener(async (d) => {
  if (d.tabId < 0 || d.statusCode >= 400) return;
  const h = Object.fromEntries((d.responseHeaders || []).map((x) => [x.name.toLowerCase(), x.value || ""]));
  const type = classify(d.url, h["content-type"], h["content-disposition"]);
  if (!type) return;
  let size = parseInt(h["content-length"] || "0", 10) || 0;
  const range = /\/(\d+)\s*$/.exec(h["content-range"] || ""); if (range) size = parseInt(range[1], 10);
  if (type === "image") {
    if (!size || size < (await cachedConfig()).imageMinKB * 1024) return;
  }
  if ((type === "video" || type === "audio") && size && size < 200 * 1024) return;
  let page = "";
  try { page = (await chrome.tabs.get(d.tabId)).url || ""; } catch { /* aba fechada */ }
  record(d.tabId, { url: d.url, type, size, name: nameFrom(d.url, h["content-disposition"]), page, mime: h["content-type"] || "" });
}, { urls: ["<all_urls>"], types: ["media", "xmlhttprequest", "object", "other", "image"] }, ["responseHeaders"]);

chrome.tabs.onUpdated.addListener((tabId, info) => {
  if (info.status === "loading" && info.url) { tabs.set(tabId, new Map()); SESSION.remove(`media:${tabId}`); ACTION.setBadgeText({ tabId, text: "" }); }
});
chrome.tabs.onRemoved.addListener((tabId) => { tabs.delete(tabId); SESSION.remove(`media:${tabId}`); });

/* ------------------------------------------------------------ análise do vídeo (o que mandar ao Vortex) */
async function buildProbe(tabId, msg, sender) {
  let tab = null;
  try { tab = await chrome.tabs.get(tabId); } catch { /* aba fechada */ }
  const page = (tab && /^https?:/.test(tab.url || "") ? tab.url : "") || msg.page || "";
  const title = (tab && tab.title) || "";
  const candidates = [];
  const push = (c) => { if (c.url && /^https?:/i.test(c.url) && c.url !== page && !candidates.some((x) => x.url === c.url)) candidates.push(c); };
  if (msg.post) push({ url: msg.post, type: "post" });
  // Frames: o do próprio player e os "pais" dele (ex.: site → player do Blogger → player do Google).
  let frames = [];
  try { frames = (await chrome.webNavigation.getAllFrames({ tabId })) || []; } catch { /* sem permissão */ }
  const byId = new Map(frames.map((f) => [f.frameId, f]));
  let f = sender && sender.frameId ? byId.get(sender.frameId) : null;
  if (msg.frame && !msg.top) push({ url: msg.frame, type: "frame", own: true });
  for (let i = 0; f && f.parentFrameId > 0 && i < 6; i++) { f = byId.get(f.parentFrameId); if (f) push({ url: f.url, type: "frame" }); }
  for (const fr of frames) if (fr.frameId !== 0) push({ url: fr.url, type: "frame" });
  // Num feed (X, Instagram…), as mídias capturadas na aba são de vários posts: só o post certo vale.
  if (!(msg.feed && msg.top)) {
    const map = await tabMedia(tabId);
    [...map.values()].filter((m) => m.type === "stream" || m.type === "video").sort((a, b) => (b.size || 0) - (a.size || 0))
      .slice(0, 6).forEach((m) => push({ url: m.url, type: m.type, size: m.size, mime: m.mime || "" }));
  }
  const cookieJarData = msg.post ? await cookieJar(msg.post) : [];
  return { url: page, page, title, candidates: candidates.slice(0, 16), network: IS_TOR ? "tor" : "",
    cookieJar: cookieJarData.length ? cookieJarData : undefined };
}

/* ------------------------------------------------------------ notificações e envio */
function notify(message) {
  chrome.notifications.create({ type: "basic", iconUrl: "icons/icon128.png", title: "Vortex", message, priority: 0 });
}

const IS_TOR = typeof VORTEX_BUILD !== "undefined" && VORTEX_BUILD.browser === "tor";

async function addToVortex(payload) {
  if (IS_TOR) payload.network = "tor";   // o Vortex baixa pela rede Tor (não expõe o IP e abre .onion)
  const batchVideo = payload.mode === "batch" && [...(payload.batch || []), ...(payload.groups || []).flatMap((g) => (g && g.batch) || [])]
    .some((b) => b && b.via === "video");
  // lote de mídias de um post: as imagens são links diretos (sem cookies); vídeos pelo yt-dlp usam a sessão do site
  if (payload.mode !== "video" && payload.mode !== "batch" && !payload.cookies) payload.cookies = await cookieHeader(payload.url);
  if (payload.mode === "video" || batchVideo) { const jar = await cookieJar(payload.url); if (jar.length) payload.cookieJar = jar; }
  payload.userAgent = navigator.userAgent;
  let res = await vortexCall("/add", payload);
  if (!res.ok && res.code === "unpaired") {
    const paired = await pairWithVortex();
    if (paired.ok) res = await vortexCall("/add", payload);
  }
  if (!res.ok) notify(res.error);
  return res;
}

let prefsCache = { at: 0, data: null };
async function prefs() {
  if (prefsCache.data && Date.now() - prefsCache.at < 15000) return prefsCache.data;
  const res = await vortexCall("/prefs", {});
  if (res.ok) prefsCache = { at: Date.now(), data: res };
  return res;
}

/* ------------------------------------------------------------ mensagens (popup e botão sobre o vídeo) */
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  (async () => {
    const tabId = msg.tabId ?? sender.tab?.id ?? -1;
    switch (msg.type) {
      case "media-list": {
        const map = await tabMedia(tabId);
        return reply([...map.values()].sort((a, b) => (b.size || 0) - (a.size || 0)));
      }
      case "links": {
        for (const l of msg.items || []) record(tabId, { url: l.url, type: l.type, size: 0, name: l.name, page: sender.tab?.url || "" });
        return reply(true);
      }
      case "prefs": return reply(await prefs());
      case "probe": {
        const req = await buildProbe(tabId, msg, sender);
        if (msg.prefetch) req.prefetch = true;   // pré-análise ao passar o mouse: o Vortex começa antes do clique
        if (msg.quick && typeof msg.quick === "object") req.quick = msg.quick;   // dados lidos na página: painel na hora
        let res = await vortexCall("/probe", req);
        if (!res.ok && res.code === "unpaired") { const p = await pairWithVortex(); if (p.ok) res = await vortexCall("/probe", req); }
        if (res && res.ok && !res.pageTitle) res.pageTitle = req.title;
        return reply(res);
      }
      case "add": { prefsCache.at = 0; return reply(await addToVortex(msg.payload)); }
      case "check": {   // mídias de um post já baixadas (o painel de lote marca essas)
        const keys = (msg.keys || []).map(String).slice(0, 500);
        if (!keys.length) return reply({ ok: true, done: [] });
        return reply(await vortexCall("/check", { keys }));
      }
      case "pair": return reply(await pairWithVortex());
      case "status": {
        selfUpdate();
        const cfg = await getConfig();
        const online = await pingVortex(cfg);
        let paired = false;
        if (online && cfg.token) paired = (await vortexCall("/prefs", {})).ok;
        return reply({ online, paired, overlay: cfg.overlay, extVersion: chrome.runtime.getManifest().version, appVersion: online ? globalThis.vortexAppVersion || "" : "" });
      }
      case "config": return reply(await getConfig());
      case "ctx-image": {
        // Botão direito numa imagem: "Copiar endereço" faz o Vortex baixar; "Salvar imagem como" continua no navegador.
        const urls = (msg.urls || []).filter((u) => /^https?:/i.test(u)).slice(0, 4);
        if (!urls.length) return reply(false);
        urls.forEach(rememberCtx);
        const page = msg.page || sender.tab?.url || "";
        vortexCall("/hint", { kind: "image", urls, page, referer: page, title: sender.tab?.title || "",
          cookies: await cookieHeader(urls[0]), userAgent: navigator.userAgent, network: IS_TOR ? "tor" : "" }).catch(() => {});
        return reply(true);
      }
      case "hide-site": {
        const cfg = await getConfig();
        const list = cfg.overlayHiddenSites.split(",").map((x) => x.trim()).filter(Boolean);
        if (msg.host && !list.includes(msg.host)) list.push(msg.host);
        await chrome.storage.local.set({ overlayHiddenSites: list.join(", ") });
        return reply(true);
      }
      case "show-site": {
        const cfg = await getConfig();
        const host = String(msg.host || "").replace(/^www\./, "");
        const list = cfg.overlayHiddenSites.split(",").map((x) => x.trim()).filter((h) => h && h.replace(/^www\./, "") !== host && !host.endsWith("." + h.replace(/^www\./, "")));
        await chrome.storage.local.set({ overlayHiddenSites: list.join(", ") });
        return reply(true);
      }
      case "open-options": chrome.runtime.openOptionsPage(); return reply(true);
      case "yt-data": {   // dados do player do YouTube, lidos no "mundo" da página (o script de conteúdo não alcança)
        if (!chrome.scripting || !chrome.scripting.executeScript || typeof vortexYtData !== "function" || !sender.tab) return reply("");
        try {
          const [r] = await chrome.scripting.executeScript({ target: { tabId: sender.tab.id, frameIds: [sender.frameId || 0] }, world: "MAIN",
            func: vortexYtData, args: [String(msg.token || "")] });
          return reply(r && typeof r.result === "string" ? r.result : "");
        } catch { return reply(""); }
      }
      case "ig-data": {   // stories que a própria página do Instagram carregou (guardados pelo igpage.js)
        if (!chrome.scripting || !chrome.scripting.executeScript || !sender.tab) return reply("");
        try {
          const [r] = await chrome.scripting.executeScript({ target: { tabId: sender.tab.id, frameIds: [sender.frameId || 0] }, world: "MAIN",
            func: (user, hl) => (window.__vortexIg ? window.__vortexIg.get(user, hl) : ""), args: [String(msg.user || ""), String(msg.highlight || "")] });
          return reply(r && typeof r.result === "string" ? r.result : "");
        } catch { return reply(""); }
      }
      case "ctx-target": {   // sobre um link: só "Baixar link com Vortex"
        const visible = !msg.link;
        for (const id of ["vortex-gif", "vortex-page", "vortex-media"]) {
          try { chrome.contextMenus.update(id, { visible }, () => void chrome.runtime.lastError); } catch { /* menu ainda não criado */ }
        }
        return reply(true);
      }
      case "x-data": {   // posts com mídia que a própria página do X carregou (guardados pelo xpage.js)
        if (!chrome.scripting || !chrome.scripting.executeScript || !sender.tab) return reply("");
        const target = { tabId: sender.tab.id, frameIds: [sender.frameId || 0] };
        const ids = Array.isArray(msg.ids) ? msg.ids.map(String).slice(0, 400) : null;
        try {
          let [r] = await chrome.scripting.executeScript({ target, world: "MAIN", func: (i) => (window.__vortexX ? window.__vortexX.get(i) : null), args: [ids] });
          if (!r || r.result == null) {
            // aba aberta antes de instalar/atualizar a extensão: coloca o leitor agora (ele lê o que já está na tela)
            await chrome.scripting.executeScript({ target, world: "MAIN", files: ["xpage.js"] });
            [r] = await chrome.scripting.executeScript({ target, world: "MAIN", func: (i) => (window.__vortexX ? window.__vortexX.get(i) : ""), args: [ids] });
          }
          return reply(r && typeof r.result === "string" ? r.result : "");
        } catch { return reply(""); }
      }
      case "x-tweet": {   // reserva: as mídias de um post público pelo serviço de embeds do X (sem login, sem a sua conta)
        return reply(await xSyndication(String(msg.id || "")));
      }
      case "version": {
        const mine = chrome.runtime.getManifest().version;
        if (msg.have && msg.have !== mine) selfUpdate(true);   // a página já tem a versão nova: recarrega o fundo
        return reply(mine);
      }
      default: return reply(null);
    }
  })();
  return true;
});

/* ------------------------------------------------------------ menus e atalho */
chrome.runtime.onInstalled.addListener(async (details) => {
  chrome.contextMenus.removeAll(() => {
    // Em imagens e vídeos o Vortex mostra só "Salvar como GIF" — sozinho, o item aparece solto no menu (sem submenu).
    chrome.contextMenus.create({ id: "vortex-gif", title: "Salvar como GIF (Vortex)", contexts: ["image", "video"] });
    chrome.contextMenus.create({ id: "vortex-link", title: "Baixar link com Vortex", contexts: ["link"] });
    chrome.contextMenus.create({ id: "vortex-media", title: "Baixar este áudio com Vortex", contexts: ["audio"] });
    chrome.contextMenus.create({ id: "vortex-page", title: "Baixar vídeo desta página com Vortex", contexts: ["page", "frame"] });
  });
  if (details.reason === "install" || details.reason === "update") injectOpenTabs();
  await pairingReady;   // pacotes do Firefox/Tor já chegam conectados: nada de pedir "Permitir?" de novo
  const cfg = await getConfig();
  if (!cfg.token) pairWithVortex();
  if (details.reason === "install") chrome.runtime.openOptionsPage();
});

/* Depois de instalar ou atualizar, as abas que já estavam abertas ficam com a cópia antiga do script (desligada da
   extensão) — era o que fazia o botão acusar "versão antiga". A versão nova é colocada nelas na hora; a antiga sai. */
async function injectOpenTabs() {
  let list = [];
  try { list = await chrome.tabs.query({}); } catch { return; }
  const gecko = typeof VORTEX_BUILD !== "undefined" && VORTEX_BUILD.browser !== "chromium";
  for (const t of list) {
    if (t.id == null || t.id < 0 || t.discarded || !/^https?:/i.test(t.url || "")) continue;
    try {
      if (!gecko && chrome.scripting && chrome.scripting.executeScript) {
        if (/^https:\/\/www\.instagram\.com\//.test(t.url || "")) {   // passa a guardar os stories que a aba carregar daqui em diante
          await chrome.scripting.executeScript({ target: { tabId: t.id }, files: ["igpage.js"], world: "MAIN" }).catch(() => {});
        }
        if (/^https:\/\/(?:mobile\.)?(?:x|twitter)\.com\//.test(t.url || "")) {   // passa a guardar os posts que a aba carregar
          await chrome.scripting.executeScript({ target: { tabId: t.id }, files: ["xpage.js"], world: "MAIN" }).catch(() => {});
        }
        await chrome.scripting.executeScript({ target: { tabId: t.id, allFrames: true }, files: ["content.js"] });
      } else if (chrome.tabs.executeScript) {
        await chrome.tabs.executeScript(t.id, { file: "ytdata.js", allFrames: true });
        await chrome.tabs.executeScript(t.id, { file: "content.js", allFrames: true });
      }
    } catch { /* página sem permissão (loja de extensões, página interna…) */ }
  }
}

/* Página ou frame de player: analisa como o botão faz (post do feed, frames, arquivo de vídeo real encontrado). */
async function smartAdd(tab, info, extra = {}) {
  const referer = tab?.url || "";
  const frame = info.frameUrl || "";
  const req = await buildProbe(tab?.id ?? -1, { page: referer, frame, top: !frame, feed: false }, { frameId: info.frameId || 0 });
  const res = await vortexCall("/probe", req);
  const meta = { page_title: tab?.title || "", title: tab?.title || "", page_url: referer };
  if (res && res.ok && res.kind === "file") return addToVortex({ url: res.url, referer, page: referer, mode: "http", meta: { ...meta, title: res.title }, ...extra });
  if (res && res.ok) return addToVortex({ url: res.source || res.url, page: res.page || referer, mode: "video", meta: { ...meta, title: res.title, thumbnail: res.thumbnail }, ...extra });
  return addToVortex({ url: frame || info.pageUrl || referer, page: referer, mode: "video", meta, ...extra });
}

chrome.contextMenus.onClicked.addListener((info, tab) => {
  const referer = tab?.url || "";
  if (info.menuItemId === "vortex-gif") {
    const meta = { page_title: tab?.title || "", title: tab?.title || "" };
    const direct = info.srcUrl && /^https?:/i.test(info.srcUrl);
    // Vídeo de streaming (blob:) não tem arquivo direto: acha o vídeo da página e converte.
    if (!direct) return smartAdd(tab, info, { convert: "gif" });
    return addToVortex({ url: info.srcUrl, referer, page: referer, mode: "http", convert: "gif", meta });
  }
  if (info.menuItemId === "vortex-link" && info.linkUrl) addToVortex({ url: info.linkUrl, referer, page: referer, mode: "auto" });
  else if (info.menuItemId === "vortex-media" && info.srcUrl) {
    if (/^(blob|data):/.test(info.srcUrl)) smartAdd(tab, info);
    else addToVortex({ url: info.srcUrl, referer, page: referer, mode: info.mediaType === "image" ? "http" : "auto" });
  } else if (info.menuItemId === "vortex-page") smartAdd(tab, info);
});

chrome.commands.onCommand.addListener(async (command) => {
  if (command !== "send-page") return;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.url) addToVortex({ url: tab.url, page: tab.url, mode: "video" });
});

/* ------------------------------------------------------------ captura de downloads do navegador */
const extOf = (name) => (/\.([a-z0-9]{1,8})$/i.exec(name || "")?.[1] || "").toLowerCase();
const IMAGE_EXT = new Set(["jpg", "jpeg", "png", "gif", "webp", "avif", "bmp", "svg", "ico", "heic", "tif", "tiff", "jfif"]);
const ctxImages = new Map();   // imagens clicadas com o botão direito há pouco (url -> quando)
function rememberCtx(url) {
  const now = Date.now();
  for (const [u, t] of ctxImages) if (now - t > 120000) ctxImages.delete(u);
  if (url) ctxImages.set(url, now);
}
const fromImageMenu = (...urls) => urls.some((u) => u && ctxImages.has(u) && Date.now() - ctxImages.get(u) < 120000);

chrome.downloads.onCreated.addListener(async (item) => {
  const cfg = await cachedConfig();
  if (!cfg.intercept || !cfg.token) return;
  if (item.byExtensionId && item.byExtensionId === MY_ID) return;
  const url = item.finalUrl || item.url;
  if (!/^https?:/i.test(url) || item.state !== "in_progress") return;
  if (cfg.minSizeKB > 0 && item.totalBytes > 0 && item.totalBytes < cfg.minSizeKB * 1024) return;
  const name = (item.filename || "").split(/[\\/]/).pop();
  // "Salvar imagem como…" (e imagens em geral, salvo se você ligar nas opções) não vão para o Vortex.
  if (fromImageMenu(item.url, item.finalUrl)) return;
  let pathExt = ""; try { pathExt = extOf(new URL(url).pathname); } catch { /* ignora */ }
  if (!cfg.captureImages && (/^image\//i.test(item.mime || "") || IMAGE_EXT.has(extOf(name)) || IMAGE_EXT.has(pathExt))) return;
  const ignored = cfg.ignoreExts.split(",").map((e) => e.trim().toLowerCase().replace(/^\./, "")).filter(Boolean);
  let ext = extOf(name); try { ext = ext || extOf(new URL(url).pathname); } catch { /* ignora */ }
  if (ext && ignored.includes(ext)) return;
  if (!(await pingVortex(cfg))) return; // Vortex fechado: o navegador baixa normalmente

  try { await chrome.downloads.cancel(item.id); } catch { return; }
  const [after] = await chrome.downloads.search({ id: item.id });
  if (after && after.state === "complete") return;
  chrome.downloads.erase({ id: item.id }).catch(() => {});

  const res = await addToVortex({ url, referer: item.referrer || "", page: item.referrer || "", filename: name, fileSize: item.totalBytes || item.fileSize || 0, mode: "http" });
  if (!res.ok) chrome.downloads.download({ url }).catch(() => {});
});

/* ------------------------------------------------------------ Firefox / Tor Browser */
// Pacotes instalados pelo próprio Vortex já vêm conectados (pair.json com o token).
const pairingReady = (async () => {
  try {
    const cfg = await getConfig();
    if (cfg.token) return;
    const r = await fetch(chrome.runtime.getURL("pair.json"));
    if (!r.ok) return;
    const p = await r.json();
    if (p && p.token) await chrome.storage.local.set({ token: p.token, port: p.port || cfg.port });
  } catch { /* sem pareamento embutido */ }
  hello();
})();

/* O Vortex atualiza a pasta da extensão junto com o programa. Nos navegadores baseados no Chrome a extensão roda
   dessa pasta: quando o manifest no disco tem outra versão, ela se recarrega sozinha (nada de recarregar à mão). */
let lastSelfCheck = 0;
async function selfUpdate(force = false) {
  if (!force && Date.now() - lastSelfCheck < 30000) return false;
  lastSelfCheck = Date.now();
  try {
    const r = await fetch(chrome.runtime.getURL("manifest.json"), { cache: "no-store" });
    const disk = await r.json();
    if (disk && disk.version && disk.version !== chrome.runtime.getManifest().version) {
      console.warn(`Vortex: extensão atualizada no disco (${disk.version}); recarregando`);
      chrome.runtime.reload();
      return true;
    }
  } catch { /* pacote instalado (Firefox/Tor): atualiza pelo botão Reinstalar do Vortex */ }
  return false;
}

async function hello() {
  if (await selfUpdate(true)) return;
  const cfg = await getConfig();
  if (!cfg.token) return;
  let incognito = null;
  try { if (typeof browser !== "undefined" && browser.extension && browser.extension.isAllowedIncognitoAccess) incognito = await browser.extension.isAllowedIncognitoAccess(); } catch { /* */ }
  const res = await vortexCall("/prefs", { hello: true, browser: browserName(), version: chrome.runtime.getManifest().version, incognito });
  if (res.ok) prefsCache = { at: Date.now(), data: res };
  else console.warn(`Vortex: sem conexão com o programa (${res.code || ""} ${res.error || ""})`);
}
if (chrome.runtime.onStartup) chrome.runtime.onStartup.addListener(() => { hello(); });

// No Tor Browser, tudo — inclusive 127.0.0.1 — vai para a rede Tor, que recusa o próprio computador, e o navegador
// não deixa extensões pedirem conexão "direta". Por isso as chamadas desta extensão ao Vortex usam o próprio Vortex
// como proxy: a conexão vai direto para 127.0.0.1:<porta> e só ele responde. As páginas continuam sem acesso ao
// seu computador e todo o resto continua pela rede Tor.
if (IS_TOR && typeof browser !== "undefined" && browser.proxy && browser.proxy.onRequest) {
  const mine = chrome.runtime.getURL("");
  browser.proxy.onRequest.addListener(async (req) => {
    const cfg = await cachedConfig();
    const fromMe = (req.originUrl || req.documentUrl || "").startsWith(mine) || (!req.originUrl && req.tabId === -1);
    let port = ""; try { port = new URL(req.url).port; } catch { /* */ }
    if (fromMe && port === String(cfg.port)) return { type: "http", host: "127.0.0.1", port: Number(cfg.port) };
    return undefined;
  }, { urls: ["http://127.0.0.1/*"] });
}


/* ------------------------------------------------------------ X: mídias de um post pelo serviço público de embeds
   (o mesmo que mostra posts incorporados em outros sites). Reserva para quando a página não entregou a lista: só posts
   públicos; nada da sua conta é enviado. */
function xMedia(m, n) {
  if (!m || typeof m !== "object") return null;
  const o = m.original_info || {}, w = Number(o.width) || 0, h = Number(o.height) || 0;
  const poster = typeof m.media_url_https === "string" ? m.media_url_https : "";
  if (m.type === "photo") {
    const p = /^(https:\/\/pbs\.twimg\.com\/media\/([\w-]+))\.(jpe?g|png|webp)$/i.exec(poster);
    if (!p) return null;
    const fmt = p[3].toLowerCase().replace("jpeg", "jpg");
    return { n, type: "image", mid: p[2], url: `${p[1]}?format=${fmt}&name=orig`, thumb: `${p[1]}?format=${fmt}&name=small`, ext: fmt, w, h };
  }
  if (m.type === "video" || m.type === "animated_gif") {
    const v = ((m.video_info && m.video_info.variants) || []).filter((x) => x && x.content_type === "video/mp4" && /^https:\/\/video\.twimg\.com\//.test(x.url || ""))
      .sort((a, b) => (Number(b.bitrate) || 0) - (Number(a.bitrate) || 0));
    const thumb = /^https:\/\/pbs\.twimg\.com\//.test(poster) ? `${poster}${poster.includes("?") ? "&" : "?"}name=small` : "";
    return { n, type: "video", gif: m.type === "animated_gif", url: v.length ? v[0].url : "", thumb, ext: "mp4", w, h,
      duration: Math.round((Number(m.video_info && m.video_info.duration_millis) || 0) / 100) / 10 };
  }
  return null;
}
async function xSyndication(id) {
  if (!/^\d{5,25}$/.test(id)) return null;
  const token = ((Number(id) / 1e15) * Math.PI).toString(36).replace(/(0+|\.)/g, "");
  try {
    const r = await fetch(`https://cdn.syndication.twimg.com/tweet-result?id=${id}&lang=en&token=${token}`, { credentials: "omit" });
    if (!r.ok) return null;
    const j = await r.json();
    if (!j || j.__typename !== "Tweet") return null;
    const media = (Array.isArray(j.mediaDetails) ? j.mediaDetails : []).map((m, i) => xMedia(m, i + 1)).filter(Boolean);
    if (!media.length) return null;
    const u = j.user || {};
    return { id, user: u.screen_name || "", name: u.name || "", text: String(j.text || "").replace(/\s*https:\/\/t\.co\/\w+\s*$/, ""),
      t: Date.parse(j.created_at || "") || 0, media, via: "embed" };
  } catch { return null; }
}
