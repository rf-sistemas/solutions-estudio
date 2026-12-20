// D4 · Demanda nº 20 — ferramentas OPCIONAIS da Joana para o canal do Estúdio (proposta; NÃO ligadas).
// O ciclo funciona SEM elas (a Joana usa demandas, demanda_detalhe, comentar_demanda, pts_criar_tarefa com `demanda` e ordem_emitir
// do MCP 51e61a1). Elas resolvem três limitações reais desse caminho:
//   1. a Joana não tem "caixa" do Estúdio: precisa listar demandas e comparar; estudio_caixa traz só o que é novo, com cursor;
//   2. comentar_demanda não é idempotente: se o ChatGPT repetir a chamada, o solicitante recebe a resposta duas vezes;
//      estudio_responder usa idem e não duplica;
//   3. demanda_detalhe não mostra o andamento do Maestro; estudio_pedido mostra a conversa e os retornos (andamento, entrega,
//      impedimento, correção) na mesma linha do tempo que o solicitante vê.
// Ligação: 2 linhas no index.ts do mcp-estudio (ver integracao-mcp.patch). Nenhuma destas ferramentas emite ordem, aciona agente,
// chama o Motor ou publica.

type Reg = (nome: string, desc: string, schema: Record<string, unknown>, fn: (a: any) => Promise<unknown>, escrita?: boolean) => void;
type Z = any;
export type RpcEstudio = (op: string, p: Record<string, unknown>) => Promise<any>;

const RE_PROT = /^DEM-\d{8}-[0-9A-Z]{8}$/;
const confere = (r: any) => { if (!r || typeof r.status !== "number") throw new Error("registro do Estúdio ilegível"); if (r.status >= 400) throw new Error(String(r.erro || "recusado")); const { status: _s, ...x } = r; return x; };

/** idem padrão = SHA-256 de protocolo + texto: a MESMA resposta repetida pelo ChatGPT nunca entra duas vezes */
export async function idemPadrao(protocolo: string, texto: string): Promise<string> {
  const b = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode("jna:" + protocolo + "\n" + texto.trim())));
  return "jna-" + [...b.slice(0, 12)].map((x) => x.toString(16).padStart(2, "0")).join("");
}

export function ferramentasJoanaEstudio(reg: Reg, z: Z, rpc: RpcEstudio) {
  reg("estudio_caixa", "Caixa da Joana para o Solutions Estúdio: pedidos novos feitos na tela do Estúdio, mensagens e pedidos de correção dos solicitantes e impedimentos do Maestro, desde um cursor. Use 'desde' com o 'agora' da consulta anterior. Só leitura.",
    { desde: z.number().int().min(0).optional().describe("cursor 'agora' da consulta anterior; vazio = tudo") },
    async ({ desde }) => confere(await rpc("caixa_joana", { desde: desde ?? 0 })));
  reg("estudio_pedido", "Um pedido do Estúdio pelo protocolo (DEM-AAAAMMDD-XXXXXXXX): conversa com o solicitante, tarefas PTS ligadas e retornos do Maestro (andamento, entrega, impedimento, correção). Só leitura.",
    { protocolo: z.string().regex(RE_PROT) },
    async ({ protocolo }) => confere(await rpc("conversa", { protocolo, leitor: "joana" })));
  reg("estudio_responder", "Responde ao solicitante de um pedido do Estúdio (aparece na conversa dele). Não muda a demanda, não emite ordem e não chama o Motor. Para encaminhar ao Maestro: pts_criar_tarefa com demanda = número da demanda e depois ordem_emitir.",
    { protocolo: z.string().regex(RE_PROT), texto: z.string().min(3).max(4000),
      idem: z.string().regex(/^jna-[0-9a-f]{24}$/).optional().describe("vazio = derivado do texto (a mesma resposta repetida não duplica)") },
    async (a) => confere(await rpc("responder", { protocolo: a.protocolo, texto: a.texto, idem: a.idem || await idemPadrao(a.protocolo, a.texto) })), true);
}
