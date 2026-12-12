// Vortex — na própria página do X (mundo da página, desde o início do carregamento): guarda os posts com mídia que o
// próprio site carrega para mostrar na tela (perfil, linha do tempo, busca, salvos, listas). É o que permite baixar em
// lote as imagens e os vídeos de um perfil ou da página: fotos no tamanho original e o MP4 de maior qualidade de cada
// vídeo. Só lê as respostas que a página já recebeu: não muda nada nelas, não faz pedidos e não envia nada para lugar
// nenhum. Os dados ficam só na memória desta aba.
(() => {
  if (window.__vortexX) return;
  const posts = new Map();   // id do post → { id, user, name, text, t, page, seen, media }
  const MAX = 5000;
  const str = (v) => (typeof v === "string" ? v : "");
  // "página" de um endereço: os posts guardados lembram em qual página chegaram
  const pageKey = (path) => {
    const p = String(path || "").replace(/\/+$/, "") || "/";
    let m;
    if ((m = /^\/([A-Za-z0-9_]{1,15})\/status\/(\d+)/.exec(p))) return `status:${m[2]}`;
    if ((m = /^\/i\/lists\/(\d+)/.exec(p))) return `list:${m[1]}`;
    if (/^\/i\/bookmarks/.test(p)) return "bookmarks";
    if (/^\/(home|search|explore|notifications)\b/.test(p)) return p.split("/")[1];
    if ((m = /^\/([A-Za-z0-9_]{1,15})(?:\/(media|with_replies|highlights|articles|likes|superfollows))?$/.exec(p))) return `user:${m[1].toLowerCase()}${m[2] === "likes" ? ":likes" : ""}`;
    return p;
  };
  function userOf(t) {
    const u = t.core && t.core.user_results && t.core.user_results.result;
    if (!u || typeof u !== "object") return { user: "", name: "" };
    const c = u.core || {}, l = u.legacy || {};
    return { user: str(c.screen_name) || str(l.screen_name), name: str(c.name) || str(l.name) };
  }
  function mediaOf(m, n) {
    if (!m || typeof m !== "object") return null;
    const o = m.original_info || {}, w = Number(o.width) || 0, h = Number(o.height) || 0;
    const poster = str(m.media_url_https);
    if (m.type === "photo") {
      const p = /^(https:\/\/pbs\.twimg\.com\/media\/([\w-]+))\.(jpe?g|png|webp)$/i.exec(poster);
      if (!p) return null;
      const fmt = p[3].toLowerCase().replace("jpeg", "jpg");
      return { n, type: "image", mid: p[2], url: `${p[1]}?format=${fmt}&name=orig`, thumb: `${p[1]}?format=${fmt}&name=small`, ext: fmt, w, h };
    }
    if (m.type === "video" || m.type === "animated_gif") {
      const v = (m.video_info && Array.isArray(m.video_info.variants) ? m.video_info.variants : [])
        .filter((x) => x && x.content_type === "video/mp4" && /^https:\/\/video\.twimg\.com\//.test(str(x.url)))
        .sort((a, b) => (Number(b.bitrate) || 0) - (Number(a.bitrate) || 0));
      const thumb = /^https:\/\/pbs\.twimg\.com\//.test(poster) ? `${poster}${poster.includes("?") ? "&" : "?"}name=small` : "";
      return { n, type: "video", gif: m.type === "animated_gif", url: v.length ? str(v[0].url) : "", thumb, ext: "mp4", w, h,
        duration: Math.round((Number(m.video_info && m.video_info.duration_millis) || 0) / 100) / 10 };
    }
    return null;
  }
  function keep(t) {
    const L = t.legacy;
    if (!L || typeof L !== "object" || L.retweeted_status_result || L.retweeted_status || L.retweeted_status_id_str) return;   // repost: a mídia é do original (vem à parte)
    const id = str(t.rest_id) || str(L.id_str);
    if (!/^\d{5,25}$/.test(id)) return;
    const list = (L.extended_entities && L.extended_entities.media) || (L.entities && L.entities.media) || [];
    if (!Array.isArray(list) || !list.length) return;
    // mídia emprestada de outro post (o X repete a do post original): fica só com o dono
    const media = list.map((m, i) => (!m.source_status_id_str || m.source_status_id_str === id ? mediaOf(m, i + 1) : null)).filter(Boolean);
    if (!media.length) return;
    const who = userOf(t), old = posts.get(id);
    const note = t.note_tweet && t.note_tweet.note_tweet_results && t.note_tweet.note_tweet_results.result;
    const text = (str(note && note.text) || str(L.full_text)).replace(/\s*https:\/\/t\.co\/\w+\s*$/, "");
    posts.set(id, { id, user: who.user || (old ? old.user : ""), name: who.name || (old ? old.name : ""), text, t: Date.parse(str(L.created_at)) || 0,
      page: old ? old.page : pageKey(location.pathname), seen: Date.now(), media });
    if (posts.size > MAX) {   // memória limitada: sai o visto há mais tempo
      let oldK = null, oldT = Infinity;
      for (const [k, v] of posts) if (v.seen < oldT) { oldT = v.seen; oldK = k; }
      posts.delete(oldK);
    }
  }
  function scan(root) {
    const stack = [root];
    for (let n = 0; stack.length && n < 400000; n++) {
      const o = stack.pop();
      if (!o || typeof o !== "object") continue;
      if (o.promotedMetadata) continue;                     // anúncio na linha do tempo: nunca entra
      if (o.rest_id && o.legacy && typeof o.legacy === "object") { try { keep(o); } catch (e) { /* */ } }
      for (const k in o) { const v = o[k]; if (v && typeof v === "object") stack.push(v); }
    }
  }
  function eat(body) {
    if (!body) return;
    if (typeof body === "object") return scan(body);
    const text = String(body);
    if (text.length > 3e7 || !/extended_entities|media_url_https/.test(text)) return;
    try { scan(JSON.parse(text)); } catch (e) { /* não é JSON */ }
  }
  const watched = (u) => /\/i\/api\/graphql\/|\/graphql\/[\w-]+\/|\/i\/api\/2\/|\/i\/api\/1\.1\//.test(String(u || ""));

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

  /* Posts que já estão na tela: os dados de cada post também ficam nos componentes da própria página (React). Assim o
     lote funciona mesmo para o que carregou antes desta cópia do script (aba aberta antes de instalar ou atualizar a
     extensão) e para o carrossel de mídias, que só desenha parte das fotos. Só leitura, nada é pedido ao site. */
  const fiberOf = (el) => { for (const k of Object.keys(el)) if (k.startsWith("__reactFiber$") || k.startsWith("__reactInternalInstance$")) return el[k]; return null; };
  const SKIP = new Set(["return", "child", "sibling", "stateNode", "_owner", "alternate", "_store", "ref", "children"]);
  function asTweet(o) {
    if (o.rest_id && o.legacy && typeof o.legacy === "object") return o;
    // forma "achatada" (store da página): os campos do legacy direto no objeto e o autor em "user"
    if (typeof o.id_str === "string" && (o.extended_entities || o.entities) && ("full_text" in o || "text" in o || "created_at" in o)) {
      const u = o.user && typeof o.user === "object" ? o.user : null;
      return { rest_id: o.id_str, legacy: o, core: { user_results: { result: { legacy: u || {} } } }, note_tweet: o.note_tweet };
    }
    return null;
  }
  function dig(root, budget) {
    const seen = new Set(), queue = [[root, 0]];
    let found = 0;
    while (queue.length && budget.n-- > 0) {
      const [o, d] = queue.shift();
      if (!o || typeof o !== "object" || seen.has(o) || (typeof Node !== "undefined" && o instanceof Node)) continue;
      seen.add(o);
      const t = asTweet(o);
      if (t) { try { keep(t); found++; } catch (e) { /* */ } }
      if (d >= 4) continue;
      for (const k in o) {
        if (SKIP.has(k)) continue;
        let v; try { v = o[k]; } catch (e) { continue; }
        if (v && typeof v === "object") queue.push([v, d + 1]);
      }
    }
    return found;
  }
  const harvested = new WeakMap();
  function harvest() {
    for (const art of document.querySelectorAll("article")) {
      const sig = [...art.querySelectorAll('a[href*="/status/"]')].map((a) => a.getAttribute("href")).join(" ");
      if (harvested.get(art) === sig) continue;
      let f = fiberOf(art), got = 0, after = 0;
      const budget = { n: 2500 };
      for (let i = 0; f && i < 30 && budget.n > 0; i++, f = f.return) {
        if (f.memoizedProps && typeof f.memoizedProps === "object") got += dig(f.memoizedProps, budget);
        if (got && ++after > 3) break;   // achou o post: mais uns níveis (post citado) e para
      }
      // sem mídia no post (ou já lido): não lê de novo até o post mudar; com mídia ainda sem dados, tenta na próxima
      if (got || !art.querySelector('[data-testid="tweetPhoto"], [data-testid="videoPlayer"], [data-testid="videoComponent"], a[href*="/photo/"], a[href*="/video/"]')) harvested.set(art, sig);
    }
  }

  // o que a extensão consulta (pelo fundo dela, no mundo da página): os posts com mídia guardados nesta aba
  Object.defineProperty(window, "__vortexX", { value: {
    get(ids) {
      try { harvest(); } catch (e) { /* */ }
      const list = Array.isArray(ids) && ids.length ? ids.map((i) => posts.get(String(i))).filter(Boolean) : [...posts.values()];
      return JSON.stringify({ page: pageKey(location.pathname), posts: list });
    },
    pageKey,
  } });
})();
