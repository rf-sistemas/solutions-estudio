// Assinatura do Maestro (D7): fluxo da decisão, sem tela e sem rede. Contrato: DECISAO-MAESTRO/1 do D4 @825bd24.
// A confirmação da publicação é o campo situacao.publicacao do D4 (@f977c0e). Sem ele, a etapa 4 continua aguardando.
// porta (quem fala com o servidor é o D8): { apresentar(p), decidir(corpo), conferir(p), situacao(tarefa) }
//   cada função devolve { status, corpo }; sem resposta = rejeita a Promise.
// assinar(texto, passkey) devolve { credencial, autenticador, cliente, assinatura } em base64url.
// depois (opcional, SEM CONTRATO ainda: hoje só a simulação fornece): novo ajuste e desistência entre a aprovação e o início da publicação.
//   { ler() → { registros, iniciada_em }, assinar(pedido) → corpo, registrar(corpo) → { status, corpo } }. Sem ele, as opções não aparecem.
// contrato (opcional): { montarDecisao, conferirTelas }. O padrão é a decisão com prévia; a tarefa sem tela usa a DECISAO-TECNICA/1 (central.mjs).
// Regra: nada aparece como aprovado ou autorizado sem estar na situação lida da Central (ou no 201/200 dela).
import { montarDecisao, conferirTelas } from "./contrato-d4/decisao-cliente.mjs";
const NOME = { pedir_ajuste: "pedido de ajuste", aprovar: "aprovação", autorizar_publicacao: "autorização", novo_ajuste: "solicitação", desistir: "desistência" };
const FINALIDADE = { pedir_ajuste: "aprovacao", aprovar: "aprovacao", autorizar_publicacao: "publicacao" };
const ultimo = (l) => l.length ? l[l.length - 1] : null;
const mesma = (a, b) => ["commit", "previa.id", "relatorio.sha256", "parecer.sha256"].every((k) => { const v = (o) => k.split(".").reduce((x, y) => x?.[y], o); return v(a) === v(b); });

/** Sem tela não há site a conferir: a publicação termina quando a versão está no main (CONTRATO-TECNICA.md do D4) */
const terminou = (pub) => pub?.estado === "publicada" ? pub.publicada_em : pub?.estado === "incorporada" && pub.site?.situacao === "nao_se_aplica" ? pub.incorporada_em : null;
const AUTORIZADA = ["publicada", "publicacao_autorizada"];   // o nome depende do tipo da decisão

/** As quatro etapas, a partir só do que a Central informou. */
export function etapas({ sit, ap, visto, pos, temDepois }) {
  const ds = [...(sit?.decisoes ?? [])].sort((a, b) => a.id - b.id), commit = (ap ?? visto)?.conteudo.commit ?? null;
  const apr = ultimo(ds.filter((d) => d.motivo === "aprovacao" && d.resultado)), ajuste = ultimo((sit?.ajustes ?? []).filter((a) => a.commit === commit));
  const pub = sit?.publicacao ?? null, publicada = !!terminou(pub);
  // o pedido feito depois da aprovação vale para aquela aprovação; com a versão nova na tela, ele vira só histórico
  const reg = publicada ? null : ultimo((pos?.registros ?? []).filter((r) => r.aprovacao === apr?.id)), retirada = reg && !ap && (!visto || visto.conteudo.commit === reg.commit) ? reg : null;
  const aprovada = apr?.resultado === "aprovada" && (apr.vigente === true || publicada) && !reg, caiu = apr?.resultado === "aprovada" && !aprovada && !reg ? apr : null;
  // a Central guarda a autorização como "publicada" (contrato, §7.5); aqui ela é só "autorizada"
  const aut = ultimo(ds.filter((d) => d.motivo === "publicacao" && d.resultado)), autorizada = aprovada && AUTORIZADA.includes(aut?.resultado) && aut.id > apr.id && aut.commit === apr.commit;
  const cancelada = ultimo(ds.filter((d) => d.resultado))?.resultado === "cancelada" && !ap;
  const concluida = autorizada && publicada, iniciada = autorizada && !concluida ? pos?.iniciada_em ?? null : null;
  return { aprovada, autorizada, concluida, caiu, cancelada, ajuste: aprovada ? null : ajuste, apr: aprovada ? apr : null, aut: autorizada ? aut : null, publicada_em: concluida ? terminou(pub) : null,
    iniciada, retirada, podeVoltar: !!temDepois && aprovada && !concluida && !iniciada && !cancelada, informaPublicacao: !!pub };
}

/** Tudo o que já aconteceu, do mais antigo ao mais novo. Nada sai daqui: o que deixou de valer fica marcado. */
export function historico({ sit, pos }) {
  const regs = pos?.registros ?? [], ds = (sit?.decisoes ?? []).filter((d) => d.resultado), pub = sit?.publicacao, l = [];
  const retirado = (id) => regs.some((r) => r.aprovacao === id), por = (d) => ultimo(ds.filter((a) => a.motivo === "aprovacao" && a.id < d.id));
  for (const a of sit?.ajustes ?? []) l.push({ em: a.em, tipo: "ajuste", commit: a.commit, texto: a.texto });
  for (const d of ds) {
    const a = d.motivo === "publicacao" ? por(d) : d, fora = a && retirado(a.id) ? "retirada" : a?.vigente === false && !terminou(pub) ? "sem_validade" : null;
    l.push({ em: d.em, tipo: AUTORIZADA.includes(d.resultado) ? "autorizada" : d.resultado, commit: d.commit, fora: ["aprovada", ...AUTORIZADA].includes(d.resultado) ? fora : null });
  }
  for (const r of regs) l.push({ em: r.em, tipo: r.tipo, commit: r.commit, texto: r.texto });
  const u = ultimo(ds); if (pos?.iniciada_em) l.push({ em: pos.iniciada_em, tipo: "iniciada", commit: u?.commit });
  if (terminou(pub)) l.push({ em: terminou(pub), tipo: "concluida", commit: u?.commit });
  return l.map((x, i) => [x, i]).sort(([a, i], [b, j]) => Date.parse(a.em) - Date.parse(b.em) || i - j).map(([x]) => x);
}

export function criarFluxo({ porta, assinar, depois = null, contrato = { montarDecisao, conferirTelas }, tarefa, demanda, tela, largura = 1280, agora = Date.now, mudou = () => {} }) {
  const f = { ap: null, visto: null, sit: null, pos: null, evento: null, aguardo: null, ocupado: false };
  const avisadas = new Set();   // aprovações que caíram e a pessoa já viu o aviso
  let pendente = null;   // envio sem resposta: guarda o corpo inteiro para repetir com a mesma chave
  const chamar = async (nome, p) => { const r = await porta[nome](p); if (!r || !Number.isInteger(r.status)) throw new Error("resposta inválida"); return r; };
  const vencida = () => !!f.ap && Date.parse(f.ap.conteudo.vence_em) <= agora();
  const evento = (tipo, acao, extra = {}) => { f.evento = { tipo, acao, nome: NOME[acao] ?? "decisão", ...extra }; };
  const travar = (fn) => async (...a) => { if (f.ocupado) return; f.ocupado = true; mudou(); try { await fn(...a); } finally { f.ocupado = false; mudou(); } };

  async function ler() {
    const r = await chamar("situacao", tarefa); if (r.status !== 200) throw new Error(r.corpo?.erro ?? "sem situação");
    return { sit: r.corpo, pos: depois ? await depois.ler() : null };
  }
  const lerSituacao = async () => { Object.assign(f, await ler()); };
  async function apresentar() {
    const r = await chamar("apresentar", { tarefa, demanda, tela, largura });
    if (r.status === 201) { await contrato.conferirTelas(r.corpo); return r.corpo; }
    if (r.status === 503) throw new Error(r.corpo?.erro);
    return { erro: r.corpo?.erro ?? "a Central recusou abrir a prévia" };
  }
  const resumo = () => etapas({ ...f, temDepois: !!depois });

  function avisarQueda(acao, texto) { const c = resumo().caiu; if (c) avisadas.add(c.id); f.ap = null; evento("invalidada", acao, { caiu: !!c, texto }); }

  async function carregar() {
    f.aguardo = null; f.ap = null;
    try {
      await lerSituacao(); let e = resumo();
      if (e.aprovada && !e.autorizada) {   // a aprovação ainda vale? pergunta antes de oferecer a publicação
        const c = await chamar("conferir", { tarefa }); if (c.status !== 200) throw new Error(c.corpo?.erro);
        if (!c.corpo.vigente) { await lerSituacao(); avisarQueda("aprovar", c.corpo.motivo); return; }
      }
      if (e.autorizada || e.retirada?.tipo === "desistir") return;
      if (e.caiu && !avisadas.has(e.caiu.id) && f.visto?.conteudo.commit === e.caiu.commit) { avisarQueda("aprovar", e.caiu.motivo_invalida); return; }
      const a = await apresentar();
      if (a.erro) { f.aguardo = a.erro; return; }
      f.ap = f.visto = a;
    } catch (x) { evento("sem_leitura", null, { texto: String(x?.message ?? "") }); }
  }
  const abrir = travar(async () => { f.evento = null; pendente = null; await carregar(); });

  // Se a prévia venceu com a tela aberta, a decisão fecha sozinha.
  function relogio() { if (vencida() && !f.ocupado && !pendente) { const acao = f.ap.conteudo.finalidade === "publicacao" ? "autorizar_publicacao" : "aprovar"; f.ap = null; evento("vencida", acao); mudou(); } }

  async function tratar(acao, r) {
    const antes = f.visto, erro = r.corpo?.erro ?? "";
    if (r.status === 201 || r.status === 200) {
      pendente = null; f.evento = null; await carregar();
      if (r.corpo?.aviso && !f.evento) evento("aviso", acao, { texto: r.corpo.aviso });
      return;
    }
    if (r.status === 503) { evento("sem_resposta", acao, { certeza: true, texto: erro }); return; }   // o contrato garante: nada foi decidido
    const velha = pendente && Math.abs(Date.parse(pendente.corpo.passkey_em) - agora()) > 5 * 60e3;
    pendente = null;
    if (r.status === 409 || r.status === 404) {   // descarta a prévia e pergunta à Central o que mudou, em vez de adivinhar pelo texto
      const passou = vencida(); f.ap = null; let nova = null; try { await lerSituacao(); nova = await apresentar(); } catch (_) { /* fica com o que já se sabe */ }
      const e = resumo();
      if (e.cancelada) evento("cancelada_central", acao);
      else if (e.caiu || (nova?.conteudo && !mesma(nova.conteudo, antes.conteudo))) avisarQueda(acao, erro);
      else evento(passou ? "vencida" : "recusada", acao, { texto: erro, reabrir: true });
      return;
    }
    if (r.status === 422 && velha) { evento("vencida", acao, { texto: erro }); f.ap = null; return; }
    evento("recusada", acao, { texto: erro });   // 401, 403, 422, 428: a prévia continua valendo, a assinatura não
  }
  async function enviar(acao) {
    const { corpo, volta } = pendente;
    let r; try { r = volta ? await depois.registrar(corpo) : await chamar("decidir", corpo); } catch (_) { evento("sem_resposta", acao, { certeza: false }); return; }
    await (volta && [404, 409].includes(r.status) ? voltaRecusada(acao, r.corpo?.erro) : tratar(acao, r));
  }
  // ---------- depois da aprovação e antes da publicação (sem contrato ainda) ----------
  async function voltaRecusada(acao, texto) {
    pendente = null; f.ap = null; try { await lerSituacao(); } catch (_) { evento("recusada", acao, { texto, reabrir: true }); return; }
    const e = resumo(); if (e.iniciada || e.concluida) evento("tarde", acao); else if (e.caiu) avisarQueda(acao, texto); else evento("recusada", acao, { texto, reabrir: true });
  }
  const voltar = travar(async (acao, { texto = "", valores } = {}) => {
    if (pendente || !depois || !["novo_ajuste", "desistir"].includes(acao) || !resumo().podeVoltar) return;
    f.evento = null; const antes = resumo().apr.id;
    try { await lerSituacao(); } catch (_) { evento("sem_resposta", acao, { certeza: true, reassinar: true }); return; }
    const e = resumo(); if (!e.podeVoltar || e.apr.id !== antes) { await voltaRecusada(acao, "a situação mudou"); return; }
    let corpo;
    try { corpo = await depois.assinar({ tipo: acao, tarefa, aprovacao: e.apr.id, commit: e.apr.commit, texto: texto.trim(), ...(valores ? { valores } : {}), chave: crypto.randomUUID() }); }
    catch (x) { if (["NotAllowedError", "AbortError"].includes(x?.name)) evento("cancelada", acao); else evento("recusada", acao, { texto: String(x?.message ?? "") }); return; }
    pendente = { acao, corpo, volta: true }; await enviar(acao);
  });
  // Autorizada e aguardando: relê a Central sem travar a tela. Falha de leitura não muda nada: continua aguardando.
  async function acompanhar() {
    const parado = () => !f.ocupado && !f.evento && !pendente && resumo().autorizada && !resumo().concluida; if (!parado()) return;
    let novo; try { novo = await ler(); } catch (_) { return; }
    if (!parado()) return; Object.assign(f, novo); if (resumo().autorizada) mudou(); else await abrir();
  }
  const decidir = travar(async (acao, { texto = "", valores } = {}) => {
    if (pendente || !f.ap || f.ap.conteudo.finalidade !== FINALIDADE[acao]) return;
    f.evento = null; const ap = f.ap;
    if (vencida()) { f.ap = null; evento("vencida", acao); return; }
    if (!ap.passkey) { evento("sem_passkey", acao); return; }
    if (acao === "autorizar_publicacao") {
      try { const c = await chamar("conferir", { tarefa }); if (c.status === 200 && !c.corpo.vigente) { await lerSituacao(); avisarQueda(acao, c.corpo.motivo); return; } if (c.status !== 200) throw 0; }
      catch (_) { evento("sem_resposta", acao, { certeza: true, reassinar: true }); return; }
    }
    let corpo;
    try { corpo = await contrato.montarDecisao({ apresentacao: ap, tipo: acao, texto: texto.trim(), valores, chave: crypto.randomUUID(), em: new Date(agora()).toISOString(), assinar: (t) => assinar(t, ap.passkey, acao) }); }
    catch (x) { if (["NotAllowedError", "AbortError"].includes(x?.name)) evento("cancelada", acao); else evento("recusada", acao, { texto: String(x?.message ?? "") }); return; }
    pendente = { acao, corpo }; await enviar(acao);
  });
  const tentarDeNovo = travar(async () => { if (!pendente) return; f.evento = null; await enviar(pendente.acao); });
  return { estado: f, abrir, decidir, voltar, acompanhar, historico: () => historico(f), tentarDeNovo, relogio, resumo, temPendente: () => !!pendente };
}
