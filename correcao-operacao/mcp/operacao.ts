// Correção dos três achados do D1 na v29 (D8, 25/12/2026) sobre identificacao-operacao/mcp/operacao.ts (901d284), que fica intacto. Par de ../sql/correcao.sql. PROPOSTA, NÃO IMPLANTADA.
// Mesma assinatura e mesmos nomes exportados: no índice só muda o caminho do import.
// Identificação persistente por operação na Edge. Envolve o reg() do mcp-estudio: toda escrita com alvo abre uma operação no banco antes de executar.
// Não guarda nada na Edge e não depende do que o cliente lembra. Ver ../../identificacao-operacao/sql/operacao.sql.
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
  const fns = new Map<string, (a: any, o?: Operacao) => Promise<any>>(), cods = z.array(z.string().max(60)).max(200).optional();   // 200: 'parecidas' tem de caber inteira de volta em distinta_de
  let retomarPendente: ((a: { codigo: string }) => Promise<any>) | undefined;   // a ordem_retomar_pendente que o próprio índice registra
  /** A ordem reservada por esta operação, se existir na Central. Gravada e nunca acionada: continua pela retomada segura da Central (trava por agente e por ordem, emissor, janela, escopo, validade, intervalo), que nunca emite outra. */
  const ordemDe = async (codigo: string) => {
    const ler = () => porta("ordem", { codigo }).catch(() => null);   // sem correcao.sql no banco: vale o comportamento de antes
    let o = await ler(), motivo: string | undefined; if (!o?.codigo) return null;
    if (o.acionar_pendente && retomarPendente) { try { motivo = (await retomarPendente({ codigo: o.codigo }))?.motivo; } catch (e) { motivo = String((e as Error).message); } o = (await ler()) ?? o; }
    const { acionamento, acionar_pendente, ...r } = o;
    return { ...r, acionamento: { acionado: acionamento === "aceito", situacao: acionamento, ...(acionar_pendente ? { pendente: true, para_acionar: "operacao_retomar com o código da operação; não emita outra" } : {}), ...(acionamento !== "aceito" && motivo ? { motivo } : {}) } };
  };
  const RECUPERADA = "A ordem já estava gravada; só a resposta da emissão se perdeu. É a mesma ordem: nenhuma outra foi emitida.";
  const recuperada = async (nome: string, base: any, codigo: string) => {
    const o = await ordemDe(codigo); if (!o) return null; const { aviso: _, ...r } = base ?? {};
    return { ...r, ...(nome === "ordem_emitir" ? { codigo: o.codigo, acionamento: o.acionamento } : {}), ordem: o, recuperada: true, aviso: RECUPERADA, operacao: codigo };
  };
  const executar = async (nome: string, args: Args, extra: Args) => {
    const v = await porta("abrir", { ferramenta: nome, alvos: ALVOS[nome]?.(args) ?? [], args, texto: TEXTOS.map((k) => args[k]).filter((x) => typeof x === "string").join(" "), reserva: novaOrdem(), ...extra });
    if (v.veredito !== "executar") {   // já feita: se a ordem dela ficou gravada sem acionamento, é a mesma ordem que segue
      const o = v.veredito === "repetida" && ["ordem_emitir", "pts_comentar"].includes(String(v.codigo).split(".")[0]) ? await ordemDe(v.codigo) : null; return o ? { ...v, ordem: o } : v; }
    const o: Operacao = { id: v.operacao, reserva: v.reserva, passos: v.passos }; let r: any;
    try { r = await fns.get(nome)!(v.args ?? args, o); }
    catch (e) { const f = await porta("falhar", { operacao: o.id, motivo: String((e as Error).message) }); if (f.veredito === "feita") return (await recuperada(nome, f.resultado, f.codigo)) ?? { ...f.resultado, operacao: f.codigo }; throw new Error(`${(e as Error).message} · operação ${f.codigo}: ${f.veredito}; para continuar, operacao_retomar`); }
    const c = await porta("concluir", { operacao: o.id, resultado: r });
    if (nome === "pts_comentar" && r?.ordem === null) { const x = await recuperada(nome, r, c.codigo); if (x) return x; }   // a nota só sabe que a emissão deu erro; a ordem pode existir
    return { ...(r && typeof r === "object" && !Array.isArray(r) ? r : { resultado: r }), operacao: c.codigo };
  };
  reg("operacoes_feitas", "O que você já gravou, por alvo (tarefa TSK-…, pedido DEM-…, demanda:N, criar:tarefa), com o código de cada operação, a 'ultima' e o que ficou interrompido. LEIA ao voltar sem memória da conversa e antes de escrever. Só leitura.", { alvos: z.array(z.string().max(60)).max(10).optional() }, (a) => porta("ler", { alvos: a.alvos ?? [] }));
  reg("operacao_retomar", "Continua uma operação interrompida ou parcial pelo código. Se a ordem dela já foi gravada e não acionada, aciona a MESMA ordem. O servidor tem o conteúdo original: não reescreva.", { codigo: z.string().max(60), apos: cods, distinta_de: cods }, async (a) => {
    const nome = String(a.codigo).split(".")[0]; if (!fns.has(nome)) throw new Error("código de operação desconhecido"); return executar(nome, {}, { retomar: a.codigo, apos: a.apos ?? [], distinta_de: a.distinta_de ?? [] }); }, true);
  return (nome: string, desc: string, schema: any, fn: (a: any, o?: Operacao) => Promise<unknown>, escrita = false) => {
    if (nome === "ordem_retomar_pendente") retomarPendente = fn;
    if (!escrita || !ALVOS[nome]) return reg(nome, desc, schema, fn, escrita);
    fns.set(nome, fn as any);
    reg(nome, desc + DICA, { ...schema, apos: cods, distinta_de: cods }, ({ apos, distinta_de, ...args }: Args) => executar(nome, args, { apos: apos ?? [], distinta_de: distinta_de ?? [] }), true);
  };
}
