// Só do teste: sobe o index.ts da pts-hml sem tocar nele, numa porta local livre. O processo só tem rede em 127.0.0.1.
// deno-lint-ignore-file no-explicit-any
const servir = Deno.serve as any;
Object.defineProperty(Deno, "serve", { configurable: true, value: (h: any) => servir({ hostname: "127.0.0.1", port: 0, onListen: (a: any) => console.log("PORTA " + a.port) }, h) });
// o /fire real vai a api.anthropic.com; aqui ele chega ao laboratório, com o mesmo corpo, e nada sai da máquina
const buscar = globalThis.fetch, fogo = Deno.env.get("TESTE_FOGO");
if (fogo) globalThis.fetch = ((u: any, o: any) => buscar(String(u?.url ?? u).replace(/^https:\/\/api\.anthropic\.com\/v1\/claude_code\/routines\//, fogo)
  .replace(/^https:\/\/raw\.githubusercontent\.com\/rf-sistemas\/solutions-estudio\/main\/ponte\//, fogo.replace(/fogo\/$/, "ponte/")), o)) as any;   // e a identidade publicada na ponte, que a prontidão do D4 lê do main
await import(Deno.env.get("TESTE_INDEX")!);
