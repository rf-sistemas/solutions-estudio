// SÓ LABORATÓRIO (deno --preload): o /fire vai para o servidor falso local e qualquer outro endereço é recusado. Nada sai da máquina.
const F = globalThis.fetch, SB = Deno.env.get("SUPABASE_URL")!;
globalThis.fetch = (u: any, o?: any) => { const s = String(u?.url ?? u); if (s.startsWith("https://api.anthropic.com/")) return F(SB + "/fire", o); if (!s.startsWith("http://127.0.0.1:")) throw new Error("rede proibida no laboratório: " + s); return F(u, o); };
