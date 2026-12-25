// D4 · LABORATÓRIO: sobe a pts-hml montada, sem mudá-la. Só troca a rede: o que sairia para GitHub, passkey ou site vai ao servidor fictício do teste.
// deno-lint-ignore-file no-explicit-any
const real = globalThis.fetch, L = Deno.env.get("LAB_REDE")!, get = Deno.env.get.bind(Deno.env), serve = Deno.serve.bind(Deno) as any;
let credencial: string | undefined;
globalThis.fetch = (async (u: any, o: any = {}) => {
  const url = String(u?.url ?? u); if (new URL(url).hostname === "127.0.0.1") return await real(u, o);
  const r = await real(L + "/saida", { method: "POST", signal: o.signal, body: JSON.stringify({ url, method: o.method ?? "GET", headers: Object.fromEntries(new Headers(o.headers)) }) });
  if (r.headers.get("x-lab-queda")) throw new TypeError("sem rede"); return r;
}) as typeof fetch;
Deno.env.get = (k: string) => k === "D4_GITHUB_LEITURA" ? credencial : get(k);
(Deno as any).serve = (f: any) => serve({ hostname: "127.0.0.1", port: Number(get("LAB_PORTA")), onListen: () => {} }, (q: Request) => { credencial = q.headers.get("x-lab-credencial") ?? undefined; return f(q); });
await import(get("LAB_INDEX")!);
