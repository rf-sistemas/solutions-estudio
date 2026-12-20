// D4 · Demanda nº 20 — rota do canal Joana para a tela do Estúdio (proposta; NÃO implantada).
// Pensada para entrar como rota nova de uma função do Estúdio (ex.: estudio-painel) — o D8 decide onde. Tudo vem INJETADO:
//   usuario = login conferido pelo chamador (auth.getUser do token do navegador) → { id, nome }. O solicitante SEMPRE vem daqui,
//             nunca do corpo: o corpo que traz `solicitante`, `leitor`, `humano`, `ia`, `motor`… é recusado (lista fechada).
//   rpc(op, p) = public.estudio_joana com a chave de serviço (que fica no servidor).
// Esta rota não importa, não chama e não conhece o estudio-motor: o canal Joana não tem como gastar Motor pago.

export type Usuario = { id: string; nome: string };
export type Resposta = { status: number; corpo: Record<string, unknown> };
export type Rpc = (op: string, p: Record<string, unknown>) => Promise<any>;

const BASE = "/estudio/v1/pedidos";
const RE_PROT = /^DEM-\d{8}-[0-9A-Z]{8}$/;
const so = (c: any, campos: string[]) => !!c && typeof c === "object" && !Array.isArray(c) && Object.keys(c).every((k) => campos.includes(k));
const resp = (status: number, corpo: Record<string, unknown>): Resposta => ({ status, corpo });
const daBanco = (r: any): Resposta => {
  if (!r || typeof r.status !== "number") return resp(502, { erro: "resposta ilegível do banco" });
  const { status, ...resto } = r; return resp(status, resto);
};

export async function rotaEstudioJoana(metodo: string, url: string, corpoTxt: string | null, usuario: Usuario | null, rpc: Rpc): Promise<Resposta> {
  if (!usuario || !/^[0-9a-f-]{36}$/.test(usuario.id)) return resp(401, { erro: "faça o login no Estúdio" });
  const u = new URL(url, "http://local"); const cam = u.pathname.replace(/\/+$/, "");
  if (!cam.startsWith(BASE)) return resp(404, { erro: "rota inexistente" });
  let corpo: any = null;
  if (metodo === "POST") { try { corpo = JSON.parse(corpoTxt || ""); } catch { return resp(400, { erro: "JSON inválido" }); } }
  const resto = cam.slice(BASE.length).split("/").filter(Boolean);
  const eu = { solicitante: usuario.id };
  try {
    if (resto.length === 0 && metodo === "POST") {
      if (!so(corpo, ["pedido_id", "projeto", "texto"])) return resp(422, { erro: "campos aceitos: pedido_id, projeto, texto" });
      return daBanco(await rpc("registrar", { pedido_id: corpo.pedido_id, projeto: corpo.projeto, texto: corpo.texto, ...eu, solicitante_nome: String(usuario.nome || "").slice(0, 120) }));
    }
    if (resto.length === 0 && metodo === "GET") {
      const projeto = u.searchParams.get("projeto");
      return daBanco(await rpc("meus_pedidos", { ...eu, ...(projeto ? { projeto } : {}) }));
    }
    const prot = resto[0];
    if (!RE_PROT.test(prot)) return resp(422, { erro: "protocolo inválido" });
    if (resto.length === 1 && metodo === "GET") {
      const desde = Number(u.searchParams.get("desde") || 0);
      return daBanco(await rpc("conversa", { protocolo: prot, ...eu, desde: Number.isSafeInteger(desde) && desde >= 0 ? desde : 0 }));
    }
    if (resto.length === 2 && metodo === "POST" && (resto[1] === "mensagens" || resto[1] === "correcoes")) {
      if (!so(corpo, ["idem", "texto"])) return resp(422, { erro: "campos aceitos: idem, texto" });
      return daBanco(await rpc(resto[1] === "mensagens" ? "mensagem" : "pedir_correcao", { protocolo: prot, ...eu, idem: corpo.idem, texto: corpo.texto }));
    }
    return resp(404, { erro: "rota inexistente" });
  } catch (_) {
    return resp(503, { erro: "registro indisponível; tente de novo (o mesmo pedido não duplica)" });
  }
}
