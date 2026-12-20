// Solutions Estúdio · Modos de visualização da área de trabalho (SOL v13, Demanda 20, D7, 20/12/2026).
// Pedido do Renato depois do primeiro teste real da v12: "o sistema aberto está extremamente pequeno".
//  - Modos: Estúdio completo · Desenvolvimento (30% conversa, 70% sistema) · Sistema em tela cheia · Janela independente.
//  - Botão destacado "Ampliar sistema" no painel de prévia e faixa "Voltar ao Estúdio" na tela cheia.
//  - Atalhos de teclado (Alt+1…4, Alt+M/C/P, Alt+K/N, Esc; v14: Alt+V abre a comparação do D6) e por toque (menu "Modos" e faixa da tela cheia).
//  - Preferência por usuário E por dispositivo (tipo de tela + orientação): chave "sol_modo_v1:<usuário>:<dispositivo>".
// Como preserva projeto, navegação, rascunhos, anexos e marcações: igual aos painéis, NUNCA recria nem move nós do
// Estúdio nem do D6. Só troca classes do <body> e as larguras do componente de painéis (EstudioPaineis.ajustar).
// D6: não reescreve as ferramentas. Só põe, por fora, um estilo na captura (mesma origem) para que a barra de
// ferramentas não cubra o sistema e para que "Capturar" e "Importar print" fiquem sempre com nome.
// Reversão: tirar as linhas do <link>/<script> (EstudioModos.desligar() volta tudo na hora, sem recarregar).
(function (raiz) {
  "use strict";
  const VERSAO = "1.0.0";
  const PREFIXO = "sol_modo_v1:";
  const MODOS = ["estudio", "dev", "sistema"];
  const NOME = { estudio: "Estúdio completo", dev: "Desenvolvimento 30/70", sistema: "Sistema em tela cheia", janela: "Janela independente" };
  const PARTE_DEV = 0.7;
  const doc = raiz.document;
  if (!doc) return;
  const $ = (id) => doc.getElementById(id);
  const body = () => doc.body;
  const tem = (c) => body().classList.contains(c);
  const EP = () => raiz.EstudioPaineis;
  const ls = { ler(k) { try { return JSON.parse(raiz.localStorage.getItem(k)); } catch (_) { return null; } },
    pôr(k, v) { try { raiz.localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} } };

  const ICONE = {
    ampliar: '<path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7"/>',
    voltar: '<path d="M15 18l-6-6 6-6"/>',
    modos: '<rect x="3" y="4" width="7" height="16" rx="1.5"/><rect x="13" y="4" width="8" height="16" rx="1.5"/>',
    estudio: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M8 4v16M14 4v16"/>',
    dev: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/>',
    sistema: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
    janela: '<path d="M14 4h6v6M20 4l-9 9"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
    marcar: '<path d="M4 20l4-1 11-11-3-3L5 16z"/>',
    capturar: '<path d="M4 8V5h3M17 5h3v3M20 16v3h-3M7 19H4v-3"/><circle cx="12" cy="12" r="3"/>',
    previa: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 9h18"/>',
    cheia: '<path d="M8 3H3v5M16 3h5v5M8 21H3v-5M16 21h5v-5"/>',
    comparar: '<rect x="3" y="5" width="8" height="14" rx="1.5"/><rect x="13" y="5" width="8" height="14" rx="1.5"/><path d="M12 3v18"/>',
    teclado: '<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h0M10 10h0M14 10h0M18 10h0M7 14h10"/>',
  };
  const svg = (n) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONE[n]}</svg>`;

  let ligado = false, modo = "estudio", grupo = null, menu = null, faixa = null, ajuda = null, quadro = 0, telaCheiaNossa = false;

  // ------------------------------------------------------------------ preferência por usuário e dispositivo
  const toque = () => !!(raiz.matchMedia && raiz.matchMedia("(pointer:coarse)").matches);
  const retrato = () => raiz.innerHeight > raiz.innerWidth;
  const dispositivo = () => (toque() ? "toque" : "mouse") + "-" + (retrato() ? "retrato" : "paisagem");
  const usuario = () => (EP() && EP().usuario ? EP().usuario() : "anonimo");
  const chave = () => PREFIXO + usuario() + ":" + dispositivo();
  const chaveEstudio = () => PREFIXO + usuario() + ":estudio";   // o layout do "Estúdio completo" para onde o "Voltar" leva
  function guardar() { ls.pôr(chave(), { versao: 1, modo }); }
  function lembrado() { const o = ls.ler(chave()); return o && MODOS.includes(o.modo) ? o.modo : "estudio"; }

  // ------------------------------------------------------------------ aplicar um modo
  const larguraApp = () => { const a = doc.querySelector(".app"); return a ? a.clientWidth : raiz.innerWidth; };
  function lembrarEstudio() {
    if (modo !== "estudio" || !EP() || !tem("ep-ativo")) return;
    const e = EP().estado(); ls.pôr(chaveEstudio(), { lado: e.lado, dev: e.dev, oculto: e.oculto, max: e.max, semdev: e.semdev, recolhido: e.recolhido });
  }
  function definir(novo, opc) {
    opc = opc || {};
    if (novo === "janela") return abrirJanela();
    if (!MODOS.includes(novo)) return;
    if (novo === modo && !opc.forcar) { if (novo !== "estudio" && opc.alternar) novo = "estudio"; else { posicionar(); return; } }
    if (modo === "estudio") lembrarEstudio();
    const antes = modo; modo = novo;
    body().classList.toggle("em-sistema", modo === "sistema");
    body().classList.toggle("em-dev", modo === "dev");
    const P = EP();
    if (P) {
      if (modo === "estudio") {
        const s = ls.ler(chaveEstudio());
        P.ajustar(s ? { lado: s.lado, dev: s.dev, oculto: s.oculto || { lado: false, conv: false }, max: s.max || null, recolhido: s.recolhido, semdev: s.semdev }
          : { oculto: { lado: false, conv: false }, max: null });
      } else if (modo === "dev") {
        P.ajustar({ oculto: { lado: true, conv: false }, max: null, semdev: false, dev: Math.round(larguraApp() * PARTE_DEV) });
      } else if (modo === "sistema") {
        P.ajustar({ max: "dev", semdev: false });
      }
    }
    if (modo === "sistema" && opc.gesto && opc.telaCheia !== false) entrarTelaCheia();
    if (modo !== "sistema") sairTelaCheia();
    if (!opc.semGuardar) guardar();
    posicionar();
    if (antes !== modo && opc.gesto) avisar(NOME[modo] + (modo === "sistema" ? ". Para voltar: “Voltar ao Estúdio” ou Esc." : "."));
  }
  function abrirJanela() {
    // isolamento preservado: o sistema abre numa janela própria, sem ligação com o Estúdio (noopener, sem referrer)
    const url = urlDoSistema();
    if (!url) return avisar("Abra um projeto com sistema publicado (aba “Navegar e capturar”) para usar a janela independente.");
    const w = Math.min(1600, raiz.screen ? raiz.screen.availWidth : 1280), h = Math.min(1000, raiz.screen ? raiz.screen.availHeight : 800);
    raiz.open(url, "_blank", `noopener,noreferrer,popup,width=${w},height=${h}`);
    avisar("Sistema aberto em janela independente. Para marcar, use “Importar print” na aba Navegar e capturar (a janela separada não pode ser capturada daqui).", 9000);
  }
  function urlDoSistema() {
    try { const c = raiz.CapturaNoEstudio && raiz.CapturaNoEstudio.quadro, w = c && c.contentWindow; const u = w && w.SolCaptura && w.SolCaptura.T && w.SolCaptura.T.url; if (u && /^https?:/i.test(u)) return u; } catch (_) {}
    try { const e = typeof E !== "undefined" ? E : null; const s = e && e.projeto && e.projeto.site; if (s && /^https?:/i.test(s)) return s; } catch (_) {}
    return null;
  }
  function entrarTelaCheia() {
    const d = doc.documentElement; if (doc.fullscreenElement || !d.requestFullscreen) return;
    d.requestFullscreen({ navigationUI: "hide" }).then(() => { telaCheiaNossa = true; }).catch(() => {});
  }
  function sairTelaCheia() { if (telaCheiaNossa && doc.fullscreenElement && doc.exitFullscreen) doc.exitFullscreen().catch(() => {}); telaCheiaNossa = false; }

  // ------------------------------------------------------------------ áreas (atalhos)
  function aba(a) {
    const b = doc.querySelector(`#abas [data-a="${a}"]`);
    if (tem("semdev") && EP()) EP().reabrir("dev");
    if (b) b.click(); else if (a === "cap" && raiz.CapturaNoEstudio) raiz.CapturaNoEstudio.abrir(); else if (a === "d6" && raiz.D6NoEstudio) raiz.D6NoEstudio.abrir();
    posicionar();
  }
  function alternarPainel(p) {
    const P = EP(); if (!P || !tem("ep-ativo")) return;
    if (modo === "sistema") definir("estudio", { gesto: true });
    const e = P.estado(), oculto = p === "dev" ? e.semdev : e.oculto[p];
    if (oculto) P.reabrir(p); else P.ocultar(p);
  }
  const ATALHOS = [
    ["Alt+1", "Estúdio completo", () => definir("estudio", { gesto: true })],
    ["Alt+2", "Desenvolvimento 30/70", () => definir("dev", { gesto: true })],
    ["Alt+3", "Sistema em tela cheia", () => definir("sistema", { gesto: true })],
    ["Alt+4", "Janela independente", () => abrirJanela()],
    ["Alt+M", "Mostrar/ocultar o menu", () => alternarPainel("lado")],
    ["Alt+C", "Mostrar/ocultar a conversa", () => alternarPainel("conv")],
    ["Alt+P", "Mostrar/ocultar o sistema (prévia)", () => alternarPainel("dev")],
    ["Alt+K", "Marcar alterações", () => aba("d6")],
    ["Alt+N", "Navegar e capturar", () => aba("cap")],
    ["Esc", "Voltar ao Estúdio (na tela cheia)", null],
    ["Alt+V", "Comparar versões (tela cheia, do D6)", null],   // SOL v14: o atalho é da própria comparação (data-atalho no index.html)
  ];
  // SOL v14: comparação visual do D6 (etapa 5), em camada própria por cima de tudo
  const CMP = () => raiz.ComparacaoNoEstudio || null;
  const cmpAberta = () => tem("cmp-aberto");
  const CODIGO = { Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 3, KeyM: 4, KeyC: 5, KeyP: 6, KeyK: 7, KeyN: 8, Numpad1: 0, Numpad2: 1, Numpad3: 2, Numpad4: 3 };
  function tecla(e) {
    if (!ligado) return;
    if (e.key === "Escape" && modo === "sistema" && !doc.querySelector("dialog[open]") && !cmpAberta()) { e.preventDefault(); return definir("estudio", { gesto: true }); }
    if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const i = CODIGO[e.code]; if (i == null) return;
    e.preventDefault(); e.stopPropagation(); ATALHOS[i][2]();
  }
  // os atalhos também valem com o foco dentro das ferramentas do D6 (mesma origem; o sistema do cliente continua isolado)
  function ouvirQuadros() {
    doc.querySelectorAll("#devp iframe").forEach((f) => {
      try { const w = f.contentWindow; if (!w || w.__solModos) return; w.__solModos = true;
        w.addEventListener("keydown", (e) => {
          if (e.altKey && !e.ctrlKey && !e.shiftKey && !e.metaKey && e.code === "KeyV" && CMP()) { e.preventDefault(); e.stopPropagation(); return CMP().alternar(); }   // Alt+V com o foco no D6
          if ((e.altKey && CODIGO[e.code] != null) || (e.key === "Escape" && modo === "sistema" && !w.document.querySelector(".vis, dialog[open]"))) tecla(e); }, true);
      } catch (_) {}
    });
  }

  // ------------------------------------------------------------------ controles (camada própria, fora do Estúdio)
  function criar() {
    grupo = doc.createElement("div"); grupo.className = "em-grupo"; grupo.setAttribute("data-em", VERSAO);
    grupo.innerHTML = `<button type="button" class="em-ampliar" data-em-acao="sistema" title="Ampliar sistema: tela cheia (Alt+3)">${svg("ampliar")}<span class="em-longo">Ampliar sistema</span><span class="em-breve">Ampliar</span></button>
      <button type="button" class="em-modos" data-em-acao="menu" aria-haspopup="true" aria-expanded="false" title="Modos de visualização e atalhos">${svg("modos")}<span>Modos</span></button>`;
    menu = doc.createElement("div"); menu.className = "em-menu"; menu.hidden = true; menu.setAttribute("role", "menu");
    menu.innerHTML = `<b>Modo de visualização</b>
      ${["estudio", "dev", "sistema", "janela"].map((m, i) => `<button type="button" role="menuitemradio" data-em-acao="${m}">${svg(m)}<span>${NOME[m]}</span><kbd>Alt+${i + 1}</kbd></button>`).join("")}
      <b>Ir para</b>
      <button type="button" role="menuitem" data-em-acao="d6">${svg("marcar")}<span>Marcar alterações</span><kbd>Alt+K</kbd></button>
      <button type="button" role="menuitem" data-em-acao="cap">${svg("capturar")}<span>Navegar e capturar</span><kbd>Alt+N</kbd></button>
      <button type="button" role="menuitem" data-em-acao="cmp">${svg("comparar")}<span>Comparar versões</span><kbd>Alt+V</kbd></button>
      <button type="button" role="menuitem" data-em-acao="atalhos">${svg("teclado")}<span>Todos os atalhos</span><kbd>?</kbd></button>
      <small>A escolha fica guardada para você neste aparelho (${toque() ? "toque" : "mouse"}, ${retrato() ? "em pé" : "deitado"}).</small>`;
    faixa = doc.createElement("div"); faixa.className = "em-faixa"; faixa.setAttribute("role", "toolbar"); faixa.setAttribute("aria-label", "Sistema em tela cheia");
    faixa.innerHTML = `<button type="button" class="em-voltar" data-em-acao="estudio" title="Voltar ao Estúdio (Esc ou Alt+1)">${svg("voltar")}<span>Voltar ao Estúdio</span></button>
      <span class="em-sep"></span>
      <button type="button" data-em-acao="d6" data-aba="d6" title="Marcar alterações (Alt+K)">${svg("marcar")}<span>Marcar alterações</span></button>
      <button type="button" data-em-acao="cap" data-aba="cap" title="Navegar e capturar (Alt+N)">${svg("capturar")}<span>Navegar e capturar</span></button>
      <button type="button" data-em-acao="cmp" title="Comparar versões em tela cheia (Alt+V)">${svg("comparar")}<span>Comparar</span></button>
      <button type="button" data-em-acao="previa" data-aba="previa" title="Prévia do Estúdio">${svg("previa")}<span>Prévia</span></button>
      <span class="em-esp"></span>
      <button type="button" data-em-acao="dev" title="Desenvolvimento: 30% conversa, 70% sistema (Alt+2)">${svg("dev")}<span>30/70</span></button>
      <button type="button" data-em-acao="janela" title="Abrir o sistema em janela independente (Alt+4)">${svg("janela")}<span>Janela</span></button>
      <button type="button" data-em-acao="cheia" title="Tela cheia do aparelho (esconde a barra do navegador)">${svg("cheia")}<span>Tela cheia</span></button>`;
    ajuda = doc.createElement("div"); ajuda.className = "em-ajuda"; ajuda.hidden = true; ajuda.setAttribute("role", "dialog"); ajuda.setAttribute("aria-label", "Atalhos");
    ajuda.innerHTML = `<b>Atalhos do Estúdio</b><table>${ATALHOS.map(([k, t]) => `<tr><td><kbd>${k}</kbd></td><td>${t}</td></tr>`).join("")}</table>
      <p>No tablet: “Ampliar sistema” e o botão “Modos”, no canto do painel do sistema; na tela cheia, a faixa de cima.</p><button type="button" data-em-acao="fechar-ajuda">Fechar</button>`;
    [grupo, menu, faixa, ajuda].forEach((n) => body().appendChild(n));
    const clique = (e) => {
      const b = e.target.closest("[data-em-acao]"); if (!b) return;
      const a = b.dataset.emAcao; e.stopPropagation();
      if (a !== "menu") fecharMenu();
      if (a === "menu") return alternarMenu();
      if (a === "atalhos") { ajuda.hidden = false; ajuda.querySelector("button").focus(); return; }
      if (a === "fechar-ajuda") { ajuda.hidden = true; return; }
      if (a === "d6" || a === "cap" || a === "previa") return aba(a);
      if (a === "cmp") { if (CMP()) CMP().abrir(); else if (raiz.aviso) raiz.aviso("A comparação de versões não está disponível nesta página."); return; }
      if (a === "cheia") { if (doc.fullscreenElement) sairTelaCheia(); else entrarTelaCheia(); return; }
      definir(a, { gesto: true });
    };
    [grupo, menu, faixa, ajuda].forEach((n) => n.addEventListener("click", clique));
    doc.addEventListener("pointerdown", (e) => { if (!menu.hidden && !menu.contains(e.target) && !grupo.contains(e.target)) fecharMenu(); }, true);
  }
  function alternarMenu() {
    const abrir = menu.hidden; menu.hidden = !abrir; grupo.querySelector(".em-modos").setAttribute("aria-expanded", String(abrir));
    if (abrir) { menu.querySelectorAll("[role=menuitemradio]").forEach((b) => b.setAttribute("aria-checked", String(b.dataset.emAcao === modo))); posicionar(); }
  }
  function fecharMenu() { if (menu && !menu.hidden) { menu.hidden = true; grupo.querySelector(".em-modos").setAttribute("aria-expanded", "false"); } }
  function avisar(t, ms) { if (typeof raiz.aviso === "function") raiz.aviso(t, ms || 5000); }

  function posicionar() {
    quadro = 0; if (!ligado || !grupo) return;
    const devp = $("devp"), r = devp ? devp.getBoundingClientRect() : null, vivo = r && r.width > 0 && r.height > 0;
    const ativo = tem("ep-ativo");
    // botões no canto do painel do sistema, à esquerda dos controles do painel (— e ⛶)
    const mostra = vivo && modo !== "sistema" && (ativo || raiz.innerWidth > 760);
    grupo.style.display = mostra ? "" : "none";
    if (mostra) {
      const ctl = doc.querySelector('.ep-camada [data-ctl="dev"]'), rc = ctl && ctl.style.display !== "none" ? ctl.getBoundingClientRect() : null;   // (fixed: offsetParent é sempre null)
      const direita = rc && rc.width ? raiz.innerWidth - rc.left + 6 : raiz.innerWidth - r.right + 8;
      grupo.classList.toggle("em-curto", r.width < 720);
      Object.assign(grupo.style, { top: r.top + 6 + "px", right: direita + "px" });
      const g = grupo.getBoundingClientRect();   // as abas do painel deixam livre o espaço dos botões (nada fica por baixo)
      body().style.setProperty("--em-w", Math.max(70, Math.round(r.right - g.left + 8)) + "px");
    } else body().style.removeProperty("--em-w");
    if (!menu.hidden) { const g = grupo.getBoundingClientRect(); Object.assign(menu.style, { top: g.bottom + 6 + "px", right: Math.max(8, raiz.innerWidth - g.right) + "px" }); }
    // faixa da tela cheia: marca a aba aberta
    if (modo === "sistema") {
      const at = doc.querySelector("#abas button.at"), a = tem("cap-ativo") ? "cap" : tem("d6-ativo") ? "d6" : at ? at.dataset.a : "";
      faixa.querySelectorAll("[data-aba]").forEach((b) => b.classList.toggle("em-on", b.dataset.aba === a));
      faixa.classList.toggle("em-curto", raiz.innerWidth < 980);
    }
    ouvirQuadros(); docaCaptura();
  }
  const agendar = () => { if (!quadro) quadro = raiz.requestAnimationFrame(posicionar); };

  // ------------------------------------------------------------------ D6 sem reescrever: barra que não cobre + nomes claros
  const CSS_D6 = `
/* SOL v13 (D7), aplicado por fora pelo Estúdio. Não muda o arquivo do D6. */
.barra.compacta #btCapturar .rot,.barra.compacta #btPrint .rot{display:inline}
.barra.compacta #btCapturar,.barra.compacta #btPrint{padding:0 10px;gap:6px}
#btCapturar:not(:disabled){background:#2f6bff}#btCapturar:not(:disabled):hover{background:#4a7fff}
#btPrint .rot{font-size:0}#btPrint .rot::after{content:"Importar print";font-size:13px}
body.sol-doca .palco>iframe,body.sol-doca #camada,body.sol-doca .palco>.vazio{height:calc(100% - var(--sol-doca,0px))!important;bottom:auto!important}
body.sol-doca .palco{background:#e6ecf6}
body.sol-mede .palco{padding-bottom:1px}
/* barra enxuta quando não cabe numa linha: só Capturar e Importar print mantêm o nome (os outros ficam com ícone e dica) */
body.sol-enxuta .barra:not(.vertical) button:not(#btCapturar):not(#btPrint) .rot{display:none}
body.sol-enxuta .barra:not(.vertical) button:not(#btCapturar):not(#btPrint){padding:0;justify-content:center}`;
  function docaCaptura() {
    const f = raiz.CapturaNoEstudio && raiz.CapturaNoEstudio.quadro; if (!f) return;
    let w, d; try { w = f.contentWindow; d = f.contentDocument; } catch (_) { return; }
    if (!d || !d.body || !d.getElementById("palco")) return;
    if (!d.getElementById("sol-v13")) {
      const s = d.createElement("style"); s.id = "sol-v13"; s.textContent = CSS_D6; d.head.appendChild(s);
      const mo = new w.MutationObserver(() => agendarDoca(w, d));
      ["barra", "mini"].forEach((id) => d.getElementById(id) && mo.observe(d.getElementById(id), { attributes: true, attributeFilter: ["style", "class"] }));
      mo.observe(d.body, { attributes: true, attributeFilter: ["class"] });
      new w.ResizeObserver(() => agendarDoca(w, d)).observe(d.getElementById("palco"));
    }
    agendarDoca(w, d);
  }
  function agendarDoca(w, d) { if (w.__solDocaT) return; w.__solDocaT = w.requestAnimationFrame(() => { w.__solDocaT = 0; doca(w, d); }); }
  function doca(w, d) {
    // a barra flutuante do D6 começa embaixo; enquanto ela estiver na metade de baixo e deitada, o sistema
    // termina acima dela (a barra continua móvel e ocultável, como o D6 fez)
    const palco = d.getElementById("palco"), oculta = d.body.classList.contains("barra-oculta"), el = d.getElementById(oculta ? "mini" : "barra");
    if (!palco || !el) return;
    // barra com nomes que não cabe numa linha: versão enxuta (ícones + Capturar + Importar print)
    const barra = d.getElementById("barra"), rp0 = palco.getBoundingClientRect();
    d.body.classList.toggle("sol-enxuta", rp0.width < 1180);
    // barra deitada na metade de baixo: fica grudada embaixo (como o D6 a põe no início)
    try { const T = w.SolCaptura && w.SolCaptura.T; const rb0 = barra.getBoundingClientRect();
      if (T && T.barra && !oculta && !barra.classList.contains("vertical") && rb0.height && rb0.top + rb0.height / 2 > rp0.top + rp0.height / 2 && rp0.bottom - rb0.bottom > 20) {
        T.barra.y = rp0.height; w.dispatchEvent(new w.Event("resize")); } } catch (_) {}
    const rp = palco.getBoundingClientRect(), rb = el.getBoundingClientRect();
    const deitada = !el.classList.contains("vertical"), embaixo = rb.height > 0 && rb.top + rb.height / 2 > rp.top + rp.height / 2;
    const alvo = deitada && embaixo && rp.height > 240 ? Math.max(0, Math.round(rp.bottom - rb.top + 8)) : 0;
    const atual = parseInt(d.body.style.getPropertyValue("--sol-doca") || "0", 10) || 0;
    if (Math.abs(alvo - atual) < 3 && d.body.classList.contains("sol-doca") === alvo > 0) return;
    d.body.style.setProperty("--sol-doca", alvo + "px"); d.body.classList.toggle("sol-doca", alvo > 0);
    // a camada de desenho do D6 mede o próprio tamanho quando o palco muda: um "toque" de 1px faz ela medir de novo
    d.body.classList.add("sol-mede"); w.requestAnimationFrame(() => d.body.classList.remove("sol-mede"));
  }

  // ------------------------------------------------------------------ ligar / desligar
  let dispAnterior = "";
  function aoRedimensionar() {
    if (!ligado) return;
    const disp = dispositivo();
    if (disp !== dispAnterior) { dispAnterior = disp; const m = lembrado(); if (m !== modo) definir(m, { semGuardar: true, forcar: true }); }
    else if (modo === "dev" && EP() && tem("ep-ativo")) EP().ajustar({ dev: Math.round(larguraApp() * PARTE_DEV) });
    agendar();
  }
  let ultimoUsuario = null;
  function iniciar() {
    if (ligado) { if (usuario() !== ultimoUsuario) { ultimoUsuario = usuario(); definir(lembrado(), { semGuardar: true, forcar: true }); } return api; }
    if (!EP()) return api;   // os modos usam o componente de painéis; sem ele, nada muda
    if (!doc.body || !doc.querySelector(".app")) { doc.addEventListener("DOMContentLoaded", iniciar, { once: true }); return api; }
    ligado = true; criar(); dispAnterior = dispositivo(); ultimoUsuario = usuario();
    doc.addEventListener("keydown", tecla, true);
    doc.addEventListener("keydown", (e) => { if (e.key === "?" && !/input|textarea|select/i.test(e.target.tagName) && !e.target.isContentEditable && ligado) { ajuda.hidden = !ajuda.hidden; } else if (e.key === "Escape") { fecharMenu(); ajuda.hidden = true; } });
    new MutationObserver(agendar).observe(body(), { attributes: true, attributeFilter: ["class"] });
    const cont = $("conteudo"); if (cont) new MutationObserver(agendar).observe(cont, { childList: true, subtree: true });
    raiz.addEventListener("resize", aoRedimensionar); raiz.addEventListener("orientationchange", aoRedimensionar);
    doc.addEventListener("fullscreenchange", () => { if (!doc.fullscreenElement) telaCheiaNossa = false; agendar(); });
    doc.addEventListener("load", (e) => { if (e.target && e.target.tagName === "IFRAME") agendar(); }, true);
    // o modo guardado volta quando o usuário entra (definirUsuario do login) e quando o painel do sistema aparece
    const P = EP();
    if (P && P.definirUsuario && !P.__emEnvolvido) {
      const orig = P.definirUsuario; P.__emEnvolvido = true;
      P.definirUsuario = function (u) { const r = orig.apply(this, arguments); if (ligado) definir(lembrado(), { semGuardar: true, forcar: true }); return r; };
    }
    const m = lembrado(); if (m !== "estudio") definir(m, { semGuardar: true, forcar: true });
    agendar();
    return api;
  }
  function desligar() {
    if (!ligado) return; definir("estudio", { semGuardar: true }); ligado = false;
    [grupo, menu, faixa, ajuda].forEach((n) => n && n.remove()); grupo = menu = faixa = ajuda = null;
    doc.removeEventListener("keydown", tecla, true); body().classList.remove("em-sistema", "em-dev"); 
    try { const d = raiz.CapturaNoEstudio && raiz.CapturaNoEstudio.quadro && raiz.CapturaNoEstudio.quadro.contentDocument;
      if (d) { const s = d.getElementById("sol-v13"); if (s) s.remove(); d.body.classList.remove("sol-doca"); } } catch (_) {}
  }
  const api = { VERSAO, iniciar, desligar, definir: (m) => definir(m, { gesto: false }), modo: () => modo, MODOS, ATALHOS: ATALHOS.map(([k, t]) => [k, t]), dispositivo, chave };
  raiz.EstudioModos = api;
})(window);
