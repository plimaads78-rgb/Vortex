/* Simulador da API do Vortex para desenvolvimento da interface (index.html?mock). */
(() => {
  const now = Date.now() / 1000;
  const thumb = (hue) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180"><defs><radialGradient id="g" cx="40%" cy="45%" r="60%"><stop offset="0" stop-color="hsl(${hue},80%,55%)"/><stop offset="1" stop-color="#0b0b0e"/></radialGradient></defs><rect width="320" height="180" fill="url(#g)"/></svg>`)}`;
  let seq = 0; const events = []; const push = (kind, data) => events.push({ id: ++seq, kind, data });
  const mk = (o) => ({ id: Math.random().toString(16).slice(2, 14), kind: "http", status: "queued", total: 0, downloaded: 0, speed: 0, eta: null,
    category: "Outros", site: "", thumbnail: "", created: now - 60, completed: 0, scheduled: 0, error: "", errorCode: "", path: "", quality: "",
    container: "", connections: 8, detail: "", page: "", refreshPending: false, uploader: "", duration: 0, segments: [], media: "",
    started: o.status && o.status !== "queued" && o.status !== "scheduled" ? (o.created || now - 60) + 4 : 0, ...o });
  const items = [
    mk({ name: "Planilha de visitas - novembro.xlsx", url: "https://drive.exemplo.com/visitas.xlsx", status: "completed", total: 2.3e6, downloaded: 2.3e6, category: "Documentos", site: "drive.exemplo.com", created: now - 86400 * 1.2, completed: now - 86400 * 1.2, path: "D:\\Downloads\\Vortex\\Documentos\\XLSX\\Planilha de visitas - novembro.xlsx" }),
    mk({ name: "backup-fotos.zip", url: "https://nuvem.exemplo.com/backup-fotos.zip", status: "scheduled", scheduled: now + 3600 * 3, category: "Compactados", site: "nuvem.exemplo.com", created: now - 86400 * 1.1 }),
    mk({ name: "Relatório anual 2026.pdf", url: "https://prefeitura.exemplo.gov.br/relatorio-2026.pdf", status: "completed", total: 4.4e6, downloaded: 4.4e6, category: "Documentos", site: "prefeitura.exemplo.gov.br", created: now - 3000, completed: now - 2990, path: "D:\\Downloads\\Vortex\\Documentos\\PDF\\Relatório anual 2026.pdf" }),
    mk({ name: "Show ao vivo — Festival de Verão.mp4", url: "https://x.com/festival/status/1999", kind: "video", status: "error", errorCode: "login", error: "O site pede login para este conteúdo.", category: "Vídeos", site: "x.com", thumbnail: thumb(200), created: now - 2400, quality: "1080", container: "mp4", page: "https://x.com/festival/status/1999" }),
    mk({ name: "VSCodeSetup-x64.exe", url: "https://code.exemplo.com/VSCodeSetup-x64.exe", status: "paused", total: 103e6, downloaded: 42e6, category: "Programas", site: "code.exemplo.com", created: now - 1500 }),
    mk({ name: "Aula de Python em 10 minutos", url: "https://www.youtube.com/watch?v=abc", kind: "video", status: "queued", category: "Músicas", site: "youtube.com", thumbnail: thumb(10), created: now - 900, quality: "audio", container: "mp3", uploader: "Canal Código" }),
    mk({ name: "ubuntu-24.04-desktop-amd64.iso", url: "https://releases.exemplo.com/ubuntu-24.04-desktop-amd64.iso", status: "downloading", total: 6.1e9, downloaded: 2.2e9, category: "Compactados", site: "releases.exemplo.com", created: now - 600, connections: 8 }),
    mk({ name: "Documentário — A história da internet", url: "https://www.youtube.com/watch?v=doc", kind: "video", status: "downloading", total: 1.42e9, downloaded: 0.9e9, category: "Vídeos", site: "youtube.com", thumbnail: thumb(355), created: now - 120, quality: "1080", container: "mp4", uploader: "Canal Ciência", duration: 2883 }),
  ];
  // ?mock&media: mídias de amostra para testar o player (arquivos servidos só no teste)
  if (location.search.includes("media")) {
    items.push(
      mk({ name: "Amostra horizontal.webm", url: "https://exemplo.com/a.webm", kind: "video", status: "completed", total: 2e6, downloaded: 2e6, category: "Vídeos", site: "exemplo.com", created: now - 50, completed: now - 40, media: "dev/amostra-1.webm", thumbnail: thumb(30), duration: 12 }),
      mk({ name: "Amostra vertical.webm", url: "https://exemplo.com/b.webm", kind: "video", status: "completed", total: 1e6, downloaded: 1e6, category: "Vídeos", site: "exemplo.com", created: now - 45, completed: now - 35, media: "dev/amostra-2.webm", thumbnail: thumb(280), duration: 8 }),
      mk({ name: "Amostra imagem.png", url: "https://exemplo.com/c.png", status: "completed", total: 2e5, downloaded: 2e5, category: "Imagens", site: "exemplo.com", created: now - 44, completed: now - 34, media: "dev/amostra-3.png" }),
      mk({ name: "Amostra música.mp3", url: "https://exemplo.com/d.mp3", status: "completed", total: 16e4, downloaded: 16e4, category: "Músicas", site: "exemplo.com", created: now - 4000, completed: now - 3990, media: "dev/amostra-4.mp3", duration: 20 }),
    );
  }
  const segs = Array.from({ length: 8 }, (_, i) => ({ from: i / 8, size: 1 / 8, done: [1, 1, 0.82, 0.71, 0.6, 0.5, 0.33, 0.12][i] }));
  const settings = { download_dir: "D:\\Downloads\\Vortex", organize_by_category: true, subfolder_by_extension: true, categories: { "Vídeos": ["mp4", "mkv"], "Músicas": ["mp3"], "Imagens": ["jpg"], "Documentos": ["pdf", "xlsx"], "Compactados": ["zip", "iso"], "Programas": ["exe"] },
    connections: 8, max_simultaneous: 3, speed_limit_enabled: false, speed_limit_kbps: 2048, minimize_to_tray: true, autostart: false, show_mini_window: true, clipboard_monitor: true, game_mode: false, group_by: "date",
    ask_video_options: true, always_best: false, remember_choices: true, last: { quality: "1080", video_container: "mp4", audio_container: "mp3", folder: "" },
    site_profiles: [{ label: "YouTube", match: "youtube.com, youtu.be", quality: "1080", container: "mp4", category: "", enabled: true }],
    cookies_browser: "none", cookies_file: "", timestamp_mode: "download", prefix_datetime: false, server_port: 47321, token: "x8Kq2-demo-token", confirm_browser_downloads: false,
    schedule_enabled: false, schedule_start: "02:00", schedule_stop: "07:00", schedule_days: [0, 1, 2, 3, 4, 5, 6], on_queue_done: "nothing", engine_auto_update: true, extension_paired: true,
    social_image_button: true, social_folders: true, social_skip_dupes: true, social_captions: true, social_shortcut: true };
  const step = () => {
    for (const it of items) {
      if (it.status !== "downloading") { it.speed = 0; it.eta = null; continue; }
      const sp = it.kind === "video" ? 12.6e6 + Math.random() * 1e6 : 5.8e6 + Math.random() * 6e5;
      it.speed = sp; it.downloaded = Math.min(it.total, it.downloaded + sp / 2);
      it.progress = it.downloaded / it.total; it.eta = (it.total - it.downloaded) / sp;
      if (it.kind === "http") { segs.forEach((s) => (s.done = Math.min(1, s.done + 0.002))); it.segments = segs; }
    }
    items.forEach((it) => (it.progress = it.status === "completed" ? 1 : it.total ? it.downloaded / it.total : 0));
  };
  const label = { queued: "Na fila", downloading: "Baixando", paused: "Pausado", completed: "Concluído", error: "Erro", scheduled: "Agendado" };
  const ok = (v) => Promise.resolve(v);
  window.VortexMock = {
    info: () => ok({ version: "1.8.1", ytdlp: "2026.11.23", ffmpeg: true, deno: true, categories: ["Vídeos", "Músicas", "Imagens", "Documentos", "Compactados", "Programas", "Privado", "Outros"], firstRun: location.search.includes("setup") }),
    state: (last) => { step(); const act = items.filter((i) => i.status === "downloading"); return ok({ items: items.map((i) => ({ ...i, statusLabel: label[i.status] })), events: events.filter((e) => e.id > last),
      stats: { speed: act.reduce((a, b) => a + b.speed, 0), active: act.length, queued: items.filter((i) => ["queued", "paused"].includes(i.status)).length, completed: items.filter((i) => i.status === "completed").length },
      limit: { enabled: settings.speed_limit_enabled, kbps: settings.speed_limit_kbps }, game: false, schedule: { enabled: false, inside: true }, folder: settings.download_dir, engine: { active: "2026.11.23" } }); },
    browsers_list: () => ok({ browsers: [
      { key: "chrome", name: "Google Chrome", family: "chromium", found: true, paired: true },
      { key: "edge", name: "Microsoft Edge", family: "chromium", found: true, profiles: [
        { id: "Profile 1", name: "Pessoal", args: ["--profile-directory=Profile 1"], open: true, last: true, ext: "disabled" } ] },
      { key: "opera", name: "Opera", family: "chromium", found: true, profiles: [
        { id: "", name: "Perfil principal", args: [], open: null, last: true, ext: "installed" },
        { id: "31303036305F31", name: "Trabalho", args: ["--side-profile-name=31303036305F31"], open: null, ext: "" },
        { id: "32303036305F32", name: "Compras", args: ["--side-profile-name=32303036305F32"], open: null, ext: "old" } ] },
      { key: "firefox", name: "Mozilla Firefox", family: "firefox", found: true, auto: false },
      { key: "tor", name: "Tor Browser", family: "tor", found: true, auto: true, running: true } ],
      manual: { chromium: "C:\\Program Files\\Vortex\\extension", firefox: "C:\\Program Files\\Vortex\\extension-firefox", xpi: "C:\\Program Files\\Vortex\\extension-firefox.xpi", xpi_tor: "C:\\Program Files\\Vortex\\extension-tor.xpi" } }),
    browsers_install: (k) => ok(k === "tor" ? { ok: false, code: "running", error: "Feche o Tor Browser e clique em Instalar de novo." } : { ok: true, path: "C:\\Program Files\\Vortex\\extension" }),
    browsers_done: () => ok(true),
    changelog: () => fetch("../../CHANGELOG.md").then((r) => r.text()).catch(() => "").then((t) => { const out = []; let cur = null;
      for (const l of t.split("\n")) { if (l.startsWith("## ")) { const [v, d] = l.slice(3).split("—"); cur = { version: v.trim(), date: (d || "").trim(), notes: "" }; out.push(cur); } else if (cur) cur.notes += l + "\n"; }
      return out; }),
    update_check: () => ok({ ok: true, newer: false, latest: "1.0.0" }), open_releases: () => ok(true),
    telegram_status: () => ok(window.__tg || (window.__tg = { available: true, configured: false, logged: false, me: {}, apiId: "", appsUrl: "https://my.telegram.org/apps", login: {} })),
    telegram_credentials: (id, h) => { window.__tg.configured = true; window.__tg.apiId = id; return ok({ ok: true }); },
    telegram_login_qr: () => { window.__tg.login = { state: "qr", qr: "" }; return ok({ ok: true }); },
    telegram_login_phone: () => { window.__tg.login = { state: "code" }; return ok({ ok: true }); },
    telegram_login_code: () => { window.__tg.login = {}; window.__tg.logged = true; window.__tg.me = { name: "Conta de teste", username: "teste" }; return ok({ ok: true }); },
    telegram_login_password: () => ok({ ok: true }), telegram_login_cancel: () => { window.__tg.login = {}; return ok({ ok: true }); },
    telegram_logout: () => { window.__tg.logged = false; return ok({ ok: true }); }, telegram_open_apps: () => ok(true),
    browsers_pick_tor: () => ok({ ok: false }), open_path: () => ok(true),
    settings_get: () => ok(JSON.parse(JSON.stringify(settings))),
    set_fullscreen: (on) => ok(!!on),
    settings_save: (v) => { Object.assign(settings, v); return ok(true); },
    audio_peaks: () => ok({ rate: 20, v: Array.from({ length: 400 }, (_, i) => { const t = i / 20; return +((0.25 + 0.75 * Math.abs(Math.sin(Math.PI * 2 * t)) ** 6) * (t > 8 ? 1 : 0.45)).toFixed(3); }) }),
    theme_apply: (c) => { settings.theme_color = c; (window.__calls = window.__calls || []).push(["theme_apply", c]); return ok(c); },
    probe: (url) => new Promise((res) => setTimeout(() => {
      if (url.includes("playlist")) return res({ ok: true, kind: "playlist", title: "Curso completo de fotografia", site: "Youtube", uploader: "Escola Foto", count: 6, source: url, page: url, choice: { quality: "1080", container: "mp4", category: "", always_best: false },
        entries: Array.from({ length: 6 }, (_, i) => ({ url: url + i, title: `Aula ${i + 1} — ${["Luz", "Composição", "Retrato", "Paisagem", "Noturna", "Edição"][i]}`, duration: 600 + i * 95, thumbnail: thumb(i * 50) })) });
      if (/\.(zip|pdf|exe|iso)$/.test(url)) return res({ ok: true, kind: "file", url, title: url.split("/").pop(), size: 48e6, category: "Compactados", site: "exemplo.com" });
      if (url.includes("erro")) return res({ ok: false, code: "login", error: "O site pede login para este conteúdo." });
      const vimeo = /vimeo/.test(url);
      res({ ok: true, kind: "video", url, source: url, page: url, title: vimeo ? "Curta-metragem de exemplo" : "Documentário — A história da internet", thumbnail: thumb(vimeo ? 330 : 355), site: vimeo ? "Vimeo" : "Youtube", uploader: "Canal Ciência", duration: 2883,
        qualities: [{ id: "best", label: "Melhor disponível", height: 2160, size: 4.1e9 }, { id: "2160", label: "2160p", height: 2160, size: 4.1e9 }, { id: "1080", label: "1080p", height: 1080, size: 1.4e9 }, { id: "720", label: "720p", height: 720, size: 690e6 }, { id: "480", label: "480p", height: 480, size: 310e6 }, { id: "audio", label: "Somente áudio", size: 46e6 }],
        choice: vimeo ? { quality: "best", container: "mp4", category: "Vídeos", profile: "Vimeo", always_best: false } : { quality: "1080", container: "mp4", category: "", always_best: false } });
    }, 700)),
    add: (d) => { const it = mk({ name: d.meta?.title || d.url.split("/").pop(), url: d.url, kind: d.mode === "http" ? "http" : "video", status: d.startNow ? "downloading" : "queued", total: 1.4e9, downloaded: 0, category: d.category || "Vídeos", site: "youtube.com", thumbnail: d.meta?.thumbnail || "", created: Date.now() / 1000, quality: d.quality, container: d.container });
      items.push(it); return ok({ id: it.id }); },
    start: (ids) => { ids.forEach((id) => { const it = items.find((i) => i.id === id); if (it) { it.status = "downloading"; it.error = ""; it.errorCode = ""; } }); return ok(true); },
    pause: (ids) => { ids.forEach((id) => { const it = items.find((i) => i.id === id); if (it && ["downloading", "queued", "scheduled"].includes(it.status)) it.status = "paused"; }); return ok(true); },
    pause_all: () => { items.forEach((i) => ["downloading", "queued", "scheduled"].includes(i.status) && (i.status = "paused")); return ok(true); },
    start_all: () => { items.forEach((i) => ["paused", "error"].includes(i.status) && (i.status = "queued")); return ok(true); },
    remove: (ids) => { ids.forEach((id) => { const k = items.findIndex((i) => i.id === id); if (k >= 0) items.splice(k, 1); }); return ok(true); },
    restart: () => ok(true), clear_completed: () => { for (let k = items.length - 1; k >= 0; k--) if (items[k].status === "completed") items.splice(k, 1); return ok(true); },
    move_before: (id, target) => { const a = items.findIndex((i) => i.id === id); const [it] = items.splice(a, 1); const b = target ? items.findIndex((i) => i.id === target) : items.length; items.splice(b, 0, it); return ok(true); },
    refresh_link: () => ok("https://exemplo.com"), retry_as: () => ok(true), open_file: () => ok(true), open_folder: () => ok(true), open_url: () => ok(true), open_downloads: () => ok(true),
    toggle_limit: () => { settings.speed_limit_enabled = !settings.speed_limit_enabled; return ok(true); },
    pick_folder: () => ok("E:\\Filmes"), pick_file: () => ok(""), pair_answer: () => { push("paired", {}); return ok(true); },
    // mover: a pasta escolhida no teste vem de window.__movePick ("" = cancelou)
    move_items: (ids) => {
      const folder = window.__movePick ?? "E:\\Filmes"; if (!folder) return ok({ ok: false, cancelled: true });
      let moved = 0, retarget = 0;
      for (const it of items.filter((i) => ids.includes(i.id))) {
        if (it.status !== "completed") { retarget++; continue; }
        const name = (it.path || it.name).split(/[\\/]/).pop(); it.path = `${folder}\\${name}`; moved++;
      }
      window.__moveCalls = (window.__moveCalls || []).concat([{ ids, folder }]);
      return ok({ ok: true, moved, retarget, failed: [], folder });
    },
    download_dir_plan: (old, nw) => ok({ count: items.filter((i) => i.status === "completed" && (i.path || "").startsWith(old)).length, size: 7.2e6 }),
    download_dir_move: (old, nw) => {
      let moved = 0; for (const i of items) if (i.status === "completed" && (i.path || "").startsWith(old)) { i.path = nw + i.path.slice(old.length); moved++; }
      window.__rootMoves = (window.__rootMoves || []).concat([{ old, nw }]);
      return ok({ ok: true, moved, failed: [], folder: nw });
    },
    extension_setup: () => ok({ browser: "Chrome", path: "C:\\Program Files\\Vortex\\extension" }), engine_check: () => ok({ active: "2026.11.23" }),
    set_focus: () => ok(true), first_run_done: () => ok(true), copy_text: () => ok(true),
    _push: push,
  };
})();
