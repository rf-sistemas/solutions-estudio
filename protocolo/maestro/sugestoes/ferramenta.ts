// mcp-estudio · ferramenta maestro_sugestoes (D1, 21/12/2026). SÓ LEITURA. Candidata para a versão DEPOIS da v18 (não entra na v18).
// Lê quatro RPCs já existentes e só de leitura — pts_central('painel'), pts_central_janela('situacao'), pts_hml_joana('listar'),
// pts_hml_joana('decisoes') — e o Registro de Agentes do D7 fixado por commit. Não chama emitir, avaliar, abrir, retomar nem cancelar.
// Fonte que falha vira "não lida": nada que dependa dela fica "disponível" (falha fechada). Saída por projeção fechada (sem texto livre do banco).
// deno-lint-ignore-file no-explicit-any
import { maestroSugestoes, ESTADOS, VERSAO } from "./sugestoes.mjs";
import { distribuir } from "../distribuicao/distribuicao.mjs";
import { DESENVOLVEDORES, ESPECIALIDADES } from "../distribuicao/cenarios.mjs";
import { classificarFila, conferirDuplicidade } from "../../../autonomia-d4/fila/classificar.mjs";
import { lerEntrega, lerParecerVinculado, proximoPasso } from "../../../autonomia-d4/coordenacao/proximo-passo.mjs";
import { conferirConclusao } from "../ciclo/entrega.mjs";
import { proximoPassoConferido, situacaoDaDemanda } from "../ciclo/ciclo.mjs";
import escopoD7 from "https://raw.githubusercontent.com/rf-sistemas/solutions-estudio/da249c479969192347518d333b7796881b58aeb7/registro-agentes/escopo.json" with { type: "json" };
// Registro de Agentes do D7 @ da249c4 (sem cópia: importado do commit fixado)
import * as coreD7 from "https://raw.githubusercontent.com/rf-sistemas/solutions-estudio/da249c479969192347518d333b7796881b58aeb7/registro-agentes/registro-core.mjs";
import rD1 from "https://raw.githubusercontent.com/rf-sistemas/solutions-estudio/da249c479969192347518d333b7796881b58aeb7/registro-agentes/agentes/dev1-claude.json" with { type: "json" };
import rD2 from "https://raw.githubusercontent.com/rf-sistemas/solutions-estudio/da249c479969192347518d333b7796881b58aeb7/registro-agentes/agentes/desenvolvedor-2.json" with { type: "json" };
import rD3 from "https://raw.githubusercontent.com/rf-sistemas/solutions-estudio/da249c479969192347518d333b7796881b58aeb7/registro-agentes/agentes/desenvolvedor-3.json" with { type: "json" };
import rD5 from "https://raw.githubusercontent.com/rf-sistemas/solutions-estudio/da249c479969192347518d333b7796881b58aeb7/registro-agentes/agentes/desenvolvedor-5.json" with { type: "json" };
import rD7 from "https://raw.githubusercontent.com/rf-sistemas/solutions-estudio/da249c479969192347518d333b7796881b58aeb7/registro-agentes/agentes/desenvolvedor-7.json" with { type: "json" };

type Reg = (nome: string, desc: string, schema: Record<string, any>, fn: (a: any) => Promise<unknown>, escrita?: boolean) => void;
type Rpc = (fn: string, args: Record<string, unknown>) => Promise<any>;
/** as ÚNICAS chamadas que esta ferramenta faz (conferido no teste MS-11) */
export const LEITURAS = [
  ["pts_central", { op: "painel", p: { dias: 14 } }],
  ["pts_central_janela", { op: "situacao", p: {} }],
  ["pts_hml_joana", { p_acao: "listar", p: {} }],
  ["pts_hml_joana", { p_acao: "decisoes", p: {} }],
] as const;
/** ligação do piloto (só com o parâmetro tarefa): as leituras do D4 que já existem no HML e só fazem select */
export const LEITURAS_CICLO = [
  ["pts_central_d4", { op: "historico_tarefa", p: { tarefa: "<tarefa>" } }],
  ["pts_central_d4", { op: "parecer_autenticado", p: { codigo: "<ordem auditar concluída>" } }],
] as const;
/** Registro de Agentes do D7, fixado por commit (sem cópia): o ramo do D7 continua sendo a fonte */
export const REGISTRO_COMMIT = "da249c4";

export function registrarMaestroSugestoes(reg: Reg, rpc: Rpc, z: any, carregarRegistro: () => Promise<{ avaliarAcionamento: any; agentes: any[] } | null> = carregarRegistroFixado) {
  reg("maestro_sugestoes",
    "Maestro (só leitura): situação REAL de cada desenvolvedor D1–D8 — Disponível para acionamento, Trabalhando, Aguardando decisão, Canal inativo, Sem cadastro ou Situação desconhecida — com os fatos e a fonte de cada um, os impedimentos e as próximas ações (de quem é a decisão). Sugere atividade só a quem tem prova positiva de disponibilidade. Nunca conta um agente como disponível só por não ter atividade. Não emite, não aciona e não altera nada.",
    { agente: z.enum(DESENVOLVEDORES.map((d: any) => d.apelido) as [string, ...string[]]).optional().describe("D1…D8; vazio = todos"),
      tarefa: z.string().regex(/^TSK-\d{8}-[0-9A-Z]{6}$/).optional().describe("piloto: acompanha o ciclo desta tarefa (passo do D4 + conferência da ENTREGA + situação da demanda)") },
    async (a: { agente?: string; tarefa?: string }) => {
      const lidas = await Promise.allSettled(LEITURAS.map(([fn, args]) => rpc(fn, args as any)));
      const v = (i: number) => (lidas[i].status === "fulfilled" ? (lidas[i] as PromiseFulfilledResult<any>).value : null);
      const lido = new Date().toISOString();
      let R: Awaited<ReturnType<typeof carregarRegistro>> = null;
      try { R = await carregarRegistro(); } catch { R = null; }
      const fontes = {
        painel: v(0), janela: v(1), tarefas: v(2), decisoes: v(3), registro: R?.agentes ?? null,
        lido_em: { painel: lido, janela: lido, tarefas: lido, decisoes: lido },
        desenvolvedores: DESENVOLVEDORES, especialidades: ESPECIALIDADES, demandas: [],
      };
      const dep = { avaliarAcionamento: R?.avaliarAcionamento ?? (() => ({ acionavel: "desconhecido", canais: [] })), classificarFila, conferirDuplicidade, lerEntrega, lerParecerVinculado, distribuir };
      const r: any = maestroSugestoes(fontes, dep, new Date());   // sem textoLivre: projeção fechada
      const falhas = ["painel", "janela", "tarefas", "decisoes"].filter((_, i) => lidas[i].status === "rejected");
      if (!R) falhas.push("registro");
      const agentes = a.agente ? r.agentes.filter((x: any) => x.dev === a.agente) : r.agentes;
      let ciclo: any = undefined;
      if (a.tarefa) ciclo = await cicloDaTarefa(rpc, a.tarefa).catch(() => ({ tarefa: a.tarefa, etapa: "leitura-falhou", acao: "pedir_decisao", situacao: "em_decisao", motivo: "não foi possível ler o histórico da tarefa (falha fechada)" }));
      return { versao: VERSAO, em: r.em, somente_leitura: true, registro_commit: REGISTRO_COMMIT, fontes_nao_lidas: falhas, ...(ciclo ? { ciclo } : {}),
        resumo: Object.fromEntries(Object.keys(ESTADOS).map((k) => [ESTADOS[k as keyof typeof ESTADOS], r.agentes.filter((x: any) => x.estado === k).map((x: any) => x.dev)])),
        agentes: agentes.map((x: any) => ({ dev: x.dev, estado: x.estado, rotulo: x.rotulo, motivo: x.motivo, fatos: x.sinais, proximas_acoes: x.proximas_acoes, pendencias: x.pendencias })),
        sugestoes: r.sugestoes.map((s: any) => ({ dev: s.apelido, demanda: s.demanda, tipo: s.tipo, motivo: s.motivo })),
        impedimentos: r.impedimentos, observacoes: r.observacoes, aviso: r.aviso };
    });
}

/** Registro do D7 no commit fixado (imutável por SHA; empacotado na implantação, sem rede em tempo de execução — mesmo padrão do wrapper v18).
 *  REGISTRO_SHA256 é conferido pelo conferir-maestro.sh contra o conteúdo baixado e contra o git. */
export const REGISTRO_SHA256: Record<string, string> = {
  "escopo.json": "d0d12b4b63a546eede813139a48d4ab41d25c931cb3c34d3d00c3d915fe3d9ed",
  "registro-core.mjs": "c0dfdd30e2f346bed1e63594c706ac29f12f89fd150ab8992e4b8e6b5a8e17c0",
  "agentes/desenvolvedor-2.json": "e207b4487ab16861bc86a8d626e5e77056eb62b2e2d967a3d1ab904a67395c2d",
  "agentes/desenvolvedor-3.json": "75bf1c9b0d93184c26cab08477c931d757ba1971e1a0b2048afd09912f918dfd",
  "agentes/desenvolvedor-5.json": "99cebc49ea21d26df0c7b84a7cb3af86f243407532ef92011ab5b8e6e296d2d0",
  "agentes/desenvolvedor-7.json": "a808cb1b5c33517e3301b051783bed7d3d6ff7e54a24982975e1e28a8c343214",
  "agentes/dev1-claude.json": "cc395b3bd5b3d7942365b9ecdcefea2643b27705622bc485371f2a164ac92f28",
};
export const carregarRegistroFixado = async () => ({ avaliarAcionamento: coreD7.avaliarAcionamento, agentes: [rD2, rD3, rD5, rD7, rD1] });

const ETAPAS_COM_TEXTO_LIVRE = new Set(["bloqueada"]);   // o motivo da etapa "bloqueada" traz o texto do impedimento: sai fechado
/** ligação Maestro ↔ Estúdio para o piloto: o passo do D4 (com histórico completo e V-5 lidos do HML) + FS-6 + situação da demanda.
 *  Sem a porta de autoria (V-6) aqui, o passo para em "conferir-autoria" quando houver entrega — é o ponto em que a Joana confere. */
export async function cicloDaTarefa(rpc: Rpc, tarefa: string) {
  const h = await rpc("pts_central_d4", { op: "historico_tarefa", p: { tarefa } });
  const painel = { ordens: h?.ordens ?? [], historico: h?.historico };
  const autenticidade: Record<string, unknown> = {};
  for (const o of painel.ordens.filter((x: any) => x.para === "desenvolvedor-3" && x.tipo === "auditar" && x.estado === "concluida"))
    autenticidade[o.codigo] = await rpc("pts_central_d4", { op: "parecer_autenticado", p: { codigo: o.codigo } }).catch(() => ({ autenticado: false, motivo: "leitura falhou" }));
  const dep = { proximoPasso, conferirConclusao, lerEntrega };
  const p: any = proximoPassoConferido(painel, tarefa, new Date(), { escopo: escopoD7, autenticidade }, dep);
  return { tarefa, etapa: p.etapa, acao: p.acao, rodada: p.rodada, referencia: p.referencia ?? null, situacao: situacaoDaDemanda(p),
    motivo: ETAPAS_COM_TEXTO_LIVRE.has(p.etapa) ? "ordem impedida: ver central_atividade" : p.motivo,
    entrega: p.entrega_conferida ?? p.conferir?.entrega ?? null, historico_completo: !!painel.historico?.completo };
}
