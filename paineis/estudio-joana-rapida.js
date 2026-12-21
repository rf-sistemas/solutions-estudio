/* Joana rápida no Estúdio (D7, 21/12/2026) — resposta progressiva pelo Supabase Realtime e medição na tela.
 *
 * Liga a conversa com a Joana do D5 (EstudioConversa 1.0.0) ao contrato do D1 ("Joana integral v1", 5b5eea1):
 *  - O D1 grava o texto em joana_memoria.rascunhos (protocolo, seq_origem, solicitante, texto, final, erro, atualizado_em) enquanto o
 *    modelo escreve; a RLS só entrega a linha a quem abriu o pedido; a tabela está na publicação supabase_realtime.
 *  - Aqui a linha vira evento para o componente do D5 (fontes.assinar), com a regra de evidência dele:
 *      linha sem texto        → "Joana analisando"     (a função começou a responder esta mensagem)
 *      linha com texto        → "Resposta em andamento" (trecho; o texto é acumulado, o mesmo que a função gravou)
 *      linha com erro         → "Falha de comunicação" (o erro gravado pela função)
 *      linha final            → NÃO é a resposta. A resposta definitiva é a resposta_joana gravada na cadeia do D4 (estudio_joana);
 *                               nessa hora a conversa relê a rota do D4 na mesma hora, sem esperar a próxima leitura.
 *    Confirmação técnica (recebimento) nunca vira resposta: a regra é a do D5/Central Hoje 2.3.0.
 *  - Sem linha, nada aparece: com a Joana integral desligada (joana_memoria.config ligada=false) a tela fica como na v18.
 *  - O SDK é o mesmo do conta.js (supabase-js 2.120.0, com integridade), carregado só quando há login e canal da Joana.
 *
 * Medição (pedido da Joana, 21/12 19:16Z): do toque em Enviar (ou Enter) até a resposta definitiva VISÍVEL na tela, neste aparelho.
 *  - toque: pointerdown/clique em #btEnv ou Enter na caixa (performance.now()).
 *  - registro: a bolha "Registrado para a Joana com o protocolo DEM-…" liga o toque ao protocolo.
 *  - 1º trecho visível: a bolha "escrevendo" com texto, dentro da área visível da conversa.
 *  - resposta visível: o cartão do D5 em "Resposta concluída" e a bolha da resposta com o texto inteiro desenhado e dentro da área visível.
 *  - O resultado aparece embaixo da bolha da resposta e fica em sessionStorage (sol_medicao_joana_v1; some ao fechar a aba e ao Sair).
 *
 * Só leitura: não grava no banco, não chama o Motor, não escreve na caixa de texto, não fala pela Joana.
 * Desligar: tirar a linha deste script (a conversa do D5 volta à leitura incremental da rota do D4).
 */
(function () {
  "use strict";
  if (window.EstudioJoanaRapida) return;
  const VERSAO = "1.0.0";
  const SDK = { src: "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/dist/umd/supabase.js",
    integrity: "sha384-52qrr4g2otI6DO3GY9aVkrMvpcIQmZsUFXzMF3SqV/x7cWDxfdXmNBaNj1lio1MV" };   // o mesmo do conta.js (teste JR-01)
  const TABELA = { schema: "joana_memoria", table: "rascunhos" };
  const CHAVE_MEDIDAS = "sol_medicao_joana_v1";
  const RE_PROT = /^DEM-\d{8}-[0-9A-Z]{8}$/;
  const RE_REG = /Registrado para a Joana com o protocolo (DEM-\d{8}-[0-9A-Z]{8})/;
  const g = (f, p) => { try { return f(); } catch (_) { return p; } };
  const $ = (id) => document.getElementById(id);

  /* ---------------- Realtime (contrato do D1) ---------------- */
  let sdkPromessa = null, cliente = null, tokenCliente = null;
  const canais = new Map();   // protocolo → { canal, estado, n }
  function sdk() {
    if (window.supabase && window.supabase.createClient) return Promise.resolve(window.supabase);
    if (!sdkPromessa) sdkPromessa = new Promise((ok, falha) => {
      const s = document.createElement("script"); s.src = SDK.src; s.integrity = SDK.integrity; s.crossOrigin = "anonymous";
      s.onload = () => (window.supabase && window.supabase.createClient ? ok(window.supabase) : falha(new Error("SDK")));
      s.onerror = () => { sdkPromessa = null; falha(new Error("SDK")); };
      document.head.appendChild(s);
    });
    return sdkPromessa;
  }
  // prévia (testes/joana-rapida/gerar-previa.mjs): só em modo demonstração e com o simulador da prévia na página; com login, nunca
  const previa = () => g(() => demo === true && window.SOL_PREVIA_JOANA_RAPIDA === true, false);
  const podeAssinar = () => previa() || g(() => !demo && !!(sessao && sessao.access_token) && typeof joanaAqui === "function" && joanaAqui(), false);
  async function obterCliente() {
    const S = await sdk(), token = g(() => sessao.access_token, null);
    if (!cliente) cliente = S.createClient(CONFIG.url, CONFIG.anon, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
    if (token && tokenCliente !== token) { await cliente.realtime.setAuth(token); tokenCliente = token; }
    return cliente;
  }

  /** linha de joana_memoria.rascunhos → eventos para o componente do D5 (puro; testado em JR-02). n = contador de trechos do protocolo. */
  function eventosDaLinha(r, n) {
    if (!r || !RE_PROT.test(String(r.protocolo || "")) || !Number.isFinite(Number(r.seq_origem))) return { eventos: [], final: false };
    const base = Number(r.seq_origem), em = r.atualizado_em || new Date().toISOString();
    // seq fracionário: maior que o da mensagem (seq_origem) e menor que o próximo evento real da cadeia; cada trecho tem o seu
    if (r.erro) return { eventos: [{ tipo: "impedimento", autor: "joana-integral", seq: base + 0.9, em, texto: "A Joana não conseguiu responder agora: " + String(r.erro).slice(0, 160), origem: "realtime" }], final: false };
    if (r.final) return { eventos: [], final: true };
    const texto = String(r.texto || "");
    if (!texto) return { eventos: [{ tipo: "analise", autor: "joana", seq: base + 0.0005, em, texto: "", origem: "realtime" }], final: false };
    return { eventos: [{ tipo: "resposta_joana", autor: "joana", natureza: "trecho", sequencia: n, seq: base + 0.001 + n * 1e-6, em, texto, origem: "realtime" }], final: false };
  }

  const rota = () => { const r = (document.querySelector("script[data-rota]") || {}).dataset?.rota || "estudio-joana"; return g(() => FUNC.replace(/\/$/, ""), "") + "/" + r + "/estudio/v1/pedidos"; };
  async function lerCadeia(prot) {
    const x = await fetch(rota() + "/" + encodeURIComponent(prot) + "?desde=0", { headers: { apikey: g(() => CONFIG.anon, ""), Authorization: "Bearer " + g(() => sessao.access_token, "") } });
    if (!x.ok) throw new Error("a rota da Joana respondeu " + x.status);
    return ((await x.json()) || {}).eventos || [];
  }
  /** a linha final chegou: a resposta definitiva já está (ou estará em instantes) na cadeia do D4 — relê na hora, algumas vezes */
  async function buscarDefinitiva(prot, aoChegar, tentativas = 8) {
    for (let i = 0; i < tentativas; i++) {
      try {
        const ev = await lerCadeia(prot); aoChegar(ev);
        if (window.EstudioConversa && ev.length && EstudioConversa.estadoDe(ev).estado === "concluida") return true;
      } catch (_) { /* a leitura normal do D5 continua como rede de segurança */ }
      await new Promise((ok) => setTimeout(ok, 250 * (i + 1)));
    }
    return false;
  }

  /** fontes.assinar do componente do D5: (protocolo, aoChegar(eventos)) → desligar */
  function assinar(prot, aoChegar) {
    if (!RE_PROT.test(String(prot)) || !podeAssinar()) return () => {};
    let parado = false;
    const reg = { canal: null, estado: "conectando", n: 0 };
    canais.set(prot, reg);
    // se o SDK não carregar (rede do tablet oscilando), tenta de novo algumas vezes; enquanto isso a leitura normal do D5 segue valendo
    const conectar = (tentativa) => obterCliente().then((c) => {
      if (parado) return;
      reg.canal = c.channel("joana-" + prot)
        .on("postgres_changes", { event: "*", ...TABELA, filter: "protocolo=eq." + prot }, ({ new: r }) => {
          if (parado || !r) return;
          const { eventos, final } = eventosDaLinha(r, r.texto ? ++reg.n : reg.n);
          if (eventos.length) aoChegar(eventos);
          if (final) buscarDefinitiva(prot, aoChegar);
        })
        .subscribe((st) => { reg.estado = String(st || "").toLowerCase(); });
    }).catch(() => { reg.estado = "sem_sdk"; if (!parado && tentativa < 3) setTimeout(() => { if (!parado) conectar(tentativa + 1); }, 5000 * (tentativa + 1)); });
    conectar(0);
    return () => { parado = true; canais.delete(prot); if (reg.canal && cliente) g(() => cliente.removeChannel(reg.canal)); };
  }

  /* ---------------- medição: toque em Enviar → resposta definitiva visível ---------------- */
  const toques = [];        // toques ainda sem protocolo
  const medidas = new Map(); // protocolo → medida
  const agoraMs = () => performance.now();
  function ler() { return g(() => JSON.parse(sessionStorage.getItem(CHAVE_MEDIDAS) || "[]"), []); }
  function guardar(m) {
    const lista = ler().filter((x) => x.protocolo !== m.protocolo); lista.push(m);
    g(() => sessionStorage.setItem(CHAVE_MEDIDAS, JSON.stringify(lista.slice(-50))));
  }
  function aoTocar() {
    const t = $("txt"); if (!t || !String(t.value || "").trim()) return;
    if (toques.length && agoraMs() - toques[toques.length - 1].t0 < 400) return;   // pointerdown + click do mesmo toque
    toques.push({ t0: agoraMs(), toque_em: new Date().toISOString(), pessoa: g(() => sessao.user.email.split("@")[0], null) });
    if (toques.length > 5) toques.shift();
  }
  function visivel(el) {
    if (!el || !el.isConnected) return false;
    const b = el.getBoundingClientRect(); if (!b.width || !b.height) return false;
    const area = ($("msgs") || document.documentElement).getBoundingClientRect();
    const topo = Math.max(0, area.top), base = Math.min(innerHeight, area.bottom);
    return b.bottom > topo && b.top < base && b.right > 0 && b.left < innerWidth;
  }
  const bolhaDe = (prot) => [...document.querySelectorAll(".ec-bolha, .m.joana")].reverse().find((b) => String(b.dataset.joanaId || "").startsWith(prot + "#")) || null;
  const s1 = (ms) => (ms / 1000).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + " s";
  function rotulo(m) {
    return `Neste aparelho: toque em Enviar → resposta completa na tela em ${s1(m.resposta_visivel_ms)}`
      + (m.primeiro_trecho_ms != null ? ` (1º trecho em ${s1(m.primeiro_trecho_ms)})` : "") + ".";
  }
  function marcar(b, m) {
    let s = b.querySelector(".ejr-medida");
    if (!s) { s = document.createElement("small"); s.className = "ejr-medida"; b.appendChild(s); }
    const t = rotulo(m); if (s.textContent !== t) s.textContent = t;
    s.dataset.ms = String(Math.round(m.resposta_visivel_ms));
  }
  function vigiar() {
    for (const [prot, m] of medidas) {
      if (m.resposta_visivel_ms != null) { const b = bolhaDe(prot); if (b) marcar(b, m); continue; }
      const b = bolhaDe(prot); if (!b || !visivel(b)) continue;
      const corpo = b.querySelector(".corpo"), texto = corpo ? corpo.textContent || "" : "";
      const escrevendo = b.classList.contains("ec-escrevendo");
      if (m.primeiro_trecho_ms == null && escrevendo && texto.length) m.primeiro_trecho_ms = agoraMs() - m.t0;
      const card = document.querySelector(`.ec-cartao[data-protocolo="${prot}"] .ec-rot[data-estado="concluida"]`);
      const inteira = corpo && (!corpo.dataset.alvo || corpo.dataset.alvo === texto) && texto.length > 0;
      // definitiva: o cartão do D5 em "Resposta concluída" e o texto inteiro desenhado; sem o componente do D5, a bolha do D7 (já definitiva)
      const definitiva = window.EstudioConversa ? (!!card && !escrevendo && inteira) : (b.classList.contains("joana") && !b.classList.contains("ec-bolha") && texto.length > 0);
      if (definitiva) {
        m.resposta_visivel_ms = agoraMs() - m.t0; m.resposta_em = new Date().toISOString();
        const reg = canais.get(prot); m.via = reg && reg.estado === "subscribed" ? "realtime" : "leitura da rota";
        const { t0, ...salvo } = m; guardar(salvo); marcar(b, m);
        document.dispatchEvent(new CustomEvent("estudio:joana-medida", { detail: salvo }));
      }
    }
  }
  function aoMudarFio(muts) {
    for (const mu of muts) for (const n of mu.addedNodes) {
      if (!(n instanceof HTMLElement) || !n.classList.contains("m")) continue;
      const k = ((n.querySelector(".corpo") || n).textContent || "").match(RE_REG);
      if (k && !medidas.has(k[1]) && toques.length) {
        const t = toques.pop(); toques.length = 0;   // o toque mais recente é o deste envio; toques antigos (ex.: Motor) não contam
        if (agoraMs() - t.t0 > 60000) continue;
        medidas.set(k[1], { protocolo: k[1], t0: t.t0, toque_em: t.toque_em, registro_ms: agoraMs() - t.t0, primeiro_trecho_ms: null, resposta_visivel_ms: null });
      }
    }
  }
  let ligado = false, obs = null, laco = null;
  function iniciarMedicao() {
    if (ligado) return; ligado = true;
    const css = document.createElement("style");
    css.textContent = ".ejr-medida{display:block;margin-top:6px;font-size:12px;color:var(--cinza2,#5b6b8c);font-weight:600}";
    document.head.appendChild(css);
    document.addEventListener("pointerdown", (e) => { if (e.target && e.target.closest && e.target.closest("#btEnv")) aoTocar(); }, true);
    document.addEventListener("click", (e) => { if (e.target && e.target.closest && e.target.closest("#btEnv")) aoTocar(); }, true);
    document.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey && e.target && e.target.id === "txt") aoTocar(); }, true);
    obs = new MutationObserver(aoMudarFio); obs.observe(document.body, { childList: true, subtree: true });
    laco = setInterval(vigiar, 50);
  }
  function limpar() { medidas.clear(); toques.length = 0; g(() => sessionStorage.removeItem(CHAVE_MEDIDAS)); for (const [p] of canais) canais.delete(p); }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", iniciarMedicao); else iniciarMedicao();
  window.EstudioJoanaRapida = {
    VERSAO, SDK, TABELA, eventosDaLinha, assinar, limpar,
    fontes: () => ({ assinar }),
    medidas: () => ler(), canais: () => [...canais].map(([p, r]) => ({ protocolo: p, estado: r.estado })),
  };
})();
