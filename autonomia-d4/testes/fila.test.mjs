// D4 · Entrega 1 — testes da classificação da fila (unidade + paridade com o SQL rodando sobre a Central real em PG descartável).
// Unidade: node --test autonomia-d4/testes/fila.test.mjs
// Paridade: rodar.sh exporta D4_PAINEL (painel real), D4_FILA_SQL (d4_fila_classificada) e D4_MINHAS (GET /pts/v1/ordens do D1).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { classificarFila, conferirDuplicidade, chaveDe, finalidadeDe } from "../fila/classificar.mjs";

const AGORA = new Date("2026-12-20T15:00:00Z");
const h = (n) => new Date(AGORA.getTime() + n * 3600e3).toISOString();
let seq = 0;
const ord = (codigo, o) => ({ id: ++seq, codigo, para: "dev1-claude", tarefa: "TSK-20261220-AAAAAA", tipo: "executar", texto: "x", estado: "pendente",
  criada_em: h(-2), expira_em: h(4), atividade: [{ fase: "emitida", em: h(-2) }], ...o });
const cat = (r, c) => r.itens.find((i) => i.codigo === c)?.categoria;

test("F-1 vencida: pendente com validade passada sai da fila real, sem mudar o estado", () => {
  const o = ord("ORD-1", { expira_em: h(-1) });
  const r = classificarFila([o], AGORA);
  assert.equal(cat(r, "ORD-1"), "vencida"); assert.deepEqual(r.fila_real, []); assert.equal(r.pendentes_no_banco, 1);
  assert.equal(o.estado, "pendente");   // nada alterado
});
test("F-2 legado sem expira_em NÃO é 'vencida': categoria própria; as 48 h são proposta separada da validade oficial", () => {
  const r = classificarFila([ord("ORD-1", { expira_em: null, criada_em: h(-49) }), ord("ORD-2", { expira_em: null, criada_em: h(-47), tarefa: "TSK-20261220-BBBBBB" })], AGORA);
  assert.equal(cat(r, "ORD-1"), "sem_validade_legado"); assert.equal(cat(r, "ORD-2"), "sem_validade_legado");
  assert.equal(r.itens[0].proposta_vencida, true); assert.equal(r.itens[1].proposta_vencida, false);
  assert.match(r.itens[0].base_do_vencimento, /PROPOSTA/); assert.deepEqual(r.fila_real, []);
  const v = classificarFila([ord("ORD-3", { expira_em: h(-1) })], AGORA).itens[0];
  assert.equal(v.categoria, "vencida"); assert.match(v.base_do_vencimento, /oficial/);
});
test("F-2b agente bloqueado na Central por decisão: pendente válida 'aguarda' a rotina dele, não a janela", () => {
  const r = classificarFila([ord("ORD-1", { para: "desenvolvedor-3", tipo: "auditar" })], AGORA, { saldos: { "desenvolvedor-3": { bloqueado: true } } });
  assert.equal(r.itens[0].categoria, "pendente_valida"); assert.match(r.itens[0].aguarda[0], /bloqueado na Central por decisão/);
});
test("F-2c superada × ainda necessária na mesma tarefa: só a mesma finalidade concluída depois supera", () => {
  const r = classificarFila([ord("ORD-1", { texto: "[finalidade: auditoria-1] a" , para: "desenvolvedor-3", tipo: "auditar" }),
    ord("ORD-2", { texto: "[finalidade: documentacao] b" }), ord("ORD-3", { texto: "[finalidade: execucao] c", estado: "impedida", atividade: [{ fase: "impedimento", detalhe: "x", em: h(-1) }] }),
    ord("ORD-4", { texto: "[finalidade: auditoria-1] a2", para: "desenvolvedor-3", tipo: "auditar", estado: "concluida" })], AGORA);
  assert.deepEqual(r.itens.map((i) => [i.categoria, i.necessaria]), [["superada", false], ["pendente_valida", true], ["impedida", true], ["encerrada", false]]);
});
test("F-3 acionada sem 'recebida' e vencida = vencida; recebida e vencida = em andamento com aviso", () => {
  const r = classificarFila([ord("ORD-1", { estado: "acionada", expira_em: h(-1) }),
    ord("ORD-2", { estado: "recebida", expira_em: h(-1), tarefa: "TSK-20261220-BBBBBB", atividade: [{ fase: "recebida", em: h(-1.5) }] })], AGORA);
  assert.equal(cat(r, "ORD-1"), "vencida"); assert.equal(cat(r, "ORD-2"), "em_andamento");
  assert.match(r.itens[1].aviso, /segue/);
});
test("F-4 impedida fica separada da fila, com o detalhe do impedimento", () => {
  const r = classificarFila([ord("ORD-1", { estado: "impedida", atividade: [{ fase: "impedimento", detalhe: "falta acesso", em: h(-1) }] })], AGORA);
  assert.equal(cat(r, "ORD-1"), "impedida"); assert.match(r.itens[0].motivo, /falta acesso/);
});
test("F-5 duplicada: mesma chave viva duas vezes → a mais nova é a principal; a mais adiantada vence a mais nova", () => {
  let r = classificarFila([ord("ORD-1"), ord("ORD-2")], AGORA);
  assert.equal(cat(r, "ORD-1"), "duplicada"); assert.equal(cat(r, "ORD-2"), "pendente_valida");
  assert.equal(r.itens[0].duplicada_de, "ORD-2"); assert.deepEqual(r.fila_real, ["ORD-2"]);
  r = classificarFila([ord("ORD-3", { estado: "em_execucao" }), ord("ORD-4")], AGORA);
  assert.equal(cat(r, "ORD-3"), "em_andamento"); assert.equal(cat(r, "ORD-4"), "duplicada");
});
test("F-6 chave = agente + tarefa + finalidade: tipo, agente, tarefa ou [finalidade: x] diferentes não colidem", () => {
  const r = classificarFila([ord("ORD-1"), ord("ORD-2", { tipo: "revisar" }), ord("ORD-3", { para: "desenvolvedor-3" }),
    ord("ORD-4", { tarefa: "TSK-20261220-BBBBBB" }), ord("ORD-5", { texto: "[finalidade: Correcao-1] corrigir" })], AGORA);
  assert.deepEqual(Object.keys(r.contagem), ["pendente_valida"]);
  assert.equal(finalidadeDe({ texto: "[finalidade: Correcao-1] x", tipo: "executar" }), "correcao-1");
  assert.equal(chaveDe({ para: "a", tarefa: null, tipo: "informar" }), "a|-|informar");
});
test("F-7 superada: ordem posterior da mesma chave concluída; posterior concluída de OUTRA chave não supera", () => {
  const r = classificarFila([ord("ORD-1"), ord("ORD-2", { estado: "impedida" }), ord("ORD-3", { estado: "concluida", atividade: [{ fase: "conclusao", em: h(-0.5) }] }),
    ord("ORD-4", { tipo: "revisar" }), ord("ORD-5", { tipo: "auditar", estado: "concluida" })], AGORA);
  assert.equal(cat(r, "ORD-1"), "superada"); assert.equal(cat(r, "ORD-2"), "superada"); assert.equal(r.itens[0].superada_por, "ORD-3");
  assert.equal(cat(r, "ORD-4"), "pendente_valida");
});
test("F-8 ordem concluída ANTES não supera a pendente posterior (é correção nova, não sem objeto)", () => {
  const r = classificarFila([ord("ORD-1", { estado: "concluida" }), ord("ORD-2")], AGORA);
  assert.equal(cat(r, "ORD-2"), "pendente_valida");
});
test("F-9 'aguarda' explica por que uma pendente válida não anda (janela, escopo, canal)", () => {
  const painel = { ordens: [ord("ORD-1")], canais: [{ agente: "dev1-claude", tipo: "claude_code_api", ativo: false }] };
  let r = classificarFila(painel, AGORA); assert.deepEqual(r.itens[0].aguarda, ["janela aberta que liste o agente"]);
  r = classificarFila(painel, AGORA, { janela: { fim: h(2), agentes: { "dev1-claude": 2 }, escopo: ["TSK-20261220-OUTRA0"] } });
  assert.deepEqual(r.itens[0].aguarda, ["tarefa fora do escopo da janela"]);
  r = classificarFila(painel, AGORA, { janela: { fim: h(2), agentes: { "dev1-claude": 2 }, escopo: null } }); assert.deepEqual(r.itens[0].aguarda, []);
});
test("F-10 controle e encerradas não entram na fila; estado fora do contrato é sinalizado", () => {
  const r = classificarFila([ord("ORD-1", { tipo: "controle", classe: "reabrir", estado: "concluida" }), ord("ORD-2", { estado: "cancelada" }), ord("ORD-3", { estado: "xyz" })], AGORA);
  assert.deepEqual(r.contagem, { controle: 1, encerrada: 1, desconhecida: 1 });
});
test("F-11 conferirDuplicidade antes de emitir: viva/impedida bloqueia; vencida, superada e encerrada não", () => {
  const painel = [ord("ORD-1", { expira_em: h(-1) }), ord("ORD-2", { tipo: "revisar" }), ord("ORD-3", { tipo: "auditar", estado: "impedida" })];
  assert.equal(conferirDuplicidade(painel, { para: "dev1-claude", tarefa: "TSK-20261220-AAAAAA", tipo: "executar" }, AGORA).duplicaria, false);
  assert.equal(conferirDuplicidade(painel, { para: "dev1-claude", tarefa: "TSK-20261220-AAAAAA", tipo: "revisar" }, AGORA).duplicaria, true);
  const imp = conferirDuplicidade(painel, { para: "dev1-claude", tarefa: "TSK-20261220-AAAAAA", tipo: "auditar" }, AGORA);
  assert.equal(imp.duplicaria, true); assert.match(imp.recomendacao, /ordem_retomar/);
});
test("F-12 entrada estranha não derruba (painel nulo, sem ordens, itens nulos)", () => {
  for (const p of [null, undefined, {}, { ordens: null }, [null, 1, "x"]]) assert.equal(classificarFila(p, AGORA).itens.length, 0);
});

// ---- paridade com o SQL sobre a Central montada (só quando rodar.sh exporta os arquivos) ----
const P = process.env.D4_PAINEL, S = process.env.D4_FILA_SQL, M = process.env.D4_MINHAS, AG = process.env.D4_AGORA;
test("F-P1 paridade JS × SQL caso a caso, sobre o painel REAL de pts_central", { skip: !P && "sem banco (rode rodar.sh)" }, () => {
  const painel = JSON.parse(readFileSync(P, "utf8")), sql = JSON.parse(readFileSync(S, "utf8"));
  const js = classificarFila(painel, new Date(AG));
  const a = Object.fromEntries(js.itens.map((i) => [i.codigo, i.categoria])), b = Object.fromEntries(sql.map((i) => [i.codigo, i.categoria]));
  assert.deepEqual(a, b);
  assert.deepEqual(b, { "ORD-20261220-VENCIDA1": "vencida", "ORD-20261220-VENCIDA2": "vencida", "ORD-20261220-VALIDA01": "duplicada",
    "ORD-20261220-DUPLIC01": "pendente_valida", "ORD-20261220-FINALID1": "pendente_valida", "ORD-20261220-SUPERAD1": "superada",
    "ORD-20261220-SUPERAD2": "encerrada", "ORD-20261220-IMPEDID1": "impedida", "ORD-20261220-ANDAMEN1": "em_andamento", "ORD-20261220-ENCERRA1": "encerrada" });
});
test("F-P2 DIAGNÓSTICO reproduzido: GET /pts/v1/ordens (op minhas) entrega ordem vencida como 'pendente' ao D1", { skip: !M && "sem banco" }, () => {
  const minhas = JSON.parse(readFileSync(M, "utf8")).ordens, v = minhas.find((o) => o.codigo === "ORD-20261220-VENCIDA1");
  assert.ok(v, "a vencida aparece para o agente"); assert.equal(v.estado, "pendente");
  assert.ok(Date.parse(v.ord.expira_em) < Date.parse(AG), "e a validade dela já passou");
});
