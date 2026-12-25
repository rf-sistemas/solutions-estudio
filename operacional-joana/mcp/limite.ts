// Orçamento por hora do mcp-estudio (D1, v27). O balde de 60/h de hoje continua IGUAL para todas as ferramentas e métodos de antes.
// A leitura consolidada (estado_operacional: só leitura, projeção fechada, uma RPC) tem balde próprio, para que o acompanhamento não
// esgote o limite das ferramentas que emitem ordem ou gravam. Um pedido só cai no balde próprio se TODAS as chamadas dele forem essa leitura.
export const LEITURA_CONSOLIDADA = "estado_operacional";
export const LIMITE_GERAL_HORA = 60;
export const LIMITE_CONSOLIDADA_HORA = 120;
/** Nomes das ferramentas chamadas no corpo JSON-RPC (objeto ou lote). Outro método conta como "#protocolo". Corpo ilegível = null (vai ao balde geral). */
export function nomesChamados(corpo: string): string[] | null {
  let m: unknown; try { m = JSON.parse(corpo); } catch { return null; }
  const L = Array.isArray(m) ? m : [m]; if (L.length === 0 || L.length > 20) return null;
  return L.map((x: any) => x && x.method === "tools/call" && typeof x.params?.name === "string" ? x.params.name : "#protocolo");
}
export type Balde = { nome: "geral" | "consolidada"; limite: number; mensagem: string };
export function balde(nomes: string[] | null): Balde {
  if (nomes && nomes.length > 0 && nomes.every((n) => n === LEITURA_CONSOLIDADA))
    return { nome: "consolidada", limite: LIMITE_CONSOLIDADA_HORA, mensagem: `limite de ${LIMITE_CONSOLIDADA_HORA} leituras consolidadas por hora` };
  return { nome: "geral", limite: LIMITE_GERAL_HORA, mensagem: `limite de ${LIMITE_GERAL_HORA} chamadas por hora` };
}
/** Conta no mcp_log o que pesa no balde: o geral exclui a leitura consolidada; o próprio só conta ela. */
export async function excedeu(admin: any, uid: string, b: Balde, agora = Date.now()): Promise<boolean> {
  const desde = new Date(agora - 3600e3).toISOString();
  let q = admin.from("mcp_log").select("id", { count: "exact", head: true }).eq("user_id", uid).gte("quando", desde);
  q = b.nome === "consolidada" ? q.eq("ferramenta", LEITURA_CONSOLIDADA) : q.neq("ferramenta", LEITURA_CONSOLIDADA);
  const n = await q; return (n.count || 0) >= b.limite;
}
