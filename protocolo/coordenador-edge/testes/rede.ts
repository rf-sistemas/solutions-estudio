// Só do teste: sobe o index.ts do pacote sem tocar nele. Porta local livre e o endereço das rotinas (api.anthropic.com) levado a 127.0.0.1.
// O processo roda com --allow-net=127.0.0.1: qualquer outra saída de rede é negada pelo Deno.
// deno-lint-ignore-file no-explicit-any
const rede = globalThis.fetch, servir = Deno.serve as any, fogo = Deno.env.get("TESTE_FIRE")!;
globalThis.fetch = ((u: any, o: any) => rede(String(u).replace("https://api.anthropic.com", fogo).replace("https://abcdefghijklmnopqrst.supabase.co", fogo), o)) as any;
Object.defineProperty(Deno, "serve", { configurable: true, value: (h: any) => servir({ hostname: "127.0.0.1", port: 0, onListen: (a: any) => console.log("PORTA " + a.port) }, h) });
(globalThis as any).EdgeRuntime = { waitUntil: (p: Promise<unknown>) => p.then(() => console.log("RODADA FIM")) };
await import(Deno.env.get("TESTE_PACOTE")!);
