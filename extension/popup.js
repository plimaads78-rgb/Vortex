(async () => {
  const $ = (id) => document.getElementById(id);
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const fmtSize = (n) => { if (!n) return ""; const u = ["B", "KB", "MB", "GB", "TB"]; let i = 0; while (n >= 1024 && i < 4) { n /= 1024; i++; } return i ? `${n.toFixed(n < 10 ? 2 : 1).replace(".", ",")} ${u[i]}` : `${n} B`; };
  const TYPES = [["video", "Vídeos", ["video", "stream"]], ["audio", "Áudios", ["audio"]], ["doc", "Documentos", ["doc"]], ["image", "Imagens", ["image"]]];
  const LABEL = { video: "VÍDEO", stream: "STREAM", audio: "ÁUDIO", doc: "ARQ", image: "IMG" };

  const flash = (t) => { $("msg").textContent = t; setTimeout(() => ($("msg").textContent = ""), 3000); };
  const cfg = await getConfig();
  const forced = new URLSearchParams(location.search).get("tab");
  const [tab] = forced ? [await chrome.tabs.get(+forced)] : await chrome.tabs.query({ active: true, currentWindow: true });
  $("host").textContent = hostOf(tab?.url || "") || "—";
  let filters = { ...cfg.filters };
  let media = [];
  const off = new Set();

  $("options").addEventListener("click", (e) => { e.preventDefault(); chrome.runtime.openOptionsPage(); });

  // botão oculto neste site (pelo menu ⋮ do botão): dá para trazer de volta daqui
  const host = hostOf(tab?.url || "");
  const hiddenList = (cfg.overlayHiddenSites || "").split(",").map((x) => x.trim().replace(/^www\./, "")).filter(Boolean);
  if (host && hiddenList.some((h) => host === h || host.endsWith("." + h))) {
    $("hidden-note").hidden = false;
    $("unhide").addEventListener("click", async () => {
      await chrome.runtime.sendMessage({ type: "show-site", host });
      $("hidden-note").hidden = true;
      if (tab?.id != null) chrome.tabs.reload(tab.id);
    });
  }

  // status (o fundo da extensão pode estar acordando: pergunta de novo antes de concluir qualquer coisa)
  const askStatus = () => Promise.resolve(chrome.runtime.sendMessage({ type: "status" })).catch(() => null);
  let st = await askStatus();
  if (!st) { await new Promise((r) => setTimeout(r, 500)); st = await askStatus(); }
  st = st || { online: false, paired: false };
  const mine = chrome.runtime.getManifest().version;
  // versões à vista. Diferentes só quando o Vortex foi atualizado e esta extensão veio de outra pasta/cópia
  // (a do Vortex se atualiza sozinha): aí ela precisa ser reinstalada pela janela do Vortex.
  $("ver").textContent = `Extensão ${mine}${st.appVersion ? ` · Vortex ${st.appVersion}` : ""}`;
  if (st.appVersion && st.appVersion !== mine) $("ver").textContent += " · reinstale a extensão em Vortex › Navegadores";
  const status = $("status"), text = $("status-text");
  if (!st.online) { status.className = "status off"; text.textContent = "Vortex fechado"; }
  else if (!st.paired) {
    status.className = "status warn"; text.textContent = "Não conectado";
    $("connect").hidden = false; $("connect-text").textContent = "Conecte a extensão para enviar downloads. O Vortex vai pedir sua aprovação.";
  } else { status.className = "status ok"; text.textContent = "Conectado"; }
  $("pair").addEventListener("click", async () => {
    $("pair").disabled = true; $("connect-text").textContent = "Aprove a conexão na janela do Vortex…";
    const r = await chrome.runtime.sendMessage({ type: "pair" });
    if (r && r.ok) { $("connect").hidden = true; status.className = "status ok"; text.textContent = "Conectado"; }
    else { $("connect-text").textContent = (r && r.error) || "Não foi possível conectar."; $("pair").disabled = false; }
  });

  // X: lote das mídias da página (perfil, linha do tempo, busca, salvos) — abre o painel na própria aba
  if (tab?.id != null && /^https:\/\/(?:mobile\.)?(?:x|twitter)\.com\//.test(tab.url || "")) {
    $("xlot").hidden = false;
    $("xlot-open").addEventListener("click", async () => {
      let r = null;
      try { r = await chrome.tabs.sendMessage(tab.id, { type: "vortex-page-lot" }, { frameId: 0 }); } catch { r = null; }
      if (r && r.ok) return window.close();
      $("xlot").querySelector("p").textContent = "Recarregue a página do X (F5) e tente de novo.";
    });
  }

  // tocando agora: o que a aba está tocando (sites de música); a faixa vai para o topo dos áudios, marcada com ▶
  let np = null;
  if (tab?.id != null && /^https?:/.test(tab.url || "")) {
    try { np = await chrome.tabs.sendMessage(tab.id, { type: "vortex-now-playing" }, { frameId: 0 }); } catch { np = null; }
    if (np && (np.video || !(np.playing || tab.audible))) np = null;
  }
  if (np) {
    $("np").hidden = false;
    $("np-title").textContent = np.title || tab.title || "Áudio desta página";
    const fmt = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
    $("np-sub").textContent = [np.artist, np.duration ? `${fmt(np.time)} / ${fmt(np.duration)}` : ""].filter(Boolean).join(" · ") || hostOf(np.url);
    if (np.drm) { $("np-sub").textContent = "Este site protege o áudio (DRM): não dá para baixar."; $("np-save").disabled = true; }
    if (np.art && /^https?:/.test(np.art)) { $("np-art").style.backgroundImage = `url("${np.art.replace(/"/g, "%22")}")`; $("np-art").classList.add("has"); }
    $("np-save").addEventListener("click", async () => {
      $("np-save").disabled = true;
      let r = null; try { r = await chrome.tabs.sendMessage(tab.id, { type: "vortex-now-playing", save: true }, { frameId: 0 }); } catch { r = null; }
      flash(r && r.ok !== false && !r.error ? "Áudio enviado ao Vortex" : (r && r.error) || "Não foi possível enviar.");
      if (r && r.ok !== false && !r.error) setTimeout(() => window.close(), 900); else $("np-save").disabled = false;
    });
  }
  const bare = (u) => { try { const x = new URL(u); return x.origin + x.pathname; } catch { return u || ""; } };
  const isPlaying = (m) => !!(np && np.src && (m.url === np.src || bare(m.url) === bare(np.src)));

  // mídias
  media = (await chrome.runtime.sendMessage({ type: "media-list", tabId: tab?.id })) || [];
  // áudios: o que está tocando primeiro, depois do mais recente para o mais antigo
  media = media.map((m, i) => ({ ...m, _i: i })).sort((a, b) => (isPlaying(b) - isPlaying(a)) || (a.type === "audio" && b.type === "audio" ? b._i - a._i : a._i - b._i));
  const groupOf = (m) => TYPES.find(([, , kinds]) => kinds.includes(m.type))?.[0] || "doc";

  function draw() {
    $("total").textContent = media.length || "";
    $("filters").innerHTML = TYPES.map(([key, label]) => {
      const n = media.filter((m) => groupOf(m) === key).length;
      return `<button class="filter ${filters[key] ? "on" : ""}" data-f="${key}" aria-pressed="${!!filters[key]}"><span class="box"></span>${label}<span class="n">${n}</span></button>`;
    }).join("");
    const visible = media.filter((m) => filters[groupOf(m)]);
    if (!visible.length) {
      $("list").innerHTML = `<div class="empty">${media.length ? "Nenhuma mídia nos tipos selecionados." : "Nada capturado ainda. Dê play no vídeo ou recarregue a página."}</div>`;
    } else {
      $("list").innerHTML = TYPES.filter(([k]) => filters[k]).map(([key, label]) => {
        const items = visible.filter((m) => groupOf(m) === key); if (!items.length) return "";
        const groupLabel = key === "audio" && np && items.length > 1 ? `${label.toUpperCase()} · TOCANDO AGORA PRIMEIRO` : label.toUpperCase();
        return `<div class="group">${groupLabel}</div>` + items.map((m) => {
          const now = isPlaying(m);
          return `<label class="item ${now ? "playing" : ""}"><input type="checkbox" data-k="${esc(m.key)}" ${off.has(m.key) ? "" : "checked"}>
            <span class="badge">${now ? "▶ " : ""}${LABEL[m.type] || "ARQ"}</span>
            <span class="txt"><b title="${esc(m.url)}">${esc(now && np.title ? np.title : m.name || m.url)}</b><span>${esc([now ? "tocando agora" : "", m.type === "stream" ? "transmissão (HLS/DASH)" : "", fmtSize(m.size)].filter(Boolean).join(" · ") || hostOf(m.url))}</span></span></label>`;
        }).join("");
      }).join("");
    }
    const n = visible.filter((m) => !off.has(m.key)).length;
    // marcar/desmarcar todas (as dos tipos à vista)
    $("selrow").hidden = visible.length < 2;
    $("sel-all").textContent = n === visible.length ? "Desmarcar todas" : "Marcar todas";
    $("sel-n").textContent = `${n} de ${visible.length}`;
    $("send").textContent = n ? `Baixar ${n} ${n === 1 ? "selecionado" : "selecionados"}` : "Nada selecionado";
    $("send").disabled = !n || !st.online;
  }
  $("filters").addEventListener("click", (e) => {
    const b = e.target.closest("[data-f]"); if (!b) return;
    filters[b.dataset.f] = !filters[b.dataset.f]; chrome.storage.local.set({ filters }); draw();
  });
  $("sel-all").addEventListener("click", () => {
    const visible = media.filter((m) => filters[groupOf(m)]);
    const all = visible.every((m) => !off.has(m.key));
    for (const m of visible) all ? off.add(m.key) : off.delete(m.key);
    draw();
  });
  $("list").addEventListener("change", (e) => { const k = e.target.dataset.k; if (!k) return; e.target.checked ? off.delete(k) : off.add(k); draw(); });

  $("send").addEventListener("click", async () => {
    const chosen = media.filter((m) => filters[groupOf(m)] && !off.has(m.key));
    $("send").disabled = true; let ok = 0;
    for (const m of chosen) {
      const payload = m.type === "stream"
        ? { url: m.url, page: m.page || tab.url, referer: m.page || tab.url, mode: "video", meta: { title: tab.title, page_url: m.page || tab.url } }
        : { url: m.url, page: m.page || tab.url, referer: m.page || tab.url, mode: "http", filename: m.name, meta: { page_url: m.page || tab.url } };
      const r = await chrome.runtime.sendMessage({ type: "add", payload }); if (r && r.ok) ok++;
    }
    flash(ok ? `${ok} enviado(s) ao Vortex` : "Não foi possível enviar.");
    if (ok) setTimeout(() => window.close(), 900); else $("send").disabled = false;
  });
  $("page-video").addEventListener("click", async () => {
    if (!tab?.url || !/^https?:/.test(tab.url)) return flash("Abra uma página da web.");
    const r = await chrome.runtime.sendMessage({ type: "add", payload: { url: tab.url, page: tab.url, mode: "video" } });
    flash(r && r.ok ? "Enviado ao Vortex" : (r && r.error) || "Falhou");
    if (r && r.ok) setTimeout(() => window.close(), 900);
  });
  draw();
})();
