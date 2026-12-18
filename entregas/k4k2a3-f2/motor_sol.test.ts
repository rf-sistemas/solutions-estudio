// K4K2A3 · item 4 (C3/P-6): o Motor pago recusa o projeto SOL nos três pontos. Deno, sem rede.
import nodeAssert from "node:assert/strict";
import { motorAceita, FORA_DO_MOTOR } from "../../supabase/functions/estudio-motor/bloqueio_sol.ts";
const fonte = await Deno.readTextFile(new URL("../../supabase/functions/estudio-motor/index.ts", import.meta.url));
Deno.test("M-01 SOL recusado (403), com variações de caixa e espaço; MR e outros seguem; projeto ausente 400", () => {
  for (const p of ["sol", "SOL", " sol ", "Sol"]) nodeAssert.deepStrictEqual([motorAceita(p).ok, (motorAceita(p) as any).status], [false, 403], p);
  nodeAssert.equal(motorAceita("mr").ok, true);
  for (const p of [undefined, null, "", 7]) nodeAssert.equal((motorAceita(p) as any).status, 400);
  nodeAssert.deepStrictEqual([...FORA_DO_MOTOR], ["sol"]);
});
Deno.test("M-02 o Motor chama a trava ANTES da IA no pedido, no trabalho (retomada) e na aprovação (merge)", () => {
  const antes = (trecho: string, guarda: string, depois: string) => { const g = trecho.indexOf(guarda), d = trecho.indexOf(depois); return g > 0 && d > g; };
  const ped = fonte.slice(fonte.indexOf('if (b.acao === "pedido") {'), fonte.indexOf('if (b.acao === "aprovar")'));
  nodeAssert.ok(antes(ped, "if (!ac.ok) return J({ erro: ac.erro }, ac.status)", "CHAVE_IA"), "pedido: trava antes da chave/IA");
  nodeAssert.ok(antes(ped, "if (!ac.ok) return J({ erro: ac.erro }, ac.status)", 'from("pedidos").insert'), "pedido: trava antes de gravar");
  const trab = fonte.slice(fonte.indexOf("async function trabalhar("), fonte.indexOf("async function publicar("));
  nodeAssert.ok(antes(trab, "if (!ac.ok) { await etapa(ped.id", "try {"), "trabalhar: trava antes do try (IA/GitHub)");
  const pub = fonte.slice(fonte.indexOf("async function publicar("), fonte.indexOf("async function abrir("));
  nodeAssert.ok(antes(pub, "if (!ac.ok) throw new Error(ac.erro)", "/merges"), "publicar: trava antes do merge");
  const apr = fonte.slice(fonte.indexOf('if (b.acao === "aprovar")') - 1);
  nodeAssert.ok(antes(apr, "motorAceita(b.projeto)", "await publicar("), "aprovar: trava antes de publicar");
});
