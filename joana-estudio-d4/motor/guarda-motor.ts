// D4 · Demanda nº 20 · 3ª missão — guarda do Motor pago v3 (proposta; NÃO implantada). Resolve I-1, M-4 e B-2 do parecer D3 0281c11
// (e mantém A-2/A-3/A-11 do D5 a6a8300). Regra única, no SERVIDOR (estudio-motor, acao "pedido"):
//   o Motor pago só recebe um pedido que traga um PROTOCOLO do canal Joana (DEM-…) para o qual o Renato autorizou AQUELE projeto e
//   AQUELE texto exato, com usos (1 a 3) e validade (1 a 24 h) limitados, e cuja autorização traga a ASSINATURA da passkey do Renato
//   sobre o corpo "ESTUDIO-MOTOR-AUTORIZA/2 <protocolo> <projeto> <sha256(texto)> <usos> <horas> <em>".
// M-4: a assinatura é conferida AQUI, com a chave PÚBLICA FIXADA do Renato (CHAVE_RENATO, a mesma de custodia/renato-passkey.json da main)
//   e o núcleo único de conferência custodia/ordens-core.mjs (conferirPasskey, sem cópia). Quem tem service_role pode gravar uma linha em
//   autorizacoes_motor, mas não consegue fabricar a assinatura: a guarda recusa e NÃO consome.
// B-2: duas etapas. conferirMotor (antes de chave, IA, 409 e banco do Motor) NÃO consome; consumirMotor consome 1 uso da MESMA
//   autorização conferida, só depois das chaves e do 409 "ainda trabalhando", imediatamente antes do trabalho pago.
// Falha na consulta, contrato do banco diferente de estudio_joana/3 ou resposta estranha = recusa (nunca "na dúvida, deixa passar").
// SOL nunca vai ao Motor (K4K2A3): a versão implantada (59075ff = SOL v11 418354e = SOL v12 96b1317) não tem bloqueio_sol.ts.
// O texto conferido é o MESMO que o estudio-motor usa: String(b.texto || "").trim().slice(0, 4000).
import { conferirPasskey } from "../../custodia/ordens-core.mjs";

export const RE_PROTOCOLO = /^DEM-\d{8}-[0-9A-Z]{8}$/;
export const RE_USO = /^[A-Za-z0-9_-]{8,80}$/;
export const CONTRATO = "estudio_joana/3";
/** chave PÚBLICA da passkey do Renato, fixada (igual a custodia/renato-passkey.json @main 96b1317; o teste T11 confere byte a byte) */
export const CHAVE_RENATO = Object.freeze({
  credencial: "7snGCe6P8cPbYnuiviSw2A",
  spki: "MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEVbk_OpACdhJXIQzouVWaxj91n6sv6xVNcGsRsH-LtnC-RfrtFrwU-2X6xumz-li_F6RRRCVIsJRWxCsIs1kkVQ",
  rp: "rf-sistemas.github.io",
  origem: "https://rf-sistemas.github.io",
});
export type Chave = { credencial: string; spki: string; rp: string; origem: string };
export type Autorizacao = { id: number; corpo: string; assinatura: unknown; restante: number };
export type Consumo = { pode: boolean; motivo?: string; restante?: number; repetido?: boolean };
/** acesso ao banco (public.estudio_joana) com a chave de serviço que o estudio-motor já tem */
export type BancoMotor = {
  autorizacoes: (p: { protocolo: string; projeto: string; texto: string }) => Promise<{ contrato?: string; autorizacoes?: Autorizacao[] }>;
  consumir: (p: { protocolo: string; projeto: string; texto: string; uso: string; autorizacao: number }) => Promise<Consumo>;
};
export type Conferido = { ok: true; protocolo: string; projeto: string; texto: string; uso: string; autorizacao: number };
export type Recusa = { ok: false; status: number; erro: string };
export type Veredito = { ok: true; via: "protocolo_autorizado"; uso: string; autorizacao: number; restante: number; repetido: boolean } | Recusa;

const usoNovo = () => "uso-" + [...crypto.getRandomValues(new Uint8Array(12))].map((x) => x.toString(16).padStart(2, "0")).join("");
const sha256hex = async (t: string) =>
  [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)))].map((x) => x.toString(16).padStart(2, "0")).join("");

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
  const prefixo = `ESTUDIO-MOTOR-AUTORIZA/2 ${b.protocolo} ${projeto} ${await sha256hex(texto)} `;
  let motivo = "sem autorização válida do Renato";
  for (const a of r.autorizacoes) {
    if (!a || typeof a !== "object" || !Number.isSafeInteger(a.id) || typeof a.corpo !== "string" || !a.corpo.startsWith(prefixo)) { motivo = "autorização de outro pedido ou texto"; continue; }
    const m = await conferirPasskey(chave, a.corpo, a.assinatura);
    if (m === null) return { ok: true, protocolo: b.protocolo, projeto, texto, uso: b.uso || usoNovo(), autorizacao: a.id };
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
  return { ok: true, via: "protocolo_autorizado", uso: c.uso, autorizacao: c.autorizacao, restante: Number(r.restante ?? 0), repetido: r.repetido === true };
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
});
export const bancoPeloSupabase = (sb: any): BancoMotor => bancoDoMotor(async (op, p) => {
  const { data, error } = await sb.rpc("estudio_joana", { op, p });
  if (error) throw error;
  return data;
});
