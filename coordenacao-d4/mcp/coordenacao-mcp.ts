// D4 · coordenação pela Joana — ferramentas para a Joana do ChatGPT (MCP do D1; proposta, NÃO aplicada). Entra ao lado de estudio_responder:
//   registrarCoordenacao(reg, z, (op, p) => admin.rpc("pts_d4_coordenacao", { op, p }).then(({ data, error }) => { if (error) throw error; return data; }), uid)
// e "propor_ordens" entra na lista SO_JOANA do index.ts. O login vem da sessão do MCP, nunca dos argumentos; o banco confere o papel joana.
// Não emite ordem: ordem_emitir continua como está, com as regras dela.
// deno-lint-ignore-file no-explicit-any
type Reg = (nome: string, desc: string, schema: Record<string, any>, fn: (a: any) => Promise<unknown>, escrita?: boolean) => void;
export function registrarCoordenacao(reg: Reg, z: any, rpc: (op: string, p: Record<string, unknown>) => Promise<any>, uid: string) {
  const prot = z.string().regex(/^DEM-\d{8}-[0-9A-Z]{8}$/);
  reg("propor_ordens", "Transforma a análise de uma mensagem do Estúdio em PROPOSTA de ordens aos desenvolvedores. Fica à espera da assinatura do Renato na tela; não emite, não aciona e não gasta. O D3 audita toda entrega sozinho.", {
    protocolo: prot, seq: z.number().int().positive().describe("evento da mensagem que originou a proposta (estudio_pedido)"), resumo: z.string().min(5).max(500),
    itens: z.array(z.object({ para: z.enum(["dev1-claude", "desenvolvedor-2", "desenvolvedor-4", "desenvolvedor-5", "desenvolvedor-6", "desenvolvedor-7", "desenvolvedor-8"]),
      tipo: z.enum(["executar", "revisar"]), titulo: z.string().min(5).max(160), instrucao: z.string().min(20).max(2500), prioridade: z.number().int().min(1).max(5) })).min(1).max(5),
    teto_ordens: z.number().int().min(1).max(30).optional(), validade_h: z.number().int().min(1).max(24).optional(),
    hash_conteudo: z.string().regex(/^sha256:[0-9a-f]{64}$/).optional().describe("só em demanda visual: o conteúdo aprovado"),
  }, (a) => rpc("propor", { ...a, login_mcp: uid }), true);
  reg("acompanhar_ordens", "Só leitura: propostas de uma conversa, ordens, situação, limites usados e por que cada item espera.", { protocolo: prot }, (a) => rpc("acompanhar", { protocolo: a.protocolo }));
}
