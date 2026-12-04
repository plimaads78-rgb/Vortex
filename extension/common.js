// Funções compartilhadas (service worker, popup e opções).
const VORTEX_DEFAULTS = {
  port: 47321,
  token: "",
  intercept: true,
  minSizeKB: 0,
  ignoreExts: "",
  overlay: true,
  overlayMode: "hotcorner",    // "hotcorner" (perto do canto) | "hover" | "always"
  overlayCorner: "tl",         // canto do vídeo: tl | tr | bl | br
  overlayHiddenSites: "",
  captureImages: false,        // imagens baixadas pelo navegador ficam com ele ("Salvar imagem como")
  filters: { video: true, audio: true, doc: true, image: false },
  imageMinKB: 80,
};

async function getConfig() {
  const stored = await chrome.storage.local.get(VORTEX_DEFAULTS);
  return { ...VORTEX_DEFAULTS, ...stored, filters: { ...VORTEX_DEFAULTS.filters, ...(stored.filters || {}) } };
}

function hostOf(url) {
  try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return ""; }
}

async function pingVortex(cfg) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 1200);
  try {
    const r = await fetch(`http://127.0.0.1:${cfg.port}/ping`, { signal: ctrl.signal });
    const j = await r.json();
    globalThis.vortexAppVersion = j.version || "";
    return j.app === "Vortex";
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

function browserName() {
  const build = typeof VORTEX_BUILD !== "undefined" ? VORTEX_BUILD.browser : "chromium";
  if (build === "tor") return "Tor Browser";
  const ua = navigator.userAgent;
  if (build === "firefox" || /Firefox\//.test(ua)) return "Firefox";
  if (/Edg\//.test(ua)) return "Edge";
  if (/OPR\//.test(ua)) return /OPRGX|Opera GX/i.test(ua) ? "Opera GX" : "Opera";
  if (/Vivaldi/.test(ua)) return "Vivaldi";
  if (navigator.brave) return "Brave";
  return "Chrome";
}

// Pareamento: o Vortex mostra "Permitir?" na janela; ao aprovar, devolve o token.
async function pairWithVortex() {
  const cfg = await getConfig();
  const browser = browserName();
  try {
    const r = await fetch(`http://127.0.0.1:${cfg.port}/pair`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ browser }),
    });
    const data = await r.json().catch(() => ({}));
    if (r.ok && data.token) {
      await chrome.storage.local.set({ token: data.token });
      return { ok: true };
    }
    return { ok: false, error: data.error || "Conexão recusada no Vortex." };
  } catch {
    return { ok: false, error: "O Vortex não está aberto neste computador." };
  }
}

async function vortexCall(route, body) {
  const cfg = await getConfig();
  if (!cfg.token) return { ok: false, code: "unpaired", error: "Extensão ainda não conectada ao Vortex." };
  try {
    const r = await fetch(`http://127.0.0.1:${cfg.port}${route}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Vortex-Token": cfg.token },
      body: JSON.stringify(body || {}),
    });
    const data = await r.json().catch(() => ({}));
    if (r.status === 401) return { ok: false, code: "unpaired", error: "Conecte a extensão de novo ao Vortex." };
    if (!r.ok) return { ok: false, error: data.error || `Erro ${r.status}` };
    return { ok: true, ...data };
  } catch (e) {
    console.warn("Vortex: falha ao chamar o programa:", String(e && e.message || e));
    return { ok: false, code: "offline", error: "O Vortex não está aberto neste computador." };
  }
}

/* Sites que mostram certos posts só para quem está logado (ex.: posts restritos no X).
   Para eles, o Vortex recebe os cookies do próprio navegador — usados só na memória, para aquele download. */
const LOGIN_SITES = /(^|\.)(x\.com|twitter\.com|instagram\.com|tiktok\.com|facebook\.com|threads\.net|threads\.com|reddit\.com|bsky\.app)$/i;
async function cookieJar(url) {
  let host = ""; try { host = new URL(url).hostname; } catch { return []; }
  if (!LOGIN_SITES.test(host)) return [];
  const urls = [url];
  if (/(^|\.)(x|twitter)\.com$/i.test(host)) urls.push("https://x.com/", "https://twitter.com/");
  const out = []; const seen = new Set();
  for (const u of urls) {
    try {
      for (const c of await chrome.cookies.getAll({ url: u })) {
        const k = `${c.domain}|${c.path}|${c.name}`; if (seen.has(k)) continue; seen.add(k);
        out.push({ domain: c.domain, hostOnly: !!c.hostOnly, path: c.path, secure: !!c.secure, httpOnly: !!c.httpOnly,
          expirationDate: c.expirationDate || 0, name: c.name, value: c.value });
      }
    } catch { /* sem permissão */ }
  }
  return out;
}

async function cookieHeader(url) {
  try {
    const list = await chrome.cookies.getAll({ url });
    return list.map((c) => `${c.name}=${c.value}`).join("; ");
  } catch {
    return "";
  }
}
