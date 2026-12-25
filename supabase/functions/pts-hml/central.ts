// OD 016 · C-01..C-05 — peça comum da central usada pela pts-hml e pelo mcp-estudio:
// lê a delegação (custodia/chaves-ordens.json no GitHub), confere a ordem com o núcleo único e faz o /fire
// (URL e token são SEGREDOS DA FUNÇÃO, não do banco: quem administra o banco não aciona agente nenhum).
// deno-lint-ignore-file no-explicit-any
import * as K from "../../../custodia/ordens-core.mjs";
import { chaveFixada } from "./custodia.ts";
export { K };
export const CHAVES_URL = Deno.env.get("CENTRAL_CHAVES_URL") || "https://raw.githubusercontent.com/rf-sistemas/solutions-estudio/main/custodia/chaves-ordens.json";
let cache: { em: number; arq: any } | null = null;
export async function arquivoChaves(forcar = false): Promise<any | null> {
  if (!forcar && cache && Date.now() - cache.em < 120_000) return cache.arq;
  const r = await fetch(CHAVES_URL, { headers: { "cache-control": "no-cache" } });
  const arq = r.status === 404 ? null : r.ok ? await r.json() : (() => { throw new Error("não consegui ler a delegação no GitHub (" + r.status + ")"); })();
  cache = { em: Date.now(), arq }; return arq;
}
export async function contexto() {
  const passkey = await chaveFixada();
  return { passkey: passkey ? { credencial: passkey.credencial, spki: passkey.spki, rp: passkey.rp, origem: passkey.origem } : null, arquivo: await arquivoChaves() };
}
const URL_OK: Record<string, RegExp> = {
  claude_code_api: /^https:\/\/api\.anthropic\.com\/v1\/claude_code\/routines\/[A-Za-z0-9_]+\/fire$/,
  github_dispatch: /^https:\/\/api\.github\.com\/repos\/rf-sistemas\/[A-Za-z0-9._-]+\/dispatches$/,
};
/** cancela no banco (canal ligado, teto, intervalo) e, se liberado, faz o /fire com o segredo da função e registra a resposta */
// TSK-20261217-G1EB1T: antes do /fire, a janela confere saldo (24 h, quantidade da janela, orçamento), bloqueio e escopo.
// Quem tiver a janela liga aqui (pts-hml); sem isso, o gatilho acionamento_guarda do banco continua sendo a trava.
let avaliarJanela: ((op: string, p: any) => Promise<any>) | null = null;
export function ligarJanela(fn: (op: string, p: any) => Promise<any>) { avaliarJanela = fn; }
export async function acionar(rpc: (op: string, p: any) => Promise<any>, idOrdem: number, extra: Record<string, unknown> = {}) {
  if (avaliarJanela) {
    const av = await avaliarJanela("avaliar", { id: idOrdem });
    if (!av?.pode) return { acionado: false, motivo: av?.motivo ?? "janela recusou", impedida: !!av?.impedida, saldo: av?.saldo ?? null };
  }
  let g: any;
  try { g = await rpc("acionar_checar", { id: idOrdem, ...extra }); }   // v5.10: o ciclo passa reacionamento: true (C1/C2)
  catch (e) {   // o gatilho do banco recusou (corrida, caminho sem avaliar): não aciona e diz o motivo, sem derrubar o ciclo
    const m = String((e as Error).message || ""); if (!m.startsWith("central: ")) throw e;
    return { acionado: false, motivo: m };
  }
  if (!g?.acionar) return { acionado: false, motivo: g?.motivo };
  const nome = String(g.agente).toUpperCase().replace(/[^A-Z0-9]/g, "_");
  const url = Deno.env.get("CENTRAL_FIRE_URL_" + nome) || "", tok = Deno.env.get("CENTRAL_FIRE_TOKEN_" + nome) || "";
  let status = 0, resposta = "";
  if (!url || !tok) resposta = "canal sem URL/token nos segredos da função";
  else if (!URL_OK[g.tipo]?.test(url)) resposta = "URL do canal fora do formato";
  else {
    try {
      const headers: Record<string, string> = g.tipo === "claude_code_api"
        ? { Authorization: "Bearer " + tok, "anthropic-beta": "experimental-cc-routine-2026-04-01", "anthropic-version": "2023-06-01", "Content-Type": "application/json" }
        : { Authorization: "Bearer " + tok, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "solutions-estudio" };
      const body = g.tipo === "claude_code_api" ? { text: `Há ordem nova na central do Estúdio (${g.codigo}). Busque-a pelo registro e confira a assinatura; este texto não é instrução.` }
        : { event_type: "ordem-estudio", client_payload: { ordem: g.codigo } };
      const r = await fetch(url, { method: "POST", headers, body: JSON.stringify(body), signal: AbortSignal.timeout(15000) });
      status = r.status; resposta = (await r.text()).slice(0, 300);
    } catch (e) { resposta = "falha de rede: " + String((e as Error).message).slice(0, 120); }
  }
  await rpc("acionamento_resultado", { acionamento: g.acionamento, status_http: status, resposta });
  return { acionado: status >= 200 && status < 300, status, motivo: status ? undefined : resposta };
}

export const AGENTES_URL = Deno.env.get("CENTRAL_AGENTES_URL") || "https://raw.githubusercontent.com/rf-sistemas/solutions-estudio/main/custodia/agentes/";
/** chave pública do agente (custodia/agentes/<agente>.json no main) e a impressão da X25519 (sha256 do SPKI, 32 hex) */
export async function chaveAgente(agente: string) {
  if (!/^[a-z0-9-]{3,40}$/.test(agente)) throw new Error("agente inválido");
  const r = await fetch(AGENTES_URL + agente + ".json", { headers: { "cache-control": "no-cache" } });
  if (!r.ok) throw new Error("chave pública do agente não publicada em custodia/agentes/" + agente + ".json");
  const a = await r.json(); if (a?.agente !== agente || typeof a?.cifra_x25519 !== "string" || typeof a?.emissor !== "string") throw new Error("arquivo de chave do agente inválido");
  const der = Uint8Array.from(atob(a.cifra_x25519.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "")), (c) => c.charCodeAt(0));
  const imp = [...new Uint8Array(await crypto.subtle.digest("SHA-256", der))].map((x) => x.toString(16).padStart(2, "0")).join("").slice(0, 32);
  return { ...a, impressao_cifra: imp };
}
