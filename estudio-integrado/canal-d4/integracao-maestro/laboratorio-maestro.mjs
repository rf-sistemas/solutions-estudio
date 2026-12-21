// D8 · laboratório da integração ponta a ponta: o laboratório do canal (teste/apoio.mjs: rota do D4 v4, anfitrião, pessoas e equipe
// sobre o banco estudio_joana/4 num Postgres 16 DESCARTÁVEL) + o Maestro do D1 + a ponte do D8. Nada sai da máquina.
// Os DESENVOLVEDORES aqui são simulados: só gravam as fases da ordem na Central do laboratório (início, execução, conclusão),
// com a linha ENTREGA: (padrão do D1, linhaEntrega) ou o PARECER: vinculado (padrão do D4). Commits FICTÍCIOS (sha256 do código da ordem).
// v2 (D1 @040253f): a entrega vai para o ramo da própria ordem (entrega/<código>) e o "git remoto" fictício guarda a ponta de cada ramo
// (evidência do E-7). A decisão do Renato é uma linha de pts_hml.decisoes gravada pelo teste (SIMULADO: no real só pts_hml.decidir com
// a âncora OD 013 da rota de decisão e o login do Renato a produz).
import { createHash } from "node:crypto";
import { laboratorio } from "../teste/apoio.mjs";
import { linhaParecer } from "../equipe-laboratorio.mjs";
import { carregarMaestro } from "./maestro-alheio.mjs";
// D8_PONTE_MODULO: só para a contraprova (bin/contraprova.sh troca a ponte por uma cópia com uma regra desligada)
const { criarPonteMaestro, autorizacoesSimuladas } = await import(process.env.D8_PONTE_MODULO || new URL("./ponte-maestro.mjs", import.meta.url).href);

export const AUTORIZACOES_DEMO = [["dev1-claude", "executor", ["executar", "informar"]], ["desenvolvedor-3", "auditor", ["auditar", "informar"]]];
const um = async (b, q, p) => (await b.sql(q, p))[0];

export async function laboratorioMaestro(banco, { simular = AUTORIZACOES_DEMO, guardar } = {}) {
  const L = laboratorio(banco), M = await carregarMaestro(), registro = [];
  // SIMULADO no banco DESCARTÁVEL: o emissor de cada agente autorizado fica ativo (no HML o do D2 está suspenso), para ele gravar as fases
  for (const [id] of simular || []) await banco.exec("update pts_hml.emissores e set ativo = true from pts_hml.canais c where c.agente = $1 and c.emissor = e.id and not e.ativo", [id]);
  const ler = {
    painel: async () => (await um(banco, "select public.pts_central('painel', '{\"dias\":14}'::jsonb) as r")).r,
    janela: async () => (await um(banco, "select public.pts_central_janela('situacao', '{}'::jsonb) as r")).r,
    tarefas: async () => (await um(banco, "select public.pts_hml_joana('listar', '{}'::jsonb) as r")).r,
    decisoes: async () => (await um(banco, "select public.pts_hml_joana('decisoes', '{}'::jsonb) as r")).r,
  };
  const git = {};   // "git remoto" FICTÍCIO: { repo: { ramo: ponta } }
  ler.pontas = async () => JSON.parse(JSON.stringify(git));
  // histórico da tarefa: no laboratório o painel tem TODAS as ordens (banco novo), então o histórico é completo
  ler.historico = async (tarefa) => { const p = await ler.painel(), ordens = p.ordens.filter((o) => o.tarefa === tarefa); return { ordens, canais: p.canais, historico: { tarefa, completo: true, total: ordens.length } }; };
  ler.decisoesPTS = async (tarefas) => (await um(banco, `select coalesce(jsonb_agg(jsonb_build_object('id', id, 'tarefa', tarefa, 'motivo', motivo, 'decisao', decisao, 'por', por,
    'decidido_em', decidido_em) order by id), '[]'::jsonb) as l from pts_hml.decisoes where tarefa = any(string_to_array($1, ','))`, [tarefas.join(",")])).l;
  const ponte = criarPonteMaestro({ M, joana: L.equipe, ler, guardar, registrar: (x) => registro.push(x),
    ajustarFontes: simular ? autorizacoesSimuladas(M, simular) : (f) => f });
  const emissor = async (agente) => ((await ler.painel()).canais.find((c) => c.agente === agente) || {}).emissor || agente;
  const ordem = async (codigo) => (await ler.painel()).ordens.find((o) => (o.ordem_id || o.codigo) === codigo);
  /** desenvolvedor simulado: registra início (recebida, sessão, execução) e conclusão com ENTREGA no padrão do D1 */
  const dev = {
    async iniciar(codigo) { const o = await ordem(codigo), em = await emissor(o.para); for (const f of ["recebida", "sessao_iniciada", "execucao"]) await L.equipe.registrarFase(codigo, f, "", em); return o; },
    async concluir(codigo, { semEntrega = false, ramo = null, foraDaPonta = false } = {}) {
      const o = await ordem(codigo), em = await emissor(o.para), repo = "rf-sistemas/solutions-estudio";
      const commit = createHash("sha256").update(`commit-ficticio:${codigo}`).digest("hex").slice(0, 40);
      const r = ramo || `entrega/${codigo.toLowerCase()}`;
      (git[repo] = git[repo] || {})[r] = foraDaPonta ? createHash("sha256").update(`outro:${codigo}`).digest("hex").slice(0, 40) : commit;
      const linha = M.linhaEntrega({ repo, ramo: r, commit });
      await L.equipe.registrarFase(codigo, "conclusao", semEntrega ? "Concluí (fictício), mas esqueci a linha de entrega." : `Concluído (fictício). Testes 3/3.\n${linha}`, em);
      return { commit, linha };
    },
    /** auditor simulado: recebe a ordem auditar e conclui com PARECER vinculado (ordem = a própria, commit = o da entrega auditada) */
    async auditar(codigo, veredito, commit) {
      const o = await ordem(codigo), em = await emissor(o.para);
      await L.equipe.registrarFase(codigo, "recebida", "", em);
      await L.equipe.registrarFase(codigo, "conclusao", `${linhaParecer(veredito, codigo, commit)}\nR-1: ${veredito === "APROVADO" ? "sem ressalvas" : "ajustar o total"} (fictício).`, em);
    },
  };
  /** decisão na PTS (SIMULADA como fixture: a linha que pts_hml.decidir gravaria). motivo aprovacao, decidida agora (ou antes, para o teste) */
  const pts = {
    async decidir(tarefa, { por = "renato.couto", decisao = "aprovada", motivo = "aprovacao", haSegundos = 0 } = {}) {
      return Number(await banco.exec(`insert into pts_hml.decisoes (tarefa, motivo, detalhe, decidido_em, decisao, por)
        values ($1, $2, 'decisão do laboratório (fixture do D8, SIMULADA)', now() - make_interval(secs => $3::int), $4, $5) returning id`, [tarefa, motivo, haSegundos, decisao, por]));
    },
  };
  return { L, M, ponte, ler, dev, registro, pts, git };
}
