// D8 · avisos-vigia-tablet, borda (LABORATÓRIO, não implantada). Implantar com verify_jwt desligado: só o token de uso de cada envio abre algo.
// Segredos da função: VAPID_PUBLICA e VAPID_PRIVADA (gerar-chaves.mjs). Não usa nem altera nenhuma função existente.
import { createClient } from "npm:@supabase/supabase-js@2.49.4";
import { despachar, type Deps } from "./nucleo.ts";
const env = (n: string) => Deno.env.get(n) ?? "";
const admin = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { "Content-Type": "application/json" } });
const deps: Deps = {
  rpc: async (op, p) => { const { data, error } = await admin.rpc("avisos_vigia_borda", { op, p }); if (error) throw new Error(error.message); return data; },
  buscar: (url, init) => fetch(url, init), agora: () => Date.now(),
  chaves: { publica: env("VAPID_PUBLICA"), privada: env("VAPID_PRIVADA"), contato: "https://rf-sistemas.github.io/solutions-estudio/" },
};
Deno.serve(async (req) => {
  const u = new URL(req.url);
  if (req.method === "GET" && u.searchParams.get("saude") === "1") return json({ ok: true, servidor: "avisos-vigia-tablet v0.1", chaves: !!deps.chaves.publica && !!deps.chaves.privada });
  if (req.method !== "POST" || !u.pathname.endsWith("/despachar")) return json({ erro: "não encontrado" }, 404);
  const b = await req.json().catch(() => ({}));
  try { const r = await despachar(b?.envio, b?.token, deps); return json(r, r.status); } catch { return json({ status: 500 }, 500); }
});
