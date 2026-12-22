// Assinatura do Maestro (D7): fluxo da decisão, sem tela e sem rede. Contrato: DECISAO-MAESTRO/1 do D4 @825bd24.
// porta (quem fala com o servidor é o D8): { apresentar(p), decidir(corpo), conferir(p), situacao(tarefa), publicacao?() }
//   cada função devolve { status, corpo }; sem resposta = rejeita a Promise.
// assinar(texto, passkey) devolve { credencial, autenticador, cliente, assinatura } em base64url.
// Regra: nada aparece como aprovado ou autorizado sem estar na situação lida da Central (ou no 201/200 dela).
import { montarDecisao, conferirTelas } from "./contrato-d4/decisao-cliente.mjs";
const NOME = { pedir_ajuste: "pedido de ajuste", aprovar: "aprovação", autorizar_publicacao: "autorização" };
const FINALIDADE = { pedir_ajuste: "aprovacao", aprovar: "aprovacao", autorizar_publicacao: "publicacao" };
const ultimo = (l) => l.length ? l[l.length - 1] : null;
const mesma = (a, b) => ["commit", "previa.id", "parecer.sha256"].every((k) => { const v = (o) => k.split(".").reduce((x, y) => x?.[y], o); return v(a) === v(b); });

/** As quatro etapas, a partir só do que a Central informou. */
export function etapas({ sit, ap, visto, pub, temPublicacao }) {
  const ds = [...(sit?.decisoes ?? [])].sort((a, b) => a.id - b.id), commit = (ap ?? visto)?.conteudo.commit ?? null;
  const apr = ultimo(ds.filter((d) => d.motivo === "aprovacao" && d.resultado)), ajuste = ultimo((sit?.ajustes ?? []).filter((a) => a.commit === commit));
  const aprovada = apr?.resultado === "aprovada" && apr.vigente === true, caiu = apr?.resultado === "aprovada" && !aprovada ? apr : null;
  // a Central guarda a autorização como "publicada" (contrato, §7.5); aqui ela é só "autorizada"
  const aut = ultimo(ds.filter((d) => d.motivo === "publicacao" && d.resultado)), autorizada = aprovada && aut?.resultado === "publicada" && aut.id > apr.id && aut.commit === apr.commit;
  const cancelada = ultimo(ds.filter((d) => d.resultado))?.resultado === "cancelada" && !ap;
  const concluida = autorizada && !!pub && pub.commit === aut.commit;
  return { aprovada, autorizada, concluida, caiu, cancelada, ajuste: aprovada ? null : ajuste, apr: aprovada ? apr : null, aut: autorizada ? aut : null, pub: concluida ? pub : null,
    outraNoAr: autorizada && !!pub && !concluida ? pub : null, temPublicacao: !!temPublicacao };
}

export function criarFluxo({ porta, assinar, tarefa, demanda, tela, largura = 1280, agora = Date.now, mudou = () => {} }) {
  const f = { ap: null, visto: null, sit: null, pub: null, evento: null, aguardo: null, ocupado: false };
  const avisadas = new Set();   // aprovações que caíram e a pessoa já viu o aviso
  let pendente = null;   // envio sem resposta: guarda o corpo inteiro para repetir com a mesma chave
  const chamar = async (nome, p) => { const r = await porta[nome](p); if (!r || !Number.isInteger(r.status)) throw new Error("resposta inválida"); return r; };
  const vencida = () => !!f.ap && Date.parse(f.ap.conteudo.vence_em) <= agora();
  const evento = (tipo, acao, extra = {}) => { f.evento = { tipo, acao, nome: NOME[acao] ?? "decisão", ...extra }; };
  const travar = (fn) => async (...a) => { if (f.ocupado) return; f.ocupado = true; mudou(); try { await fn(...a); } finally { f.ocupado = false; mudou(); } };

  async function lerSituacao() {
    const r = await chamar("situacao", tarefa); if (r.status !== 200) throw new Error(r.corpo?.erro ?? "sem situação");
    f.sit = r.corpo; if (porta.publicacao) f.pub = await porta.publicacao();
  }
  async function apresentar() {
    const r = await chamar("apresentar", { tarefa, demanda, tela, largura });
    if (r.status === 201) { await conferirTelas(r.corpo); return r.corpo; }
    if (r.status === 503) throw new Error(r.corpo?.erro);
    return { erro: r.corpo?.erro ?? "a Central recusou abrir a prévia" };
  }
  const resumo = () => etapas({ ...f, temPublicacao: porta.publicacao });

  function avisarQueda(acao, texto) { const c = resumo().caiu; if (c) avisadas.add(c.id); f.ap = null; evento("invalidada", acao, { caiu: !!c, texto }); }

  async function carregar() {
    f.aguardo = null; f.ap = null;
    try {
      await lerSituacao(); let e = resumo();
      if (e.aprovada && !e.autorizada) {   // a aprovação ainda vale? pergunta antes de oferecer a publicação
        const c = await chamar("conferir", { tarefa }); if (c.status !== 200) throw new Error(c.corpo?.erro);
        if (!c.corpo.vigente) { await lerSituacao(); avisarQueda("aprovar", c.corpo.motivo); return; }
      }
      if (e.autorizada) return;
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
    let r; try { r = await chamar("decidir", pendente.corpo); } catch (_) { evento("sem_resposta", acao, { certeza: false }); return; }
    await tratar(acao, r);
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
    try { corpo = await montarDecisao({ apresentacao: ap, tipo: acao, texto: texto.trim(), valores, chave: crypto.randomUUID(), em: new Date(agora()).toISOString(), assinar: (t) => assinar(t, ap.passkey, acao) }); }
    catch (x) { if (["NotAllowedError", "AbortError"].includes(x?.name)) evento("cancelada", acao); else evento("recusada", acao, { texto: String(x?.message ?? "") }); return; }
    pendente = { acao, corpo }; await enviar(acao);
  });
  const tentarDeNovo = travar(async () => { if (!pendente) return; f.evento = null; await enviar(pendente.acao); });
  return { estado: f, abrir, decidir, tentarDeNovo, relogio, resumo, temPendente: () => !!pendente };
}
