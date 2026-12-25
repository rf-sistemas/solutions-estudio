// Gera o índice da Edge com a identificação por operação a partir da v28, sem alterar a v28. Cada troca tem de achar exatamente um lugar; se a v28 mudar, para com erro.
//   laboratório:  node identificacao-operacao/implantacao/encaixe-v28.mjs /tmp/indice.ts
//   integração:   node identificacao-operacao/implantacao/encaixe-v28.mjs protocolo/joana-integral/v18/mcp-estudio-v29/index.ts --repo   (mantém os imports relativos)
import fs from "node:fs"; import path from "node:path"; const [, , saida, modo] = process.argv, RAIZ = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../.."), I = path.join(RAIZ, "protocolo/joana-integral/v18/mcp-estudio-v28/index.ts");
const MODULO = modo === "--repo" ? "../../../../identificacao-operacao/mcp/operacao.ts" : `file://${RAIZ}/identificacao-operacao/mcp/operacao.ts`;
let s = fs.readFileSync(I, "utf8"); const troca = (a, b) => { const n = s.split(a).length - 1; if (n !== 1) throw new Error(`${n} lugares para: ${a.slice(0, 80)}`); s = s.replace(a, () => b); };
if (modo !== "--repo") s = s.replace(/from "((?:\.\.\/)+[^"]+)"/g, (_, p) => `from "file://${path.resolve(path.dirname(I), p)}"`);
troca('const VERSAO_BASE = ', `import { comOperacao, type Operacao } from "${MODULO}";\nconst VERSAO_BASE = `);
troca('  const reg = (nome: string, desc: string, schema: Record<string, z.ZodTypeAny>, fn: (a: any) => Promise<unknown>, escrita = false) => {', '  const regBase = (nome: string, desc: string, schema: Record<string, z.ZodTypeAny>, fn: (a: any) => Promise<unknown>, escrita = false) => {');
troca('  // v22/v23 (D1): portas da continuidade;', '  const reg = comOperacao(regBase, async (op, p) => ok(await admin.rpc("joana_operacao", { op, p: { ...p, login_mcp: uid } }) as any), z, () => K.novoIdOrdem(new Date()));\n  // v22/v23 (D1): portas da continuidade;');
// efeito no PTS e conclusão na mesma transação: com operação, a chamada passa por joana_op.executar, que chama a MESMA public.pts_hml_joana
troca('const pts = async (acao: string, p: Record<string, unknown> = {}) => {\n    const r: any = ok(await admin.rpc("pts_hml_joana", { p_acao: acao, p }) as any);',
  'const pts = async (acao: string, p: Record<string, unknown> = {}, o?: Operacao, passo?: string) => {\n    const r: any = ok(await (o ? admin.rpc("joana_operacao", { op: "pts", p: { login_mcp: uid, operacao: o.id, acao, p, passo } }) : admin.rpc("pts_hml_joana", { p_acao: acao, p })) as any);');
troca('async (a) => pts("criar", a), true);', 'async (a, o?: Operacao) => pts("criar", a, o), true);');
troca('async ({ tarefa, motivo }) => pts("pedir_decisao", { tarefa, motivo }), true);', 'async ({ tarefa, motivo }, o?: Operacao) => pts("pedir_decisao", { tarefa, motivo }, o), true);');
// nota que também vira ordem: a nota é um passo; a operação só conclui depois da ordem, que usa o número reservado
troca('async ({ tarefa, texto, para }) => {\n      const nota: any = await pts("nota", { tarefa, texto, para });', 'async ({ tarefa, texto, para }, op?: Operacao) => {\n      const nota: any = await pts("nota", { tarefa, texto, para }, op, para && ["dev1-claude", "desenvolvedor-2", "desenvolvedor-3"].includes(para) ? "nota" : undefined);');
troca('texto: "[nota convertida] " + texto }, 24);', 'texto: "[nota convertida] " + texto }, 24, undefined, undefined, op?.reserva);');
// a ordem nasce com o número reservado antes de assinar (não exercitado aqui: exige a chave real da Joana)
troca('horas: number, repositorio?: string, conhecidas?: string[]) => {', 'horas: number, repositorio?: string, conhecidas?: string[], reserva?: string) => {');
troca('ordem_id: K.novoIdOrdem(agora)', 'ordem_id: reserva ?? K.novoIdOrdem(agora)');
troca('}, async (a) => emitirAssinada({ classe: "hml_baixo_risco", para: a.para, tipo: a.tipo, tarefa: a.tarefa, texto: a.texto }, a.validade_horas || 24, a.repositorio, a.ordens_abertas_conhecidas), true);', '}, async (a, o?: Operacao) => emitirAssinada({ classe: "hml_baixo_risco", para: a.para, tipo: a.tipo, tarefa: a.tarefa, texto: a.texto }, a.validade_horas || 24, a.repositorio, a.ordens_abertas_conhecidas, o?.reserva), true);');
fs.mkdirSync(path.dirname(path.resolve(saida)), { recursive: true }); fs.writeFileSync(saida, s);
