// D4 · coordenação pela Joana — rota da tela do Estúdio (proposta; NÃO implantada). Entra pela rota do canal (rota/estudio-joana.patch),
// depois do login e da conferência do cadastro que ela já faz. A pessoa vem SEMPRE do login; corpo com campo a mais é recusado.
//   GET  /estudio/v1/pedidos/{prot}/ordens              propostas, itens, ordens, limites usados e por que cada item espera
//   POST /estudio/v1/pedidos/{prot}/ordens/autorizar    {proposta, em, corpo, assinatura}   passkey do Renato conferida aqui (ECDSA)
//   POST /estudio/v1/pedidos/{prot}/ordens/recusar      {proposta, motivo}
//   POST /estudio/v1/pedidos/{prot}/ordens/suspender    {proposta, motivo}
// Esta rota não emite ordem, não aciona agente e não chama IA.
export type RpcCo = (op: string, p: Record<string, unknown>) => Promise<any>;
/** null = assinatura do Renato confere com a chave FIXADA (custodia/ordens-core.mjs conferirPasskey) */
export type ConferirPasskey = (corpo: string, assinatura: unknown) => Promise<string | null>;
type R = { status: number; corpo: Record<string, unknown> };
const resp = (status: number, corpo: Record<string, unknown>): R => ({ status, corpo });
const so = (c: any, campos: string[]) => !!c && typeof c === "object" && !Array.isArray(c) && Object.keys(c).every((k) => campos.includes(k));

export async function rotaCoordenacao(metodo: string, acao: string | undefined, protocolo: string, corpo: any, pessoa: string, rpc: RpcCo, conferir?: ConferirPasskey): Promise<R> {
  const sai = (r: any) => { if (!r || typeof r.status !== "number") return resp(502, { erro: "resposta ilegível do banco" }); const { status, ...x } = r; return resp(status, x); };
  if (metodo === "GET" && !acao) return sai(await rpc("ver", { protocolo, pessoa }));
  if (metodo !== "POST") return resp(404, { erro: "rota inexistente" });
  if (acao === "recusar" || acao === "suspender") {
    if (!so(corpo, ["proposta", "motivo"])) return resp(422, { erro: "campos aceitos: proposta, motivo" });
    return sai(await rpc(acao, { protocolo, pessoa, proposta: corpo.proposta, motivo: corpo.motivo }));
  }
  if (acao !== "autorizar") return resp(404, { erro: "rota inexistente" });
  if (!so(corpo, ["proposta", "em", "corpo", "assinatura"]) || typeof corpo.corpo !== "string" || corpo.corpo.length > 400) return resp(422, { erro: "campos aceitos: proposta, em, corpo, assinatura" });
  if (!conferir) return resp(503, { erro: "conferência da passkey indisponível nesta instalação; nada foi autorizado" });
  let m: string | null; try { m = await conferir(corpo.corpo, corpo.assinatura); } catch { return resp(503, { erro: "não foi possível conferir a passkey; nada foi autorizado" }); }
  if (m) return resp(403, { erro: "assinatura do Renato não confere: " + m });
  return sai(await rpc("autorizar", { protocolo, pessoa, proposta: corpo.proposta, em: corpo.em, corpo: corpo.corpo, assinatura: corpo.assinatura, conferida: true }));
}
