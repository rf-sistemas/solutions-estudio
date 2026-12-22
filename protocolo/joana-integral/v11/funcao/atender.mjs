// Joana integral v1.1 · atender UMA mensagem do TST com trava (D1, 21/12/2026). Usa o núcleo implantado SEM mudança (nucleo.mjs, 5b5eea1).
// reservar (vault + lease de 90 s) → núcleo (contexto → modelo com streaming → rascunho → 'responder' → uso) → concluir | falhar.
// Duas chamadas ao mesmo tempo, nova tentativa ou resposta já dada: só uma responde (lease + idem determinístico + 409 do contexto).
import { responder } from "./nucleo.mjs";
export const VERSAO = "JOANA-INTEGRAL/1.1-TST";
export async function atender(msg, dep) {
  const trava = (op, extra = {}) => dep.rpc("joana_integral_trava", { op, p: { protocolo: msg.protocolo, seq: msg.seq, segredo: dep.segredo, ...extra } });
  const res = await trava("reservar");
  if (!res || res.status !== 200 || !res.pode) return { feito: false, motivo: res?.motivo || `trava ${res?.status ?? "sem resposta"}` };
  // no teste, igual ao ensaio da Joana (0,9 s): sem ferramentas e até 512 tokens de saída
  const modelo = res.ferramentas ? dep.modelo : async function* (p) { yield* dep.modelo({ ...p, tools: [], max_output_tokens: 512 }); };
  let r;
  try { r = await responder(msg, { ...dep, modelo }); } catch (e) { r = { feito: false, motivo: String(e?.message || e) }; }
  if (r.feito || /contexto 409/.test(r.motivo || "")) await trava("concluir");
  else await trava("falhar", { motivo: r.motivo });
  return { ...r, tentativa: res.tentativa };
}
