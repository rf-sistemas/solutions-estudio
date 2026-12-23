/* "Comunicação da Joana" no Solutions Estúdio (D6, 21/12/2026) — ponte de 1 linha, aplicada pelo D7. SÓ LEITURA.
 *
 *  - Acrescenta o item "Comunicação da Joana" no menu de gestão (depois de "Conversas"), com o número de mensagens que pedem atenção.
 *  - NÃO escreve nada na conversa: nenhum cartão, bolha, aviso ou som. O D5 (conversa) e o D7 (Joana rápida) continuam como estão.
 *  - Lê: a rota do D4 (GET pedidos e eventos, com a sessão da pessoa), a medição do D7 (EstudioJoanaRapida.medidas() e o evento
 *    "estudio:joana-medida") e os envios guardados do D8 (SolCanalJoana.pendentes). O texto das mensagens é descartado na leitura:
 *    só seq, tipo, autor, hora, a quantidade de anexos e o vínculo entre mensagem e resposta (responde_a e acompanhamento) vão ao painel. O painel (iframe da mesma origem) nunca recebe token.
 *  - No aparelho fica só a medição (protocolo, horários e milissegundos), em localStorage "sol-d6-comunicacao-v1:<pessoa>"; o Sair apaga (regra /^sol-d6-/ do D7).
 *  - Ritmo: painel aberto = a cada 5 s com mensagem em espera, senão no intervalo escolhido; fechado = 15 s com espera, senão data-intervalo (60 s). Aba oculta não lê.
 *
 * Atributos: data-comunicacao (página do painel) · data-intervalo (s) · data-meta (s, 15) · data-sem-resposta (s, 120) ·
 *   data-servidor="rpc/joana_comunicacao" liga a função proposta ao D1 (sql/); sem ela, o painel diz que as falhas internas da função não são visíveis ·
 *   data-conversa-limpa="1" esconde da conversa a linha técnica "Neste aparelho: toque em Enviar → …" do D7 (a medição continua; o número passa a ficar só aqui).
 * Reversão: tirar a linha.
 */
(function () {
  "use strict";
  if (window.ComunicacaoNoEstudio) return;
  const ds = (document.currentScript && document.currentScript.dataset) || {};
  const SRC = ds.comunicacao || "aprovacao-visual/comunicacao/index.html", ROTULO = "Comunicação da Joana", VISTA = "comunicacao";
  const seg = (v, padrao, min, max) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? Math.min(max, Math.max(min, n)) : padrao; };
  const META_MS = seg(ds.meta, 15, 1, 600) * 1000, LIMITE_MS = seg(ds.semResposta, 120, 15, 86400) * 1000, FUNDO_S = seg(ds.intervalo, 60, 30, 3600);
  const RPC = /^rpc\/[a-z_]+$/.test(ds.servidor || "") ? ds.servidor : "";
  const DIAS = 30, NAO_EXIBIDA_MS = 10000, ESCOLHAS = [15, 30, 60, 300];
  const ICONE = '<path d="M21 11a8 8 0 0 1-11.6 7.1L4 19l1-4.4A8 8 0 1 1 21 11z"/><path d="M13 7v4l2.5 1.5"/>';
  const ALVO = location.origin && location.origin !== "null" ? location.origin : "*";
  const g = (f, p) => { try { const v = f(); return v === undefined ? p : v; } catch (_) { return p; } };
  /* global MENU, VISTAS, I, E, desenharMenu, demo, sessao, rest, ir, FUNC, CONFIG, joanaAqui, ComunicacaoJoana */

  const cadeias = new Map();        // protocolo → { projeto, criado_em, seq, eventos:[{seq,tipo,autor,em}] }
  const ausencias = [];             // [ini, fim] em que a conversa não estava à vista (relógio do aparelho)
  const esperandoTela = new Map();  // "prot#seq" → { desde, confirmada }
  const vistas = new Set();         // "prot#seq" de resposta que já apareceu na conversa (a tela pode trocar a bolha depois)
  const quedas = [];
  let quadro = null, medidas = null, dono = null, servidor = null, ultima = null, lendo = null, proxima = 0, falhas = 0, vivoAte = 0, abertoS = 30, voltas = 0, fontes = [], leituraEm = null;
  const inicio = Date.now();

  const demonstracao = () => g(() => demo === true, false);
  const ligado = () => !demonstracao() && !!g(() => sessao.access_token, null) && g(() => typeof joanaAqui === "function" && joanaAqui(), false) === true;
  const pessoa = () => g(() => sessao.user.id || sessao.user.email, null) || "sessao";
  const naConversa = () => document.visibilityState === "visible" && g(() => E.vista, null) === "conversa";
  const aberto = () => !!(quadro && quadro.isConnected);

  /* ---------- medição do aparelho ---------- */
  const chave = () => "sol-d6-comunicacao-v1:" + pessoa();
  const CAMPOS = ["protocolo", "toque_em", "registro_ms", "primeiro_trecho_ms", "resposta_visivel_ms", "resposta_em", "seq_mensagem", "seq_resposta", "via", "fora_ms"];
  function carregarMedidas() {
    if (dono !== pessoa()) { if (dono) { cadeias.clear(); esperandoTela.clear(); vistas.clear(); servidor = null; } dono = pessoa(); medidas = g(() => JSON.parse(localStorage.getItem(chave()) || "[]"), []); if (!Array.isArray(medidas)) medidas = []; }
    for (const m of g(() => window.EstudioJoanaRapida.medidas(), []) || []) guardar(m, false);
  }
  function foraEntre(a, b) { let t = 0; for (const [i, f] of ausencias) t += Math.max(0, Math.min(b, f ?? Date.now()) - Math.max(a, i)); return t; }
  function guardar(m, aoVivo) {
    if (!m || !m.protocolo || !m.toque_em || !Number.isFinite(Number(m.resposta_visivel_ms))) return;
    if (medidas.some((x) => x.protocolo === m.protocolo && x.toque_em === m.toque_em)) return;
    const x = {}; for (const c of CAMPOS) if (m[c] !== undefined && m[c] !== null) x[c] = typeof m[c] === "number" ? Math.round(m[c]) : m[c];   // nunca o texto nem o nome da pessoa
    if (aoVivo || Date.parse(m.toque_em) >= inicio) { const t0 = Date.parse(m.toque_em); x.fora_ms = Math.round(foraEntre(t0, t0 + Number(m.resposta_visivel_ms))); }
    medidas.push(x);
    const corte = Date.now() - DIAS * 864e5; medidas = medidas.filter((y) => Date.parse(y.toque_em) >= corte).slice(-500);
    g(() => localStorage.setItem(chave(), JSON.stringify(medidas)));
  }
  document.addEventListener("estudio:joana-medida", (e) => { if (!ligado()) return; carregarMedidas(); guardar(e.detail, true); proxima = 0; });
  document.addEventListener("click", (e) => { if (e.target && e.target.closest && e.target.closest("#btEnv")) vigiarEnvio(); }, true);
  document.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey && e.target && e.target.id === "txt") vigiarEnvio(); }, true);
  function vigiarEnvio() { vivoAte = Date.now() + LIMITE_MS + 30000; proxima = Math.min(proxima || Infinity, Date.now() + 4000); }

  /* ---------- leitura da rota do D4 (o texto é descartado aqui) ---------- */
  const base = () => FUNC.replace(/\/$/, "") + "/" + (g(() => document.querySelector("script[data-rota]").dataset.rota, null) || "estudio-joana") + "/estudio/v1/pedidos";
  async function get(url) {
    const r = await fetch(url, { headers: { apikey: CONFIG.anon, Authorization: "Bearer " + sessao.access_token }, cache: "no-store" });
    if (!r.ok) throw new Error("a rota da Joana respondeu " + r.status); return r.json();
  }
  const seqOk = (v) => (/^[1-9]\d{0,17}$/.test(String(v ?? "")) ? Number(v) : null);
  function limpo(e) {
    const d = e.dados || {}, x = { seq: Number(e.seq), tipo: String(e.tipo || ""), autor: String(e.autor || ""), em: String(e.em || "") }, n = e.natureza || d.natureza, ra = seqOk(e.responde_a ?? d.responde_a), a = e.acompanhamento;
    if (n) x.natureza = String(n);
    if (e.parcial === true || d.parcial === true) x.parcial = true;
    if (typeof e.definitiva === "boolean") x.definitiva = e.definitiva;
    if (ra !== null) x.responde_a = ra;
    if (a && typeof a === "object") { x.acompanhamento = { estado: String(a.estado || "") }; if (seqOk(a.resposta) !== null) x.acompanhamento.resposta = seqOk(a.resposta); if (a.recebida_tecnicamente_em) x.acompanhamento.recebida_tecnicamente_em = String(a.recebida_tecnicamente_em); }
    if (Array.isArray(e.anexos) && e.anexos.length) x.anexos = e.anexos.length;   // nunca nome, hash ou transcrição
    return x;
  }
  /** de onde ler: o acompanhamento muda na própria mensagem DEPOIS de lida; enquanto ela não fecha, é lida de novo */
  function desdeDe(c, completa) {
    const corte = Date.now() - 864e5, abertas = c.eventos.filter((e) => e.autor === "solicitante" && Date.parse(e.em) >= corte && (e.acompanhamento ? !["respondida", "tratada"].includes(e.acompanhamento.estado) : completa));
    return abertas.reduce((a, e) => Math.min(a, e.seq - 1), c.seq);
  }
  async function lerCadeias() {
    const lista = (await get(base())).pedidos || [];
    const ordenada = lista.filter((p) => p && p.protocolo).sort((a, b) => String(b.criado_em).localeCompare(String(a.criado_em)));
    const completa = voltas++ % 10 === 0, abertas = new Set((ultima ? ultima.mensagens : []).filter((x) => x.aberta_ms !== null || x.vinculo === "incerto" && Date.now() - Date.parse(x.em) < 36e5).map((x) => x.protocolo));
    const alvo = ordenada.filter((p, i) => completa ? i < 60 : i < 8 || !cadeias.has(p.protocolo) && i < 60 || abertas.has(p.protocolo));   // conversa antiga pode ganhar mensagem nova: leitura completa a cada 10 voltas
    for (let i = 0; i < alvo.length; i += 4) await Promise.all(alvo.slice(i, i + 4).map(async (p) => {
      const c = cadeias.get(p.protocolo) || { projeto: String(p.projeto || ""), criado_em: p.criado_em, seq: 0, eventos: [] };
      const d = await get(base() + "/" + encodeURIComponent(p.protocolo) + "?desde=" + desdeDe(c, completa));
      for (const e of (d.eventos || []).map(limpo)) if (Number.isFinite(e.seq)) { const i = c.eventos.findIndex((x) => x.seq === e.seq); if (i < 0) c.eventos.push(e); else c.eventos[i] = e; }
      c.seq = c.eventos.reduce((a, e) => Math.max(a, e.seq), c.seq); cadeias.set(p.protocolo, c);
    }));
    for (const k of cadeias.keys()) if (!lista.some((p) => p.protocolo === k)) cadeias.delete(k);
  }
  function analisar() {
    if (!window.ComunicacaoJoana) return null;
    const corte = Date.now() - DIAS * 864e5;
    ultima = ComunicacaoJoana.analisar({ agora: new Date().toISOString(), config: { metaMs: META_MS, semRespostaMs: LIMITE_MS }, medidas: medidas || [], servidor, rota: { quedas },
      protocolos: [...cadeias].map(([protocolo, c]) => ({ protocolo, projeto: c.projeto, eventos: c.eventos })),
      pendentes: (g(() => window.SolCanalJoana.pendentes(), []) || []).map((x) => ({ em: x.em, projeto: x.projeto })),
      naoExibidas: [...esperandoTela].filter(([, v]) => v.confirmada).map(([k, v]) => ({ protocolo: k.split("#")[0], seq: Number(k.split("#")[1]), desde: new Date(v.desde).toISOString() })) });
    ultima.mensagens = ultima.mensagens.filter((x) => Date.parse(x.em) >= corte || x.aberta_ms !== null);
    conferirTela(); contar(); return ultima;
  }
  async function ler() {
    if (lendo) return lendo;
    lendo = (async () => {
      if (!ligado()) { enviarAviso(); return; }
      carregarMedidas(); fontes = [];
      try {
        await lerCadeias(); leituraEm = new Date().toISOString();
        const q = quedas[quedas.length - 1]; if (q && !q.ate) q.ate = leituraEm;
        falhas = 0; fontes.push({ nome: "Registros da conversa (rota do D4)", situacao: "ok", detalhe: cadeias.size + " protocolo(s)" });
      } catch (e) {
        const erro = e instanceof TypeError ? "sem conexão com a rota da Joana" : String((e && e.message) || e).slice(0, 80);
        if (++falhas === 2) quedas.push({ de: new Date().toISOString(), ate: null, erro }); if (quedas.length > 20) quedas.shift();
        fontes.push({ nome: "Registros da conversa (rota do D4)", situacao: "falha", detalhe: erro + (leituraEm ? "; mantida a última leitura boa" : "") });
      }
      if (RPC) try {
        const s = await rest(RPC + "?horas=" + DIAS * 24); if (!s || s.formato !== "COMUNICACAO-SERVIDOR/1" || !Array.isArray(s.mensagens)) throw new Error("formato não reconhecido");
        servidor = { ...s, lido_em: new Date().toISOString() }; fontes.push({ nome: "Função da Joana (D1)", situacao: "ok", detalhe: s.mensagens.length + " mensagem(ns)" });
      } catch (e) { servidor = null; fontes.push({ nome: "Função da Joana (D1)", situacao: "falha", detalhe: String((e && e.message) || e).slice(0, 80) }); }
      else fontes.push({ nome: "Função da Joana (D1)", situacao: "pendente", detalhe: "erro interno da função aparece aqui como “sem resposta”, sem o motivo" });
      const n = (medidas || []).length;
      fontes.push(window.EstudioJoanaRapida ? { nome: "Medição na tela (D7)", situacao: "ok", detalhe: n + " neste aparelho" } : { nome: "Medição na tela (D7)", situacao: "falha", detalhe: "módulo ausente; só o tempo de servidor é medido" });
      analisar(); entregar();
    })().catch((e) => console.warn("comunicação da Joana:", e)).finally(() => {
      lendo = null; const espera = Date.now() < vivoAte || !!(ultima && ultima.mensagens.some((x) => x.situacao === "aguardando" || x.situacao === "atraso_em_curso") || ultima && ultima.conjuntos.some((g) => g.situacao === "aguardando"));
      proxima = Date.now() + 1000 * (falhas ? Math.min(60, 5 * 2 ** Math.min(falhas - 1, 4)) : aberto() ? (espera ? 5 : abertoS) : espera ? 15 : FUNDO_S);
    });
    return lendo;
  }

  /* ---------- resposta gravada × conversa aberta ---------- */
  function conferirTela() {
    if (!ultima || !naConversa()) return;
    const proj = g(() => E.projeto.id, null), agora = Date.now(); let mudou = false;
    for (const x of ultima.mensagens) {
      if (x.projeto !== proj || Date.parse(x.em) < inicio - 5000) continue;   // só o que foi enviado com esta página aberta
      for (const seq of x.resposta_seq !== null ? [x.resposta_seq] : x.candidatas) {
      const k = x.protocolo + "#" + seq; if (vistas.has(k)) continue;
      const naTela = [...document.querySelectorAll('#fio [data-joana-id="' + CSS.escape(k) + '"]')].some((b) => !b.closest("[hidden]")), v = esperandoTela.get(k);
      if (naTela) { vistas.add(k); if (v) { esperandoTela.delete(k); mudou = mudou || v.confirmada; } }
      else if (!v) esperandoTela.set(k, { desde: agora, confirmada: false });
      else if (!v.confirmada && agora - v.desde >= NAO_EXIBIDA_MS) { v.confirmada = true; mudou = true; }
      }
    }
    if (mudou) { analisar(); entregar(); }
  }
  function contar() {   // o número no menu usa o contador que o Estúdio já tem
    const n = ultima ? ultima.alertas : 0;
    g(() => { if (!E.cont) E.cont = {}; if ((E.cont[VISTA] || 0) !== n) { E.cont[VISTA] = n; desenharMenu(); } });
  }

  /* ---------- painel ---------- */
  const mandar = (m) => { if (aberto() && quadro.contentWindow) quadro.contentWindow.postMessage(m, ALVO); };
  const enviarAviso = () => mandar({ tipo: "comunicacao:aviso", texto: demonstracao() ? "Modo demonstração do Estúdio: entre com a sua conta para ver a comunicação real." : "O canal da Joana não está ligado para esta conta. Nada a monitorar aqui." });
  const entregar = () => { if (ultima) mandar({ tipo: "comunicacao:dados", analise: ultima, fontes, leituraEm, intervaloS: abertoS, projetos: g(() => E.projetos.map((p) => ({ id: p.id, nome: p.nome })), []) }); };
  async function vista(v) {
    v.innerHTML = `<iframe title="${ROTULO}" src="${SRC}?modo=estudio" style="border:0;width:100%;height:calc(100dvh - 60px - 36px);min-height:420px;display:block;border-radius:14px;background:#eef2f8"></iframe>`;
    quadro = v.querySelector("iframe");
  }
  window.addEventListener("message", (e) => {
    if (!aberto() || e.source !== quadro.contentWindow) return;
    const d = e.data || {};
    if (d.tipo === "comunicacao:pronto") { if (ESCOLHAS.includes(Number(d.segundos))) abertoS = Number(d.segundos); entregar(); ler(); }
    if (d.tipo === "comunicacao:atualizar") ler();
    if (d.tipo === "comunicacao:intervalo" && ESCOLHAS.includes(Number(d.segundos))) { abertoS = Number(d.segundos); proxima = Date.now() + abertoS * 1000; }
    if (d.tipo === "comunicacao:abrir") { const p = g(() => E.projetos.find((x) => x.id === d.projeto), null); if (p) { E.projeto = p; E.conversaAtual = null; ir("conversa"); } }
  });
  let ausente = false;
  function tique() {
    const fora = !naConversa();
    if (fora && !ausente) ausencias.push([Date.now(), null]); if (!fora && ausente) ausencias[ausencias.length - 1][1] = Date.now();
    ausente = fora; if (ausencias.length > 400) ausencias.splice(0, 200);
    if (document.visibilityState !== "visible" || !ligado()) return;
    if (Date.now() >= proxima) ler(); else { conferirTela(); contar(); }
  }
  function ligar() {
    if (typeof MENU === "undefined" || typeof VISTAS === "undefined") return false;
    if (!MENU.some((m) => m[0] === VISTA)) { const i = MENU.findIndex((m) => m[0] === "conversas"); MENU.splice(i < 0 ? MENU.length : i + 1, 0, [VISTA, ROTULO]); }
    if (typeof I === "object" && I && !I[VISTA]) I[VISTA] = ICONE;
    VISTAS[VISTA] = vista;
    g(() => { if (E.projetos) desenharMenu(); });
    if (ds.conversaLimpa === "1") { const s = document.createElement("style"); s.textContent = "#fio .ejr-medida{display:none!important}"; document.head.appendChild(s); }
    if (!window.ComunicacaoJoana) { const s = document.createElement("script"); s.src = SRC.replace(/[^/]*$/, "") + "comunicacao-core.js"; s.onload = () => { proxima = 0; }; document.head.appendChild(s); }
    proxima = Date.now() + 3000; setInterval(tique, 500);
    return true;
  }
  if (!ligar()) document.addEventListener("DOMContentLoaded", () => { if (!ligar()) setTimeout(ligar, 0); });
  function reiniciar() { cadeias.clear(); esperandoTela.clear(); vistas.clear(); quedas.length = 0; ultima = servidor = dono = null; falhas = voltas = 0; leituraEm = null; proxima = 0; }   // troca de conta ou de fonte (prévia)
  window.ComunicacaoNoEstudio = { versao: "1.2.0", ler, reiniciar, vigiarEnvio, analise: () => ultima, abrir: () => g(() => ir(VISTA), null), config: { metaMs: META_MS, semRespostaMs: LIMITE_MS, servidor: RPC || null, conversaLimpa: ds.conversaLimpa === "1" } };
})();
