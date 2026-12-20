// D4 · Demanda nº 20 · item 6 — o Motor pago só recebe pedido com AUTORIZAÇÃO EXPLÍCITA (proposta; NÃO implantada).
// Hoje (ec0bc55) a tela manda ao Motor todo pedido de projeto não-SOL quando a IA é "Automático" (o padrão). Esta guarda fecha isso
// no SERVIDOR (estudio-motor, acao "pedido"), antes de chave, IA ou banco, em dois casos:
//   1. pedido que nasceu no canal Joana (traz `protocolo` DEM-…): só passa se o banco disser pode=true (estudio_joana 'pode_motor'),
//      o que exige o Renato ter autorizado AQUELE protocolo com passkey conferida pelo servidor;
//   2. pedido direto do operador: só passa com `autorizacao_motor: "explicita"` (a tela pede a confirmação "este pedido usa o Motor pago").
// Falha na consulta = recusa (nunca "na dúvida, deixa passar").
export const RE_PROTOCOLO = /^DEM-\d{8}-[0-9A-Z]{8}$/;
export type PodeMotor = (protocolo: string) => Promise<{ pode: boolean; motivo?: string }>;
export type Veredito = { ok: true; via: "protocolo_autorizado" | "confirmacao_explicita" } | { ok: false; status: number; erro: string };

export async function motorPodeReceber(b: any, podeMotor: PodeMotor): Promise<Veredito> {
  if (!b || typeof b !== "object") return { ok: false, status: 400, erro: "pedido ilegível" };
  if (b.protocolo !== undefined && b.protocolo !== null && b.protocolo !== "") {
    if (!RE_PROTOCOLO.test(String(b.protocolo))) return { ok: false, status: 422, erro: "protocolo inválido" };
    let r: { pode: boolean; motivo?: string } | null = null;
    try { r = await podeMotor(String(b.protocolo)); } catch { r = null; }
    if (!r) return { ok: false, status: 503, erro: "não foi possível conferir a autorização do Motor; nada foi enviado" };
    if (r.pode !== true) return { ok: false, status: 403, erro: "Motor pago sem autorização do Renato para " + b.protocolo + " (" + (r.motivo || "não autorizado") + ")" };
    return { ok: true, via: "protocolo_autorizado" };
  }
  if (b.canal === "joana") return { ok: false, status: 403, erro: "pedido do canal Joana sem protocolo não vai ao Motor" };
  if (b.autorizacao_motor !== "explicita") return { ok: false, status: 428, erro: "o Motor pago precisa de confirmação explícita (autorizacao_motor: \"explicita\")" };
  return { ok: true, via: "confirmacao_explicita" };
}
