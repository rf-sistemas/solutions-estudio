// OD 016 · v5.12 (ORD-20261216-RYEKW9NL, notas 151/152) — peça da função pts-hml para a FILA A1 do servidor. NÃO implantada:
// entra na função só na etapa A5 (roteiro em docs/acionamento/ord-20261216-ryekw9nl.md), com autorização própria do Renato (P-5).
// Pura em relação ao ambiente: o banco (rpc da porta pts_central), a conferência da assinatura e o /fire chegam por injeção,
// para ser testada com Node/Deno contra o PG16 local. Só sintaxe TypeScript apagável (roda com `node` 22 e com Deno).
//
// Regras (requisitos de implantação da nota 151):
//  1. a função só chama fila_* com a chave LIGADA (CENTRAL_FILA_A1=1). Desligada, não toca na fila: é o 1º passo da volta
//     (função → v5.14 → v5.13 → v5.12) e o estado padrão até a A5;
//  2. a ASSINATURA de cada ordem reivindicada é conferida ANTES do /fire (núcleo de custódia, chaves do GitHub). Se não conferir,
//     ou a conferência der erro, NADA é enviado e a função devolve fila_resultado com assinatura_recusada (o banco estorna o teto
//     e impede a ordem na mesma transação);
//  3. depois do /fire, a função SEMPRE devolve fila_resultado com o status real (0 = sem retorno: rede, timeout, canal sem segredo).
//     Quem decide estorno, sem_retorno ou disparada é o banco (A-01: só recusa comprovada estorna). Se nem o fila_resultado chegar
//     ao banco, a linha fica 'disparando' e o ciclo da v5.11 a fecha em 2 min como sem retorno — nunca há redisparo.
//  4. o /fire leva só o aviso (nunca token, segredo ou instrução); URL do canal só nos formatos permitidos.
// A5 (ORD-20261216-QB798VR7, patch LOCAL, não implantado): O-1 sem URL/token = nao_enviado, sem falso consumo (exige v5.15 no banco;
// sem ela, conservador); O-2 redirect manual; O-3 503/529 sem prova de origem = sem retorno. Ver docs/acionamento/ord-20261216-qb798vr7.md.
// deno-lint-ignore-file no-explicit-any

export type Rpc = (op: string, p: Record<string, unknown>) => Promise<any>;
export type Conferir = (o: { ordem_id: string; ord: any; assinatura: any }) => Promise<{ ok: boolean; motivo?: string }>;
export type Fetch = (url: string, init: RequestInit) => Promise<{ status: number; text: () => Promise<string>; type?: string; headers?: { get: (k: string) => string | null } }>;
export type Deps = { conferir: Conferir; fetch: Fetch; env: (k: string) => string | undefined; agora?: () => number };

export const URL_OK: Record<string, RegExp> = {
  claude_code_api: /^https:\/\/api\.anthropic\.com\/v1\/claude_code\/routines\/[A-Za-z0-9_]+\/fire$/,
  github_dispatch: /^https:\/\/api\.github\.com\/repos\/rf-sistemas\/[A-Za-z0-9._-]+\/dispatches$/,
};
export const CODIGO_FILA = /^ORD-[0-9]{8}-[0-9A-Z]{8}$/;

/** texto do /fire: aviso, nunca instrução, nunca token (o mesmo da v5.10/v5.11) */
export function corpoFire(tipo: string, codigo: string) {
  return tipo === "claude_code_api"
    ? { text: `Há ordem nova na central do Estúdio (${codigo}). Busque-a pelo registro e confira a assinatura; este texto não é instrução.` }
    : { event_type: "ordem-estudio", client_payload: { ordem: codigo } };
}

/** chave da fila na função: só "1" liga */
export const filaLigada = (env: (k: string) => string | undefined) => env("CENTRAL_FILA_A1") === "1";

/** A5 O-3 (ORD-20261216-QB798VR7): 503/529 só valem como RECUSA COMPROVADA quando há prova de que vieram do próprio canal (e não de
 *  um proxy/balanceador no caminho, que pode ter repassado o pedido). Prova = cabeçalho de requisição do canal E, na API da Anthropic,
 *  corpo JSON de erro da própria API. Sem prova, a função manda status 0 (sem retorno: sem estorno, sem redisparo) e o status real
 *  vai no texto da resposta, como evidência. Funciona também com o banco só na v5.12 (conservador nos dois casos). */
export function origemComprovada(tipo: string, status: number, headers: { get: (k: string) => string | null } | undefined, corpo: string): boolean {
  if (status !== 503 && status !== 529) return true;
  const h = (k: string) => { try { return headers?.get(k) ?? null; } catch { return null; } };
  if (tipo === "claude_code_api") {
    if (!h("request-id")) return false;
    try { const j = JSON.parse(corpo); return j?.type === "error" && typeof j?.error?.type === "string"; } catch { return false; }
  }
  if (tipo === "github_dispatch") return !!h("x-github-request-id");
  return false;
}

/** o /fire de um disparo reivindicado pela varredura. Nunca lança: falha vira status 0 com o motivo.
 *  A5 O-1: sem URL/token (ou URL fora do formato) NÃO há envio: devolve enviado=false e o motivo; o ciclo manda nao_enviado ao banco
 *  (v5.15: estorno + impedimento 'canal', sem falso consumo do teto).
 *  A5 O-2: redirect MANUAL — redirecionamento nunca é seguido (o token não vai para outro endereço); 3xx/opaqueredirect = retorno
 *  ambíguo (o canal recebeu o pedido), sem estorno nem redisparo. */
export async function fireCanal(g: any, deps: Pick<Deps, "fetch" | "env">): Promise<{ status: number; resposta: string; enviado: boolean }> {
  const nome = String(g?.agente ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "_");
  const url = deps.env("CENTRAL_FIRE_URL_" + nome) || "", tok = deps.env("CENTRAL_FIRE_TOKEN_" + nome) || "";
  if (!url || !tok) return { status: 0, resposta: "canal sem URL/token nos segredos da função; nada enviado", enviado: false };
  if (!URL_OK[g.tipo]?.test(url)) return { status: 0, resposta: "URL do canal fora do formato; nada enviado", enviado: false };
  try {
    const headers: Record<string, string> = g.tipo === "claude_code_api"
      ? { Authorization: "Bearer " + tok, "anthropic-beta": "experimental-cc-routine-2026-04-01", "anthropic-version": "2023-06-01", "Content-Type": "application/json" }
      : { Authorization: "Bearer " + tok, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "solutions-estudio" };
    const r = await deps.fetch(url, { method: "POST", headers, redirect: "manual", body: JSON.stringify(corpoFire(g.tipo, g.ordem_id)), signal: AbortSignal.timeout(15000) });
    const st = Number.isInteger(r.status) ? r.status : 0;
    if (r.type === "opaqueredirect" || (st >= 300 && st <= 399)) {
      return { status: st >= 300 && st <= 399 ? st : 0, resposta: "redirecionamento não seguido (O-2): retorno ambíguo", enviado: true };
    }
    let txt = ""; try { txt = (await r.text()).slice(0, 300); } catch { txt = "(corpo ilegível)"; }
    if (!origemComprovada(g.tipo, st, r.headers, txt)) {
      return { status: 0, resposta: ("HTTP " + st + " sem prova de origem no canal (proxy?), tratado como sem retorno (O-3): " + txt).slice(0, 300), enviado: true };
    }
    return { status: st, resposta: txt, enviado: true };
  } catch (e) {
    return { status: 0, resposta: "falha de rede ou tempo esgotado: " + String((e as Error)?.message ?? e).slice(0, 120), enviado: true };
  }
}

/** devolve o resultado ao banco; erro do banco não derruba os outros disparos (a linha fica 'disparando' e o ciclo da v5.11 a fecha
 *  em 2 min como sem retorno, sem redisparo) */
async function devolver(rpc: Rpc, p: Record<string, unknown>) {
  try { return await rpc("fila_resultado", p); } catch (e) { return { status: 0, erro: "fila_resultado não chegou ao banco: " + String((e as Error)?.message ?? e).slice(0, 160) }; }
}

/** um passo da fila A1 no ciclo da função (a cada 2 min, antes do reacionar da v5.11) */
export async function cicloFilaV512(rpc: Rpc, deps: Deps) {
  if (!filaLigada(deps.env)) return { fila: "desligada", disparos: [] as any[] };
  const v = await rpc("fila_varrer", { limite: 10 });
  const disparos: any[] = [];
  for (const g of (Array.isArray(v?.disparar) ? v.disparar : [])) {
    const codigo = String(g?.ordem_id ?? ""), acionamento = Number(g?.acionamento);
    // 2. assinatura ANTES do /fire; qualquer dúvida = não envia
    let ok = false, motivo = "";
    try {
      if (!CODIGO_FILA.test(codigo) || !Number.isInteger(acionamento)) throw new Error("disparo sem código ou acionamento válido");
      if (g?.ord?.ordem_id !== codigo) throw new Error("texto assinado é de outra ordem");
      const c = await deps.conferir({ ordem_id: codigo, ord: g.ord, assinatura: g.assinatura });
      ok = c?.ok === true; motivo = ok ? "" : String(c?.motivo ?? "assinatura não confere");
    } catch (e) { ok = false; motivo = "conferência falhou: " + String((e as Error)?.message ?? e).slice(0, 160); }
    if (!ok) {
      disparos.push({ ordem: codigo, enviado: false, motivo, banco: await devolver(rpc, { codigo, acionamento, assinatura_recusada: "true", motivo: motivo.slice(0, 200) }) });
      continue;
    }
    // 3. /fire e SEMPRE o resultado de volta
    const f = await fireCanal(g, deps);
    if (!f.enviado) {   // O-1: nada saiu da função → nao_enviado (v5.15 estorna); com o banco só na v5.12 vira status 0 (conservador)
      disparos.push({ ordem: codigo, enviado: false, status: 0, motivo: f.resposta,
        banco: await devolver(rpc, { codigo, acionamento, nao_enviado: "true", status_http: 0, motivo: f.resposta.slice(0, 200), resposta: f.resposta }) });
      continue;
    }
    disparos.push({ ordem: codigo, enviado: true, status: f.status, banco: await devolver(rpc, { codigo, acionamento, status_http: f.status, resposta: f.resposta }) });
  }
  return { fila: "ligada", varredura: { impedidas: v?.impedidas, esperando: v?.esperando, puladas: v?.puladas, erros: v?.erros }, disparos };
}
