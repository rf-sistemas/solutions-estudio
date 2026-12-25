// GET /pts/v1/painel/operacional (D1, ORD-20261225-G1LBNYQK): entrega ao painel do D6 o documento JOANA-OPERACIONAL/2. LABORATÓRIO, NÃO IMPLANTADO.
// Quem autentica é o index.ts: a rota fica dentro do bloco /pts/v1/painel/, com o mesmo loginHumano de /pts/v1/painel/central, ANTES de chegar aqui.
// Uma chamada ao banco, só leitura. A projeção fechada é a mesma do MCP v27 (projetar + limparTexto do D3), importada por commit, não copiada.
import { projetar, RE_CURSOR } from "https://raw.githubusercontent.com/rf-sistemas/solutions-estudio/e8b99c17ba985f1f282b7b314885c0855acea8b1/operacional-joana/mcp/operacional.ts";
import { limparTexto } from "https://raw.githubusercontent.com/rf-sistemas/solutions-estudio/916b55facd3a19de0a9e8828d993780d8db20876/supabase/functions/mcp-estudio-v21/protecao-dados.ts";

const FORMATO = "JOANA-OPERACIONAL/2", RE_TAREFA = /^TSK-\d{8}-[A-Z0-9]{5,8}$/, MAX_TAREFAS = 5;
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
  return r(200, doc);
}
