"use strict";
/* Vortex — interface. Fala com o Python por window.pywebview.api (ou um simulador em ?mock). */
window.VORTEX_UI_BUILD = "dev";   // a esteira troca pela versão: o autoteste confere que a janela não usa uma tela antiga

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const ico = (d, w = 15, sw = 2) => `<svg width="${w}" height="${w}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const I = {
  play: '<svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4.2c0-.8.9-1.3 1.6-.9l11.5 7.3c.6.4.6 1.4 0 1.8L8.6 19.7c-.7.4-1.6-.1-1.6-.9z"/></svg>',
  pause: '<svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="4" width="4" height="16" rx="1.2"/><rect x="14" y="4" width="4" height="16" rx="1.2"/></svg>',
  folder: ico('<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>', 15, 1.9),
  open: ico('<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>', 15, 1.9),
  more: ico('<circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/>', 15, 2.6),
  close: ico('<path d="M18 6 6 18"/><path d="m6 6 12 12"/>', 14, 2.2),
  check: ico('<path d="M20 6 9 17l-5-5"/>', 15, 2.5),
  warn: ico('<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>', 15, 2),
  star: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9"/></svg>',
  clock: ico('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', 12, 2.3),
  link: ico('<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>', 15, 2),
  expand: ico('<path d="M15 3h6v6"/><path d="M9 21H3v-6"/><path d="M21 3l-7 7"/><path d="M3 21l7-7"/>', 14, 2.1),
  grip: '<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="9" cy="6" r="1.6"/><circle cx="15" cy="6" r="1.6"/><circle cx="9" cy="12" r="1.6"/><circle cx="15" cy="12" r="1.6"/><circle cx="9" cy="18" r="1.6"/><circle cx="15" cy="18" r="1.6"/></svg>',
  download: ico('<path d="M12 4v11"/><path d="m7 10 5 5 5-5"/><path d="M5 20h14"/>', 15, 2.1),
  trash: ico('<path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>', 15, 1.9),
  settings: ico('<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>', 15, 1.9),
};

const S = {
  api: null, items: [], byId: new Map(), stats: {}, lastEvent: 0, filter: "all", groupBy: "date", search: "",
  selected: null, info: { categories: [] }, settings: {}, limit: {}, engine: {}, game: false, schedule: {},
  folder: "", paired: false, rows: new Map(), groups: new Map(), heroKey: "", drawerKey: "", modal: null, ready: false,
  multi: new Set(), anchor: null,   // seleção múltipla (Ctrl/Shift + clique, caixinhas, Ctrl+A)
};

/* ------------------------------------------------------------ formatação (pt-BR) */
const num = (v, d = 1) => v.toFixed(d).replace(".", ",");
function fmtSize(n) {
  if (!n || n <= 0) return "—";
  const u = ["B", "KB", "MB", "GB", "TB"]; let i = 0;
  while (n >= 1024 && i < u.length - 1) { n /= 1024; i++; }
  return i === 0 ? `${Math.round(n)} B` : `${num(n, n < 10 ? 2 : 1)} ${u[i]}`;
}
const fmtSpeed = (b) => (!b || b < 1 ? "" : `${fmtSize(b)}/s`);
function speedParts(b) {
  if (!b || b < 1) return ["0", "B/s"];
  const [v, u] = fmtSize(b).split(" "); return [v, `${u}/s`];
}
function fmtEta(s, long = false) {
  if (s == null || s < 0 || s > 99 * 3600) return "";
  s = Math.round(s);
  if (s < 60) return long ? `faltam ${s} s` : `${s}s`;
  if (s < 3600) return long ? `faltam ${Math.floor(s / 60)} min ${s % 60} s` : `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, "0")}s`;
  return long ? `faltam ${Math.floor(s / 3600)} h ${Math.floor((s % 3600) / 60)} min` : `${Math.floor(s / 3600)}h ${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}m`;
}
function fmtDur(s) {
  if (!s) return "";
  s = Math.round(s); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(x).padStart(2, "0")}` : `${m}:${String(x).padStart(2, "0")}`;
}
function fmtTime(ts) {
  if (!ts) return "";
  const d = new Date(ts * 1000), now = new Date();
  const hm = d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  if (d.toDateString() === now.toDateString()) return hm;
  const y = new Date(now); y.setDate(now.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return `ontem ${hm}`;
  return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }) + ` ${hm}`;
}
function dayGroup(ts) {
  const d = new Date(ts * 1000), now = new Date();
  const start = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((start(now) - start(d)) / 86400000);
  if (diff <= 0) return "HOJE"; if (diff === 1) return "ONTEM"; if (diff < 7) return "ESTA SEMANA"; return "ANTERIORES";
}
const ext = (name) => ((name || "").match(/\.([a-z0-9]{1,5})$/i)?.[1] || "").toUpperCase();
const isUrl = (t) => /^https?:\/\/\S+$/i.test((t || "").trim());

/* ------------------------------------------------------------ chamadas ao Python */
const READ_ONLY = new Set(["state", "info", "settings_get", "probe", "mini_state", "set_focus"]);
async function call(name, ...args) {
  try {
    const r = await S.api[name](...args);
    if (!READ_ONLY.has(name)) soon();
    return r;
  } catch (e) { console.error(name, e); toast({ kind: "err", title: "Algo deu errado", text: String(e?.message || e) }); return null; }
}

/* ------------------------------------------------------------ inicialização */
function boot(api) {
  if (S.api) return;
  S.api = api;
  Promise.all([call("info"), call("settings_get")]).then(([info, settings]) => {
    S.info = info || S.info; S.settings = settings || {};
    S.groupBy = S.settings.group_by || "date"; S.paired = !!S.settings.extension_paired;
    applyLook();
    S.ready = true; bindStatic(); tick();
    if (S.info.intent && S.info.intent.open === "browsers") openBrowsers(S.info.intent.focus || "");
    else if (S.info.firstRun) openSetup();
    else if (S.info.updatedFrom) { openNews(); if (!S.info.browsersAsked) setTimeout(() => openBrowsers(), 400); }
    else if (!S.info.browsersAsked) openBrowsers();
  });
}
function applyLook() { document.body.classList.toggle("lite", !!S.settings.lite_effects); applyTheme(S.settings.theme_color); applySide(); }

/* ------------------------------------------------------------ cor de tema
   Uma cor escolhida em Configurações › Aparência define o acento de tudo: botões, marcador neon, barra do painel,
   players, logo. Tons claro, escuro e pálido são calculados a partir dela. */
const THEME_PALETTE = [["Vermelho vivo", "#ff0011"], ["Vortex clássico", "#f0303d"], ["Rubi", "#e0115f"], ["Rosa neon", "#ff3d8b"],
  ["Âmbar", "#ff7a00"], ["Violeta", "#9b5cff"], ["Azul elétrico", "#2f7bff"], ["Menta", "#14d39a"]];
const THEME = { hex: "#ff0011", rgb: [255, 0, 17], hi: [255, 77, 90], lo: [150, 0, 10], pale: [255, 179, 185] };
const hexRgb = (h) => { const n = parseInt(String(h).slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
const mixRgb = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const cssRgb = (c, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
function themeHex(c) { c = String(c || "").trim().toLowerCase(); if (/^#[0-9a-f]{3}$/.test(c)) c = "#" + [...c.slice(1)].map((x) => x + x).join(""); return /^#[0-9a-f]{6}$/.test(c) ? c : "#ff0011"; }
function applyTheme(color) {
  const hex = themeHex(color), rgb = hexRgb(hex);
  Object.assign(THEME, { hex, rgb, hi: mixRgb(rgb, [255, 255, 255], 0.3), lo: mixRgb(rgb, [0, 0, 0], 0.42), pale: mixRgb(rgb, [255, 255, 255], 0.62) });
  const r = document.documentElement.style;
  r.setProperty("--acc", hex); r.setProperty("--acc-rgb", rgb.join(", "));
  r.setProperty("--acc-hi-rgb", THEME.hi.join(", ")); r.setProperty("--acc-lo-rgb", THEME.lo.join(", "));
  r.setProperty("--acc-pale", cssRgb(THEME.pale));
  // texto sobre a cor (botão primário): escuro em cores claras como âmbar e menta
  const lum = (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / 255;
  r.setProperty("--on-acc", lum > 0.62 ? "#0b0b0d" : "#fff");
  NavWaves.wake();
}
window.addEventListener("pywebviewready", () => boot(window.pywebview.api));
if (new URLSearchParams(location.search).has("mock")) {
  const s = document.createElement("script"); s.src = "dev/mock.js"; s.onload = () => boot(window.VortexMock); document.head.append(s);
}

/* Atualização: rápida só enquanto há downloads e a janela está à vista; a lista só é redesenhada quando muda. */
async function tick() {
  if (S.ticking) return;
  S.ticking = true;
  const st = await call("state", S.lastEvent, S.sig || "");
  if (st) apply(st);
  S.ticking = false;
  const busy = (S.stats?.active || 0) > 0;
  clearTimeout(S.timer);
  S.timer = setTimeout(tick, document.hidden ? 3000 : busy ? 500 : 1200);
}
function soon() { clearTimeout(S.timer); S.timer = setTimeout(tick, 80); }
document.addEventListener("visibilitychange", () => { if (!document.hidden && S.ready) soon(); });

function apply(st) {
  const listChanged = Array.isArray(st.items);
  if (listChanged) { S.items = st.items; S.byId = new Map(st.items.map((i) => [i.id, i])); S.sig = st.sig; }
  const metaKey = JSON.stringify([st.stats, st.limit, st.game, st.schedule, st.folder, st.engine, st.update]);
  const metaChanged = metaKey !== S.metaKey; S.metaKey = metaKey;
  S.stats = st.stats; S.limit = st.limit; S.game = st.game; S.schedule = st.schedule; S.folder = st.folder; S.engine = st.engine || {}; S.update = st.update || null;
  for (const ev of st.events) { S.lastEvent = Math.max(S.lastEvent, ev.id); onEvent(ev); S.dirty = true; }
  if (S.selected && !S.byId.has(S.selected)) S.selected = null;
  if (listChanged || S.dirty) { renderNav(); renderList(); renderDrawer(); }
  if (listChanged || metaChanged || S.dirty) { renderTop(); renderHero(); renderStatus(); }
  S.dirty = false;
}

/* ------------------------------------------------------------ navegação lateral */
const FILTERS = [
  ["all", "Todos", ""], ["downloading", "Baixando", "red"], ["queue", "Na fila", ""], ["scheduled", "Agendados", ""],
  ["completed", "Concluídos", "white"], ["error", "Com erro", "amber"],
];
/* ícones da barra lateral (filtros e categorias) */
const NAV_ICO = {
  all: '<rect x="3" y="3" width="7" height="7" rx="1.6"/><rect x="14" y="3" width="7" height="7" rx="1.6"/><rect x="3" y="14" width="7" height="7" rx="1.6"/><rect x="14" y="14" width="7" height="7" rx="1.6"/>',
  downloading: '<path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/>',
  queue: '<path d="M4 6h11"/><path d="M4 12h11"/><path d="M4 18h7"/><path d="m17 15 3 3-3 3"/>',
  scheduled: '<rect x="3" y="4.5" width="18" height="16.5" rx="2.5"/><path d="M16 2.5v4M8 2.5v4M3 10h18"/><path d="M12 13.5v3l2 1.2"/>',
  completed: '<circle cx="12" cy="12" r="9"/><path d="m8 12.3 2.7 2.7L16.2 9.5"/>',
  error: '<path d="M10.3 3.9 2.4 17.6A2 2 0 0 0 4.1 20.6h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"/><path d="M12 9.5v4.2M12 17h.01"/>',
  video: '<rect x="2.5" y="5" width="14" height="14" rx="2.5"/><path d="m16.5 10 5-3v10l-5-3"/>',
  music: '<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>',
  image: '<rect x="3" y="3" width="18" height="18" rx="2.5"/><circle cx="9" cy="9" r="2"/><path d="m21 15-4.5-4.5L6 21"/>',
  doc: '<path d="M14 2.5H6.5a2 2 0 0 0-2 2v15a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V8Z"/><path d="M14 2.5V8h5.5M9 13h6M9 17h6"/>',
  archive: '<rect x="3" y="3.5" width="18" height="5" rx="1.5"/><path d="M5 8.5V19a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8.5"/><path d="M10 12.5h4"/>',
  app: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M3 8.5h18M7 6h.01M10 6h.01"/>',
  folder: '<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>',
};
function catIcon(name) {
  const n = String(name).toLowerCase();
  if (/v[ií]deo|film|movie/.test(n)) return NAV_ICO.video;
  if (/m[uú]sic|[aá]udio|som|podcast/.test(n)) return NAV_ICO.music;
  if (/imag|foto|gif|wallpaper/.test(n)) return NAV_ICO.image;
  if (/doc|pdf|livro|texto/.test(n)) return NAV_ICO.doc;
  if (/compact|zip|arquiv/.test(n)) return NAV_ICO.archive;
  if (/program|app|instal|jogo/.test(n)) return NAV_ICO.app;
  return NAV_ICO.folder;
}
const navIco = (d) => `<svg class="ni" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
/* barra lateral recolhida: só os ícones (Ctrl+B ou o botão ao lado da marca); o estado fica salvo */
function applySide() {
  const min = !!S.settings.side_collapsed;
  document.body.classList.toggle("side-min", min);
  const b = $("#side-toggle");
  if (b) { b.setAttribute("aria-label", min ? "Mostrar a barra lateral (Ctrl+B)" : "Recolher a barra lateral (Ctrl+B)"); b.title = b.getAttribute("aria-label"); b.setAttribute("aria-expanded", String(!min)); }
}
function toggleSide() {
  S.settings.side_collapsed = !S.settings.side_collapsed;
  applySide(); call("settings_save", { side_collapsed: S.settings.side_collapsed });
  setTimeout(() => { placeNavIndicators(); if (fitColumns()) renderList(); }, 260);
}
function matches(it, f) {
  if (f === "all") return true;
  if (f === "queue") return it.status === "queued" || it.status === "paused";
  if (f.startsWith("cat:")) return it.category === f.slice(4);
  return it.status === f;
}
function renderNav() {
  // uma passada só pela lista (antes: uma por filtro e por categoria)
  const counts = { all: S.items.length }, byCat = {};
  for (const i of S.items) {
    const k = i.status === "queued" || i.status === "paused" ? "queue" : i.status;
    counts[k] = (counts[k] || 0) + 1; byCat[i.category] = (byCat[i.category] || 0) + 1;
  }
  const catCounts = (S.info.categories || []).map((c) => byCat[c] || 0);
  const navKey = JSON.stringify([counts, catCounts, S.filter, S.paired, S.info.categories]);
  if (navKey === S.navKey) return;   // nada mudou: não refaz a barra lateral (evita repintar o vidro)
  S.navKey = navKey;
  $("#nav-status").innerHTML = FILTERS.map(([k, label, dot]) => `
    <button class="nav-item" type="button" data-f="${k}" aria-current="${S.filter === k}" title="${label}${counts[k] ? ` · ${counts[k]}` : ""}" ${dot ? `data-tone="${dot}"` : ""}>
      ${navIco(NAV_ICO[k])}<span class="lbl">${label}</span><span class="count">${counts[k] || ""}</span></button>`).join("");
  const cats = S.info.categories || [];
  $("#nav-cats").innerHTML = cats.map((c) => {
    const n = byCat[c] || 0;
    return `<button class="nav-item" type="button" data-f="cat:${esc(c)}" aria-current="${S.filter === "cat:" + c}" title="${esc(c)}${n ? ` · ${n}` : ""}">${navIco(catIcon(c))}<span class="lbl">${esc(c)}</span><span class="count">${n || ""}</span></button>`;
  }).join("");
  const conn = $("#conn"); conn.classList.toggle("on", S.paired);
  $("#conn-label").textContent = S.paired ? "Extensão conectada" : "Conectar o navegador";
  placeNavIndicators();
}
/* Marcador neon que desliza até o filtro/categoria ativo (com degradê em movimento e ondas de rádio). */
function placeNavIndicators() {
  for (const [nav, ind] of [["#nav-status", "#ind-status"], ["#nav-cats", "#ind-cats"]]) {
    const n = $(nav), el = $(ind); if (!n || !el) continue;
    const act = n.querySelector('[aria-current="true"]');
    el.classList.toggle("on", !!act);
    if (act) { el.style.transform = `translateY(${act.offsetTop}px)`; el.style.height = `${act.offsetHeight}px`; }
    NavWaves.place(el, act);
  }
}
/* Ondas de rádio no marcador: três linhas finas que trocam de frequência e amplitude ao acaso, sempre com transição
   suave, desenhadas só no espaço livre entre o nome da aba e o número (nada passa por baixo do texto).
   Param com a janela escondida; com "Efeitos visuais leves" ou movimento reduzido ficam paradas. */
const NavWaves = (() => {
  const all = new Map();
  let raf = 0, lastT = 0, lastDraw = 0;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const still = () => motionOff();
  const STYLE = [   // cor (do tema), espessura, brilho, opacidade
    ["hi", 1.4, 7, 0.9], ["pale", 1, 4, 0.55], ["rgb", 0.8, 0, 0.35],
  ];
  const line = (i) => ({ f: rnd(1.4, 3.8), a: rnd(0.14, 0.34), f2: rnd(5, 11), a2: rnd(0.03, 0.1), p: rnd(0, 6.28),
    s: rnd(1.1, 2.6) * (i % 2 ? -1 : 1), tf: 0, ta: 0, ta2: 0, t: 0, style: STYLE[i] });
  function state(el) {
    let st = all.get(el);
    if (!st) {
      const c = document.createElement("canvas"); c.setAttribute("aria-hidden", "true"); el.prepend(c);
      st = { el, c, lines: [0, 1, 2].map(line), x0: 0, x1: 0, tx0: 0, tx1: 0, on: false };
      all.set(el, st);
    }
    return st;
  }
  // espaço livre do item ativo: depois do nome, antes do número
  function place(el, item) {
    const st = state(el);
    st.on = !!item;
    if (item) {
      const label = item.querySelector(".lbl");
      const count = item.querySelector(".count");
      const x0 = label ? label.offsetLeft + label.offsetWidth + 12 : 40;
      const x1 = count && count.textContent.trim() ? count.offsetLeft - 10 : item.clientWidth - 12;
      st.tx0 = x0; st.tx1 = Math.max(x0, x1);
      if (!st.x1) { st.x0 = st.tx0; st.x1 = st.tx1; }
    }
    wake();
  }
  function draw(st, dt) {
    const { c, el } = st, w = el.clientWidth, h = el.clientHeight;
    if (!w || !h) return;
    const k = Math.min(2, window.devicePixelRatio || 1);
    if (c.width !== Math.round(w * k) || c.height !== Math.round(h * k)) { c.width = Math.round(w * k); c.height = Math.round(h * k); }
    const g = c.getContext("2d"); g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, w, h);
    const ease = still() ? 1 : Math.min(1, dt * 6);
    st.x0 += (st.tx0 - st.x0) * ease; st.x1 += (st.tx1 - st.x1) * ease;
    const x0 = st.x0, x1 = st.x1, span = x1 - x0;
    if (span < 18) return;   // nome comprido: sem espaço, sem ondas
    for (const L of st.lines) {
      // de tempos em tempos, uma frequência nova (sintonizando): os valores escorregam até ela
      if ((L.t -= dt) <= 0) { L.tf = rnd(1.2, 4.4); L.ta = rnd(0.1, 0.38); L.ta2 = rnd(0.02, 0.12); L.t = rnd(1.4, 4.2); }
      const m = Math.min(1, dt * 0.9);
      L.f += (L.tf - L.f) * m; L.a += (L.ta - L.a) * m; L.a2 += (L.ta2 - L.a2) * m; L.p += L.s * dt;
      const [color, lw, glow, alpha] = L.style;
      g.beginPath();
      for (let x = 0; x <= span; x += 1.5) {
        const u = x / span, env = Math.sin(Math.PI * u) ** 1.4;   // some nas pontas
        const y = h / 2 + env * h * (L.a * Math.sin(u * L.f * 6.2832 + L.p) + L.a2 * Math.sin(u * L.f2 * 6.2832 - L.p * 1.9));
        x ? g.lineTo(x0 + x, y) : g.moveTo(x0, y);
      }
      g.globalAlpha = alpha; g.strokeStyle = cssRgb(THEME[color]); g.lineWidth = lw; g.shadowColor = cssRgb(THEME.rgb, 0.95); g.shadowBlur = glow;
      g.stroke();
    }
    g.globalAlpha = 1; g.shadowBlur = 0;
  }
  function frame(t) {
    raf = 0;
    if (document.hidden) return;
    const live = [...all.values()].filter((s) => s.on);
    if (!live.length) return;
    if (t - lastDraw >= 32 || still()) {   // ~30 quadros por segundo bastam
      const dt = Math.min(0.1, (t - (lastT || t)) / 1000) || 0.016; lastT = t; lastDraw = t;
      for (const st of live) draw(st, dt);
    }
    if (!still()) raf = requestAnimationFrame(frame);
  }
  function wake() { if (!raf) { lastT = 0; raf = requestAnimationFrame(frame); } }
  document.addEventListener("visibilitychange", () => { if (!document.hidden) wake(); });
  return { place, wake };
})();

function renderTop() {
  const st = S.stats || {};
  const f = FILTERS.find(([k]) => k === S.filter);
  $("#view-title").textContent = f ? (S.filter === "all" ? "Downloads" : f[1]) : S.filter.slice(4);
  const parts = [`${st.active || 0} ${st.active === 1 ? "ativo" : "ativos"}`, `${st.queued || 0} na fila`];
  if (st.speed > 1) parts.push(fmtSpeed(st.speed));
  $("#view-sub").textContent = parts.join(" · ");
  const busy = S.items.some((i) => ["downloading", "queued", "scheduled"].includes(i.status));
  const btn = $("#toggle-all"); btn.textContent = busy ? "Pausar tudo" : "Retomar tudo"; btn.dataset.mode = busy ? "pause" : "start";
  btn.disabled = !S.items.some((i) => i.status !== "completed");
  $$("#group-by button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.g === S.groupBy));
  $("#group-by").hidden = S.filter === "queue";
  $("#clear-done").hidden = !S.items.some((i) => i.status === "completed");
  $("#list-title").textContent = S.filter === "queue" ? "ARRASTE PARA REORDENAR A FILA" : "DOWNLOADS";
}

/* ------------------------------------------------------------ destaque */
function focusItem() {
  const sel = S.selected && S.byId.get(S.selected);
  if (sel && sel.status === "downloading") return sel;
  return S.items.filter((i) => i.status === "downloading").sort((a, b) => b.speed - a.speed)[0] || null;
}
/* ------------------------------------------------------------ painel: barra "Luz líquida"
   50 barras de vidro canelado; um brilho na cor do tema (o blob) nada por trás e acende as barras por onde passa.
   O mouse conduz a luz (área de 190 px, força 2); ao sair, a luz fica onde parou e continua oscilando ali. Baixando,
   as barras sobem e a luz percorre o progresso real do download. Canvas 2D (~0,4 ms por quadro): 60 quadros por segundo
   com o mouse em cima, 30 no resto do tempo, nada com a janela escondida e um quadro parado em "Efeitos visuais leves"
   ou no movimento reduzido do Windows. */
const motionOff = () => document.body.classList.contains("lite") || matchMedia("(prefers-reduced-motion: reduce)").matches;
const HeroBars = (() => {
  const P = { bars: 50, inten: 3, speed: 2.45, radius: 190, force: 2, glow: 2.65, ribs: true, keep: true, reach: 0.45 };
  const canvas = document.createElement("canvas");
  canvas.className = "hbars"; canvas.setAttribute("aria-hidden", "true");
  const ctx = canvas.getContext("2d");
  const S = { W: 0, H: 0, h: [], b: [], seed: [], mx: -999, my: 0, hover: 0, hoverT: 0, moved: 0, blobX: 0, blobY: 0, rib: null, ribW: 0,
    t: 0, prog: -1, dl: false, over: false, raf: 0, last: 0, lastDraw: 0 };
  const tau = Math.PI * 2;
  const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${Math.max(0, Math.min(1, a)).toFixed(3)})`;
  function fit() {
    const r = canvas.getBoundingClientRect(), k = Math.min(2, devicePixelRatio || 1);
    if (!r.width || !r.height) return;
    S.W = r.width; S.H = r.height; canvas.width = Math.round(r.width * k); canvas.height = Math.round(r.height * k);
    ctx.setTransform(k, 0, 0, k, 0, 0); S.rib = null;
    if (!S.blobX) { S.blobX = S.W * 0.3; S.blobY = S.H * 0.55; }
  }
  function ensure(n) {
    if (S.h.length === n) return;
    let seed = 7;
    const r = () => ((seed = seed * 16807 % 2147483647) - 1) / 2147483646;
    S.h = Array(n).fill(0.3); S.b = Array(n).fill(1);
    S.seed = Array.from({ length: n }, () => r());
  }
  function draw(dt) {
    const { W, H } = S, n = P.bars;
    if (!W || !H) return;
    ensure(n);
    const dl = S.dl, energy = P.inten, sp = P.speed * (dl ? 1.3 : 1);
    S.t += dt * sp; const T = S.t;
    S.hover += (S.hoverT - S.hover) * (1 - Math.exp(-dt * 5));
    const c = THEME.rgb, light = mixRgb(c, [255, 255, 255], 0.45), deep = mixRgb(c, [0, 0, 0], 0.6);
    const bw = W / n, gap = Math.max(1, bw * 0.06);
    // sem mouse: a luz passeia devagar; com o mouse parado, oscila em volta do último ponto
    const wx = (0.28 + 0.18 * Math.sin(T * 0.23)) * W, wy = H * (0.55 + 0.2 * Math.sin(T * 0.31));
    const still = performance.now() - S.moved > 600;
    const ex = S.mx + (still ? 30 * Math.sin(T * 0.45) : 0), ey = S.my + (still ? 16 * Math.sin(T * 0.63) : 0);
    const tx = S.hover > 0.05 ? ex : wx, ty = S.hover > 0.05 ? ey : wy;
    const follow = 1 - Math.exp(-dt * 3.2);
    S.blobX += (tx - S.blobX) * follow; S.blobY += (ty - S.blobY) * follow;
    ctx.clearRect(0, 0, W, H);
    ctx.globalCompositeOperation = "source-over";
    const ease = 1 - Math.exp(-dt * 6);
    // a luz do progresso: posição real do download (ou varredura quando o tamanho é desconhecido)
    let prog = -1;
    if (dl) prog = S.prog >= 0 ? S.prog : (T / 14 / sp) % 1.05;
    for (let i = 0; i < n; i++) {
      const x = (i + 0.5) * bw, u = x / W, nz = S.seed[i];
      const env = 0.55 + 0.45 * Math.exp(-((u - 0.33) ** 2) / 0.06);
      const base = 0.3 + 0.1 * Math.sin(tau * (1.1 * u - 0.07 * T)) + 0.05 * Math.sin(tau * (3 * u + 0.13 * T)) + nz * 0.03;
      const g = Math.exp(-(((x - S.blobX) / P.radius) ** 2));
      const target = Math.max(0.04, Math.min(0.98, (base * env + P.force * 0.5 * g) * energy));
      S.h[i] += (target - S.h[i]) * ease;
      let bri = 1 + P.glow * 0.9 * g;
      if (prog >= 0) { const d = u - prog; bri += d < 0 ? 0.35 : 0; bri += 0.9 * Math.exp(-((d / 0.04) ** 2)); }
      S.b[i] += (bri - S.b[i]) * ease;
      const fade = u < 0.5 ? 1 : 1 - (1 - P.reach) * Math.min(1, (u - 0.5) / 0.3);
      const top = H - S.h[i] * H, B = S.b[i];
      const gr = ctx.createLinearGradient(0, top, 0, H);
      gr.addColorStop(0, rgba(deep, 0));
      gr.addColorStop(0.35, rgba(c, 0.22 * B * fade));
      gr.addColorStop(0.8, rgba(c, 0.55 * Math.min(1.6, B) * fade));
      gr.addColorStop(1, rgba(light, 0.8 * Math.min(1.4, B) * fade));
      ctx.fillStyle = gr;
      ctx.fillRect(i * bw + gap / 2, top, bw - gap, H - top);
    }
    // luz por dentro das barras (só onde há barra), vívida na cor do tema
    ctx.globalCompositeOperation = "source-atop";
    const la = 0.6 * P.glow, lx = S.blobX, ly = S.blobY;
    const hot = mixRgb(c, [255, 255, 255], 0.16), rg = ctx.createRadialGradient(lx, ly, 0, lx, ly, P.radius * 1.35);
    rg.addColorStop(0, rgba(hot, la)); rg.addColorStop(0.32, rgba(c, la * 0.9)); rg.addColorStop(0.7, rgba(c, la * 0.35)); rg.addColorStop(1, rgba(c, 0));
    ctx.fillStyle = rg; ctx.fillRect(0, 0, W, H);
    // vidro canelado: sombra nas bordas de cada barra
    if (P.ribs) {
      if (!S.rib || S.ribW !== bw) {
        const o = document.createElement("canvas"); o.width = Math.max(2, Math.round(bw)); o.height = 2; const oc = o.getContext("2d");
        const hg = oc.createLinearGradient(0, 0, o.width, 0);
        hg.addColorStop(0, "rgba(0,0,0,.5)"); hg.addColorStop(0.3, "rgba(0,0,0,0)"); hg.addColorStop(0.55, "rgba(255,255,255,.12)"); hg.addColorStop(1, "rgba(0,0,0,.45)");
        oc.fillStyle = hg; oc.fillRect(0, 0, o.width, 2); S.rib = ctx.createPattern(o, "repeat"); S.ribW = bw;
      }
      ctx.fillStyle = S.rib; ctx.fillRect(0, 0, W, H);
    }
    // halo suave atrás das barras, nos vãos
    ctx.globalCompositeOperation = "destination-over";
    const ha = 0.24 * P.glow, hg2 = ctx.createRadialGradient(lx, ly, 0, lx, ly, P.radius * 1.6);
    hg2.addColorStop(0, rgba(c, ha)); hg2.addColorStop(1, rgba(c, 0));
    ctx.fillStyle = hg2; ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = "source-over";
  }
  function frame(t) {
    S.raf = 0;
    if (document.hidden || !canvas.isConnected) return;
    const dt = Math.min(0.1, (t - (S.last || t)) / 1000) || 0.016;
    // um erro num quadro nunca pode parar a animação (antes, o painel podia congelar ao trocar a cor)
    const safe = (d) => { try { draw(d); } catch (e) { S.h = []; S.b = []; S.rib = null; } };
    if (motionOff()) { S.last = t; safe(0.016); return; }   // um quadro parado
    const every = S.over ? 15 : 32;   // 60 qps com o mouse em cima, ~30 no resto
    if (t - S.lastDraw >= every) { S.last = t; S.lastDraw = t; safe(dt); }
    S.raf = requestAnimationFrame(frame);
  }
  function wake() { if (!S.raf) { S.last = 0; S.raf = requestAnimationFrame(frame); } }
  function mount(hero) {
    if (canvas.parentNode !== hero) hero.prepend(canvas);
    fit(); wake();
  }
  function bind() {
    const h = $("#hero"); if (!h) return;
    h.addEventListener("pointermove", (e) => {
      const r = canvas.getBoundingClientRect();
      S.mx = e.clientX - r.left; S.my = e.clientY - r.top; S.hoverT = 1; S.moved = performance.now(); S.over = true;
    }, { passive: true });
    h.addEventListener("pointerleave", () => { S.over = false; if (!P.keep) S.hoverT = 0; });
    new ResizeObserver(() => { fit(); if (motionOff()) wake(); }).observe(h);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) wake(); });
    matchMedia("(prefers-reduced-motion: reduce)").addEventListener?.("change", wake);
    // janela do seletor de cor do Windows, foco que volta, painel redesenhado: a animação sempre retoma sozinha
    window.addEventListener("focus", wake);
    setInterval(() => { if (!S.raf && !document.hidden && canvas.isConnected && !motionOff()) wake(); }, 1500);
  }
  // estado do painel: baixando (com progresso 0–1, ou -1 quando o tamanho é desconhecido) ou parado
  function setState(dl, prog = -1) { S.dl = !!dl; S.prog = dl ? prog : -1; }
  return { bind, mount, setState, wake };
})();
const heroBackHTML = () => `<div class="fade"></div>`;

function renderHero() {
  const hero = $("#hero"), it = focusItem();
  const key = it ? `a:${it.id}` : `idle:${S.paired}`;
  if (key !== S.heroKey) {
    S.heroKey = key; hero.classList.toggle("idle", !it);
    hero.innerHTML = it ? heroActiveHTML(it) : heroIdleHTML();
    HeroBars.mount(hero);
    $("#open-add").hidden = !it;   // sem downloads ativos, o painel já tem o "Novo download" (fica só ele)
  }
  HeroBars.setState(!!it, it && it.total ? it.progress : -1);
  if (!it) return;
  const [v, u] = speedParts(it.speed);
  const ht = $("#h-title"); if (ht && ht.textContent !== it.name) ht.textContent = it.name;
  $("#h-speed").innerHTML = `${v} <small>${u}</small>`;
  const pct = it.total ? `${num(it.progress * 100)}%` : fmtSize(it.downloaded);
  $("#h-meta").textContent = [pct, fmtEta(it.eta, true) || it.detail].filter(Boolean).join(" · ");
  $("#h-sub").textContent = [it.kind === "video" ? qualityLabel(it) : "", it.total ? `${fmtSize(it.downloaded)} de ${fmtSize(it.total)}` : "", it.category].filter(Boolean).join(" · ");
  const conns = $("#h-conns");
  if (it.segments && it.segments.length) {
    const sorted = [...it.segments].sort((a, b) => a.from - b.from);
    conns.innerHTML = sorted.slice(0, 32).map((s) => `<i style="flex:${Math.max(s.size, 0.01)}"><b style="width:${(s.done * 100).toFixed(1)}%"></b></i>`).join("");
    $("#h-conns-label").textContent = `${sorted.filter((s) => s.done < 1).length || sorted.length} conexões`;
    $("#h-conns-note").textContent = sorted.length > it.connections ? "dividindo as partes lentas" : "";
  } else {
    conns.innerHTML = `<i style="flex:1"><b style="width:${(it.progress * 100).toFixed(1)}%"></b></i>`;
    $("#h-conns-label").textContent = it.kind === "video" ? "vídeo e áudio em fragmentos paralelos" : "1 conexão";
    $("#h-conns-note").textContent = "";
  }
}
function heroActiveHTML(it) {
  const thumb = it.thumbnail ? `<div class="thumb-bg" style="background-image:url('${esc(it.thumbnail)}')"></div>` : "";
  return `${heroBackHTML()}${thumb}
  <div class="hero-body">
    <div class="hero-left"><span class="tag">BAIXANDO · ${it.kind === "video" ? "VÍDEO" : "ARQUIVO"}${S.stats.active > 1 ? ` · ${S.stats.active} ATIVOS` : ""}</span>
      <div><div class="big" id="h-speed"></div><div class="hero-meta" id="h-meta"></div></div></div>
    <div class="hero-right">
      <div><div class="hero-title" id="h-title">${esc(it.name)}</div><div class="hero-sub" id="h-sub"></div></div>
      <div><div class="conns-head"><span id="h-conns-label"></span><span id="h-conns-note"></span></div>
        <div class="conns" id="h-conns"></div>
        <div class="hero-actions"><button class="btn sm" type="button" data-act="pause" data-id="${it.id}">${I.pause} Pausar</button>
        <button class="btn sm" type="button" data-act="select" data-id="${it.id}">Detalhes</button></div></div>
    </div></div>`;
}
function heroIdleHTML() {
  return `${heroBackHTML()}
  <div class="hero-body">
    <div class="hero-left"><span class="tag">PRONTO</span>
      <div><div class="big">Cole um link<br>e o Vortex cuida do resto.</div></div></div>
    <div class="hero-right"><div class="drop">
      <div>Arraste um link para cá, pressione <kbd>Ctrl V</kbd> ou use o botão sobre os vídeos no navegador.</div>
      <div style="display:flex;gap:8px"><button class="btn sm primary hero-add" type="button" data-act="add" title="Novo download (Ctrl+N)" aria-label="Novo download">${ico('<path d="M5 12h14"/><path d="M12 5v14"/>', 14, 2.6)}<span class="lbl">Novo download</span></button>
      ${S.paired ? "" : `<button class="btn sm" type="button" data-act="setup">Conectar o navegador</button>`}</div></div></div>
  </div>`;
}
function qualityLabel(it) {
  if (!it.quality) return "";
  const q = it.quality === "audio" ? "Áudio" : it.quality === "best" ? "Melhor qualidade" : `${it.quality}p`;
  return `${q}${it.container ? " · " + it.container.toUpperCase() : ""}`;
}

/* ------------------------------------------------------------ lista */
/* Colunas escolhidas pelo usuário (Exibição › Colunas). "name" é fixa; o resto some sozinho, pela prioridade,
   quando a janela fica estreita. */
const STATUS_ORDER = { downloading: 0, queued: 1, paused: 2, scheduled: 3, error: 4, completed: 5 };
const fmtOf = (i) => (i.convert === "gif" ? "GIF" : ext(i.name) || (i.container || "").toUpperCase() || (i.kind === "video" ? "VÍDEO" : "—"));
const elapsedOf = (i) => (i.started ? Math.max(0, (i.status === "completed" ? i.completed : i.status === "downloading" ? Date.now() / 1000 : 0) - i.started) : 0);
const COLS = {
  name: { label: "Nome", w: "minmax(220px, 1fr)", min: 220, sort: (i) => i.name.toLowerCase() },
  format: { label: "Formato", w: "70px", sort: fmtOf },
  size: { label: "Tamanho", w: "150px", sort: (i) => i.total || i.downloaded, cls: "rt" },
  progress: { label: "Progresso", w: "minmax(130px, 170px)", min: 130, sort: (i) => i.progress },
  speed: { label: "Velocidade", w: "104px", sort: (i) => i.speed, cls: "rt" },
  status: { label: "Status", w: "132px", sort: (i) => STATUS_ORDER[i.status] ?? 9 },
  queue: { label: "Fila", w: "54px", sort: (i) => i.queuePos || 1e9, cls: "ctr" },
  started: { label: "Início", w: "96px", sort: (i) => i.started || 0 },
  finished: { label: "Fim", w: "96px", sort: (i) => i.completed || 0 },
  elapsed: { label: "Duração", w: "86px", sort: elapsedOf, cls: "rt" },
  added: { label: "Adicionado", w: "96px", sort: (i) => i.created || 0 },
  site: { label: "Site", w: "132px", sort: (i) => i.site || "" },
  quality: { label: "Qualidade", w: "126px", sort: (i) => i.quality || "" },
  folder: { label: "Pasta", w: "minmax(150px, .7fr)", min: 150, sort: (i) => i.path || "" },
  // lista estreita (detalhes abertos): tamanho, status e hora juntos num bloco de duas linhas à direita
  stack: { label: "Tamanho · status", w: "158px", sort: (i) => i.total || i.downloaded, cls: "rt" },
};
const STACKED = ["size", "status", "speed", "started", "finished"];
const COL_DROP_ORDER = ["folder", "added", "site", "quality", "elapsed", "queue", "format", "started", "finished", "speed", "size", "progress", "status"];
// o valor de cada coluna em texto (usado na linha abaixo do nome quando a coluna não cabe)
function colText(c, it) {
  switch (c) {
    case "format": return fmtOf(it);
    case "size": return it.status === "completed" || !it.total ? fmtSize(it.total) : `${fmtSize(it.downloaded)} / ${fmtSize(it.total)}`;
    case "progress": return it.total || it.status === "completed" ? `${Math.round(it.progress * 100)}%` : "";
    case "speed": return it.status === "downloading" ? [fmtSpeed(it.speed) || "…", fmtEta(it.eta)].filter(Boolean).join(" · ") : "";
    case "status": return it.refreshPending ? "Aguardando link" : it.status === "downloading" && it.detail ? it.detail : it.statusLabel;
    case "queue": return it.queuePos ? `#${it.queuePos}` : "";
    case "started": return it.started ? fmtTime(it.started) : "";
    case "finished": return it.completed ? fmtTime(it.completed) : "";
    case "elapsed": { const e = elapsedOf(it); return e > 0 ? fmtDur(e) || "0:00" : ""; }
    case "added": return fmtTime(it.created);
    case "site": return it.site || "";
    case "quality": return it.kind === "video" ? qualityLabel(it) : "";
    case "folder": return it.path ? it.path.replace(/[\\/][^\\/]*$/, "") : it.category || "";
    default: return "";
  }
}
const DEFAULT_COLS = ["size", "progress", "speed", "status", "started", "finished"];
const DENSITY_THUMB = { compact: 40, comfortable: 64, large: 136 };
function listPrefs() {
  const st = S.settings || {};
  return {
    cols: (Array.isArray(st.list_columns) ? st.list_columns : DEFAULT_COLS).filter((c) => COLS[c] && c !== "name"),
    density: ["compact", "comfortable", "large"].includes(st.list_density) ? st.list_density : "comfortable",
    thumb: Number.isFinite(+st.list_thumb) ? Math.max(0, Math.min(220, +st.list_thumb)) : 64,
    details: st.list_details !== false,
    view: st.list_view === "grid" ? "grid" : "list",
    tile: Number.isFinite(+st.grid_size) ? Math.max(120, Math.min(380, +st.grid_size)) : 210,
    sort: st.list_sort && COLS[st.list_sort.key] || (st.list_sort && st.list_sort.key === "added") ? st.list_sort : { key: "added", dir: "desc" },
  };
}
// "11/12 21:52" (hoje: só a hora)
function fmtDoneAt(ts) {
  if (!ts) return "Concluído";
  const d = new Date(ts * 1000), now = new Date(), p = (n) => String(n).padStart(2, "0");
  const hm = `${p(d.getHours())}:${p(d.getMinutes())}`;
  return d.toDateString() === now.toDateString() ? `Hoje ${hm}` : `${p(d.getDate())}/${p(d.getMonth() + 1)} ${hm}`;
}
function colWidth(c) { const w = COLS[c].w; return COLS[c].min || parseInt(w, 10) || 100; }
/* Calcula quais colunas cabem na largura atual da lista. */
function fitColumns() {
  const P = listPrefs(), box = $("#list");
  if (P.view === "grid") {
    const key = JSON.stringify(["grid", P.tile, P.details]);
    const hint = $("#cols-hint"); if (hint) hint.hidden = true;
    if (key === S.colKey) return false;
    S.colKey = key; S.cols = []; S.colsBelow = []; S.rows.clear();
    box.dataset.view = "grid"; box.dataset.details = P.details ? "on" : "off"; delete box.dataset.density;
    box.style.setProperty("--tile-w", `${P.tile}px`);
    return true;
  }
  box.dataset.view = "list";
  const avail = (box.clientWidth || 1000) - 44 - (P.thumb ? P.thumb + 14 : 0);   // 34 px à esquerda: caixinha de seleção
  let cols = P.cols.slice();
  const total = () => COLS.name.min + cols.reduce((n, c) => n + colWidth(c) + 14, 0);
  // não cabe tudo: tamanho, status e horários viram um bloco de duas linhas à direita (a direita não fica vazia
  // e a esquerda não lota); o resto que ainda não couber vai para a linha abaixo do nome
  if (total() > avail && P.cols.some((c) => STACKED.includes(c))) cols = [...P.cols.filter((c) => !STACKED.includes(c)), "stack"];
  for (const c of COL_DROP_ORDER) { if (total() <= avail) break; cols = cols.filter((x) => x !== c); }
  const stacked = cols.includes("stack");
  const hidden = P.cols.filter((c) => !cols.includes(c) && !(stacked && STACKED.includes(c)));
  const hint = $("#cols-hint");
  if (hint) {
    hint.hidden = !hidden.length;
    hint.textContent = `${hidden.length} ${hidden.length === 1 ? "coluna" : "colunas"} abaixo do nome`;
    hint.title = `Sem espaço para ${hidden.length === 1 ? "a coluna" : "as colunas"} ${hidden.map((c) => COLS[c].label).join(", ")}: ${hidden.length === 1 ? "ela aparece" : "elas aparecem"} abaixo do nome de cada download. Aumente a janela, feche os detalhes ou diminua a miniatura para ver em colunas.`;
  }
  const key = JSON.stringify([cols, hidden, P.thumb, P.density, P.details]);
  if (key !== S.colKey) {
    S.colKey = key; S.cols = cols; S.colsBelow = hidden; S.rows.clear();
    box.style.setProperty("--cols", [P.thumb ? "var(--thumb-w)" : "", COLS.name.w, ...cols.map((c) => COLS[c].w)].filter(Boolean).join(" "));
    box.style.setProperty("--thumb-w", `${P.thumb}px`);
    box.style.setProperty("--thumb-h", `${Math.max(24, Math.round(P.thumb * 9 / 16))}px`);
    box.dataset.density = P.density; box.dataset.details = P.details ? "on" : "off"; box.dataset.thumbs = P.thumb ? "on" : "off";
    return true;
  }
  return false;
}
function visibleItems() {
  const q = S.search.toLowerCase();
  let list = S.items.filter((i) => matches(i, S.filter) && (!q || i.name.toLowerCase().includes(q) || i.url.toLowerCase().includes(q) || (i.site || "").includes(q)));
  if (S.filter === "queue") return list;
  const { sort } = listPrefs();
  if (sort.key === "added") return sort.dir === "asc" ? list : list.slice().reverse();
  const f = COLS[sort.key].sort, dir = sort.dir === "asc" ? 1 : -1;
  return list.slice().sort((a, b) => { const x = f(a), y = f(b); return (x > y ? 1 : x < y ? -1 : 0) * dir; });
}
function groupKey(it) {
  if (S.filter === "queue" || S.groupBy === "none" || listPrefs().sort.key !== "added") return "";
  if (S.groupBy === "site") return (it.site || "outros").toUpperCase();
  return dayGroup(it.created);
}
function headerEl() {
  const P = listPrefs();
  const key = JSON.stringify([S.cols, P.sort, P.thumb, S.filter]);
  if (S.header && S.headerKey === key) return S.header;
  const el = S.header || document.createElement("div");
  el.className = "list-cols"; S.headerKey = key;
  const sortable = S.filter !== "queue";
  const cell = (c) => {
    const on = P.sort.key === c;
    return `<button type="button" class="hc ${COLS[c].cls || ""} ${on ? "on" : ""}" data-sort="${c}" ${sortable ? "" : "disabled"}>${COLS[c].label}${on ? `<i>${P.sort.dir === "asc" ? "↑" : "↓"}</i>` : ""}</button>`;
  };
  el.innerHTML = `<button class="pick pick-all" type="button" aria-label="Selecionar todos" title="Selecionar todos (Ctrl+A)"></button>${P.thumb ? "<span></span>" : ""}${cell("name")}${S.cols.map(cell).join("")}`;
  S.header = el; return el;
}
function renderList() {
  const box = $("#list");
  fitColumns();
  const items = visibleItems();
  if (!items.length) {
    S.rows.clear(); S.groups.clear();
    if (S.multi.size) { S.multi.clear(); renderSelBar(); }
    const msg = S.search ? ["Nada encontrado", `Nenhum download corresponde a “${esc(S.search)}”.`]
      : S.filter === "all" ? ["Nenhum download ainda", "Cole um link com Ctrl+V ou use o botão sobre os vídeos no navegador."]
        : ["Nada por aqui", "Nenhum download nesta lista."];
    box.innerHTML = `<div class="empty">${I.star}<h2>${msg[0]}</h2><div>${msg[1]}</div></div>`;
    return;
  }
  const grid = listPrefs().view === "grid";
  const counts = new Map(); for (const it of items) { const g = groupKey(it); counts.set(g, (counts.get(g) || 0) + 1); }
  const wanted = grid ? [] : [headerEl()]; let last = null; const usedGroups = new Set();
  for (const it of items) {
    const g = groupKey(it);
    if (g && g !== last) {
      let el = S.groups.get(g);
      if (!el) { el = document.createElement("div"); el.className = "group"; S.groups.set(g, el); }
      const html = `${esc(g)} <span>${counts.get(g)}</span>`; if (el.innerHTML !== html) el.innerHTML = html;
      wanted.push(el); usedGroups.add(g); last = g;
    }
    let row = S.rows.get(it.id);
    if (!row) { row = grid ? makeTile(it) : makeRow(it); S.rows.set(it.id, row); }
    grid ? updateTile(row, it) : updateRow(row, it); wanted.push(row);
  }
  const shown = new Set(items.map((i) => i.id));
  for (const [id] of S.rows) if (!shown.has(id)) S.rows.delete(id);
  let pruned = false; for (const id of S.multi) if (!shown.has(id)) { S.multi.delete(id); pruned = true; }
  if (pruned || box._picks !== S.multi.size) { box._picks = S.multi.size; renderSelBar(); }
  const all = S.header && S.header.querySelector(".pick-all");
  if (all) { const n = S.multi.size; all.classList.toggle("on", n > 0 && n === items.length); all.classList.toggle("some", n > 0 && n < items.length); }
  for (const [g] of S.groups) if (!usedGroups.has(g)) S.groups.delete(g);
  const current = [...box.children];
  if (current.length !== wanted.length || current.some((el, i) => el !== wanted[i])) box.replaceChildren(...wanted);
}
function makeRow(it) {
  const row = document.createElement("div");
  row.className = "row"; row.dataset.id = it.id; row.setAttribute("role", "option"); row.tabIndex = -1;
  const P = listPrefs();
  row.innerHTML = `<button class="pick" type="button" tabindex="-1" aria-label="Selecionar"></button>${P.thumb ? '<div class="thumb"></div>' : ""}<div class="name"><div class="n"></div><div class="m"></div></div>${S.cols.map((c) => `<div class="c c-${c} ${COLS[c].cls || ""}"></div>`).join("")}<div class="row-actions"></div>`;
  row._cells = Object.fromEntries(S.cols.map((c) => [c, row.querySelector(`.c-${c}`)]));
  if (row._cells.progress) row._cells.progress.innerHTML = '<div class="bar-line"><b></b></div><span class="pct"></span>';
  if (row._cells.speed) row._cells.speed.innerHTML = '<span class="sp"></span><span class="eta"></span>';
  if (row._cells.stack) row._cells.stack.innerHTML = '<b class="s1 mono"></b><span class="s2"></span>';
  return row;
}
function setText(el, v) { if (el && el.textContent !== v) el.textContent = v; }
function updateRow(row, it) {
  const r = row._v || (row._v = {}), C = row._cells;
  paintPick(row, it);
  const draggable = S.filter === "queue"; if (row.draggable !== draggable) row.draggable = draggable;
  const th = row.querySelector(".thumb");
  if (th && (r.thumb !== it.thumbnail || r.name !== it.name)) {
    th.style.backgroundImage = it.thumbnail ? `url('${it.thumbnail.replace(/'/g, "%27")}')` : "";
    th.innerHTML = it.thumbnail ? "" : fileIconHTML(it, false);
    th.classList.toggle("playable", !!(it.media && /^(MP4|M4V|WEBM|MKV|MOV|MP3|M4A|OPUS|OGG|WAV|FLAC|GIF|JPG|JPEG|PNG|WEBP)$/.test(ext(it.name))));
    r.thumb = it.thumbnail; r.name = it.name;
  }
  const nEl = row._n || (row._n = row.querySelector(".n")), mEl = row._m || (row._m = row.querySelector(".m"));
  if (r.title !== it.name) { setText(nEl, it.name); nEl.title = it.name; r.title = it.name; }
  const details = listPrefs().details;
  const quality = it.kind === "video" ? qualityLabel(it) : "";
  const meta = details ? [it.site, quality, it.status === "scheduled" ? "agendado " + fmtTime(it.scheduled) : ""].filter(Boolean).join(" · ") || it.category : "";
  // colunas escolhidas que não couberam: com rótulo, logo abaixo do nome
  const below = (S.colsBelow || []).filter((c) => !(details && ((c === "site" && it.site) || (c === "quality" && quality))))
    .map((c) => [c, colText(c, it)]).filter(([, v]) => v && v !== "—");
  // espaço entre os campos: é onde a linha pode quebrar
  const html = [meta ? `<span class="mt">${esc(meta)}</span>` : "", ...below.map(([c, v]) => `<span class="ov"><i>${COLS[c].label}</i>${esc(v)}</span>`)].filter(Boolean).join(" ");
  if (r.meta !== html) {
    mEl.innerHTML = html; mEl.classList.toggle("has-ov", below.length > 0); r.meta = html;
    mEl.title = [meta, ...below.map(([c, v]) => `${COLS[c].label} ${v}`)].filter(Boolean).join(" · ");
  }
  if (C.format) setText(C.format, fmtOf(it));
  if (C.size) setText(C.size, it.status === "completed" || !it.total ? fmtSize(it.total) : `${fmtSize(it.downloaded)} / ${fmtSize(it.total)}`);
  if (C.progress) {
    // concluído: no lugar da barra cheia, a data e a hora em que terminou
    const done = it.status === "completed";
    if (C.progress.classList.contains("done") !== done) {
      C.progress.classList.toggle("done", done);
      C.progress.innerHTML = done ? '<span class="done-at"></span>' : '<div class="bar-line"><b></b></div><span class="pct"></span>';
    }
    if (done) { const v = `${I.check}<span>${esc(fmtDoneAt(it.completed))}</span>`; const d = C.progress.firstChild; if (d._v !== v) { d.innerHTML = v; d._v = v; } }
    else {
      const pct = it.total ? Math.round(it.progress * 100) : 0;
      const b = C.progress.querySelector("b"); const w = `${(it.progress * 100).toFixed(1)}%`; if (b.style.width !== w) b.style.width = w;
      setText(C.progress.querySelector(".pct"), it.total ? `${pct}%` : "—");
    }
  }
  if (C.stack) {
    const done = it.status === "completed";
    setText(C.stack.querySelector(".s1"), done || !it.total ? fmtSize(it.total) || "—" : `${fmtSize(it.downloaded)} / ${fmtSize(it.total)}`);
    const label = it.refreshPending ? "Aguardando link" : it.status === "downloading" ? [fmtSpeed(it.speed) || "…", fmtEta(it.eta)].filter(Boolean).join(" · ")
      : done ? (C.progress ? it.statusLabel : fmtDoneAt(it.completed)) : it.statusLabel;
    const v = `<span class="status st-${it.status}">${it.status === "completed" ? I.check : it.status === "paused" ? I.pause : it.status === "error" ? I.warn : it.status === "scheduled" ? I.clock : '<span class="dot"></span>'}${esc(label)}</span>`;
    const s2 = C.stack.querySelector(".s2"); if (s2._v !== v) { s2.innerHTML = v; s2._v = v; }
  }
  if (C.speed) {
    setText(C.speed.querySelector(".sp"), it.status === "downloading" ? (fmtSpeed(it.speed) || "…") : "—");
    setText(C.speed.querySelector(".eta"), it.status === "downloading" ? fmtEta(it.eta) : "");
  }
  if (C.queue) setText(C.queue, it.queuePos ? `#${it.queuePos}` : "—");
  if (C.started) setText(C.started, it.started ? fmtTime(it.started) : "—");
  if (C.finished) setText(C.finished, it.completed ? fmtTime(it.completed) : "—");
  if (C.elapsed) { const e = elapsedOf(it); setText(C.elapsed, e > 0 ? fmtDur(e) || "0:00" : "—"); }
  if (C.added) setText(C.added, fmtTime(it.created));
  if (C.site) setText(C.site, it.site || "—");
  if (C.quality) setText(C.quality, it.kind === "video" ? qualityLabel(it) : "—");
  if (C.folder) { const d = it.path ? it.path.replace(/[\\/][^\\/]*$/, "") : it.category; setText(C.folder, d || "—"); C.folder.title = d || ""; }
  if (r.status !== it.status || r.detail !== it.detail || r.err !== it.errorCode || r.refresh !== it.refreshPending) {
    r.status = it.status; r.detail = it.detail; r.err = it.errorCode; r.refresh = it.refreshPending;
    const label = it.refreshPending ? "Aguardando link" : it.status === "downloading" && it.detail ? it.detail : it.statusLabel;
    const icon = it.status === "completed" ? I.check : it.status === "paused" ? I.pause : it.status === "error" ? I.warn : it.status === "scheduled" ? I.clock : '<span class="dot"></span>';
    if (C.status) C.status.innerHTML = `<span class="status st-${it.status}">${icon}${esc(label)}</span>`;
    row.querySelector(".row-actions").innerHTML = rowActions(it);
  }
}

/* ------------------------------------------------------------ seleção múltipla
   Clique: um item (abre os detalhes). Ctrl+clique ou a caixinha: junta/tira da seleção. Shift+clique: intervalo
   (Ctrl+Shift+clique soma o intervalo ao que já estava marcado). Com itens marcados, o clique simples também junta/tira
   (a seleção não some por engano). Teclado: Shift+↑/↓ estende, Ctrl+Espaço marca/desmarca, Ctrl+A todos, Esc limpa. */
function paintPick(el, it) {
  const picked = S.multi.has(it.id);
  el.setAttribute("aria-selected", picked || S.selected === it.id); el.dataset.status = it.status;
  el.classList.toggle("picked", picked);
  const pk = el.querySelector(".pick");
  if (pk && pk.getAttribute("aria-pressed") !== String(picked)) { pk.setAttribute("aria-pressed", String(picked)); pk.setAttribute("aria-label", picked ? "Tirar da seleção" : "Selecionar"); }
}
function afterPick() { document.body.classList.toggle("picking", S.multi.size > 0); renderList(); renderDrawer(); renderSelBar(); }
function togglePick(id, withCurrent = false) {
  if (withCurrent && !S.multi.size && S.selected && S.selected !== id) S.multi.add(S.selected);   // Ctrl+clique depois de um clique: soma os dois
  if (S.multi.has(id)) { S.multi.delete(id); if (S.selected === id) S.selected = [...S.multi].pop() || null; }
  else { S.multi.add(id); S.selected = id; }
  S.anchor = id; S.drawerKey = "";
  afterPick();
}
function rangePick(toId, keep) {
  const vis = visibleItems().map((i) => i.id);
  const a = vis.indexOf(S.anchor || S.selected), b = vis.indexOf(toId);
  if (a < 0 || b < 0) return togglePick(toId);
  if (!keep) S.multi.clear();
  for (const id of vis.slice(Math.min(a, b), Math.max(a, b) + 1)) S.multi.add(id);
  S.selected = toId; S.drawerKey = "";
  afterPick();
}
function pickAll(on = true) {
  S.multi = on ? new Set(visibleItems().map((i) => i.id)) : new Set();
  if (!on) S.anchor = null;
  afterPick();
}
function renderSelBar() {
  const bar = $("#selbar"); if (!bar) return;
  document.body.classList.toggle("picking", S.multi.size > 0);
  const items = [...S.multi].map((id) => S.byId.get(id)).filter(Boolean);
  bar.hidden = !items.length;
  if (!items.length) return;
  const n = items.length, total = visibleItems().length;
  const can = {
    start: items.filter((i) => ["paused", "error", "queued", "scheduled"].includes(i.status)).length,
    pause: items.filter((i) => ["downloading", "queued"].includes(i.status)).length,
    restart: items.filter((i) => i.status !== "downloading").length,
  };
  const RESTART = ico('<path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1L3.5 8.3"/><path d="M3.5 3.8v4.5H8"/>', 15, 1.9);
  const b = (k, icon, label, count, cls = "") => `<button class="btn sm ${cls}" type="button" data-bulk="${k}" title="${label}${count && count !== n ? ` (${count})` : ""}" aria-label="${label}" ${count === 0 ? "disabled" : ""}>${icon}<span class="lbl">${label}</span>${count && count !== n ? `<span class="mono cnt">${count}</span>` : ""}</button>`;
  bar.innerHTML = `<b>${n} ${n === 1 ? "selecionado" : "selecionados"}</b>
    ${n < total ? `<button class="btn sm ghost" type="button" data-bulk="all" title="Selecionar todos desta lista (Ctrl+A)">Selecionar todos <span class="mono">${total}</span></button>`
      : `<button class="btn sm ghost" type="button" data-bulk="none" title="Desmarcar todos (Esc)">Desmarcar todos</button>`}
    <span class="grow"></span>
    ${b("start", I.play, "Iniciar", can.start)}${b("pause", I.pause, "Pausar", can.pause)}${b("restart", RESTART, "Baixar de novo", can.restart)}
    ${b("move", MI.move, "Mover…", n)}${b("copy", I.link, "Copiar links", n)}${b("remove", I.trash, "Excluir…", n, "danger")}
    <button class="btn sm icon ghost" type="button" data-bulk="clear" aria-label="Limpar seleção (Esc)" title="Limpar seleção (Esc)">${I.close}</button>`;
}
async function bulk(action) {
  const items = [...S.multi].map((id) => S.byId.get(id)).filter(Boolean);
  const ids = (f) => items.filter(f).map((i) => i.id);
  switch (action) {
    case "all": return pickAll(true);
    case "clear": case "none": return pickAll(false);
    case "start": return call("start", ids((i) => ["paused", "error", "queued", "scheduled"].includes(i.status)));
    case "pause": return call("pause", ids((i) => ["downloading", "queued"].includes(i.status)));
    case "restart": return call("restart", ids((i) => i.status !== "downloading"));
    case "copy": await copy(items.map((i) => i.url).join("\n")); return toast({ title: items.length > 1 ? `${items.length} links copiados` : "Link copiado" });
    case "move": return moveItems(items.map((i) => i.id));
    case "remove": return confirmRemove(items.map((i) => i.id));
    default: return null;
  }
}

/* ------------------------------------------------------------ grade de miniaturas (como o Explorer) */
const PLAYABLE = /^(MP4|M4V|WEBM|MKV|MOV|MP3|M4A|OPUS|OGG|WAV|FLAC|GIF|JPG|JPEG|PNG|WEBP)$/;
function makeTile(it) {
  const t = document.createElement("div");
  t.className = "row tile"; t.dataset.id = it.id; t.setAttribute("role", "option"); t.tabIndex = -1;
  t.innerHTML = `<button class="pick" type="button" tabindex="-1" aria-label="Selecionar"></button><div class="thumb"><span class="t-ext"></span><span class="t-badge"></span><div class="t-bar"><b></b></div></div>
    <div class="t-name"></div><div class="t-meta"></div><div class="row-actions"></div>`;
  return t;
}
function updateTile(t, it) {
  const r = t._v || (t._v = {});
  paintPick(t, it);
  const draggable = S.filter === "queue"; if (t.draggable !== draggable) t.draggable = draggable;
  const th = t.querySelector(".thumb");
  if (r.thumb !== it.thumbnail || r.name !== it.name) {
    th.style.backgroundImage = it.thumbnail ? `url('${it.thumbnail.replace(/'/g, "%27")}')` : "";
    th.classList.toggle("has-img", !!it.thumbnail);
    th.querySelector(".t-ext").innerHTML = it.thumbnail ? "" : fileSheetSVG(it, 64);
    th.classList.toggle("playable", !!(it.media && PLAYABLE.test(ext(it.name))));
    r.thumb = it.thumbnail; r.name = it.name;
  }
  setText(t.querySelector(".t-name"), it.name); t.querySelector(".t-name").title = it.name;
  const pct = it.total ? Math.round(it.progress * 100) : 0;
  const meta = it.status === "downloading" ? [`${pct}%`, fmtSpeed(it.speed), fmtEta(it.eta)].filter(Boolean).join(" · ")
    : it.status === "completed" ? [fmtSize(it.total), fmtTime(it.completed)].filter((x) => x && x !== "—").join(" · ")
      : [it.statusLabel, it.total ? `${pct}%` : ""].filter(Boolean).join(" · ");
  setText(t.querySelector(".t-meta"), meta);
  const bar = t.querySelector(".t-bar"); bar.hidden = it.status === "completed" || !(it.total || it.status === "downloading");
  const w = `${(it.progress * 100).toFixed(1)}%`; const b = bar.firstElementChild; if (b.style.width !== w) b.style.width = w;
  if (r.status !== it.status || r.err !== it.errorCode) {
    r.status = it.status; r.err = it.errorCode;
    const icon = it.status === "completed" ? "" : it.status === "paused" ? I.pause : it.status === "error" ? I.warn : it.status === "scheduled" ? I.clock : it.status === "downloading" ? '<span class="dot"></span>' : "";
    t.querySelector(".t-badge").innerHTML = icon ? `<span class="status st-${it.status}">${icon}</span>` : "";
    t.querySelector(".row-actions").innerHTML = rowActions(it);
  }
}

/* ------------------------------------------------------------ exibição da lista (densidade, miniatura, colunas) */
let savePrefsTimer = 0;
function syncViewMode() { const v = listPrefs().view; $$("#view-mode button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.vm === v)); }
function setListPrefs(patch) {
  Object.assign(S.settings, patch);
  S.colKey = ""; S.headerKey = ""; renderList();
  clearTimeout(savePrefsTimer); savePrefsTimer = setTimeout(() => S.api.settings_save(patch), 350);
}
function openViewMenu(anchor) {
  if (S.viewMenu) { S.viewMenu.remove(); S.viewMenu = null; return; }
  const P = listPrefs();
  const el = document.createElement("div"); el.className = "popover view-menu"; el.setAttribute("role", "dialog"); el.setAttribute("aria-label", "Exibição da lista");
  const extra = Object.keys(COLS).filter((c) => c !== "name");
  if (P.view === "grid") {
    el.innerHTML = `<div class="pv-sec"><div class="pv-label">MODO</div><div class="seg wide">${[["list", "Lista"], ["grid", "Grade"]].map(([k, l]) => `<button type="button" data-vm="${k}" aria-pressed="${P.view === k}">${l}</button>`).join("")}</div></div>
      <div class="pv-sec"><div class="pv-label">TAMANHO DOS QUADROS <span class="mono" id="pv-tile">${P.tile} px</span></div><input type="range" min="120" max="380" step="10" value="${P.tile}" id="pv-tile-range" aria-label="Tamanho dos quadros"></div>
      <div class="dim" style="font-size:11.5px">Passe o mouse sobre um vídeo concluído para ver a prévia no próprio quadro.</div>`;
  } else el.innerHTML = `<div class="pv-sec"><div class="pv-label">MODO</div><div class="seg wide">${[["list", "Lista"], ["grid", "Grade"]].map(([k, l]) => `<button type="button" data-vm="${k}" aria-pressed="${P.view === k}">${l}</button>`).join("")}</div></div>
    <div class="pv-sec"><div class="pv-label">DENSIDADE</div><div class="seg wide">${[["compact", "Compacta"], ["comfortable", "Confortável"], ["large", "Ampla"]].map(([k, l]) => `<button type="button" data-d="${k}" aria-pressed="${P.density === k}">${l}</button>`).join("")}</div></div>
    <div class="pv-sec"><div class="pv-label">MINIATURA <span class="mono" id="pv-thumb">${P.thumb ? P.thumb + " px" : "oculta"}</span></div><input type="range" min="0" max="220" step="4" value="${P.thumb}" id="pv-range" aria-label="Tamanho da miniatura"></div>
    <label class="pv-check"><input type="checkbox" id="pv-details" ${P.details ? "checked" : ""}>Mostrar detalhes abaixo do nome (site, qualidade)</label>
    <div class="pv-sec"><div class="pv-label">COLUNAS</div><div class="pv-cols">${extra.map((c) => `<label class="pv-check"><input type="checkbox" data-col="${c}" ${P.cols.includes(c) ? "checked" : ""}>${COLS[c].label}</label>`).join("")}</div>
    <div class="dim" style="font-size:11.5px;margin-top:6px">Em janelas estreitas, as que não couberem aparecem abaixo do nome de cada download.</div></div>
    <div class="pv-foot"><button type="button" class="btn sm ghost" id="pv-reset">Restaurar padrão</button></div>`;
  document.body.append(el);
  const r = anchor.getBoundingClientRect();
  el.style.top = `${r.bottom + 8}px`; el.style.left = `${Math.max(12, r.right - el.offsetWidth)}px`;
  S.viewMenu = el;
  el.addEventListener("click", (e) => {
    const vm = e.target.closest("[data-vm]");
    if (vm) { el.remove(); S.viewMenu = null; setListPrefs({ list_view: vm.dataset.vm }); syncViewMode(); return openViewMenu(anchor); }
    const d = e.target.closest("[data-d]");
    if (d) { $$("[data-d]", el).forEach((b) => b.setAttribute("aria-pressed", b === d)); const thumb = DENSITY_THUMB[d.dataset.d]; $("#pv-range", el).value = thumb; $("#pv-thumb", el).textContent = `${thumb} px`; setListPrefs({ list_density: d.dataset.d, list_thumb: thumb }); }
    if (e.target.id === "pv-reset") { el.remove(); S.viewMenu = null; setListPrefs({ list_density: "comfortable", list_thumb: 64, list_details: true, list_columns: DEFAULT_COLS.slice(), list_sort: { key: "added", dir: "desc" } }); }
  });
  el.addEventListener("input", (e) => {
    if (e.target.id === "pv-range") { const v = +e.target.value; $("#pv-thumb", el).textContent = v ? `${v} px` : "oculta"; setListPrefs({ list_thumb: v }); }
    if (e.target.id === "pv-tile-range") { const v = +e.target.value; $("#pv-tile", el).textContent = `${v} px`; setListPrefs({ grid_size: v }); }
  });
  el.addEventListener("change", (e) => {
    if (e.target.id === "pv-details") setListPrefs({ list_details: e.target.checked });
    if (e.target.dataset.col) setListPrefs({ list_columns: extra.filter((c) => $(`[data-col="${c}"]`, el).checked) });
  });
  setTimeout(() => document.addEventListener("mousedown", function off(ev) {
    if (!el.contains(ev.target) && ev.target !== anchor && !anchor.contains(ev.target)) { el.remove(); S.viewMenu = null; document.removeEventListener("mousedown", off); }
  }), 0);
}

/* ------------------------------------------------------------ prévia ao passar o mouse na miniatura */
let hoverTimer = 0;
function showHoverPreview(th) {
  const row = th.closest(".row"); const it = row && S.byId.get(row.dataset.id);
  if (!it || !it.media) return;
  hideHoverPreview();
  const e = ext(it.name), isImg = /^(GIF|JPG|JPEG|PNG|WEBP)$/.test(e), isAudio = /^(MP3|M4A|OPUS|OGG|WAV|FLAC)$/.test(e);
  if (isAudio) return;
  if (row.classList.contains("tile")) {   // na grade a prévia toca dentro do próprio quadro
    if (isImg && it.thumbnail) return;
    const box = document.createElement("div"); box.className = "inline-preview";
    box.innerHTML = isImg ? `<img src="${esc(it.media)}" alt="">` : `<video src="${esc(it.media)}" muted autoplay loop playsinline preload="metadata"></video>`;
    th.append(box);
    const v = box.querySelector("video");
    if (v) v.addEventListener("loadedmetadata", () => { if (v.duration > 8) v.currentTime = v.duration * 0.15; }, { once: true });
    S.hoverBox = box; return;
  }
  const box = document.createElement("div"); box.className = "hover-preview";
  box.innerHTML = isImg ? `<img src="${esc(it.media)}" alt="">` : `<video src="${esc(it.media)}" muted autoplay loop playsinline preload="metadata"></video>`;
  document.body.append(box);
  const v = box.querySelector("video");
  if (v) v.addEventListener("loadedmetadata", () => { if (v.duration > 8) v.currentTime = v.duration * 0.15; }, { once: true });
  const r = th.getBoundingClientRect();
  const place = (W, H) => {
    const left = r.right + 12 + W < innerWidth ? r.right + 12 : Math.max(12, r.left - W - 12);
    box.style.width = `${W}px`; box.style.height = `${H}px`;
    box.style.left = `${left}px`; box.style.top = `${Math.max(12, Math.min(innerHeight - H - 12, r.top + r.height / 2 - H / 2))}px`;
  };
  place(360, 203);
  // a janela de prévia acompanha a proporção da mídia (até 420 × 420)
  const media = box.querySelector("video, img");
  media.addEventListener(media.tagName === "VIDEO" ? "loadedmetadata" : "load", () => {
    const w = media.videoWidth || media.naturalWidth, h = media.videoHeight || media.naturalHeight; if (!w || !h) return;
    const k = Math.min(420 / w, 420 / h); place(Math.max(160, Math.round(w * k)), Math.max(120, Math.round(h * k)));
  }, { once: true });
  S.hoverBox = box;
}
function hideHoverPreview() { clearTimeout(hoverTimer); if (S.hoverBox) { const v = S.hoverBox.querySelector("video"); if (v) { v.pause(); v.removeAttribute("src"); v.load(); } S.hoverBox.remove(); S.hoverBox = null; } }

function rowActions(it) {
  const b = (act, icon, label) => `<button class="btn sm icon ghost" type="button" data-act="${act}" data-id="${it.id}" aria-label="${label}" title="${label}">${icon}</button>`;
  const out = [];
  if (it.status === "downloading") out.push(b("pause", I.pause, "Pausar"));
  else if (["paused", "error", "queued", "scheduled"].includes(it.status)) out.push(b("start", I.play, it.status === "error" ? "Tentar de novo" : "Iniciar"));
  if (it.status === "completed") out.push(b("open", I.open, "Abrir"), b("folder", I.folder, "Mostrar na pasta"));
  out.push(b("menu", I.more, "Mais opções"));
  return out.join("");
}

/* Menu de opções do download: botão ⋯ no fim da linha, ou botão direito em qualquer parte dela.
   (O clique comum na linha abre os detalhes.) */
const MI = {
  move: ico('<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/><path d="M9 13h6"/><path d="m13 10 3 3-3 3"/>', 15, 1.9),
  info: ico('<circle cx="12" cy="12" r="9"/><path d="M12 16v-4.5"/><path d="M12 8h.01"/>', 15, 2),
  page: ico('<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3a14 14 0 0 1 0 18a14 14 0 0 1 0-18"/>', 15, 1.8),
  again: ico('<path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1L3.5 8.3"/><path d="M3.5 3.8v4.5H8"/>', 15, 1.9),
  top: ico('<path d="M5 4h14"/><path d="M12 20V9"/><path d="m7 13 5-5 5 5"/>', 15, 2),
};
function closeItemMenu() {
  if (!S.itemMenu) return;
  S.itemMenu.el.remove(); S.itemMenu.off(); document.querySelector(".row.menu-open")?.classList.remove("menu-open"); S.itemMenu = null;
}
function openItemMenu(id, anchor, at) {
  const again = S.itemMenu && S.itemMenu.id === id && anchor && S.itemMenu.anchor === anchor;
  closeItemMenu(); if (again) return;   // segundo clique no ⋯ fecha
  const it = S.byId.get(id); if (!it) return;
  const done = it.status === "completed";
  const groups = [
    [done && ["open", I.open, "Abrir"], done && ["folder", I.folder, "Mostrar na pasta"],
      done && it.media && PLAYABLE.test(ext(it.name)) && ["theater", I.expand, "Ver em tela grande"],
      it.status === "downloading" && ["pause", I.pause, "Pausar"],
      ["paused", "queued", "scheduled", "error"].includes(it.status) && ["start", I.play, it.status === "error" ? "Tentar de novo" : "Iniciar agora"]],
    [["move", MI.move, done ? "Mover para outra pasta…" : "Salvar em outra pasta…"],
      ["queued", "paused"].includes(it.status) && ["top", MI.top, "Mover para o topo da fila"],
      ["copy", I.link, "Copiar link"], it.page && ["page", MI.page, "Abrir página de origem"],
      it.status !== "downloading" && ["restart", MI.again, "Baixar de novo"]],
    [["select", MI.info, "Detalhes"]],
    [["remove", I.trash, "Excluir…", "danger"]],
  ].map((g) => g.filter(Boolean)).filter((g) => g.length);
  const el = document.createElement("div");
  el.className = "popover item-menu"; el.setAttribute("role", "menu"); el.setAttribute("aria-label", `Opções de ${it.name}`);
  el.innerHTML = `<div class="im-title" title="${esc(it.name)}">${esc(it.name)}</div>` + groups.map((g) => g.map(([a, icon, label, cls]) =>
    `<button type="button" role="menuitem" class="im-item ${cls || ""}" data-act="${a}" data-id="${esc(it.id)}">${icon}<span>${label}</span></button>`).join("")).join('<div class="im-sep"></div>');
  document.body.append(el);
  // ao lado do ⋯ (alinhado pela direita), ou onde o botão direito foi clicado; sempre dentro da janela
  const w = el.offsetWidth, h = el.offsetHeight, r = anchor ? anchor.getBoundingClientRect() : null;
  let x = r ? r.right - w : at.x, y = r ? r.bottom + 6 : at.y;
  if (y + h > innerHeight - 8) y = r ? Math.max(8, r.top - h - 6) : Math.max(8, innerHeight - h - 8);
  el.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, x))}px`; el.style.top = `${Math.max(8, y)}px`;
  S.rows.get(id)?.classList.add("menu-open");
  const outside = (e) => { if (S.itemMenu && S.itemMenu.el === el && !el.contains(e.target) && !(anchor && anchor.contains(e.target))) closeItemMenu(); };
  const key = (e) => {
    if (e.key === "Escape") { e.stopPropagation(); closeItemMenu(); anchor?.focus(); }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault(); e.stopPropagation();
      const items = $$(".im-item", el), i = items.indexOf(document.activeElement);
      items[(i + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length]?.focus();
    }
  };
  const gone = () => closeItemMenu();
  // rolar a lista de verdade fecha o menu; um ajuste pequeno (o fim de uma rolagem suave) não
  const list = $("#list"), top0 = list.scrollTop;
  const scrolled = () => { if (Math.abs(list.scrollTop - top0) > 24) closeItemMenu(); };
  // o clique/botão direito que abriu o menu já passou do mousedown: dá para escutar já
  document.addEventListener("mousedown", outside, true);
  document.addEventListener("keydown", key, true); window.addEventListener("resize", gone);
  list.addEventListener("scroll", scrolled, { passive: true });
  S.itemMenu = { id, anchor, el, off() {
    document.removeEventListener("mousedown", outside, true); document.removeEventListener("keydown", key, true);
    window.removeEventListener("resize", gone); list.removeEventListener("scroll", scrolled);
  } };
  if (!at) el.querySelector(".im-item")?.focus({ preventScroll: true });
}

/* ------------------------------------------------------------ painel de detalhes */
const ERROR_ACTIONS = {
  login: [["login", "Usar login do navegador"], ["start", "Tentar de novo"]],
  cookies: [["login", "Revisar o login do navegador"], ["start", "Tentar de novo"]],
  botcheck: [["start", "Tentar de novo"], ["login", "Usar login do navegador"]],
  expired: [["refresh", "Renovar link"], ["start", "Tentar de novo"]],
  unsupported: [["as-file", "Baixar como arquivo"], ["page", "Abrir página"]],
  novideo: [["as-file", "Baixar como arquivo"], ["page", "Abrir página"]],
  disk: [["settings", "Escolher outra pasta"], ["start", "Tentar de novo"]],
  drm: [["page", "Abrir página"]], geo: [["page", "Abrir página"]], unavailable: [["page", "Abrir página"]],
  ffmpeg: [["settings-video", "Ver configurações de vídeo"], ["start", "Tentar de novo"]],
};
function renderDrawer() {
  const dr = $("#drawer"), it = S.selected && S.byId.get(S.selected);
  dr.classList.toggle("open", !!it);
  document.body.classList.toggle("with-drawer", !!it);
  if (!it) { S.drawerKey = ""; if (S.drawerPlayer) { S.drawerPlayer.destroy(); S.drawerPlayer = null; } return; }
  const key = [it.id, it.status, it.errorCode, it.refreshPending, it.thumbnail, it.name, it.path].join("|");
  if (key !== S.drawerKey) {
    S.drawerKey = key;
    if (S.drawerPlayer) { S.drawerPlayer.destroy(); S.drawerPlayer = null; }
    $("#drawer-in").innerHTML = drawerHTML(it);
    S.drawerPlayer = mountPlayer($("#drawer-in .player.vxp"), it);
    if (!S.drawerPlayer) mountImage($('#drawer-in .player[data-kind="image"]'));
    if (S.drawerPlayer && S.autoplay) { S.drawerPlayer.media.play().catch(() => {}); S.player = S.drawerPlayer; }
    S.autoplay = false;
    fitPlayer($("#drawer-in .player"));
  }
  const p = $("#d-prog"); if (p) p.style.width = `${(it.progress * 100).toFixed(1)}%`;
  const bytes = $("#d-bytes");
  if (bytes) bytes.textContent = it.status === "downloading"
    ? [it.total ? `${fmtSize(it.downloaded)} de ${fmtSize(it.total)}` : fmtSize(it.downloaded), fmtSpeed(it.speed), fmtEta(it.eta, true)].filter(Boolean).join(" · ")
    : it.total ? `${fmtSize(it.downloaded)} de ${fmtSize(it.total)} (${Math.round(it.progress * 100)}%)` : "";
}
function drawerHTML(it) {
  const prev = playerHTML(it) || (it.thumbnail ? `<div class="preview" style="background-image:url('${esc(it.thumbnail)}')"></div>` : fileIconHTML(it));
  const facts = [
    ["Status", it.refreshPending ? "Aguardando link novo" : it.statusLabel],
    it.kind === "video" ? ["Qualidade", qualityLabel(it)] : ["Conexões", String(it.connections)],
    ["Tamanho", it.total ? fmtSize(it.total) : "—"],
    it.duration ? ["Duração", fmtDur(it.duration)] : null,
    ["Pasta", it.path ? it.path : it.category],
    ["Site", it.site || "—"],
    ["Adicionado", fmtTime(it.created)],
    it.started ? ["Início", fmtTime(it.started)] : null,
    it.completed ? ["Concluído", fmtTime(it.completed)] : null,
    it.started && it.completed > it.started ? ["Tempo de download", fmtDur(it.completed - it.started) || "menos de 1 s"] : null,
    it.scheduled && it.status === "scheduled" ? ["Agendado", fmtTime(it.scheduled)] : null,
  ].filter(Boolean);
  let notice = "";
  if (it.status === "error") {
    const acts = (ERROR_ACTIONS[it.errorCode] || [["start", "Tentar de novo"]]).map(([a, l], i) => `<button class="btn sm ${i === 0 ? "primary" : ""}" type="button" data-act="${a}" data-id="${it.id}">${l}</button>`).join("");
    notice = `<div class="notice"><strong>Não foi possível concluir</strong>${esc(it.error)}<div class="acts">${acts}</div></div>`;
  } else if (it.refreshPending) {
    notice = `<div class="notice info"><strong>Aguardando o link novo</strong>Abri a página de origem no navegador. Clique de novo no download lá: o Vortex troca o link e continua de onde parou.</div>`;
  }
  const a = (act, label, cls = "") => `<button class="btn sm ${cls}" type="button" data-act="${act}" data-id="${it.id}">${label}</button>`;
  const actions = [];
  if (it.status === "completed") actions.push(a("open", `${I.open} Abrir`, "primary"), a("folder", `${I.folder} Mostrar na pasta`));
  if (it.status === "downloading") actions.push(a("pause", `${I.pause} Pausar`));
  if (["paused", "queued", "scheduled"].includes(it.status)) actions.push(a("start", `${I.play} Iniciar agora`, "primary"));
  if (["queued", "paused"].includes(it.status)) actions.push(a("top", "Mover para o topo da fila"));
  if (it.kind === "http" && it.status !== "completed" && !it.refreshPending) actions.push(a("refresh", "Renovar link"));
  actions.push(a("copy", `${I.link} Copiar link`));
  if (it.page) actions.push(a("page", "Abrir página"));
  if (it.status !== "downloading") actions.push(a("restart", "Baixar de novo"));
  actions.push(a("remove", "Excluir…", "danger"));
  return `<div class="drawer-top"><span class="label">DETALHES</span><button class="btn sm icon ghost" type="button" data-act="close-drawer" aria-label="Fechar detalhes">${I.close}</button></div>
    ${prev}
    <div><div class="d-title">${esc(it.name)}</div><div class="d-sub">${esc([it.uploader, it.site].filter(Boolean).join(" · "))}</div></div>
    ${it.status !== "completed" ? `<div><div class="bar-line"><b id="d-prog"></b></div><div class="d-sub mono" id="d-bytes" style="margin-top:7px"></div></div>` : ""}
    ${notice}
    <dl class="facts">${facts.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join("")}<dt>Link</dt><dd class="mono" style="font-size:11px">${esc(it.url)}</dd></dl>
    <div class="d-actions">${actions.join("")}</div>`;
}

/* Ajusta o player à proporção real da mídia assim que ela carrega (vídeo vertical, GIF quadrado…). */
function fitPlayer(box) {
  const el = box && box.querySelector("video, img"); if (!el) return;
  const apply = () => {
    const w = el.videoWidth || el.naturalWidth, h = el.videoHeight || el.naturalHeight;
    if (!w || !h) return;
    box.classList.toggle("tall", h > w * 1.05);
    box.style.aspectRatio = h > w * 1.05 ? "" : `${w} / ${h}`;
  };
  if ((el.videoWidth || el.naturalWidth)) apply();
  el.addEventListener(el.tagName === "VIDEO" ? "loadedmetadata" : "load", apply, { once: true });
}

/* Painel de detalhes redimensionável (arraste a borda esquerda) e modo cinema. */
function applyDrawerWidth() {
  const room = Math.max(320, innerWidth - 224 - 460);   // a lista sempre fica com pelo menos ~460 px
  const w = Math.max(320, Math.min(900, room, +S.settings.drawer_width || 380));
  document.documentElement.style.setProperty("--drawer-w", `${w}px`);
}
window.addEventListener("resize", () => { if (S.settings) applyDrawerWidth(); });
function bindDrawerResize() {
  applyDrawerWidth();
  const grip = $("#drawer-grip"); let start = null;
  grip.addEventListener("pointerdown", (e) => { start = { x: e.clientX, w: $("#drawer").offsetWidth }; grip.setPointerCapture(e.pointerId); document.body.classList.add("resizing"); });
  grip.addEventListener("pointermove", (e) => {
    if (!start) return;
    const w = Math.max(320, Math.min(Math.min(900, innerWidth - 560), start.w + (start.x - e.clientX)));
    S.settings.drawer_width = w; applyDrawerWidth();
  });
  grip.addEventListener("pointerup", () => { if (!start) return; start = null; document.body.classList.remove("resizing"); call("settings_save", { drawer_width: S.settings.drawer_width }); });
  grip.addEventListener("dblclick", () => { S.settings.drawer_width = 380; applyDrawerWidth(); call("settings_save", { drawer_width: 380 }); });
}
/* ------------------------------------------------------------ player do Vortex (detalhes e cinema)
   Controles próprios no visual do app: anterior/próximo da lista, ±10 s, velocidade, volume, repetir, cinema e tela
   cheia de verdade (a janela inteira, sem a barra de título; sai com Esc ou pelo botão do próprio player). */
const PL = { volume: 1, muted: false, rate: 1, autoNext: false, loop: false };   // valem para a sessão inteira
const RATES = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
const PI = {
  play: '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4.2c0-.8.9-1.3 1.6-.9l11.5 7.3c.6.4.6 1.4 0 1.8L8.6 19.7c-.7.4-1.6-.1-1.6-.9z"/></svg>',
  pause: '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="4" width="4.2" height="16" rx="1.3"/><rect x="13.8" y="4" width="4.2" height="16" rx="1.3"/></svg>',
  big: '<svg width="30" height="30" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4.2c0-.8.9-1.3 1.6-.9l11.5 7.3c.6.4.6 1.4 0 1.8L8.6 19.7c-.7.4-1.6-.1-1.6-.9z"/></svg>',
  prev: '<svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M18.6 5.3c.6-.4 1.4 0 1.4.8v11.8c0 .8-.8 1.2-1.4.8L10 13c-.6-.4-.6-1.3 0-1.7z"/><rect x="4" y="5" width="2.6" height="14" rx="1.1"/></svg>',
  next: '<svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M5.4 5.3C4.8 4.9 4 5.3 4 6.1v11.8c0 .8.8 1.2 1.4.8L14 13c.6-.4.6-1.3 0-1.7z"/><rect x="17.4" y="5" width="2.6" height="14" rx="1.1"/></svg>',
  back: `${ico('<path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1L3.5 8.3"/><path d="M3.5 3.8v4.5H8"/>', 20, 1.9)}<b>10</b>`,
  fwd: `${ico('<path d="M20.5 12a8.5 8.5 0 1 1-2.6-6.1l2.6 2.4"/><path d="M20.5 3.8v4.5H16"/>', 20, 1.9)}<b>10</b>`,
  vol: ico('<path d="M11 5 6.5 9H3v6h3.5l4.5 4z" fill="currentColor"/><path d="M15.5 8.8a4.5 4.5 0 0 1 0 6.4"/><path d="M18.5 5.8a8.6 8.6 0 0 1 0 12.4"/>', 18),
  mute: ico('<path d="M11 5 6.5 9H3v6h3.5l4.5 4z" fill="currentColor"/><path d="m22 9.5-5 5"/><path d="m17 9.5 5 5"/>', 18),
  full: ico('<path d="M8.5 3.5h-3a2 2 0 0 0-2 2v3"/><path d="M20.5 8.5v-3a2 2 0 0 0-2-2h-3"/><path d="M3.5 15.5v3a2 2 0 0 0 2 2h3"/><path d="M15.5 20.5h3a2 2 0 0 0 2-2v-3"/>', 18),
  unfull: ico('<path d="M8.5 3.5v3a2 2 0 0 1-2 2h-3"/><path d="M20.5 8.5h-3a2 2 0 0 1-2-2v-3"/><path d="M3.5 15.5h3a2 2 0 0 1 2 2v3"/><path d="M15.5 20.5v-3a2 2 0 0 1 2-2h3"/>', 18),
  cinema: ico('<rect x="2.5" y="5" width="19" height="14" rx="2.2"/><path d="M2.5 9h19"/>', 18),
  loop: ico('<path d="m17 2.5 3.5 3.5-3.5 3.5"/><path d="M3.5 11.5v-1a4.5 4.5 0 0 1 4.5-4.5h12.5"/><path d="m7 21.5-3.5-3.5 3.5-3.5"/><path d="M20.5 12.5v1a4.5 4.5 0 0 1-4.5 4.5H3.5"/>', 17),
};
const rateLabel = (r) => `${String(r).replace(".", ",")}×`;
const clock = (s) => { s = Math.max(0, Math.floor(s || 0)); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = String(s % 60).padStart(2, "0"); return h ? `${h}:${String(m).padStart(2, "0")}:${x}` : `${m}:${x}`; };

/* Arquivos sem prévia: ícone da família (compactado, programa, documento…) com a extensão em destaque. */
const FILE_FAM = [
  ["archive", "Compactado", /^(ZIP|RAR|7Z|TAR|GZ|BZ2|XZ|ZST|CAB|TGZ)$/, '<path d="M21 8v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8"/><rect x="2" y="3" width="20" height="5" rx="1"/><path d="M10 12h4"/>', "#f5a524"],
  ["app", "Programa", /^(EXE|MSI|MSIX|APPX|APK|BAT|CMD|JAR|DMG|DEB|RPM|APPIMAGE)$/, '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M3 8.5h18M7 6h.01M10 6h.01M9 14l2 2 4-4"/>', "#5aa9ff"],
  ["disk", "Imagem de disco", /^(ISO|IMG|VHD|VHDX|VMDK|BIN|CUE)$/, '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.5"/><path d="M12 3a9 9 0 0 1 9 9"/>', "#b48cff"],
  ["pdf", "PDF", /^(PDF)$/, '<path d="M14 2.5H6.5a2 2 0 0 0-2 2v15a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V8Z"/><path d="M14 2.5V8h5.5"/><path d="M8 15.5h8M8 12h5"/>', "#ff5b5b"],
  ["sheet", "Planilha", /^(XLS|XLSX|ODS|CSV|TSV|NUMBERS)$/, '<rect x="3.5" y="3" width="17" height="18" rx="2"/><path d="M3.5 9h17M3.5 15h17M10 3v18"/>', "#34c77b"],
  ["slides", "Apresentação", /^(PPT|PPTX|ODP|KEY)$/, '<rect x="2.5" y="4" width="19" height="13" rx="2"/><path d="M12 17v4M8 21h8"/>', "#ff8a3d"],
  ["doc", "Documento", /^(DOC|DOCX|ODT|RTF|TXT|MD|EPUB|MOBI|PAGES|LOG)$/, '<path d="M14 2.5H6.5a2 2 0 0 0-2 2v15a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V8Z"/><path d="M14 2.5V8h5.5M8 13h8M8 17h6"/>', "#6ea8ff"],
  ["code", "Código", /^(JS|TS|PY|JSON|XML|HTML|CSS|C|CPP|H|CS|JAVA|GO|RS|PHP|SH|PS1|SQL|YML|YAML|INI)$/, '<path d="m8 8-4 4 4 4M16 8l4 4-4 4M13.5 5l-3 14"/>', "#14d39a"],
  ["font", "Fonte", /^(TTF|OTF|WOFF|WOFF2)$/, '<path d="M4 20 10 4h1l6 16M6.5 14h8"/>', "#e8e8ec"],
  ["torrent", "Torrent", /^(TORRENT)$/, '<path d="M12 3v12M7 10l5 5 5-5M5 21h14"/>', "#3ddc84"],
  ["video", "Vídeo", /^(MP4|M4V|WEBM|MKV|MOV|AVI|WMV|FLV|MPG|MPEG|3GP|TS|VOB|RM|RMVB|OGV)$/, '<rect x="2.5" y="5" width="14" height="14" rx="2.5"/><path d="m16.5 10 5-3v10l-5-3"/>', "#ff6b75"],
  ["audio", "Áudio", /^(MP3|M4A|OPUS|OGG|WAV|FLAC|AAC|WMA|AIFF|AIF|MID|MIDI|AMR|APE|ALAC)$/, '<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>', "#ff3d8b"],
  ["image", "Imagem", /^(JPG|JPEG|PNG|GIF|WEBP|PSD|AI|SVG|TIF|TIFF|BMP|HEIC|AVIF|ICO|RAW|CR2|NEF|DNG|EPS)$/, '<rect x="3" y="3" width="18" height="18" rx="2.5"/><circle cx="9" cy="9" r="2"/><path d="m21 15-4.5-4.5L6 21"/>', "#ffd28a"],
];
function fileFam(name) {
  const e = ext(name);
  const f = FILE_FAM.find(([, , re]) => re.test(e));
  return f ? { key: f[0], label: f[1], path: f[3], color: f[4], ext: e } : { key: "file", label: "Arquivo", path: '<path d="M14 2.5H6.5a2 2 0 0 0-2 2v15a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V8Z"/><path d="M14 2.5V8h5.5"/>', color: "#c9c9cf", ext: e };
}
/* Ícone de arquivo no estilo do Vortex: folha de vidro escuro com a dobra no canto, o símbolo do tipo em branco
   suave e a extensão numa etiqueta na cor do tema (a mesma linguagem do resto da janela). */
function fileSheetSVG(it, h, label = true) {
  const f = fileFam(it.name), e = (f.ext || (it.kind === "video" ? "VÍDEO" : "ARQ")).slice(0, 5);
  const bw = Math.min(34, Math.max(17, 6 + e.length * 4.7));
  const w = Math.round(h * 0.8);
  return `<svg class="fsheet" width="${w}" height="${h}" viewBox="0 0 40 50" aria-hidden="true">
    <path d="M9 2.5h17.5l9.5 9.5v31a4.5 4.5 0 0 1-4.5 4.5H9A4.5 4.5 0 0 1 4.5 43V7A4.5 4.5 0 0 1 9 2.5Z" class="fs-page"/>
    <path d="M26.5 2.5V8a4 4 0 0 0 4 4H36" class="fs-fold"/>
    <g transform="translate(11.8 ${label ? 12.6 : 15.6}) scale(.7)" class="fs-glyph">${f.path}</g>
    ${label ? `<rect x="2" y="33.6" width="${bw.toFixed(1)}" height="10" rx="2.6" class="fs-tag"/><text x="${(2 + bw / 2).toFixed(1)}" y="40.95" text-anchor="middle" class="fs-ext">${esc(e)}</text>`
      : `<rect x="9" y="39" width="12" height="2.6" rx="1.3" class="fs-tag"/>`}</svg>`;
}
function fileIconHTML(it, big = true) {
  const f = fileFam(it.name);
  return big ? `<div class="preview fileicon">${fileSheetSVG(it, 104)}<span>${esc(f.label)}${f.ext ? ` · ${esc(f.ext)}` : ""}</span></div>`
    : `<span class="fi">${fileSheetSVG(it, 26, false)}<b>${esc(f.ext || (it.kind === "video" ? "VÍDEO" : "ARQ"))}</b></span>`;
}
function mediaKind(it) {
  if (!it || !it.media) return "";
  const e = ext(it.name);
  if (/^(MP4|M4V|WEBM|MKV|MOV)$/.test(e)) return "video";
  if (/^(MP3|M4A|OPUS|OGG|WAV|FLAC)$/.test(e)) return "audio";
  if (/^(GIF|JPG|JPEG|PNG|WEBP)$/.test(e)) return "image";
  return "";
}
function playerHTML(it, inTheater = false) {
  const k = mediaKind(it);
  if (!k) return "";
  if (k === "image") {
    const max = inTheater ? "" : `<button class="btn sm icon ghost pl-max" type="button" data-act="theater" data-id="${it.id}" aria-label="Ver em tela grande" title="Ver em tela grande">${I.expand}</button>`;
    return `<div class="player" data-kind="image">${max}<img src="${esc(it.media)}" alt=""></div>`;
  }
  const poster = it.thumbnail && k === "video" ? ` poster="${esc(it.thumbnail)}"` : "";
  const tag = k === "video" ? `<video src="${esc(it.media)}" preload="metadata" playsinline${poster}></video>` : `<audio src="${esc(it.media)}" preload="metadata"></audio>`;
  const b = (p, icon, label, key = "", cls = "") => `<button type="button" class="${cls}" data-p="${p}" title="${label}${key ? ` (${key})` : ""}" aria-label="${label}">${icon}</button>`;
  // áudio: a capa (do site ou a embutida no arquivo) ou, sem capa, um disco que gira enquanto toca
  // áudio: as barras de vidro do painel, seguindo o volume da música; a capa (do site ou do arquivo) num canto
  const art = k === "audio" ? `<canvas class="vxp-viz" aria-hidden="true"></canvas>${it.thumbnail ? `<div class="vxp-art cover" style="background-image:url('${esc(it.thumbnail)}')"></div>`
    : `<div class="vxp-art note" aria-hidden="true">${ico('<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>', 22, 1.8)}</div>`}` : "";
  return `<div class="player vxp ${k === "audio" ? "audio" : ""}" data-kind="${k}" tabindex="0" aria-label="Player: ${esc(it.name)}" ${k === "audio" && it.thumbnail ? `style="--art:url('${esc(it.thumbnail)}')"` : ""}>
    ${tag}${art}
    ${k === "video" ? `<button class="vxp-big" type="button" data-p="play" aria-label="Reproduzir">${PI.big}</button>` : ""}
    <div class="vxp-ui">
      <div class="vxp-seek" role="slider" aria-label="Posição do vídeo" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><i class="buf"></i><i class="fill"></i><i class="knob"></i><span class="tip"></span></div>
      <div class="vxp-row">
        ${b("prev", PI.prev, "Anterior da lista", "Shift+P")}${b("back", PI.back, "Voltar 10 segundos", "J", "skip")}${b("play", PI.play, "Reproduzir", "Espaço", "pp")}${b("fwd", PI.fwd, "Avançar 10 segundos", "L", "skip")}${b("next", PI.next, "Próximo da lista", "Shift+N")}
        <span class="vxp-time">0:00<span class="tot"> <i>/</i> 0:00</span></span><span class="grow"></span>
        <button type="button" class="vxp-rate" data-p="rate" title="Velocidade e repetição" aria-label="Velocidade" aria-haspopup="menu">1×</button>
        <span class="vxp-vol">${b("mute", PI.vol, "Som", "M")}<input type="range" min="0" max="1" step="0.05" aria-label="Volume"></span>
        ${k === "video" ? `${inTheater ? "" : b("cinema", PI.cinema, "Modo cinema", "C")}${b("full", PI.full, "Tela cheia", "F")}` : ""}
      </div>
    </div>
    <div class="vxp-menu" role="menu" hidden></div>
    <div class="pl-err" hidden>Este formato não abre aqui. <button class="btn sm" type="button" data-act="open" data-id="${it.id}">Abrir no player do Windows</button></div>
  </div>`;
}

/* Barras do player de áudio: a mesma linguagem do painel principal (vidro canelado, luz na cor do tema), seguindo o
   volume real da música — calculado uma vez pelo Vortex com o FFmpeg. A luz acompanha a posição da faixa. Tocando: 30
   quadros por segundo; pausado: um quadro parado; "Efeitos visuais leves": barras paradas. */
function AudioViz(box, m, it) {
  const cv = box.querySelector(".vxp-viz"); if (!cv) return null;
  const ctx = cv.getContext("2d");
  let env = null, raf = 0, last = 0, alive = true, W = 0, H = 0, h = [], rib = null, ribW = 0;
  call("audio_peaks", it.id).then((r) => { if (r && Array.isArray(r.v) && r.v.length) env = r; if (alive) draw(0); });
  const level = (t) => {
    if (env) { const i = Math.max(0, Math.min(env.v.length - 1, Math.floor(t * env.rate))); return env.v[i] || 0; }
    return 0.42 + 0.18 * Math.sin(t * 2.3) + 0.12 * Math.sin(t * 5.1 + 1) + 0.08 * Math.sin(t * 9.7);   // sem o FFmpeg
  };
  function fit() {
    const r = cv.getBoundingClientRect(), k = Math.min(2, devicePixelRatio || 1);
    if (!r.width || !r.height) return false;
    if (Math.round(r.width * k) !== cv.width || Math.round(r.height * k) !== cv.height) {
      cv.width = Math.round(r.width * k); cv.height = Math.round(r.height * k); ctx.setTransform(k, 0, 0, k, 0, 0); rib = null;
    }
    W = r.width; H = r.height; return true;
  }
  function draw(dt) {
    if (!fit()) return;
    const n = Math.max(16, Math.min(56, Math.round(W / 11))), bw = W / n, gap = Math.max(1, bw * 0.08);
    if (h.length !== n) h = Array(n).fill(0.08);
    const t = m.currentTime || 0, playing = !m.paused && !m.ended, d = Number.isFinite(m.duration) && m.duration > 0 ? m.duration : 0;
    const c = THEME.rgb, light = mixRgb(c, [255, 255, 255], 0.45), deep = mixRgb(c, [0, 0, 0], 0.6);
    const px = d ? (t / d) * W : W * 0.3;
    ctx.clearRect(0, 0, W, H);
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1), mid = Math.abs(u - 0.5) * 2;
      // cada barra lê o volume um pouco atrás no tempo (a onda corre do centro para as pontas) e tem seu "timbre"
      const v = level(Math.max(0, t - mid * 0.18));
      const timbre = 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(i * 1.7 + t * 3.1 + Math.sin(i * 0.43 + t * 1.3) * 2));
      const shape = 0.35 + 0.65 * Math.exp(-((u - 0.5) ** 2) / 0.18);
      const target = playing ? Math.min(0.97, 0.1 + 0.88 * v * timbre * shape) : 0.06 + 0.3 * v * shape;
      const k = dt ? (target > h[i] ? 1 - Math.exp(-dt * 22) : 1 - Math.exp(-dt * 6)) : 1;   // sobe rápido, desce devagar
      h[i] += (target - h[i]) * k;
      const top = H - h[i] * H, near = Math.exp(-((((i + 0.5) * bw - px) / (W * 0.16)) ** 2)), B = 1 + 1.6 * near;
      const gr = ctx.createLinearGradient(0, top, 0, H);
      gr.addColorStop(0, `rgba(${deep},0)`); gr.addColorStop(0.4, `rgba(${c},${(0.24 * B).toFixed(3)})`);
      gr.addColorStop(0.85, `rgba(${c},${Math.min(1, 0.55 * B).toFixed(3)})`); gr.addColorStop(1, `rgba(${light},${Math.min(1, 0.8 * B).toFixed(3)})`);
      ctx.fillStyle = gr; ctx.fillRect(i * bw + gap / 2, top, bw - gap, H - top);
    }
    // luz na posição da faixa (por dentro das barras) e vidro canelado, como no painel
    ctx.globalCompositeOperation = "source-atop";
    const rg = ctx.createRadialGradient(px, H * 0.85, 0, px, H * 0.85, W * 0.28);
    rg.addColorStop(0, `rgba(${mixRgb(c, [255, 255, 255], 0.2)},${playing ? 0.75 : 0.45})`); rg.addColorStop(1, `rgba(${c},0)`);
    ctx.fillStyle = rg; ctx.fillRect(0, 0, W, H);
    if (!rib || ribW !== bw) {
      const o = document.createElement("canvas"); o.width = Math.max(2, Math.round(bw)); o.height = 2; const oc = o.getContext("2d");
      const g = oc.createLinearGradient(0, 0, o.width, 0);
      g.addColorStop(0, "rgba(0,0,0,.5)"); g.addColorStop(0.3, "rgba(0,0,0,0)"); g.addColorStop(0.55, "rgba(255,255,255,.12)"); g.addColorStop(1, "rgba(0,0,0,.45)");
      oc.fillStyle = g; oc.fillRect(0, 0, o.width, 2); rib = ctx.createPattern(o, "repeat"); ribW = bw;
    }
    ctx.fillStyle = rib; ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = "destination-over";
    const halo = ctx.createRadialGradient(px, H, 0, px, H, W * 0.4);
    halo.addColorStop(0, `rgba(${c},${playing ? 0.2 : 0.1})`); halo.addColorStop(1, `rgba(${c},0)`);
    ctx.fillStyle = halo; ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = "source-over";
  }
  function frame(ts) {
    raf = 0;
    if (!alive || !cv.isConnected) return;
    const dt = Math.min(0.1, (ts - (last || ts)) / 1000) || 0.033;
    if (ts - last >= 32) { last = ts; try { draw(dt); } catch (e) { h = []; } }
    if (!m.paused && !m.ended && !motionOff() && !document.hidden) raf = requestAnimationFrame(frame);
    else setTimeout(() => { if (alive) { try { draw(0); } catch (e) { /* */ } } }, 60);
  }
  const go = () => { if (!raf && alive) { last = 0; raf = requestAnimationFrame(frame); } };
  for (const ev of ["play", "playing", "seeked", "loadedmetadata"]) m.addEventListener(ev, go);
  m.addEventListener("pause", () => setTimeout(() => { if (alive) draw(0); }, 120));
  new ResizeObserver(() => { if (alive) { try { draw(0); } catch (e) { /* */ } } }).observe(cv);
  requestAnimationFrame(() => { try { draw(0); } catch (e) { /* */ } });
  return { stop() { alive = false; if (raf) cancelAnimationFrame(raf); } };
}

/* Zoom com Ctrl + roda (100% a 800%, centrado no cursor); com zoom, arrastar move a imagem e o duplo clique volta ao
   ajuste. Vale para vídeo e imagem, nos detalhes e no player grande. Só transform: nada de layout a cada passo. */
function makeZoom(box, el, hint) {
  const Z = { z: 1, tx: 0, ty: 0 };
  const lim = () => { const w = el.offsetWidth, h = el.offsetHeight; Z.tx = Math.min(0, Math.max(w * (1 - Z.z), Z.tx)); Z.ty = Math.min(0, Math.max(h * (1 - Z.z), Z.ty)); };
  const apply = () => {
    el.style.transformOrigin = "0 0";
    el.style.transform = Z.z === 1 ? "" : `translate(${Z.tx.toFixed(1)}px, ${Z.ty.toFixed(1)}px) scale(${Z.z.toFixed(3)})`;
    box.classList.toggle("zoomed", Z.z > 1);
  };
  Z.wheel = (e) => {
    // o retângulo já inclui o zoom atual: o ponto do conteúdo sob o cursor fica parado enquanto o zoom muda
    const r = el.getBoundingClientRect(), z1 = Z.z, z2 = Math.max(1, Math.min(8, z1 * (e.deltaY < 0 ? 1.18 : 1 / 1.18)));
    if (z2 === z1) return;
    const px = (e.clientX - r.left) / z1, py = (e.clientY - r.top) / z1;
    const bx = e.clientX - r.left + Z.tx, by = e.clientY - r.top + Z.ty;
    Z.z = z2; Z.tx = z2 === 1 ? 0 : bx - px * z2; Z.ty = z2 === 1 ? 0 : by - py * z2;
    lim(); apply(); hint && hint(`${Math.round(z2 * 100)}%`);
  };
  Z.pan = (dx, dy, start) => { Z.tx = start.tx + dx; Z.ty = start.ty + dy; lim(); apply(); };
  Z.reset = () => { if (Z.z === 1) return false; Z.z = 1; Z.tx = 0; Z.ty = 0; apply(); hint && hint("100%"); return true; };
  return Z;
}
function hintIn(box) {
  return (text, ms = 700) => {
    let h = box.querySelector(".vxp-hint");
    if (!h) { h = document.createElement("div"); h.className = "vxp-hint"; box.append(h); }
    h.textContent = text; h.classList.add("on"); clearTimeout(h._t); if (ms) h._t = setTimeout(() => h.classList.remove("on"), ms);
    return h;
  };
}
/* Imagem nos detalhes e no player grande: zoom, arrastar e duplo clique para voltar ao ajuste. */
function mountImage(box, { theater = false } = {}) {
  const img = box && box.querySelector("img"); if (!img) return null;
  const Z = makeZoom(box, img, hintIn(box));
  let pan = null;
  box.addEventListener("wheel", (e) => { if (!e.ctrlKey && !theater) return; e.preventDefault(); Z.wheel(e); }, { passive: false });
  img.addEventListener("pointerdown", (e) => { if (e.button || Z.z === 1) return; e.preventDefault(); pan = { x: e.clientX, y: e.clientY, tx: Z.tx, ty: Z.ty }; img.setPointerCapture(e.pointerId); box.classList.add("panning"); });
  img.addEventListener("pointermove", (e) => { if (pan) Z.pan(e.clientX - pan.x, e.clientY - pan.y, pan); });
  img.addEventListener("pointerup", () => { pan = null; box.classList.remove("panning"); });
  img.addEventListener("dblclick", (e) => { e.stopPropagation(); if (!Z.reset() && theater) setFull(!(TH && TH.full)); });
  img.draggable = false;
  return { box, zoom: Z };
}

/* Liga os controles a um <video>/<audio> já na página. Devolve o controle do player (ou null). */
function mountPlayer(box, it, { theater = false } = {}) {
  const m = box && box.querySelector("video, audio");
  if (!m) return null;
  const q = (s) => box.querySelector(s);
  const ui = { pp: q(".pp"), seek: q(".vxp-seek"), fill: q(".vxp-seek .fill"), buf: q(".vxp-seek .buf"), knob: q(".vxp-seek .knob"),
    tip: q(".vxp-seek .tip"), time: q(".vxp-time"), rate: q(".vxp-rate"), vol: q(".vxp-vol input"), mute: q('[data-p="mute"]'),
    menu: q(".vxp-menu"), full: q('[data-p="full"]'), err: q(".pl-err") };
  m.volume = PL.volume; m.muted = PL.muted; m.playbackRate = PL.rate; m.loop = PL.loop;
  let dragging = false, idleT = 0, alive = true;
  const ctl = { box, media: m, id: it.id, theater };

  function paintTime(t) {
    const d = m.duration;
    const pct = Number.isFinite(d) && d > 0 ? Math.min(100, (t / d) * 100) : 0;
    ui.fill.style.width = `${pct}%`; ui.knob.style.left = `${pct}%`;
    ui.seek.setAttribute("aria-valuenow", String(Math.round(pct)));
    ui.time.innerHTML = `${clock(t)}<span class="tot"> <i>/</i> ${Number.isFinite(d) ? clock(d) : "--:--"}</span>`;
  }
  const paint = () => {
    const playing = !m.paused && !m.ended;
    box.classList.toggle("playing", playing);
    ui.pp.innerHTML = playing ? PI.pause : PI.play;
    ui.pp.setAttribute("aria-label", playing ? "Pausar" : "Reproduzir");
    if (!dragging) paintTime(m.currentTime);
  };
  const paintBuf = () => { try { const d = m.duration; if (m.buffered.length && d > 0) ui.buf.style.width = `${Math.min(100, (m.buffered.end(m.buffered.length - 1) / d) * 100)}%`; } catch { /* */ } };
  const paintVol = () => {
    ui.vol.value = m.muted ? 0 : m.volume;
    ui.vol.style.setProperty("--v", `${(m.muted ? 0 : m.volume) * 100}%`);
    ui.mute.innerHTML = m.muted || m.volume === 0 ? PI.mute : PI.vol;
  };
  const paintRate = () => { ui.rate.textContent = rateLabel(m.playbackRate); ui.rate.classList.toggle("on", m.playbackRate !== 1); };

  // controles somem sozinhos durante a reprodução (e o cursor também, no cinema)
  function wake() {
    box.classList.add("awake");
    clearTimeout(idleT);
    idleT = setTimeout(() => { if (!m.paused && ui.menu.hidden && !dragging) box.classList.remove("awake"); }, theater ? 2600 : 2200);
    if (theater && TH) { TH.el.classList.add("awake"); clearTimeout(TH.idle); TH.idle = setTimeout(() => { if (!m.paused && ui.menu.hidden) TH.el.classList.remove("awake"); }, 2600); }
  }
  const toggle = () => { if (m.paused || m.ended) m.play().catch(() => {}); else m.pause(); wake(); };
  const seekBy = (s) => { if (Number.isFinite(m.duration)) m.currentTime = Math.max(0, Math.min(m.duration, m.currentTime + s)); wake(); paint(); flashHint(`${s > 0 ? "+" : "−"}${Math.abs(s)} s`); };
  const setVol = (v) => { m.volume = PL.volume = Math.max(0, Math.min(1, v)); m.muted = PL.muted = m.volume === 0 ? m.muted : false; paintVol(); flashHint(`Volume ${Math.round(m.volume * 100)}%`); };
  const setRate = (r) => { m.playbackRate = PL.rate = r; paintRate(); flashHint(`Velocidade ${rateLabel(r)}`); };
  function flashHint(text) {
    let h = box.querySelector(".vxp-hint");
    if (!h) { h = document.createElement("div"); h.className = "vxp-hint"; box.append(h); }
    h.textContent = text; h.classList.add("on"); clearTimeout(h._t); h._t = setTimeout(() => h.classList.remove("on"), 700);
  }
  function openMenu() {
    if (!ui.menu.hidden) { ui.menu.hidden = true; return; }
    ui.menu.innerHTML = `<div class="cap">VELOCIDADE</div><div class="rates">${RATES.map((r) => `<button type="button" role="menuitemradio" aria-checked="${r === m.playbackRate}" data-rate="${r}">${rateLabel(r)}</button>`).join("")}</div>
      <label class="ck"><input type="checkbox" data-opt="loop" ${m.loop ? "checked" : ""}>Repetir este vídeo</label>
      <label class="ck"><input type="checkbox" data-opt="auto" ${PL.autoNext ? "checked" : ""}>Ao terminar, tocar o próximo</label>`;
    ui.menu.hidden = false; wake();
  }
  // posição pelo arraste na barra
  const at = (e) => { const r = ui.seek.getBoundingClientRect(); return Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)); };
  ui.seek.addEventListener("pointerdown", (e) => { if (!Number.isFinite(m.duration)) return; dragging = true; ui.seek.setPointerCapture(e.pointerId); box.classList.add("scrub"); paintTime(at(e) * m.duration); });
  ui.seek.addEventListener("pointermove", (e) => {
    if (!Number.isFinite(m.duration)) return;
    const f = at(e); ui.tip.textContent = clock(f * m.duration); ui.tip.style.left = `${f * 100}%`;
    if (dragging) paintTime(f * m.duration);
  });
  ui.seek.addEventListener("pointerup", (e) => { if (!dragging) return; dragging = false; box.classList.remove("scrub"); m.currentTime = at(e) * m.duration; paint(); });
  ui.vol.addEventListener("input", () => { m.volume = PL.volume = +ui.vol.value; m.muted = PL.muted = +ui.vol.value === 0; paintVol(); });

  box.addEventListener("click", (e) => {
    const r = e.target.closest("[data-rate]");
    if (r) { e.stopPropagation(); setRate(+r.dataset.rate); ui.menu.hidden = true; return; }
    const b = e.target.closest("[data-p]");
    if (!b) { if (e.target === m || e.target.closest(".vxp-art")) e.stopPropagation(); return; }   // vídeo: os gestos abaixo cuidam do clique
    e.stopPropagation();
    const p = b.dataset.p;
    if (p === "play") toggle();
    else if (p === "back") seekBy(-10);
    else if (p === "fwd") seekBy(10);
    else if (p === "prev") playerStep(-1);
    else if (p === "next") playerStep(1);
    else if (p === "mute") { m.muted = PL.muted = !m.muted; if (!m.muted && m.volume === 0) m.volume = PL.volume = 0.6; paintVol(); }
    else if (p === "rate") openMenu();
    else if (p === "cinema") openTheater(it.id, { at: m.currentTime, play: true });
    else if (p === "full") { if (theater) setFull(!(TH && TH.full)); else openTheater(it.id, { at: m.currentTime, full: true }); }
  });
  ui.menu.addEventListener("change", (e) => {
    const o = e.target.dataset.opt;
    if (o === "loop") m.loop = PL.loop = e.target.checked;
    if (o === "auto") PL.autoNext = e.target.checked;
  });
  /* Gestos de mouse no vídeo (estilo YouTube), por área: esquerda, centro e direita.
     Clique: pausa/toca. Duplo clique na esquerda/direita: −10 s/+10 s (cada clique a mais soma 10 s); no centro: tela cheia.
     Segurar na direita: 2× enquanto segura; segurar na esquerda: volta rápido. Roda: volume; Shift+roda: ±5 s;
     Ctrl+roda: zoom. Nos detalhes, a roda só mexe no volume depois que o player foi clicado (a lista continua rolando). */
  const hint = hintIn(box);
  const Z = makeZoom(box, m, hint);
  ctl.zoom = Z;
  const fullToggle = () => { if (theater) setFull(!(TH && TH.full)); else openTheater(it.id, { at: m.currentTime, full: true }); };
  if (m.tagName === "VIDEO") {
    let clicks = 0, clickT = 0, holdT = 0, hold = null, pan = null, moved = false, down = null;
    const zone = (x) => { const r = m.getBoundingClientRect(), u = (x - r.left) / r.width; return u < 1 / 3 ? "L" : u > 2 / 3 ? "R" : "C"; };
    const startHold = (kind) => {
      hold = { kind, rate: m.playbackRate, wasPaused: m.paused, iv: 0 };
      if (kind === "fast") { m.playbackRate = 2; if (m.paused) m.play().catch(() => {}); hint("2×  ▶▶", 0); }
      else { m.pause(); hint("◀◀  voltando", 0); hold.iv = setInterval(() => { m.currentTime = Math.max(0, m.currentTime - 0.5); paint(); }, 100); }
      box.classList.add("holding");
    };
    const stopHold = () => {
      if (!hold) return;
      clearInterval(hold.iv);
      if (hold.kind === "fast") { m.playbackRate = hold.rate; paintRate(); if (hold.wasPaused) m.pause(); }
      else if (!hold.wasPaused) m.play().catch(() => {});
      const h = box.querySelector(".vxp-hint"); if (h) h.classList.remove("on");
      box.classList.remove("holding"); hold = null;
    };
    m.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      S.player = ctl; moved = false; down = { x: e.clientX, y: e.clientY };
      try { m.setPointerCapture(e.pointerId); } catch { /* */ }
      if (Z.z > 1) { pan = { x: e.clientX, y: e.clientY, tx: Z.tx, ty: Z.ty }; box.classList.add("panning"); return; }
      const side = zone(e.clientX);
      if (side !== "C") holdT = setTimeout(() => { if (!moved) startHold(side === "L" ? "rew" : "fast"); }, 420);
    });
    m.addEventListener("pointermove", (e) => {
      if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) moved = true;
      if (pan) Z.pan(e.clientX - pan.x, e.clientY - pan.y, pan);
    });
    const up = (e) => {
      clearTimeout(holdT);
      const wasPan = !!pan; pan = null; box.classList.remove("panning");
      if (hold) { stopHold(); clicks = 0; return; }
      if (!down || (wasPan && moved) || moved) { down = null; return; }
      down = null;
      const side = zone(e.clientX);
      clicks++;
      clearTimeout(clickT);
      if (clicks === 1) { clickT = setTimeout(() => { clicks = 0; toggle(); }, 230); return; }
      if (Z.z > 1) { Z.reset(); clicks = 0; return; }
      if (side === "C") { clicks = 0; fullToggle(); return; }
      seekBy(side === "L" ? -10 : 10);
      clickT = setTimeout(() => { clicks = 0; }, 480);   // mais cliques seguidos: mais 10 s cada
    };
    m.addEventListener("pointerup", up);
    // botão grande de play (vídeo pausado): o duplo clique nele também é tela cheia
    box.querySelector(".vxp-big")?.addEventListener("dblclick", (e) => { e.stopPropagation(); fullToggle(); });
    m.addEventListener("pointercancel", () => { clearTimeout(holdT); stopHold(); pan = null; down = null; });
    m.addEventListener("contextmenu", () => { clearTimeout(holdT); stopHold(); });
  }
  box.addEventListener("wheel", (e) => {
    if (e.target.closest(".vxp-menu")) return;
    if (e.ctrlKey) { if (m.tagName !== "VIDEO") return; e.preventDefault(); Z.wheel(e); return; }
    if (!theater && S.player !== ctl) return;   // nos detalhes: só depois de clicar no player
    e.preventDefault();
    const d = e.deltaY || e.deltaX;
    if (e.shiftKey) seekBy(d < 0 ? 5 : -5);
    else setVol(m.volume + (d < 0 ? 0.05 : -0.05));
  }, { passive: false });
  box.addEventListener("pointermove", wake);
  box.addEventListener("pointerdown", () => { S.player = ctl; });
  box.addEventListener("focusin", () => { S.player = ctl; });
  for (const ev of ["play", "pause", "ended", "timeupdate", "loadedmetadata", "durationchange", "seeked"]) m.addEventListener(ev, () => { if (alive) paint(); });
  m.addEventListener("progress", paintBuf);
  m.addEventListener("loadedmetadata", paintBuf);
  m.addEventListener("pause", () => { box.classList.add("awake"); if (TH && theater) TH.el.classList.add("awake"); });
  m.addEventListener("ended", () => { if (PL.autoNext && !m.loop) playerStep(1, true); });
  m.addEventListener("error", () => { if (m.error && m.error.code) { box.classList.add("broken"); ui.err.hidden = false; } }, { once: true });
  document.addEventListener("pointerdown", function outside(e) { if (!alive) return document.removeEventListener("pointerdown", outside, true); if (!ui.menu.hidden && !ui.menu.contains(e.target) && e.target !== ui.rate) ui.menu.hidden = true; }, true);

  ctl.toggle = toggle; ctl.seekBy = seekBy; ctl.setVol = setVol; ctl.setRate = setRate;
  ctl.mute = () => { m.muted = PL.muted = !m.muted; paintVol(); flashHint(m.muted ? "Sem som" : "Com som"); };
  ctl.faster = (d) => { const i = RATES.indexOf(m.playbackRate); setRate(RATES[Math.max(0, Math.min(RATES.length - 1, (i < 0 ? 3 : i) + d))]); };
  const viz = m.tagName === "AUDIO" ? AudioViz(box, m, it) : null;
  ctl.destroy = () => { alive = false; clearTimeout(idleT); if (viz) viz.stop(); try { m.pause(); m.removeAttribute("src"); m.load(); } catch { /* */ } if (S.player === ctl) S.player = null; };
  paint(); paintVol(); paintRate(); box.classList.add("awake");
  return ctl;
}

/* Anterior/próximo: as mídias na ordem da lista que está na tela (filtro, busca e ordenação valem). */
function mediaNeighbor(id, dir) {
  const list = visibleItems().filter((i) => mediaKind(i));
  const i = list.findIndex((x) => x.id === id);
  return i < 0 ? null : list[i + dir] || null;
}
function playerStep(dir, auto = false) {
  const cur = TH ? TH.id : S.selected;
  const n = mediaNeighbor(cur, dir);
  if (!n) { if (!auto) toast({ title: dir > 0 ? "Esta é a última mídia da lista" : "Esta é a primeira mídia da lista" }); return; }
  if (TH) loadTheater(n.id, { play: true });
  else S.autoplay = true;
  S.selected = n.id; S.drawerKey = ""; renderList(); renderDrawer();
  S.rows.get(n.id)?.scrollIntoView({ block: "nearest" });
}

/* Cinema (janela inteira) e tela cheia de verdade (o Windows esconde a barra de título). */
let TH = null;
function openTheater(id, { at = 0, play = true, full = false } = {}) {
  const it = S.byId.get(id); if (!it || !it.media) return;
  const small = S.drawerPlayer; if (small) small.media.pause();
  if (!TH) {
    const el = document.createElement("div");
    el.className = "theater awake"; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true");
    el.innerHTML = `<div class="th-top"><div class="th-t"><b></b><span></span></div>
      <button class="btn sm ghost th-x" type="button" data-th="close" title="Fechar o player (Esc)">${I.close}<span>Fechar player</span></button></div>
      <div class="th-stage"></div>`;
    document.body.append(el);
    TH = { el, id, full: false, ctl: null, idle: 0 };
    el.addEventListener("click", (e) => {
      const b = e.target.closest("[data-th]");
      if (b) { e.stopPropagation(); return b.dataset.th === "close" ? closeTheater() : setFull(!TH.full); }
      if (e.target === el || e.target.classList.contains("th-stage")) closeTheater();
    });
    el.addEventListener("pointermove", () => { el.classList.add("awake"); clearTimeout(TH.idle); TH.idle = setTimeout(() => { const v = TH && TH.ctl && TH.ctl.media; if (TH && (!v || !v.paused)) TH.el.classList.remove("awake"); }, 2600); });
    paintFullBtn();
  }
  loadTheater(id, { at, play });
  if (full) setFull(true);
}
function loadTheater(id, { at = 0, play = true } = {}) {
  const it = S.byId.get(id); if (!TH || !it || !it.media) return;
  if (TH.ctl) TH.ctl.destroy();
  TH.id = id;
  const list = visibleItems().filter((i) => mediaKind(i));
  const pos = list.findIndex((x) => x.id === id);
  TH.el.querySelector(".th-t b").textContent = it.name;
  TH.el.querySelector(".th-t span").textContent = pos >= 0 && list.length > 1 ? `${pos + 1} de ${list.length}` : "";
  TH.el.setAttribute("aria-label", it.name);
  const stage = TH.el.querySelector(".th-stage");
  stage.innerHTML = playerHTML(it, true);
  const box = stage.firstElementChild;
  TH.ctl = mountPlayer(box, it, { theater: true });
  if (!TH.ctl) mountImage(box, { theater: true });
  if (TH.ctl) {
    const v = TH.ctl.media;
    if (at) v.addEventListener("loadedmetadata", () => { v.currentTime = at; }, { once: true });
    if (play) v.play().catch(() => {});
    S.player = TH.ctl;
    box.focus({ preventScroll: true });
  }
}
function paintFullBtn() {
  if (!TH) return;
  const pf = TH.ctl && TH.ctl.box.querySelector('[data-p="full"]');
  if (pf) { pf.innerHTML = TH.full ? PI.unfull : PI.full; pf.setAttribute("aria-label", TH.full ? "Sair da tela cheia" : "Tela cheia"); pf.title = TH.full ? "Sair da tela cheia (F)" : "Tela cheia (F)"; }
}
async function setFull(on) {
  if (!TH) return;
  TH.full = !!on;
  TH.el.classList.toggle("full", TH.full);
  paintFullBtn();
  if (TH.full) { const box = TH.el.querySelector(".th-stage > .player"); if (box) hintIn(box)("Esc, F ou duplo clique para sair", 1600); }
  await call("set_fullscreen", TH.full);
}
function closeTheater() {
  if (!TH) return;
  const { el, ctl, full } = TH;
  if (full) call("set_fullscreen", false);
  if (ctl) ctl.destroy();
  clearTimeout(TH.idle);
  el.remove();
  TH = null;
  S.player = S.drawerPlayer || null;
}
// teclado do player: no cinema sempre; nos detalhes, quando o player foi clicado
function playerKeys(e) {
  if (S.modal) return;
  if (TH && e.key === "Escape") { e.preventDefault(); e.stopPropagation(); return TH.full ? setFull(false) : closeTheater(); }
  const typing = ["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName) && document.activeElement?.type !== "range";
  if (typing) return;
  const p = TH ? TH.ctl : S.player && S.player.box.contains(document.activeElement) ? S.player : null;
  const img = TH && !TH.ctl;
  if (!p && !img) return;
  const k = e.key, K = k.toLowerCase();
  let done = true;
  if (e.shiftKey && K === "n") playerStep(1);
  else if (e.shiftKey && K === "p") playerStep(-1);
  else if (img && (k === "ArrowRight" || k === "ArrowLeft")) playerStep(k === "ArrowRight" ? 1 : -1);
  else if (img && K === "f") setFull(!TH.full);
  else if (!p) done = false;
  else if (k === " " || K === "k") p.toggle();
  else if (k === "ArrowRight") p.seekBy(5);
  else if (k === "ArrowLeft") p.seekBy(-5);
  else if (K === "l") p.seekBy(10);
  else if (K === "j") p.seekBy(-10);
  else if (k === "ArrowUp" && TH) p.setVol(p.media.volume + 0.1);
  else if (k === "ArrowDown" && TH) p.setVol(p.media.volume - 0.1);
  else if (K === "m") p.mute();
  else if (k === ">" || (e.shiftKey && k === ".")) p.faster(1);
  else if (k === "<" || (e.shiftKey && k === ",")) p.faster(-1);
  else if (K === "f" && p.media.tagName === "VIDEO") { if (TH) setFull(!TH.full); else openTheater(p.id, { at: p.media.currentTime, full: true }); }
  else if (K === "c" && !TH && p.media.tagName === "VIDEO") openTheater(p.id, { at: p.media.currentTime });
  else done = false;
  if (done) { e.preventDefault(); e.stopPropagation(); }
}
document.addEventListener("keydown", playerKeys, true);

/* ------------------------------------------------------------ barra de status */
function renderStatus() {
  $("#sb-speed").textContent = `↓ ${fmtSpeed(S.stats.speed) || "0 B/s"}`;
  const lim = $("#sb-limit"); lim.classList.toggle("on", !!S.limit.enabled);
  lim.textContent = S.limit.enabled ? `Limite: ${fmtSpeed(S.limit.kbps * 1024)}` : "Limite: desligado";
  $("#sb-game").hidden = !S.game;
  $("#sb-sched").hidden = !(S.schedule && S.schedule.enabled && !S.schedule.inside);
  const e = S.engine || {};
  $("#sb-app").textContent = S.info.version ? `Vortex ${S.info.version}` : "Vortex";
  $("#sb-engine").textContent = e.pending ? ` · motor ${e.pending} pronto, reabra para usar` : e.active ? ` · motor ${e.active}` : "";
  $("#sb-folder").textContent = S.folder ? `Salvando em ${S.folder}` : "";
}

/* ------------------------------------------------------------ ações */
async function act(action, id, el) {
  const it = id && S.byId.get(id);
  if (action !== "menu") closeItemMenu();
  switch (action) {
    case "menu": return openItemMenu(id, el);
    case "move": return moveItems([id]);
    case "start": return call("start", [id]);
    case "pause": return call("pause", [id]);
    case "select": S.selected = id; S.drawerKey = ""; return renderDrawer();
    case "close-drawer": S.selected = null; renderDrawer(); return renderList();
    case "open": return call("open_file", id);
    case "folder": return call("open_folder", id);
    case "copy": await copy(it.url); return toast({ title: "Link copiado" });
    case "page": return call("open_url", it.page || it.url);
    case "restart": return call("restart", [id]);
    case "top": { const first = S.items.find((i) => ["queued", "paused"].includes(i.status)); return call("move_before", id, first ? first.id : null); }
    case "refresh": { const page = await call("refresh_link", id); return toast({ title: "Renove o link no navegador", text: page ? "Abri a página: clique no download de novo." : "Abra a página do arquivo e clique no download de novo." }); }
    case "as-file": return call("retry_as", id, "http");
    case "login": return openSettings("videos");
    case "settings": return openSettings("geral");
    case "settings-video": return openSettings("videos");
    case "remove": return confirmRemove([id]);
    case "theater": return openTheater(id);
    case "add": return openAdd();
    case "setup": return openSetup();
    default: return null;
  }
}
// Pelo Python: assim o Vortex sabe que foi ele quem copiou e não oferece o próprio link de volta.
async function copy(text) { const ok = await call("copy_text", text); if (!ok) { try { await navigator.clipboard.writeText(text); } catch { /* sem acesso */ } } }

/* "Mover para outra pasta…": o Python pergunta a pasta e move; o Vortex passa a apontar para o lugar novo.
   Antes, os players soltam o arquivo (no Windows um arquivo aberto não sai do lugar). */
function releaseMedia(ids) {
  hideHoverPreview();
  if (TH && ids.includes(TH.id)) closeTheater();
  if (S.drawerPlayer && ids.includes(S.selected)) { S.drawerPlayer.destroy(); S.drawerPlayer = null; S.drawerKey = ""; }
}
async function moveItems(ids) {
  const items = ids.map((i) => S.byId.get(i)).filter(Boolean); if (!items.length) return;
  releaseMedia(items.map((i) => i.id));
  const r = await call("move_items", items.map((i) => i.id));
  if (!r || r.cancelled || !r.moved) renderDrawer();   // nada mudou de lugar: o player volta como estava
  if (!r || r.cancelled) return;
  const where = shortPath(r.folder);
  const parts = [];
  if (r.moved) parts.push(r.moved === 1 ? "1 arquivo movido" : `${r.moved} arquivos movidos`);
  if (r.retarget) parts.push(r.retarget === 1 ? "1 download vai terminar lá" : `${r.retarget} downloads vão terminar lá`);
  if (r.failed && r.failed.length) {
    toast({ kind: "err", title: r.failed.length === 1 ? "Um arquivo não foi movido" : `${r.failed.length} arquivos não foram movidos`,
      text: r.failed.slice(0, 2).map((f) => `${f.name} — ${f.error}`).join(" · ") + (parts.length ? ` (${parts.join(", ")} para ${where})` : "") });
  } else if (parts.length) toast({ title: parts.join(" · "), text: `Agora em ${where}`, actions: r.moved ? [{ label: "Mostrar na pasta", fn: () => call("open_folder", items[0].id) }] : [] });
  soon();
}
const shortPath = (p) => { const s = String(p || ""); return s.length > 54 ? `…${s.slice(-52)}` : s; };
/* Pasta de downloads trocada: pergunta se os arquivos da lista que estão na pasta antiga vão junto.
   Devolve "move", "keep" ou null (cancelou). */
async function askMoveRoot(old, nw) {
  const plan = await call("download_dir_plan", old, nw);
  if (!plan || !plan.count) return "keep";
  return new Promise((resolve) => {
    const n = plan.count;
    const m = modal(`<div class="modal-head"><h2>Levar os arquivos já baixados?</h2></div>
      <div class="modal-body"><div><b>${n === 1 ? "1 download da lista" : `${n} downloads da lista`}</b>${plan.size ? ` (${fmtSize(plan.size)})` : ""} ${n === 1 ? "está" : "estão"} na pasta antiga
        <span class="mono path-chip">${esc(shortPath(old))}</span>.</div>
        <div style="margin-top:10px">Movendo para <span class="mono path-chip">${esc(shortPath(nw))}</span>, ${n === 1 ? "ele continua" : "eles continuam"} funcionando no Vortex (prévia, abrir, mostrar na pasta). As subpastas são mantidas; arquivos que não estão na lista ficam onde estão.</div></div>
      <div class="modal-foot"><button class="btn ghost" data-x="cancel">Cancelar</button><span class="grow"></span>
        <button class="btn" data-x="keep">Não mover</button><button class="btn primary" data-x="move">Mover ${n === 1 ? "o arquivo" : `${n} arquivos`}</button></div>`,
    { onClose: () => resolve(m.answer || null) });
    m.el.querySelector('[data-x="move"]')?.focus();
    m.el.addEventListener("click", (e) => { const x = e.target.closest("[data-x]")?.dataset.x; if (!x) return; m.answer = x === "cancel" ? null : x; m.close(); });
  });
}
async function moveRoot(old, nw) {
  releaseMedia(S.items.map((i) => i.id));
  const t = toast({ title: "Movendo os arquivos…", text: `Para ${shortPath(nw)}`, timeout: 0 });
  const r = await call("download_dir_move", old, nw);
  t.close();
  const failed = (r && r.failed) || [];
  if (failed.length) toast({ kind: "err", title: `${failed.length} ${failed.length === 1 ? "arquivo ficou" : "arquivos ficaram"} na pasta antiga`, text: failed.slice(0, 2).map((f) => `${f.name} — ${f.error}`).join(" · ") });
  else toast({ title: r && r.moved ? `${r.moved === 1 ? "1 arquivo movido" : `${r.moved} arquivos movidos`}` : "Nada para mover", text: `Pasta de downloads: ${shortPath(nw)}` });
  renderDrawer(); soon();
}

/* "Limpar concluídos": pede confirmação (os arquivos baixados ficam no computador). */
function confirmClearDone() {
  const done = S.items.filter((i) => i.status === "completed");
  if (!done.length) return;
  const m = modal(`<div class="modal-head"><h2>Limpar ${done.length > 1 ? `${done.length} downloads concluídos` : "o download concluído"}?</h2></div>
    <div class="modal-body"><div>${done.length > 1 ? "Eles saem" : "Ele sai"} da lista. Os arquivos continuam no computador, nas pastas de sempre.</div></div>
    <div class="modal-foot"><span class="grow"></span><button class="btn ghost" data-x="cancel">Cancelar</button>
    <button class="btn primary" data-x="ok">Limpar da lista</button></div>`);
  m.el.querySelector('[data-x="ok"]')?.focus();
  m.el.addEventListener("click", async (e) => {
    const x = e.target.closest("[data-x]")?.dataset.x; if (!x) return;
    m.close(); if (x === "ok") await call("clear_completed");
  });
}
function confirmRemove(ids) {
  const items = ids.map((i) => S.byId.get(i)).filter(Boolean); if (!items.length) return;
  const anyFile = items.some((i) => i.path);
  const m = modal(`<div class="modal-head"><h2>Excluir ${items.length > 1 ? `${items.length} downloads` : "download"}?</h2></div>
    <div class="modal-body"><div>${items.length === 1 ? `<b>${esc(items[0].name)}</b> sai da lista.` : "Os downloads selecionados saem da lista."} ${anyFile ? "Você pode manter o arquivo no computador ou apagá-lo também." : ""}</div></div>
    <div class="modal-foot"><span class="grow"></span><button class="btn ghost" data-x="cancel">Cancelar</button>
    ${anyFile ? `<button class="btn danger" data-x="files">Excluir e apagar arquivo</button>` : ""}<button class="btn primary" data-x="list">Remover da lista</button></div>`);
  m.el.addEventListener("click", async (e) => {
    const x = e.target.closest("[data-x]")?.dataset.x; if (!x) return;
    m.close(); if (x === "cancel") return;
    await call("remove", ids, x === "files"); if (ids.includes(S.selected)) S.selected = null;
    for (const id of ids) S.multi.delete(id);
    renderSelBar();
  });
}

/* ------------------------------------------------------------ modais */
function modal(html, { cls = "", onClose = null, dismissable = true, floating = "" } = {}) {
  const layer = $("#layer"); const ov = document.createElement("div"); ov.className = floating ? "overlay floating" : "overlay";
  ov.innerHTML = `<div class="modal ${cls}" role="dialog" aria-modal="${floating ? "false" : "true"}">${html}</div>`;
  layer.append(ov);
  const prevFocus = document.activeElement;
  const cleanups = [];
  const m = { el: ov.firstElementChild, ov, closed: false, close() { if (m.closed) return; m.closed = true; cleanups.forEach((f) => f()); ov.remove(); onClose && onClose(); prevFocus && prevFocus.focus && prevFocus.focus(); S.modal = $("#layer .overlay:last-child")?._m || null; } };
  ov._m = m; m.dismissable = dismissable; S.modal = m;
  if (dismissable && !floating) ov.addEventListener("mousedown", (e) => { if (e.target === ov) m.close(); });
  if (floating) cleanups.push(makeFloating(m.el, floating));
  setTimeout(() => (m.el.querySelector("[autofocus]") || m.el.querySelector("input,button"))?.focus(), 30);
  return m;
}

/* Janela flutuante dentro do Vortex: arrasta pelo título, redimensiona pelo canto, lembra tamanho e posição.
   O tamanho é o mesmo em todas as abas (nada pula ao trocar de aba). */
function makeFloating(el, key) {
  const gk = `${key}_geom`;
  el.classList.add("floating");
  el.insertAdjacentHTML("beforeend", '<div class="resize-grip" title="Arraste para redimensionar" aria-hidden="true"></div>');
  const MIN_W = 560, MIN_H = 420;
  const fit = (g) => {
    const W = innerWidth, H = innerHeight;
    const w = Math.round(Math.min(Math.max(MIN_W, g.w), W - 16)), h = Math.round(Math.min(Math.max(MIN_H, g.h), H - 16));
    return { w, h, x: Math.round(Math.min(Math.max(8, g.x), W - w - 8)), y: Math.round(Math.min(Math.max(8, g.y), H - h - 8)) };
  };
  const centered = () => { const w = Math.min(880, innerWidth - 48), h = Math.min(640, innerHeight - 48); return { w, h, x: (innerWidth - w) / 2, y: (innerHeight - h) / 2 }; };
  const saved = (S.settings || {})[gk];
  let g = fit(saved && saved.w ? saved : centered());
  const apply = () => Object.assign(el.style, { left: `${g.x}px`, top: `${g.y}px`, width: `${g.w}px`, height: `${g.h}px` });
  const save = () => { S.settings[gk] = g; call("settings_save", { [gk]: g }); };
  apply();
  const drag = (handle, move) => handle.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || (handle !== e.target && e.target.closest("button,input,select,a,[role=tab]"))) return;
    e.preventDefault();
    const start = { x: e.clientX, y: e.clientY, g: { ...g } };
    handle.setPointerCapture(e.pointerId); document.body.classList.add("moving");
    const mv = (ev) => { g = fit(move(start, ev.clientX - start.x, ev.clientY - start.y)); apply(); };
    const up = () => { handle.removeEventListener("pointermove", mv); handle.removeEventListener("pointerup", up); document.body.classList.remove("moving"); save(); };
    handle.addEventListener("pointermove", mv); handle.addEventListener("pointerup", up);
  });
  const head = el.querySelector(".modal-head");
  drag(head, (st, dx, dy) => ({ ...st.g, x: st.g.x + dx, y: st.g.y + dy }));
  drag(el.querySelector(".resize-grip"), (st, dx, dy) => ({ ...st.g, w: st.g.w + dx, h: st.g.h + dy }));
  head.addEventListener("dblclick", (e) => { if (e.target.closest("button")) return; g = fit(centered()); apply(); save(); });
  const onResize = () => { g = fit(g); apply(); };
  window.addEventListener("resize", onResize);
  return () => window.removeEventListener("resize", onResize);
}

/* ------------------------------------------------------------ toasts */
/* Duração: avisos simples ficam pouco (1,5 s); os que têm botão, o suficiente para clicar (4 s).
   Com o mouse em cima, o aviso espera. Tudo ajustável em Configurações › Notificações. */
function toastMs(action) {
  const st = S.settings || {};
  return Math.round(1000 * (action ? Math.max(2, Math.min(15, +st.notify_action_seconds || 4)) : Math.max(0.8, Math.min(10, +st.notify_seconds || 1.5))));
}
function placeToasts() { const box = $("#toasts"); if (box) box.dataset.pos = (S.settings || {}).notify_position || "br"; }
function toast({ kind = "ok", title, text = "", actions = [], timeout }) {
  if (timeout === undefined) timeout = toastMs(actions.length > 0 || kind === "err");
  const box = $("#toasts"); const t = document.createElement("div"); t.className = `toast ${kind}`;
  const ic = kind === "err" ? I.warn : kind === "brand" ? I.star : I.check;
  t.innerHTML = `<span class="ic">${ic}</span><div class="body"><b>${esc(title)}</b>${text ? `<span title="${esc(text)}">${esc(text)}</span>` : ""}
    ${actions.length ? `<div class="acts">${actions.map((a, i) => `<button class="btn sm ${i === 0 ? "primary" : ""}" data-i="${i}">${esc(a.label)}</button>`).join("")}</div>` : ""}</div>
    <button class="btn sm icon ghost" data-close aria-label="Fechar aviso">${I.close}</button>`;
  let timer = 0, left = timeout, since = 0;
  const close = () => { clearTimeout(timer); t.remove(); };
  const arm = (ms) => { clearTimeout(timer); since = Date.now(); left = ms; timer = setTimeout(close, ms); };
  t.style.setProperty("--life", `${timeout}ms`);
  t.addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.i != null) actions[+b.dataset.i].fn();
    close();
  });
  if (timeout) {
    t.insertAdjacentHTML("beforeend", '<span class="life" aria-hidden="true"></span>');
    t.addEventListener("mouseenter", () => { if ((S.settings || {}).notify_hover_pause === false) return; clearTimeout(timer); left = Math.max(600, left - (Date.now() - since)); t.classList.add("paused"); });
    t.addEventListener("mouseleave", () => { if (!t.classList.contains("paused")) return; t.classList.remove("paused"); arm(Math.max(1000, left)); });
  }
  placeToasts();
  box.append(t); while (box.children.length > 3) box.firstElementChild.remove();
  if (timeout) arm(timeout);
  return { close };   // timeout: 0 = fica até fechar (ex.: "Movendo os arquivos…")
}

/* ------------------------------------------------------------ eventos do Python */
function onEvent(ev) {
  const d = ev.data || {};
  switch (ev.kind) {
    case "completed": if (S.settings.notify_finish !== false) toast({ title: "Download concluído", text: d.name, actions: [{ label: "Abrir", fn: () => call("open_file", d.id) }, { label: "Pasta", fn: () => call("open_folder", d.id) }] }); break;
    case "error": if (S.settings.notify_error !== false) toast({ kind: "err", title: "Não foi possível baixar", text: `${d.name} — ${d.error}`, actions: [{ label: "Ver detalhes", fn: () => act("select", d.id) }] }); break;
    case "clipboard": toast({ kind: "brand", title: d.video ? "Vídeo copiado" : "Link copiado", text: d.site, actions: [{ label: "Baixar", fn: () => openAdd(d.url) }] }); break;
    case "image_saved": if (S.settings.notify_received !== false) toast({ kind: "brand", title: d.already ? "Imagem já baixada" : "Imagem baixada", text: [d.name, d.site].filter(Boolean).join(" · ") }); break;
    case "browser_added": if (S.settings.notify_received !== false) toast({ kind: "brand", title: "Recebido do navegador", text: d.name }); break;
    case "refreshed": toast({ title: "Link renovado", text: `${d.name} continua de onde parou.` }); break;
    case "pair": openPair(d); break;
    case "paired": S.paired = true; toast({ title: `${d.browser || "Navegador"} conectado`, text: "Os downloads e o botão sobre os vídeos já funcionam." }); break;
    case "queue_done": toast({ title: "Fila concluída", text: "Todos os downloads terminaram." }); break;
    case "engine": toast({ title: "Motor de vídeo atualizado", text: "Reabra o Vortex para usar a versão nova." }); break;
    case "open_add": openAdd(d.url || ""); break;
    case "extension_outdated": toast({ kind: "brand", title: `Atualize a extensão no ${d.browser}`, text: `Ela está na versão ${d.version || "anterior"}. Feche o navegador e clique em Reinstalar.`, timeout: 0, actions: [{ label: "Reinstalar", fn: () => openBrowsers(d.key) }] }); break;
    case "select": S.selected = d.id; S.drawerKey = ""; renderList(); renderDrawer(); break;
    case "update": openUpdate(d); break;
    case "open_browsers": openBrowsers(d.focus || ""); break;
    default: break;
  }
}

/* ------------------------------------------------------------ atualização do Vortex */
function mdLite(text) {
  // Markdown simples das notas de versão: títulos, listas e **negrito**.
  const inline = (t) => esc(t).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/`(.+?)`/g, "<code>$1</code>");
  let html = "", list = false;
  for (const raw of String(text || "").split(/\r?\n/)) {
    const line = raw.trim();
    if (/^[-*] /.test(line)) { if (!list) { html += "<ul>"; list = true; } html += `<li>${inline(line.slice(2))}</li>`; continue; }
    if (list && /^\s{2,}\S/.test(raw)) { html = html.replace(/<\/li>$/, ` ${inline(line)}</li>`); continue; }
    if (list) { html += "</ul>"; list = false; }
    if (!line) continue;
    if (/^#{1,6} /.test(line)) html += `<h3>${inline(line.replace(/^#+ /, ""))}</h3>`;
    else if (/^\*\*.+\*\*$/.test(line)) html += `<h3>${inline(line.replace(/\*\*/g, ""))}</h3>`;
    else html += `<p>${inline(line)}</p>`;
  }
  return html + (list ? "</ul>" : "");
}
const UPDATE_STAGES = [["download", "Baixando"], ["verify", "Verificando"], ["install", "Instalando"], ["restart", "Reabrindo"]];
function openUpdate(d) {
  if (S.updateModal) return;
  const m = modal(`<div class="modal-head"><h2>Vortex ${esc(d.version)} disponível</h2><button class="btn sm icon ghost" data-x="later" aria-label="Fechar">${I.close}</button></div>
    <div class="modal-body"><div class="dim" style="font-size:12.5px">Você usa a versão ${esc(S.info.version || "")}. ${d.size ? "Download de " + fmtSize(d.size) + "." : ""} O Vortex fecha, instala e reabre sozinho — downloads em andamento continuam depois.</div>
    <div class="notes">${mdLite(d.notes) || "<p>Correções e melhorias.</p>"}</div>
    <div class="upd" hidden><div class="upd-steps">${UPDATE_STAGES.map(([k, l]) => `<span data-st="${k}">${l}</span>`).join("")}</div><div class="bar-line"><b id="upd-bar"></b></div><div class="dim mono" id="upd-text" style="font-size:12px"></div></div></div>
    <div class="modal-foot"><button class="btn ghost" data-x="skip">Pular esta versão</button><span class="grow"></span><button class="btn ghost" data-x="later">Depois</button><button class="btn primary" data-x="go" autofocus>Atualizar agora</button></div>`, { cls: "wide" });
  S.updateModal = m;
  const origClose = m.close; m.close = () => { S.updateModal = null; clearInterval(timer); origClose(); };
  let timer = 0;
  const draw = () => {
    const u = S.update || {}; if (!u.stage) return;
    const idx = UPDATE_STAGES.findIndex(([k]) => k === u.stage);
    $$("[data-st]", m.el).forEach((el, i) => { el.classList.toggle("on", i === idx); el.classList.toggle("done", i < idx); });
    $("#upd-bar", m.el).style.width = `${u.stage === "download" ? (u.progress * 100).toFixed(1) : idx >= 0 ? 100 : 0}%`;
    $("#upd-text", m.el).textContent = u.stage === "error" ? u.error : u.stage === "download" ? `${Math.round(u.progress * 100)}%` : u.stage === "restart" ? "Reabrindo o Vortex…" : "";
    if (u.stage === "error") { $('[data-x="go"]', m.el).disabled = false; $('[data-x="go"]', m.el).textContent = "Tentar de novo"; }
  };
  m.el.addEventListener("click", async (e) => {
    const x = e.target.closest("[data-x]")?.dataset.x; if (!x) return;
    if (x === "later") return m.close();
    if (x === "skip") { call("update_skip", d.version); return m.close(); }
    if (x === "go") {
      e.target.disabled = true; $(".upd", m.el).hidden = false; $(".notes", m.el).style.maxHeight = "150px";
      await call("update_begin"); clearInterval(timer); timer = setInterval(() => { soon(); draw(); }, 400);
    }
  });
}
/* Histórico de todas as versões (Configurações › Avançado › Histórico de versões). */
async function openHistory(highlight = "") {
  const list = (await call("changelog")) || [];
  const cur = S.info.version || "";
  const card = (v, i) => `<details class="hv" ${v.version === (highlight || cur) || i === 0 ? "open" : ""} data-v="${esc(v.version)}">
      <summary><span class="hv-dot"></span><b>Vortex ${esc(v.version)}</b><span class="dim mono">${esc(v.date)}</span>
        ${v.version === cur ? '<span class="bbadge auto">Instalada</span>' : ""}</summary>
      <div class="notes">${mdLite(v.notes) || "<p>Correções e melhorias.</p>"}</div></details>`;
  const m = modal(`<div class="modal-head"><h2>Histórico de versões</h2><button class="btn sm icon ghost" data-x="close" aria-label="Fechar">${I.close}</button></div>
    <div class="modal-body"><input class="input" id="hv-q" placeholder="Procurar nas novidades (ex.: GIF, Tor, travamento)" aria-label="Procurar">
      <div class="hv-list" id="hv-list">${list.map(card).join("") || '<div class="dim">Sem histórico nesta versão.</div>'}</div></div>
    <div class="modal-foot"><span class="dim" style="font-size:12px">${list.length} versões · instalada: ${esc(cur)}</span><span class="grow"></span>
      <button class="btn ghost" data-x="releases">Abrir no GitHub</button><button class="btn primary" data-x="close">Fechar</button></div>`, { cls: "wide" });
  m.el.addEventListener("click", (e) => {
    const x = e.target.closest("[data-x]")?.dataset.x;
    if (x === "close") m.close();
    if (x === "releases") call("open_releases");
  });
  $("#hv-q", m.el).addEventListener("input", (e) => {
    const q = e.target.value.trim().toLowerCase();
    $$(".hv", m.el).forEach((d) => {
      const v = list.find((x) => x.version === d.dataset.v);
      const hit = !q || (v.version + " " + v.notes).toLowerCase().includes(q);
      d.hidden = !hit; if (q && hit) d.open = true;
    });
  });
}

function openNews() {
  const text = S.info.changelog || "";
  const m = modal(`<div class="modal-head"><h2>Vortex atualizado para ${esc(S.info.version || "")}</h2><button class="btn sm icon ghost" data-x="ok" aria-label="Fechar">${I.close}</button></div>
    <div class="modal-body"><div class="dim" style="font-size:12.5px">Antes: ${esc(S.info.updatedFrom || "")}. Os arquivos baixados para a atualização já foram apagados.</div>
    <div class="notes">${mdLite(text) || "<p>Correções e melhorias.</p>"}</div></div>
    <div class="modal-foot"><button class="btn ghost" data-x="history">Ver todas as versões</button><span class="grow"></span><button class="btn primary" data-x="ok" autofocus>Entendi</button></div>`, { cls: "wide" });
  m.el.addEventListener("click", (e) => { const x = e.target.closest("[data-x]")?.dataset.x; if (!x) return; m.close(); if (x === "history") openHistory(); });
}

function openPair(d) {
  const m = modal(`<div class="modal-head"><h2>Conectar o navegador?</h2></div>
    <div class="modal-body"><div class="media-head"><div class="preview" style="width:64px;aspect-ratio:1;color:var(--red2)">${I.star}</div>
    <div><div class="t">A extensão do ${esc(d.browser)} quer se conectar ao Vortex.</div><div class="s">Permita apenas se foi você que instalou a extensão Vortex agora.</div></div></div></div>
    <div class="modal-foot"><span class="grow"></span><button class="btn ghost" data-x="no">Recusar</button><button class="btn primary" data-x="yes" autofocus>Permitir</button></div>`, { dismissable: false });
  m.el.addEventListener("click", (e) => {
    const x = e.target.closest("[data-x]")?.dataset.x; if (!x) return;
    call("pair_answer", d.id, x === "yes"); m.close();
  });
}

/* ------------------------------------------------------------ novo download */
function destPreview(st) {
  if (st.folder) return st.folder;
  const r = st.result || {}; const video = r.kind === "video" || r.kind === "playlist";
  const extn = video ? (st.quality === "audio" ? st.audioContainer : st.container).toUpperCase() : ext(st.filename || r.title);
  const sub = S.settings.subfolder_by_extension && extn ? `\\${extn}` : "";
  const cat = st.category || (video ? (st.quality === "audio" ? "Músicas" : "Vídeos") : r.category || "Outros");
  return `${cat}${sub}`;
}
function openAdd(prefill = "") {
  const sets = S.settings || {};
  const st = { url: prefill, result: null, loading: false, quality: "best", container: (sets.last || {}).video_container || "mp4",
    audioContainer: (sets.last || {}).audio_container || "mp3", category: "", folder: "", remember: sets.remember_choices !== false,
    alwaysBest: !!sets.always_best, schedule: false, when: "", filename: "", connections: sets.connections || 8, picked: new Set(), seq: 0 };
  const m = modal(`<div class="modal-head"><h2>Novo download</h2><button class="btn sm icon ghost" data-x="close" aria-label="Fechar">${I.close}</button></div>
    <div class="modal-body"><div class="field"><label for="add-url">Link</label>
      <input class="input lg" id="add-url" autofocus placeholder="Cole o link do vídeo, música ou arquivo" value="${esc(prefill)}"></div>
      <div id="add-res"></div></div>
    <div class="modal-foot" id="add-foot"></div>`, { cls: "" });
  const urlIn = $("#add-url", m.el);
  let timer = null;
  const analyze = async () => {
    const url = urlIn.value.trim(); st.url = url;
    if (!isUrl(url)) { st.result = null; st.loading = false; draw(); return; }
    const seq = ++st.seq; st.loading = true; st.result = null; draw();
    const r = await call("probe", url); if (seq !== st.seq || m.closed) return;
    st.loading = false; st.result = r;
    if (r && r.ok && (r.kind === "video" || r.kind === "playlist")) {
      const c = r.choice || {}; const ids = (r.qualities || []).map((q) => q.id);
      st.quality = c.always_best ? "best" : ids.includes(c.quality) ? c.quality : "best";
      if (c.quality === "audio" && ids.includes("audio")) st.quality = "audio";
      if (c.container) (["mp3", "m4a", "opus"].includes(c.container) ? (st.audioContainer = c.container) : (st.container = c.container));
      st.category = c.category || ""; st.alwaysBest = !!c.always_best;
      st.picked = new Set((r.entries || []).map((e, i) => i));
      if (r.kind === "playlist" && !r.qualities) r.qualities = [{ id: "best", label: "Melhor disponível" }, { id: "1080", label: "Até 1080p" }, { id: "720", label: "Até 720p" }, { id: "audio", label: "Somente áudio" }];
    }
    if (r && r.ok && r.kind === "file") st.filename = r.title;
    draw();
  };
  urlIn.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(analyze, 450); });
  urlIn.addEventListener("keydown", (e) => { if (e.key === "Enter") { clearTimeout(timer); analyze(); } });

  function draw() {
    const res = $("#add-res", m.el), foot = $("#add-foot", m.el), r = st.result;
    if (st.loading) {
      res.innerHTML = `<div class="media-head"><div class="preview skeleton" style="width:150px"></div><div style="flex:1;display:flex;flex-direction:column;gap:8px"><div class="skeleton" style="height:14px;width:80%"></div><div class="skeleton" style="height:12px;width:45%"></div></div></div><div class="muted">Analisando o link e as qualidades disponíveis…</div>`;
      foot.innerHTML = `<span class="grow"></span><button class="btn ghost" data-x="close">Cancelar</button><button class="btn primary" disabled>Baixar agora</button>`; return;
    }
    if (!r) {
      res.innerHTML = st.url && !isUrl(st.url) ? `<div class="muted">Informe um link começando com http:// ou https://</div>` : `<div class="muted">Funciona com arquivos e com vídeos do YouTube, X, Instagram, Vimeo e mais de 1.800 sites.</div>`;
      foot.innerHTML = `<span class="grow"></span><button class="btn ghost" data-x="close">Cancelar</button><button class="btn primary" disabled>Baixar agora</button>`; return;
    }
    if (!r.ok) {
      const LOGINISH = { login: "O site pede login", cookies: "Login do navegador indisponível", botcheck: "Verificação do YouTube" };
      res.innerHTML = `<div class="notice"><strong>${LOGINISH[r.code] || "Não encontrei um vídeo neste link"}</strong>${esc(r.error)}
        <div class="acts">${LOGINISH[r.code] ? `<button class="btn sm primary" data-x="login">${r.code === "cookies" ? "Revisar o login do navegador" : "Usar login do navegador"}</button>` : ""}<button class="btn sm" data-x="as-file">Baixar como arquivo mesmo assim</button><button class="btn sm" data-x="retry">Tentar de novo</button></div></div>`;
      foot.innerHTML = `<span class="grow"></span><button class="btn ghost" data-x="close">Cancelar</button>`; return;
    }
    const dup = r.duplicate ? `<div class="notice info"><strong>Você já baixou isto</strong>${esc(r.duplicate.name)} · ${esc(fmtTime(r.duplicate.when))}<div class="acts"><button class="btn sm" data-x="dup-open">Abrir o arquivo</button></div></div>` : "";
    const head = `<div class="media-head">${r.thumbnail ? `<div class="preview" style="background-image:url('${esc(r.thumbnail)}')"></div>` : `<div class="preview">${esc(r.kind === "file" ? ext(r.title) || "ARQ" : "VÍDEO")}</div>`}
      <div style="min-width:0"><div class="t">${esc(r.title || r.url)}</div><div class="s">${esc([r.uploader, r.site, r.duration ? fmtDur(r.duration) : "", r.kind === "playlist" ? `${r.count} vídeos` : "", r.kind === "file" && r.size ? fmtSize(r.size) : ""].filter(Boolean).join(" · "))}</div>
      ${r.choice && r.choice.profile ? `<div class="s">Perfil “${esc(r.choice.profile)}”</div>` : ""}</div></div>`;
    let body = "";
    if (r.kind === "video" || r.kind === "playlist") {
      const best = (r.qualities || []).find((q) => q.id === "best");
      const qs = (r.qualities || []).filter((q) => !(best && best.height && q.id === String(best.height)));
      if (best && st.quality === String(best.height)) st.quality = "best";
      body += `<div class="field"><span class="label">Qualidade</span><div class="options" role="radiogroup">${qs.map((q) => `
        <button class="opt" role="radio" aria-checked="${st.quality === q.id}" data-q="${esc(q.id)}"><span class="radio"></span>${esc(q.id === "best" && q.height ? `Melhor disponível · ${q.res || q.height}p` : q.label)}<span class="size">${q.size ? "≈ " + fmtSize(q.size) : ""}</span></button>`).join("")}</div></div>`;
      const audio = st.quality === "audio"; const list = audio ? ["mp3", "m4a", "opus"] : ["mp4", "mkv", "webm"]; const cur = audio ? st.audioContainer : st.container;
      body += `<div class="field"><span class="label">Formato</span><div class="chips">${list.map((c) => `<button class="chip" aria-pressed="${cur === c}" data-c="${c}">${c.toUpperCase()}</button>`).join("")}</div></div>`;
      if (r.kind === "playlist") body += `<div class="field"><span class="label">Vídeos (${st.picked.size} de ${r.entries.length})</span><div class="entries">${r.entries.map((e, i) => `
        <label class="entry"><input type="checkbox" data-e="${i}" ${st.picked.has(i) ? "checked" : ""} style="accent-color:var(--red)"><span class="thumb" style="${e.thumbnail ? `background-image:url('${esc(e.thumbnail)}')` : ""}"></span><span class="t">${esc(e.title)}</span><span class="mono dim">${fmtDur(e.duration)}</span></label>`).join("")}</div>
        <div style="display:flex;gap:8px"><button class="btn sm" data-x="all">Marcar todos</button><button class="btn sm" data-x="none">Desmarcar todos</button></div></div>`;
    } else {
      body += `<div class="row2"><div class="field"><label for="add-name">Nome do arquivo</label><input class="input" id="add-name" value="${esc(st.filename)}"></div>
        <div class="field"><label for="add-conn">Conexões</label><select class="input" id="add-conn">${[1, 2, 4, 8, 12, 16, 24, 32].map((n) => `<option ${n === +st.connections ? "selected" : ""}>${n}</option>`).join("")}</select></div></div>`;
    }
    const cats = S.info.categories || [];
    body += `<div class="field"><span class="label">Salvar em</span><div class="with-btn"><select class="input" id="add-cat">
      <option value="">Automático</option>${cats.map((c) => `<option ${st.category === c && !st.folder ? "selected" : ""}>${esc(c)}</option>`).join("")}
      ${st.folder ? `<option value="__folder" selected>${esc(st.folder)}</option>` : ""}</select><button class="btn" data-x="folder">${I.folder} Escolher pasta</button></div>
      <div class="dim" style="font-size:12px">→ ${esc(destPreview(st))}</div></div>`;
    body += `<div style="display:flex;flex-direction:column;gap:8px">
      ${r.kind !== "file" ? `<label class="check"><input type="checkbox" id="add-remember" ${st.remember ? "checked" : ""}>Lembrar estas escolhas</label>
      <label class="check"><input type="checkbox" id="add-best" ${st.alwaysBest ? "checked" : ""}>Sempre a melhor qualidade</label>` : ""}
      <label class="check"><input type="checkbox" id="add-sched" ${st.schedule ? "checked" : ""}>Agendar para</label>
      ${st.schedule ? `<input class="input" type="datetime-local" id="add-when" value="${esc(st.when)}" style="max-width:260px">` : ""}</div>`;
    res.innerHTML = head + dup + body;
    const size = (r.qualities || []).find((q) => q.id === st.quality)?.size || r.size;
    const n = r.kind === "playlist" ? st.picked.size : 0;
    const label = st.schedule ? "Agendar" : r.kind === "playlist" ? `Baixar ${n} ${n === 1 ? "vídeo" : "vídeos"}` : `Baixar agora${size ? " · " + fmtSize(size) : ""}`;
    foot.innerHTML = `<span class="grow"></span>${st.schedule ? "" : `<button class="btn" data-x="queue">Adicionar à fila</button>`}<button class="btn primary" data-x="go" ${r.kind === "playlist" && !n ? "disabled" : ""}>${esc(label)}</button>`;
  }

  m.el.addEventListener("click", async (e) => {
    const q = e.target.closest("[data-q]"); if (q) { st.quality = q.dataset.q; if (st.alwaysBest && st.quality !== "best") st.alwaysBest = false; return draw(); }
    const c = e.target.closest("[data-c]"); if (c) { st.quality === "audio" ? (st.audioContainer = c.dataset.c) : (st.container = c.dataset.c); return draw(); }
    const x = e.target.closest("[data-x]")?.dataset.x; if (!x) return;
    if (x === "close") return m.close();
    if (x === "retry") return analyze();
    if (x === "login") { m.close(); return openSettings("videos"); }
    if (x === "as-file") { st.result = { ok: true, kind: "file", url: st.url, title: st.url.split("/").pop().split("?")[0] || "download", category: "" }; st.filename = st.result.title; return draw(); }
    if (x === "dup-open") return call("open_file", st.result.duplicate.id);
    if (x === "folder") { const f = await call("pick_folder"); if (f) { st.folder = f; st.category = ""; } return draw(); }
    if (x === "all") { st.picked = new Set(st.result.entries.map((_, i) => i)); return draw(); }
    if (x === "none") { st.picked = new Set(); return draw(); }
    if (x === "go" || x === "queue") return submit(x === "go");
  });
  m.el.addEventListener("change", (e) => {
    const t = e.target;
    if (t.id === "add-cat") { if (t.value !== "__folder") { st.category = t.value; st.folder = ""; } }
    else if (t.id === "add-remember") st.remember = t.checked;
    else if (t.id === "add-best") { st.alwaysBest = t.checked; if (t.checked) st.quality = "best"; }
    else if (t.id === "add-sched") { st.schedule = t.checked; if (t.checked && !st.when) { const d = new Date(Date.now() + 3600e3); d.setMinutes(0); st.when = new Date(d - d.getTimezoneOffset() * 60e3).toISOString().slice(0, 16); } }
    else if (t.id === "add-when") st.when = t.value;
    else if (t.id === "add-name") st.filename = t.value;
    else if (t.id === "add-conn") st.connections = +t.value;
    else if (t.dataset.e != null) { t.checked ? st.picked.add(+t.dataset.e) : st.picked.delete(+t.dataset.e); }
    draw();
  });
  async function submit(startNow) {
    const r = st.result; if (!r || !r.ok) return;
    const video = r.kind === "video" || r.kind === "playlist";
    const data = {
      url: r.kind === "file" ? r.url : (r.source || r.url || st.url), page: r.page || st.url, mode: video ? "video" : "http",
      quality: video ? st.quality : "", container: video ? (st.quality === "audio" ? st.audioContainer : st.container) : "",
      category: st.folder ? "" : st.category, folder: st.folder, remember: video && st.remember, alwaysBest: video ? st.alwaysBest : undefined,
      filename: r.kind === "file" && st.filename !== r.title ? st.filename : "", connections: st.connections, startNow,
      scheduledAt: st.schedule && st.when ? new Date(st.when).getTime() / 1000 : 0,
      meta: { title: r.title, thumbnail: r.thumbnail, id: r.id, duration: r.duration, uploader: r.uploader, page_url: r.page },
    };
    if (r.kind === "playlist") data.entries = r.entries.filter((_, i) => st.picked.has(i));
    const res = await call("add", data); if (!res) return;
    m.close();
    toast({ kind: "brand", title: st.schedule ? "Download agendado" : startNow ? "Download iniciado" : "Adicionado à fila", text: r.kind === "playlist" ? `${data.entries.length} vídeos` : (st.filename || r.title) });
  }
  draw();
  if (prefill) analyze();
}

/* ------------------------------------------------------------ paleta de comandos (Ctrl+K) */
function openPalette() {
  if (S.modal) return;
  const m = modal(`<input class="input" id="pal-in" autofocus placeholder="Busque downloads, ações ou cole um link" aria-label="Comando"><div class="pal-list" id="pal-list" role="listbox"></div>`, { cls: "palette" });
  const input = $("#pal-in", m.el); let idx = 0; let entries = [];
  const ACTIONS = [
    ["Novo download", "Ctrl N", () => openAdd()], ["Pausar tudo", "", () => call("pause_all")], ["Retomar tudo", "", () => call("start_all")],
    ["Abrir configurações", "", () => openSettings()], ["Agendador", "", () => openSettings("agenda")], ["Alternar limite de velocidade", "", () => call("toggle_limit")],
    ["Abrir pasta de downloads", "", () => call("open_downloads")], ["Limpar concluídos da lista", "", () => confirmClearDone()],
    ["Instalar nos navegadores", "", () => openBrowsers()], ["Histórico de versões (novidades)", "", () => openHistory()],
    ["Procurar atualização do Vortex", "", async () => { const r = await call("update_check"); if (r && r.ok && !r.newer) toast({ title: "O Vortex está em dia" }); }], ["Verificar atualização do motor de vídeo", "", async () => { const s = await call("engine_check"); toast({ title: s && s.pending ? `Versão ${s.pending} baixada` : "Motor de vídeo em dia", text: s && s.pending ? "Reabra o Vortex para usar." : (s && s.error) || "" }); }],
  ];
  function draw() {
    const q = input.value.trim(); const ql = q.toLowerCase(); entries = []; let html = "";
    if (isUrl(q)) { entries.push(() => openAdd(q)); html += `<div class="pal-sec">LINK</div><button class="pal-item" data-i="0">${I.star}<span>Baixar este link</span><span class="k mono dim">Enter</span></button>`; }
    const acts = ACTIONS.filter(([l]) => !ql || l.toLowerCase().includes(ql));
    if (acts.length) { html += `<div class="pal-sec">AÇÕES</div>`; for (const [l, k, fn] of acts) { html += `<button class="pal-item" data-i="${entries.length}"><span>${esc(l)}</span>${k ? `<kbd class="k">${k}</kbd>` : ""}</button>`; entries.push(fn); } }
    const found = ql && !isUrl(q) ? S.items.filter((i) => i.name.toLowerCase().includes(ql) || (i.site || "").includes(ql)).slice(-8).reverse() : [];
    if (found.length) { html += `<div class="pal-sec">DOWNLOADS</div>`; for (const it of found) { html += `<button class="pal-item" data-i="${entries.length}"><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(it.name)}</span><span class="k dim" style="font-size:12px">${esc(it.statusLabel)}</span></button>`; entries.push(() => act("select", it.id)); } }
    if (!entries.length) html = `<div class="empty" style="padding:24px">Nada encontrado.</div>`;
    idx = Math.min(idx, Math.max(0, entries.length - 1));
    $("#pal-list", m.el).innerHTML = html;
    $$(".pal-item", m.el).forEach((b) => b.setAttribute("aria-selected", +b.dataset.i === idx));
  }
  const run = (i) => { const fn = entries[i]; m.close(); fn && fn(); };
  input.addEventListener("input", () => { idx = 0; draw(); });
  input.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown") { idx = Math.min(idx + 1, entries.length - 1); draw(); e.preventDefault(); }
    else if (e.key === "ArrowUp") { idx = Math.max(idx - 1, 0); draw(); e.preventDefault(); }
    else if (e.key === "Enter") run(idx);
  });
  m.el.addEventListener("click", (e) => { const b = e.target.closest(".pal-item"); if (b) run(+b.dataset.i); });
  draw();
}

/* ------------------------------------------------------------ configurações */
const QOPTS = [["best", "Melhor disponível"], ["1080", "Até 1080p"], ["720", "Até 720p"], ["480", "Até 480p"], ["audio", "Somente áudio"]];
/* ---------------------------------------------------------- Telegram (Configurações › Telegram) */
function tgPane(el) {
  let timer = 0, closed = false, st = null;
  const TG = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/></svg>';
  const poll = (ms = 1200) => { clearTimeout(timer); if (!closed) timer = setTimeout(load, ms); };
  async function load() {
    st = await call("telegram_status");
    if (closed || !st) return;
    draw();
    const lg = st.login || {};
    if (!st.logged && (lg.state === "qr" || lg.state === "code" || lg.state === "password")) poll(lg.state === "qr" ? 1500 : 4000);
  }
  function draw() {
    const lg = st.login || {};
    if (!st.available) { el.innerHTML = `<div class="notice warn"><strong>Componente do Telegram ausente</strong>Reinstale o Vortex para usar a integração.</div>`; return; }
    const how = `<div class="tg-how"><b>Como baixar</b><span>No Telegram Web, passe o mouse sobre a mídia de uma mensagem e clique em <b>Baixar</b>. Ou use “Copiar link” na mensagem e cole no Vortex (Ctrl+V).</span><span class="dim">Chats em que o dono restringiu salvar o conteúdo não são baixados.</span></div>`;
    if (st.logged) {
      const me = st.me || {};
      el.innerHTML = `<div class="tg-card on">${TG}<div><b>Conectado como ${esc(me.name || "sua conta")}</b><span>${me.username ? "@" + esc(me.username) : me.phone ? "telefone final " + esc(me.phone) : ""}</span></div><button class="btn sm ghost" data-tg="logout">Sair da conta</button></div>${how}
        <div class="dim" style="font-size:12px">A sessão fica guardada só neste computador, protegida pelo Windows. “Sair da conta” encerra a sessão também no Telegram.</div>`;
      return;
    }
    const keyForm = `<div class="tg-steps"><div class="tg-step"><i>1</i><div><b>Crie a sua chave de aplicativo</b><span>Em my.telegram.org, entre com o seu número, abra “API development tools” e crie um app (nome e descrição livres, plataforma Desktop).</span><button class="btn sm" data-tg="apps">Abrir my.telegram.org</button></div></div>
      <div class="tg-step"><i>2</i><div><b>Cole o api_id e o api_hash</b><div class="row2"><input class="input" id="tg-id" inputmode="numeric" placeholder="api_id (número)" value="${esc(st.apiId || "")}" aria-label="api_id"><input class="input" id="tg-hash" placeholder="api_hash (32 caracteres)" ${st.configured ? 'value="••••••••••••••••"' : ""} aria-label="api_hash"></div><button class="btn sm ${st.configured ? "" : "primary"}" data-tg="save-key">${st.configured ? "Trocar chave" : "Salvar chave"}</button></div></div>
      <div class="tg-step ${st.configured ? "" : "off"}"><i>3</i><div><b>Entre na sua conta</b>${loginArea(lg)}</div></div></div>`;
    el.innerHTML = `<div class="tg-card">${TG}<div><b>Telegram não conectado</b><span>Entre uma vez para baixar vídeos, fotos, áudios e arquivos do Telegram com o Vortex.</span></div></div>${keyForm}${how}`;
  }
  function loginArea(lg) {
    if (!st.configured) return `<span>Primeiro salve a chave acima.</span>`;
    const err = lg.error ? `<div class="notice warn" style="margin-top:8px">${esc(lg.error)}</div>` : "";
    if (lg.state === "qr") return `<div class="tg-qr"><img src="${lg.qr || ""}" alt="QR code de login do Telegram" width="180" height="180"><span>No celular: <b>Telegram › Configurações › Dispositivos › Conectar dispositivo</b> e aponte para o código. Ele se renova sozinho.</span></div><button class="btn sm ghost" data-tg="cancel">Cancelar</button>${err}`;
    if (lg.state === "code") return `<span>Digite o código que o Telegram enviou (no app ou por SMS).</span><div class="tg-inline"><input class="input" id="tg-code" inputmode="numeric" autocomplete="one-time-code" placeholder="Código" aria-label="Código"><button class="btn sm primary" data-tg="code">Confirmar</button></div><button class="btn sm ghost" data-tg="cancel">Cancelar</button>${err}`;
    if (lg.state === "password") return `<span>Sua conta tem verificação em duas etapas. Digite a senha${lg.hint ? ` (dica: ${esc(lg.hint)})` : ""}.</span><div class="tg-inline"><input class="input" id="tg-pass" type="password" autocomplete="current-password" placeholder="Senha" aria-label="Senha da verificação em duas etapas"><button class="btn sm primary" data-tg="pass">Entrar</button></div><button class="btn sm ghost" data-tg="cancel">Cancelar</button>${err}`;
    return `<div class="acts-row"><button class="btn sm primary" data-tg="qr">Entrar com QR code</button><button class="btn sm" data-tg="phone">Entrar com telefone</button></div>
      <div class="tg-inline" id="tg-phone-row" hidden><input class="input" id="tg-phone" inputmode="tel" placeholder="+55 63 99999-0000" aria-label="Telefone com DDI e DDD"><button class="btn sm primary" data-tg="send-code">Enviar código</button></div>${err}`;
  }
  el.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-tg]"); if (!b) return;
    const a = b.dataset.tg; let r = null;
    const busy = (on) => { b.disabled = on; };
    if (a === "apps") { call("telegram_open_apps"); return; }
    if (a === "phone") { $("#tg-phone-row", el).hidden = false; $("#tg-phone", el).focus(); return; }
    busy(true);
    if (a === "save-key") {
      const hash = $("#tg-hash", el).value.trim();
      if (st.configured && /^•+$/.test(hash)) { busy(false); return toast({ kind: "err", title: "Cole o novo api_hash para trocar a chave" }); }
      r = await call("telegram_credentials", $("#tg-id", el).value, hash);
      if (r && r.ok) toast({ title: "Chave do Telegram salva" });
    }
    if (a === "qr") r = await call("telegram_login_qr");
    if (a === "send-code") r = await call("telegram_login_phone", $("#tg-phone", el).value);
    if (a === "code") r = await call("telegram_login_code", $("#tg-code", el).value);
    if (a === "pass") r = await call("telegram_login_password", $("#tg-pass", el).value);
    if (a === "cancel") r = await call("telegram_login_cancel");
    if (a === "logout") { r = await call("telegram_logout"); toast({ title: "Você saiu da conta do Telegram" }); }
    busy(false);
    if (r && r.ok === false) toast({ kind: "err", title: "Telegram", text: r.error || "Não deu certo." });
    await load();
    if (st && st.logged && ["code", "pass", "qr"].includes(a)) toast({ title: "Telegram conectado", text: st.me && st.me.name });
  });
  el.addEventListener("keydown", (e) => {
    if (e.key !== "Enter") return;
    const map = { "tg-phone": "send-code", "tg-code": "code", "tg-pass": "pass" };
    const a = map[e.target.id]; if (a) { e.preventDefault(); $(`[data-tg="${a}"]`, el)?.click(); }
  });
  load();
  return () => { closed = true; clearTimeout(timer); };
}

async function openSettings(tab = "geral") {
  const s = await call("settings_get"); if (!s) return;
  const info = (await call("info")) || S.info;
  const TABS = [["geral", "Geral"], ["aparencia", "Aparência"], ["videos", "Vídeos"], ["organizacao", "Organização"], ["redes", "Redes sociais"], ["avisos", "Notificações"], ["navegador", "Navegador"], ["telegram", "Telegram"], ["agenda", "Agendador"], ["avancado", "Avançado"]];
  const sw = (key, title, desc = "") => `<label class="switch"><span class="txt"><b>${title}</b>${desc ? `<span>${desc}</span>` : ""}</span><input type="checkbox" data-k="${key}" ${s[key] ? "checked" : ""}></label>`;
  const sel = (key, opts, val) => `<select class="input" data-k="${key}">${opts.map(([v, l]) => `<option value="${v}" ${String(val) === String(v) ? "selected" : ""}>${l}</option>`).join("")}</select>`;
  const cats = Object.entries(s.categories || {});
  const catOpts = [["", "Automático"], ...[...Object.keys(s.categories || {}), "Privado"].map((c) => [c, c])];
  const panes = {
    geral: `<div class="field"><label>Pasta de downloads</label><div class="with-btn"><input class="input" data-k="download_dir" value="${esc(s.download_dir)}"><button class="btn" data-x="pick-dir">${I.folder} Alterar</button></div></div>
      <div class="row2"><div class="field"><label>Downloads ao mesmo tempo</label>${sel("max_simultaneous", [1, 2, 3, 4, 5, 6, 8, 10].map((n) => [n, n]), s.max_simultaneous)}</div>
      <div class="field"><label>Conexões por download</label>${sel("connections", [1, 2, 4, 8, 12, 16, 24, 32].map((n) => [n, n]), s.connections)}</div></div>
      <div class="row2"><div class="field"><label>Limite de velocidade</label>${sel("speed_limit_enabled", [["false", "Desligado"], ["true", "Ligado"]], String(!!s.speed_limit_enabled))}</div>
      <div class="field"><label>Velocidade máxima (KB/s)</label><input class="input mono" type="number" min="16" data-k="speed_limit_kbps" value="${s.speed_limit_kbps}"></div></div>
      <div>${sw("clipboard_monitor", "Oferecer download ao copiar um link", "Ao copiar um link de vídeo ou arquivo, aparece um aviso com o botão Baixar (uma vez por link).")}
      ${sw("copy_image_download", "Baixar imagens pelo “Copiar endereço da imagem”", "No navegador com a extensão: botão direito numa imagem › Copiar endereço — o Vortex baixa na hora. “Salvar imagem como” continua no navegador.")}
      ${sw("show_mini_window", "Mini-janela de progresso", "Surge no canto da tela ao iniciar um download e some sozinha.")}
      ${sw("game_mode", "Modo jogo", "Em tela cheia (jogos, filmes), novos downloads esperam você sair.")}
      ${sw("minimize_to_tray", "Continuar na bandeja ao fechar", "O Vortex segue baixando com a janela fechada.")}
      ${sw("autostart", "Iniciar com o Windows", "Abre minimizado na bandeja.")}</div>`,
    videos: `<div>${sw("ask_video_options", "Perguntar qualidade e formato", "Mostra o painel de escolha antes de baixar. Desligado: baixa direto com suas preferências.")}
      ${sw("always_best", "Sempre a melhor qualidade", "Ignora a última escolha e baixa na maior resolução disponível.")}
      ${sw("remember_choices", "Lembrar minhas escolhas", "Qualidade, formato e pasta usados por último viram o padrão.")}</div>
      <div class="row2"><div class="field"><label>Qualidade padrão</label>${sel("last.quality", QOPTS, (s.last || {}).quality)}</div>
      <div class="field"><label>Formato de vídeo</label>${sel("last.video_container", [["mp4", "MP4"], ["mkv", "MKV"], ["webm", "WEBM"]], (s.last || {}).video_container)}</div></div>
      <div class="row2"><div class="field"><label>Formato de áudio</label>${sel("last.audio_container", [["mp3", "MP3"], ["m4a", "M4A"], ["opus", "OPUS"]], (s.last || {}).audio_container)}</div>
      <div class="field"><label>Login do navegador (cookies)</label>${sel("cookies_browser", [["none", "Não usar"], ["firefox", "Firefox (recomendado)"], ["edge", "Microsoft Edge"], ["chrome", "Google Chrome"], ["brave", "Brave"], ["opera", "Opera"]], s.cookies_browser)}</div></div>
      <div class="field"><label>Arquivo cookies.txt (opcional)</label><div class="with-btn"><input class="input" data-k="cookies_file" value="${esc(s.cookies_file)}" placeholder="Para sites com login quando o navegador não libera os cookies"><button class="btn" data-x="pick-cookies">Escolher</button></div></div>
      <div class="field"><label>“Salvar como GIF” (menu do botão direito no navegador)</label>${sel("gif_quality", [["maxima", "Máxima — até 1080 px, 24 quadros/s, até 60 s"], ["equilibrada", "Equilibrada — até 720 px, 15 quadros/s, até 30 s"], ["leve", "Leve — até 480 px, 12 quadros/s, até 20 s"]], s.gif_quality)}</div>
      <div class="dim" style="font-size:12px">FFmpeg: ${info.ffmpeg ? "incluído" : "não encontrado"} · Deno: ${info.deno ? "incluído" : "não encontrado"} · yt-dlp ${esc(info.ytdlp || "?")}</div>`,
    avisos: `<div class="dim" style="font-size:12px">Cartão no canto da tela quando a janela do Vortex não está em uso. Com a janela aberta, o aviso aparece dentro dela.</div>
      <div class="section-title">QUANDO AVISAR</div>
      <div>${sw("notify_start", "Ao iniciar um download")}${sw("notify_finish", "Ao concluir")}${sw("notify_error", "Quando der erro")}${sw("notify_received", "Imagem baixada e downloads recebidos do navegador")}</div>
      <div class="section-title">TEMPO E POSIÇÃO</div>
      <div class="row2"><div class="field"><label>Avisos simples: <span class="mono" data-out="notify_seconds">${num(+s.notify_seconds || 1.5)} s</span></label><input type="range" min="0.8" max="6" step="0.1" data-k="notify_seconds" value="${+s.notify_seconds || 1.5}"></div>
      <div class="field"><label>Avisos com botão (Baixar, Abrir): <span class="mono" data-out="notify_action_seconds">${num(+s.notify_action_seconds || 4)} s</span></label><input type="range" min="2" max="12" step="0.5" data-k="notify_action_seconds" value="${+s.notify_action_seconds || 4}"></div></div>
      <div class="row2"><div class="field"><label>Posição na tela</label>${sel("notify_position", [["br", "Canto inferior direito"], ["tr", "Canto superior direito"], ["bl", "Canto inferior esquerdo"], ["tl", "Canto superior esquerdo"]], s.notify_position || "br")}</div>
      <div style="align-self:end">${sw("notify_hover_pause", "Esperar com o mouse em cima", "O aviso não some enquanto você estiver sobre ele.")}</div></div>
      <div class="d-actions"><button class="btn sm" data-x="test-sound" data-kind="started">Testar aviso simples</button><button class="btn sm" data-x="test-sound" data-kind="offer">Testar aviso com botão</button><span class="dim" style="font-size:12px;align-self:center">Os testes usam as opções já salvas.</span></div>
      <div class="section-title">SONS</div>
      <div>${sw("sound_finish", "Som ao concluir")}${sw("sound_error", "Som de erro")}</div>
      <div class="field"><label>Som de concluído (WAV ou MP3)</label><div class="with-btn"><input class="input" data-k="sound_finish_file" value="${esc(s.sound_finish_file)}" placeholder="Padrão do Vortex"><button class="btn" data-x="pick-sound" data-for="sound_finish_file">Escolher</button><button class="btn" data-x="test-sound" data-kind="completed">Testar</button></div></div>
      <div class="field"><label>Som de erro (WAV ou MP3)</label><div class="with-btn"><input class="input" data-k="sound_error_file" value="${esc(s.sound_error_file)}" placeholder="Padrão do Vortex"><button class="btn" data-x="pick-sound" data-for="sound_error_file">Escolher</button><button class="btn" data-x="test-sound" data-kind="error">Testar</button></div></div>
      <div class="dim" style="font-size:12px">Deixe em branco para usar os sons padrão.</div>`,
    organizacao: `<div>${sw("organize_by_category", "Organizar em pastas por categoria", "Vídeos, Documentos, Compactados…")}${sw("subfolder_by_extension", "Subpasta por extensão", "Ex.: Documentos\\PDF, Vídeos\\MP4")}</div>
      <div class="section-title">PERFIS POR SITE</div><div class="dim" style="font-size:12px">Regras aplicadas automaticamente pelo site de origem. A primeira que combinar vale.</div>
      <div class="grid-table" id="profiles">${(s.site_profiles || []).map((p, i) => profileRow(p, i, catOpts)).join("")}</div>
      <div><button class="btn sm" data-x="add-profile">Adicionar perfil</button></div>
      <div class="section-title">CATEGORIAS</div><div class="dim" style="font-size:12px">Cada categoria é uma pasta. O arquivo vai para a categoria da sua extensão; o resto vai para Outros.</div>
      <div class="grid-table" id="cats">${cats.map(([n, e]) => catRow(n, e.join(", "))).join("")}</div>
      <div><button class="btn sm" data-x="add-cat">Adicionar categoria</button></div>`,
    redes: `<div class="notice info"><strong>Imagens, carrosséis e stories</strong>No Instagram, X, Facebook, Threads, Reddit, Bluesky, Pinterest e Tumblr, o botão do Vortex aparece também sobre as imagens dos posts. O botão de grade abre a prévia de todas as mídias do post para baixar em lote.</div>
      <div>${sw("social_image_button", "Botão “Salvar imagem” e lote com prévia", "Sobre as imagens dos posts: salva na resolução original. O botão de grade mostra todas as mídias do post (carrossel, álbum, story, destaque) para escolher o que baixar.")}
      ${sw("social_folders", "Pasta própria para cada rede", "Separa por rede e por tipo: Vortex\\Instagram\\Imagens, Vortex\\Instagram\\Vídeos, Vortex\\X\\Imagens… Uma pasta escolhida na hora ou num perfil por site continua valendo.")}
      ${sw("social_skip_dupes", "Não baixar de novo o que já baixou", "Mídias já baixadas aparecem como “Já baixada” na prévia e ficam desmarcadas. Para baixar de novo, é só marcar.")}
      ${sw("social_captions", "Salvar a legenda do post", "Grava a legenda e o link do post num arquivo .txt com o mesmo nome das mídias, na mesma pasta.")}
      ${sw("social_shortcut", "Atalho Alt+S", "Com o mouse sobre uma imagem ou um vídeo, Alt+S salva na hora, sem clicar no botão.")}</div>`,
    navegador: `<div class="notice info"><strong>${S.paired ? "Extensão conectada" : "Extensão ainda não conectada"}</strong>A extensão mostra o botão sobre os vídeos, lista as mídias da página e envia os downloads para o Vortex.<div class="acts"><button class="btn sm primary" data-x="browsers">Instalar nos navegadores…</button></div></div>
      <div class="field"><label>Proxy da rede Tor (downloads vindos do Tor Browser e links .onion)</label><input class="input mono" data-k="tor_proxy" value="${esc(s.tor_proxy || "socks5h://127.0.0.1:9150")}"></div>
      <div class="dim" style="font-size:12px">9150 é a porta do Tor Browser aberto; use 9050 se você roda o serviço Tor separado.</div>
      <div>${sw("confirm_browser_downloads", "Confirmar downloads vindos do navegador", "Abre a janela do Vortex antes de começar cada download capturado.")}</div>
      <div class="row2"><div class="field"><label>Porta local</label><input class="input mono" type="number" data-k="server_port" value="${s.server_port}"></div>
      <div class="field"><label>Token de conexão</label><div class="with-btn"><input class="input mono" readonly value="${esc(s.token)}" id="tok"><button class="btn" data-x="copy-token">Copiar</button></div></div></div>
      <div class="dim" style="font-size:12px">A comunicação acontece apenas neste computador. Mudança de porta vale ao reabrir o Vortex.</div>`,
    aparencia: `<div class="section-title">COR DO TEMA</div>
      <div class="dim" style="font-size:12px;margin:-4px 0 10px">Muda na hora os botões, a barra do painel, os players e o logo. O ícone do Vortex no Windows (barra de tarefas e atalhos) continua o mesmo.</div>
      <div class="theme-chips" role="radiogroup" aria-label="Cor do tema">${THEME_PALETTE.map(([n, c]) => `<button type="button" class="theme-chip" role="radio" data-theme="${c}" aria-checked="${themeHex(s.theme_color) === c}" style="--c:${c}"><i></i><span>${n}</span></button>`).join("")}
        <label class="theme-chip custom" title="Outra cor"><input type="color" data-theme-custom value="${esc(themeHex(s.theme_color))}" aria-label="Outra cor"><i></i><span>Outra cor</span></label></div>
      <div class="section-title">DESEMPENHO</div>
      <div>${sw("lite_effects", "Efeitos visuais leves", "Desliga o desfoque de vidro e as animações. Útil em notebooks no modo bateria ou com a placa de vídeo ocupada.")}</div>`,
    telegram: `<div id="tg-pane" class="tg-pane"><div class="skel" style="width:60%"></div></div>`,
    agenda: `<div>${sw("schedule_enabled", "Baixar a fila somente em um horário", "Fora da janela, os downloads da fila esperam. Os iniciados por você ou agendados com data exata não esperam.")}</div>
      <div class="row2"><div class="field"><label>Começar às</label><input class="input mono" type="time" data-k="schedule_start" value="${esc(s.schedule_start)}"></div>
      <div class="field"><label>Parar às</label><input class="input mono" type="time" data-k="schedule_stop" value="${esc(s.schedule_stop)}"></div></div>
      <div class="field"><label>Dias</label><div class="days">${["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"].map((d, i) => `<button class="chip" data-day="${i}" aria-pressed="${(s.schedule_days || []).includes(i)}">${d}</button>`).join("")}</div></div>
      <div class="field"><label>Quando a fila terminar</label>${sel("on_queue_done", [["nothing", "Não fazer nada"], ["exit", "Fechar o Vortex"], ["sleep", "Suspender o computador"], ["shutdown", "Desligar o computador"]], s.on_queue_done)}</div>
      <div class="dim" style="font-size:12px">A ação vale uma vez e volta para “Não fazer nada”. O desligamento avisa com 60 segundos de antecedência.</div>`,
    avancado: `<div class="field"><label>Data e hora gravadas no arquivo</label>${sel("timestamp_mode", [["download", "Momento em que o download terminou (recomendado)"], ["server", "Data original do servidor"]], s.timestamp_mode)}
      <div class="dim" style="font-size:12px">Com a primeira opção, o Explorer ordena os downloads exatamente na ordem em que chegaram.</div></div>
      <div>${sw("prefix_datetime", "Data e hora no início do nome", "Ex.: 2026-12-04 21-18-05 - arquivo.pdf")}
      ${sw("engine_auto_update", "Atualizar o motor de vídeo sozinho", "Os sites mudam com frequência; o Vortex baixa a versão nova do yt-dlp e usa ao reabrir.")}</div>
      <div class="section-title">ATUALIZAÇÕES DO VORTEX</div>
      <div>${sw("update_auto_check", "Procurar versões novas sozinho", "A cada 6 horas. Nada é instalado sem a sua confirmação.")}</div>
      <div class="d-actions"><button class="btn sm" data-x="update-check">Procurar atualização agora</button><button class="btn sm" data-x="history">Histórico de versões</button><span class="dim" style="font-size:12px;align-self:center">Versão instalada: ${esc(info.version || "")}</span></div>
      <div class="section-title">MOTOR DE VÍDEO E DIAGNÓSTICO</div>
      <div class="d-actions"><button class="btn sm" data-x="engine">Verificar atualização agora</button><button class="btn sm" data-x="logs">Abrir registro de diagnóstico</button><span class="dim" style="font-size:12px;align-self:center">${esc(S.engine.active ? `Motor ativo: ${S.engine.active}` : "")}</span></div>`,
  };
  function profileRow(p, i, opts) {
    return `<div class="gt-row" data-p="${i}" data-match="${esc(p.match)}" style="grid-template-columns: 22px 1.2fr 1.4fr 1fr .8fr 1fr 30px">
      <input type="checkbox" data-pf="enabled" ${p.enabled !== false ? "checked" : ""} aria-label="Ativo" style="accent-color:var(--red)">
      <input class="input" data-pf="label" value="${esc(p.label)}" aria-label="Nome">
      <input class="input" data-pf="match" value="${esc(p.match)}" placeholder="youtube.com, x.com" aria-label="Sites">
      <select class="input" data-pf="quality" aria-label="Qualidade"><option value="">Padrão</option>${QOPTS.map(([v, l]) => `<option value="${v}" ${p.quality === v ? "selected" : ""}>${l}</option>`).join("")}</select>
      <select class="input" data-pf="container" aria-label="Formato"><option value="">Padrão</option>${["mp4", "mkv", "webm", "mp3", "m4a", "opus"].map((v) => `<option value="${v}" ${p.container === v ? "selected" : ""}>${v.toUpperCase()}</option>`).join("")}</select>
      <select class="input" data-pf="category" aria-label="Pasta">${opts.map(([v, l]) => `<option value="${esc(v)}" ${p.category === v ? "selected" : ""}>${esc(l)}</option>`).join("")}</select>
      <button class="btn sm icon ghost" data-x="del-row" aria-label="Remover perfil">${I.close}</button></div>`;
  }
  function catRow(n, e) {
    return `<div class="gt-row" data-cat style="grid-template-columns: 1fr 2.4fr 30px"><input class="input" data-cf="name" value="${esc(n)}" aria-label="Categoria"><input class="input" data-cf="exts" value="${esc(e)}" aria-label="Extensões"><button class="btn sm icon ghost" data-x="del-row" aria-label="Remover categoria">${I.close}</button></div>`;
  }
  const m = modal(`<div class="modal-head"><h2>Configurações</h2><button class="btn sm icon ghost" data-x="close" aria-label="Fechar">${I.close}</button></div>
    <div class="tabs" role="tablist">${TABS.map(([k, l]) => `<button role="tab" data-tab="${k}" aria-selected="${k === tab}">${l}</button>`).join("")}</div>
    <div class="modal-body">${TABS.map(([k]) => `<div class="pane" data-pane="${k}" ${k === tab ? "" : "hidden"}>${panes[k]}</div>`).join("")}</div>
    <div class="modal-foot"><span class="dim" style="font-size:12px">Arraste pelo título · redimensione pelo canto</span><span class="grow"></span><button class="btn ghost" data-x="close">Cancelar</button><button class="btn primary" data-x="save">Salvar</button></div>`, { cls: "wide settings", floating: "settings" });
  m.el.addEventListener("input", (e) => { const k = e.target.dataset.k; const out = k && $(`[data-out="${k}"]`, m.el); if (out) out.textContent = `${num(+e.target.value)} s`; });
  // cor do tema: aplica na hora (a gravação e o ícone do Windows esperam o usuário parar de arrastar no seletor)
  let themeT = 0;
  // arrastando no seletor livre chegam dezenas de cores por segundo: a interface repinta no máximo ~10 vezes por
  // segundo e a cor só é gravada quando o arraste para (nada de trabalho pesado a cada passo)
  let themePending = "", themeTick = 0;
  function pickTheme(c) {
    c = themeHex(c); S.settings.theme_color = c; s.theme_color = c;
    themePending = c;
    if (!themeTick) themeTick = setTimeout(() => { themeTick = 0; applyTheme(themePending); }, 90);
    $$("[data-theme]", m.el).forEach((b) => b.setAttribute("aria-checked", String(b.dataset.theme === c)));
    const cu = $("[data-theme-custom]", m.el); if (cu && cu.value !== c) cu.value = c;
    clearTimeout(themeT); themeT = setTimeout(() => call("theme_apply", c), 450);
  }
  m.el.addEventListener("input", (e) => { if (e.target.matches("[data-theme-custom]")) pickTheme(e.target.value); });
  const stopTg = tgPane($("#tg-pane", m.el));
  const prevClose = m.close; m.close = () => { stopTg(); prevClose(); };
  m.el.addEventListener("click", async (e) => {
    const t = e.target.closest("[data-tab]"); if (t) { $$("[data-tab]", m.el).forEach((b) => b.setAttribute("aria-selected", b === t)); $$("[data-pane]", m.el).forEach((p) => (p.hidden = p.dataset.pane !== t.dataset.tab)); return; }
    const d = e.target.closest("[data-day]"); if (d) { d.setAttribute("aria-pressed", d.getAttribute("aria-pressed") !== "true"); return; }
    const tc = e.target.closest("[data-theme]"); if (tc) return pickTheme(tc.dataset.theme);
    const x = e.target.closest("[data-x]")?.dataset.x; if (!x) return;
    if (x === "close") return m.close();
    if (x === "pick-dir") { const f = await call("pick_folder"); if (f) $('[data-k="download_dir"]', m.el).value = f; }
    if (x === "pick-cookies") { const f = await call("pick_file"); if (f) $('[data-k="cookies_file"]', m.el).value = f; }
    if (x === "copy-token") { await copy($("#tok", m.el).value); toast({ title: "Token copiado" }); }
    if (x === "setup") { m.close(); openSetup(); }
    if (x === "browsers") { m.close(); openBrowsers(); }
    if (x === "logs") { call("open_logs"); return; }
    if (x === "pick-sound") { const f = await call("pick_sound"); if (f) $(`[data-k="${e.target.closest("[data-for]").dataset.for}"]`, m.el).value = f; return; }
    if (x === "test-sound") { call("test_notification", e.target.closest("[data-kind]").dataset.kind); return; }
    if (x === "history") { m.close(); return openHistory(); }
    if (x === "update-check") {
      const r = await call("update_check");
      if (r && r.ok && !r.newer) toast({ title: "O Vortex está em dia", text: `Versão ${S.info.version}` });
      else if (r && !r.ok) toast({ kind: "err", title: "Não foi possível verificar", text: r.error });
      return;
    }
    if (x === "engine") { const st = await call("engine_check"); toast({ title: st && st.pending ? `Versão ${st.pending} baixada` : "Motor de vídeo em dia", text: st && st.pending ? "Reabra o Vortex para usar." : (st && st.error) || "" }); }
    if (x === "add-profile") $("#profiles", m.el).insertAdjacentHTML("beforeend", profileRow({ label: "Novo perfil", match: "", quality: "", container: "", category: "", enabled: true }, Date.now(), catOpts));
    if (x === "add-cat") $("#cats", m.el).insertAdjacentHTML("beforeend", catRow("", ""));
    if (x === "del-row") e.target.closest(".gt-row").remove();
    if (x === "save") {
      const v = {}; const last = { ...(s.last || {}) };
      $$("[data-k]", m.el).forEach((el) => {
        const k = el.dataset.k; let val = el.type === "checkbox" ? el.checked : el.value;
        if (["max_simultaneous", "connections", "speed_limit_kbps", "server_port"].includes(k)) val = parseInt(val, 10) || 0;
        if (k === "notify_seconds") val = parseFloat(val) || 1.5;
        if (k === "notify_action_seconds") val = parseFloat(val) || 4;
        if (k === "speed_limit_enabled") val = val === "true";
        if (k.startsWith("last.")) last[k.slice(5)] = val; else v[k] = val;
      });
      v.last = last;
      v.schedule_days = $$("[data-day]", m.el).filter((b) => b.getAttribute("aria-pressed") === "true").map((b) => +b.dataset.day);
      v.site_profiles = $$("#profiles .gt-row", m.el).map((r) => {
        const get = (f) => $(`[data-pf="${f}"]`, r);
        return { label: get("label").value.trim() || "Perfil", match: get("match").value.trim(), quality: get("quality").value,
          container: get("container").value, category: get("category").value, enabled: get("enabled").checked };
      }).filter((p) => p.match);
      const newCats = {}; $$("#cats .gt-row", m.el).forEach((r) => { const n = $('[data-cf="name"]', r).value.trim(); if (n) newCats[n] = $('[data-cf="exts"]', r).value.split(",").map((x) => x.trim().toLowerCase().replace(/^\./, "")).filter(Boolean); });
      v.categories = newCats;
      // pasta de downloads trocada: os arquivos da lista que estão na antiga podem ir junto
      const oldDir = s.download_dir || "", newDir = String(v.download_dir || "").trim();
      let moveTo = "keep";
      if (newDir && oldDir && newDir.replace(/[\\/]+$/, "").toLowerCase() !== oldDir.replace(/[\\/]+$/, "").toLowerCase()) {
        moveTo = await askMoveRoot(oldDir, newDir);
        if (!moveTo) return;   // cancelou: as configurações continuam abertas
      }
      const ok = await call("settings_save", v); if (!ok) return;
      if (moveTo === "move") moveRoot(oldDir, newDir);
      S.settings = (await call("settings_get")) || S.settings; S.info = (await call("info")) || S.info;
      applyLook(); placeToasts(); S.navKey = ""; renderNav();
      m.close(); toast({ title: "Configurações salvas" });
    }
  });
}

/* ------------------------------------------------------------ onde usar o Vortex (instalação nos navegadores) */
const B_LETTER = { chrome: "C", edge: "E", brave: "B", opera: "O", operagx: "GX", vivaldi: "V", firefox: "F", firefoxdev: "F", firefoxnightly: "F", tor: "T" };
async function openBrowsers(focus = "") {
  if (S.browsersModal) return;
  const m = modal(`<div class="modal-head"><h2>Onde você quer usar o Vortex?</h2><button class="btn sm ghost" data-x="tutorial" title="Vídeo curto mostrando a instalação">${I.play} Ver tutorial</button><button class="btn sm icon ghost" data-x="close" aria-label="Fechar">${I.close}</button></div>
    <div class="modal-body"><div class="dim" style="font-size:12.5px">No Tor Browser e no Firefox ESR o Vortex instala e conecta sozinho. Nos baseados no Chrome
      (Chrome, Edge, Brave, Opera, Vivaldi) cada perfil é instalado à parte: o Vortex abre as extensões no perfil certo e já copia o caminho — o
      navegador exige que o último clique seja seu.</div>
      <div class="blist" id="blist"><div class="skeleton" style="height:56px"></div><div class="skeleton" style="height:56px"></div></div>
      <details class="manual"><summary>Instalar manualmente (modo do desenvolvedor)</summary><div id="bmanual"></div></details></div>
    <div class="modal-foot"><button class="btn ghost" data-x="close">Agora não</button><span class="grow"></span><button class="btn primary" data-x="go">Instalar nos marcados</button></div>`, { cls: "wide", onClose: () => { S.browsersModal = null; call("browsers_done"); } });
  S.browsersModal = m;
  let data = null; const result = {};
  const picked = new Map();   // escolhas do usuário: nunca são refeitas ao redesenhar a lista
  const badge = (b) => b.paired ? ["Conectado", "ok"] : !b.found ? ["Não encontrado", "warn"] : b.family === "chromium" ? ["Guiado", ""]
    : b.auto ? ["Automático", "auto"] : ["Só manual", "warn"];
  const draw = () => {
    $("#blist", m.el).innerHTML = data.browsers.map((b) => {
      const [label, cls] = badge(b); const r = result[b.key];
      const note = r ? (r.ok ? (r.auto ? `Instalado e conectado. ${b.family === "tor" ? "Os downloads dele vão pela rede Tor." : ""} Abrindo o ${esc(b.name)}…` : "Na página aberta: ative o <b>Modo do desenvolvedor</b>, clique em <b>Carregar sem compactação</b> e cole o caminho (já copiado). Depois aprove a conexão aqui.")
        : esc(r.error || "Não deu certo.")) : !b.found ? esc(b.note || "") : b.family === "firefox" && !b.auto ? "O Firefox comum só aceita extensões assinadas pela Mozilla. Use a instalação manual (temporária) abaixo, ou o Firefox ESR."
          : b.running && b.auto ? `Feche o ${esc(b.name)} antes de instalar.` : b.family === "tor" ? "Downloads vindos dele saem pela rede Tor (abre .onion e não mostra seu IP)." : "";
      const btn = !b.found && b.key === "tor" ? `<button class="btn sm" data-pick="tor">Localizar pasta…</button>`
        : b.found && (b.family === "chromium" || b.auto) ? `<button class="btn sm ${b.paired ? "" : "primary"}" data-one="${b.key}">${b.paired ? "Reinstalar" : "Instalar"}</button>` : "";
      const can = b.found && (b.family === "chromium" || b.auto);
      if (!picked.has(b.key)) picked.set(b.key, can && !b.paired && (!focus || focus === b.key));
      const profs = b.family === "chromium" && (b.profiles || []).length ? b.profiles : null;
      const row = `<label class="brow ${focus === b.key ? "focus" : ""}"><input type="checkbox" data-k="${b.key}" ${can && picked.get(b.key) ? "checked" : ""} ${can ? "" : "disabled"}>
        <span class="blogo b-${b.key}">${B_LETTER[b.key] || "?"}</span><span class="bt"><b>${esc(b.name)}</b><span class="bnote ${r && !r.ok ? "err" : ""}">${profs && !r ? `${profs.length} ${profs.length === 1 ? "perfil" : "perfis"} · ${profs.filter((p) => p.ext === "installed").length} com o Vortex` : note}</span></span>
        <span class="bbadge ${cls}">${label}</span>${profs ? "" : btn}</label>`;
      if (!profs) return row;
      const ST = { installed: ["Instalada", "ok"], disabled: ["Desativada", "warn"], old: ["Versão antiga", "warn"], "": ["Não instalada", ""] };
      const ACT = { installed: "Reinstalar", disabled: "Ativar", old: "Atualizar", "": "Instalar" };
      return row + `<div class="bprofs">${profs.map((p) => {
        const [sl, sc] = ST[p.ext] || ST[""]; const k = `${b.key}|${p.id}`;
        return `<div class="bprof"><span class="pdot ${p.open ? "on" : ""}" title="${p.open ? "Aberto agora" : ""}"></span>
          <span class="pn"><b>${esc(p.name)}</b>${p.open ? `<span class="pchip">aberto agora</span>` : ""}${profNote[k] ? `<span class="pnote">${profNote[k]}</span>` : ""}</span>
          <span class="bbadge ${sc}">${sl}</span>
          <button class="btn sm ${p.ext === "installed" ? "" : "primary"}" type="button" data-prof="${esc(k)}">${ACT[p.ext] || "Instalar"}</button></div>`;
      }).join("")}</div>`;
    }).join("");
    const M = data.manual;
    $("#bmanual", m.el).innerHTML = `
      <div class="mstep"><b>Chrome, Edge, Brave, Opera e Vivaldi</b><p>Abra a página de extensões, ative o <b>Modo do desenvolvedor</b>, clique em <b>Carregar sem compactação</b> e escolha esta pasta:</p>
        <div class="with-btn"><div class="code">${esc(M.chromium)}</div><button class="btn sm" data-copy="${esc(M.chromium)}">Copiar</button><button class="btn sm" data-open="${esc(M.chromium)}">Abrir pasta</button></div></div>
      <div class="mstep"><b>Tor Browser e Firefox ESR</b><p>Em <code>about:config</code>, deixe <code>xpinstall.signatures.required</code> como <b>false</b>. Depois, em <code>about:addons</code> › engrenagem › <b>Instalar extensão de arquivo</b>, escolha:</p>
        <div class="with-btn"><div class="code">${esc(M.xpi_tor)}</div><button class="btn sm" data-open="${esc(M.xpi_tor)}">Mostrar</button></div>
        <p style="margin-top:6px">(No Firefox ESR use <code>extension-firefox.xpi</code>, na mesma pasta.)</p></div>
      <div class="mstep"><b>Firefox comum (temporário)</b><p>Em <code>about:debugging</code> › Este Firefox › <b>Carregar extensão temporária</b>, escolha o <code>manifest.json</code> desta pasta. Ela some ao fechar o Firefox.</p>
        <div class="with-btn"><div class="code">${esc(M.firefox)}</div><button class="btn sm" data-copy="${esc(M.firefox)}">Copiar</button><button class="btn sm" data-open="${esc(M.firefox)}">Abrir pasta</button></div></div>`;
  };
  const load = async () => { data = await call("browsers_list"); if (data) draw(); };
  // depois de abrir as extensões de um perfil, a lista se atualiza sozinha até a instalação aparecer
  let watch = 0;
  const watchInstall = () => { if (watch) return; let n = 0; watch = setInterval(async () => { if (m.closed || ++n > 45) { clearInterval(watch); watch = 0; return; } await load(); }, 4000); };
  const profNote = {};
  m.el.addEventListener("change", (e) => { const k = e.target.dataset && e.target.dataset.k; if (k && e.target.closest("#blist")) picked.set(k, e.target.checked); });
  const install = async (key) => {
    const r = await call("browsers_install", key, true); result[key] = r || { ok: false };
    if (r && r.ok) picked.set(key, false);   // instalado: sai da seleção (e assim fica)
    await load();
  };
  m.el.addEventListener("click", async (e) => {
    const t = e.target.closest("button,[data-x]"); if (!t) return;
    if (t.dataset.x === "close") return m.close();
    if (t.dataset.x === "tutorial") return openTutorial(/firefox|tor/i.test(t.closest(".modal")?.querySelector("[data-k]:checked")?.dataset.k || "") ? "firefox" : "chromium");
    if (t.dataset.copy) { e.preventDefault(); await copy(t.dataset.copy); return toast({ title: "Caminho copiado" }); }
    if (t.dataset.open) { e.preventDefault(); return call("open_path", t.dataset.open); }
    if (t.dataset.pick) { e.preventDefault(); const r = await call("browsers_pick_tor"); if (r && !r.ok && r.error) toast({ kind: "err", title: "Pasta errada", text: r.error }); return load(); }
    if (t.dataset.one) { e.preventDefault(); t.disabled = true; t.textContent = "Instalando…"; return install(t.dataset.one); }
    if (t.dataset.prof) {
      e.preventDefault();
      const [key, ...rest] = t.dataset.prof.split("|"); const pid = rest.join("|");
      const b = data.browsers.find((x) => x.key === key); const p = b && (b.profiles || []).find((x) => x.id === pid);
      t.disabled = true; t.textContent = "Abrindo…";
      const r = await call("browsers_install", key, true, pid);
      profNote[t.dataset.prof] = !r || !r.ok ? esc((r && r.error) || "Não consegui abrir o navegador.")
        : p && p.ext === "disabled" ? "Na página que abriu, ligue a chave do <b>Vortex</b>."
        : `${p && p.ext === "old" ? "Remova o <b>Vortex</b> antigo e, " : "Na página que abriu, "}ative o <b>Modo do desenvolvedor</b> (só na 1ª vez), clique em <b>Carregar sem compactação</b>, aperte <kbd>Ctrl V</kbd> e <kbd>Enter</kbd>.`;
      watchInstall();
      return load();
    }
    if (t.dataset.x === "go") {
      const keys = $$("[data-k]:checked", m.el).map((c) => c.dataset.k);
      if (!keys.length) return toast({ title: "Marque pelo menos um navegador" });
      t.disabled = true;
      for (const k of keys) await install(k);   // um de cada vez: cada navegador abre na sua vez
      t.disabled = false; t.textContent = "Concluir"; t.dataset.x = "close";
    }
  });
  await load();
}

/* ------------------------------------------------------------ tutorial em vídeo da extensão
   Dois vídeos curtos, sem som e com legendas: navegadores baseados no Chrome (modo do desenvolvedor e colar o caminho)
   e Firefox ESR/Tor Browser (o Vortex instala conectado). Ficam no instalador: funcionam sem internet. */
const TUTORIALS = [["chromium", "Opera, Chrome, Edge, Brave, Vivaldi"], ["firefox", "Firefox ESR e Tor Browser"]];
function tutorialHTML(kind = "chromium", big = false) {
  return `<div class="tut ${big ? "big" : ""}"><div class="tut-tabs" role="tablist">${TUTORIALS.map(([k, l]) => `<button type="button" role="tab" data-tut="${k}" aria-selected="${k === kind}">${l}</button>`).join("")}
      ${big ? "" : `<button type="button" class="tut-max" data-tut-max title="Ver maior" aria-label="Ver o tutorial maior">${I.expand}</button>`}</div>
    <video class="tut-v" src="media/tutorial-${kind}.mp4" autoplay muted loop playsinline preload="auto"></video></div>`;
}
function bindTutorial(root, onMax) {
  root.addEventListener("click", (e) => {
    const t = e.target.closest("[data-tut]");
    if (t) {
      e.stopPropagation();
      root.querySelectorAll("[data-tut]").forEach((b) => b.setAttribute("aria-selected", String(b === t)));
      const v = root.querySelector(".tut-v"); v.src = `media/tutorial-${t.dataset.tut}.mp4`; v.play().catch(() => {});
      return;
    }
    if (e.target.closest("[data-tut-max]")) { e.stopPropagation(); onMax && onMax(root.querySelector('[data-tut][aria-selected="true"]')?.dataset.tut || "chromium"); }
  });
}
function openTutorial(kind = "chromium") {
  const m = modal(`<div class="modal-head"><h2>Como instalar a extensão</h2><button class="btn sm icon ghost" data-x="close" aria-label="Fechar">${I.close}</button></div>
    <div class="modal-body">${tutorialHTML(kind, true)}</div>`, { cls: "wide tut-modal" });
  bindTutorial(m.el);
  m.el.addEventListener("click", (e) => { if (e.target.closest('[data-x="close"]')) m.close(); });
}

/* ------------------------------------------------------------ assistente (1ª execução / conectar navegador) */
function openSetup() {
  let path = "", browser = "";
  const m = modal(`<div class="modal-head"><h2>Bem-vindo ao Vortex</h2><button class="btn sm icon ghost" data-x="skip" aria-label="Fechar">${I.close}</button></div>
    <div class="modal-body"><div class="muted">Três passos rápidos e o navegador passa a mandar tudo para cá.</div><div class="steps" id="steps"></div>
      <div class="section-title" style="margin-top:6px">VEJA COMO INSTALAR A EXTENSÃO</div>${tutorialHTML("chromium")}</div>
    <div class="modal-foot"><button class="btn ghost" data-x="skip">Pular por agora</button><span class="grow"></span><button class="btn primary" data-x="done">Concluir</button></div>`, { cls: "wide", onClose: () => call("first_run_done") });
  const draw = () => {
    $("#steps", m.el).innerHTML = `
      <div class="step done"><span class="num">1</span><div style="flex:1"><b>Pasta de downloads</b><p>${esc(S.folder || S.settings.download_dir || "")}</p></div><button class="btn sm" data-x="dir">Alterar</button></div>
      <div class="step ${path ? "done" : ""}"><span class="num">2</span><div style="flex:1"><b>Instalar a extensão</b>
        <p>Chrome, Edge, Brave, Opera, Vivaldi, Firefox ESR e Tor Browser — escolha onde quer o botão do Vortex.</p>
        ${path ? `<div class="code">${esc(path)}</div>` : ""}</div><button class="btn sm ${path ? "" : "primary"}" data-x="ext">Escolher navegadores</button></div>
      <div class="step ${S.paired ? "done" : ""}"><span class="num">3</span><div style="flex:1"><b>Conectar</b>
        <p>${S.paired ? "Conectado. O botão sobre os vídeos e a captura de downloads já funcionam." : "Ao carregar, a extensão pede para se conectar. Clique em Permitir na janela que aparecer aqui."}</p></div></div>`;
  };
  const timer = setInterval(() => { if (m.closed) return clearInterval(timer); draw(); }, 1000);
  bindTutorial($(".tut", m.el), (k) => openTutorial(k));
  m.el.addEventListener("click", async (e) => {
    const x = e.target.closest("[data-x]")?.dataset.x; if (!x) return;
    if (x === "skip" || x === "done") return m.close();
    if (x === "dir") {
      const f = await call("pick_folder"); if (!f) return;
      const old = S.settings.download_dir || S.folder || "";
      const how = old ? await askMoveRoot(old, f) : "keep"; if (!how) return;
      await call("settings_save", { download_dir: f }); S.settings.download_dir = f; S.folder = f; draw();
      if (how === "move") moveRoot(old, f);
    }
    if (x === "ext") { m.close(); return openBrowsers(); }
  });
  draw();
}

/* ------------------------------------------------------------ ligações fixas */
function bindStatic() {
  HeroBars.bind();
  $("#open-add").addEventListener("click", () => openAdd());
  $("#open-palette").addEventListener("click", openPalette);
  $("#open-settings").addEventListener("click", () => openSettings());
  $("#open-schedule").addEventListener("click", () => openSettings("agenda"));
  $("#toggle-all").addEventListener("click", (e) => call(e.currentTarget.dataset.mode === "pause" ? "pause_all" : "start_all"));
  $("#clear-done").addEventListener("click", () => confirmClearDone());
  $("#sb-limit").addEventListener("click", () => call("toggle_limit"));
  $("#sb-folder").addEventListener("click", () => call("open_downloads"));
  $("#conn").addEventListener("click", () => openBrowsers());
  $("#group-by").addEventListener("click", (e) => {
    const b = e.target.closest("[data-g]"); if (!b) return; S.groupBy = b.dataset.g;
    // agrupar por data/site volta a ordenar pela chegada
    if (b.dataset.g !== "none" && listPrefs().sort.key !== "added") setListPrefs({ list_sort: { key: "added", dir: "desc" } });
    call("settings_save", { group_by: S.groupBy }); renderTop(); renderList();
  });
  $("#open-view").addEventListener("click", (e) => openViewMenu(e.currentTarget));
  $("#view-mode").addEventListener("click", (e) => { const b = e.target.closest("[data-vm]"); if (!b) return; setListPrefs({ list_view: b.dataset.vm }); syncViewMode(); });
  syncViewMode();
  $("#cols-hint").addEventListener("click", () => openViewMenu($("#open-view")));
  $("#list").addEventListener("click", (e) => {
    const h = e.target.closest("[data-sort]"); if (!h || h.disabled) return;
    e.stopPropagation();
    const cur = listPrefs().sort, key = h.dataset.sort;
    const dir = cur.key === key ? (cur.dir === "asc" ? "desc" : "asc") : (["name", "site", "format", "folder", "queue"].includes(key) ? "asc" : "desc");
    setListPrefs({ list_sort: { key, dir } });
  });
  $("#list").addEventListener("mouseover", (e) => {
    const th = e.target.closest(".thumb.playable"); if (!th || th === S.hoverThumb) return;
    S.hoverThumb = th; clearTimeout(hoverTimer); hoverTimer = setTimeout(() => showHoverPreview(th), 380);
  });
  $("#list").addEventListener("mouseout", (e) => {
    const th = e.target.closest(".thumb.playable"); if (!th || th.contains(e.relatedTarget)) return;
    S.hoverThumb = null; hideHoverPreview();
  });
  $("#list").addEventListener("scroll", () => { if (S.hoverBox) { S.hoverThumb = null; hideHoverPreview(); } }, { passive: true });
  new ResizeObserver(() => { if (fitColumns()) renderList(); placeNavIndicators(); }).observe($("#list"));
  bindDrawerResize();
  $("#side-toggle").addEventListener("click", (e) => { e.stopPropagation(); toggleSide(); });
  $("#sb-ver").addEventListener("click", () => openHistory());
  document.querySelector(".side").addEventListener("click", (e) => { const b = e.target.closest("[data-f]"); if (!b) return; S.filter = b.dataset.f; renderNav(); renderTop(); renderList(); });
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-act]"); if (b && !b.closest(".modal")) { e.stopPropagation(); return act(b.dataset.act, b.dataset.id, b); }
    const bk = e.target.closest("[data-bulk]"); if (bk) { e.stopPropagation(); return bulk(bk.dataset.bulk); }
    if (e.target.closest(".pick-all")) { e.stopPropagation(); const n = visibleItems().length; return pickAll(!(S.multi.size && S.multi.size === n)); }
    const row = e.target.closest(".row"); if (!row) return;
    const id = row.dataset.id;
    if (e.target.closest(".pick")) { e.stopPropagation(); return togglePick(id); }
    if (e.shiftKey && (S.anchor || S.selected)) { e.stopPropagation(); return rangePick(id, e.ctrlKey || e.metaKey); }
    if (e.ctrlKey || e.metaKey) { e.stopPropagation(); return togglePick(id, true); }
    if (S.multi.size) { e.stopPropagation(); return togglePick(id); }   // marcando: o clique simples junta/tira
    S.selected = id; S.anchor = id; S.drawerKey = ""; renderList(); renderDrawer(); row.focus();
  });
  // botão direito em qualquer parte da linha (ou do quadro): o mesmo menu do ⋯
  $("#list").addEventListener("contextmenu", (e) => {
    const row = e.target.closest(".row"); if (!row || !row.dataset.id) return;
    e.preventDefault(); openItemMenu(row.dataset.id, null, { x: e.clientX, y: e.clientY });
  });
  $("#list").addEventListener("dblclick", (e) => {
    const row = e.target.closest(".row"); if (!row) return; const it = S.byId.get(row.dataset.id); if (!it) return;
    if (it.status === "completed") call("open_file", it.id); else if (it.status === "downloading") call("pause", [it.id]); else call("start", [it.id]);
  });
  // reordenar a fila
  let dragId = null;
  $("#list").addEventListener("dragstart", (e) => { const r = e.target.closest(".row"); if (!r) return; dragId = r.dataset.id; r.classList.add("dragging"); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("application/x-vortex", dragId); });
  $("#list").addEventListener("dragend", () => { dragId = null; $$(".row").forEach((r) => r.classList.remove("dragging", "drop-target")); });
  $("#list").addEventListener("dragover", (e) => { if (!dragId) return; e.preventDefault(); $$(".row").forEach((r) => r.classList.remove("drop-target")); e.target.closest(".row")?.classList.add("drop-target"); });
  $("#list").addEventListener("drop", (e) => { if (!dragId) return; e.preventDefault(); e.stopPropagation(); const t = e.target.closest(".row"); call("move_before", dragId, t ? t.dataset.id : null); });
  // arrastar link para a janela
  let depth = 0;
  window.addEventListener("dragenter", (e) => { if (dragId) return; const types = [...(e.dataTransfer?.types || [])]; if (types.includes("text/uri-list") || types.includes("text/plain")) { depth++; $("#dropzone").hidden = false; } });
  window.addEventListener("dragleave", () => { if (dragId) return; depth = Math.max(0, depth - 1); if (!depth) $("#dropzone").hidden = true; });
  window.addEventListener("dragover", (e) => { if (!dragId) e.preventDefault(); });
  window.addEventListener("drop", (e) => { if (dragId) return; e.preventDefault(); depth = 0; $("#dropzone").hidden = true; const t = (e.dataTransfer.getData("text/uri-list") || e.dataTransfer.getData("text/plain") || "").split("\n")[0].trim(); if (isUrl(t)) openAdd(t); });
  // colar link
  document.addEventListener("paste", (e) => { const tag = document.activeElement?.tagName; if (tag === "INPUT" || tag === "TEXTAREA" || S.modal) return; const t = (e.clipboardData.getData("text") || "").trim(); if (isUrl(t)) { e.preventDefault(); openAdd(t); } });
  // atalhos
  document.addEventListener("keydown", (e) => {
    const typing = ["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName);
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); return S.modal ? null : openPalette(); }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "n") { e.preventDefault(); return S.modal ? null : openAdd(); }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "b" && !typing) { e.preventDefault(); return S.modal ? null : toggleSide(); }
    if (e.key === "Escape") { if (S.modal && S.modal.dismissable) return S.modal.close(); if (!S.modal && S.multi.size) return pickAll(false); if (!S.modal && S.selected) return act("close-drawer"); }
    if (S.modal || typing) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "a") { e.preventDefault(); return pickAll(true); }
    if (e.key === "Delete" && S.multi.size) return confirmRemove([...S.multi]);
    if ((e.key === "ContextMenu" || (e.shiftKey && e.key === "F10")) && S.selected && S.rows.get(S.selected)) {
      e.preventDefault(); const r = S.rows.get(S.selected).getBoundingClientRect();
      return openItemMenu(S.selected, null, { x: r.left + 48, y: r.top + r.height / 2 });
    }
    const vis = visibleItems(); const i = vis.findIndex((x) => x.id === S.selected);
    if (e.shiftKey && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
      e.preventDefault(); const n = vis[Math.max(0, Math.min(vis.length - 1, i + (e.key === "ArrowDown" ? 1 : -1)))];
      if (n) { if (!S.anchor) S.anchor = S.selected || n.id; rangePick(n.id, false); S.rows.get(n.id)?.scrollIntoView({ block: "nearest" }); }
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key === " " && S.selected) { e.preventDefault(); return togglePick(S.selected); }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); const n = vis[Math.max(0, Math.min(vis.length - 1, i + (e.key === "ArrowDown" ? 1 : -1)))]; if (n) { S.selected = n.id; renderList(); renderDrawer(); S.rows.get(n.id)?.scrollIntoView({ block: "nearest" }); } }
    const it = S.selected && S.byId.get(S.selected); if (!it) return;
    if (e.key === "Delete") confirmRemove([it.id]);
    else if (e.key === " ") { e.preventDefault(); it.status === "downloading" ? call("pause", [it.id]) : call("start", [it.id]); }
    else if (e.key === "Enter" && it.status === "completed") call("open_file", it.id);
  });
  window.addEventListener("focus", () => call("set_focus", true));
  window.addEventListener("blur", () => call("set_focus", false));
  call("set_focus", document.hasFocus());
}
