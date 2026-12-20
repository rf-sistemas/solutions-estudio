// D4 · Demanda nº 20 · segurança final do canal — guarda do Motor pago v4 (proposta; NÃO implantada). Motor Claude e chaves PRESERVADOS:
// a guarda é a barreira (não a falta de chave). v4 resolve o parecer D3 966e5eb (N-1, N-2) e o G-5 do D5 1dacd07 no lado do D4:
//   N-2  os limites valem pelo CORPO ASSINADO, não pelo banco: usos (1–3), horas (1–24) e hora `em` são lidos do corpo que a passkey
//        assinou; vencido (em + horas) ou com usos gastos (contados nos registros só de inserção) = recusa, mesmo que alguém altere a linha.
//   N-1  continuação interna ("continuar", x-interno) só passa por conferirContinuacao: pedido do Motor ligado a um uso consumido
//        (vincularMotor), estado salvo existente, autorização com passkey e validade assinada conferidas de novo, máx. 12 por uso.
//   G-5  o mesmo `uso` reapresentado NÃO dispara outro trabalho pago (409): reenvio após resposta perdida não gasta de novo.
//   AUTORIZA-IA/1 (gestão financeira, fora desta missão): reconhecida e RECUSADA aqui até ser habilitada; quando vier, será EXIGÊNCIA A MAIS
//        (o pedido ainda precisa desta autorização por texto), nunca substituta. quemParaAutorizaIA() já entrega as dimensões.
// v3 (mantido): resolve I-1, M-4 e B-2 do parecer D3 0281c11 (e A-2/A-3/A-11 do D5 a6a8300). Regra única, no SERVIDOR (estudio-motor, acao "pedido"):
//   o Motor pago só recebe um pedido que traga um PROTOCOLO do canal Joana (DEM-…) para o qual o Renato autorizou AQUELE projeto e
//   AQUELE texto exato, com usos (1 a 3) e validade (1 a 24 h) limitados, e cuja autorização traga a ASSINATURA da passkey do Renato
//   sobre o corpo "ESTUDIO-MOTOR-AUTORIZA/2 <protocolo> <projeto> <sha256(texto)> <usos> <horas> <em>".
// M-4: a assinatura é conferida AQUI, com a chave PÚBLICA FIXADA do Renato (CHAVE_RENATO, a mesma de custodia/renato-passkey.json da main)
//   e o núcleo único de conferência custodia/ordens-core.mjs (conferirPasskey, sem cópia). Quem tem service_role pode gravar uma linha em
//   autorizacoes_motor, mas não consegue fabricar a assinatura: a guarda recusa e NÃO consome.
// B-2: duas etapas. conferirMotor (antes de chave, IA, 409 e banco do Motor) NÃO consome; consumirMotor consome 1 uso da MESMA
//   autorização conferida, só depois das chaves e do 409 "ainda trabalhando", imediatamente antes do trabalho pago.
// Falha na consulta, contrato do banco diferente de estudio_joana/4 ou resposta estranha = recusa (nunca "na dúvida, deixa passar").
// SOL nunca vai ao Motor (K4K2A3): a versão implantada (59075ff = SOL v11 418354e = SOL v12 96b1317) não tem bloqueio_sol.ts.
// O texto conferido é o MESMO que o estudio-motor usa: String(b.texto || "").trim().slice(0, 4000).
import { conferirPasskey } from "../../custodia/ordens-core.mjs";

export const RE_PROTOCOLO = /^DEM-\d{8}-[0-9A-Z]{8}$/;
export const RE_USO = /^[A-Za-z0-9_-]{8,80}$/;
export const CONTRATO = "estudio_joana/4";
export const FORMATO_MOTOR = "ESTUDIO-MOTOR-AUTORIZA/2";
export const FORMATO_IA = "AUTORIZA-IA/1";   // custos-ia-d4 (52817ca), ainda NÃO habilitado no Motor
export const MAX_CONTINUACOES = 12;
/** chave PÚBLICA da passkey do Renato, fixada (igual a custodia/renato-passkey.json @main 96b1317; o teste T11 confere byte a byte) */
export const CHAVE_RENATO = Object.freeze({
  credencial: "7snGCe6P8cPbYnuiviSw2A",
  spki: "MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEVbk_OpACdhJXIQzouVWaxj91n6sv6xVNcGsRsH-LtnC-RfrtFrwU-2X6xumz-li_F6RRRCVIsJRWxCsIs1kkVQ",
  rp: "rf-sistemas.github.io",
  origem: "https://rf-sistemas.github.io",
});
export type Chave = { credencial: string; spki: string; rp: string; origem: string };
export type Autorizacao = { id: number; corpo: string; assinatura: unknown; restante: number; usados?: number };
export type Consumo = { pode: boolean; motivo?: string; restante?: number; repetido?: boolean; usados?: number };
export type Continuacao = { contrato?: string; pode: boolean; motivo?: string; uso?: string; continuacao?: number; autorizacao?: { id: number; corpo: string; assinatura: unknown } };
export type Limites = { protocolo: string; projeto: string; texto_sha256: string; usos: number; horas: number; em: number; vence: number };
/** acesso ao banco (public.estudio_joana) com a chave de serviço que o estudio-motor já tem */
export type BancoMotor = {
  autorizacoes: (p: { protocolo: string; projeto: string; texto: string }) => Promise<{ contrato?: string; autorizacoes?: Autorizacao[] }>;
  consumir: (p: { protocolo: string; projeto: string; texto: string; uso: string; autorizacao: number }) => Promise<Consumo>;
  vincular?: (p: { uso: string; pedido_motor: number }) => Promise<{ ok?: boolean; status?: number; motivo?: string }>;
  continuar?: (p: { pedido_motor: number }) => Promise<Continuacao>;
};
export type Conferido = { ok: true; protocolo: string; projeto: string; texto: string; uso: string; autorizacao: number; limites: Limites };
export type Recusa = { ok: false; status: number; erro: string };
export type Veredito = { ok: true; via: "protocolo_autorizado"; uso: string; autorizacao: number; restante: number; repetido: boolean } | Recusa;

const usoNovo = () => "uso-" + [...crypto.getRandomValues(new Uint8Array(12))].map((x) => x.toString(16).padStart(2, "0")).join("");
const sha256hex = async (t: string) =>
  [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)))].map((x) => x.toString(16).padStart(2, "0")).join("");

/** N-2: os limites que a passkey ASSINOU (null = corpo fora do formato). O banco não é fonte de usos, horas nem validade. */
export function limitesDoCorpo(corpo: unknown): Limites | null {
  const m = /^ESTUDIO-MOTOR-AUTORIZA\/2 (DEM-\d{8}-[0-9A-Z]{8}) ([a-z0-9-]{1,40}) ([0-9a-f]{64}) ([1-3]) ([1-9]|1[0-9]|2[0-4]) (\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,6})?Z)$/.exec(String(corpo ?? ""));
  if (!m) return null;
  const em = Date.parse(m[6]);
  if (!Number.isFinite(em)) return null;
  return { protocolo: m[1], projeto: m[2], texto_sha256: m[3], usos: Number(m[4]), horas: Number(m[5]), em, vence: em + Number(m[5]) * 3600e3 };
}
/** N-2: vigente pelo corpo assinado e com uso disponível pela contagem dos registros só de inserção. null = pode; senão o motivo. */
export function foraDoLimite(l: Limites, usados: unknown, agora = Date.now()): string | null {
  if (l.em > agora + 5 * 60e3) return "autorização assinada com hora no futuro";
  if (agora >= l.vence) return "autorização vencida pela validade assinada (" + l.horas + " h)";
  if (!Number.isSafeInteger(usados) || (usados as number) < 0) return "contagem de usos ilegível";
  if ((usados as number) >= l.usos) return "usos assinados esgotados (" + usados + " de " + l.usos + ")";
  return null;
}
/** AUTORIZA-IA/1 (52817ca): o corpo canônico é um JSON com "formato":"AUTORIZA-IA/1". Reconhecido para recusar com motivo claro. */
export const ehAutorizaIA = (corpo: unknown) => typeof corpo === "string" && corpo.startsWith("{") && corpo.includes('"formato":"' + FORMATO_IA + '"');
/** dimensões que a futura AUTORIZA-IA/1 (Autorizacoes.cobre) vai exigir A MAIS deste pedido já conferido; nada aqui autoriza gasto */
export const quemParaAutorizaIA = (c: Conferido, o: { funcionario: string; ia: string }) =>
  ({ funcionario: o.funcionario, projeto: c.projeto, ia: o.ia, demanda: c.protocolo, autorizacao_motor: c.autorizacao });

/** 1ª etapa (sem consumir): forma do pedido + autorização do Renato com passkey conferida contra a chave fixada */
export async function conferirMotor(b: any, banco: BancoMotor, chave: Chave = CHAVE_RENATO): Promise<Conferido | Recusa> {
  if (!b || typeof b !== "object" || Array.isArray(b)) return { ok: false, status: 400, erro: "pedido ilegível" };
  const projeto = typeof b.projeto === "string" ? b.projeto : "";
  if (!projeto) return { ok: false, status: 422, erro: "projeto obrigatório" };
  if (projeto === "sol") return { ok: false, status: 403, erro: "o projeto SOL nunca vai ao Motor pago (K4K2A3)" };
  if (b.protocolo === undefined || b.protocolo === null || b.protocolo === "")
    return { ok: false, status: 428, erro: "o Motor pago está BLOQUEADO: só recebe pedido com protocolo autorizado pelo Renato (passkey) para este texto" };
  if (typeof b.protocolo !== "string" || !RE_PROTOCOLO.test(b.protocolo)) return { ok: false, status: 422, erro: "protocolo inválido" };
  const texto = String(b.texto || "").trim().slice(0, 4000);
  if (!texto) return { ok: false, status: 400, erro: "pedido vazio" };
  if (b.uso !== undefined && (typeof b.uso !== "string" || !RE_USO.test(b.uso))) return { ok: false, status: 422, erro: "uso inválido" };
  let r: { contrato?: string; autorizacoes?: Autorizacao[] } | null = null;
  try { r = await banco.autorizacoes({ protocolo: b.protocolo, projeto, texto }); } catch { r = null; }
  if (!r || typeof r !== "object" || r.contrato !== CONTRATO || !Array.isArray(r.autorizacoes))
    return { ok: false, status: 503, erro: "não foi possível conferir a autorização do Motor (banco ausente ou fora do contrato " + CONTRATO + "); nada foi enviado" };
  const prefixo = `${FORMATO_MOTOR} ${b.protocolo} ${projeto} ${await sha256hex(texto)} `;
  let motivo = "sem autorização válida do Renato";
  for (const a of r.autorizacoes) {
    if (a && typeof a === "object" && ehAutorizaIA(a.corpo)) { motivo = FORMATO_IA + " ainda não habilitada no Motor (gestão financeira fora desta versão)"; continue; }
    if (!a || typeof a !== "object" || !Number.isSafeInteger(a.id) || typeof a.corpo !== "string" || !a.corpo.startsWith(prefixo)) { motivo = "autorização de outro pedido ou texto"; continue; }
    const l = limitesDoCorpo(a.corpo);
    if (!l) { motivo = "corpo da autorização fora do formato " + FORMATO_MOTOR; continue; }
    const f = foraDoLimite(l, a.usados);
    if (f) { motivo = f; continue; }
    const m = await conferirPasskey(chave, a.corpo, a.assinatura);
    if (m === null) return { ok: true, protocolo: b.protocolo, projeto, texto, uso: b.uso || usoNovo(), autorizacao: a.id, limites: l };
    motivo = "passkey não confere: " + m;
  }
  return { ok: false, status: 403, erro: "Motor pago sem autorização válida do Renato para " + b.protocolo + " (" + motivo + ")" };
}

/** 2ª etapa: consome 1 uso da MESMA autorização conferida. Chamar só depois das chaves e do 409, logo antes do trabalho pago. */
export async function consumirMotor(c: Conferido, banco: BancoMotor): Promise<Veredito> {
  let r: Consumo | null = null;
  try { r = await banco.consumir({ protocolo: c.protocolo, projeto: c.projeto, texto: c.texto, uso: c.uso, autorizacao: c.autorizacao }); } catch { r = null; }
  if (!r || typeof r !== "object") return { ok: false, status: 503, erro: "não foi possível registrar o uso do Motor; nada foi enviado" };
  if (r.pode !== true) return { ok: false, status: 403, erro: "Motor pago sem autorização válida do Renato para " + c.protocolo + " (" + (r.motivo || "não autorizado") + ")" };
  // G-5: o mesmo uso reapresentado (resposta perdida, segundo toque) não começa OUTRO trabalho pago
  if (r.repetido === true) return { ok: false, status: 409, erro: "este uso do Motor já foi gasto; o trabalho não é repetido (acompanhe o pedido " + c.protocolo + ")" };
  // N-2: a contagem do banco (registros só de inserção) não pode passar do que a passkey assinou
  if (!Number.isSafeInteger(r.usados) || (r.usados as number) < 1 || (r.usados as number) > c.limites.usos)
    return { ok: false, status: 403, erro: "Motor pago recusado: usos acima do assinado pelo Renato para " + c.protocolo };
  if (Date.now() >= c.limites.vence) return { ok: false, status: 403, erro: "Motor pago recusado: autorização vencida pela validade assinada" };
  return { ok: true, via: "protocolo_autorizado", uso: c.uso, autorizacao: c.autorizacao, restante: c.limites.usos - (r.usados as number), repetido: false };
}

/** N-1: liga o uso consumido ao pedido do Motor (public.pedidos.id) que ele abriu/ajustou. Sem ligação, não há continuação depois. */
export async function vincularMotor(v: { uso: string }, pedidoMotor: number, banco: BancoMotor): Promise<{ ok: true } | Recusa> {
  if (!Number.isSafeInteger(pedidoMotor) || pedidoMotor < 1 || !banco.vincular) return { ok: false, status: 503, erro: "não foi possível ligar o uso ao pedido do Motor; nada foi enviado" };
  let r: { ok?: boolean; status?: number; motivo?: string } | null = null;
  try { r = await banco.vincular({ uso: v.uso, pedido_motor: pedidoMotor }); } catch { r = null; }
  if (!r || r.ok !== true) return { ok: false, status: r?.status === 409 ? 409 : 503, erro: "não foi possível ligar o uso ao pedido do Motor (" + (r?.motivo || "sem resposta") + "); nada foi enviado" };
  return { ok: true };
}

/** N-1: a continuação interna de um trabalho longo ({acao:"continuar", pedido}) só segue com uso ligado, estado salvo, passkey e validade
 *  assinada conferidas de novo e limite de continuações. temEstado = (id) → existe o estado salvo do trabalho (sem ele, "continuar"
 *  começaria um trabalho NOVO, pago, sem autorização). */
export async function conferirContinuacao(b: any, banco: BancoMotor, temEstado: (id: number) => Promise<boolean>, chave: Chave = CHAVE_RENATO): Promise<{ ok: true; pedido: number; uso: string } | Recusa> {
  if (!b || typeof b !== "object" || b.acao !== "continuar") return { ok: false, status: 400, erro: "?" };
  const id = Number(b.pedido);
  if (!Number.isSafeInteger(id) || id < 1 || String(b.pedido) !== String(id)) return { ok: false, status: 422, erro: "pedido do Motor inválido" };
  let tem = false;
  try { tem = (await temEstado(id)) === true; } catch { tem = false; }
  if (!tem) return { ok: false, status: 409, erro: "continuação recusada: não há trabalho salvo para o pedido " + id + " (nada foi enviado)" };
  if (!banco.continuar) return { ok: false, status: 503, erro: "não foi possível conferir a continuação; nada foi enviado" };
  let r: Continuacao | null = null;
  try { r = await banco.continuar({ pedido_motor: id }); } catch { r = null; }
  if (!r || typeof r !== "object" || r.contrato !== CONTRATO) return { ok: false, status: 503, erro: "não foi possível conferir a continuação (banco fora do contrato " + CONTRATO + "); nada foi enviado" };
  if (r.pode !== true || !r.autorizacao || typeof r.uso !== "string") return { ok: false, status: 403, erro: "continuação do Motor sem autorização (" + (r.motivo || "não autorizada") + ")" };
  if (!Number.isSafeInteger(r.continuacao) || (r.continuacao as number) < 1 || (r.continuacao as number) > MAX_CONTINUACOES)
    return { ok: false, status: 403, erro: "continuação do Motor acima do limite de " + MAX_CONTINUACOES };
  const l = limitesDoCorpo(r.autorizacao.corpo);
  if (!l) return { ok: false, status: 403, erro: "continuação do Motor com autorização fora do formato" };
  if (Date.now() >= l.vence) return { ok: false, status: 403, erro: "continuação do Motor recusada: autorização vencida pela validade assinada" };
  const m = await conferirPasskey(chave, r.autorizacao.corpo, r.autorizacao.assinatura);
  if (m !== null) return { ok: false, status: 403, erro: "continuação do Motor recusada: passkey não confere (" + m + ")" };
  return { ok: true, pedido: id, uso: r.uso };
}

/** as duas etapas juntas (laboratório e demonstração; o estudio-motor chama separado, por causa do B-2) */
export async function motorPodeReceber(b: any, banco: BancoMotor, chave: Chave = CHAVE_RENATO): Promise<Veredito> {
  const c = await conferirMotor(b, banco, chave);
  return c.ok ? consumirMotor(c, banco) : c;
}

/** a chamada real (para o estudio-motor): public.estudio_joana('pode_motor' com texto | 'consumir_motor') */
export const bancoDoMotor = (rpc: (op: string, p: Record<string, unknown>) => Promise<any>): BancoMotor => ({
  autorizacoes: (p) => rpc("pode_motor", p),
  consumir: (p) => rpc("consumir_motor", p),
  vincular: (p) => rpc("vincular_motor", p),
  continuar: (p) => rpc("continuar_motor", p),
});
export const bancoPeloSupabase = (sb: any): BancoMotor => bancoDoMotor(async (op, p) => {
  const { data, error } = await sb.rpc("estudio_joana", { op, p });
  if (error) throw error;
  return data;
});
