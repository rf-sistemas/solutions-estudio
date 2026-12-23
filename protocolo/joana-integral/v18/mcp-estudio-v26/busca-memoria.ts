// mcp-estudio v26 (D1, 22/12/2026): v25 + ajustes da homologação real (leitura sem pedir permissão, horário da Bahia, protocolo exato) · BUSCA NA MEMÓRIA DE LONGO PRAZO pelo plugin que já existe. PROPOSTA, NÃO IMPLANTADA.
// Porta: public.joana_memoria_busca (v1.8), só leitura, com o login MCP (o banco confere: ativo e de papel joana ou renato).
// Dois caminhos para a MESMA porta:
//  1) ferramentas próprias (memoria_buscar, memoria_registro, memoria_linha_do_tempo, memoria_pagina) — aparecem quando o plugin
//     for atualizado (Refresh) ou num plugin novo;
//  2) pelo plugin de hoje, rota EXPLÍCITA na ferramenta "arquitetura": a chave começa com uma marca entre colchetes
//     ([busca], [registro], [linha], [memória]). Nenhum documento tem chave começando com "[", então nada muda para quem
//     pede documento. A resposta diz "BUSCA NA MEMÓRIA — não é documento"; a visao_geral ensina a convenção; o mcp_log guarda tudo.
type Porta = (op: string, p: Record<string, unknown>) => Promise<any>;
type Reg = (nome: string, desc: string, schema: Record<string, unknown>, fn: (a: any) => Promise<unknown>, escrita?: boolean) => void;

export const MARCA_BUSCA = /^\s*\[\s*(busca|registro|linha|mem[oó]ria)\s*\]\s*(.*)$/is;
const FONTES = ["memoria", "regra", "demanda", "acompanhamento", "conversa", "documento", "proposta", "tarefa"];

/** datas: AAAA, AAAA-MM ou AAAA-MM-DD; no fim do período, o último dia */
export function data(v: string, fim: boolean): string | null {
  const m = /^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?$/.exec(v.trim()); if (!m) return null;
  const [, a, me, d] = m;
  if (me && (+me < 1 || +me > 12)) return null;
  if (d) { const x = new Date(Date.UTC(+a, +me - 1, +d)); return x.getUTCMonth() === +me - 1 && x.getUTCDate() === +d ? `${a}-${me}-${d}` : null; }
  if (me) return fim ? new Date(Date.UTC(+a, +me, 0)).toISOString().slice(0, 10) : `${a}-${me}-01`;
  return fim ? `${a}-12-31` : `${a}-01-01`;
}

/** lê a chave marcada: palavras soltas viram a consulta; filtros no formato nome:valor */
export function interpretar(chave: string): { op: string; p: Record<string, unknown> } | { erro: string } | null {
  const m = MARCA_BUSCA.exec(chave ?? ""); if (!m) return null;
  const marca = m[1].toLowerCase().replace("ó", "o"), resto = m[2].trim();
  if (marca === "registro") {
    const r = /^(\w+)\s*:\s*(\S+)$/.exec(resto);
    if (!r || !FONTES.includes(r[1])) return { erro: "use [registro] <fonte>:<ref>, ex.: [registro] memoria:81 · fontes: " + FONTES.join(", ") };
    return { op: "registro", p: { fonte: r[1], ref: r[2] } };
  }
  const p: Record<string, unknown> = {}; const livres: string[] = [];
  for (const tok of resto.match(/(\w+):("[^"]*"|\S+)|"[^"]*"|\S+/g) ?? []) {
    const f = /^(\w+):("?)(.*)\2$/.exec(tok);
    const nome = f?.[1]?.toLowerCase(), val = f?.[3] ?? "";
    if (nome === "projeto") p.projeto = val.toLowerCase();
    else if (nome === "desde" || nome === "de") { const d = data(val, false); if (!d) return { erro: `data inválida em ${tok} (use AAAA, AAAA-MM ou AAAA-MM-DD)` }; p.desde = d; }
    else if (nome === "ate" || nome === "até") { const d = data(val, true); if (!d) return { erro: `data inválida em ${tok} (use AAAA, AAAA-MM ou AAAA-MM-DD)` }; p.ate = d; }
    else if (nome === "em" || nome === "ano" || nome === "mes" || nome === "mês") { const a = data(val, false), b = data(val, true); if (!a || !b) return { erro: `data inválida em ${tok}` }; p.desde = a; p.ate = b; }
    else if (nome === "pessoa" || nome === "quem") p.pessoa = val;
    else if (nome === "fonte" || nome === "fontes") { const fs = val.split(",").map((x) => x.trim()).filter(Boolean); if (fs.some((x) => !FONTES.includes(x))) return { erro: "fontes: " + FONTES.join(", ") }; p.fontes = fs; }
    else if (nome === "tipo") p.tipo = val.toLowerCase();
    else if (nome === "pagina" || nome === "página") p.pagina = Math.max(1, parseInt(val) || 1);
    else if (nome === "escopo") p.escopo = val;
    else if (nome === "situacao" || nome === "situação") p.situacao = val;
    else livres.push(tok.replace(/^"|"$/g, ""));
  }
  if (/\bvigentes\b/i.test(livres.join(" "))) { p.situacao = "vigentes"; livres.splice(livres.findIndex((x) => /^vigentes$/i.test(x)), 1); }
  const consulta = livres.join(" ").trim().slice(0, 300);
  if (marca === "memoria") return { op: "memoria", p: { ...p, limite: 100 } };
  if (marca === "linha") return { op: "linha_do_tempo", p: { ...p, consulta, limite: 20 } };
  if (!consulta && !p.pessoa && !p.desde && !p.projeto) return { erro: "diga o assunto: [busca] <assunto> (filtros opcionais: projeto:mr desde:2024 ate:2024-06 pessoa:Vinicius fonte:conversa,memoria vigentes pagina:2)" };
  return { op: "buscar", p: { ...p, consulta, limite: 10 } };
}

export async function executar(pedido: { op: string; p: Record<string, unknown> }, busca: Porta) {
  const r = await busca(pedido.op, pedido.p);
  if (!r || (r.status ?? 200) >= 400) throw new Error(r?.erro || "recusado");
  const { status: _s, ...resto } = r;
  return { rota: "BUSCA NA MEMÓRIA DE LONGO PRAZO — não é documento", operacao: pedido.op, filtros: pedido.p, ...resto };
}

export const COMO_BUSCAR =
  "CONSULTAS DE LEITURA JÁ ESTÃO AUTORIZADAS: busque direto, sem pedir permissão ao Renato (só ações — ordens, aprovação, implantação, gasto — pedem confirmação). " +
  "Datas no horário da Bahia (use o campo 'data', dd/mm/aaaa hh:mm); ao citar um registro, diga o protocolo exato (campo 'protocolo') e a origem. " +
  "BUSCAR na memória de longo prazo (memória aprovada, regras, demandas, conversas, documentos, propostas e tarefas, de qualquer data): " +
  "chame arquitetura com chave começando por [busca] <assunto> — filtros opcionais projeto:mr desde:2024 ate:2024-06 em:2025-03 pessoa:Vinicius " +
  "fonte:conversa,memoria vigentes pagina:2. Ver um registro inteiro com histórico de decisões: [registro] <fonte>:<ref> (ex.: [registro] memoria:81). " +
  "Evolução no tempo: [linha] <assunto>. Memória aprovada completa, paginada: [memória] pagina:2. Vigente prevalece sobre histórico; cite a origem; " +
  "se vier suficiente=false, diga que não há registro em vez de supor.";

export function registrarBusca(reg: Reg, z: any, busca: Porta) {
  const filtros = {
    projeto: z.string().optional().describe("id do projeto (ex.: mr, sol); vazio = todos"),
    desde: z.string().optional().describe("AAAA, AAAA-MM ou AAAA-MM-DD"), ate: z.string().optional().describe("AAAA, AAAA-MM ou AAAA-MM-DD"),
    pessoa: z.string().optional(), fontes: z.array(z.enum(FONTES as [string, ...string[]])).optional(),
    situacao: z.enum(["todas", "vigentes"]).optional(), pagina: z.number().int().min(1).optional(),
  };
  const datas = (a: any) => ({ ...a, desde: a.desde ? data(a.desde, false) ?? a.desde : undefined, ate: a.ate ? data(a.ate, true) ?? a.ate : undefined });
  reg("memoria_buscar", "Busca na memória de LONGO PRAZO do Solutions por assunto, projeto, período e pessoa: memória aprovada, regras, demandas e acompanhamento, conversas do Estúdio, documentos, propostas e tarefas do Maestro, de qualquer data. Vigente vem primeiro; cada resultado traz a origem. Só leitura, já autorizada (não peça permissão). Datas no horário da Bahia; cite o protocolo.",
    { consulta: z.string().max(300).optional().describe("assunto em palavras simples"), ...filtros },
    async (a) => executar({ op: "buscar", p: { ...datas(a), limite: 10 } }, busca));
  reg("memoria_registro", "Um registro inteiro da memória de longo prazo, com a origem e o histórico (decisões do Renato, acompanhamento da demanda, conversa completa). Só leitura, já autorizada (não peça permissão). Datas no horário da Bahia; cite o protocolo.",
    { fonte: z.enum(FONTES as [string, ...string[]]), ref: z.string().max(80) }, async (a) => executar({ op: "registro", p: a }, busca));
  reg("memoria_linha_do_tempo", "Como um assunto evoluiu: os registros da memória de longo prazo em ordem de data (mais antigo primeiro). Só leitura, já autorizada (não peça permissão). Datas no horário da Bahia; cite o protocolo.",
    { consulta: z.string().max(300).optional(), ...filtros }, async (a) => executar({ op: "linha_do_tempo", p: { ...datas(a), limite: 20 } }, busca));
  reg("memoria_pagina", "A memória aprovada INTEIRA, paginada (100 por página), sem o limite da visao_geral. Só leitura, já autorizada (não peça permissão). Datas no horário da Bahia; cite o protocolo.",
    { pagina: z.number().int().min(1).optional(), escopo: z.string().optional(), situacao: z.enum(["ativa", "pendente", "revogada", "recusada", "todas"]).optional() },
    async (a) => executar({ op: "memoria", p: { ...a, limite: 100 } }, busca));
}
