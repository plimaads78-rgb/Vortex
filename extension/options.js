(async () => {
  const $ = (id) => document.getElementById(id);
  const cfg = await getConfig();
  $("overlay").checked = cfg.overlay;
  const mode = ["hover", "always"].includes(cfg.overlayMode) ? cfg.overlayMode : "hotcorner";
  for (const r of document.querySelectorAll('input[name="mode"]')) r.checked = r.value === mode;
  $("capture-images").checked = !!cfg.captureImages;
  $("corner").value = ["tl", "tr", "bl", "br"].includes(cfg.overlayCorner) ? cfg.overlayCorner : "tl";
  $("hidden-sites").value = cfg.overlayHiddenSites;
  $("intercept").checked = cfg.intercept;
  $("min-size").value = cfg.minSizeKB;
  $("image-min").value = cfg.imageMinKB;
  $("ignore-exts").value = cfg.ignoreExts;
  $("port").value = cfg.port;

  const show = (text, ok) => { $("message").textContent = text; $("message").className = "message " + (ok ? "ok" : "err"); };

  async function refresh() {
    const st = await chrome.runtime.sendMessage({ type: "status" });
    if (!st.online) { $("conn-text").textContent = "O Vortex não está aberto. Abra o programa e clique em Conectar."; $("pair").textContent = "Conectar"; }
    else if (!st.paired) { $("conn-text").textContent = "Vortex encontrado. Clique em Conectar e aprove na janela do Vortex."; $("pair").textContent = "Conectar"; }
    else { $("conn-text").textContent = "Conectado. Os downloads e o botão sobre os vídeos estão ativos."; $("pair").textContent = "Conectar de novo"; }
  }
  $("pair").addEventListener("click", async () => {
    $("pair").disabled = true; $("conn-text").textContent = "Aprove a conexão na janela do Vortex…";
    const r = await chrome.runtime.sendMessage({ type: "pair" });
    $("pair").disabled = false;
    if (r && r.ok) show("Conectado ao Vortex.", true); else show((r && r.error) || "Não foi possível conectar.", false);
    refresh();
  });
  $("save").addEventListener("click", async () => {
    await chrome.storage.local.set({
      overlay: $("overlay").checked,
      overlayMode: (document.querySelector('input[name="mode"]:checked') || {}).value || "hotcorner",
      captureImages: $("capture-images").checked,
      overlayCorner: $("corner").value,
      overlayHiddenSites: $("hidden-sites").value.trim(),
      intercept: $("intercept").checked,
      minSizeKB: Math.max(0, Number($("min-size").value) || 0),
      imageMinKB: Math.max(0, Number($("image-min").value) || 0),
      ignoreExts: $("ignore-exts").value.trim(),
      port: Number($("port").value) || VORTEX_DEFAULTS.port,
    });
    show("Opções salvas.", true);
  });
  refresh();
})();
