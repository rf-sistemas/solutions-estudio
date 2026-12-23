// Solutions Estúdio · Painéis redimensionáveis (Demanda 20, D7, 20/12/2026) — componente isolado, sem dependências.
// O que faz: deixa móveis as duas divisórias verticais (menu | conversa | prévia), com botões para ocultar, reabrir e
// maximizar cada painel, redistribuição automática do espaço, mouse + dedo + caneta (Pointer Events), teclado, e memória
// por usuário (localStorage, chave "sol_paineis_v1:<usuário>"), com "Restaurar padrão".
// Como preserva conversas, anexos, textos e prévias: NUNCA recria nem move nós do Estúdio. Só troca larguras (variáveis CSS)
// e classes no <body>; os controles ficam numa camada própria (.ep-camada) por cima da tela.
// Uso (depois da aprovação do Renato):  EstudioPaineis.iniciar({ usuario: "renato.couto" });   // e .definirUsuario(u) no login
// Abaixo de 761px de largura o componente se desliga e o Estúdio volta ao layout original de celular.
(function (raiz) {
  "use strict";
  const VERSAO = "1.1.0";   // 1.1.0 (SOL v13): ajustar() e usuario() para os modos de visualização
  const PREFIXO = "sol_paineis_v1:";
  const MIN = { lado: 72, ladoTexto: 160, conv: 340, dev: 388 };   // SOL v12: 388 = mínimo do D6 (360) + margens; 72+340+388 = 800 cabe inteiro
  const MAX_LADO = 480;
  const LARGURA_MINIMA = 761;      // abaixo disso: layout de celular do Estúdio, sem divisórias
  const NOMES = { lado: "Menu", conv: "Conversa", dev: "Prévia e desenvolvimento" };

  // ---------------------------------------------------------------- núcleo puro (testável fora do navegador)
  function padrao(largura) {
    return { versao: 1, lado: largura <= 1024 ? MIN.lado : 264, dev: Math.round(Math.min(largura * 0.46, 560)),
      oculto: { lado: false, conv: false }, max: null };
  }
  function normalizar(e, largura) {
    const p = padrao(largura); if (!e || typeof e !== "object" || e.versao !== 1) return p;
    const num = (v, d) => (typeof v === "number" && isFinite(v) && v >= 0 ? Math.round(v) : d);
    return { versao: 1, lado: num(e.lado, p.lado), dev: num(e.dev, p.dev),
      oculto: { lado: !!(e.oculto && e.oculto.lado), conv: !!(e.oculto && e.oculto.conv) },
      max: ["lado", "conv", "dev"].includes(e.max) ? e.max : null };
  }
  /** Larguras efetivas. vis = quais painéis aparecem ({lado, conv, dev}); temDev = a tela atual tem o painel de prévia. */
  function calcular(estado, total, vis) {
    const r = { lado: 0, conv: 0, dev: 0, icones: false };
    if (estado.max && vis.max !== false) { r[estado.max] = total; return r; }
    let v = { lado: !!vis.lado, conv: !!vis.conv, dev: !!vis.dev };
    if (!v.lado && !v.conv && !v.dev) v.conv = true;
    const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
    let lado = v.lado ? (vis.recolhido ? MIN.lado : clamp(estado.lado, MIN.lado, Math.min(MAX_LADO, total))) : 0;
    let dev = v.dev ? clamp(estado.dev, MIN.dev, total) : 0;
    if (v.conv) {
      let falta = MIN.conv - (total - lado - dev);
      if (falta > 0 && v.dev) { const d = Math.min(falta, dev - MIN.dev); dev -= d; falta -= d; }
      if (falta > 0 && v.lado && !vis.recolhido) { const d = Math.min(falta, lado - MIN.lado); lado -= d; falta -= d; }
      r.conv = Math.max(0, total - lado - dev);
    } else if (v.dev) {
      const falta = MIN.dev - (total - lado);
      if (falta > 0 && v.lado) lado = Math.max(MIN.lado, lado - falta);
      dev = Math.max(0, total - lado);
    } else if (v.lado) lado = total;   // só o menu à vista
    r.lado = lado; r.dev = v.conv ? dev : (v.dev ? dev : 0);
    r.icones = v.lado && lado < MIN.ladoTexto;
    return r;
  }

  // ---------------------------------------------------------------- navegador
  const doc = raiz.document; if (!doc) { raiz.EstudioPaineis = { VERSAO, calcular, padrao, normalizar, MIN }; return; }
  const body = () => doc.body;
  const tem = (c) => body().classList.contains(c);
  const ls = { ler(k) { try { return JSON.parse(raiz.localStorage.getItem(k)); } catch (_) { return null; } },
    pôr(k, v) { try { raiz.localStorage.setItem(k, JSON.stringify(v)); return true; } catch (_) { return false; } },
    tirar(k) { try { raiz.localStorage.removeItem(k); } catch (_) {} } };
  const ICONE = {
    ocultar: '<path d="M5 12h14"/>',
    max: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
    min: '<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/>',
    padrao: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5"/>',
    abrir: '<path d="m6 9 6 6 6-6"/>',
  };
  const svg = (n) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONE[n]}</svg>`;

  let usuario = "anonimo", estado = null, ligado = false, camada = null, quadro = 0, salvarT = 0;
  const el = { lado: () => doc.getElementById("lado"), conv: () => doc.querySelector(".chatcol"), dev: () => doc.getElementById("devp"),
    app: () => doc.querySelector(".app"), btDev: () => doc.getElementById("btDev") };
  const chave = () => PREFIXO + usuario;
  const largura = () => (el.app() ? el.app().clientWidth : raiz.innerWidth);

  function salvar() { clearTimeout(salvarT); salvarT = setTimeout(() => ls.pôr(chave(), Object.assign({}, estado, { semdev: tem("semdev"), recolhido: tem("recolhido") })), 120); }
  function carregar() {
    const s = ls.ler(chave()); estado = normalizar(s, raiz.innerWidth);
    // o Estúdio guarda "semdev" e "recolhido" por navegador; o componente passa a guardar por usuário e mantém os dois em acordo
    if (s && typeof s.semdev === "boolean") { body().classList.toggle("semdev", s.semdev); ls.pôr("sol_semdev", s.semdev); }
    if (s && typeof s.recolhido === "boolean") { body().classList.toggle("recolhido", s.recolhido); ls.pôr("sol_recolhido", s.recolhido); }
  }
  const visiveis = () => ({ lado: !!el.lado() && !estado.oculto.lado, conv: el.conv() ? !estado.oculto.conv : !!doc.querySelector("#conteudo > .vista"),   // telas de gestão (sem .chatcol) também são área central
    dev: !!el.dev() && !tem("semdev"), recolhido: tem("recolhido"), max: estado.max ? (estado.max === "dev" ? !!el.dev() : estado.max === "conv" ? !!el.conv() : true) : false });

  function aplicar() {
    quadro = 0; if (!estado || !ligado) return;
    const ativo = raiz.innerWidth >= LARGURA_MINIMA && !!el.app();
    const b = body();
    b.classList.toggle("ep-ativo", ativo);
    if (!ativo) { posicionar(); return; }
    if (estado.max && !visiveis().max) estado.max = null;   // ex.: maximizou a prévia e mudou para uma tela sem prévia
    // nunca deixar a área central vazia: sem prévia à vista, a conversa volta
    if (estado.oculto.conv && el.conv() && !(el.dev() && !tem("semdev"))) { estado.oculto.conv = false; salvar(); }
    const vis = visiveis(), r = calcular(estado, largura(), vis);
    b.classList.toggle("ep-sem-lado", !vis.lado);
    b.classList.toggle("ep-sem-conv", !vis.conv && !!el.conv());
    ["lado", "conv", "dev"].forEach((k) => b.classList.toggle("ep-max-" + k, estado.max === k));
    b.classList.toggle("ep-icones", !estado.max && r.icones && !tem("recolhido"));
    b.style.setProperty("--ep-lado", (estado.max ? 0 : r.lado) + "px");
    if (r.dev) b.style.setProperty("--ep-dev", r.dev + "px");
    posicionar();
  }
  const agendar = () => { if (!quadro) quadro = raiz.requestAnimationFrame(aplicar); };

  // ---------------------------------------------------------------- ações
  function ocultar(p) {
    const vis = visiveis(), abertos = ["lado", "conv", "dev"].filter((k) => vis[k]);
    if (abertos.length <= 1 && vis[p]) return aviso("Pelo menos um painel fica aberto.");
    estado.max = null;
    if (p === "dev") { body().classList.add("semdev"); ls.pôr("sol_semdev", true); }
    else estado.oculto[p] = true;
    salvar(); aplicar(); anunciar(NOMES[p] + " oculto.");
  }
  function reabrir(p) {
    if (estado.max && estado.max !== p) estado.max = null;
    if (p === "dev") { if (tem("semdev")) { const bt = el.btDev(); if (bt) bt.click(); else { body().classList.remove("semdev"); ls.pôr("sol_semdev", false); } } }
    else estado.oculto[p] = false;
    salvar(); aplicar(); anunciar(NOMES[p] + " aberto.");
  }
  function maximizar(p) {
    if (estado.max === p) { estado.max = null; salvar(); aplicar(); return anunciar(NOMES[p] + " no tamanho anterior."); }
    if (p === "dev" && tem("semdev")) reabrir("dev");
    if (p !== "dev") estado.oculto[p] = false;
    estado.max = p; salvar(); aplicar(); anunciar(NOMES[p] + " maximizado.");
  }
  function restaurarPadrao() {
    estado = padrao(raiz.innerWidth);
    body().classList.remove("recolhido"); ls.pôr("sol_recolhido", false);
    if (tem("semdev") && el.dev() && raiz.innerWidth > 1280) reabrir("dev");
    ls.tirar(chave()); salvar(); aplicar(); anunciar("Layout padrão restaurado.");
  }
  /** SOL v13: aplica várias mudanças de uma vez (usado pelos modos de visualização). Nada é recriado. */
  function ajustar(p) {
    if (!estado || !p) return;
    if (typeof p.lado === "number") estado.lado = Math.round(p.lado);
    if (typeof p.dev === "number") estado.dev = Math.round(p.dev);
    if (p.oculto) estado.oculto = { lado: !!(p.oculto.lado ?? estado.oculto.lado), conv: !!(p.oculto.conv ?? estado.oculto.conv) };
    if ("max" in p) estado.max = ["lado", "conv", "dev"].includes(p.max) ? p.max : null;
    if (typeof p.recolhido === "boolean" && p.recolhido !== tem("recolhido")) { body().classList.toggle("recolhido", p.recolhido); ls.pôr("sol_recolhido", p.recolhido); }
    if (p.semdev === false && tem("semdev") && el.dev()) reabrir("dev");
    else if (p.semdev === true && !tem("semdev")) { body().classList.add("semdev"); ls.pôr("sol_semdev", true); }
    salvar(); aplicar();
  }
  function aviso(t) { const a = doc.getElementById("aviso"); if (a && typeof raiz.aviso === "function") raiz.aviso(t); else anunciar(t); }
  function anunciar(t) { if (camada) camada.querySelector(".ep-sr").textContent = t; }

  // ---------------------------------------------------------------- camada de controles
  function criarCamada() {
    camada = doc.createElement("div"); camada.className = "ep-camada"; camada.setAttribute("data-ep", VERSAO);
    camada.innerHTML = `<span class="ep-sr" aria-live="polite" style="position:fixed;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)"></span>
      <div class="ep-div" data-div="lado" role="separator" aria-orientation="vertical" tabindex="0" aria-label="Divisória entre o menu e a conversa (setas para ajustar, duplo clique volta ao padrão)"><i></i></div>
      <div class="ep-div" data-div="dev" role="separator" aria-orientation="vertical" tabindex="0" aria-label="Divisória entre a conversa e a prévia (setas para ajustar, duplo clique volta ao padrão)"><i></i></div>
      ${["lado", "conv", "dev"].map((p) => `<div class="ep-ctl" data-ctl="${p}" role="toolbar" aria-label="${NOMES[p]}">
        <button type="button" data-acao="ocultar" title="Ocultar ${NOMES[p].toLowerCase()}">${svg("ocultar")}</button>
        <button type="button" data-acao="max" title="Maximizar ${NOMES[p].toLowerCase()}">${svg("max")}</button>
        <button type="button" class="ep-pad" data-acao="padrao" title="Restaurar o layout padrão">${svg("padrao")}</button></div>
        <button type="button" class="ep-reabrir" data-reabrir="${p}" title="Reabrir ${NOMES[p].toLowerCase()}">${svg("abrir")}<span>${p === "dev" ? "Prévia" : NOMES[p]}</span></button>`).join("")}`;
    body().appendChild(camada);
    camada.addEventListener("click", (e) => {
      const b = e.target.closest("button"); if (!b) return;
      if (b.dataset.reabrir) return reabrir(b.dataset.reabrir);
      const p = b.closest("[data-ctl]")?.dataset.ctl, a = b.dataset.acao;
      if (a === "ocultar") ocultar(p); else if (a === "max") maximizar(p); else if (a === "padrao") restaurarPadrao();
    });
    camada.querySelectorAll(".ep-div").forEach(ligarDivisoria);
  }
  function mostrar(no, sim, css) { no.style.display = sim ? "" : "none"; if (sim && css) Object.assign(no.style, css); }
  function posicionar() {
    if (!camada) return;
    const ativo = tem("ep-ativo"), vis = ativo ? visiveis() : {}, max = estado && estado.max;
    const R = (n) => (n ? n.getBoundingClientRect() : null);
    const rl = R(el.lado()), rc = R(el.conv()), rd = R(el.dev()), ra = R(el.app());
    const topo = rl && rl.height ? rl.top : (rc ? rc.top : 60), altura = (ra ? ra.bottom : raiz.innerHeight) - topo;
    const vivo = (r) => r && r.width > 0 && r.height > 0;
    const q = (s) => camada.querySelector(s);
    // divisórias
    const d1 = q('[data-div="lado"]'), d2 = q('[data-div="dev"]'), grosso = raiz.matchMedia && raiz.matchMedia("(pointer:coarse)").matches;
    const meia = grosso ? 14 : 4;
    mostrar(d1, ativo && !max && vivo(rl) && (vivo(rc) || vivo(rd)), vivo(rl) && { left: rl.right - meia + "px", top: topo + "px", height: altura + "px" });
    mostrar(d2, ativo && !max && vivo(rc) && vivo(rd), vivo(rd) && { left: rd.left - meia + "px", top: topo + "px", height: altura + "px" });
    if (vivo(rl)) { d1.setAttribute("aria-valuenow", Math.round(rl.width)); d1.setAttribute("aria-valuemin", MIN.lado); }
    if (vivo(rd)) { d2.setAttribute("aria-valuenow", Math.round(rd.width)); d2.setAttribute("aria-valuemin", MIN.dev); }
    // controles por painel (canto superior direito de cada um)
    const rects = { lado: rl, conv: rc, dev: rd };
    // "Restaurar padrão" fica no menu; se o menu estiver estreito ou oculto, passa para a conversa (ou para a prévia)
    const casa = vivo(rl) && rl.width >= 150 ? "lado" : vivo(rc) ? "conv" : vivo(rd) ? "dev" : "lado";
    ["lado", "conv", "dev"].forEach((p) => {
      const c = q(`[data-ctl="${p}"]`), r = rects[p], ok = ativo && vivo(r);
      mostrar(c, ok, ok && { top: r.top + 6 + "px", left: "auto", right: raiz.innerWidth - r.right + 6 + "px" });
      if (ok) {
        c.classList.toggle("ep-com-pad", p === casa);
        c.classList.toggle("ep-vertical", r.width < 130);
        const bm = c.querySelector('[data-acao="max"]'); bm.innerHTML = svg(max === p ? "min" : "max");
        bm.classList.toggle("ep-on", max === p); bm.title = (max === p ? "Voltar ao tamanho anterior: " : "Maximizar ") + NOMES[p].toLowerCase();
        bm.setAttribute("aria-pressed", max === p ? "true" : "false");
      }
    });
    // abas de reabrir: menu e conversa à esquerda, prévia à direita (a conversa vai à direita se o menu estiver maximizado)
    const esq = [], dir = [];
    const existe = { lado: !!el.lado(), conv: !!el.conv(), dev: !!el.dev() };
    ["lado", "conv", "dev"].forEach((p) => {
      const b = q(`[data-reabrir="${p}"]`), escondido = ativo && existe[p] && !vivo(rects[p]);
      mostrar(b, escondido); if (!escondido) return;
      (p === "dev" || (p === "conv" && max === "lado") ? dir : esq).push(b);
    });
    const empilhar = (lista, lado) => { let y = topo + 120; lista.forEach((b) => { b.classList.toggle("ep-esq", lado === "esq"); b.classList.toggle("ep-dir", lado === "dir");
      Object.assign(b.style, { top: y + "px", left: lado === "esq" ? "0px" : "auto", right: lado === "dir" ? "0px" : "auto" }); y += b.offsetHeight + 8; }); };
    empilhar(esq, "esq"); empilhar(dir, "dir");
  }

  // ---------------------------------------------------------------- arraste (mouse, dedo e caneta) e teclado
  function ligarDivisoria(d) {
    const qual = d.dataset.div;
    const limites = () => {
      const vis = visiveis(), total = largura(), r = calcular(estado, total, vis);
      if (qual === "lado") return { min: 0, max: Math.min(MAX_LADO, total - (vis.conv ? MIN.conv : 0) - (vis.dev ? MIN.dev : 0)) };
      return { min: MIN.dev, max: total - r.lado - (vis.conv ? MIN.conv : 0) };
    };
    const definir = (valor, fim) => {
      const { min, max } = limites(); let v = Math.round(Math.max(min, Math.min(max, valor)));
      if (qual === "lado") {
        if (tem("recolhido")) { body().classList.remove("recolhido"); ls.pôr("sol_recolhido", false); }
        if (v < MIN.lado) v = MIN.lado;
        if (fim && v < MIN.ladoTexto) v = MIN.lado;   // ao soltar, menu estreito "encaixa" no modo ícones
        estado.lado = v;
      } else estado.dev = v;
      agendar(); if (fim) salvar();
    };
    let arrastando = false, id = null;
    d.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      e.preventDefault(); arrastando = true; id = e.pointerId;
      try { d.setPointerCapture(id); } catch (_) {}
      d.classList.add("ep-arr"); body().classList.add("ep-arrastando");
    });
    d.addEventListener("pointermove", (e) => {
      if (!arrastando || e.pointerId !== id) return;
      const ra = el.app().getBoundingClientRect();
      definir(qual === "lado" ? e.clientX - ra.left : ra.right - e.clientX, false);
    });
    const soltar = (e) => {
      if (!arrastando || (e && e.pointerId !== id)) return;
      arrastando = false; d.classList.remove("ep-arr"); body().classList.remove("ep-arrastando");
      try { d.releasePointerCapture(id); } catch (_) {}
      definir(qual === "lado" ? estado.lado : estado.dev, true); anunciar(NOMES[qual] + ": " + (qual === "lado" ? estado.lado : estado.dev) + " pixels.");
    };
    d.addEventListener("pointerup", soltar); d.addEventListener("pointercancel", soltar); d.addEventListener("lostpointercapture", soltar);
    d.addEventListener("dblclick", () => { const p = padrao(raiz.innerWidth); definir(qual === "lado" ? p.lado : p.dev, true); });
    d.addEventListener("keydown", (e) => {
      const passo = e.shiftKey ? 64 : 16, atual = qual === "lado" ? calcular(estado, largura(), visiveis()).lado : calcular(estado, largura(), visiveis()).dev;
      const sinal = qual === "lado" ? 1 : -1;   // seta para a direita sempre move a divisória para a direita
      let v = null;
      if (e.key === "ArrowRight") v = atual + sinal * passo; else if (e.key === "ArrowLeft") v = atual - sinal * passo;
      else if (e.key === "Home") v = qual === "lado" ? MIN.lado : limites().max; else if (e.key === "End") v = qual === "lado" ? limites().max : MIN.dev;
      else if (e.key === "Enter") v = qual === "lado" ? padrao(raiz.innerWidth).lado : padrao(raiz.innerWidth).dev;
      if (v == null) return; e.preventDefault(); definir(v, true);
    });
  }

  // ---------------------------------------------------------------- integração com o que o Estúdio já tem
  function observar() {
    // classes do body (✕ da prévia, botão "Desenvolvimento", menu recolhido) e troca de tela no #conteudo
    new MutationObserver(() => { if (!ligado) return; salvarSeMudou(); agendar(); })
      .observe(body(), { attributes: true, attributeFilter: ["class"], attributeOldValue: true });
    const cont = doc.getElementById("conteudo"); if (cont) new MutationObserver(() => ligado && agendar()).observe(cont, { childList: true });
    if (raiz.ResizeObserver) { const ro = new ResizeObserver(agendar); [el.app(), el.lado()].forEach((n) => n && ro.observe(n)); }
    raiz.addEventListener("resize", agendar);
    raiz.addEventListener("orientationchange", agendar);
    // botão ☰ entre 761 e 1024px: no Estúdio ele abre uma gaveta; com o componente ele alterna menu completo/ícones, como no computador
    doc.addEventListener("click", (e) => {
      if (!tem("ep-ativo") || raiz.innerWidth > 1024 || !e.target.closest || !e.target.closest("#btMenu")) return;
      e.stopPropagation(); e.preventDefault();
      if (estado.oculto.lado) return reabrir("lado");
      body().classList.toggle("recolhido"); ls.pôr("sol_recolhido", tem("recolhido"));
    }, true);
  }
  let ultimo = "";
  function salvarSeMudou() { const s = (tem("semdev") ? "d" : "") + (tem("recolhido") ? "r" : ""); if (s !== ultimo) { ultimo = s; salvar(); } }

  // ---------------------------------------------------------------- API pública
  function iniciar(opc) {
    opc = opc || {};
    if (ligado) { if (opc.usuario) definirUsuario(opc.usuario); return api; }
    if (!doc.body || !el.app()) { doc.addEventListener("DOMContentLoaded", () => iniciar(opc), { once: true }); return api; }
    ligado = true; usuario = String(opc.usuario || "anonimo");
    carregar(); ultimo = (tem("semdev") ? "d" : "") + (tem("recolhido") ? "r" : "");
    criarCamada(); observar(); aplicar();
    return api;
  }
  function definirUsuario(u) { u = String(u || "anonimo"); if (u === usuario && estado) return; usuario = u; carregar(); aplicar(); }
  function desligar() {   // reversão em tempo de execução: volta tudo como era, sem recarregar
    if (!ligado) return; ligado = false;
    if (camada) camada.remove(); camada = null;
    ["ep-ativo", "ep-sem-lado", "ep-sem-conv", "ep-max-lado", "ep-max-conv", "ep-max-dev", "ep-icones", "ep-arrastando"].forEach((c) => body().classList.remove(c));
    body().style.removeProperty("--ep-lado"); body().style.removeProperty("--ep-dev");
  }
  const api = { VERSAO, iniciar, definirUsuario, desligar, restaurarPadrao, ocultar, reabrir, maximizar, ajustar, usuario: () => usuario,
    estado: () => JSON.parse(JSON.stringify(Object.assign({}, estado, { semdev: tem("semdev"), recolhido: tem("recolhido") }))),
    calcular, padrao, normalizar, MIN };
  raiz.EstudioPaineis = api;
})(typeof window !== "undefined" ? window : globalThis);
