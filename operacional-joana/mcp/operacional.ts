// Ferramenta estado_operacional do mcp-estudio (D1, v27): a Joana lê a Central numa chamada, sem pedir ao Renato leitura no banco.
// Só leitura; a função do banco (public.joana_operacional) só executa pela service_role e devolve projeção fechada.
export const DESCRICAO_OPERACIONAL = "Estado operacional da Central numa chamada só (substitui central_janela + central_fila + central_atividade + pts_tarefa no acompanhamento): " +
  "janela, cada agente com pode_emitir_agora e o motivo (mesma conta das travas da Central e do ritmo pós-piloto), ordens abertas, novidades desde o cursor " +
  "(fases, notas, entregas confirmadas), as tarefas pedidas, decisões pendentes, alertas e as proteções que o Renato conferia à mão (S20, guardas, C-8, canais e emissores). " +
  "Use 'desde' = 'cursor' da leitura anterior. pode_emitir_agora=true depois de uma entrega confirmada: emita a próxima ordem sem esperar o Renato.";
export function registrarOperacional(reg: (n: string, d: string, s: Record<string, unknown>, f: (a: any) => Promise<unknown>) => void, z: any,
                                     rpc: (fn: string, args: Record<string, unknown>) => Promise<unknown>) {
  reg("estado_operacional", DESCRICAO_OPERACIONAL, {
    tarefas: z.array(z.string().regex(/^TSK-[0-9]{8}-[A-Z0-9]{5,8}$/)).max(5).optional().describe("Até 5 tarefas para trazer estado e últimos eventos (ex.: TSK-20261223-PYGHAP)."),
    desde: z.string().datetime({ offset: true }).optional().describe("O 'cursor' da leitura anterior. Vazio = últimas 2 h; no máximo 48 h."),
  }, async ({ tarefas, desde }) => rpc("joana_operacional", { p: { tarefas: tarefas ?? [], ...(desde ? { desde } : {}) } }));
}
