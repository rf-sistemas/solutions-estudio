// D4 · a proposta de ferramenta do MCP (central_fila + trava de duplicidade) com reg/central/z falsos, sem rede e sem banco.
import { test } from "node:test";
import assert from "node:assert/strict";
import { registrarCentralFila, travaDuplicidade } from "../mcp/central-fila.ts";

const zf = new Proxy(function () {}, { get: () => zf, apply: () => zf });   // z.string().regex().optional() etc.
const h = (n) => new Date(Date.now() + n * 3600e3).toISOString();
const painel = { canais: [{ agente: "dev1-claude", tipo: "claude_code_api", ativo: false }], ordens: [
  { id: 1, codigo: "ORD-A", para: "dev1-claude", tarefa: "TSK-20261220-AAAAAA", tipo: "executar", texto: "x", estado: "pendente", criada_em: h(-3), expira_em: h(-1) },
  { id: 2, codigo: "ORD-B", para: "dev1-claude", tarefa: "TSK-20261220-AAAAAA", tipo: "revisar", texto: "x", estado: "pendente", criada_em: h(-1), expira_em: h(5) },
  { id: 3, codigo: "ORD-C", para: "desenvolvedor-3", tarefa: "TSK-20261220-AAAAAA", tipo: "auditar", texto: "x", estado: "concluida", criada_em: h(-1), expira_em: h(5) } ] };
const chamadas = [];
const central = async (op, p) => { chamadas.push(op); if (op !== "painel") throw new Error("só leitura: " + op); return painel; };

test("M-1 central_fila registra como leitura e devolve a fila real, filtrando agente", async () => {
  const regs = {}; registrarCentralFila((n, d, s, fn, e) => (regs[n] = { fn, e }), central, zf);
  assert.ok(regs.central_fila); assert.equal(regs.central_fila.e, undefined);
  const r = await regs.central_fila.fn({ agente: "dev1-claude" });
  assert.deepEqual(r.fila_real, ["ORD-B"]); assert.deepEqual(r.itens.map((i) => i.categoria), ["vencida", "pendente_valida"]);
});
test("M-2 travaDuplicidade: bloqueia a mesma chave viva, deixa passar vencida, controle e finalidade diferente", async () => {
  await assert.rejects(travaDuplicidade(central, { para: "dev1-claude", tarefa: "TSK-20261220-AAAAAA", tipo: "revisar", texto: "y" }), /NÃO EMITIR: ORD-B/);
  assert.equal((await travaDuplicidade(central, { para: "dev1-claude", tarefa: "TSK-20261220-AAAAAA", tipo: "executar", texto: "y" })).duplicaria, false);
  assert.equal((await travaDuplicidade(central, { para: "dev1-claude", tarefa: "TSK-20261220-AAAAAA", tipo: "revisar", texto: "[finalidade: correcao-1] y" })).duplicaria, false);
  assert.equal(await travaDuplicidade(central, { classe: "reabrir", para: undefined }), null);
  assert.ok(chamadas.every((c) => c === "painel"));
});
