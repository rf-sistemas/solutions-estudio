// D8 · laboratório da integração ponta a ponta: o laboratório do canal (teste/apoio.mjs: rota do D4 v4, anfitrião, pessoas e equipe
// sobre o banco estudio_joana/4 num Postgres 16 DESCARTÁVEL) + o Maestro do D1 + a ponte do D8. Nada sai da máquina.
// Os DESENVOLVEDORES aqui são simulados: só gravam as fases da ordem na Central do laboratório (início, execução, conclusão),
// com a linha ENTREGA: (padrão do D1, linhaEntrega) ou o PARECER: vinculado (padrão do D4). Commits FICTÍCIOS (sha256 do protocolo).
import { createHash } from "node:crypto";
import { laboratorio, Pessoas } from "../teste/apoio.mjs";
import { linhaParecer } from "../equipe-laboratorio.mjs";
import { carregarMaestro } from "./maestro-alheio.mjs";
// D8_PONTE_MODULO: só para a contraprova (bin/contraprova.sh troca a ponte por uma cópia com uma regra desligada)
const { criarPonteMaestro, autorizacoesSimuladas } = await import(process.env.D8_PONTE_MODULO || new URL("./ponte-maestro.mjs", import.meta.url).href);

export const AUTORIZACOES_DEMO = [["dev1-claude", "executor", ["executar", "informar"]], ["desenvolvedor-3", "auditor", ["auditar", "informar"]]];
const um = async (b, q, p) => (await b.sql(q, p))[0];

export async function laboratorioMaestro(banco, { simular = AUTORIZACOES_DEMO, guardar } = {}) {
  const L = laboratorio(banco), M = await carregarMaestro(), registro = [];
  const ler = {
    painel: async () => (await um(banco, "select public.pts_central('painel', '{\"dias\":14}'::jsonb) as r")).r,
    janela: async () => (await um(banco, "select public.pts_central_janela('situacao', '{}'::jsonb) as r")).r,
    tarefas: async () => (await um(banco, "select public.pts_hml_joana('listar', '{}'::jsonb) as r")).r,
    decisoes: async () => (await um(banco, "select public.pts_hml_joana('decisoes', '{}'::jsonb) as r")).r,
  };
  const ehRenato = async (prot) => (await um(banco, "select solicitante::text = $2 as e from estudio_joana.pedidos where protocolo = $1", [prot, Pessoas.PESSOAS.renato]))?.e === true;
  const ponte = criarPonteMaestro({ M, joana: L.equipe, ler, ehRenato, guardar, registrar: (x) => registro.push(x),
    ajustarFontes: simular ? autorizacoesSimuladas(M, simular) : (f) => f });
  const emissor = async (agente) => ((await ler.painel()).canais.find((c) => c.agente === agente) || {}).emissor || agente;
  const ordem = async (codigo) => (await ler.painel()).ordens.find((o) => (o.ordem_id || o.codigo) === codigo);
  /** desenvolvedor simulado: registra início (recebida, sessão, execução) e conclusão com ENTREGA no padrão do D1 */
  const dev = {
    async iniciar(codigo) { const o = await ordem(codigo), em = await emissor(o.para); for (const f of ["recebida", "sessao_iniciada", "execucao"]) await L.equipe.registrarFase(codigo, f, "", em); return o; },
    async concluir(codigo, { semEntrega = false } = {}) {
      const o = await ordem(codigo), em = await emissor(o.para);
      const commit = createHash("sha256").update(`commit-ficticio:${codigo}`).digest("hex").slice(0, 40);
      const linha = M.linhaEntrega({ repo: "rf-sistemas/solutions-estudio", ramo: `claude/${o.para}-${o.tarefa.toLowerCase()}`, commit });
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
  return { L, M, ponte, ler, dev, registro, ehRenato };
}
