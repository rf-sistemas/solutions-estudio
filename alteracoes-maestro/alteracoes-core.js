// Solutions Estúdio · Alterações do Maestro (D7, Demanda 20, SOL20-BOTAO-01): regras de decisão, sem tela e sem rede.
// Ordem obrigatória: auditoria favorável → aprovação → autorização de publicação → publicação.
// Auditoria, aprovação e autorização valem só para a proposta e o conteúdo (SHA-256) em que foram dadas.
// Aprovar NÃO publica. publicarSimulado() não chama nada: só registra que a trava foi aberta na demonstração.
(function (raiz) {
  "use strict";
  const SITUACOES = ["aguardando", "em_auditoria", "favoravel", "com_ressalvas"];
  const COR = /^#[0-9A-F]{6}$/, ALTURA = { min: 32, max: 72 };
  class Recusa extends Error {}
  const exigir = (ok, motivo) => { if (!ok) throw new Recusa(motivo); };
  const agora = () => new Date().toISOString();

  async function sha256(texto) {
    const h = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(texto)));
    return [...h].map((b) => b.toString(16).padStart(2, "0")).join("");
  }
  const conteudo = (codigo, p) => JSON.stringify([codigo, p.n, p.estilo.fundo, p.estilo.altura]);
  function estiloValido(s) {
    exigir(s && COR.test(s.fundo), "Informe a cor no formato #1D4ED8.");
    exigir(Number.isInteger(s.altura) && s.altura >= ALTURA.min && s.altura <= ALTURA.max, `A altura precisa ficar entre ${ALTURA.min} e ${ALTURA.max} px.`);
    return { fundo: s.fundo, altura: s.altura };
  }
  const atual = (e) => e.propostas[e.propostas.length - 1];
  const anotar = (e, quem, texto) => { e.historico.push({ em: agora(), quem, texto }); };

  async function proposta(codigo, n, estilo) {
    const p = { n, estilo: estiloValido(estilo), em: agora() };
    p.sha = await sha256(conteudo(codigo, p));
    return p;
  }
  async function criar(piloto) {
    const e = { formato: 1, codigo: piloto.codigo, propostas: [await proposta(piloto.codigo, 1, piloto.proposta)], ajustes: [], aprovacao: null, autorizacao: null, publicacao: null, historico: [] };
    e.auditoria = { sha: atual(e).sha, situacao: "aguardando", em: agora() };
    anotar(e, "Maestro", "Entregou a Proposta 1.");
    return e;
  }
  // Estado guardado só volta se cada proposta ainda bater com o próprio SHA-256.
  async function reabrir(e, piloto) {
    try {
      if (!e || e.formato !== 1 || e.codigo !== piloto.codigo || !e.propostas.length || !SITUACOES.includes(e.auditoria.situacao) || !Array.isArray(e.historico) || !Array.isArray(e.ajustes)) return null;
      for (const p of e.propostas) { estiloValido(p.estilo); if (p.sha !== await sha256(conteudo(e.codigo, p))) return null; }
      return e;
    } catch (_) { return null; }
  }

  function situacao(e) {
    const sha = atual(e).sha;
    const auditoria = e.auditoria.sha === sha ? e.auditoria.situacao : "aguardando";
    const ajusteAberto = e.ajustes.find((a) => a.sha === sha) || null;
    const favoravel = auditoria === "favoravel";
    const aprovada = favoravel && !ajusteAberto && !!e.aprovacao && e.aprovacao.sha === sha;
    const autorizada = aprovada && !!e.autorizacao && e.autorizacao.sha === sha;
    const publicada = autorizada && !!e.publicacao && e.publicacao.sha === sha;
    const trava = ajusteAberto ? "Há um ajuste pedido. A nova proposta do Maestro passa por outra auditoria."
      : !favoravel ? "Falta a auditoria favorável."
      : !aprovada ? "Falta a sua aprovação."
      : !autorizada ? "Falta a sua autorização para publicar." : null;
    return { sha, auditoria, ajusteAberto, aprovada, autorizada, publicada, trava,
      podeAprovar: favoravel && !ajusteAberto && !aprovada, podeAjustar: !ajusteAberto && !publicada, podeAutorizar: aprovada && !autorizada, podePublicar: autorizada && !publicada };
  }
  // A decisão leva o SHA-256 que estava na tela: se a proposta mudou no meio, é recusada.
  const conferir = (e, sha) => exigir(sha === atual(e).sha, "A proposta mudou. Confira a versão nova antes de decidir.");
  const soltar = (e) => { e.aprovacao = null; e.autorizacao = null; };

  function auditar(e, nova) {
    exigir(SITUACOES.includes(nova), "Situação de auditoria desconhecida.");
    exigir(!situacao(e).publicada, "Esta proposta já foi concluída.");
    e.auditoria = { sha: atual(e).sha, situacao: nova, em: agora() };
    if (nova !== "favoravel") soltar(e);   // parecer retirado: a aprovação não volta sozinha
    anotar(e, "Auditoria", { aguardando: "Voltou para a fila da auditoria.", em_auditoria: "Auditoria iniciada.", favoravel: "Parecer favorável.", com_ressalvas: "Parecer com ressalvas: a aprovação fica bloqueada." }[nova]);
  }
  function pedirAjuste(e, { sha, por, texto, valores = {} }) {
    conferir(e, sha);
    exigir(situacao(e).podeAjustar, "Já existe um ajuste pedido para esta proposta.");
    texto = String(texto || "").trim();
    exigir(texto.length >= 3, "Diga o que precisa mudar.");
    const estilo = estiloValido({ ...atual(e).estilo, ...valores });
    e.ajustes.push({ sha, n: atual(e).n, por, texto, estilo, em: agora() });
    soltar(e);
    anotar(e, por, `Pediu ajuste na Proposta ${atual(e).n}: “${texto}”`);
  }
  function aprovar(e, { sha, por }) {
    conferir(e, sha);
    const s = situacao(e);
    exigir(s.podeAprovar, s.aprovada ? "Esta proposta já está aprovada." : s.trava);
    e.aprovacao = { sha, por, em: agora(), publicacao_autorizada: false };
    anotar(e, por, `Aprovou a Proposta ${atual(e).n}. Nada foi publicado.`);
  }
  function autorizar(e, { sha, por, confirmado }) {
    conferir(e, sha);
    const s = situacao(e);
    exigir(s.podeAutorizar, s.autorizada ? "A publicação já está autorizada." : s.trava);
    exigir(confirmado === true, "Marque a confirmação para autorizar.");
    e.autorizacao = { sha, por, em: agora() };
    anotar(e, por, `Autorizou publicar a Proposta ${atual(e).n}.`);
  }
  function publicarSimulado(e, { sha, por }) {
    conferir(e, sha);
    const s = situacao(e);
    exigir(s.podePublicar, s.trava || "Esta proposta já foi concluída.");
    e.publicacao = { sha, por, em: agora(), simulada: true };
    anotar(e, por, "Publicação simulada. Nenhum sistema foi alterado.");
  }
  async function novaProposta(e) {
    const a = situacao(e).ajusteAberto, p = atual(e);
    exigir(a, "O Maestro só refaz a proposta depois de um pedido de ajuste.");
    exigir(a.estilo.fundo !== p.estilo.fundo || a.estilo.altura !== p.estilo.altura, "Nesta simulação, o Maestro só refaz a proposta quando o ajuste traz uma cor ou uma altura nova.");
    const nova = await proposta(e.codigo, p.n + 1, a.estilo);
    exigir(atual(e) === p, "Já existe uma proposta mais nova.");
    e.propostas.push(nova);
    e.auditoria = { sha: nova.sha, situacao: "aguardando", em: agora() };
    soltar(e);
    anotar(e, "Maestro", `Entregou a Proposta ${nova.n} com o ajuste pedido.`);
  }

  function contraste(a, b) {
    const l = (h) => { const [r, g, z] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * r + 0.7152 * g + 0.0722 * z; };
    const [x, y] = [l(a), l(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05);
  }
  const api = { SITUACOES, ALTURA, Recusa, criar, reabrir, atual, situacao, auditar, pedirAjuste, aprovar, autorizar, publicarSimulado, novaProposta, contraste };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else raiz.AlteracoesCore = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
