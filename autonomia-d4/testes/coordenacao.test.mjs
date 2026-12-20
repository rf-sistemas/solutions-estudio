// D4 · unidade do coordenador proximoPasso (sem banco): cada etapa do ciclo, retomada, vencimento, limite de rodadas e parecer.
import { test } from "node:test";
import assert from "node:assert/strict";
import { proximoPasso, lerParecer, D1, D3 } from "../coordenacao/proximo-passo.mjs";

const AGORA = new Date("2026-12-20T15:00:00Z"), TSK = "TSK-20261220-CICLO1";
const h = (n) => new Date(AGORA.getTime() + n * 3600e3).toISOString();
let id = 0;
const o = (para, tipo, fin, estado, det = null, extra = {}) => ({ id: ++id, codigo: "ORD-" + id, para, tipo, tarefa: TSK, texto: `[finalidade: ${fin}] x`, estado,
  criada_em: h(-3 + id * 0.1), expira_em: h(5), atividade: det === null ? [] : [{ fase: "conclusao", detalhe: det, em: h(-1) }], ...extra });
const passo = (ordens, opc) => proximoPasso({ ordens, canais: [] }, TSK, AGORA, opc);

test("K-1 sem ordem → emitir executar ao D1 com a marca de finalidade", () => {
  const p = passo([]); assert.equal(p.acao, "emitir"); assert.deepEqual(p.ordem, { para: D1, tipo: "executar", tarefa: TSK, texto: "[finalidade: execucao] " });
});
test("K-2 cada etapa do ciclo até o fim", () => {
  const L = [o(D1, "executar", "execucao", "acionada")];
  assert.equal(passo(L).etapa, "2-aguardar-d1");
  L[0] = { ...L[0], estado: "concluida" };                         assert.equal(passo(L).etapa, "3-encaminhar-d3");
  L.push(o(D3, "auditar", "auditoria-1", "recebida", null, { atividade: [{ fase: "recebida", em: h(-0.5) }] })); assert.equal(passo(L).etapa, "4-aguardar-d3");
  assert.equal(passo([L[0], { ...L[1], atividade: [{ fase: "recebida", em: h(-3) }] }]).etapa, "sessao-parada", "recebida sem fase há 3 h = sessão parada");
  L[1] = o(D3, "auditar", "auditoria-1", "concluida", "PARECER: CORRIGIR A1");
  let p = passo(L); assert.equal(p.etapa, "5-devolver-d1"); assert.equal(p.ordem.texto, "[finalidade: correcao-1] "); assert.equal(p.referencia, L[1].codigo);
  L.push(o(D1, "executar", "correcao-1", "concluida", "ENTREGA v2"));
  p = passo(L); assert.equal(p.etapa, "3-encaminhar-d3"); assert.equal(p.rodada, 2); assert.equal(p.ordem.texto, "[finalidade: auditoria-2] ");
  L.push(o(D3, "auditar", "auditoria-2", "concluida", "PARECER: APROVADO"));
  p = passo(L); assert.equal(p.acao, "levar_ao_renato"); assert.equal(p.historico.length, 4);
});
test("K-3 vencida não anda o ciclo: a Joana reemite (uma vez)", () => {
  const L = [o(D1, "executar", "execucao", "pendente", null, { expira_em: h(-1) })];
  const p = passo(L); assert.equal(p.acao, "emitir"); assert.match(p.motivo, /venceu/);
  L.push(o(D1, "executar", "execucao", "pendente")); assert.equal(passo(L).acao, "aguardar");
});
test("K-4 impedida → resolver (retomar ou decisão); retomada volta a aguardar", () => {
  const L = [o(D1, "executar", "execucao", "impedida", null, { atividade: [{ fase: "impedimento", detalhe: "sem acesso", em: h(-1) }] })];
  const p = passo(L); assert.equal(p.acao, "resolver_impedimento"); assert.match(p.motivo, /sem acesso/); assert.equal(p.opcoes.length, 2);
  L[0] = { ...L[0], estado: "pendente" }; assert.equal(passo(L).acao, "aguardar");
});
test("K-5 limite de rodadas → decisão do Renato", () => {
  const L = []; for (let r = 1; r <= 3; r++) { L.push(o(D1, "executar", r === 1 ? "execucao" : `correcao-${r - 1}`, "concluida", "ok")); L.push(o(D3, "auditar", `auditoria-${r}`, "concluida", "PARECER: CORRIGIR")); }
  assert.equal(passo(L).acao, "pedir_decisao");
  assert.equal(passo(L.slice(0, 4)).etapa, "5-devolver-d1");
  L.push(o(D1, "executar", "correcao-3", "concluida", "ok")); assert.equal(passo(L).acao, "pedir_decisao");
  assert.equal(passo(L.slice(0, 5), { maxRodadas: 5 }).etapa, "3-encaminhar-d3");
});
test("K-6 parecer ilegível → decisão; leitura do parecer é estrita no início", () => {
  assert.equal(passo([o(D1, "executar", "execucao", "concluida", "ok"), o(D3, "auditar", "auditoria-1", "concluida", "aprovo")]).acao, "pedir_decisao");
  assert.equal(lerParecer("  PARECER: corrigir — itens"), "CORRIGIR"); assert.equal(lerParecer("ver PARECER: APROVADO"), null); assert.equal(lerParecer(null), null);
});
test("K-7 ordens de outra tarefa, informar/parar e controle não confundem o ciclo", () => {
  const L = [o(D1, "executar", "execucao", "concluida", "ok"), { ...o(D1, "executar", "execucao", "pendente"), tarefa: "TSK-20261220-OUTRA1" },
    o(D1, "informar", "informar", "pendente"), { ...o(D1, "controle", "controle", "concluida"), classe: "reabrir" }];
  assert.equal(passo(L).etapa, "3-encaminhar-d3");
});

test("K-8 recuperação: pendente válida retomável → 'retomar' a mesma ordem (nunca emitir outra); sem retomável → aguardar", () => {
  const L = [o(D1, "executar", "execucao", "pendente")];
  const p = passo(L, { retomaveis: [{ codigo: L[0].codigo, id: 77, pode_retomar: true }] });
  assert.equal(p.acao, "retomar"); assert.equal(p.id, 77); assert.equal(p.referencia, L[0].codigo);
  assert.equal(passo(L, { retomaveis: [{ codigo: L[0].codigo, id: 77, pode_retomar: false, motivo: "intervalo" }] }).acao, "aguardar");
});
