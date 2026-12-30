/* Editor de vídeo (laboratório) · tela. Regras em editor-core.js. Nada é enviado: arquivo, edição e exportação ficam no aparelho. */
(function () {
  "use strict";
  const C = window.EditorVideoCore, $ = (id) => document.getElementById(id), QUADRO = 1 / 30, YT = "https://www.youtube-nocookie.com";
  const CORES = ["#ff2d2d", "#ffd400", "#19c37d", "#2f6bff", "#ffffff", "#111111"];
  const S = { fonte: null, ed: C.vazio(), sel: null, marca: null, ferr: "mover", cor: CORES[0], esp: 5, desfeitos: [], feitos: [], tocando: false, antes: 0, parado: null, ate: null, rasc: null, exportando: null, geracao: 0 };
  const dur = () => S.fonte ? S.fonte.dur : 0, agora = () => S.parado ? S.parado.t : S.fonte ? S.fonte.tempo() : 0;
  const el = (tag, props, ...f) => { const e = Object.assign(document.createElement(tag), props); e.append(...f); return e; };

  let tAviso; function avisar(txt, fica) { $("aviso").hidden = !txt; $("aviso").firstElementChild.textContent = txt || ""; clearTimeout(tAviso); if (txt && !fica) tAviso = setTimeout(() => avisar(""), 9000); }

  // ---------- fontes ----------
  const evento = (alvo, ok, ms) => new Promise((sim, nao) => {
    const fim = (f) => () => { clearTimeout(t); alvo.removeEventListener(ok, a); alvo.removeEventListener("error", b); f(); };
    const a = fim(sim), b = fim(() => nao(new Error("erro"))), t = setTimeout(fim(() => nao(new Error("demorou"))), ms || 20000);
    alvo.addEventListener(ok, a); alvo.addEventListener("error", b);
  });
  // O navegador pode avisar "seeked" antes de o quadro novo estar pronto para copiar: espera também o quadro (até 300 ms, para quando ele não muda).
  async function posicionar(v, t) {
    const quadro = v.requestVideoFrameCallback ? new Promise((r) => v.requestVideoFrameCallback(r)) : new Promise((r) => setTimeout(r, 120)), e = evento(v, "seeked");
    v.currentTime = t; await e; await Promise.race([quadro, new Promise((r) => setTimeout(r, 300))]);
  }
  async function carregarVideo(url, cors) {
    const v = document.createElement("video"); v.playsInline = true; v.preload = "auto"; if (cors) v.crossOrigin = "anonymous"; v.src = url;
    if (v.readyState < 2) await evento(v, "loadeddata");
    if (!Number.isFinite(v.duration)) { v.currentTime = 1e7; await evento(v, "seeked"); if (!Number.isFinite(v.duration)) throw new Error("sem duração"); v.currentTime = 0; await evento(v, "seeked"); }   // WebM gravado pelo navegador
    if (!v.videoWidth) throw new Error("sem imagem");
    return v;
  }
  function fonteVideo(v, info) {
    return { ...info, v, dur: v.duration, larg: v.videoWidth, alt: v.videoHeight, no: v, tempo: () => v.currentTime, ir: (t) => { v.currentTime = t; }, tocar: () => v.play(), parar: () => v.pause(),
      acabou: () => v.ended, vel: (x) => { v.playbackRate = x; }, vol: (x) => { v.volume = x; }, fechar: () => { v.pause(); v.removeAttribute("src"); v.load(); v.remove(); if (info.blob) URL.revokeObjectURL(info.src); } };
  }
  // YouTube: o player oficial toca; o navegador não deixa ler os pixels, então não há imagem nem vídeo exportado.
  function fonteYouTube(id, url) {
    const f = document.createElement("iframe"); f.allow = "autoplay; encrypted-media"; f.title = "Vídeo do YouTube"; f.referrerPolicy = "strict-origin-when-cross-origin";
    const org = /^https?:$/.test(location.protocol) ? "&origin=" + encodeURIComponent(location.origin) : "";
    f.src = `${YT}/embed/${id}?enablejsapi=1&controls=0&disablekb=1&rel=0&playsinline=1${org}`;
    const e = { t: 0, em: performance.now(), dur: 0, estado: -1, vel: 1 }; let pronto, falhou; const espera = new Promise((a, b) => { pronto = a; falhou = b; });
    const falar = (o) => f.contentWindow && f.contentWindow.postMessage(JSON.stringify(o), YT), cmd = (func, ...args) => falar({ event: "command", func, args });
    const ouvir = (m) => {
      if (m.origin !== YT || m.source !== f.contentWindow) return; let d; try { d = typeof m.data === "string" ? JSON.parse(m.data) : m.data; } catch { return; }
      if (d.event === "onError") return falhou(new Error("youtube")); const i = d.info; if (!i || typeof i !== "object") return;
      if (Number.isFinite(i.currentTime)) { e.t = i.currentTime; e.em = performance.now(); } if (Number.isFinite(i.playerState)) { if (e.estado === 1 && i.playerState !== 1 && !Number.isFinite(i.currentTime)) e.t = tempo(); e.estado = i.playerState; e.em = performance.now(); }
      if (i.duration > 0) { e.dur = i.duration; pronto(); }
    };
    const tempo = () => e.estado === 1 ? Math.min(e.dur || 1e9, e.t + Math.min(1, (performance.now() - e.em) / 1000) * e.vel) : e.t;
    window.addEventListener("message", ouvir); const iv = setInterval(() => falar({ event: "listening", id: 1, channel: "widget" }), 300);
    const prazo = setTimeout(() => falhou(new Error("youtube")), 20000), limpa = () => { clearInterval(iv); clearTimeout(prazo); };
    const fonte = { tipo: "youtube", nome: "YouTube " + id, url, chave: "yt:" + id, no: f, larg: 1280, alt: 720, pixels: false, tempo, ir: (t) => { e.t = t; e.em = performance.now(); cmd("seekTo", t, true); }, tocar: () => cmd("playVideo"), parar: () => { e.t = tempo(); e.estado = 2; cmd("pauseVideo"); },
      acabou: () => e.estado === 0, vel: (x) => { e.vel = x; cmd("setPlaybackRate", x); }, vol: (x) => cmd("setVolume", Math.round(x * 100)), fechar: () => { limpa(); window.removeEventListener("message", ouvir); f.remove(); } };
    fonte.espera = espera.then(() => { limpa(); fonte.dur = e.dur; return fonte; }, (x) => { fonte.fechar(); throw x; }); return fonte;
  }

  async function abrirArquivo(arq) {
    const g = ++S.geracao, src = URL.createObjectURL(arq); avisar("Abrindo o vídeo…", true);
    try { const v = await carregarVideo(src, false); if (g !== S.geracao) return URL.revokeObjectURL(src); usar(fonteVideo(v, { tipo: "arquivo", nome: arq.name, src, blob: true, pixels: true, chave: `arq:${arq.name}:${arq.size}` })); }
    catch { URL.revokeObjectURL(src); if (g === S.geracao) avisar("Este navegador não conseguiu abrir o vídeo. Tente um arquivo MP4 (H.264) ou WebM.", true); }
  }
  async function abrirLink(txt) {
    const l = C.interpretarLink(txt); if (l.erro) return avisar(l.erro, true);
    const g = ++S.geracao; avisar("Abrindo o link…", true);
    if (l.tipo === "youtube") {
      const f = fonteYouTube(l.id, l.url); $("fonte").append(f.no); f.no.style.visibility = "hidden";   // só carrega dentro da página
      try { await f.espera; if (g !== S.geracao) return f.fechar(); f.no.style.visibility = ""; usar(f); } catch { if (g === S.geracao) avisar("O YouTube não liberou este vídeo aqui (vídeo privado, incorporação bloqueada ou sem internet).", true); }
      return;
    }
    let v = null, pixels = true;
    try { v = await carregarVideo(l.url, true); } catch { pixels = false; try { v = await carregarVideo(l.url, false); } catch { /* sem vídeo */ } }
    if (g !== S.geracao) return; if (!v) return avisar("O link não abriu como vídeo. Ele precisa apontar direto para o arquivo (.mp4 ou .webm). Se não der, baixe o vídeo e use \"Abrir arquivo\".", true);
    usar(fonteVideo(v, { tipo: "link", nome: decodeURIComponent(new URL(l.url).pathname.split("/").pop() || "video").slice(0, 200), url: l.url, src: l.url, pixels, chave: "link:" + l.url }));
  }
  function usar(f) {
    if (S.fonte) S.fonte.fechar();
    Object.assign(S, { fonte: f, ed: C.vazio(), marca: null, feitos: [], desfeitos: [], tocando: false, antes: 0, parado: null, ate: null, rasc: null, sel: { ini: 0, fim: f.dur } });
    if (f.no.parentNode !== $("fonte")) $("fonte").append(f.no); $("vazio").hidden = true; $("quadro").hidden = false; f.vol(+$("vol").value); f.vel(+$("vel").value); $("zoom").value = 1;
    let guardado = null; try { guardado = localStorage.getItem("sol-editor-video:" + f.chave); } catch { /* sem armazenamento */ }
    if (guardado) try { S.ed = C.limpar(JSON.parse(guardado), f.dur); } catch { /* rascunho ruim: começa vazio */ }
    avisar(guardado ? "Sua edição anterior deste vídeo foi recuperada." : f.pixels ? "" : porQueNao(), !f.pixels); medir(); tudo(); miniaturas();
  }
  const porQueNao = () => S.fonte.tipo === "youtube" ? "Vídeo do YouTube: dá para tocar, cortar, congelar e marcar, e salvar o projeto. Exportar vídeo ou imagem não: o YouTube não entrega a imagem ao editor. Para exportar, abra o arquivo do vídeo."
    : "O site deste link deixa tocar, mas não deixa copiar a imagem. Para exportar, baixe o vídeo e use \"Abrir arquivo\".";

  // ---------- edição, desfazer e rascunho ----------
  let tGuarda;
  function guardar() { if (!S.fonte) return; const k = "sol-editor-video:" + S.fonte.chave, v = JSON.stringify(S.ed), vazia = !Object.values(S.ed).some((l) => l.length); clearTimeout(tGuarda); tGuarda = setTimeout(() => { try { vazia ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { avisar("O rascunho não coube no navegador. Use \"Salvar projeto\"."); } }, 200); }
  function mudar(ed, junta) { if (!(junta && S.junta === junta)) S.feitos.push(S.ed); S.junta = junta || null; if (S.feitos.length > 100) S.feitos.shift(); S.desfeitos = []; S.ed = ed; guardar(); tudo(); }
  function voltar(de, para) { if (!de.length) return; para.push(S.ed); S.ed = de.pop(); S.junta = null; if (!S.ed.marcas.some((m) => m.id === S.marca)) S.marca = null; guardar(); tudo(); }
  const trocar = (lista, id, novo) => S.ed[lista].map((x) => x.id === id ? { ...x, ...novo } : x);
  const tirar = (lista, id) => mudar({ ...S.ed, [lista]: S.ed[lista].filter((x) => x.id !== id) });
  const marcaSel = () => S.ed.marcas.find((m) => m.id === S.marca) || null;
  const mudarMarca = (novo, junta) => S.marca && mudar({ ...S.ed, marcas: trocar("marcas", S.marca, novo) }, junta && junta + S.marca);

  // ---------- reprodução ----------
  function ir(t) { if (!S.fonte) return; S.parado = null; t = C.lim(t, 0, dur()); S.fonte.ir(t); S.antes = t; pintar(); }
  function tocar(ate) {
    if (!S.fonte || S.exportando) return; let t = agora(); S.ate = ate ?? null;
    if (S.fonte.acabou() || t >= dur() - 0.03) { t = 0; }
    if ($("previa").checked) { const c = C.corteEm(S.ed, t); if (c) t = c.fim < dur() - 1e-3 ? c.fim : (C.mantidos(S.ed.cortes, 0, dur())[0] || { ini: 0 }).ini; }
    if (Math.abs(t - S.fonte.tempo()) > 1e-3) S.fonte.ir(t); S.parado = null; S.antes = t - 0.001; S.tocando = true; tocarFonte(); botaoTocar();
  }
  function tocarFonte() { const p = S.fonte.tocar(); if (p) p.catch((e) => { if (e.name !== "AbortError") { parar(); avisar("O navegador não deixou tocar. Toque em Reproduzir de novo."); } }); }
  function parar() { S.tocando = false; if (S.fonte) S.fonte.parar(); S.antes = agora(); botaoTocar(); pintar(); }
  const botaoTocar = () => { $("btTocar").textContent = S.tocando ? "Pausar" : "Reproduzir"; };
  function passo() {
    requestAnimationFrame(passo); if (!S.fonte || !S.tocando) return;
    if (S.parado) { if (performance.now() < S.parado.ate) return; const t = S.parado.t; S.parado = null; if (S.ate !== null && t >= S.ate - 0.01 || t >= dur() - 0.03) return parar(); S.antes = t; tocarFonte(); return; }
    const t = S.fonte.tempo(), com = $("previa").checked, r = com ? C.avaliar(S.ed, S.antes, t, dur()) : { acao: "seguir" };
    if (r.acao === "congelar" && (S.ate === null || r.t <= S.ate + 0.01)) { S.fonte.parar(); S.fonte.ir(r.t); S.parado = { t: r.t, ate: performance.now() + r.dur * 1000 / +$("vel").value }; S.antes = r.t; }
    else if (r.acao === "pular" && (S.ate === null || r.t < S.ate)) { S.fonte.ir(r.t); S.antes = r.t - 0.001; }
    else if (r.acao === "fim" || S.ate !== null && t >= S.ate || S.fonte.acabou() || r.acao === "pular") { const f = r.acao === "fim" || r.acao === "pular" ? r.t : S.ate !== null && t >= S.ate ? S.ate : dur(); parar(); if (r.acao !== "pular") ir(f); else ir(S.ate); return; }
    else S.antes = Math.max(S.antes, t);
    pintar();
  }

  // ---------- desenho sobre o vídeo ----------
  const tinta = $("tinta"), g = tinta.getContext("2d");
  function medir() {
    if (!S.fonte) return; const p = $("palco").getBoundingClientRect(), k = Math.min(p.width / S.fonte.larg, p.height / S.fonte.alt), w = Math.floor(S.fonte.larg * k), h = Math.floor(S.fonte.alt * k), d = window.devicePixelRatio || 1;
    $("quadro").style.width = w + "px"; $("quadro").style.height = h + "px"; tinta.width = w * d; tinta.height = h * d; pintar();
  }
  function pintar() {
    if (!S.fonte) return; const t = agora(), W = tinta.width, H = tinta.height; g.clearRect(0, 0, W, H); C.desenhar(g, S.ed.marcas.filter((m) => !S.rasc || m.id !== S.rasc.id), W, H, t); if (S.rasc) C.desenharMarca(g, S.rasc, W, H);
    const m = S.rasc && S.rasc.id === S.marca ? S.rasc : marcaSel();
    if (m && C.ativa(m, t) && !S.tocando) { const d = window.devicePixelRatio || 1, c = C.caixa(m, W, H); g.save(); g.setLineDash([6 * d, 4 * d]); g.lineWidth = 1.5 * d; g.strokeStyle = "#2f6bff"; g.strokeRect(c.x - 6 * d, c.y - 6 * d, c.w + 12 * d, c.h + 12 * d); g.setLineDash([]); if (alcas(m)) for (const [x, y] of m.pts) { g.beginPath(); g.arc(x * W, y * H, 6 * d, 0, 7); g.fillStyle = "#fff"; g.fill(); g.stroke(); } g.restore(); }
    const cong = S.ed.congelados.find((c) => Math.abs(c.t - t) < C.EPS), corte = C.corteEm(S.ed, t);
    $("selo").hidden = !cong && !corte; $("selo").textContent = corte ? "Cortado: não entra no vídeo final" : cong ? "Imagem congelada" : "";
    $("tempo").textContent = C.relogio(t) + " / " + C.relogio(dur()); $("cursor").style.left = dur() ? t / dur() * 100 + "%" : 0;
    if (S.tocando) { const r = $("rolo"), x = t / dur() * $("tl").offsetWidth; if (r.scrollWidth > r.clientWidth + 2 && (x < r.scrollLeft || x > r.scrollLeft + r.clientWidth - 30)) r.scrollLeft = x - 40; }
  }
  const alcas = (m) => ["linha", "seta", "ret", "elipse"].includes(m.tipo);
  const ponto = (e) => { const r = tinta.getBoundingClientRect(); return [C.lim((e.clientX - r.left) / r.width, 0, 1), C.lim((e.clientY - r.top) / r.height, 0, 1)]; };
  let gesto = null, temCaneta = false;
  tinta.addEventListener("pointerdown", (e) => {
    if (!S.fonte || gesto || e.button > 0) return; if (e.pointerType === "pen") temCaneta = true; else if (e.pointerType === "touch" && temCaneta && S.ferr !== "mover") return;   // palma apoiada não risca
    if (S.tocando) parar(); const p = ponto(e), t = agora(), r = tinta.getBoundingClientRect(), folga = e.pointerType === "touch" ? 18 : 8; e.preventDefault(); if (document.activeElement) document.activeElement.blur();
    if (S.ferr === "mover") {
      const s = marcaSel(); let alca = -1; if (s && C.ativa(s, t) && alcas(s)) alca = s.pts.findIndex(([x, y]) => Math.hypot((x - p[0]) * r.width, (y - p[1]) * r.height) <= folga + 4);
      const m = alca >= 0 ? s : C.acharMarca(S.ed.marcas, t, p[0] * r.width, p[1] * r.height, r.width, r.height, folga); S.marca = m ? m.id : null; if (m) gesto = { id: e.pointerId, tipo: alca >= 0 ? "alca" : "mover", alca, p, m }; tudo();
    } else {
      const cong = S.ed.congelados.find((c) => Math.abs(c.t - t) < C.EPS), base = { id: C.novoId("m"), tipo: S.ferr, cor: S.cor, esp: S.esp, ini: cong ? cong.t : t, fim: cong ? cong.t : Math.min(dur(), t + 3) };
      if (S.ferr === "texto") { S.marca = base.id; mudar({ ...S.ed, marcas: [...S.ed.marcas, { ...base, texto: "Texto", pts: [p] }] }, "texto" + base.id); ferramenta("mover"); setTimeout(() => { $("texto").focus(); $("texto").select(); }, 0); return; }
      S.marca = null; S.rasc = { ...base, pts: alcas(base) ? [p, p] : [p] }; gesto = { id: e.pointerId, tipo: "novo", p }; painel();
    }
    if (gesto) try { tinta.setPointerCapture(e.pointerId); } catch { /* ponteiro já solto */ }
  });
  tinta.addEventListener("pointermove", (e) => {
    if (!gesto || e.pointerId !== gesto.id) return; const p = ponto(e);
    if (gesto.tipo === "mover") S.rasc = C.mover(gesto.m, p[0] - gesto.p[0], p[1] - gesto.p[1]);
    else if (gesto.tipo === "alca") S.rasc = { ...gesto.m, pts: gesto.m.pts.map((q, i) => i === gesto.alca ? p : q) };
    else if (alcas(S.rasc)) S.rasc.pts = [S.rasc.pts[0], p];
    else if (S.rasc.pts.length < C.LIMITES.pontos) for (const c of e.getCoalescedEvents && e.getCoalescedEvents().length ? e.getCoalescedEvents() : [e]) S.rasc.pts.push(ponto(c));
    pintar();
  });
  function soltar(e) {
    if (!gesto || e.pointerId !== gesto.id) return; const r = S.rasc, novo = gesto.tipo === "novo", b = tinta.getBoundingClientRect(); gesto = null; S.rasc = null; if (!r) return;
    if (e.type === "pointercancel" || novo && alcas(r) && Math.hypot((r.pts[1][0] - r.pts[0][0]) * b.width, (r.pts[1][1] - r.pts[0][1]) * b.height) < 4) return pintar();
    r.pts = r.pts.slice(0, C.LIMITES.pontos); if (novo) S.marca = r.id; mudar({ ...S.ed, marcas: novo ? [...S.ed.marcas, r] : trocar("marcas", r.id, r) });
  }
  tinta.addEventListener("pointerup", soltar); tinta.addEventListener("pointercancel", soltar);
  function ferramenta(f) { S.ferr = f; for (const b of $("ferramentas").children) { b.classList.toggle("on", b.dataset.f === f); b.setAttribute("aria-pressed", b.dataset.f === f); } tinta.style.cursor = f === "mover" ? "default" : "crosshair"; }

  // ---------- linha do tempo ----------
  const pct = (t) => t / dur() * 100 + "%";
  function regua() {
    $("tl").style.width = +$("zoom").value * 100 + "%"; $("regua").replaceChildren(); if (!S.fonte) return; const w = $("tl").offsetWidth, px = w / dur(), p = [0.1, 0.2, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 1800, 3600].find((x) => x * px >= 64) || 7200;
    for (let i = 0; i * p < dur() && i < 2000; i++) $("regua").append(el("span", { style: "left:" + pct(i * p), textContent: C.relogio(i * p).replace(/,0$/, "") }));
  }
  function linhaDoTempo() {
    if (!S.fonte) return; const s = S.sel; $("sel").style.left = pct(s.ini); $("sel").style.width = pct(s.fim - s.ini); if (document.activeElement !== $("sIni")) $("sIni").value = C.relogio(s.ini); if (document.activeElement !== $("sFim")) $("sFim").value = C.relogio(s.fim);
    $("cortes").replaceChildren(...S.ed.cortes.map((c) => el("button", { style: `left:${pct(c.ini)};width:${pct(c.fim - c.ini)}`, title: `Cortado de ${C.relogio(c.ini)} a ${C.relogio(c.fim)}. Toque para trazer de volta.`, textContent: "voltar", onpointerdown: (e) => e.stopPropagation(), onclick: () => tirar("cortes", c.id) })));
    $("pinos").replaceChildren(...S.ed.congelados.map((c) => el("button", { style: "left:" + pct(c.t), title: "Ir para a imagem congelada", textContent: c.dur.toLocaleString("pt-BR") + " s", onclick: () => { parar(); ir(c.t); } })));
    const fim = []; $("barras").replaceChildren(...S.ed.marcas.map((m) => { let l = fim.findIndex((f) => f <= m.ini); if (l < 0) l = fim.length; fim[l] = Math.max(m.fim, m.ini + 8 / $("tl").offsetWidth * dur()); return el("button", { className: m.id === S.marca ? "on" : "", style: `left:${pct(m.ini)};width:${pct(m.fim - m.ini)};top:${2 + l * 13}px;background:${m.cor};box-shadow:0 0 0 1px #0004`, title: `${NOMES[m.tipo]}: ${C.relogio(m.ini)} a ${C.relogio(m.fim)}`, onclick: () => { parar(); S.marca = m.id; ferramenta("mover"); if (!C.ativa(m, agora())) ir(m.ini); tudo(); } }); }));
  }
  const NOMES = { livre: "Desenho", realce: "Realce", linha: "Linha", seta: "Seta", ret: "Retângulo", elipse: "Elipse", texto: "Texto" };
  const tempoEm = (e) => { const r = $("tl").getBoundingClientRect(); return C.lim((e.clientX - r.left) / r.width, 0, 1) * dur(); };
  function selecionar(ini, fim) { S.sel = { ini: C.lim(ini, 0, dur() - C.MIN), fim: C.lim(fim, C.MIN, dur()) }; if (S.sel.fim - S.sel.ini < C.MIN) S.sel.fim = S.sel.ini + C.MIN; linhaDoTempo(); }
  function arrastar(alvo, mover) { alvo.addEventListener("pointerdown", (e) => { if (!S.fonte || e.button > 0) return; e.stopPropagation(); e.preventDefault(); alvo.setPointerCapture(e.pointerId); const mv = (x) => x.pointerId === e.pointerId && mover(tempoEm(x)), up = (x) => { if (x.pointerId !== e.pointerId) return; alvo.removeEventListener("pointermove", mv); alvo.removeEventListener("pointerup", up); alvo.removeEventListener("pointercancel", up); }; alvo.addEventListener("pointermove", mv); alvo.addEventListener("pointerup", up); alvo.addEventListener("pointercancel", up); mover(tempoEm(e)); }); }
  const irArrastando = (t) => { if (S.tocando) parar(); ir(t); }; arrastar($("regua"), irArrastando); arrastar($("faixa"), irArrastando);
  arrastar($("sel").children[0], (t) => { t = Math.min(t, S.sel.fim - C.MIN); selecionar(t, S.sel.fim); irArrastando(S.sel.ini); }); arrastar($("sel").children[1], (t) => { t = Math.max(t, S.sel.ini + C.MIN); selecionar(S.sel.ini, t); irArrastando(S.sel.fim); });
  async function miniaturas() {
    $("minis").replaceChildren(); const f = S.fonte; if (!f.pixels) return; let v; try { v = await carregarVideo(f.src, f.tipo === "link"); } catch { return; }
    v.muted = true; for (let i = 0; i < 14 && S.fonte === f; i++) { try { await posicionar(v, (i + 0.5) / 14 * f.dur); } catch { break; } if (S.fonte !== f) break; const c = el("canvas", { width: 96, height: Math.round(96 * f.alt / f.larg) }); c.getContext("2d").drawImage(v, 0, 0, c.width, c.height); $("minis").append(c); }
    v.removeAttribute("src"); v.load();
  }

  // ---------- painéis ----------
  function campoTempo(inp, aplicar) { inp.addEventListener("change", () => { const t = C.lerTempo(inp.value); if (t === null) avisar("Use o tempo como 1:02,5"); else aplicar(C.lim(t, 0, dur())); inp.blur(); tudo(); }); inp.addEventListener("keydown", (e) => { if (e.key === "Enter") inp.blur(); }); }
  function painel() {
    const m = marcaSel(), cor = m ? m.cor : S.cor; $("pMarca").hidden = !m; $("semMarca").hidden = !!m; for (const b of $("cores").children) b.classList.toggle("on", b.dataset.c === cor); $("esp").value = m ? m.esp : S.esp;
    if (m) { $("lTexto").hidden = m.tipo !== "texto"; if (document.activeElement !== $("texto")) $("texto").value = m.texto || ""; $("mIni").value = C.relogio(m.ini); $("mFim").value = C.relogio(m.fim); }
  }
  function listas() {
    $("trechos").replaceChildren(...S.ed.trechos.map((x) => el("li", {}, el("input", { value: x.nome, maxLength: C.LIMITES.nome, ariaLabel: "Nome do trecho", onchange: (e) => mudar({ ...S.ed, trechos: trocar("trechos", x.id, { nome: e.target.value.trim() || "Trecho" }) }) }), el("small", { textContent: C.relogio(x.ini) + "–" + C.relogio(x.fim) }), el("button", { textContent: "Tocar", onclick: () => { parar(); selecionar(x.ini, x.fim); ir(x.ini); tocar(x.fim); } }), el("button", { className: "perigo", textContent: "✕", title: "Apagar o trecho salvo", onclick: () => tirar("trechos", x.id) }))));
    $("congelados").replaceChildren(...S.ed.congelados.map((x) => { const i = el("input", { type: "number", min: 0.1, max: 60, step: 0.5, value: x.dur, ariaLabel: "Segundos congelado", onchange: () => { const n = Number(i.value); mudar({ ...S.ed, congelados: trocar("congelados", x.id, { dur: n > 0 ? C.lim(n, 0.1, C.LIMITES.congelar) : x.dur }) }); } }); return el("li", {}, i, el("small", { textContent: "s em " + C.relogio(x.t) }), el("button", { textContent: "Ir", onclick: () => { parar(); ir(x.t); } }), el("button", { className: "perigo", textContent: "✕", title: "Descongelar", onclick: () => tirar("congelados", x.id) })); }));
    $("semTrecho").hidden = !!S.ed.trechos.length; $("semCong").hidden = !!S.ed.congelados.length;
    const o = $("oque"), antes = o.value, cortado = (a, b) => " · " + C.relogio(C.duracaoRoteiro(C.roteiro(S.ed, a, b)));
    o.replaceChildren(); if (S.fonte) { o.append(el("option", { value: "tudo", textContent: "Vídeo editado inteiro" + cortado(0, dur()) }), ...S.ed.trechos.map((x) => el("option", { value: x.id, textContent: "Trecho: " + x.nome + cortado(x.ini, x.fim) }))); if ([...o.options].some((x) => x.value === antes)) o.value = antes; }
  }
  function tudo() {
    for (const b of document.querySelectorAll("[data-video]")) b.disabled = !S.fonte || "pixels" in b.dataset && !S.fonte.pixels; $("btDesfazer").disabled = !S.feitos.length; $("btRefazer").disabled = !S.desfeitos.length; $("motivo").textContent = S.fonte && !S.fonte.pixels ? porQueNao() : ""; if (!S.fonte) return;
    painel(); listas(); regua(); linhaDoTempo(); pintar();
  }

  // ---------- salvar e exportar ----------
  function baixar(blob, nome) { const a = el("a", { href: URL.createObjectURL(blob), download: nome }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }
  const dataNome = () => { const d = new Date(), z = (n) => String(n).padStart(2, "0"); return `${d.getFullYear()}${z(d.getMonth() + 1)}${z(d.getDate())}-${z(d.getHours())}${z(d.getMinutes())}`; };
  async function salvarImagem() {
    parar(); const f = S.fonte, t = agora(); try { await posicionar(f.v, t); } catch { return avisar("Não deu para gerar a imagem."); } const c = el("canvas", { width: f.larg, height: f.alt }), x = c.getContext("2d"); x.drawImage(f.v, 0, 0, c.width, c.height); C.desenhar(x, S.ed.marcas, c.width, c.height, t);
    c.toBlob((b) => b ? baixar(b, `${C.nomeArquivo(f.nome)}-${C.relogio(t).replace(/[:,]/g, "-")}.png`) : avisar("Não deu para gerar a imagem."), "image/png");
  }
  const formato = () => ["video/mp4;codecs=avc1.640028,mp4a.40.2", "video/mp4;codecs=avc1.42E01E,mp4a.40.2", "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"].find((m) => window.MediaRecorder && MediaRecorder.isTypeSupported(m));
  async function exportar() {
    parar(); const f = S.fonte, ed = S.ed, oq = $("oque").value, tr = ed.trechos.find((x) => x.id === oq), passos = C.roteiro(ed, tr ? tr.ini : 0, tr ? tr.fim : dur()), total = C.duracaoRoteiro(passos), mime = formato();
    if (!passos.length) return avisar("Tudo foi cortado: não sobrou nada para exportar."); if (!mime) return avisar("Este navegador não grava vídeo. Use o Chrome ou o Edge.");
    const X = S.exportando = { cancelar: false }, ctxA = new (window.AudioContext || window.webkitAudioContext)(); let v = null, rec = null, quadro = 0, tv = 0, erroRec = null; const partes = []; $("prog").value = 0; $("progTxt").textContent = "Preparando…"; $("dlg").showModal();
    const cv = $("saida"), k = Math.min(1, (+$("tamanho").value || Infinity) / f.alt); cv.width = Math.max(2, Math.floor(f.larg * k / 2) * 2); cv.height = Math.max(2, Math.floor(f.alt * k / 2) * 2); const x = cv.getContext("2d", { alpha: false });
    const andando = ed.marcas.filter((m) => m.fim > m.ini), pinta = (t, parado) => { x.drawImage(v, 0, 0, cv.width, cv.height); C.desenhar(x, parado ? ed.marcas : andando, cv.width, cv.height, t); }, conf = () => { if (X.cancelar) throw new Error("cancelado"); if (erroRec) throw erroRec; };
    const proximo = () => new Promise((r) => { const t = setTimeout(r, 250); requestAnimationFrame(() => { clearTimeout(t); r(); }); });
    const pausar = () => { if (rec.state === "recording") rec.pause(); }, gravar = () => { if (rec.state === "paused") rec.resume(); };
    const visivel = async (seguir) => { if (!document.hidden) return; pausar(); v.pause(); while (document.hidden) { conf(); await new Promise((r) => setTimeout(r, 200)); } if (seguir) await v.play(); gravar(); };
    const irPara = async (t) => { await posicionar(v, t); };
    const anda = (d) => { const p = Math.min(1, (quadro + d) / total); $("prog").value = p; $("progTxt").textContent = `${Math.round(p * 100)}% · ${C.relogio(quadro + d)} de ${C.relogio(total)}`; };
    try {
      await ctxA.resume(); v = await carregarVideo(f.src, f.tipo === "link"); conf(); const som = ctxA.createMediaStreamDestination(); ctxA.createMediaElementSource(v).connect(som); const mudo = ctxA.createGain(); mudo.gain.value = 0; const osc = ctxA.createOscillator(); osc.connect(mudo).connect(som); osc.start();   // silêncio contínuo: mantém o áudio andando no congelado
      await irPara(passos[0].tipo === "video" ? passos[0].de : passos[0].t); pinta(v.currentTime); const fluxo = cv.captureStream(30); for (const s of som.stream.getAudioTracks()) fluxo.addTrack(s);
      rec = new MediaRecorder(fluxo, { mimeType: mime, videoBitsPerSecond: C.lim(cv.width * cv.height * 30 * 0.12, 1.5e6, 16e6), audioBitsPerSecond: 128000 }); rec.ondataavailable = (e) => e.data.size && partes.push(e.data); rec.onerror = (e) => { erroRec = e.error || new Error("gravador"); }; const parou = new Promise((r) => { rec.onstop = r; });
      rec.start(1000); pausar();
      for (const p of passos) {
        conf(); const t0 = p.tipo === "video" ? p.de : p.t; await irPara(t0); pinta(t0, p.tipo === "parado");
        if (p.tipo === "video") {
          await v.play(); gravar(); let ult = -1, vivo = performance.now();
          for (;;) { await proximo(); conf(); if (document.hidden) { await visivel(true); vivo = performance.now(); } const t = v.currentTime; if (t >= p.ate - 0.008 || v.ended) break; if (t !== ult) { ult = t; vivo = performance.now(); } else if (performance.now() - vivo > 20000) throw new Error("travou"); pinta(t); anda(t - p.de); }
          pausar(); v.pause(); quadro += p.ate - p.de;
        } else {
          let resta = p.dur * 1000, ant = performance.now(); gravar();
          while (resta > 0) { await proximo(); conf(); if (document.hidden) { await visivel(false); ant = performance.now(); } const n = performance.now(); resta -= n - ant; ant = n; pinta(p.t, true); anda(p.dur - Math.max(0, resta) / 1000); }
          pausar(); quadro += p.dur;
        }
      }
      rec.stop(); await parou; conf(); if (!partes.length) throw new Error("vazio"); const tipo = mime.split(";")[0]; let blob = new Blob(partes, { type: tipo });
      if (tipo === "video/webm") blob = new Blob([C.duracaoWebm(new Uint8Array(await blob.arrayBuffer()), total * 1000)], { type: tipo });
      const nome = `${C.nomeArquivo(f.nome)}-${tr ? C.nomeArquivo(tr.nome) : "editado"}-${dataNome()}.${tipo.split("/")[1]}`; baixar(blob, nome); avisar(`Vídeo exportado: ${nome} (${C.relogio(total)}).`); X.blob = blob; S.ultimo = blob;
    } catch (e) { avisar(X.cancelar ? "Exportação cancelada." : "A exportação falhou e nenhum arquivo foi salvo. Tente de novo ou escolha \"Até 720p\"."); if (!X.cancelar) console.warn("exportação", e); }
    finally { if (rec && rec.state !== "inactive") rec.stop(); if (rec) rec.stream.getTracks().forEach((s) => s.stop()); if (v) { v.pause(); v.removeAttribute("src"); v.load(); } ctxA.close(); S.exportando = null; if ($("dlg").open) $("dlg").close(); }
  }
  async function abrirProjeto(arq) {
    try {
      const txt = await arq.text(), p = C.lerProjeto(txt); if (!S.fonte && (p.fonte.tipo === "youtube" || p.fonte.tipo === "link") && p.fonte.url) await abrirLink(p.fonte.url);
      if (!S.fonte) return avisar(`Abra primeiro o vídeo "${p.fonte.nome}" e depois o projeto.`, true);
      mudar(C.lerProjeto(txt, dur()).edicao); S.marca = null; tudo(); const dif = p.fonte.duracao !== null && Math.abs(p.fonte.duracao - dur()) > 0.5; avisar(dif ? `Projeto aberto, mas ele foi feito com outro vídeo ("${p.fonte.nome}"). Confira os tempos.` : "Projeto aberto.", dif);
    } catch (e) { avisar(e.message, true); }
  }

  // ---------- ligações ----------
  const ACOES = {
    inicio: () => irArrastando(0), volta5: () => irArrastando(agora() - 5), avanca5: () => irArrastando(agora() + 5), volta1: () => irArrastando(agora() - QUADRO), avanca1: () => irArrastando(agora() + QUADRO), tocar: () => S.tocando ? parar() : tocar(),
    marcarIni: () => { const t = agora(); selecionar(t, S.sel.fim > t + C.MIN ? S.sel.fim : dur()); }, marcarFim: () => { const t = agora(); selecionar(S.sel.ini < t - C.MIN ? S.sel.ini : 0, t); }, tocarSel: () => { parar(); ir(S.sel.ini); tocar(S.sel.fim); },
    retirar: () => { if (S.sel.ini <= 0 && S.sel.fim >= dur() - 1e-3) return avisar("A seleção é o vídeo inteiro. Ajuste o início e o fim antes de cortar."); parar(); mudar(C.retirar(S.ed, S.sel.ini, S.sel.fim, dur())); }, manter: () => { parar(); mudar(C.manterSo(S.ed, S.sel.ini, S.sel.fim, dur())); },
    salvar: () => mudar({ ...S.ed, trechos: [...S.ed.trechos, { id: C.novoId("t"), nome: "Trecho " + (S.ed.trechos.length + 1), ini: S.sel.ini, fim: S.sel.fim }] }),
    congelar: () => { parar(); const t = agora(); if (S.ed.congelados.some((c) => Math.abs(c.t - t) < C.EPS)) return avisar("Este quadro já está congelado."); mudar({ ...S.ed, congelados: [...S.ed.congelados, { id: C.novoId("g"), t, dur: 3 }].sort((a, b) => a.t - b.t) }); avisar("Imagem congelada por 3 s. O que você desenhar agora aparece só nela."); },
  };
  for (const b of document.querySelectorAll("[data-a]")) b.addEventListener("click", ACOES[b.dataset.a]);
  for (const b of $("ferramentas").children) b.addEventListener("click", () => ferramenta(b.dataset.f));
  $("cores").append(...CORES.map((c) => { const b = el("button", { title: "Cor " + c, style: "background:" + c, onclick: () => { S.cor = c; S.marca ? mudarMarca({ cor: c }) : painel(); } }); b.dataset.c = c; return b; }));
  $("esp").addEventListener("input", () => { S.esp = +$("esp").value; mudarMarca({ esp: S.esp }, "esp"); }); $("texto").addEventListener("input", () => mudarMarca({ texto: $("texto").value }, "texto"));
  campoTempo($("sIni"), (t) => selecionar(t, S.sel.fim)); campoTempo($("sFim"), (t) => selecionar(Math.min(S.sel.ini, t - C.MIN), t)); campoTempo($("mIni"), (t) => mudarMarca({ ini: t, fim: Math.max(t, marcaSel().fim) })); campoTempo($("mFim"), (t) => mudarMarca({ fim: t, ini: Math.min(t, marcaSel().ini) }));
  $("mComeca").onclick = () => { const t = agora(); mudarMarca({ ini: t, fim: Math.max(t, marcaSel().fim) }); }; $("mTermina").onclick = () => { const t = agora(); mudarMarca({ fim: t, ini: Math.min(t, marcaSel().ini) }); }; $("mTudo").onclick = () => mudarMarca({ ini: 0, fim: dur() }); $("mApagar").onclick = apagar;
  function apagar() { if (!S.marca) return; const id = S.marca; S.marca = null; tirar("marcas", id); }
  $("btArquivo").onclick = $("btArquivo2").onclick = () => $("arq").click(); $("arq").onchange = () => { const a = $("arq").files[0]; $("arq").value = ""; if (a) abrirArquivo(a); }; $("btAbrirProj").onclick = () => $("arqProj").click(); $("arqProj").onchange = () => { const a = $("arqProj").files[0]; $("arqProj").value = ""; if (a) abrirProjeto(a); };
  $("fLink").addEventListener("submit", (e) => { e.preventDefault(); abrirLink($("link").value); }); $("btSalvarProj").onclick = () => baixar(new Blob([C.gravarProjeto({ ...S.fonte, duracao: dur() }, S.ed)], { type: "application/json" }), C.nomeArquivo(S.fonte.nome) + ".projeto.json");
  $("btExportar").onclick = exportar; $("btImagem").onclick = salvarImagem; $("btCancelar").onclick = () => { if (S.exportando) S.exportando.cancelar = true; }; $("dlg").addEventListener("cancel", (e) => { e.preventDefault(); $("btCancelar").click(); });
  $("btDesfazer").onclick = () => voltar(S.feitos, S.desfeitos); $("btRefazer").onclick = () => voltar(S.desfeitos, S.feitos); $("aviso").lastElementChild.onclick = () => avisar("");
  $("vel").onchange = () => S.fonte && S.fonte.vel(+$("vel").value); $("vol").oninput = () => S.fonte && S.fonte.vol(+$("vol").value); $("zoom").oninput = () => { regua(); linhaDoTempo(); if (S.fonte) $("rolo").scrollLeft = agora() / dur() * $("tl").offsetWidth - $("rolo").clientWidth / 2; };
  const palco = $("palco"); palco.addEventListener("dragover", (e) => { e.preventDefault(); palco.classList.add("solta"); }); palco.addEventListener("dragleave", () => palco.classList.remove("solta")); document.addEventListener("dragover", (e) => e.preventDefault());
  document.addEventListener("drop", (e) => { e.preventDefault(); palco.classList.remove("solta"); const a = e.dataTransfer.files[0]; if (a) (/\.json$/i.test(a.name) ? abrirProjeto : abrirArquivo)(a); });
  document.addEventListener("click", (e) => { const b = e.detail > 0 && e.target.closest && e.target.closest("button"); if (b && !S.exportando) b.blur(); });   // clique com mouse ou dedo não prende o foco: o espaço volta a tocar/pausar (com Tab, o espaço segue acionando o botão)
  document.addEventListener("keydown", (e) => {
    if (S.exportando || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) && !["range", "checkbox"].includes(e.target.type)) return; const k = e.key.toLowerCase();
    if (e.ctrlKey || e.metaKey) { if (k === "z") { e.preventDefault(); e.shiftKey ? voltar(S.desfeitos, S.feitos) : voltar(S.feitos, S.desfeitos); } if (k === "y") { e.preventDefault(); voltar(S.desfeitos, S.feitos); } return; } if (e.altKey || !S.fonte) return;
    if (k === " " && e.target.tagName === "BUTTON") return; if (e.target.type === "range" && k.startsWith("arrow")) return;
    const f = { v: "mover", p: "livre", h: "realce", l: "linha", a: "seta", r: "ret", e: "elipse", t: "texto" }[k], a = { " ": "tocar", arrowleft: e.shiftKey ? "volta5" : "volta1", arrowright: e.shiftKey ? "avanca5" : "avanca1", home: "inicio", i: "marcarIni", o: "marcarFim", f: "congelar" }[k];
    if (f) { e.preventDefault(); ferramenta(f); } else if (a) { e.preventDefault(); ACOES[a](); } else if (k === "delete" || k === "backspace") { e.preventDefault(); apagar(); } else if (k === "escape") { S.marca = null; ferramenta("mover"); tudo(); }
  });
  new ResizeObserver(() => { medir(); regua(); linhaDoTempo(); }).observe(palco);
  document.addEventListener("seeked", pintar, true);
  ferramenta("mover"); painel(); tudo(); passo();
  window.EditorVideo = { S, agora, formato };   // só para os testes
})();
