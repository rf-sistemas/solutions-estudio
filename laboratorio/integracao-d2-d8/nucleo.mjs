// Integração D2–D8 ao Solutions Estúdio, SÓ LABORATÓRIO (ORD-20261227-91S33H88). Tudo em memória: sem rede, sem banco, sem segredo.
// O que é real: a conferência da ordem (custodia/ordens-core.mjs) e o formato lido pelo quadro "Acompanhamento D1–D8".
// O que é simulado: a Central, os sete agentes, as chaves (geradas a cada abertura) e o trabalho (nenhuma IA é chamada).
import { conferirOrdem, canonicoOrdem, corpoAutorizacao, b64u } from "../../custodia/ordens-core.mjs";

const S = globalThis.crypto.subtle, te = new TextEncoder();
// Papéis: os do quadro do Estúdio (acompanhamento-core.js). O D3 só audita, como na delegação real. Os tipos de D4–D8 são PROPOSTA.
export const EQUIPE = [
  { id: "desenvolvedor-2", apelido: "D2", papel: "IA própria e Maestro", tipos: ["executar", "informar"] },
  { id: "desenvolvedor-3", apelido: "D3", papel: "Auditoria independente", tipos: ["auditar", "informar"] },
  { id: "desenvolvedor-4", apelido: "D4", papel: "Comunicação e integração", tipos: ["executar", "informar"] },
  { id: "desenvolvedor-5", apelido: "D5", papel: "Revisão e validação", tipos: ["revisar", "informar"] },
  { id: "desenvolvedor-6", apelido: "D6", papel: "Aprovação visual e painéis", tipos: ["executar", "informar"] },
  { id: "desenvolvedor-7", apelido: "D7", papel: "Infraestrutura e integração da SOL", tipos: ["executar", "informar"] },
  { id: "desenvolvedor-8", apelido: "D8", papel: "Validação ponta a ponta", tipos: ["executar", "revisar", "informar"] },
];
export const EMISSOR = "joana-lab", TITULAR = "titular-lab";
const RP = "laboratorio.invalid", ORIGEM = "https://laboratorio.invalid", CLASSE = "hml_baixo_risco";
const ANTES = { recebida: ["acionada"], sessao_iniciada: ["recebida"], execucao: ["sessao_iniciada"], conclusao: ["execucao"], impedimento: ["recebida", "sessao_iniciada", "execucao"] };
const PROXIMA = { acionada: "recebida", recebida: "sessao_iniciada", sessao_iniciada: "execucao", execucao: "conclusao" };
const iso = (d) => d.toISOString().replace(/\.\d{3}Z$/, "Z");
const copia = (x) => JSON.parse(JSON.stringify(x));
const sha = async (b) => new Uint8Array(await S.digest("SHA-256", b));
const parEd = () => S.generateKey({ name: "Ed25519" }, false, ["sign", "verify"]);
const assinar = async (par, texto) => b64u.enc(await S.sign({ name: "Ed25519" }, par.privateKey, te.encode(texto)));

function brutoParaDer(rs) {   // WebCrypto devolve r||s; a passkey entrega DER
  const n = (v) => { let i = 0; while (i < 31 && v[i] === 0) i++; const t = [...v.slice(i)]; if (t[0] & 0x80) t.unshift(0); return [2, t.length, ...t]; };
  const c = [...n(rs.slice(0, 32)), ...n(rs.slice(32))];
  return new Uint8Array([0x30, c.length, ...c]);
}
/** Autorização da delegação de laboratório por uma passkey SIMULADA. Não usa nem imita a passkey do Renato (outro domínio, outra chave). */
async function autorizar(par, credencial, corpo) {
  const cliente = te.encode(JSON.stringify({ type: "webauthn.get", challenge: b64u.enc(await sha(te.encode(corpo))), origin: ORIGEM }));
  const aut = new Uint8Array([...(await sha(te.encode(RP))), 0x05, 0, 0, 0, 1]);
  const dados = new Uint8Array([...aut, ...(await sha(cliente))]);
  const rs = new Uint8Array(await S.sign({ name: "ECDSA", hash: "SHA-256" }, par.privateKey, dados));
  return { credencial, cliente: b64u.enc(cliente), autenticador: b64u.enc(aut), assinatura: b64u.enc(brutoParaDer(rs)) };
}

const linhaEntrega = (codigo) => new RegExp(`^ENTREGA: repo=[\\w.-]+/[\\w.-]+ ramo=entrega/${codigo.toLowerCase()} commit=[0-9a-f]{40}$`);

/** Cada desenvolvedor: a sua chave, a sua conferência da ordem e as suas fases. Não confia na Central: confere a ordem de novo. */
class Agente {
  #par; #central; #ctx; #sessoes = new Map();
  constructor(base, par, central, ctx) { Object.assign(this, base); this.#par = par; this.#central = central; this.#ctx = ctx; }
  async #registrar(codigo, fase, detalhe = "") {
    const evento = { v: "LAB-FASE/1", agente: this.id, codigo, fase, sessao: this.#sessoes.get(codigo), detalhe };
    return this.#central.fase(evento, await assinar(this.#par, canonicoOrdem(evento)));
  }
  async receber({ ordem, assinatura }) {
    const c = await conferirOrdem(ordem, assinatura, this.#ctx());
    if (!c.ok) return { status: 422, erro: c.motivo };
    if (ordem.para !== this.id) return { status: 403, erro: `ordem é de ${ordem.para || "ninguém"}, não de ${this.id}` };
    if (!this.tipos.includes(ordem.tipo)) return { status: 422, erro: `${this.apelido} não faz ordem ${ordem.tipo}` };
    if (!this.#sessoes.has(ordem.ordem_id)) this.#sessoes.set(ordem.ordem_id, `lab-${this.apelido.toLowerCase()}-${globalThis.crypto.randomUUID()}`);
    return this.#registrar(ordem.ordem_id, "recebida");
  }
  /** Grava a próxima fase da ordem. Na conclusão, o resultado é simulado e diz isso. */
  async avancar(codigo) {
    const o = this.#central.ordem(codigo), fase = PROXIMA[o?.passo];
    if (!fase || fase === "recebida") return { status: 409, erro: "ordem sem próxima fase para o agente" };
    let detalhe = "";
    if (fase === "conclusao") detalhe = `Resultado simulado em laboratório (${o.tipo}).` +
      (o.tipo === "executar" ? `\nENTREGA: repo=laboratorio/simulado ramo=entrega/${codigo.toLowerCase()} commit=${"0".repeat(40)}` : "");
    return this.#registrar(codigo, fase, detalhe);
  }
  impedir(codigo, motivo) { return this.#registrar(codigo, "impedimento", motivo); }
}

/** chaves: pares Ed25519 por agente, só para os testes assinarem fases fora da ordem; sem isso, cada agente ganha um par novo. */
export async function criarLaboratorio({ agora = () => new Date(), chaves = {} } = {}) {
  const parJoana = await parEd(), parTitular = await S.generateKey({ name: "ECDSA", namedCurve: "P-256" }, false, ["sign", "verify"]);
  const pub = async (par, formato) => b64u.enc(await S.exportKey(formato, par.publicKey));
  const passkey = { credencial: "credencial-lab", spki: await pub(parTitular, "spki"), rp: RP, origem: ORIGEM };
  const arquivo = {
    versao: "PTS-CHAVES/1",
    chaves: [{ emissor: EMISSOR, chave_id: "lab1", tipo: "agente", publica_b64url: await pub(parJoana, "raw"), valida_ate: iso(new Date(agora().getTime() + 864e5)) }],
    delegacoes: { [EMISSOR]: { classes: [CLASSE], validade_max_horas: 2, para: EQUIPE.map((d) => d.id), tipos: ["executar", "revisar", "auditar", "informar"],
      tipos_por_agente: Object.fromEntries(EQUIPE.map((d) => [d.id, d.tipos])) } },
  };
  arquivo.autorizacao = await autorizar(parTitular, passkey.credencial, corpoAutorizacao(arquivo));
  const ctx = () => ({ passkey, arquivo, agora: agora(), humano_renato: TITULAR });

  const ordens = new Map(), publicas = new Map(), canais = new Map(EQUIPE.map((d) => [d.id, true])), agentes = new Map();
  let n = 0;
  const anotar = (o, fase, por, detalhe = "") => { const em = agora().toISOString(); o.atividade.push({ fase, em, por, detalhe }); o.atualizada_em = em; };

  const central = {
    ordem: (codigo) => { const o = ordens.get(codigo); return o ? copia(o) : null; },
    ordens: () => [...ordens.values()].map(copia),
    canal: (id) => canais.get(id),
    ligarCanal(id, ligado) { if (!canais.has(id)) throw new Error("agente desconhecido"); canais.set(id, !!ligado); },

    /** Monta e assina a ordem. Só devolve; quem guarda é registrar(), que confere a assinatura. */
    async emitir({ para, tipo, texto, minutos = 60 }) {
      const em = agora(), dia = iso(em).slice(0, 10).replace(/-/g, ""), k = String(++n);
      const ordem = { versao: "ORD/1", ordem_id: `ORD-${dia}-LAB${k.padStart(5, "0")}`, emissor: EMISSOR, chave_id: "lab1", classe: CLASSE,
        tarefa: `TSK-${dia}-LAB${k.padStart(3, "0")}`, texto, emitida_em: iso(em), expira_em: iso(new Date(em.getTime() + minutos * 60e3)), para, tipo };
      return { ordem, assinatura: await assinar(parJoana, canonicoOrdem(ordem)) };
    },
    async registrar({ ordem, assinatura }) {
      const c = await conferirOrdem(ordem, assinatura, ctx());
      if (!c.ok) return { status: 422, erro: c.motivo };
      if (!ordem.para || !ordem.tipo) return { status: 422, erro: "ordem sem destinatário ou tipo" };
      if (ordens.has(ordem.ordem_id)) return { status: 409, erro: "ordem já registrada" };
      const o = { codigo: ordem.ordem_id, para: ordem.para, tipo: ordem.tipo, estado: "pendente", passo: "pendente", prioridade: "normal", origem: "laboratorio", tarefa: ordem.tarefa,
        texto: ordem.texto, criada_em: agora().toISOString(), atividade: [], sessao: null, ord: copia(ordem), assinatura };
      anotar(o, "emitida", "joana"); ordens.set(o.codigo, o);
      return { status: 201, codigo: o.codigo };
    },
    /** Entrega a ordem ao agente. Canal desligado: a ordem fica pendente, sem fase nenhuma. */
    async acionar(codigo) {
      const o = ordens.get(codigo);
      if (!o) return { status: 404, erro: "ordem inexistente" };
      if (o.passo !== "pendente") return { status: 409, erro: "ordem já acionada" };
      if (!canais.get(o.para)) return { status: 503, erro: "canal desligado: a ordem continua pendente" };
      o.passo = o.estado = "acionada"; anotar(o, "acionamento", "central");
      return agentes.get(o.para).receber({ ordem: copia(o.ord), assinatura: o.assinatura });
    },
    /** Porta das fases: só o dono da ordem, com a chave dele, na sequência e na mesma sessão. */
    async fase(evento, assinatura) {
      const { agente, codigo, fase, sessao, detalhe = "" } = evento || {}, o = ordens.get(codigo), chave = publicas.get(agente);
      if (!chave || !(await S.verify({ name: "Ed25519" }, chave, b64u.dec(assinatura), te.encode(canonicoOrdem(evento))).catch(() => false))) return { status: 401, erro: "assinatura do agente não confere" };
      if (!o) return { status: 404, erro: "ordem inexistente" };
      if (o.para !== agente) return { status: 403, erro: "ordem de outro agente" };
      if (!Object.hasOwn(ANTES, fase)) return { status: 422, erro: "fase desconhecida" };
      if (!sessao || (o.sessao && o.sessao !== sessao)) return { status: 409, erro: "sessão diferente da que recebeu a ordem" };
      if (o.atividade.some((a) => a.fase === fase && a.por === agente)) return { status: 200, codigo, fase };
      if (!ANTES[fase].includes(o.passo)) return { status: 409, erro: `fora da sequência: ${o.passo} → ${fase}` };
      if (fase === "sessao_iniciada" && [...ordens.values()].some((x) => x !== o && x.para === agente && ["sessao_iniciada", "execucao"].includes(x.passo))) return { status: 409, erro: "o agente já tem uma ordem em curso" };
      if (fase === "impedimento" && String(detalhe).trim().length < 3) return { status: 422, erro: "impedimento sem motivo" };
      if (fase === "conclusao" && o.tipo === "executar" && !linhaEntrega(codigo).test(String(detalhe).split("\n").pop())) return { status: 422, erro: "conclusão de executar sem a linha ENTREGA no padrão" };
      o.sessao = sessao; o.passo = fase;
      o.estado = { recebida: "recebida", conclusao: "concluida", impedimento: "impedida" }[fase] || "em_execucao";
      anotar(o, fase, agente, detalhe);
      return { status: 201, codigo, fase };
    },
    /** A mesma forma que o quadro real recebe de /painel/central e /painel/resumo. */
    entrada() {
      return {
        agora: agora().toISOString(), classes: [], demandas: [], repositorio: [], registro: null, maestro: null, sessoes: [],
        central: { ordens: [...ordens.values()].map(({ ord, assinatura, sessao, passo, ...o }) => copia(o)),
          alertas: [...ordens.values()].filter((o) => o.estado === "impedida").map((o) => ({ tipo: "ordem_impedida", agente: o.para, em: o.atualizada_em, detalhe: `ordem ${o.codigo} impedida` })),
          canais: EQUIPE.map((d) => ({ agente: d.id, tipo: "laboratorio", ativo: canais.get(d.id), limite_dia: 12 })) },
        resumo: { agentes: EQUIPE.map((d) => ({ id: d.id, ativo: true, modo: "laboratorio", situacao: "disponivel", ultimo_batimento: null, prazo_execucao_min: 240 })),
          tarefas: [], decisoes: [] },
        fontes: [{ nome: "LABORATÓRIO (Central e agentes simulados)", situacao: "ok", detalhe: ordens.size + " ordens simuladas" }],
        config: { intervaloS: 0, antigoMin: 1440 }, registrar: { modo: "off", motivo: "laboratório: nada é gravado" },
      };
    },
  };
  for (const d of EQUIPE) { const par = chaves[d.id] || await parEd(); publicas.set(d.id, par.publicKey); agentes.set(d.id, new Agente(d, par, central, ctx)); }
  const agente = (id) => agentes.get(id);

  /** Um ciclo inteiro: emitir → registrar → acionar → fases → conclusão. */
  async function ciclo(id, tipo = agente(id).tipos[0], texto = `Ordem simulada para ${agente(id).apelido}`) {
    const pacote = await central.emitir({ para: id, tipo, texto }), codigo = pacote.ordem.ordem_id;
    let r = await central.registrar(pacote);
    if (r.status === 201) r = await central.acionar(codigo);
    while (r.status === 201 && central.ordem(codigo).passo !== "conclusao") r = await agente(id).avancar(codigo);
    return { ...r, codigo };
  }
  return { central, agente, ciclo };
}

/** Só leitura do arquivo REAL de chaves: o que a delegação de hoje já permite para cada desenvolvedor. Não confere assinatura nem muda nada. */
export function delegacaoReal(arquivoReal) {
  const d = arquivoReal?.delegacoes?.joana;
  return EQUIPE.map((e) => {
    const dentro = !!d?.para?.includes(e.id), permitidos = d?.tipos_por_agente?.[e.id] || d?.tipos || [];
    return { id: e.id, apelido: e.apelido, na_delegacao: dentro, tipos_faltando: dentro ? e.tipos.filter((t) => !permitidos.includes(t)) : [...e.tipos] };
  });
}
