/*
 * "Demandas visuais" no Solutions Estúdio (D6, Demanda nº 20, etapa 8) — ponte de 1 linha, aplicada pelo D7.
 *
 *  - Marcações → demandas: lê as telas marcadas na aba "Marcar alterações" (D6) — a revisão, a versão e as observações
 *    numeradas — e os áudios da conversa da marcação; abre as demandas numa camada em tela cheia por cima do Estúdio.
 *  - A correção volta à marcação original: a tela entregue entra na MESMA revisão do D6 como nova proposta (mensagem "entrega").
 *  - Quem decide (C-1): só os logins de data-revisores. Os outros criam e orientam demandas, mas não aprovam nem concluem.
 *  - Conexão: data-conexao="simulada" (padrão: C-2, canal do D4, IA, Joana, Maestro e equipe simulados; nada sai do aparelho)
 *    ou "real" (rotas do C-2 e cliente do canal do D4: data-api="<base das rotas>", data-cliente-d4="<módulo cliente-estudio.mjs>").
 *    A troca é só este atributo: a página e o fluxo são os mesmos (conexoes.js).
 *  - Entradas: aba "Demandas visuais" no painel de prévia (quando #abas existe), atalho próprio (data-atalho, padrão Alt+J;
 *    Alt+C, Alt+V, Alt+K, Alt+N, Alt+M, Alt+P e Alt+1–4 já são do Estúdio e Alt+D é a barra de endereço no Windows) e Esc para fechar.
 *  - Não depende de nada interno do D7: tudo o que lê do Estúdio é opcional (SOL_VISUAL, D6NoEstudio, #abas, aviso, sessao).
 *  - Nunca publica, nunca faz merge, nunca altera o banco. Aprovar uma demanda não autoriza publicação.
 *
 * Uso: <script src="aprovacao-visual/demandas/demandas-no-estudio.js" data-demandas="aprovacao-visual/demandas/index.html" data-revisores="renato.couto"></script>
 * Reversão: tirar a linha. Na simulação nada fica guardado; com o D4 real, o cache fica em localStorage "sol-d6-demandas-*"
 * (o Sair do Estúdio já apaga /^sol-d6-/) e o histórico das decisões fica no servidor (C-2).
 */
(function () {
  "use strict";
  if (window.DemandasNoEstudio) return;   // linha duplicada: não liga duas vezes
  const eu = document.currentScript, ds = (eu && eu.dataset) || {};
  const SRC = ds.demandas || "aprovacao-visual/demandas/index.html";
  const REVISORES = String(ds.revisores || "").split(",").map((x) => x.trim()).filter(Boolean);
  const CONEXAO = ds.conexao === "real" ? "real" : "simulada";
  // D4 real: rota do D4 hospedada na função do Estúdio (FUNC + "/estudio-joana", como o encaixe do D8) e o cliente do canal na raiz da SOL
  const real = () => ({ base: ds.api || ler(() => FUNC + "/" + (ds.rota || "estudio-joana"), ""),   // eslint-disable-line no-undef
    cliente: new URL(ds.clienteD4 || "joana-estudio-d4/nucleo/cliente-estudio.mjs", document.baseURI).href });
  const ATALHO = lerAtalho(ds.atalho || "Alt+J");
  const ALVO = location.protocol !== "file:" && location.origin && location.origin !== "null" ? location.origin : "*";
  const $ = (id) => document.getElementById(id);
  let camada = null, quadro = null, pronto = false, aberto = false, focoAntes = null, chaveModo = null;

  function lerAtalho(t) {
    const p = String(t).split("+").map((x) => x.trim().toLowerCase()), tecla = p.pop() || "j";
    return { alt: p.includes("alt"), ctrl: p.includes("ctrl"), shift: p.includes("shift"), code: /^[a-z]$/.test(tecla) ? "Key" + tecla.toUpperCase() : tecla, texto: t };
  }
  const bate = (e) => e.code === ATALHO.code && e.altKey === ATALHO.alt && e.ctrlKey === ATALHO.ctrl && e.shiftKey === ATALHO.shift && !e.metaKey;
  const ler = (f, padrao = null) => { try { const v = f(); return v === undefined ? padrao : v; } catch (_) { return padrao; } };

  // ---- o que a ponte lê do Estúdio ----
  const vis = () => ler(() => window.SOL_VISUAL, null);
  const modo = () => { const m = ler(() => vis().modo, null); return m === "estudio" ? "real" : m === "demonstracao" ? "demo" : ler(() => (demo ? "demo" : "real"), "real"); };   // eslint-disable-line no-undef
  const usuario = () => (modo() === "demo" ? null : ler(() => vis().pessoa.id, null));
  const nome = () => ler(() => vis().pessoa.nome, null);
  const projeto = () => ler(() => vis().projeto, null) || ler(() => E.projeto.codigo, null) || "";   // eslint-disable-line no-undef
  const d6 = () => ler(() => window.D6NoEstudio.quadro.contentWindow.SolD6, null);

  // telas marcadas: do D6 aberto (vivo); sem ele, do que o D6 guardou neste aparelho (só com as imagens no próprio registro)
  function revisoes() {
    const w = ler(() => window.D6NoEstudio.quadro.contentWindow, null), s = d6(), lista = [];
    const ficticias = new Set(modo() === "real" ? ler(() => w.DadosFicticios.revisoes.map((r) => r.id), []) : []);
    if (s && s.T && s.T.revs) {
      for (const id in s.T.revs) { if (ficticias.has(id)) continue; const e = ler(() => s.T.revs[id].exportar(), null); if (e) lista.push({ id, titulo: e.titulo || id, estado: e }); }
      return { lista, ativa: ler(() => s.T.ativa, null), fonte: "marcacao" };
    }
    const u = usuario(), p = projeto();
    const chaves = Object.keys(ler(() => localStorage, {})).filter((k) => (u && p && k === "sol-d6-estudio-v1:" + u + ":" + p) || (modo() === "demo" && k === "sol-d6-aprovacao-visual-v1"));
    for (const k of chaves) {
      const o = ler(() => JSON.parse(localStorage.getItem(k)), null); if (!o || !o.revs) continue;
      for (const id in o.revs) if (!ficticias.has(id)) lista.push({ id, titulo: o.revs[id].titulo || id, estado: o.revs[id] });
      return { lista, ativa: o.ativa || null, fonte: "aparelho" };
    }
    return { lista, ativa: null, fonte: "nenhuma" };
  }
  function contexto() {
    const r = revisoes();
    return { tipo: "contexto", modo: modo(), usuario: usuario(), nome: nome(), revisores: REVISORES, projeto: projeto(), conexao: CONEXAO,
      real: CONEXAO === "real" ? real() : null, projetoId: ler(() => E.projeto.id, null), revisoes: r.lista.slice(-40), revisao: r.ativa, fonte: r.fonte,
      atalho: { alt: ATALHO.alt, ctrl: ATALHO.ctrl, shift: ATALHO.shift, code: ATALHO.code } };
  }

  // ---- camada em tela cheia ----
  function estilo() {
    if ($("dem-estilo")) return;
    const s = document.createElement("style"); s.id = "dem-estilo";
    s.textContent = `.dem-camada{position:fixed;inset:0;z-index:2147483000;background:#eef2f8;display:none}.dem-camada.vis{display:block}
      .dem-camada iframe{width:100%;height:100%;height:100dvh;border:0;display:block}body.dem-aberto{overflow:hidden}#abas [data-a="dem"]{white-space:nowrap}`;
    document.head.appendChild(s);
  }
  function enviar(m) { if (quadro && pronto) quadro.contentWindow.postMessage({ para: "sol-demandas", ...m }, ALVO); }
  function montar() {
    estilo();
    const k = modo() + "|" + (usuario() || "") + "|" + projeto();
    if (camada && chaveModo === k) return;
    if (!camada) {
      camada = document.createElement("div"); camada.className = "dem-camada"; camada.id = "dem-camada";
      camada.setAttribute("role", "dialog"); camada.setAttribute("aria-modal", "true"); camada.setAttribute("aria-label", "Demandas visuais");
      quadro = document.createElement("iframe"); quadro.title = "Demandas visuais (D6)"; quadro.allow = "microphone; fullscreen; clipboard-write";
      camada.appendChild(quadro); document.body.appendChild(camada);
    }
    // trocou a pessoa, o projeto ou saiu/entrou da demonstração: recarrega do zero (nada de uma pessoa aparece para outra)
    pronto = false; chaveModo = k; quadro.src = SRC + (SRC.includes("?") ? "&" : "?") + "embutido=1";
  }
  function abrir() {
    montar(); aberto = true; focoAntes = document.activeElement;
    camada.classList.add("vis"); document.body.classList.add("dem-aberto"); enviar(contexto());
    setTimeout(() => { try { quadro.focus(); } catch (_) {} }, 30);
    marcarAba(true); document.dispatchEvent(new CustomEvent("demandas:aberta"));
  }
  function fechar() {
    if (!camada || !aberto) return; aberto = false;
    camada.classList.remove("vis"); document.body.classList.remove("dem-aberto"); marcarAba(false);
    if (focoAntes && typeof focoAntes.focus === "function") try { focoAntes.focus(); } catch (_) {}
    document.dispatchEvent(new CustomEvent("demandas:fechada"));
  }
  const alternar = () => (aberto ? fechar() : abrir());

  // ---- a correção volta à marcação original (D6) ----
  function entregaNaMarcacao(dados) {
    const D6 = window.D6NoEstudio; if (!D6) { aviso("A aba Marcar alterações não está no Estúdio: a tela entregue ficou só nas demandas.", true); return; }
    if (!D6.quadro) D6.abrir();   // a marcação precisa estar carregada para receber a tela (fica atrás da camada)
    D6.enviar({ tipo: "entrega", dados });
  }
  const aviso = (t, erro) => { if (typeof window.aviso === "function") window.aviso(t, erro); };

  // ---- entradas ----
  document.addEventListener("keydown", (e) => {
    if (bate(e)) { e.preventDefault(); e.stopPropagation(); alternar(); return; }
    if (aberto && e.key === "Escape") { e.preventDefault(); e.stopPropagation(); fechar(); }
  }, true);
  function marcarAba(sim) { const b = document.querySelector('#abas [data-a="dem"]'); if (b) b.setAttribute("aria-pressed", String(sim)); }
  function garantirEntrada() {
    const ab = $("abas"); if (!ab || ab.querySelector('[data-a="dem"]')) return;
    const b = document.createElement("button"); b.type = "button"; b.dataset.a = "dem"; b.textContent = "Demandas visuais";
    b.title = `Transformar as marcações em demandas, em tela cheia (${ATALHO.texto})`;
    const ref = ab.querySelector('[data-a="cmp"]') || ab.querySelector('[data-a="cap"]') || ab.querySelector('[data-a="d6"]'); ab.insertBefore(b, ref ? ref.nextSibling : null);
    b.addEventListener("click", (e) => { e.stopPropagation(); abrir(); });   // não troca a aba ativa do painel do D7
  }
  window.addEventListener("message", (e) => {
    if (!quadro || e.source !== quadro.contentWindow || (ALVO !== "*" && e.origin !== ALVO)) return;
    const m = e.data || {}; if (m.fonte !== "sol-demandas") return;
    if (m.tipo === "pronto") { pronto = true; enviar(contexto()); }
    if (m.tipo === "fechar") fechar();
    if (m.tipo === "abrir_marcacao") { fechar(); if (window.D6NoEstudio) { window.D6NoEstudio.abrir(); if (m.revisao) window.D6NoEstudio.enviar({ tipo: "abrir", revisao: m.revisao }); } }
    if (m.tipo === "entrega") entregaNaMarcacao({ revisao: m.revisao, imagem: m.imagem, hash: m.hash, rotulo: m.rotulo, demanda: m.demanda, protocolo: m.protocolo, commit: m.commit });
    document.dispatchEvent(new CustomEvent("demandas:" + m.tipo, { detail: m }));
  });
  // a marcação mudou (carregou, importou a entrega, nova tela): manda as telas de novo, sem perder as demandas abertas
  ["d6:pronto", "d6:entrega_importada", "d6:importada"].forEach((ev) => document.addEventListener(ev, () => { if (aberto) enviar(contexto()); }));
  document.addEventListener("d6:recusada", (e) => { const d = e.detail || {}; if (d.entrega) aviso("A marcação recusou a tela entregue: " + (d.motivo || "?"), true); });
  function iniciar() { estilo(); garantirEntrada(); new MutationObserver(garantirEntrada).observe(document.body, { childList: true, subtree: true }); }

  window.DemandasNoEstudio = {
    abrir, fechar, alternar, atalho: ATALHO.texto, revisores: REVISORES.slice(), conexao: CONEXAO,
    /** só para a página das demandas (mesma origem), com o D4 real: o token da sessão nunca passa por postMessage */
    token: () => ler(() => sessao.access_token, null),   // eslint-disable-line no-undef
    apikey: () => ler(() => CONFIG.anon, null),   // eslint-disable-line no-undef
    idLogin: () => ler(() => sessao.user.id, null),   // eslint-disable-line no-undef — quem decide no C-2 do D4 é o id do login
    iap: () => ler(() => window.IAPSolutions || null, null),
    get aberto() { return aberto; }, get quadro() { return quadro; },
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", iniciar); else iniciar();
})();
