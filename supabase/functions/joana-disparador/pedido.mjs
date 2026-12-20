// DEV102 · joana-disparador 0.3.1 — EN-a (nota 410): o pedido é validado ANTES de qualquer leitura, escrita ou acionamento.
// Contrato do agendador preservado: corpo vazio ou {} = rodada normal (d1_disparador_agenda.sql manda body '{}').
// Único outro formato aceito: {"ensaio": true, "tarefas"?: [1..5 × TSK-AAAAMMDD-XXXXXX], "estrito"?: boolean}.
// Qualquer outra coisa (JSON quebrado, mais de 2000 bytes, não objeto, chave desconhecida, ensaio ≠ true, tarefas ou estrito fora do formato) = 400.
export const MAX_BYTES = 2000;
const RE_TSK = /^TSK-\d{8}-[0-9A-Z]{6}$/;
const CHAVES = new Set(["ensaio", "tarefas", "estrito"]);
const recusa = (erro) => ({ ok: false, status: 400, erro });
/** @param {string} texto @returns {{ok: true, modo: "rodada"} | {ok: true, modo: "ensaio", tarefas?: string[], estrito?: boolean} | {ok: false, status: 400, erro: string}} */
export function validarPedido(texto) {
  if (typeof texto !== "string") return recusa("pedido ilegível");
  if (new TextEncoder().encode(texto).length > MAX_BYTES) return recusa("pedido grande demais");
  if (texto.trim() === "") return { ok: true, modo: "rodada" };
  let p; try { p = JSON.parse(texto); } catch { return recusa("pedido não é JSON"); }
  if (p === null || typeof p !== "object" || Array.isArray(p)) return recusa("pedido tem de ser um objeto");
  const chaves = Object.keys(p);
  if (chaves.length === 0) return { ok: true, modo: "rodada" };
  if (chaves.some((k) => !CHAVES.has(k))) return recusa("campo desconhecido");
  if (p.ensaio !== true) return recusa("só o ensaio aceita campos (ensaio: true)");
  if (p.tarefas !== undefined && !(Array.isArray(p.tarefas) && p.tarefas.length >= 1 && p.tarefas.length <= 5 && p.tarefas.every((t) => typeof t === "string" && RE_TSK.test(t))))
    return recusa("tarefas: de 1 a 5 códigos TSK-AAAAMMDD-XXXXXX");
  if (p.estrito !== undefined && typeof p.estrito !== "boolean") return recusa("estrito: true ou false");
  return { ok: true, modo: "ensaio", ...(p.tarefas ? { tarefas: p.tarefas } : {}), ...(p.estrito !== undefined ? { estrito: p.estrito } : {}) };
}
/** lê o corpo com teto: Content-Length acima do teto é recusado sem ler; lido acima do teto também */
export async function lerCorpo(req) {
  const cl = Number(req.headers.get("content-length") ?? "0");
  if (Number.isFinite(cl) && cl > MAX_BYTES) return null;
  const t = await req.text();
  return new TextEncoder().encode(t).length > MAX_BYTES ? null : t;
}
