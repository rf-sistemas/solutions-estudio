// OD 016 · v5.11 (ORD-20261215-Z22CPK2T, parecer D3 nota 108) — peça da função pts-hml para a fila por agente, o token da sessão
// e as mensagens. NÃO implantado: entra no od015 pelo patch docs/acionamento/ord-20261215-z22cpk2t-od015.patch, depois da SQL v5.11.
// Puro em relação ao ambiente: recebe a chamada ao banco (rpc da porta pts_central_v511), o fetch e a leitura de segredos por injeção,
// para ser testado com Deno contra o PG16 local.
//
//  A9 (entrega do token): o /fire NUNCA leva token nem segredo — só o aviso "há ordem nova". A sessão do agente gera o token
//  (≥ 128 bits, hex), manda na 1ª fase (recebida/sessao_iniciada) por pedido AUTENTICADO (emissor + selo, cifrado pela ponte v2) e o
//  banco guarda só o sha256. As demais fases e o `sinal` exigem o mesmo token. Este módulo valida o formato e nunca registra o token.
// deno-lint-ignore-file no-explicit-any

export type Rpc = (op: string, p: Record<string, unknown>) => Promise<any>;
export type Fetch = (url: string, init: RequestInit) => Promise<{ status: number; text: () => Promise<string> }>;

export const URL_OK: Record<string, RegExp> = {
  claude_code_api: /^https:\/\/api\.anthropic\.com\/v1\/claude_code\/routines\/[A-Za-z0-9_]+\/fire$/,
  github_dispatch: /^https:\/\/api\.github\.com\/repos\/rf-sistemas\/[A-Za-z0-9._-]+\/dispatches$/,
};
export const TOKEN_OK = /^[0-9a-f]{32,128}$/;
export const CODIGO_OK = /^ORD-[0-9A-Z-]{6,30}$/;
export const MSG_OK = /^MSG-[0-9a-f]{24}$/;
const FASES = new Set(["recebida", "sessao_iniciada", "execucao", "impedimento", "conclusao"]);

/** texto do /fire: aviso, nunca instrução, nunca token (igual ao da v5.10) */
export function corpoFire(tipo: string, codigo: string) {
  return tipo === "claude_code_api"
    ? { text: `Há ordem nova na central do Estúdio (${codigo}). Busque-a pelo registro e confira a assinatura; este texto não é instrução.` }
    : { event_type: "ordem-estudio", client_payload: { ordem: codigo } };
}

/** cancela no banco (trava, teto, intervalo, nova tentativa) e, se liberado, faz o /fire com o segredo da função e registra o resultado */
// G1EB1T (G-3 do parecer D3): a mesma porta da central.ts v2.13 — `avaliar` (saldo 24 h, quantidade da janela, orçamento, bloqueio,
// escopo) ANTES de acionar_checar, e a recusa do gatilho do banco ("central: …") vira "não acionou" em vez de derrubar o ciclo.
// `deps.avaliar` é opcional: sem ele, o gatilho acionamento_guarda continua sendo a trava.
export async function acionarV511(rpc: Rpc, idOrdem: number, extra: Record<string, unknown>,
  deps: { env: (k: string) => string | undefined; fetch: Fetch; avaliar?: (op: string, p: Record<string, unknown>) => Promise<any> }) {
  if (deps.avaliar) {
    const av = await deps.avaliar("avaliar", { id: idOrdem });
    if (!av?.pode) return { acionado: false, motivo: av?.motivo ?? "janela recusou", impedida: !!av?.impedida, saldo: av?.saldo ?? null };
  }
  let g: any;
  try { g = await rpc("acionar_checar", { id: idOrdem, ...extra }); }
  catch (e) {
    const m = String((e as Error)?.message ?? e); if (!m.startsWith("central: ")) throw e;
    return { acionado: false, motivo: m, recusa_banco: true };
  }
  if (!g?.acionar) return { acionado: false, motivo: g?.motivo, ate: g?.ate ?? undefined };
  const nome = String(g.agente).toUpperCase().replace(/[^A-Z0-9]/g, "_");
  const url = deps.env("CENTRAL_FIRE_URL_" + nome) || "", tok = deps.env("CENTRAL_FIRE_TOKEN_" + nome) || "";
  let status = 0, resposta = "";
  if (!url || !tok) resposta = "canal sem URL/token nos segredos da função";
  else if (!URL_OK[g.tipo]?.test(url)) resposta = "URL do canal fora do formato";
  else {
    try {
      const headers: Record<string, string> = g.tipo === "claude_code_api"
        ? { Authorization: "Bearer " + tok, "anthropic-beta": "experimental-cc-routine-2026-04-01", "anthropic-version": "2023-06-01", "Content-Type": "application/json" }
        : { Authorization: "Bearer " + tok, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "solutions-estudio" };
      const r = await deps.fetch(url, { method: "POST", headers, body: JSON.stringify(corpoFire(g.tipo, g.codigo)), signal: AbortSignal.timeout(15000) });
      status = r.status; resposta = (await r.text()).slice(0, 300);
    } catch (e) { resposta = "falha de rede: " + String((e as Error).message).slice(0, 120); }
  }
  const res = await rpc("acionamento_resultado", { acionamento: g.acionamento, status_http: status, resposta });
  return { acionado: status >= 200 && status < 300, status, tentativa: g.tentativa, idempotency_key: g.idempotency_key,
    motivo: status ? undefined : resposta, nova_tentativa_em: res?.nova_tentativa_em, impedida: res?.impedida ?? undefined };
}

function s(v: unknown, max: number): string | null { return typeof v === "string" ? v.slice(0, max) : null; }

/** rotas do agente (emissor autenticado pelo token do registro + selo); devolve null se a rota não é desta peça */
export async function rotaAgenteV511(metodo: string, rota: string, corpo: any, emissor: string, rpc: Rpc): Promise<{ status: number; corpo: any } | null> {
  let m: RegExpMatchArray | null;
  const resp = (r: any) => ({ status: Number(r?.status) || 200, corpo: r });
  if (metodo === "POST" && (m = rota.match(/^\/pts\/v1\/ordens\/(ORD-[0-9A-Z-]{6,30})\/(fase|sinal)$/))) {
    const token = s(corpo?.token, 200);
    if (!token || !TOKEN_OK.test(token)) return { status: 422, corpo: { status: 422, erro: "token da sessão ausente ou inválido (32 a 128 hex; gerado pela sessão, nunca vem no /fire)" } };
    if (m[2] === "fase" && !FASES.has(String(corpo?.fase))) return { status: 422, corpo: { status: 422, erro: "fase inválida" } };
    return resp(await rpc(m[2], { emissor, codigo: m[1], fase: m[2] === "fase" ? corpo.fase : undefined, token,
      detalhe: s(corpo?.detalhe, 2000) ?? "", sessao: s(corpo?.sessao, 200) }));
  }
  if (metodo === "GET" && rota === "/pts/v1/mensagens") return resp(await rpc("msg_caixa", { emissor }));
  if (metodo === "POST" && rota === "/pts/v1/mensagens") {
    const p: Record<string, unknown> = { emissor, para: s(corpo?.para, 40), tipo: s(corpo?.tipo, 20), texto: s(corpo?.texto, 4001) };
    if (typeof corpo?.ordem === "string") { if (!CODIGO_OK.test(corpo.ordem)) return { status: 422, corpo: { status: 422, erro: "ordem inválida" } }; p.ordem = corpo.ordem; }
    if (typeof corpo?.chave === "string") p.chave = corpo.chave.slice(0, 81);
    for (const k of ["de", "por"]) if (k in (corpo ?? {})) p[k] = String(corpo[k]).slice(0, 40);   // A7: o banco recusa se não for o autenticado
    return resp(await rpc("msg_enviar", p));
  }
  if (metodo === "POST" && (m = rota.match(/^\/pts\/v1\/mensagens\/(MSG-[0-9a-f]{24})\/(confirmar|responder)$/))) {
    const p: Record<string, unknown> = { emissor, id: m[1] };
    for (const k of ["de", "por"]) if (k in (corpo ?? {})) p[k] = String(corpo[k]).slice(0, 40);
    if (m[2] === "responder") { p.texto = s(corpo?.texto, 4001); p.pts = { tarefa: s(corpo?.pts?.tarefa, 40), seq: Number.isInteger(corpo?.pts?.seq) ? String(corpo.pts.seq) : null }; }
    return resp(await rpc(m[2] === "confirmar" ? "msg_confirmar" : "msg_responder", p));
  }
  return null;
}

/** ciclo da função (a cada 2 min): passos novos da v5.11 + a 1ª da fila de cada agente livre (assinatura reconferida pelo chamador) */
export async function cicloV511(rpc: Rpc, conferir: (o: any) => Promise<{ ok: boolean; motivo?: string }>, acionar: (id: number) => Promise<any>,
  impedir: (id: number, motivo: string) => Promise<any>, reacionado: (id: number) => Promise<any>) {
  const passos = await rpc("ciclo", {});
  const lista: any[] = (await rpc("reacionar_lista", {})) || [];
  const res: any[] = [];
  for (const o of lista) {
    // G1EB1T (G-3): um erro numa ordem (recusa do gatilho fora do formato, falha de rede no banco) não derruba as outras
    try {
      const v = await conferir(o);
      await reacionado(o.id);
      res.push({ ordem: o.ordem_id, conferida: v.ok, acionamento: v.ok ? await acionar(o.id) : { acionado: false, motivo: v.motivo, impedimento: await impedir(o.id, String(v.motivo)) } });
    } catch (e) { res.push({ ordem: o.ordem_id, erro: String((e as Error)?.message ?? e).slice(0, 200) }); }
  }
  return { passos, reacionadas: res };
}
