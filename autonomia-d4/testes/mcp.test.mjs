// D4 · a proposta de ferramenta do MCP (central_fila + trava de duplicidade) com reg/central/z falsos, sem rede e sem banco.
import { test } from "node:test";
import assert from "node:assert/strict";
import { registrarCentralFila, registrarProximoPasso, travaDuplicidade } from "../mcp/central-fila.ts";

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
test("M-3 central_proximo_passo lê o histórico INTEIRO da tarefa (H-2): auditar concluído sem parecer legível → decisão; sem a porta → falha fechado", async () => {
  const regs = {}, pedidos = [];
  const historico = async (t) => (pedidos.push(t), { ...painel, historico: { projeto: "sol", repositorios: ["rf-sistemas/solutions-estudio"], tarefa: t, completo: true, total: 3 } });
  registrarProximoPasso((n, d, s, fn, e) => (regs[n] = { fn, e }), central, zf, { historico });
  const r = await regs.central_proximo_passo.fn({ tarefa: "TSK-20261220-AAAAAA" });
  assert.equal(r.acao, "pedir_decisao"); assert.match(r.motivo, /PARECER/); assert.equal(r.referencia, "ORD-C"); assert.equal(regs.central_proximo_passo.e, undefined);
  assert.deepEqual(pedidos, ["TSK-20261220-AAAAAA"]);
  const sem = {}; registrarProximoPasso((n, d, s, fn, e) => (sem[n] = { fn, e }), central, zf);
  assert.equal((await sem.central_proximo_passo.fn({ tarefa: "TSK-20261220-AAAAAA" })).etapa, "historico-incompleto", "o painel de 3 dias não serve para decidir o ciclo");
});
test("M-4 centralComTravas troca emitir (todas as classes) e acionar_checar; ordem_retomar_pendente usa acionar_retomada e recusa o que não é candidato", async () => {
  const { centralComTravas, registrarRetomada } = await import("../mcp/central-fila.ts");
  const ops = []; const c = async (op, p) => (ops.push("c:" + op), {}); const d4 = async (op, p) => (ops.push("d4:" + op + (p?.quem ? ":" + p.quem : "")),
    op === "candidatos_retomada" ? { candidatos: [{ codigo: "ORD-20261220-AAAAAAAA", id: 7, pode_retomar: true }, { codigo: "ORD-20261220-BBBBBBBB", id: 8, pode_retomar: false, motivo: "intervalo" }] } : { acionar: true });
  const t = centralComTravas(c, d4); await t("emitir", {}); await t("emitir", { ord: { classe: "reabrir" } }); await t("acionar_checar", { id: 1 });
  await t("painel", {}); await t("acionamento_resultado", {});
  assert.deepEqual(ops.splice(0), ["d4:emitir_unico", "d4:emitir_unico", "d4:acionar_seguro", "c:painel", "c:acionamento_resultado"], "H-3: toda emissão e o acionamento logo após passam pelas travas");
  const regs = {}; let usado = null;
  registrarRetomada((n, d, s, fn, e) => (regs[n] = { fn, e }), c, d4, zf, async (rpc, id) => { usado = id; return rpc("acionar_checar", { id }); });
  assert.equal(regs.ordem_retomar_pendente.e, true); assert.equal(regs.central_retomaveis.e, undefined);
  assert.deepEqual(await regs.ordem_retomar_pendente.fn({ codigo: "ORD-20261220-AAAAAAAA" }), { acionar: true }); assert.equal(usado, 7);
  assert.ok(ops.includes("d4:acionar_retomada:joana"));
  await assert.rejects(regs.ordem_retomar_pendente.fn({ codigo: "ORD-20261220-BBBBBBBB" }), /ainda não: intervalo/);
  await assert.rejects(regs.ordem_retomar_pendente.fn({ codigo: "ORD-20261220-CCCCCCCC" }), /não é candidata/);
});
