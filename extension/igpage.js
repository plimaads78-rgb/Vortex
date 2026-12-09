// Vortex — na própria página do Instagram (mundo da página, desde o início do carregamento): guarda os stories que o
// próprio site carrega para mostrar na tela. Assim o botão sabe quais são as mídias de um story aberto pela barra do
// feed mesmo quando o Instagram recusa a API (ex.: reels_media 500). Só lê as respostas que a página já recebeu:
// não muda nada nelas, não faz pedidos e não envia nada para lugar nenhum. Os dados ficam só na memória desta aba.
(() => {
  if (window.__vortexIg) return;
  const reels = new Map();   // perfil (ou "highlight:ID") → { user, items: Map(número → mídia), t }
  const media = (i) => i && typeof i === "object" && (i.image_versions2 || i.video_versions) && (i.pk || i.id);
  function keep(o) {
    const u = o.user;
    if (!u || typeof u !== "object" || !u.username) return;    // stories têm o dono no próprio grupo (posts não)
    const items = o.items.filter(media);
    if (!items.length) return;
    const key = /^highlight:/.test(String(o.id || "")) ? String(o.id) : String(u.username);
    let r = reels.get(key);
    if (!r) {
      r = { user: { username: String(u.username), full_name: String(u.full_name || ""), pk: String(u.pk || u.id || "") },
        title: String(o.title || ""), items: new Map(), t: 0 };
      reels.set(key, r);
    }
    for (const it of items) r.items.set(String(it.pk || it.id).split("_")[0], it);
    r.t = Date.now();
    if (reels.size > 80) {   // memória limitada: descarta o mais antigo
      let old = null;
      for (const [k, v] of reels) if (!old || v.t < reels.get(old).t) old = k;
      reels.delete(old);
    }
  }
  function scan(root) {
    const stack = [root];
    for (let n = 0; stack.length && n < 250000; n++) {
      const o = stack.pop();
      if (!o || typeof o !== "object") continue;
      if (Array.isArray(o.items) && o.user && o.items.some(media)) { try { keep(o); } catch (e) { /* */ } continue; }
      for (const k in o) { const v = o[k]; if (v && typeof v === "object") stack.push(v); }
    }
  }
  function eat(body) {
    if (!body) return;
    if (typeof body === "object") return scan(body);
    const text = String(body);
    if (text.length > 2e7 || !/image_versions2|video_versions/.test(text)) return;
    const clean = text.replace(/^for \(;;\);/, "");
    try { return scan(JSON.parse(clean)); } catch (e) { /* respostas em partes: um JSON por linha */ }
    for (const line of clean.split(/\r?\n/)) { const l = line.trim(); if (l[0] === "{") { try { scan(JSON.parse(l)); } catch (e) { /* */ } } }
  }
  const watched = (u) => /\/graphql|\/api\/v1\//.test(String(u || ""));

  const ofetch = window.fetch;
  if (typeof ofetch === "function") {
    window.fetch = function (input) {
      const p = ofetch.apply(this, arguments);
      try {
        const url = typeof input === "string" ? input : input && input.url;
        if (watched(url)) p.then((res) => { try { res.clone().text().then(eat, () => {}); } catch (e) { /* */ } }, () => {});
      } catch (e) { /* */ }
      return p;
    };
  }
  const XP = XMLHttpRequest.prototype, xopen = XP.open, xsend = XP.send;
  XP.open = function (method, url) { try { this.__vortexUrl = url; } catch (e) { /* */ } return xopen.apply(this, arguments); };
  XP.send = function () {
    try {
      if (watched(this.__vortexUrl)) {
        this.addEventListener("load", function () {
          try {
            const t = this.responseType;
            eat(t === "" || t === "text" ? this.responseText : t === "json" ? this.response : null);
          } catch (e) { /* */ }
        });
      }
    } catch (e) { /* */ }
    return xsend.apply(this, arguments);
  };

  // o que a extensão consulta (pelo fundo dela, no mundo da página): as mídias guardadas de um perfil ou destaque
  Object.defineProperty(window, "__vortexIg", { value: {
    get(user, highlight) {
      const r = reels.get(highlight ? `highlight:${highlight}` : String(user || ""));
      if (!r) return "";
      const items = [...r.items.values()].sort((a, b) => (a.taken_at || 0) - (b.taken_at || 0));
      return JSON.stringify({ user: r.user, title: r.title, items });
    },
  } });
})();
