// Vortex — dados do player do YouTube (título, duração e qualidades) lidos na própria página, para o painel abrir na
// hora, sem esperar a análise do yt-dlp. Roda no "mundo" da página: no Chrome/Edge/Opera pelo fundo da extensão
// (chrome.scripting, world MAIN); no Firefox pelo wrappedJSObject (a página é passada em pageDoc).
// Devolve um texto JSON { marked, levels, pr } ou "" quando não há player.
function vortexYtData(token, pageDoc) {
  const doc = pageDoc || document;
  try {
    const tok = String(token || "").replace(/[^\w]/g, "");
    const mark = tok ? doc.querySelector('[data-vortex-yt="' + tok + '"]') : null;
    const own = mark ? (mark.closest && mark.closest(".html5-video-player")) || mark : null;
    const list = [own, doc.getElementById("movie_player"), doc.getElementById("shorts-player")];
    const all = doc.querySelectorAll(".html5-video-player");
    for (let i = 0; i < all.length; i++) list.push(all[i]);
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      if (!p || typeof p.getPlayerResponse !== "function") continue;
      const r = p.getPlayerResponse();
      if (!r || !r.videoDetails) continue;
      let levels = [];
      try { if (typeof p.getAvailableQualityLevels === "function") levels = Array.from(p.getAvailableQualityLevels() || []).map(String); } catch (e) { levels = []; }
      const head = JSON.stringify({ marked: !!own && p === own, levels: levels });
      // Firefox: o JSON da própria página serializa os objetos dela (o do script não consegue ler)
      const pr = pageDoc ? doc.defaultView.JSON.stringify(r)
        : JSON.stringify({ videoDetails: r.videoDetails, streamingData: r.streamingData, playabilityStatus: r.playabilityStatus });
      return head.slice(0, -1) + ',"pr":' + pr + "}";
    }
  } catch (e) { return ""; }
  return "";
}
