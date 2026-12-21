// D8 · Demanda nº 20 · integração do canal da Joana — o lado da EQUIPE no laboratório (Joana, Maestro e revisão), para demonstrar o
// percurso completo sem ninguém real. Nada aqui é novo canal nem cópia de componente:
//   Joana  = as ferramentas MCP do próprio D4 (mcp/joana-estudio.ts @9835cf8: estudio_caixa, estudio_pedido, estudio_responder,
//            estudio_encaminhar, estudio_anexo), registradas aqui como funções;
//   Maestro e revisão = as MESMAS operações do banco que o apoio de testes do D4 usa (testes/apoio/banco.mjs: pts_hml_joana('criar'),
//            pts_central('emitir'|'fase'), linha ENTREGA: e PARECER:), com parâmetros em vez de texto colado.
// SIMULADO (e dito na tela): a assinatura Ed25519 da ordem entra como conferida e o trabalho dos agentes é só a gravação das fases.
// Nenhuma chamada ao Motor, nenhuma autorização de Motor, nenhuma publicação.
const A32 = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const hexa = (b) => [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
const sha256 = async (t) => hexa(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t))));
export const linhaEntrega = (commit, ramo = "entrega/ord-ficticia") => `ENTREGA: repo=rf-sistemas/solutions-tests ramo=${ramo} commit=${commit}`;
export const linhaParecer = (veredito, ordem, commit) =>
  `PARECER: ${veredito} ordem=${ordem} commit=${commit} parecer=rf-sistemas/solutions-tests@${"b".repeat(40)}/parecer-ficticio.md sha256=${"c".repeat(64)}`;

/** sql(texto, params) → linhas; rpc(op, p) → resposta de public.estudio_joana; ferramentas = ferramentasJoanaEstudio do D4 */
// v5.1 (CV-2 do D4): o banco só aceita resposta/encaminhamento do login de papel 'joana' em mcp_acessos. LOGIN_JOANA_FICTICIO é o login
// FICTÍCIO de teste do próprio D4 (testes/apoio/acessos-ficticios.mjs). Na v4 o campo é ignorado.
export const LOGIN_JOANA_FICTICIO = "00000000-0000-4000-a000-00000000d0a1";
export function criarEquipe({ sql, rpc, ferramentasJoanaEstudio, armazem, aleatorio = (n) => crypto.getRandomValues(new Uint8Array(n)), loginMcp = LOGIN_JOANA_FICTICIO }) {
  const um = async (q, p) => (await sql(q, p))[0];
  const joana = {};
  const zf = new Proxy({}, { get: () => () => zf });   // só a forma do zod (o MCP real valida com zod)
  ferramentasJoanaEstudio((nome, _d, _s, fn) => (joana[nome] = fn), zf, rpc, {
    criarTarefa: async (p) => (await um("select public.pts_hml_joana('criar', $1::jsonb) as r", [JSON.stringify(p)])).r,
    lerAnexo: armazem ? (c) => armazem.ler(c) : undefined,
    regBruto: (nome, _d, _s, fn) => (joana[nome] = fn),
    loginMcp,
  });
  const novaOrdem = () => "ORD-20261221-" + Array.from(aleatorio(8), (x) => A32[x % 32]).join("");
  async function emitir(tarefa, para, tipo, texto0) {
    const oid = novaOrdem();
    const texto = /^\s*\[finalidade:/i.test(texto0) ? texto0 : `[finalidade: f${(await sha256(texto0 + oid)).slice(0, 8)}] ${texto0}`;
    const ord = { versao: "ORD/1", ordem_id: oid, emissor: "joana", chave_id: "j1", classe: "hml_baixo_risco", para, tipo, tarefa, texto };
    const r = (await um(`select public.pts_central('emitir', jsonb_build_object('conferida', true, 'origem', 'joana_mcp', 'humano', 'joana', 'assinatura', '{}'::jsonb,
      'ord', $1::jsonb || jsonb_build_object('emitida_em', now(), 'expira_em', now() + interval '6 hours'))) as r`, [JSON.stringify(ord)])).r;
    if (r.status !== 201) throw Object.assign(new Error("ordem recusada pela Central: " + (r.erro || r.status)), { resposta: r });
    return oid;
  }
  async function fase(codigo, f, detalhe = "", emissor = "dev1-claude") {
    const r = (await um(`select public.pts_central('fase', jsonb_build_object('codigo', $1::text, 'emissor', $2::text, 'fase', $3::text, 'detalhe', $4::text, 'sessao', 's-ficticia')) as r`,
      [codigo, emissor, f, detalhe])).r;
    if (r.status !== 201) throw Object.assign(new Error(`fase ${f} recusada: ${r.erro || r.status}`), { resposta: r });
    return r;
  }
  const tarefaDe = async (protocolo) => (await um("select tarefa from estudio_joana.encaminhamentos where protocolo = $1 order by em desc limit 1", [protocolo]))?.tarefa || null;
  const ultimaExec = async (tarefa) => um(`select coalesce(o.ordem_id, o.codigo) as codigo, (select a.fase from pts_hml.ordem_atividade a where a.ordem = o.id order by a.id desc limit 1) as fase
    from pts_hml.ordens o where o.tarefa = $1 and o.tipo = 'executar' order by o.id desc limit 1`, [tarefa]);
  const ultimaEntrega = async (protocolo) => (await um(`select dados->>'commit' as c from estudio_joana.eventos where protocolo = $1 and tipo = 'entrega' order by seq desc limit 1`, [protocolo]))?.c || null;
  const precisa = async (protocolo) => { const t = await tarefaDe(protocolo); if (!t) throw new Error("a Joana ainda não encaminhou este pedido ao Maestro"); return t; };
  const commitDe = async (protocolo, n) => (await sha256(`commit-ficticio:${protocolo}:${n}`)).slice(0, 40);

  const acoes = {
    /** todos os pedidos do laboratório (visão da equipe), com a situação calculada pelo próprio D4 */
    listar: () => sql(`select p.protocolo, p.projeto, p.solicitante_nome as nome, p.trabalho, p.criado_em, estudio_joana._situacao(p.protocolo) as situacao,
      (select count(*)::int from estudio_joana.eventos e where e.protocolo = p.protocolo) as eventos,
      (select tarefa from estudio_joana.encaminhamentos en where en.protocolo = p.protocolo order by en.em desc limit 1) as tarefa
      from estudio_joana.pedidos p order by p.criado_em desc limit 60`),
    caixa: (desde = 0) => joana.estudio_caixa({ desde }),
    pedido: (protocolo) => joana.estudio_pedido({ protocolo }),
    responder: (protocolo, texto) => joana.estudio_responder({ protocolo, texto }),
    encaminhar: (protocolo, titulo, descricao, executor = "dev1-claude", revisor = "revisor-auto") => joana.estudio_encaminhar({ protocolo, titulo, descricao, executor, revisor }),
    anexo: (protocolo, sha) => joana.estudio_anexo({ protocolo, sha256: sha }),
    /** Maestro: ordem EXECUTAR emitida e o agente começa (recebida → sessão → execução) */
    async executar(protocolo, texto = "executar o pedido do Estúdio (fictício)") {
      const tarefa = await precisa(protocolo);
      const o = await emitir(tarefa, "dev1-claude", "executar", texto);
      for (const f of ["recebida", "sessao_iniciada", "execucao"]) await fase(o, f);
      return { ordem: o, tarefa };
    },
    async impedimento(protocolo, texto = "o agente não tem acesso ao repositório de teste (fictício)") {
      const tarefa = await precisa(protocolo), u = await ultimaExec(tarefa);
      if (!u || ["conclusao", "impedimento", "cancelada"].includes(u.fase)) throw new Error("não há ordem em execução");
      await fase(u.codigo, "impedimento", texto); return { ordem: u.codigo };
    },
    /** entrega formal: conclusão da ordem EXECUTAR com a linha ENTREGA: (M-1); sem ordem ativa, abre uma */
    async entregar(protocolo) {
      const tarefa = await precisa(protocolo); let u = await ultimaExec(tarefa);
      if (!u || ["conclusao", "impedimento", "cancelada"].includes(u.fase)) u = { codigo: (await acoes.executar(protocolo, "retomar ou corrigir (fictício)")).ordem };
      const n = Number((await um("select count(*)::int as n from estudio_joana.eventos where protocolo = $1 and tipo = 'entrega'", [protocolo])).n) + 1;
      const commit = await commitDe(protocolo, n);
      await fase(u.codigo, "conclusao", `entregue (fictício)\n${linhaEntrega(commit)}`);
      return { ordem: u.codigo, commit };
    },
    /** revisão (D3): ordem AUDITAR; CORRIGIR = correção pedida; APROVADO = aprovado (só informação: a aprovação do Renato continua obrigatória) */
    async revisar(protocolo, veredito) {
      if (!["CORRIGIR", "APROVADO"].includes(veredito)) throw new Error("veredito: CORRIGIR ou APROVADO");
      const tarefa = await precisa(protocolo), commit = await ultimaEntrega(protocolo);
      if (!commit) throw new Error("não há entrega para revisar");
      const o = await emitir(tarefa, "desenvolvedor-3", "auditar", "AUDITAR ENTREGA (fictício)");
      await fase(o, "recebida", "", "d3-hml");
      await fase(o, "conclusao", linhaParecer(veredito, o, commit), "d3-hml");
      return { ordem: o, commit };
    },
    /** o que existe no banco do Motor pago (deve ser sempre zero: o canal nunca chega lá) */
    async pedidosMotor() { return Number((await um("select count(*)::int as n from public.pedidos")).n); },
    cadeia: () => rpc("conferir_cadeia", {}),
    /** integração com o Maestro (integracao-maestro/): a ordem que o Maestro propôs, emitida pela Joana (assinatura SIMULADA como conferida),
     *  e as fases gravadas por quem a recebeu (emissor do canal do agente na Central) */
    emitirOrdem: (tarefa, para, tipo, texto) => emitir(tarefa, para, tipo, texto),
    registrarFase: (codigo, f, detalhe, emissor) => fase(codigo, f, detalhe, emissor),
  };
  return acoes;
}
