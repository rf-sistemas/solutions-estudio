// Resumo automático para a Joana (D6, 21/12/2026). Uso: node --test aprovacao-visual/acompanhamento/automatico/teste/automatico.test.mjs
// Só dados fictícios. Nada sai da máquina.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const C = require("../../acompanhamento-core.js");
const M = require("../mudancas.js");
const Ciclo = require("../ciclo.js");
const F = require("../../teste/exemplo-ficticio.js");
const deslocada = require("./deslocar.cjs");
const { registrarAcompanhamento, lerEntrada } = await import("../mcp/acompanhamento.ts");
const { projetarAvisos } = await import("../mcp/avisos-com-acompanhamento.ts");
const copia = () => JSON.parse(JSON.stringify(F));
const AG = F.agora;
const det = (e, o) => M.detectar(C.montar(e), Object.assign({ agora: e.agora, origem: "real" }, o || {}));

test("U01 eventos de conclusão, início, impedimento e disponibilidade com chave determinística (só da evidência)", () => {
  const r = det(copia(), { janelaMin: 24 * 60 });
  const tipos = r.eventos.map((e) => e.dev + ":" + e.tipo);
  for (const t of ["D1:inicio", "D1:conclusao", "D4:inicio", "D6:conclusao", "D6:disponivel", "D8:impedimento"]) assert.ok(tipos.includes(t), t + " em " + tipos.join(","));
  // impedimento do D2 é de 08/01 (fora da janela): vai ao histórico, não vira evento novo
  assert.ok(!tipos.includes("D2:impedimento"));
  assert.ok(r.historico.some((e) => e.dev === "D2" && e.tipo === "impedimento" && e.alertar === false));
  const c6 = r.eventos.find((e) => e.dev === "D6" && e.tipo === "conclusao");
  assert.equal(c6.chave, "acomp:D6:conclusao:sessao:manual-d6-ficticia:2027-01-10T14:30:00.000Z");
  assert.deepEqual(c6.entrega, { repo: "exemplo/ficticio", ramo: "claude/d6-exemplo", commit: "1234abc" });
  assert.equal(c6.alertar, true); assert.equal(c6.geraOrdem, false);
  assert.ok(r.eventos.filter((e) => e.alertar).every((e) => e.tipo === "conclusao"), "só conclusão alerta");
  assert.ok(r.eventos.every((e) => e.geraOrdem === false));
  // mesma evidência lida em outro momento → mesma chave (reprocessar não duplica)
  const e2 = copia(); e2.agora = "2027-01-10T15:04:00Z";
  const r2 = det(e2, { janelaMin: 24 * 60 });
  assert.equal(r2.eventos.find((e) => e.dev === "D6" && e.tipo === "conclusao").chave, c6.chave);
});

test("U02 T1 leitura antiga ou fonte principal com falha: nenhum evento", () => {
  const p = C.montar(copia());
  const a = M.detectar(p, { agora: "2027-01-10T15:11:00Z", origem: "real" });
  assert.equal(a.estado, "leitura_antiga"); assert.equal(a.eventos.length, 0);
  assert.equal(M.detectar(p, { agora: "2027-01-10T15:09:00Z", origem: "real" }).estado, "ok");
  const f = copia(); f.fontes = [{ nome: "Central (ordens, fases, alertas, canais)", situacao: "falha", detalhe: "503" }];
  const b = det(f); assert.equal(b.estado, "fonte_com_falha"); assert.equal(b.eventos.length, 0);
  assert.equal(M.detectar(null, { origem: "real" }).estado, "sem_leitura");
});

test("U03 T2 simulação e dados fictícios não geram eventos; Maestro simulado nunca vira disponível", () => {
  const p = C.montar(copia());
  for (const origem of [undefined, "simulacao", "ficticio"]) assert.equal(M.detectar(p, { agora: AG, origem }).estado, "simulacao");
  const s = copia(); s.sessoes = []; s.central.ordens = s.central.ordens.filter((o) => o.para !== "dev1-claude"); s.resumo.tarefas = [];
  assert.ok(!det(s, { janelaMin: 24 * 60 }).eventos.some((e) => e.dev === "D1" && e.tipo === "disponivel"));
});

test("U04 T3 cursor e janela: evidência já processada ou antiga vai para o histórico, sem alerta", () => {
  const r = det(copia());   // janela padrão 120 min
  assert.ok(r.historico.some((e) => e.dev === "D1" && e.tipo === "conclusao"), "conclusão de ontem é histórico");
  assert.ok(r.historico.every((e) => e.alertar === false));
  assert.deepEqual(r.eventos.map((e) => e.dev + ":" + e.tipo), ["D6:conclusao", "D6:disponivel"]);
  const depois = det(copia(), { cursor: r.cursor, recuoMin: 0 });
  assert.equal(depois.eventos.length, 0, "com o cursor da rodada anterior, nada de novo");
  assert.ok(Date.parse(r.cursor) <= Date.parse(AG));
});

test("U05 T4 evidência no futuro é descartada; T5 chave repetida no lote conta uma vez", () => {
  const e = copia(); e.sessoes.push({ sessao_id: "manual-d7-fut", dev: "D7", tipo: "inicio", em: "2027-01-10T15:30:00Z", texto: "relógio adiantado" });
  e.sessoes.push({ sessao_id: "manual-d7-fut", dev: "D7", tipo: "conclusao", em: "2027-01-10T15:31:00Z", texto: "x" });
  const r = det(e);
  assert.ok(r.descartados.some((x) => /futuro/.test(x.motivo)));
  assert.ok(!r.eventos.some((x) => x.dev === "D7"));
  const chaves = r.eventos.map((x) => x.chave); assert.equal(new Set(chaves).size, chaves.length);
});

test("U06 T6 disponível vale por 10 min (mesma regra DS-A6 do Maestro) e nunca gera ordem", () => {
  const d = det(copia()).eventos.find((e) => e.tipo === "disponivel");
  assert.equal(d.validoAte, "2027-01-10T15:10:00.000Z"); assert.equal(d.geraOrdem, false); assert.equal(d.alertar, false);
  const a = M.paraAlerta(d); assert.equal(a.tipo, "dev_disponivel"); assert.equal(JSON.parse(a.detalhe).geraOrdem, false);
  assert.ok(!("resumo" in JSON.parse(a.detalhe)), "texto livre não vai para o detalhe do alerta");
});

test("U07 transições de estado entre leituras", () => {
  const antes = C.montar(copia());
  const e = copia(); e.agora = "2027-01-10T15:05:00Z";
  e.sessoes.push({ sessao_id: "manual-d7-novo", dev: "D7", tipo: "inicio", em: "2027-01-10T15:02:00Z", texto: "Começo fictício" });
  e.sessoes.push({ sessao_id: "manual-d5-ficticia", dev: "D5", tipo: "conclusao", em: "2027-01-10T15:03:00Z", texto: "revisado", disponivel: true });
  const t = M.transicoes(antes, C.montar(e));
  assert.deepEqual(t, [{ dev: "D5", de: "aguardando", para: "disponivel" }, { dev: "D7", de: "sem_info", para: "trabalhando" }]);
  const r = det(e);
  assert.deepEqual(r.eventos.filter((x) => ["D5", "D7"].includes(x.dev)).map((x) => x.dev + ":" + x.tipo).sort(), ["D5:conclusao", "D5:disponivel", "D7:inicio"]);
});

test("U08 ciclo: lê, grava só o novo, cursor anda; leitura com falha não grava nem mexe no cursor", async () => {
  const banco = new Map(); let cursor = null; const agora = "2027-01-10T15:00:00Z";
  const portas = { ler: async () => copia(), cursor: async () => cursor, salvarCursor: async (c) => (cursor = c),
    registrar: async (linhas) => { let g = 0, r = 0; for (const l of linhas) { if (banco.has(l.chave)) r++; else { banco.set(l.chave, l); g++; } } return { gravados: g, repetidos: r }; } };
  const r1 = await Ciclo.rodar(portas, { agora });
  assert.equal(r1.estado, "ok"); assert.equal(r1.gravados, 2); assert.equal(r1.conclusoes, 1);
  assert.equal(cursor, r1.cursor, "cursor salvo depois de gravar"); assert.ok(cursor);
  const r2 = await Ciclo.rodar(portas, { agora });
  assert.equal(r2.gravados, 0, "segunda rodada: nada novo");
  cursor = null; const r3 = await Ciclo.rodar(portas, { agora });
  assert.equal(r3.gravados, 0); assert.equal(r3.repetidos, 2, "sem cursor (perdido), a chave única segura a duplicidade");
  const antes = cursor;
  const r4 = await Ciclo.rodar({ ...portas, ler: async () => { throw new Error("Central fora"); } }, { agora });
  assert.equal(r4.estado, "falha_leitura"); assert.equal(cursor, antes);
  const r5 = await Ciclo.rodar(portas, { agora: "2027-01-10T16:00:00Z" });
  assert.equal(r5.estado, "leitura_antiga"); assert.equal(r5.gravados, 0);
  assert.ok([...banco.values()].every((l) => /^dev_(iniciou|concluiu|impedido|disponivel)$/.test(l.tipo)));
});

test("U09 lote do ciclo com dados deslocados para agora tem o formato que o banco aceita", async () => {
  const agora = new Date().toISOString(); let lote = [];
  await Ciclo.rodar({ ler: async () => deslocada(agora), registrar: async (l) => { lote = l; return { gravados: l.length, repetidos: 0 }; } }, { agora });
  const RE = /^acomp:D[1-8]:(inicio|conclusao|impedimento|disponivel):[a-z_]{1,30}:[A-Za-z0-9._:-]{1,80}:\d{4}-\d{2}-\d{2}T[0-9:.]+Z$/;
  assert.ok(lote.length >= 1); assert.ok(lote.every((l) => RE.test(l.chave)), lote.map((l) => l.chave).join(" "));
});

test("U13 evidência atrasada (registrada depois que o cursor andou) ainda entra uma vez; fora do recuo vira histórico", async () => {
  const banco = new Map(); let cursor = null; const agora = "2027-01-10T15:00:00Z";
  let entrada = copia(); entrada.sessoes = entrada.sessoes.filter((s) => s.dev !== "D4");
  const portas = { ler: async () => entrada, cursor: async () => cursor, salvarCursor: async (c) => (cursor = c),
    registrar: async (linhas) => { let g = 0, r = 0; for (const l of linhas) { if (banco.has(l.chave)) r++; else { banco.set(l.chave, l); g++; } } return { gravados: g, repetidos: r }; } };
  await Ciclo.rodar(portas, { agora });
  // 5 min depois chega a conclusão do D4 com horário de 14:50 (antes do cursor salvo)
  entrada = copia(); entrada.agora = "2027-01-10T15:05:00Z";
  entrada.sessoes = entrada.sessoes.filter((s) => s.dev !== "D4").concat([
    { formato: "SESSAO-MANUAL/1", sessao_id: "manual-d4-atrasada", dev: "D4", tipo: "inicio", em: "2027-01-10T13:00:00Z", texto: "tarefa fictícia" },
    { formato: "SESSAO-MANUAL/1", sessao_id: "manual-d4-atrasada", dev: "D4", tipo: "conclusao", em: "2027-01-10T14:50:00Z", texto: "entregue" }]);
  const r2 = await Ciclo.rodar(portas, { agora: "2027-01-10T15:05:00Z" });
  assert.equal(r2.estado, "ok");
  assert.ok([...banco.keys()].some((k) => k.startsWith("acomp:D4:conclusao:sessao:manual-d4-atrasada:")), "conclusão atrasada gravada");
  const r3 = await Ciclo.rodar(portas, { agora: "2027-01-10T15:05:00Z" });
  assert.equal(r3.gravados, 0, "reprocessar não duplica");
  // muito atrasada (antes do recuo): não alerta
  const d = M.detectar(C.montar(entrada), { agora: "2027-01-10T15:05:00Z", origem: "real", cursor: "2027-01-10T15:30:00Z" });
  assert.ok(!d.eventos.some((e) => e.dev === "D4" && e.tipo === "conclusao"));
});

function regFalso() { const t = {}; return { t, reg: (nome, desc, schema, fn, escrita) => (t[nome] = { desc, schema, fn, escrita }) }; }
const z = { string: () => ({ regex: () => ({ optional: () => ({ describe: () => 1 }) }), max: () => ({ optional: () => ({ describe: () => 1 }) }) }), boolean: () => ({ optional: () => ({ describe: () => 1 }) }) };

test("U10 MCP acompanhamento_resumo: só leitura, resumo + mudanças desde o cursor, filtro por dev", async () => {
  const { t, reg } = regFalso();
  const agoraReal = new Date().toISOString(), d = deslocada(agoraReal);
  registrarAcompanhamento(reg, { painel: async () => d.central, resumo: async () => d.resumo, demandas: async () => d.demandas, classes: async () => d.classes, sessoes: async () => d.sessoes }, z, { C, M });
  assert.ok(t.acompanhamento_resumo); assert.equal(t.acompanhamento_resumo.escrita, undefined, "ferramenta de leitura");
  assert.match(t.acompanhamento_resumo.desc, /Nunca emite ordem/);
  const r = await t.acompanhamento_resumo.fn({});
  assert.equal(r.formato, "ACOMPANHAMENTO-CONSULTA/1"); assert.equal(r.desenvolvedores.length, 8);
  assert.equal(r.mudancas.estado, "ok"); assert.ok(r.mudancas.eventos.some((e) => e.dev === "D6" && e.tipo === "conclusao"));
  assert.equal(r.texto, undefined);
  const so6 = await t.acompanhamento_resumo.fn({ dev: "D6", texto: true, desde: r.mudancas.cursor });
  assert.deepEqual(so6.desenvolvedores.map((x) => x.dev), ["D6"]); assert.equal(so6.mudancas.eventos.length, 0, "nada novo depois do cursor");
  const c6 = r.mudancas.eventos.find((e) => e.dev === "D6" && e.tipo === "conclusao");
  const logo = await t.acompanhamento_resumo.fn({ dev: "D6", desde: new Date(Date.parse(c6.em) + 60000).toISOString() });
  assert.equal(logo.mudancas.eventos.filter((e) => e.tipo === "conclusao").length, 0, "consulta da Joana é estrita: sem recuo, nada repetido");
  assert.match(so6.texto, /ACOMPANHAMENTO D1–D8/);
  // fonte principal falha: o resumo sai, os eventos não
  const { t: t2, reg: reg2 } = regFalso();
  registrarAcompanhamento(reg2, { painel: async () => { throw new Error("fora"); } }, z, { C, M });
  const f = await t2.acompanhamento_resumo.fn({});
  assert.equal(f.mudancas.estado, "fonte_com_falha"); assert.equal(f.mudancas.eventos.length, 0);
  assert.ok(f.fontes.some((x) => x.situacao === "pendente" && /Sessões manuais/.test(x.nome)));
});

test("U11 avisos do D1 com a proposta: tipos dev_* com resumo fixo e campos validados; texto livre nunca sai", () => {
  const r = projetarAvisos({ lido_em: AG, avisos: [
    { id: 9, tipo: "dev_concluiu", em: AG, agente: "dev1-claude", ordem: "ORD-20261221-AAAAAAAA", resumo: "um desenvolvedor concluiu uma atividade",
      acompanhamento: { dev: "D1", evento: "conclusao", ordem: "ORD-20261221-AAAAAAAA", commit: "abcdef1", gera_ordem: true, texto: "LIVRE" } },
    { id: 8, tipo: "dev_disponivel", em: AG, agente: null, resumo: "inventado", acompanhamento: { dev: "D9", evento: "x", valido_ate: AG } },
    { id: 7, tipo: "ordem_impedida", em: AG, agente: "dev1-claude", resumo: "ordem impedida: ver a ordem na central_atividade" } ] });
  assert.equal(r.avisos[0].resumo, "um desenvolvedor concluiu uma atividade");
  assert.deepEqual(r.avisos[0].acompanhamento, { dev: "D1", evento: "conclusao", ordem: "ORD-20261221-AAAAAAAA", demanda: null, commit: "abcdef1", valido_ate: null, gera_ordem: false });
  assert.equal(r.avisos[1].resumo, "alerta da Central"); assert.equal(r.avisos[1].acompanhamento.dev, null); assert.equal(r.avisos[1].acompanhamento.evento, null);
  assert.equal(r.avisos[2].acompanhamento, undefined, "tipos antigos sem mudança");
  assert.ok(!JSON.stringify(r).includes("LIVRE"));
});

test("U12 lerEntrada: cada fonte que falta fica como 'pendente', a que falha como 'falha' (sem derrubar a consulta)", async () => {
  const e = await lerEntrada({ painel: async () => ({ ordens: [] }), resumo: async () => { throw new Error("x"); } }, AG);
  assert.deepEqual(e.fontes.map((f) => f.situacao), ["ok", "falha", "pendente", "pendente", "pendente"]);
  assert.deepEqual(e.sessoes, []);
});
