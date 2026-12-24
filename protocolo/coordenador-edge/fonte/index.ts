// D1 · coordenador do D4 como Edge Function (ORD-20261224-62JH7Y5P e A8VZH7ZB). A regra está em continuar.mjs e coordenador.mjs.
//   POST /joana-coordenador            campainha do banco: atende os eventos novos (atender)
//   POST /joana-coordenador/agenda     recuperação agendada: a mesma rodada, a mesma vez exclusiva (continuar com agenda: true)
//   POST /joana-coordenador/preflight  confere a instalação, sem gravar nem acionar
// O corpo do pedido nunca é lido e a resposta só traz contagens. Agenda e preflight só andam com ficha pedida no banco (uma por pedido): de
// fora, chamar custa uma leitura. Com d4_acionamento desligado nada roda, só o preflight.
// deno-lint-ignore-file no-explicit-any
import { atender, continuar } from "./protocolo/continuacao-eventos/nucleo/continuar.mjs";
import { registroReal } from "./acionamento-d4/nucleo/pecas.mjs";
import { portas } from "./portas.ts";
import { registroVigente } from "./guarda.ts";
import { preflight } from "./preflight.ts";

const resposta = (o: unknown, status = 200) => Response.json(o, { status, headers: { "Cache-Control": "no-store" } });

export async function tratar(req: Request): Promise<Response> {
  if (req.method !== "POST") return new Response(null, { status: 405, headers: { Allow: "POST" } });
  const rota = new URL(req.url).pathname.replace(/\/+$/, "").match(/\/(agenda|preflight)$/)?.[1] ?? "campainha";
  try {
    const p = portas(), e: any = await p.rpc("pts_d1_coordenador", "entrar", { rota });   // segredo faltando = recusa aqui, antes de qualquer leitura
    if (rota === "preflight") {
      if (e.vez !== true) return resposta({ executou: false });
      const falhas = await preflight(p, registroReal);
      for (const f of falhas) console.error("preflight: " + f);
      return resposta({ executou: true, pronto: falhas.length === 0 });
    }
    if (e.ligado !== true || e.vez !== true) return resposta({ executou: false, tratados: 0 });
    const v = registroVigente(registroReal, e.politica_d3), opc = { registro: v.registro };
    if (v.d3.startsWith("recusado")) console.error("coordenador: D3 segue bloqueado, " + v.d3);
    if (rota === "campainha") return await atender(req, p, opc);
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
