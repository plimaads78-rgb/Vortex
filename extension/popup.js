(async () => {
  const $ = (id) => document.getElementById(id);
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const fmtSize = (n) => { if (!n) return ""; const u = ["B", "KB", "MB", "GB", "TB"]; let i = 0; while (n >= 1024 && i < 4) { n /= 1024; i++; } return i ? `${n.toFixed(n < 10 ? 2 : 1).replace(".", ",")} ${u[i]}` : `${n} B`; };
  const TYPES = [["video", "Vídeos", ["video", "stream"]], ["audio", "Áudios", ["audio"]], ["doc", "Documentos", ["doc"]], ["image", "Imagens", ["image"]]];
  const LABEL = { video: "VÍDEO", stream: "STREAM", audio: "ÁUDIO", doc: "ARQ", image: "IMG" };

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

  // mídias
  media = (await chrome.runtime.sendMessage({ type: "media-list", tabId: tab?.id })) || [];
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
        return `<div class="group">${label.toUpperCase()}</div>` + items.map((m) => `
          <label class="item"><input type="checkbox" data-k="${esc(m.key)}" ${off.has(m.key) ? "" : "checked"}>
            <span class="badge">${LABEL[m.type] || "ARQ"}</span>
            <span class="txt"><b title="${esc(m.url)}">${esc(m.name || m.url)}</b><span>${esc([m.type === "stream" ? "transmissão (HLS/DASH)" : "", fmtSize(m.size)].filter(Boolean).join(" · ") || hostOf(m.url))}</span></span></label>`).join("");
      }).join("");
    }
    const n = visible.filter((m) => !off.has(m.key)).length;
    $("send").textContent = n ? `Baixar ${n} ${n === 1 ? "selecionado" : "selecionados"}` : "Nada selecionado";
    $("send").disabled = !n || !st.online;
  }
  $("filters").addEventListener("click", (e) => {
    const b = e.target.closest("[data-f]"); if (!b) return;
    filters[b.dataset.f] = !filters[b.dataset.f]; chrome.storage.local.set({ filters }); draw();
  });
  $("list").addEventListener("change", (e) => { const k = e.target.dataset.k; if (!k) return; e.target.checked ? off.delete(k) : off.add(k); draw(); });

  const flash = (t) => { $("msg").textContent = t; setTimeout(() => ($("msg").textContent = ""), 3000); };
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
