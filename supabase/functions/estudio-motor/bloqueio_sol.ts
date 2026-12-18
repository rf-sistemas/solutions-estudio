// K4K2A3 · item 4 / condição C3 do parecer D3 (P-6): o projeto SOL (o próprio Estúdio) NUNCA passa pelo Motor pago.
// Pedido SOL vai pela rota F2 da pts-hml (tarefa PTS → ordem assinada → D1 → D3 → Renato). Aqui o Motor recusa, em três pontos:
// pedido (antes de qualquer chamada à IA), trabalho (se um pedido antigo de sol for retomado) e aprovação (merge no main do Estúdio).
export const FORA_DO_MOTOR: ReadonlySet<string> = new Set(["sol"]);
export const MOTIVO_SOL = "o projeto SOL (o próprio Estúdio) não usa o Motor: o pedido vai pelo registro PTS (rota F2) e só publica com parecer do D3 e aprovação do Renato";
export function motorAceita(projeto: unknown): { ok: true } | { ok: false; status: number; erro: string } {
  if (typeof projeto !== "string" || !projeto) return { ok: false, status: 400, erro: "projeto ausente" };
  if (FORA_DO_MOTOR.has(projeto.trim().toLowerCase())) return { ok: false, status: 403, erro: MOTIVO_SOL };
  return { ok: true };
}
