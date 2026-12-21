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
  const VERSAO = "1.1.0";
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

  /** fontes.assinar do componente do D5: (protocolo, aoChegar(eventos)) → desligar
   *  21/12 (teste real DEM-20261221-FPQS6ZSW): o Realtime do HML estava "frio" e só ficou pronto depois da linha gravada; a linha se perdeu.
   *  Por isso: (1) ao ficar SUBSCRIBED relê a cadeia na hora; (2) erro/queda do canal reconecta; (3) o canal ainda não liberado
   *  (login ou canal da Joana carregando) tenta de novo em vez de desistir; (4) cada envio tem a sua leitura rápida (vigiarEnvio). */
  let nCanal = 0;
  function assinar(prot, aoChegar) {
    if (!RE_PROT.test(String(prot))) return () => {};
    const anterior = canais.get(prot); if (anterior) anterior.parar();
    let parado = false;
    const reg = { canal: null, estado: "aguardando", n: 0, aoChegar, parar: null };
    canais.set(prot, reg);
    const relerAgora = () => lerCadeia(prot).then((ev) => { if (!parado && ev.length) aoChegar(ev); }).catch(() => {});
    const conectar = (tentativa) => {
      if (parado) return;
      if (!podeAssinar()) { if (tentativa < 30) setTimeout(() => conectar(tentativa + 1), 1000); return; }   // login/canal ainda carregando
      reg.estado = "conectando";
      obterCliente().then((c) => {
        if (parado) return;
        if (reg.canal) g(() => c.removeChannel(reg.canal));
        const ch = c.channel("joana-" + prot + "-" + (++nCanal));   // nome único: nunca reaproveita um canal já inscrito
        reg.canal = ch;
        ch.on("postgres_changes", { event: "*", ...TABELA, filter: "protocolo=eq." + prot }, ({ new: r }) => {
          if (parado || !r) return;
          reg.ultima_linha_em = Date.now();
          const { eventos, final } = eventosDaLinha(r, r.texto ? ++reg.n : reg.n);
          if (Number.isFinite(Number(r.seq_origem))) ligarSeq(prot, Number(r.seq_origem));
          if (eventos.length) aoChegar(eventos);
          if (final) buscarDefinitiva(prot, aoChegar);
        }).subscribe((st) => {
          if (parado || reg.canal !== ch) return;
          reg.estado = String(st || "").toLowerCase();
          if (st === "SUBSCRIBED") relerAgora();                               // o que foi gravado antes de o canal ficar pronto
          else if (st === "CHANNEL_ERROR" || st === "TIMED_OUT" || st === "CLOSED") {
            const espera = Math.min(30000, 2000 * 2 ** Math.min(tentativa, 4));
            setTimeout(() => { if (!parado && reg.canal === ch) conectar(tentativa + 1); }, espera);
          }
        });
      }).catch(() => { reg.estado = "sem_sdk"; if (!parado && tentativa < 3) setTimeout(() => conectar(tentativa + 1), 5000 * (tentativa + 1)); });
    };
    conectar(0);
    reg.parar = () => { parado = true; if (canais.get(prot) === reg) canais.delete(prot); if (reg.canal && cliente) g(() => cliente.removeChannel(reg.canal)); };
    return reg.parar;
  }

  /** leitura rápida da rota do D4 para UM envio: 1 s nos primeiros 20 s, depois 2 s até 2 min, até a resposta definitiva desse envio.
   *  É a garantia quando o Realtime falha, demora a conectar ou a Joana integral está desligada para o projeto. */
  function vigiarEnvio(m) {
    const inicio = Date.now();
    const passo = async () => {
      if (!medidas.has(m.id) || m.fim) return;
      const dt = Date.now() - inicio; if (dt > 120000) return;
      try {
        const ev = await lerCadeia(m.protocolo), reg = canais.get(m.protocolo);
        if (reg && reg.aoChegar && ev.length) reg.aoChegar(ev);
        identificar(m, ev);
        if (m.seq_resposta != null && !reg) m.fim = true;   // sem o componente do D5: a resposta já está na cadeia; a medição continua na tela
      } catch (_) {}
      if (m.seq_resposta == null) setTimeout(passo, dt < 20000 ? 1000 : 2000);
    };
    setTimeout(passo, 300);
  }

  /* ---------------- medição: toque em Enviar → resposta definitiva visível (por protocolo E sequência) ---------------- */
  const toques = [];        // toques ainda sem protocolo
  const medidas = new Map(); // id (protocolo@toque) → medida
  const agoraMs = () => performance.now();
  const META_MS = 15000;
  function ler() { return g(() => JSON.parse(sessionStorage.getItem(CHAVE_MEDIDAS) || "[]"), []); }
  function guardar(m) {
    const lista = ler().filter((x) => x.id !== m.id); lista.push(m);
    g(() => sessionStorage.setItem(CHAVE_MEDIDAS, JSON.stringify(lista.slice(-50))));
  }
  function aoTocar() {
    const t = $("txt"); if (!t || !String(t.value || "").trim()) return;
    if (toques.length && agoraMs() - toques[toques.length - 1].t0 < 400) return;   // pointerdown + click do mesmo toque
    toques.push({ t0: agoraMs(), toque_em: new Date().toISOString(), texto: String(t.value).trim(), pessoa: g(() => sessao.user.email.split("@")[0], null) });
    if (toques.length > 5) toques.shift();
  }
  const pendentesDe = (prot) => [...medidas.values()].filter((m) => m.protocolo === prot && !m.fim);
  /** a linha do Realtime diz a sequência da mensagem que está sendo respondida */
  function ligarSeq(prot, seq) {
    const p = pendentesDe(prot).filter((m) => m.seq_mensagem == null && seq > m.seq_base); if (p.length) p[p.length - 1].seq_mensagem = seq;
  }
  /** pela cadeia do D4: qual é a mensagem deste envio (mesmo texto, depois da base) e qual resposta definitiva é dela */
  function identificar(m, ev) {
    const minhas = ev.filter((e) => (e.tipo === "pedido" || e.tipo === "mensagem_solicitante") && e.seq > m.seq_base);
    if (m.seq_mensagem == null) { const x = minhas.filter((e) => String(e.texto || "").trim() === m.texto).pop() || (minhas.length === 1 ? minhas[0] : null); if (x) m.seq_mensagem = x.seq; }
    if (m.seq_mensagem == null || !window.EstudioConversa) return;
    const ate = ev.filter((e) => e.seq <= m.seq_mensagem || !(e.tipo === "pedido" || e.tipo === "mensagem_solicitante"));   // não deixa a próxima mensagem "roubar" a resposta
    const st = EstudioConversa.estadoDe(ate);
    if (st.final && st.mensagem && st.mensagem.seq === m.seq_mensagem) m.seq_resposta = st.final.seq;
  }
  function visivel(el) {
    if (!el || !el.isConnected) return false;
    const b = el.getBoundingClientRect(); if (!b.width || !b.height) return false;
    const area = ($("msgs") || document.documentElement).getBoundingClientRect();
    const topo = Math.max(0, area.top), base = Math.min(innerHeight, area.bottom);
    return b.bottom > topo && b.top < base && b.right > 0 && b.left < innerWidth;
  }
  const seqDe = (id, prot) => { const s = String(id || ""); return s.startsWith(prot + "#") ? Number(s.slice(prot.length + 1)) : NaN; };
  /** bolhas de resposta deste protocolo (do D5 ou do D7) com o maior seq que carregam */
  function bolhasDe(prot) {
    return [...document.querySelectorAll("#fio .m.joana, #fio .ec-bolha")].map((b) => {
      const ids = [b.dataset.joanaId, ...[...b.querySelectorAll("i[data-joana-id]")].map((i) => i.dataset.joanaId)].map((x) => seqDe(x, prot)).filter(Number.isFinite);
      return ids.length ? { b, seq: seqDe(b.dataset.joanaId, prot), ids } : null;
    }).filter(Boolean);
  }
  const baseDe = (prot) => bolhasDe(prot).reduce((a, x) => Math.max(a, ...x.ids.filter(Number.isInteger)), 0);
  const s1 = (ms) => (ms / 1000).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + " s";
  function rotulo(m) {
    return `Neste aparelho: toque em Enviar → resposta completa na tela em ${s1(m.resposta_visivel_ms)}`
      + (m.primeiro_trecho_ms != null ? ` (1º trecho em ${s1(m.primeiro_trecho_ms)})` : "")
      + (m.resposta_visivel_ms > META_MS ? " · acima da meta de 15 s" : "") + ".";
  }
  function marcar(b, m) {
    let s = b.querySelector(".ejr-medida");
    if (!s) { s = document.createElement("small"); s.className = "ejr-medida"; b.appendChild(s); }
    const t = rotulo(m); if (s.textContent !== t) s.textContent = t;
    s.dataset.ms = String(Math.round(m.resposta_visivel_ms)); s.dataset.protocolo = m.protocolo; s.dataset.seq = String(m.seq_resposta ?? "");
  }
  function vigiar() {
    for (const m of medidas.values()) {
      if (m.fim && m.resposta_visivel_ms != null) { const x = bolhasDe(m.protocolo).find((x) => x.ids.includes(m.seq_resposta)); if (x) marcar(x.b, m); continue; }
      if (m.resposta_visivel_ms != null) continue;
      const minimo = m.seq_mensagem != null ? m.seq_mensagem : m.seq_base;
      const dela = bolhasDe(m.protocolo).filter((x) => x.ids.some((s) => s > minimo));
      for (const { b, ids } of dela) {
        if (!visivel(b)) continue;
        const corpo = b.querySelector(".corpo"), texto = corpo ? corpo.textContent || "" : "";
        const escrevendo = b.classList.contains("ec-escrevendo");
        if (m.primeiro_trecho_ms == null && escrevendo && texto.length) m.primeiro_trecho_ms = agoraMs() - m.t0;
        const inteira = !!corpo && (!corpo.dataset.alvo || corpo.dataset.alvo === texto) && texto.length > 0;
        // definitiva: seq inteiro (evento da cadeia do D4) depois da mensagem deste envio; a do D5 já não está "escrevendo" e está inteira
        const seqDef = ids.filter((s) => Number.isInteger(s) && s > minimo && (m.seq_resposta == null || s === m.seq_resposta));
        if (!seqDef.length || escrevendo || !inteira) continue;
        if (m.seq_mensagem == null && m.seq_resposta == null) continue;   // sem saber qual mensagem é esta, não mede (não inventa)
        m.seq_resposta = m.seq_resposta ?? Math.min(...seqDef);
        m.resposta_visivel_ms = agoraMs() - m.t0; m.resposta_em = new Date().toISOString(); m.fim = true;
        const reg = canais.get(m.protocolo); m.via = reg && reg.estado === "subscribed" && reg.ultima_linha_em ? "realtime" : "leitura da rota";
        m.dentro_da_meta = m.resposta_visivel_ms <= META_MS;
        const { t0, texto: _t, ...salvo } = m; guardar(salvo); marcar(b, m);
        document.dispatchEvent(new CustomEvent("estudio:joana-medida", { detail: salvo }));
        break;
      }
    }
  }
  function aoMudarFio(muts) {
    for (const mu of muts) for (const n of mu.addedNodes) {
      if (!(n instanceof HTMLElement) || !n.classList.contains("m")) continue;
      const k = ((n.querySelector(".corpo") || n).textContent || "").match(RE_REG);
      if (!k || !toques.length) continue;
      const t = toques.pop(); toques.length = 0;   // o toque mais recente é o deste envio; toques antigos (ex.: Motor) não contam
      if (agoraMs() - t.t0 > 60000) continue;
      const m = { id: k[1] + "@" + Math.round(t.t0), protocolo: k[1], t0: t.t0, toque_em: t.toque_em, texto: t.texto, seq_base: baseDe(k[1]),
        seq_mensagem: null, seq_resposta: null, registro_ms: agoraMs() - t.t0, primeiro_trecho_ms: null, resposta_visivel_ms: null };
      medidas.set(m.id, m); vigiarEnvio(m);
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
  function limpar() { medidas.clear(); toques.length = 0; g(() => sessionStorage.removeItem(CHAVE_MEDIDAS)); for (const [, r] of canais) g(() => r.parar()); canais.clear(); }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", iniciarMedicao); else iniciarMedicao();
  window.EstudioJoanaRapida = {
    VERSAO, SDK, TABELA, eventosDaLinha, assinar, limpar,
    fontes: () => ({ assinar }),
    medidas: () => ler(), canais: () => [...canais].map(([p, r]) => ({ protocolo: p, estado: r.estado })), META_MS,
  };
})();
