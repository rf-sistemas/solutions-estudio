// D4 · DEV102 — PROPOSTA para o D1 (não ligada): ferramenta "central_fila" e trava de duplicidade para o MCP da Joana.
// Compatível com mcp-estudio-v21 no commit 41522391: usa a mesma assinatura de reg(nome, desc, schema, fn, escrita) e a mesma
// porta central(op, p) de index.ts. Para ligar (decisão do D1), bastam duas linhas em index.ts, dentro de montar():
//   import { registrarCentralFila, travaDuplicidade } from "../../../autonomia-d4/mcp/central-fila.ts";
//   registrarCentralFila(reg, central, z);            // e, em emitirAssinada, antes de assinar:
//   await travaDuplicidade(central, campos);          // lança erro "NÃO EMITIR: …" se já houver ordem viva com a mesma chave
// Só leitura: nada aqui escreve no banco.
// deno-lint-ignore-file no-explicit-any
import { classificarFila, conferirDuplicidade } from "../fila/classificar.mjs";

type Reg = (nome: string, desc: string, schema: Record<string, any>, fn: (a: any) => Promise<unknown>, escrita?: boolean) => void;
type Central = (op: string, p: Record<string, unknown>) => Promise<any>;
export const DIAS_FILA = 3;   // validade máxima 48 h: 3 dias cobrem toda ordem que ainda pode estar viva

export function registrarCentralFila(reg: Reg, central: Central, z: any, janela?: () => Promise<any>) {
  reg("central_fila", "Central do Estúdio (só leitura): a fila REAL de ordens, separando pendentes válidas, vencidas, impedidas, duplicadas (mesmo agente + tarefa + finalidade) e superadas por entrega posterior, e dizendo o que cada pendente válida aguarda. Use antes de emitir e para saber o que cobrar. Não altera nenhuma ordem.", {
    agente: z.string().regex(/^[a-z0-9-]{3,40}$/).optional(),
    tarefa: z.string().regex(/^TSK-\d{8}-[0-9A-Z]{6}$/).optional(),
    todas: z.boolean().optional().describe("true = inclui encerradas e controle"),
  }, async (a: any) => {
    const painel = await central("painel", { dias: DIAS_FILA });
    const jn = janela ? await janela().catch(() => null) : null;
    const r = classificarFila(painel, new Date(), { janela: jn?.aberta ?? null });
    const itens = r.itens.filter((i: any) => (!a.agente || i.para === a.agente) && (!a.tarefa || i.tarefa === a.tarefa) && (a.todas || !["encerrada", "controle"].includes(i.categoria)));
    return { ...r, itens };
  });
}

/** lança erro se a ordem nova colidir com ordem viva da mesma chave (vencidas, superadas e encerradas não contam) */
export async function travaDuplicidade(central: Central, campos: Record<string, string | undefined>) {
  if (!campos.para || campos.classe === "reabrir" || campos.classe === "cancelar") return null;
  const d = conferirDuplicidade(await central("painel", { dias: DIAS_FILA }), { para: campos.para, tarefa: campos.tarefa, tipo: campos.tipo, texto: campos.texto });
  if (d.duplicaria) throw new Error(d.recomendacao);
  return d;
}
