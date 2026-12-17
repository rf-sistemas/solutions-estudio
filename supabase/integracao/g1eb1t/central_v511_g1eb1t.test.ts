// G-3 (parecer D3, 17/12): a porta da janela no TS da v5.11 — rode: deno test supabase/integracao/g1eb1t/central_v511_g1eb1t.test.ts
// Usa a central_v511.ts DESTA pasta (6ed7b24 + central_v511.patch). Contraprova: CENTRAL=original roda contra a peça sem o patch.
import { ok as assert, deepStrictEqual as assertEquals } from "node:assert";
const alvo = Deno.env.get("CENTRAL") === "original" ? Deno.env.get("ORIGINAL_TS")! : "./central_v511.ts";
const { acionarV511, cicloV511 } = await import(alvo);

const env = (_: string) => undefined;   // sem segredos: nenhum /fire sai
const fetch = () => { throw new Error("/fire não deveria sair"); };
function rpcCom(respostas: Record<string, (p: any) => any>) {
  const chamadas: string[] = [];
  return { chamadas, rpc: async (op: string, p: any) => { chamadas.push(op); const f = respostas[op]; if (!f) throw new Error("op inesperada " + op); return f(p); } };
}

Deno.test("G3-1 avaliar recusa → não chama acionar_checar", async () => {
  const { rpc, chamadas } = rpcCom({ acionar_checar: () => ({ acionar: true }) });
  const r = await acionarV511(rpc, 7, {}, { env, fetch, avaliar: async () => ({ pode: false, motivo: "teto_24h", impedida: true }) } as any);
  assertEquals(r.acionado, false); assertEquals(r.motivo, "teto_24h"); assertEquals(chamadas.length, 0);
});
Deno.test("G3-2 recusa do gatilho ('central: …') vira não acionou, sem exceção", async () => {
  const { rpc } = rpcCom({ acionar_checar: () => { throw new Error("central: acionamento de dev1-claude recusado (janela): quantidade autorizada na janela já usada (2 de 2)"); } });
  const r = await acionarV511(rpc, 7, {}, { env, fetch });
  assertEquals(r.acionado, false); assert(String(r.motivo).startsWith("central: ")); assertEquals(r.recusa_banco, true);
});
Deno.test("G3-3 outro erro do banco continua subindo (não é engolido)", async () => {
  const { rpc } = rpcCom({ acionar_checar: () => { throw new Error("connection reset"); } });
  let caiu = false; try { await acionarV511(rpc, 7, {}, { env, fetch }); } catch { caiu = true; }
  assert(caiu);
});
Deno.test("G3-4 avaliar libera → segue o caminho de sempre (acionar_checar decide)", async () => {
  const { rpc, chamadas } = rpcCom({ acionar_checar: () => ({ acionar: false, motivo: "aguardando intervalo" }) });
  const r = await acionarV511(rpc, 7, {}, { env, fetch, avaliar: async () => ({ pode: true }) } as any);
  assertEquals(r.motivo, "aguardando intervalo"); assertEquals(chamadas, ["acionar_checar"]);
});
Deno.test("G3-5 ciclo: erro numa ordem não derruba as outras", async () => {
  const { rpc } = rpcCom({ ciclo: () => ({ ok: true }), reacionar_lista: () => [{ id: 1, ordem_id: "ORD-A" }, { id: 2, ordem_id: "ORD-B" }] });
  const acionadas: number[] = [];
  const r = await cicloV511(rpc, async () => ({ ok: true }),
    async (id: number) => { if (id === 1) throw new Error("falha inesperada na ordem A"); acionadas.push(id); return { acionado: true }; },
    async () => ({}), async () => ({}));
  assertEquals(acionadas, [2]); assertEquals(r.reacionadas.length, 2); assert(String(r.reacionadas[0].erro).includes("ordem A"));
});
