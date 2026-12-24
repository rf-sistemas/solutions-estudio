// D1 · coordenador do D4 como Edge Function (ORD-20261224-62JH7Y5P). SÓ EMPACOTAMENTO: a regra está em continuar.mjs e coordenador.mjs.
//   POST /joana-coordenador         campainha do banco: atende os eventos novos (atender)
//   POST /joana-coordenador/agenda  recuperação agendada: a mesma rodada, a mesma vez exclusiva (continuar com agenda: true)
// O corpo do pedido nunca é lido e a resposta só traz contagens. Quem chama não escolhe nada: chamar à toa não autoriza nem cria ordem.
// deno-lint-ignore-file no-explicit-any
import { atender, continuar } from "./protocolo/continuacao-eventos/nucleo/continuar.mjs";
import { registroReal } from "./acionamento-d4/nucleo/pecas.mjs";
import { portas } from "./portas.ts";

const resposta = (o: unknown, status = 200) => Response.json(o, { status, headers: { "Cache-Control": "no-store" } });

export async function tratar(req: Request): Promise<Response> {
  if (req.method !== "POST") return new Response(null, { status: 405, headers: { Allow: "POST" } });
  const agenda = new URL(req.url).pathname.replace(/\/+$/, "").endsWith("/agenda");
  try {
    const p = portas(), opc = { registro: registroReal };   // segredo faltando = recusa aqui, antes de qualquer leitura
    if (!agenda) return await atender(req, p, opc);
    const r: any = await continuar(p, { ...opc, agenda: true });
    if (r.erro) console.error("coordenador: " + r.erro);
    return resposta({ executou: r.executou, tratados: r.tratados?.length ?? 0 }, r.erro ? 500 : 200);
  } catch (e) {   // falha fechada: o motivo vai só para o log da função
    console.error("coordenador indisponível: " + String((e as Error)?.message ?? e).slice(0, 300));
    return resposta({ executou: false, erro: "coordenador indisponível" }, 503);
  }
}

Deno.serve((req) => {
  const r = tratar(req);
  (globalThis as any).EdgeRuntime?.waitUntil?.(r);   // a campainha desiste em 15 s; a rodada já começada termina assim mesmo
  return r;
});
