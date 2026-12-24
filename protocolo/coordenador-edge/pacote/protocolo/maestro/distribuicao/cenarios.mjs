// Cenários da simulação (D1, 21/12/2026). DADOS FICTÍCIOS: tarefas, ordens e conclusões inventadas; nada vem do PTS real.
// Registro: os 5 agentes REAIS do D7 (da249c4) no cenário A; no B, D2–D8 SIMULADOS como ativos (marcados _simulado) só para demonstrar.
// Especialidades: PROPOSTA do D1 a partir do histórico do Estúdio (o Registro ainda não tem o campo; sugerido ao D7).
export const DESENVOLVEDORES = [
  { id: "dev1-claude", apelido: "D1" }, { id: "desenvolvedor-2", apelido: "D2" }, { id: "desenvolvedor-3", apelido: "D3" }, { id: "desenvolvedor-4", apelido: "D4" },
  { id: "desenvolvedor-5", apelido: "D5" }, { id: "desenvolvedor-6", apelido: "D6" }, { id: "desenvolvedor-7", apelido: "D7" }, { id: "desenvolvedor-8", apelido: "D8" }];
export const ESPECIALIDADES = {
  "dev1-claude": { areas: ["backend", "mcp", "sql"] }, "desenvolvedor-2": { areas: ["ia", "backend"] }, "desenvolvedor-3": { areas: ["auditoria"] },
  "desenvolvedor-4": { areas: ["coordenacao", "sql", "canal"] }, "desenvolvedor-5": { areas: ["auditoria", "validacao"] }, "desenvolvedor-6": { areas: ["visual", "aprovacao"] },
  "desenvolvedor-7": { areas: ["frontend", "visual"] }, "desenvolvedor-8": { areas: ["funcoes", "frontend", "canal"] } };
/** agente simulado no formato REGISTRO-AGENTES/2 (canal ponte-v2 configurado e ligado) */
export function simulado(id, apelido, papel, tipos, teto = 6) {
  return { versao: "REGISTRO-AGENTES/2", _simulado: true, id, apelido, papel, situacao: "ativo", emissor_pts: id, identidades: [], alcance: [],
    ordens: { tipos }, limites: { teto_24h: teto, max_janela: teto, custo_brl_acionamento: 0, orcamento_brl_24h: 0, bloqueado: false },
    canais: [{ id: "ponte-v2", modo: "ponte_v2", papel: "unico", configurado: true, habilitado: { valor: true, fonte: "SIMULADO" } }], historico: [] };
}
const H = (h) => new Date(Date.UTC(2026, 11, 21, h, 0, 0)).toISOString();
const ord = (id, para, tarefa, tipo, fin, estado, criada, extra = {}) => ({ id, codigo: `ORD-20261221-SIM${String(id).padStart(5, "0")}`, para, tarefa, tipo,
  texto: `[finalidade: ${fin}] simulação`, estado, criada_em: H(criada), expira_em: H(criada + 24), atividade: [], ...extra });
export const DEMANDAS = [
  { id: "DM-01", titulo: "MCP v18 — conferir loginMcp", area: "mcp", tipo: "executar", prioridade: 4, criada_em: H(1), tarefa: "TSK-20261221-SIM001", finalidade: "execucao" },
  { id: "DM-02", titulo: "IAP — rodada M7/M8", area: "ia", tipo: "executar", prioridade: 3, criada_em: H(1), tarefa: "TSK-20261221-SIM002", finalidade: "execucao" },
  { id: "DM-03", titulo: "Canal Joana — SQL v5.1 no HML", area: "canal", tipo: "executar", prioridade: 4, criada_em: H(2), tarefa: "TSK-20261221-SIM003", finalidade: "execucao" },
  { id: "DM-04", titulo: "Painel visual — aprovação por demanda", area: "visual", tipo: "executar", prioridade: 2, criada_em: H(2), tarefa: "TSK-20261221-SIM004", finalidade: "execucao" },
  { id: "DM-05", titulo: "SOL v15 — juntar ramo da Joana", area: "frontend", tipo: "executar", prioridade: 3, criada_em: H(3), tarefa: "TSK-20261221-SIM005", finalidade: "execucao" },
  { id: "DM-06", titulo: "Função estudio-joana — fixar supabase-js", area: "funcoes", tipo: "executar", prioridade: 2, criada_em: H(3), tarefa: "TSK-20261221-SIM006", finalidade: "execucao" },
  { id: "DM-07", titulo: "Recebimento automático — passo 4 (agenda)", area: "sql", tipo: "executar", prioridade: 3, criada_em: H(4), tarefa: "TSK-20261221-SIM007", finalidade: "execucao", depende_de: ["DM-01"] },
  { id: "DM-08", titulo: "Pedido repetido da IAP (mesma tarefa da DM-02)", area: "ia", tipo: "executar", prioridade: 3, criada_em: H(4), tarefa: "TSK-20261221-SIM002", finalidade: "execucao" },
  { id: "DM-09", titulo: "Migração de dados de cliente (sem especialista)", area: "dados-cliente", tipo: "executar", prioridade: 1, criada_em: H(5), tarefa: "TSK-20261221-SIM009", finalidade: "execucao" },
  { id: "DM-10", titulo: "Validar parecer do canal (DV)", area: "validacao", tipo: "auditar", prioridade: 2, criada_em: H(5), tarefa: "TSK-20261221-SIM010", finalidade: "auditoria-1", autor_entrega: "desenvolvedor-4" },
];
/** painel da Central na rodada 1: D2 já trabalha na DM-02 (em execução); D8 tem uma ordem impedida antiga */
export const PAINEL_R1 = { ordens: [
  ord(1, "desenvolvedor-2", "TSK-20261221-SIM002", "executar", "execucao", "em_execucao", 6, { atividade: [{ fase: "recebida", em: H(6) }] }),
  ord(2, "desenvolvedor-8", "TSK-20261221-SIM099", "executar", "execucao", "impedida", 5, { motivo: "patch divergente" }),
  ord(3, "dev1-claude", "TSK-20261221-SIM098", "executar", "execucao", "concluida", 2) ] };
export const JANELA_TODOS = Object.fromEntries(DESENVOLVEDORES.map((d) => [d.id, true]));
export { H, ord };
