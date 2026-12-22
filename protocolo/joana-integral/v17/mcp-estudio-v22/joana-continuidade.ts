// mcp-estudio v22 (D1, 22/12/2026) · CONTINUIDADE da Joana entre o ChatGPT e o Solutions. PROPOSTA, NÃO IMPLANTADA.
// A Joana do ChatGPT passa a ler e propor na MESMA memória que a Joana do Estúdio usa (joana_memoria) e a ver o MESMO painel.
// Nada é aprovado por aqui: o que ela propõe ou transfere fica PENDENTE até o Renato aprovar no Estúdio (Memória da Joana).
// Portas no banco (v1.7): joana_memoria_mcp (exige o login MCP ativo de papel 'joana') e joana_integral_painel (só leitura).
type Reg = (nome: string, desc: string, schema: Record<string, unknown>, fn: (a: any) => Promise<unknown>, escrita?: boolean) => void;
type Porta = (op: string, p: Record<string, unknown>) => Promise<any>;

export const FERRAMENTAS_CONTINUIDADE = ["memoria_joana", "memoria_propor", "memoria_transferir", "memoria_pendentes", "painel_solutions"] as const;

export function registrarContinuidade(reg: Reg, z: any, memoria: Porta, painel: Porta) {
  const exige = (r: any) => { if (!r || (r.status ?? 200) >= 400) throw new Error(r?.erro || "recusado"); return r; };
  reg("memoria_joana",
    "LEIA NO INÍCIO DE CADA CONVERSA DE TRABALHO. Memória ÚNICA da Joana no Solutions (a mesma que a Joana do Estúdio usa): regras, decisões, preferências e contexto aprovados pelo Renato. Filtre por escopo (global, projeto:<id>, demanda:<protocolo>); os itens globais vêm sempre.",
    { escopo: z.string().optional().describe("global | projeto:<id> | demanda:<protocolo>") },
    async ({ escopo }) => exige(await memoria("ler", escopo ? { escopo } : {})));
  reg("memoria_propor",
    "Propõe UM item para a memória única (fica PENDENTE até o Renato aprovar no Estúdio). Use quando o Renato definir uma regra, tomar uma decisão ou passar contexto que deva valer nas duas pontas. Diga a ele que a aprovação é no Estúdio.",
    { escopo: z.string().describe("global | projeto:<id> | demanda:<protocolo>"),
      tipo: z.enum(["regra", "decisao", "contexto", "preferencia", "fato"]),
      texto: z.string().min(3).max(2000).describe("o item em uma frase, com as palavras do Renato"),
      origem_ref: z.string().max(150).optional().describe("de onde veio (ex.: conversa de 22/12 sobre o Maestro)") },
    async (a) => exige(await memoria("propor", a)), true);
  reg("memoria_transferir",
    "Transfere em LOTE o conhecimento acumulado aqui no ChatGPT (projetos, regras, decisões, histórico) para a memória única do Solutions. Uma linha por item, no formato [escopo] tipo: texto. Só o que está de fato guardado, sem inventar. Tudo entra PENDENTE; o Renato aprova item por item no Estúdio. Até 100 mil caracteres e 5 lotes por dia.",
    { texto: z.string().min(3).max(100000) },
    async ({ texto }) => exige(await memoria("transferir", { texto })), true);
  reg("memoria_pendentes", "Itens da memória única que esperam a aprovação do Renato (propostos aqui, no Estúdio ou pela sincronização das decisões).", {},
    async () => exige(await memoria("pendentes", {})));
  reg("painel_solutions",
    "O MESMO painel que a Joana do Estúdio recebe a cada resposta: regras vigentes, documentos de referência, projetos, equipe, Maestro (tarefas por estado e abertas), demandas, linha do tempo dos últimos 14 dias e memória pendente. Só leitura.",
    {}, async () => exige(await painel("painel", {})));
}
