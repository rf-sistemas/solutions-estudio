// Só do teste: sobe o index.ts REAL da pts-hml, sem tocar nele, numa porta local livre. O processo só tem rede em 127.0.0.1.
// deno-lint-ignore-file no-explicit-any
const servir = Deno.serve as any;
Object.defineProperty(Deno, "serve", { configurable: true, value: (h: any) => servir({ hostname: "127.0.0.1", port: 0, onListen: (a: any) => console.log("PORTA " + a.port) }, h) });
await import(Deno.env.get("TESTE_INDEX")!);
