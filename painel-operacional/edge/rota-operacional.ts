// GET /pts/v1/painel/operacional (D1, ORD-20261225-G1LBNYQK): entrega ao painel do D6 o documento JOANA-OPERACIONAL/2. LABORATÓRIO, NÃO IMPLANTADO.
// Quem autentica é o index.ts: a rota fica dentro do bloco /pts/v1/painel/, com o mesmo loginHumano de /pts/v1/painel/central, ANTES de chegar aqui.
// ORD-20261225-95RXBQEK: a mesma chamada traz também "limites" (public.painel_operacional = joana_operacional + CENTRAL-LIMITES/1).
// Uma chamada ao banco, só leitura. A projeção fechada é a mesma do MCP v27 (projetar + limparTexto do D3), importada por commit, não copiada.
import { projetar, RE_CURSOR } from "https://raw.githubusercontent.com/rf-sistemas/solutions-estudio/e8b99c17ba985f1f282b7b314885c0855acea8b1/operacional-joana/mcp/operacional.ts";
import { limparTexto } from "https://raw.githubusercontent.com/rf-sistemas/solutions-estudio/916b55facd3a19de0a9e8828d993780d8db20876/supabase/functions/mcp-estudio-v21/protecao-dados.ts";

const FORMATO = "JOANA-OPERACIONAL/2", RE_TAREFA = /^TSK-\d{8}-[A-Z0-9]{5,8}$/, MAX_TAREFAS = 5, RE_HORA = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?(Z|[+-]\d\d:\d\d)$/;
type Resposta = { status: number; corpo: unknown; erro: string | null; cabecalhos: Record<string, string> };
type Rpc = (p: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { code?: string; message?: string } | null }>;
const r = (status: number, corpo: unknown, erro: string | null = null, mais: Record<string, string> = {}): Resposta => ({ status, corpo, erro, cabecalhos: { "Cache-Control": "no-store", ...mais } });

/** Só cursor e tarefas (separadas por vírgula), uma vez cada. Parâmetro desconhecido é recusado: ignorado, faria o painel achar que foi atendido. */
export function lerParametros(q: URLSearchParams): { p: Record<string, unknown> } | { recusa: string } {
  for (const k of new Set(q.keys())) {
    if (k !== "cursor" && k !== "tarefas") return { recusa: "parâmetro não aceito: use cursor e tarefas" };
    if (q.getAll(k).length > 1) return { recusa: "parâmetro repetido" };
  }
  const cursor = q.get("cursor"), lista = q.get("tarefas");
  if (cursor !== null && !RE_CURSOR.test(cursor)) return { recusa: "cursor inválido: use o texto exato da leitura anterior ou comece sem ele" };
  const tarefas = lista === null ? [] : [...new Set(lista.split(","))];
  if (tarefas.length > MAX_TAREFAS || tarefas.some((t) => !RE_TAREFA.test(t))) return { recusa: "tarefas: até 5 códigos TSK separados por vírgula" };
  return { p: { tarefas, ...(cursor !== null ? { cursor } : {}) } };
}

/** CENTRAL-LIMITES/1 (contrato do D6, c7aa5bd), projeção fechada: só os campos do contrato, só inteiro na faixa. O que não for assim sai null: o painel diz que não sabe. */
export function projetarLimites(x: any): Record<string, unknown> | null {
  if (!x || typeof x !== "object" || x.v !== "CENTRAL-LIMITES/1" || typeof x.lido_em !== "string" || !RE_HORA.test(x.lido_em) || !Array.isArray(x.agentes)) return null;
  const int = (v: unknown, min: number, max: number) => (typeof v === "number" && Number.isInteger(v) && v >= min && v <= max ? v : null);
  return { v: x.v, lido_em: x.lido_em, ciclo: { periodo_s: int(x.ciclo?.periodo_s, 1, 86400), acionamento_apos_s: int(x.ciclo?.acionamento_apos_s, 0, 86400) },
    agentes: x.agentes.slice(0, 50).filter((a: any) => typeof a?.agente === "string" && /^[a-z0-9-]{3,40}$/.test(a.agente)).map((a: any) => ({ agente: a.agente,
      prazo_sessao_min: int(a.prazo_sessao_min, 1, 1440), retomadas_max: int(a.retomadas_max, 0, 9), validade_min_min: int(a.validade_min_min, 0, 1440) })) };
}

/** O erro do banco nunca sai: nem na resposta, nem no registro de chamadas (lá fica só o código). */
export async function rotaOperacional(q: URLSearchParams, rpc: Rpc): Promise<Resposta> {
  const lido = lerParametros(q);
  if ("recusa" in lido) return r(400, { erro: lido.recusa }, "parâmetros");
  let data: unknown, error: { code?: string; message?: string } | null;
  try { ({ data, error } = await rpc(lido.p)); } catch (e) { data = null; error = { code: "", message: String((e as Error)?.message || e) }; }
  if (error) {
    const c = /^[A-Z0-9]{5,8}$/.test(error.code || "") ? error.code! : "sem código", erro = "operacional: " + c;
    if (c === "22023") return r(400, { erro: "cursor ou tarefas recusados pela Central: comece sem o cursor" }, erro);   // o D6 recomeça sem cursor no 400
    if (["PGRST202", "42883", "42501"].includes(c)) return r(501, { erro: "leitura operacional não instalada neste ambiente" }, erro);   // o D6 para de insistir no 501 e usa as leituras de hoje
    if (/^(53|57|08|PGRST00)/.test(c) || (c === "sem código" && /timeout|connect|fetch failed|network|too many/i.test(error.message || ""))) return r(503, { erro: "registro ocupado, tente de novo" }, erro, { "Retry-After": "5" });
    return r(500, { erro: "falha interna" }, erro);
  }
  const doc = projetar(data, limparTexto) as { v?: string } | null;
  if (doc?.v !== FORMATO) return r(502, { erro: "a Central respondeu num formato não reconhecido" }, "operacional: formato");
  return r(200, { ...doc, limites: projetarLimites((data as any)?.limites) });   // a projeção do MCP descarta "limites"; aqui entra só a parte conferida
}
