/* Testes em Node da versão integrada (Demanda nº 20, 2ª missão, D8). Sem dependências: node teste/integrado.test.cjs */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { criarServidor } = require("../servidor-simulado.js");
const { criarCliente } = require("../cliente-estudio.js");
const D6 = require("../encaixe-d6.js");
const J = require("../canal-joana.js");
const F = require("../../estudio-integral/prototipo/fluxo-core.js");
const D = require("../dados-10.js");

const aparelho = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m }; };
let n = 0; const chave = () => "teste" + (++n).toString(36).padStart(6, "0");
const ped = (x) => "ped-" + x;

test("I01 dados: 11 pessoas (Renato + 10), 10 projetos distintos, cada funcionário em um só projeto", () => {
  assert.equal(D.SEMENTE.usuarios.length, 11);
  assert.equal(D.SEMENTE.projetos.length, 10);
  const funcs = D.SEMENTE.permissoes.filter((p) => p.usuario.startsWith("func"));
  assert.equal(new Set(funcs.map((p) => p.usuario)).size, 10);
  assert.equal(new Set(funcs.map((p) => p.projeto)).size, 10);
  assert.equal(F.MAX_USUARIOS_ATIVOS, 11);
});

test("I02 visão isolada: func04 só vê o 'ponto' e não consegue falar em outro projeto", async () => {
  const s = criarServidor(); await s.entrar("func04");
  const v = await s.ler("func04");
  assert.deepEqual(v.projetos.map((p) => p.id), ["ponto"]);
  assert.equal(v.pessoas, null); assert.equal(v.permissoes, null);
  const r = await s.aplicar("func04", chave(), "conversar", { projeto: "agenda", texto: "oi" });
  assert.equal(r.ok, false); assert.equal(r.codigo, 403);
});

test("I03 sem sessão: 401 não consome a chave; depois do login a mesma chave funciona", async () => {
  const s = criarServidor(); const k = chave();
  await assert.rejects(s.aplicar("func01", k, "conversar", { projeto: "agenda", texto: "oi" }), (e) => e.codigo === 401);
  await s.entrar("func01");
  const r = await s.aplicar("func01", k, "conversar", { projeto: "agenda", texto: "oi" });
  assert.equal(r.ok, true); assert.equal(r.repetida, false);
});

test("I04 idempotência: mesma chave devolve a mesma resposta; outra pessoa com a mesma chave é recusada", async () => {
  const s = criarServidor(); await s.entrar("func01"); await s.entrar("func02"); const k = chave();
  const a = { projeto: "agenda", pedido_id: ped("i04abcdef"), titulo: "Lembrete", descricao: "24 h antes", criterios: ["envia 24 h antes"] };
  const r1 = await s.aplicar("func01", k, "criarEEnviar", a);
  const r2 = await s.aplicar("func01", k, "criarEEnviar", a);
  assert.equal(r1.id, r2.id); assert.equal(r2.repetida, true);
  await assert.rejects(s.aplicar("func02", k, "criarEEnviar", a), (e) => e.codigo === 409);
  const r3 = await s.aplicar("func01", chave(), "criarEEnviar", a);   // outra chave, mesmo pedido_id
  assert.equal(r3.id, r1.id); assert.equal(r3.ja_existia, true);
  assert.equal((await s.auditoria()).trabalhos, 1);
});

test("I05 protocolo: sigla do projeto + data + sequência", async () => {
  const s = criarServidor(); await s.entrar("func01");
  await s.aplicar("func01", chave(), "criarEEnviar", { projeto: "agenda", pedido_id: ped("i05abcdef"), titulo: "A", descricao: "B", criterios: ["C"] });
  const t = (await s.ler("func01")).trabalhos[0];
  assert.match(t.protocolo, /^AGD-\d{8}-0001$/);
});

test("I06 anexos: SHA-256 obrigatório, tipos e tamanho limitados", async () => {
  const s = criarServidor(); await s.entrar("func01");
  const bom = { nome: "print.png", tipo: "image/png", tamanho: 1200, sha256: "a".repeat(64), print: true };
  assert.equal((await s.aplicar("func01", chave(), "conversar", { projeto: "agenda", texto: "segue", anexos: [bom] })).ok, true);
  for (const ruim of [{ ...bom, sha256: "x" }, { ...bom, tipo: "application/x-msdownload" }, { ...bom, tamanho: 26 * 1024 * 1024 }]) {
    const r = await s.aplicar("func01", chave(), "conversar", { projeto: "agenda", texto: "segue", anexos: [ruim] });
    assert.equal(r.ok, false); assert.ok([413, 415, 422].includes(r.codigo), "código " + r.codigo);
  }
  const onze = Array.from({ length: 11 }, () => bom);
  assert.equal((await s.aplicar("func01", chave(), "conversar", { projeto: "agenda", texto: "x", anexos: onze })).ok, false);
});

test("I07 fila de saída: sem internet guarda; 'recarga' (cliente novo, mesmo aparelho) envia uma vez", async () => {
  const s = criarServidor(); await s.entrar("func01"); const ap = aparelho(); let rede = false;
  const c1 = criarCliente({ servidor: s, armazenamento: ap, online: () => rede, gerarChave: chave });
  await c1.enviar("func01", "conversar", { projeto: "agenda", texto: "sem internet" });
  await c1.enviar("func01", "criarEEnviar", { projeto: "agenda", pedido_id: ped("i07abcdef"), titulo: "T", descricao: "D", criterios: ["C"] });
  assert.equal(c1.fila("func01").length, 2);
  assert.equal((await s.auditoria()).trabalhos, 0);
  rede = true;
  const c2 = criarCliente({ servidor: s, armazenamento: ap, online: () => rede, gerarChave: chave });
  assert.equal(c2.fila("func01").length, 2, "a fila sobreviveu à recarga");
  await c2.esvaziar("func01"); await c2.esvaziar("func01");
  assert.equal(c2.fila("func01").length, 0);
  const a = await s.auditoria(); assert.equal(a.trabalhos, 1); assert.equal(a.acoesProcessadas, 2);
});

test("I08 queda entre a resposta do servidor e a limpeza da fila: a recarga reenvia a mesma chave e nada duplica", async () => {
  const s = criarServidor(); await s.entrar("func01"); const ap = aparelho();
  const c1 = criarCliente({ servidor: s, armazenamento: ap, gerarChave: chave });
  const item = c1.enfileirar("func01", "conversar", { projeto: "agenda", texto: "uma só vez" });
  await s.aplicar("func01", item.chave, item.acao, item.args);          // servidor executou; a página caiu
  const c2 = criarCliente({ servidor: s, armazenamento: ap, gerarChave: chave });
  await c2.esvaziar("func01");
  assert.equal(c2.respostas("func01").at(-1).resposta.repetida, true);
  assert.equal((await s.ler("func01")).conversas.filter((c) => c.texto === "uma só vez").length, 1);
});

test("I08b internet cai NO MEIO do envio: o item continua na fila até o servidor responder", async () => {
  const ap = aparelho(); let cair = true; const s = criarServidor(); await s.entrar("func01");
  const instavel = { aplicar: (...a) => (cair ? Promise.reject(Object.assign(new Error("rede"), { offline: true })) : s.aplicar(...a)) };
  const c = criarCliente({ servidor: instavel, armazenamento: ap, gerarChave: chave });
  const r = await c.enviar("func01", "conversar", { projeto: "agenda", texto: "caiu no meio" });
  assert.equal(c.fila("func01").length, 1, "item perdido quando a rede caiu no meio");
  cair = false; await c.esvaziar("func01");
  assert.equal(c.fila("func01").length, 0);
  assert.equal((await s.ler("func01")).conversas.length, 1);
});

test("I09 rascunho por pessoa e por projeto sobrevive à recarga", () => {
  const ap = aparelho();
  criarCliente({ servidor: null, armazenamento: ap }).guardarRascunho("func01", "agenda", { texto: "meio escrito", anexos: [] });
  const c2 = criarCliente({ servidor: null, armazenamento: ap });
  assert.equal(c2.lerRascunho("func01", "agenda").texto, "meio escrito");
  assert.equal(c2.lerRascunho("func02", "agenda").texto, "");
});

test("I10 sem publicação: nenhuma ação de publicar existe no núcleo nem no servidor", async () => {
  const s = criarServidor(); await s.entrar("renato");
  await assert.rejects(s.aplicar("renato", chave(), "publicar", { id: "DEM-0001" }), (e) => e.codigo === 400);
  const acoes = F.criarEstudio(JSON.parse(JSON.stringify(D.SEMENTE))).ACOES;
  assert.ok(acoes.length >= 10); assert.equal(acoes.some((a) => /public/i.test(a)), false);
  assert.equal((await s.auditoria()).publicadas, 0);
});

test("I11 funcionário não emite ordem nem aprova; Renato sem passkey também não", async () => {
  const s = criarServidor(); await s.entrar("func01"); await s.entrar("renato");
  await s.aplicar("func01", chave(), "criarEEnviar", { projeto: "agenda", pedido_id: ped("i11abcdef"), titulo: "T", descricao: "D", criterios: ["C"] });
  await s.simular("joana"); await s.simular("joana");
  const id = (await s.ler("func01")).trabalhos[0].id;
  assert.equal((await s.aplicar("func01", chave(), "emitirOrdem", { id, agente: "dev1-claude", acionamentos: 1, assinatura: "passkey-ok" })).codigo, 403);
  assert.equal((await s.aplicar("renato", chave(), "emitirOrdem", { id, agente: "dev1-claude", acionamentos: 1 })).ok, false);
  assert.equal((await s.aplicar("renato", chave(), "emitirOrdem", { id, agente: "dev1-claude", acionamentos: 1, assinatura: "passkey-ok" })).ok, true);
});

test("I12 encaixe do D6 (desligado): ajustes → correção; aprovar → só evidência; publicação autorizada é recusada", () => {
  assert.equal(D6.LIGADO, false);
  const base = { origem: "sol-d6", formato: "sol.aprovacao-visual/1" };
  assert.equal(D6.traduzir({ ...base, tipo: "decisao", dados: { decisao: "solicitar_ajustes", nota: "botão" } }, "DEM-0001").acao, "pedirCorrecao");
  const ap = D6.traduzir({ ...base, tipo: "decisao", dados: { decisao: "aprovar" } }, "DEM-0001");
  assert.equal(ap.acao, "evidencia_teste"); assert.deepEqual(ap.nunca, ["aprovar", "publicar"]);
  assert.equal(D6.traduzir({ ...base, tipo: "decisao", dados: { decisao: "aprovar", publicacao_autorizada: true } }, "DEM-0001").ignorar, true);
  assert.equal(D6.traduzir({ origem: "outro", formato: "x", tipo: "decisao", dados: {} }, "DEM-0001").ignorar, true);
});

test("I13 contrato com o D4: versão, funções e estados; a Joana simulada propõe título e critérios", () => {
  assert.equal(J.CONTRATO.versao, "sol.canal-joana/1");
  assert.deepEqual(J.CONTRATO.funcoes, ["estado", "enviar", "novidades"]);
  assert.ok(!J.CONTRATO.estados.includes("simulado"));
  const sug = J.JoanaSimulada.sugerir("Preciso de lembrete de consulta. Deve enviar 24 h antes; não envia para consulta cancelada.");
  assert.ok(sug.titulo.toLowerCase().includes("lembrete")); assert.ok(sug.criterios.length >= 2);
});

test("I14 simulação de 10 pessoas simultâneas: 20 sementes sem duplicar, cruzar, travar nem publicar", async () => {
  const { simular } = await import("../bin/simular-10.mjs");
  for (let sem = 1; sem <= 20; sem++) {
    const r = await simular(sem);
    assert.ok(r.ok, "semente " + sem + ": " + JSON.stringify(r));
  }
});
