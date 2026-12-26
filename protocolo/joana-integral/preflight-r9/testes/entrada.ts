// LABORATÓRIO: a mesma entrada de uma linha que iria para a Edge (URL crua fixada no commit), com a OpenAI trocada por uma resposta fixa.
// O processo roda com --allow-net=127.0.0.1: nem o modelo real nem o HML são alcançáveis.
const real = globalThis.fetch;
globalThis.fetch = ((u: any, o: any) => {
  const url = String(u?.url ?? u);
  if (!url.startsWith("https://api.openai.com/")) return real(u, o);
  const p = JSON.parse(o.body); console.log(JSON.stringify({ modelo_simulado: true, ferramentas: (p.tools || []).map((t: any) => t.name) }));
  const ev = [{ type: "response.output_text.delta", delta: Deno.env.get("LAB_RESPOSTA") }, { type: "response.completed", response: { usage: { input_tokens: 10, output_tokens: 5 } } }];
  return Promise.resolve(new Response(ev.map((e) => `data: ${JSON.stringify(e)}\n\n`).join(""), { headers: { "content-type": "text/event-stream" } }));
}) as typeof fetch;
await import(Deno.env.get("LAB_ENTRADA")!);
