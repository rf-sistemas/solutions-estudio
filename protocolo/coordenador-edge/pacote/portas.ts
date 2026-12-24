// D1 · as quatro portas que o coordenador do D4 pede (rpc, assinar, disparar, conferirPasskey), com o que JÁ existe na plataforma:
// banco pelo PostgREST, chave e delegação da Joana, /fire e custódia de supabase/functions/pts-hml (código do main, sem mudança).
// Nenhum segredo novo. Falta de segredo, chave, delegação ou canal = recusa; nunca um valor padrão que libere.
// deno-lint-ignore-file no-explicit-any
import { acionar, contexto, K } from "./supabase/functions/pts-hml/central.ts";
import { ligarRegistro } from "./supabase/functions/pts-hml/custodia.ts";
import { grava, PARADA } from "./guarda.ts";

const FUNCOES = ["pts_d1_coordenador", "pts_d1_continuacao", "pts_d4_coordenacao", "pts_d4_acionamento", "pts_central", "pts_central_janela"];
const segredo = (n: string) => { const v = Deno.env.get(n); if (!v) throw new Error("falta o segredo " + n); return v; };
const iso = (d: Date) => d.toISOString().replace(/\.\d+Z$/, "Z");

export function portas() {
  const base = segredo("SUPABASE_URL").replace(/\/+$/, ""), servico = segredo("SUPABASE_SERVICE_ROLE_KEY"), chave = segredo("JOANA_ORD_CHAVE"), chaveId = Deno.env.get("JOANA_ORD_CHAVE_ID") || "j1";

  const chamar = async (fn: string, op: string, p: unknown) => {
    const r = await fetch(`${base}/rest/v1/rpc/${fn}`, { method: "POST", signal: AbortSignal.timeout(30_000),
      headers: { apikey: servico, Authorization: "Bearer " + servico, "Content-Type": "application/json" }, body: JSON.stringify({ op, p }) });
    const t = await r.text(); let d: any; try { d = JSON.parse(t); } catch { throw new Error(`${fn}/${op}: resposta ilegível do banco (${r.status})`); }
    if (!r.ok) throw new Error(String(d?.message ?? `${fn}/${op}: banco respondeu ${r.status}`));
    return d;
  };
  const rpc = async (fn: string, op: string, p: unknown = {}) => {
    if (!FUNCOES.includes(fn)) throw new Error("função fora da lista do coordenador: " + fn);
    if (grava(fn, op, p) && (await chamar("pts_d1_coordenador", "ligado", {})).ligado !== true) throw new Error(PARADA);   // E-2: desligado no meio da rodada, nada mais é gravado nem acionado
    return await chamar(fn, op, p);
  };

  // a chave do Renato vale só se for a última que o registro aceitou. Aceitar chave nova é da pts-hml: aqui só se lê
  ligarRegistro(async () => { const d = await chamar("pts_custodia_chave", "ler", {}); return d?.impressao ? d : null; },
    () => Promise.reject(new Error("CUSTÓDIA: a chave do GitHub ainda não foi aceita pelo registro")));

  return {
    rpc,
    async conferirPasskey(corpo: string, assinatura: any): Promise<string | null> { return await K.conferirPasskey((await contexto()).passkey, corpo, assinatura); },
    /** assina com a chave da Joana e confere como a Central faria, com a delegação vigente do Renato. Recusa = a ordem nem chega ao banco */
    async assinar(campos: Record<string, string>, validadeH = 6) {
      const t = new Date(), ord: any = { versao: "ORD/1", ordem_id: K.novoIdOrdem(t), emissor: "joana", chave_id: chaveId, ...campos, emitida_em: iso(t), expira_em: iso(new Date(t.getTime() + validadeH * 36e5)) };
      const assinatura = await K.assinarEd25519(ord, chave), c: any = await K.conferirOrdem(ord, assinatura, await contexto() as any);
      if (!c.ok) throw new Error("ordem recusada antes da Central: " + c.motivo);
      return { ord, assinatura };
    },
    /** só o /fire. A liberação (acionar_checar) e o registro do resultado são do despachante; por isso acionar() recebe aqui respostas locais */
    async disparar(agente: string, codigo: string) {
      const url = Deno.env.get("CENTRAL_FIRE_URL_" + agente.toUpperCase().replace(/[^A-Z0-9]/g, "_")) ?? "", tipo = url.startsWith("https://api.github.com/") ? "github_dispatch" : "claude_code_api";
      let r = { status: 0, resposta: "" };
      await acionar((op: string, p: any) => { if (op === "acionamento_resultado") r = { status: p.status_http, resposta: p.resposta }; return Promise.resolve({ acionar: true, agente, codigo, tipo, acionamento: 0 }); }, 0);
      return r;
    },
  };
}
