// D4 · S20-6 (parecer D3 98d7424; é o B-4 de 20/12) — guarda da PUBLICAÇÃO pelo Motor. Proposta; NÃO implantada.
// Antes: a ação "aprovar" fazia merge no main só com a sessão do operador aberta. Agora a sessão continua exigida e, A MAIS, a passkey do
// Renato sobre o conteúdo exato do que vai ao ar:
//   ESTUDIO-MOTOR-PUBLICA/1 <pedido> <projeto> <repositório> <versão> <commit da prévia> <commit do main> <hora>
//  - os dados são os que o SERVIDOR leu do banco e do GitHub na hora de publicar; se a prévia, o main, a versão ou o repositório mudaram
//    depois da assinatura, o corpo é outro e a publicação é recusada;
//  - vale 10 minutos e UMA vez (a prova fica gravada em public.motor_publicacoes, só de inserção, antes do merge);
//  - a assinatura é conferida aqui com a chave PÚBLICA FIXADA do Renato (a mesma da guarda do Motor) e o núcleo único de custódia;
//  - SOL nunca é publicado pelo Motor. Banco ausente ou resposta estranha = recusa: sem prova gravada não há merge.
import { conferirPasskey } from "../../custodia/ordens-core.mjs";
import { CHAVE_RENATO, type Chave } from "./guarda-motor.ts";

export const FORMATO_PUBLICA = "ESTUDIO-MOTOR-PUBLICA/1";
export const VALIDADE_MIN = 10;
export type Alvo = { pedido: number; projeto: string; repo: string; versao: number; commit: string; base: string };
export type RecusaPub = { ok: false; status: number; erro: string };
const RE_SHA = /^[0-9a-f]{40}$/, RE_EM = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/;
const nao = (status: number, erro: string): RecusaPub => ({ ok: false, status, erro: "publicação recusada: " + erro });

/** o texto que a passkey assina, montado só do que o servidor leu; null = dado fora do formato */
export function corpoPublicacao(a: Alvo, em: string): string | null {
  if (!Number.isSafeInteger(a.pedido) || a.pedido < 1 || !Number.isSafeInteger(a.versao) || a.versao < 1) return null;
  if (!/^[a-z0-9-]{1,40}$/.test(a.projeto ?? "") || !/^[\w.-]+\/[\w.-]+$/.test(a.repo ?? "") || !RE_SHA.test(a.commit ?? "") || !RE_SHA.test(a.base ?? "") || !RE_EM.test(em ?? "")) return null;
  return `${FORMATO_PUBLICA} ${a.pedido} ${a.projeto} ${a.repo} ${a.versao} ${a.commit} ${a.base} ${em}`;
}
/** 1ª conferência, sem rede: o pedido é do projeto informado e pode ser publicado pelo Motor */
export function podePublicar(b: any, ped: any): RecusaPub | null {
  if (!ped) return nao(404, "pedido inexistente");
  if (ped.projeto === "sol" || b?.projeto === "sol") return nao(403, "o projeto SOL nunca é publicado pelo Motor");
  if (b?.projeto !== ped.projeto) return nao(409, "o pedido é de outro projeto");
  if (ped.status !== "aguardando" || ped.etapa !== 4 || !ped.ramo) return nao(409, "este pedido não está aguardando aprovação");
  return null;
}
/** a prova: corpo igual ao que o servidor montou agora, hora dentro de 10 min e passkey do Renato conferida com a chave fixada */
export async function conferirPublicacao(b: any, alvo: Alvo, chave: Chave = CHAVE_RENATO, agora = Date.now()): Promise<{ ok: true; corpo: string; assinatura: unknown } | RecusaPub> {
  const au = b?.autorizacao;
  if (!au || typeof au !== "object" || typeof au.corpo !== "string" || !au.assinatura) return nao(428, "falta a autorização do Renato com passkey para este pedido");
  const em = au.corpo.split(" ").pop() ?? "", certo = corpoPublicacao(alvo, em);
  if (!certo || au.corpo !== certo) return nao(409, "a autorização não é desta prévia (pedido, projeto, repositório, versão, commit ou sistema no ar mudou); confira a prévia e assine de novo");
  const t = Date.parse(em);
  if (!Number.isFinite(t) || t > agora + 60e3) return nao(403, "autorização com hora no futuro");
  if (agora - t > VALIDADE_MIN * 60e3) return nao(403, `autorização vencida (vale ${VALIDADE_MIN} minutos)`);
  const m = await conferirPasskey(chave, au.corpo, au.assinatura);
  if (m !== null) return nao(403, "a passkey do Renato não confere (" + m + ")");
  return { ok: true, corpo: au.corpo, assinatura: au.assinatura };
}
/** grava a prova e gasta a autorização; só depois disso o merge pode acontecer */
export async function registrarPublicacao(sb: any, c: { corpo: string; assinatura: unknown }, operador: string): Promise<{ ok: true; prova: number } | RecusaPub> {
  let r: any = null;
  try { const { data, error } = await sb.rpc("motor_publicacao", { op: "registrar", p: { corpo: c.corpo, assinatura: c.assinatura, operador } }); r = error ? null : data; } catch { r = null; }
  if (r?.status === 201 && Number.isSafeInteger(r.prova)) return { ok: true, prova: r.prova };
  if (r?.status === 409 || r?.status === 403 || r?.status === 422) return nao(r.status, String(r.erro || "recusada pelo registro"));
  return nao(503, "não foi possível gravar a prova da autorização; nada foi publicado");
}
