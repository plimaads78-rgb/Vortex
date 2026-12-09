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
      let fs = null;
      try { fs = r.microformat.playerMicroformatRenderer.isFamilySafe; } catch (e) { fs = null; }   // false: restrição de idade
      const head = JSON.stringify({ marked: !!own && p === own, levels: levels, fs: fs === false ? false : null, clip: !!r.clipConfig });
      let pr;
      if (pageDoc) {
        // Firefox: o objeto é montado e serializado pela própria página (o script não lê os objetos dela por dentro)
        const W = doc.defaultView;
        try {
          const o = new W.Object();
          o.videoDetails = r.videoDetails; o.streamingData = r.streamingData; o.playabilityStatus = r.playabilityStatus;
          pr = W.JSON.stringify(o);
        } catch (e) { pr = W.JSON.stringify(r); }
      } else {
        pr = JSON.stringify({ videoDetails: r.videoDetails, streamingData: r.streamingData, playabilityStatus: r.playabilityStatus });
      }
      return head.slice(0, -1) + ',"pr":' + pr + "}";
    }
  } catch (e) { return ""; }
  return "";
}
