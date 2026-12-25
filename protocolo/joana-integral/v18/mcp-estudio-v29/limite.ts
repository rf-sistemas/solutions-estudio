// GERADO de operacional-joana/mcp/limite.ts (eb1124e) por integracao-operacao/implantacao/gerar-v29.mjs: só mudam OUTRAS_ESCRITAS e REPETE_SEM_DUPLICAR.
// Orçamento por hora do mcp-estudio (D1, v27). Sem MCP_ORCAMENTO vale o de sempre: 60/h para tudo e 120/h próprios da leitura consolidada.
// A PROPOSTA de laboratório (escritas com balde próprio, reserva para ordens e conexão FORA do orçamento) só liga com MCP_ORCAMENTO completo e válido: os números são decisão do Renato.
// D8 (25/12/2026): na proposta, abrir conexão não gasta nem espera leitura, escrita ou ordem. O ChatGPT faz 3 pedidos de conexão por ferramenta; contados por hora, eram o gargalo.
// Fica só uma trava contra abuso, por login e por MINUTO, muito acima do uso normal. Token, login e mcp_acessos continuam conferidos antes, no índice.
// O que muda já no modo de sempre: o lote conta cada chamada, e o 429 diz a hora em que libera e que nada foi executado.
export const LEITURA_CONSOLIDADA = "estado_operacional";
export const CONEXAO = "_conexao";   // só na proposta: initialize, tools/list, notificações, sondagem e corpo ilegível deixam registro, só para a trava por minuto (hoje não deixam)
export const ORDENS = ["ordem_emitir", "ordem_retomar", "ordem_retomar_pendente", "ordem_cancelar"];
export const OUTRAS_ESCRITAS = ["registrar_demanda", "comentar_demanda", "registrar_achado", "propor_regra", "pts_criar_tarefa", "pts_pedir_decisao", "pts_comentar", "estudio_responder", "estudio_encaminhar", "estudio_recebimento", "estudio_tratar", "memoria_propor", "memoria_transferir", "operacao_retomar"];
export const REPETE_SEM_DUPLICAR: string[] = [];   // v29: quem segura repetição é a fila da operação (joana_op); a regra antiga responderia no lugar dela, sem a lista nem o código
export type Orcamento = { geral: number; consolidada: number; proposta: null | { conexao_por_minuto: number; escritas: number; reserva_ordens: number; reenvio_min: number } };
export const PADRAO: Orcamento = { geral: 60, consolidada: 120, proposta: null };

/** MCP_ORCAMENTO = {"geral":n,"consolidada":n,"conexao_por_minuto":n,"escritas":n,"reserva_ordens":n,"reenvio_min":n}. Faltou, sobrou ou está fora da faixa = o de sempre (nunca "sem limite").
 *  conexao_por_minuto tem piso de 120 (40 ferramentas do ChatGPT por minuto), para a trava não voltar a ser gargalo. O nome antigo, "conexao" (por hora), é recusado de propósito. */
export function lerOrcamento(texto: string | undefined | null): Orcamento {
  let o: any; try { o = JSON.parse(texto || "null"); } catch { return PADRAO; }
  const K = ["conexao_por_minuto", "consolidada", "escritas", "geral", "reenvio_min", "reserva_ordens"];
  if (!o || typeof o !== "object" || Array.isArray(o) || Object.keys(o).sort().join() !== K.join() || K.some((k) => !Number.isInteger(o[k]) || o[k] < 1 || o[k] > 600) || o.reserva_ordens >= o.escritas || o.reenvio_min > 60 || o.conexao_por_minuto < 120) return PADRAO;
  return { geral: o.geral, consolidada: o.consolidada, proposta: { conexao_por_minuto: o.conexao_por_minuto, escritas: o.escritas, reserva_ordens: o.reserva_ordens, reenvio_min: o.reenvio_min } };
}
/** Ferramentas chamadas no corpo JSON-RPC (objeto ou lote inteiro, sem corte). Só protocolo = []. Corpo ilegível = null. */
export function nomesChamados(corpo: string): string[] | null {
  let m: unknown; try { m = JSON.parse(corpo); } catch { return null; }
  const L = Array.isArray(m) ? m : [m]; if (L.length === 0) return null;
  return L.filter((x: any) => x?.method === "tools/call").map((x: any) => (typeof x.params?.name === "string" ? x.params.name : "?"));
}
/** Quantas mensagens do corpo NÃO são chamada de ferramenta, também dentro de um lote com ferramentas. Corpo ilegível ou lote vazio = 1. */
export function mensagensDeConexao(corpo: string): number {
  let m: unknown; try { m = JSON.parse(corpo); } catch { return 1; }
  const L = Array.isArray(m) ? m : [m]; return L.length ? L.filter((x: any) => x?.method !== "tools/call").length : 1;
}
export type Regra = { nome: string; limite: number; n: number; minuto?: true; so?: string[]; menos?: string[] };
/** As regras que o pedido precisa cumprir, TODAS, antes de qualquer execução. n = quantas chamadas do lote pesam em cada uma; conexoes = mensagens que não são ferramenta. */
export function regras(nomes: string[] | null, o: Orcamento, conexoes = nomes?.length ? 0 : 1): Regra[] {
  const N = nomes ?? (o.proposta ? [] : ["?"]), q = (L: string[]) => N.filter((x) => L.includes(x)).length, R: Regra[] = [], cons = q([LEITURA_CONSOLIDADA]), p = o.proposta;
  if (cons) R.push({ nome: "leituras consolidadas", limite: o.consolidada, n: cons, so: [LEITURA_CONSOLIDADA] });
  if (!p) {   // só protocolo: não pesa, mas para quando o geral está cheio, como sempre foi
    if (N.length - cons || !N.length) R.push({ nome: "chamadas", limite: o.geral, n: Math.max(N.length - cons, 1), menos: [LEITURA_CONSOLIDADA, CONEXAO] });
    return R;
  }
  const ord = q(ORDENS), out = q(OUTRAS_ESCRITAS), ger = N.length - cons - ord - out, E = [...ORDENS, ...OUTRAS_ESCRITAS];
  if (conexoes) R.push({ nome: "conexões", limite: p.conexao_por_minuto, n: conexoes, minuto: true, so: [CONEXAO] });   // trava contra abuso, não é orçamento
  if (ord + out) R.push({ nome: "escritas", limite: p.escritas, n: ord + out, so: E });
  if (out) R.push({ nome: "escritas fora da reserva das ordens", limite: p.escritas - p.reserva_ordens, n: out, so: OUTRAS_ESCRITAS });
  if (ger) R.push({ nome: "leituras", limite: o.geral, n: ger, menos: [LEITURA_CONSOLIDADA, CONEXAO, ...E] });
  return R;
}
const HORA = 3600e3, MINUTO = 60e3;
const filtrar = (q: any, r: Regra) => r.so ? q.in("ferramenta", r.so) : q.not("ferramenta", "in", `(${r.menos!.join(",")})`);
const emCurso = new Map<string, number>();   // conexões sendo conferidas agora, por login: pedidos simultâneos não leem todos a mesma contagem (vale dentro de cada instância da Edge)
/** null = pode seguir. Senão, o corpo e o cabeçalho do 429, com a hora em que o pedido inteiro volta a caber. */
export async function orcar(admin: any, uid: string, cliente: string | null, corpo: string, o: Orcamento, agora = Date.now()): Promise<Recusa> {
  const n = o.proposta ? mensagensDeConexao(corpo) : 0; if (!n) return await conferir(admin, uid, cliente, corpo, o, agora, 0);
  const antes = emCurso.get(uid) ?? 0; emCurso.set(uid, antes + n);
  try { return await conferir(admin, uid, cliente, corpo, o, agora, antes); }
  finally { const resta = emCurso.get(uid)! - n; if (resta) emCurso.set(uid, resta); else emCurso.delete(uid); }
}
type Recusa = null | { corpo: Record<string, unknown>; cabecalhos: Record<string, string> };
async function conferir(admin: any, uid: string, cliente: string | null, corpo: string, o: Orcamento, agora: number, antes: number): Promise<Recusa> {
  const nomes = nomesChamados(corpo), conexoes = mensagensDeConexao(corpo), janela = (r: Regra) => r.minuto ? MINUTO : HORA;
  const base = (r: Regra, c: string, op?: unknown) => filtrar(admin.from("mcp_log").select(c, op).eq("user_id", uid).gte("quando", new Date(agora - janela(r)).toISOString()), r);
  let pior: null | { r: Regra; usados: number; libera: number | null } = null;
  for (const r of regras(nomes, o, conexoes)) {
    const usados = ((await base(r, "id", { count: "exact", head: true })).count || 0) + (r.minuto ? antes : 0), sobra = usados + r.n - r.limite; if (sobra <= 0) continue;
    let libera: number | null = null;   // null = o lote sozinho passa do limite: esperar não adianta
    if (sobra <= usados) { const { data } = await base(r, "quando").order("quando", { ascending: true }).range(sobra - 1, sobra - 1); libera = (data?.[0] ? Date.parse(data[0].quando) : agora) + janela(r); }
    if (!pior || pior.libera !== null && (libera === null || libera > pior.libera)) pior = { r, usados, libera };
  }
  if (!pior) { if (o.proposta && conexoes) { const l = { user_id: uid, client_id: cliente, ferramenta: CONEXAO, ok: true, ms: 0 }; await admin.from("mcp_log").insert(conexoes === 1 ? l : Array.from({ length: conexoes }, () => l)); } return null; }
  const { r, usados, libera } = pior, s = libera === null ? null : Math.max(1, Math.ceil((libera - agora) / 1000));
  const hora = libera === null ? null : new Date(Math.ceil(libera / 60e3) * 60e3 - 3 * HORA).toISOString().slice(11, 16);
  return { cabecalhos: s === null ? {} : { "Retry-After": String(s) }, corpo: { error: "rate_limited",
    error_description: `limite de ${r.limite} ${r.nome} por ${r.minuto ? "minuto" : "hora"} (${usados} usadas, este pedido pesa ${r.n}). Nada foi executado. ` + (hora ? `Repita o mesmo pedido a partir de ${hora} (Bahia).` : "O lote é maior que o limite: divida-o."),
    limite: r.limite, usados, pedido: r.n, libera_em: libera === null ? null : new Date(libera).toISOString(), aguardar_s: s, executado: false } };
}
const canon = (v: any): string => Array.isArray(v) ? `[${v.map(canon)}]` : v && typeof v === "object" ? `{${Object.keys(v).sort().map((k) => JSON.stringify(k) + ":" + canon(v[k]))}}` : JSON.stringify(v) ?? "null";
/** Só na proposta: a mesma nota, com o mesmo conteúdo, já gravada há poucos minutos (a resposta se perdeu) não é gravada de novo. */
export async function jaFeita(admin: any, uid: string, nome: string, args: unknown, o: Orcamento, agora = Date.now()): Promise<Record<string, unknown> | null> {
  if (!o.proposta || !REPETE_SEM_DUPLICAR.includes(nome)) return null;
  const { data } = await admin.from("mcp_log").select("quando,args").eq("user_id", uid).eq("ferramenta", nome).eq("ok", true).gte("quando", new Date(agora - o.proposta.reenvio_min * 60e3).toISOString()).order("quando", { ascending: false }).limit(50);
  const x = (data || []).find((l: any) => canon(l.args) === canon(args));
  return x ? { ja_registrado: true, em: x.quando, aviso: "o mesmo conteúdo já tinha sido gravado há poucos minutos; nada foi gravado de novo" } : null;
}
