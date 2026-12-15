import { test } from "node:test";
import assert from "node:assert/strict";
import { criarCanal } from "../comunicacao-core.mjs";
import { conferirCadeia } from "../fila-core.mjs";

const T0 = Date.parse("2026-12-15T00:00:00Z"), MIN = 60_000;
function cen(o) { let t = T0; const c = criarCanal(o, () => t); return { c, passar: (ms) => { t += ms; } }; }
const PTS = { tarefa: "TSK-20261213-DEV102", seq: 42, evento: "nota" };

test("C1/C2 central→agente: envio idempotente, só o destinatário confirma, confirmação repetida não duplica", () => {
  const { c } = cen();
  const m = c.enviar({ de: "central", para: "dev1-claude", tipo: "ordem", ordem: "ORD-20261215-AAAA0001", texto: "há ordem nova" });
  assert.equal(m.status, 201);
  assert.equal(c.enviar({ de: "central", para: "dev1-claude", tipo: "ordem", ordem: "ORD-20261215-AAAA0001", texto: "há ordem nova" }).repetida, true);
  assert.equal(c.caixa("dev1-claude").length, 1);
  assert.equal(c.confirmar(m.id, "desenvolvedor-2").status, 403);
  assert.equal(c.confirmar(m.id, "dev1-claude").status, 201);
  assert.equal(c.confirmar(m.id, "dev1-claude").repetida, true);
  assert.equal(c.caixa("dev1-claude").length, 0);
});

test("C3 resposta exige confirmação e referência PTS; nasce no sentido oposto", () => {
  const { c } = cen();
  const m = c.enviar({ de: "central", para: "dev1-claude", tipo: "pergunta", ordem: "ORD-20261215-AAAA0001", texto: "qual o commit?" });
  assert.equal(c.responder(m.id, "dev1-claude", "abc", PTS).status, 409);
  c.confirmar(m.id, "dev1-claude");
  assert.equal(c.responder(m.id, "dev1-claude", "abc", { tarefa: "x", seq: 1, evento: "nota" }).status, 422);
  assert.equal(c.responder(m.id, "dev1-claude", "abc", { ...PTS, seq: 0 }).status, 422);
  assert.equal(c.responder(m.id, "central", "abc", PTS).status, 403);
  const r = c.responder(m.id, "dev1-claude", "commit 70f7…", PTS); assert.equal(r.status, 201);
  const resp = c.mensagem(r.id);
  assert.equal(resp.de, "dev1-claude"); assert.equal(resp.para, "central"); assert.equal(resp.em_resposta_a, m.id); assert.deepEqual(resp.pts, PTS);
  assert.equal(c.mensagem(m.id).estado, "respondida");
  assert.equal(c.responder(m.id, "dev1-claude", "commit 70f7…", PTS).repetida, true);
  assert.equal(c.responder(m.id, "dev1-claude", "outro", { ...PTS, seq: 43 }).status, 409);
  // a resposta chega à caixa da central e é confirmada por ela (ida e volta completa)
  assert.equal(c.caixa("central").length, 1); assert.equal(c.confirmar(r.id, "central").status, 201);
});

test("C4 agente→central também funciona; mensagem para si e parte desconhecida são recusadas", () => {
  const { c } = cen();
  const m = c.enviar({ de: "dev1-claude", para: "central", tipo: "pergunta", ordem: "ORD-20261215-AAAA0001", texto: "o critério de pronto inclui X?" });
  assert.equal(m.status, 201); c.confirmar(m.id, "central");
  assert.equal(c.responder(m.id, "central", "sim", { tarefa: "TSK-20261213-DEV102", seq: 7, evento: "nota" }).status, 201);
  assert.equal(c.enviar({ de: "central", para: "central", tipo: "aviso", texto: "x" }).status, 422);
  assert.equal(c.enviar({ de: "central", para: "fulano", tipo: "aviso", texto: "x" }).status, 422);
  assert.equal(c.enviar({ de: "central", para: "dev1-claude", tipo: "aviso", texto: "" }).status, 422);
});

test("C2 sem confirmação: reenvio limitado e depois sem_confirmacao (devolvida para impedimento)", () => {
  const { c, passar } = cen({ prazoConfirmacaoMs: 5 * MIN, maxReenvios: 2 });
  const m = c.enviar({ de: "central", para: "desenvolvedor-2", tipo: "ordem", ordem: "ORD-20261215-AAAA0001", texto: "há ordem" });
  passar(4 * MIN); assert.deepEqual(c.ciclo(), { reenviar: [], esgotadas: [] });
  passar(1 * MIN); assert.deepEqual(c.ciclo().reenviar, [m.id]);
  passar(5 * MIN); assert.deepEqual(c.ciclo().reenviar, [m.id]);
  passar(5 * MIN); assert.deepEqual(c.ciclo().esgotadas, [m.id]);
  assert.equal(c.confirmar(m.id, "desenvolvedor-2").status, 410);
  assert.equal(conferirCadeia(c.historico()).ok, true);
});
