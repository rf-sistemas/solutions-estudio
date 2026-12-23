// Função do Supabase "joana-integral" (D1, 21/12/2026) — NÃO IMPLANTADA. Chamada só pelo gatilho imediato (pg_net), com segredo.
// Segredos da função (o Renato define): OPENAI_API_KEY, JOANA_INTEGRAL_SEGREDO (o mesmo guardado no Vault como joana_integral_segredo).
import { createClient } from "npm:@supabase/supabase-js@2.49.1";
import { responder, modeloOpenAI } from "./nucleo.mjs";

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const igual = (a: string, b: string) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };
const sha256hex = async (t: string) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)))].map((x) => x.toString(16).padStart(2, "0")).join("");

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("método", { status: 405 });
  const seg = Deno.env.get("JOANA_INTEGRAL_SEGREDO") ?? "";
  if (!seg || !igual(req.headers.get("x-joana-segredo") ?? "", seg)) return new Response("negado", { status: 401 });
  let m: { protocolo?: string; seq?: number };
  try { m = await req.json(); } catch { return new Response("json", { status: 400 }); }
  if (!/^DEM-\d{8}-[0-9A-Z]{8}$/.test(m.protocolo ?? "") || !Number.isInteger(m.seq)) return new Response("parâmetros", { status: 422 });
  const chave = Deno.env.get("OPENAI_API_KEY");
  if (!chave) return new Response("sem chave da OpenAI configurada", { status: 503 });
  const rpc = async (fn: string, args: Record<string, unknown>) => { const r = await admin.rpc(fn, args); if (r.error) throw new Error(r.error.message); return r.data; };
  // responde 202 na hora e segue em segundo plano (o pg_net não espera o modelo)
  const trabalho = responder({ protocolo: m.protocolo!, seq: m.seq! }, { rpc, modelo: modeloOpenAI(fetch, chave), sha256hex, agora: () => Date.now() })
    .then((r) => console.log(JSON.stringify({ joana_integral: r })));
  // @ts-ignore EdgeRuntime existe no Supabase
  if (typeof EdgeRuntime !== "undefined") EdgeRuntime.waitUntil(trabalho); else await trabalho;
  return new Response(JSON.stringify({ aceito: true }), { status: 202, headers: { "content-type": "application/json" } });
});
