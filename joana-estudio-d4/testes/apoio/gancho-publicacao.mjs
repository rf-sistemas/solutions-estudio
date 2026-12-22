// D4 · S20-6 — ganchos de LABORATÓRIO: o supabase-js vira o duplo sobre o Postgres descartável e, SÓ na memória do teste, a chave fixada do
// Renato vira a passkey fictícia. O index.ts e as guardas carregados são os do ramo, sem outra alteração.
import { registerHooks } from "node:module"; import { CHAVE_TESTE } from "./assinar.mjs";
export const CRED = "Y3JlZC10ZXN0ZS1kNA";   // base64url canônico, como o do navegador
const REAL = ["7snGCe6P8cPbYnuiviSw2A", "MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEVbk_OpACdhJXIQzouVWaxj91n6sv6xVNcGsRsH-LtnC-RfrtFrwU-2X6xumz-li_F6RRRCVIsJRWxCsIs1kkVQ"];
registerHooks({
  resolve: (s, c, n) => s.startsWith("https://esm.sh/@supabase/supabase-js") ? { url: new URL("./supabase-pg.mjs", import.meta.url).href, shortCircuit: true } : n(s, c),
  load(u, c, n) { const r = n(u, c); if (!u.endsWith("/motor/guarda-motor.ts")) return r;
    const s = String(r.source); if (REAL.some((x) => s.split(x).length !== 2)) throw new Error("chave fixada não encontrada na guarda");
    return { ...r, source: s.replace(REAL[0], CRED).replace(REAL[1], CHAVE_TESTE.spki) }; } });
