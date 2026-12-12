// mcp-estudio v3 (OD 009) — regras puras de acesso e cota, testáveis sem rede (E-B3/E-B4 da OD 006).
export type Acesso = { nivel: "leitura" | "total"; ferramentas: string[] | null };
/** E-B4: a ferramenta entra no servidor (e no tools/list) só se o acesso permitir */
export function permitida(a: Acesso, nome: string, escrita: boolean): boolean {
  if (escrita && a.nivel !== "total") return false;
  return !a.ferramentas || a.ferramentas.includes(nome);
}
/** E-B3: conta cada item de um lote JSON-RPC; tools/call separado dos demais métodos; respostas/notificações sem método não contam */
export function contar(corpo: unknown): { ferramentas: number; outros: number } {
  const itens = Array.isArray(corpo) ? corpo : [corpo];
  let ferramentas = 0, outros = 0;
  for (const i of itens) { const m = (i as any)?.method; if (typeof m !== "string") continue; if (m === "tools/call") ferramentas++; else outros++; }
  return { ferramentas, outros };
}

