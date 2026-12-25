// Identificação persistente por operação na Edge (D8, 25/12/2026). PROPOSTA, NÃO IMPLANTADA. Envolve o reg() do mcp-estudio: toda escrita com alvo abre uma operação no banco antes de executar.
// Não guarda nada na Edge e não depende do que o cliente lembra. Ver ../sql/operacao.sql.
type Args = Record<string, any>;
export type Operacao = { id: number; reserva: string; passos: Record<string, unknown> };
/** Fila de cada escrita. Notas, decisões e ordens da mesma tarefa dividem UMA fila: refazer uma ordem como nota, ou para outro agente, também aparece. Criar tarefa, direto ou encaminhando um pedido, é uma fila só: estudio_encaminhar não recebe o projeto. */
export const ALVOS: Record<string, (a: Args) => string[]> = {
  ordem_emitir: (a) => [a.tarefa], pts_comentar: (a) => [a.tarefa], pts_pedir_decisao: (a) => [a.tarefa],
  pts_criar_tarefa: () => ["criar:tarefa"], estudio_responder: (a) => [a.protocolo], estudio_encaminhar: (a) => [a.protocolo, "criar:tarefa"],
  registrar_demanda: (a) => ["criar:" + (a.projeto ?? "ecossistema")], registrar_achado: (a) => ["criar:" + (a.projeto ?? "ecossistema")], comentar_demanda: (a) => ["demanda:" + a.id],
  propor_regra: () => ["memoria"], memoria_propor: () => ["memoria"], memoria_transferir: () => ["memoria"],
};
/** Já são únicas pelo próprio código que recebem: o estado da ordem ou do evento decide, e repetir não cria nada novo. */
export const UNICAS_PELO_CODIGO = ["ordem_cancelar", "ordem_retomar", "ordem_retomar_pendente", "estudio_recebimento", "estudio_tratar"];
/** Só o que a Joana escreveu entra na comparação e no trecho: o código da tarefa, igual em todas, faria nota curta parecer repetida. */
const TEXTOS = ["titulo", "texto", "descricao", "detalhe", "motivo"];
const DICA = " Informe em 'apos' o código da última operação que você viu neste alvo; se não souber, chame sem ele: nada é gravado e a lista do que já foi feito volta para você comparar.";
export function comOperacao(reg: (n: string, d: string, s: any, f: (a: any) => Promise<unknown>, escrita?: boolean) => void, porta: (op: string, p: Args) => Promise<any>, z: any, novaOrdem: () => string) {
  const fns = new Map<string, (a: any, o?: Operacao) => Promise<any>>(), cods = z.array(z.string().max(60)).max(20).optional();
  const executar = async (nome: string, args: Args, extra: Args) => {
    const v = await porta("abrir", { ferramenta: nome, alvos: ALVOS[nome]?.(args) ?? [], args, texto: TEXTOS.map((k) => args[k]).filter((x) => typeof x === "string").join(" "), reserva: novaOrdem(), ...extra });
    if (v.veredito !== "executar") return v;
    const o: Operacao = { id: v.operacao, reserva: v.reserva, passos: v.passos }; let r: any;
    try { r = await fns.get(nome)!(v.args ?? args, o); }
    catch (e) { const f = await porta("falhar", { operacao: o.id, motivo: String((e as Error).message) }); if (f.veredito === "feita") return { ...f.resultado, operacao: f.codigo }; throw new Error(`${(e as Error).message} · operação ${f.codigo}: ${f.veredito}; para continuar, operacao_retomar`); }
    const c = await porta("concluir", { operacao: o.id, resultado: r }); return { ...(r && typeof r === "object" && !Array.isArray(r) ? r : { resultado: r }), operacao: c.codigo };
  };
  reg("operacoes_feitas", "O que você já gravou, por alvo (tarefa TSK-…, pedido DEM-…, demanda:N, criar:tarefa), com o código de cada operação, a 'ultima' e o que ficou interrompido. LEIA ao voltar sem memória da conversa e antes de escrever. Só leitura.", { alvos: z.array(z.string().max(60)).max(10).optional() }, (a) => porta("ler", { alvos: a.alvos ?? [] }));
  reg("operacao_retomar", "Continua uma operação interrompida ou parcial pelo código. O servidor tem o conteúdo original: não reescreva.", { codigo: z.string().max(60), apos: cods }, async (a) => {
    const nome = String(a.codigo).split(".")[0]; if (!fns.has(nome)) throw new Error("código de operação desconhecido"); return executar(nome, {}, { retomar: a.codigo, apos: a.apos ?? [] }); }, true);
  return (nome: string, desc: string, schema: any, fn: (a: any, o?: Operacao) => Promise<unknown>, escrita = false) => {
    if (!escrita || !ALVOS[nome]) return reg(nome, desc, schema, fn, escrita);
    fns.set(nome, fn as any);
    reg(nome, desc + DICA, { ...schema, apos: cods, distinta_de: cods }, ({ apos, distinta_de, ...args }: Args) => executar(nome, args, { apos: apos ?? [], distinta_de: distinta_de ?? [] }), true);
  };
}
