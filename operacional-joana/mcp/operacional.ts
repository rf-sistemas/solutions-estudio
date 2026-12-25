// Ferramenta estado_operacional do mcp-estudio (D1, v27): a Joana lê a Central numa chamada, sem pedir ao Renato leitura no banco.
// Só leitura; a função do banco (public.joana_operacional) só executa pela service_role e já devolve projeção fechada. Aqui entra a segunda camada (A-1):
// todo texto passa pelo limparTexto original do D3 e todo valor curto tem de caber num formato conhecido.
export const DESCRICAO_OPERACIONAL = "Estado operacional da Central numa chamada só (substitui central_janela + central_fila + central_atividade + pts_tarefa no acompanhamento): " +
  "janela, cada agente com pode_emitir_agora e o motivo, ordens abertas (com o total, inclusive as antigas), novidades em páginas (fases, notas, entregas confirmadas), " +
  "as tarefas pedidas com as finalidades já ocupadas, decisões pendentes, alertas e proteções. Guarde o 'cursor' e mande-o igual na próxima leitura; com ha_mais=true, chame de novo já. " +
  "Resposta perdida: repita o cursor antigo. Linha repetida: descarte pelo id. pode_emitir_agora olha saldo, ocupação e intervalo do agente; tarefa, finalidade e assinatura a Central confere na emissão.";
export const RE_CURSOR = /^JO2~\d{0,18}~\d{1,18}~\d{0,18}~\d{0,18}~\d{0,18}~\d{0,18}~[01]~\d{0,18}~(?:TSK-\d{8}-[0-9A-Z]{6})?~\d{0,9}~[01]$/;
const CAMPOS = ["v", "lido_em", "cursor", "ha_mais", "continuidade", "como_usar", "janela", "ritmo_pos_piloto", "agentes", "ordens_abertas", "ordens_abertas_resumo", "novidades", "tarefas", "decisoes_pendentes", "alertas_24h", "alertas_24h_total", "protecoes"];
const FORMATOS = [/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/, /^ORD-\d{8}-[0-9A-Z]{5,8}$/, /^TSK-\d{8}-[0-9A-Z]{5,8}(?:#\d{1,9})?$/, /^[01]-\d{1,18}$/, /^JOANA-OPERACIONAL\/\d$/, /^entrega\/ord-\d{8}-[0-9a-z]{8}$/];
type Limpar = (v: unknown, n?: number) => string | null;
export function projetar(r: any, limpar: Limpar): unknown {
  const nome = (v: string) => /^[A-Za-z0-9][A-Za-z0-9._\/-]{0,119}$/.test(v) && !/[^._\/-]{21,}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}/i.test(v) && ((s) => limpar(s) === s)(v.replace(/[-_\/]+/g, " ").trim());
  const valor = (k: string, v: any): any => {
    if (Array.isArray(v)) return v.map((x) => valor(k, x));
    if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([c, x]) => [c, valor(c, x)]));
    if (typeof v !== "string") return v;
    if (k === "cursor") return RE_CURSOR.test(v) ? v : null;
    if (k === "commit") return /^[0-9a-f]{40}$/.test(v) ? v : null;
    return FORMATOS.some((f) => f.test(v)) || nome(v) ? v : limpar(v, 600);
  };
  return r && typeof r === "object" && !Array.isArray(r) ? Object.fromEntries(CAMPOS.filter((k) => k in r).map((k) => [k, valor(k, r[k])])) : null;
}
export function registrarOperacional(reg: (n: string, d: string, s: Record<string, unknown>, f: (a: any) => Promise<unknown>) => void, z: any,
                                     rpc: (fn: string, args: Record<string, unknown>) => Promise<unknown>, limpar: Limpar) {
  reg("estado_operacional", DESCRICAO_OPERACIONAL, {
    tarefas: z.array(z.string().regex(/^TSK-[0-9]{8}-[A-Z0-9]{5,8}$/)).max(5).optional().describe("Até 5 tarefas para trazer estado, últimos eventos, escopo e finalidades ocupadas (ex.: TSK-20261223-PYGHAP)."),
    cursor: z.string().regex(RE_CURSOR).optional().describe("O 'cursor' da leitura anterior, igual. Não use junto com 'desde'."),
    desde: z.string().datetime({ offset: true }).optional().describe("Só para começar ou recuperar um intervalo, no máximo 48 h. Sem cursor nem desde = últimas 2 h."),
    abertas_apos: z.string().regex(/^[01]-\d{1,18}$/).optional().describe("Próxima página de ordens_abertas: o 'abertas_apos' de ordens_abertas_resumo."),
  }, async ({ tarefas, cursor, desde, abertas_apos }) => projetar(await rpc("joana_operacional", { p: { tarefas: tarefas ?? [], ...(cursor ? { cursor } : {}), ...(desde ? { desde } : {}), ...(abertas_apos ? { abertas_apos } : {}) } }), limpar));
}
