// D4 · Demanda nº 20 · 2ª missão — guarda do Motor pago (proposta; NÃO implantada). Resolve A-2, A-3 e A-11 do parecer D5 a6a8300.
// Regra única, no SERVIDOR (estudio-motor, acao "pedido"), antes de chave, IA ou banco:
//   o Motor pago só recebe um pedido que traga um PROTOCOLO do canal Joana (DEM-…) para o qual o Renato autorizou, com passkey,
//   AQUELE projeto e AQUELE texto exato, com usos (1 a 3) e validade (1 a 24 h) limitados. Cada uso é consumido no banco
//   (estudio_joana 'consumir_motor') e vira evento na cadeia SHA-256. Não existe mais o caminho "explicita" (A-3): sem protocolo, nunca.
//   SOL nunca vai ao Motor (K4K2A3), também na SOL v11 (main 418354e), onde o bloqueio_sol.ts não existe.
// `uso` = identificador da tentativa (a tela pode mandar o mesmo `uso` numa retentativa e ele não consome de novo); sem `uso`, a guarda
// gera um novo, e cada chamada consome um uso. Falha na consulta = recusa (nunca "na dúvida, deixa passar").
// O texto conferido é o MESMO que o estudio-motor usa: String(b.texto || "").trim().slice(0, 4000).
export const RE_PROTOCOLO = /^DEM-\d{8}-[0-9A-Z]{8}$/;
export const RE_USO = /^[A-Za-z0-9_-]{8,80}$/;
export type Consumo = { pode: boolean; motivo?: string; restante?: number; repetido?: boolean };
export type ConsumirMotor = (p: { protocolo: string; projeto: string; texto: string; uso: string }) => Promise<Consumo>;
export type Veredito = { ok: true; via: "protocolo_autorizado"; uso: string; restante: number; repetido: boolean } | { ok: false; status: number; erro: string };

const usoNovo = () => "uso-" + [...crypto.getRandomValues(new Uint8Array(12))].map((x) => x.toString(16).padStart(2, "0")).join("");

export async function motorPodeReceber(b: any, consumir: ConsumirMotor): Promise<Veredito> {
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
  const uso: string = b.uso || usoNovo();
  let r: Consumo | null = null;
  try { r = await consumir({ protocolo: b.protocolo, projeto, texto, uso }); } catch { r = null; }
  if (!r || typeof r !== "object") return { ok: false, status: 503, erro: "não foi possível conferir a autorização do Motor; nada foi enviado" };
  if (r.pode !== true) return { ok: false, status: 403, erro: "Motor pago sem autorização válida do Renato para " + b.protocolo + " (" + (r.motivo || "não autorizado") + ")" };
  return { ok: true, via: "protocolo_autorizado", uso, restante: Number(r.restante ?? 0), repetido: r.repetido === true };
}

/** a chamada real (para o patch): public.estudio_joana('consumir_motor') com a chave de serviço que o estudio-motor já tem */
export const consumirPeloBanco = (sb: any): ConsumirMotor => async (p) => {
  const { data, error } = await sb.rpc("estudio_joana", { op: "consumir_motor", p });
  if (error) throw error;
  return data;
};
