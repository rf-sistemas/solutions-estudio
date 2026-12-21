// Maestro fase 3 — testes. Uso:
//   REGISTRO=<dir registro-agentes D7 da249c4> LEITURA=<leitura-hml-20261221.json> EVIDENCIA=<evidencias-git.json> node --test ciclo.test.mjs
// (LEITURA e EVIDENCIA ficam no solutions-tests, privado; PG16 em /usr/lib/postgresql/16/bin para a paridade SQL × JS)
import test from "node:test"; import assert from "node:assert/strict";
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import crypto from "node:crypto";
import { execFileSync } from "node:child_process"; import { fileURLToPath, pathToFileURL } from "node:url";
import { conferirConclusao, linhaEntrega } from "./entrega.mjs";
import { conciliar, vistaConciliada, pendentesDeConciliacao } from "./conciliacao.mjs";
import { encerrar, situacaoDaDemanda } from "./ciclo.mjs";
import { distribuir } from "../distribuicao/distribuicao.mjs";
import { simulado, H, ord } from "../distribuicao/cenarios.mjs";
import { classificarFila, conferirDuplicidade } from "../../../autonomia-d4/fila/classificar.mjs";
import { lerEntrega, lerAuditar, proximoPasso } from "../../../autonomia-d4/coordenacao/proximo-passo.mjs";
const AQUI = path.dirname(fileURLToPath(import.meta.url)), REG = process.env.REGISTRO;
const { avaliarAcionamento } = await import(pathToFileURL(path.join(REG, "registro-agentes/registro-core.mjs")).href);
const escopo = JSON.parse(fs.readFileSync(path.join(REG, "registro-agentes/escopo.json"), "utf8"));
const dep = { avaliarAcionamento, classificarFila, conferirDuplicidade, lerEntrega, lerAuditar, conferirConclusao, proximoPasso, distribuir };
const S40 = "31e9626a8de5f0bfc85fff0bab2b8885f0b00425", S40b = "e22bd687780451919f0b9817fd42856359318283";
const OK = `ENTREGA: repo=rf-sistemas/solutions-estudio ramo=claude/d1-maestro-distribuicao commit=${S40}`;
// corpus: [nome, texto, código esperado (null = ok)]
export const CORPUS = [
  ["válida", "Feito.\n" + OK, null], ["válida com espaços e tab", "x\n  ENTREGA:\trepo=rf-sistemas/solutions-estudio ramo=entrega/ord-x commit=" + S40 + "  ", null],
  ["repetida igual", OK + "\n" + OK, null], ["sem linha", "Entrega no ramo entrega/ord-x, commit " + S40, "E-1"],
  ["sha maiúsculo", OK.replace(S40, S40.toUpperCase()), "E-3"], ["sha curto", OK.replace(S40, S40.slice(0, 7)), "E-3"],
  ["minúscula no rótulo", OK.replace("ENTREGA:", "Entrega:"), "E-3"], ["NBSP", OK.replace(" ramo=", "\u00a0ramo="), "E-3"],
  ["form feed", OK.replace(" ramo=", "\framo="), "E-3"], ["duas diferentes", OK + "\n" + OK.replace(S40, S40b), "E-2"],
  ["uma boa e uma ruim", OK + "\nENTREGA: repo=x ramo=y", "E-3"], ["fora do escopo", OK.replace("rf-sistemas/solutions-estudio", "rf-sistemas/contas-por-empresa"), "E-4"],
  ["ramo main", OK.replace("claude/d1-maestro-distribuicao", "main"), "E-5"], ["ramo od016 (glob od*)", OK.replace("claude/d1-maestro-distribuicao", "od016"), "E-5"],
  ["maestro-canal entrega/* protegido", OK.replace("rf-sistemas/solutions-estudio ramo=claude/d1-maestro-distribuicao", "rf-sistemas/maestro-canal ramo=entrega/ord-x"), "E-5"],
  ["AUDITAR ENTREGA não conta", `AUDITAR ENTREGA: repo=rf-sistemas/solutions-estudio ramo=x commit=${S40} execucao=ORD-1`, "E-1"],
];
const cod = (r) => (r.ok ? null : r.erros[0].slice(0, 3));

test("CT-1 linhaEntrega monta o padrão e recusa campo inválido (não conserta)", () => {
  assert.equal(linhaEntrega({ repo: "rf-sistemas/solutions-estudio", ramo: "claude/d1-maestro-distribuicao", commit: S40 }), OK);
  for (const bad of [{ repo: "x", ramo: "r", commit: S40 }, { repo: "a/b", ramo: "r s", commit: S40 }, { repo: "a/b", ramo: "r", commit: S40.slice(0, 39) }, { repo: "a/b", ramo: "r", commit: S40.toUpperCase() }])
    assert.throws(() => linhaEntrega(bad));
});
test("CT-2 conferirConclusao: cada caso do corpus no código certo; sem escopo falha fechado", () => {
  for (const [nome, t, esperado] of CORPUS) assert.equal(cod(conferirConclusao(t, dep, { escopo })), esperado, nome);
  assert.equal(cod(conferirConclusao("x\n" + OK, dep, {})), "E-4"); assert.match(conferirConclusao(OK, dep, {}).erros[0], /sem o escopo do Registro/);
  assert.deepEqual(conferirConclusao(OK, dep, { escopo }).entrega, { repo: "rf-sistemas/solutions-estudio", ramo: "claude/d1-maestro-distribuicao", commit: S40 });
});

// ---------- Maestro reconhece (fase 1 com a fase 3 ligada) ----------
const devs = [{ id: "x1", apelido: "X1" }, { id: "x3", apelido: "X3" }];
const reg = [simulado("x1", "X1", "executor", ["executar"]), simulado("x3", "X3", "auditor", ["auditar"])];
const esp = { x1: { areas: ["backend"] }, x3: { areas: ["auditoria"] } };
const DM = { id: "Z-1", titulo: "z", prioridade: 1, criada_em: H(1), tarefa: "TSK-20261221-ZZZ001", finalidade: "execucao", area: "backend", tipo: "executar" };
const rodar = (detalhe) => distribuir({ desenvolvedores: devs, especialidades: esp, registro: reg, painel: { ordens: [] }, janela: { x1: true, x3: true }, demandas: [DM], escopo, lido_em: H(5),
  conclusoes: [{ ordem: "ORD-20261221-ZZZZZ001", tarefa: DM.tarefa, finalidade: "execucao", para: "x1", detalhe }] }, dep, new Date(H(5)));
test("CT-3 Maestro reconhece a ENTREGA válida: demanda entregue, auditoria aberta e sugerida ao auditor (nunca ao autor)", () => {
  const r = rodar("feito\n" + OK);
  assert.equal(r.andamento.find((a) => a.demanda === "Z-1").situacao, "entregue");
  assert.match(r.andamento.find((a) => a.demanda === "Z-1").entrega, /rf-sistemas\/solutions-estudio@31e9626/);
  assert.deepEqual(r.sugestoes.map((s) => [s.agente, s.demanda]), [["x3", "Z-1-AUD1"]]);
});
test("CT-4 Maestro NÃO reconhece conclusão fora do padrão: demanda em decisão com o código do erro, sem reatribuir nem abrir auditoria", () => {
  for (const [nome, t, esperado] of CORPUS.filter((c) => c[2])) {
    const r = rodar(t), a = r.andamento.find((x) => x.demanda === "Z-1");
    assert.equal(a.situacao, "em_decisao", nome); assert.ok(a.motivo.includes(esperado), nome + ": " + a.motivo);
    assert.ok(r.impedimentos.some((i) => i.tipo === "conclusao_sem_entrega" && i.demanda === "Z-1"), nome);
    assert.deepEqual(r.sugestoes, [], nome);
  }
});

// ---------- ciclo completo ----------
const demo = await import(pathToFileURL(path.join(AQUI, "ciclo-demo.mjs")).href);
test("CT-5 ciclo completo: etapas na ordem, correção, aprovação independente, decisão do Renato, encerrada e idempotente", () => {
  assert.deepEqual(demo.rodadas.map((r) => r.etapa), ["1-emitir-d1", "2-aguardar-d1", "3-encaminhar-d3", "4-aguardar-d3", "5-devolver-d1", "3-encaminhar-d3", "fim-aprovado", "encerramento"]);
  assert.deepEqual(demo.rodadas.map((r) => r.demanda), ["pendente", "em_execucao", "entregue_aguardando_auditoria", "em_auditoria", "em_correcao", "entregue_aguardando_auditoria", "aprovada_pelo_auditor", "encerrada"]);
  assert.equal(demo.rodadas[1].agentes.D1, "trabalhando"); assert.equal(demo.rodadas[3].agentes.D3, "trabalhando");
  assert.deepEqual([demo.rodadas.at(-1).agentes.D1, demo.rodadas.at(-1).agentes.D3], ["disponivel", "disponivel"]);
  assert.equal(demo.antes.situacao, "aguardando_renato"); assert.equal(demo.final.situacao, "encerrada"); assert.equal(demo.final.trilha.commit, demo.COMMIT_2);
  assert.deepEqual(demo.idempotente, { sugestoes: 0, passo: "fim-aprovado", ignoradas: 4, demanda: "encerrada" });
  // o próprio Maestro (estado salvo em texto entre os passos) acompanha o D4 passo a passo
  assert.deepEqual(demo.maestroLog.map((m) => m.demanda), ["pendente", "pendente", "entregue", "entregue", "em_correcao", "entregue", "aprovada_pelo_auditor", "encerrada", "encerrada"]);
  assert.deepEqual(demo.maestroLog.map((m) => m.sugestoes.join(",")), ["D1: DM-CICLO", "", "D3: DM-CICLO-AUD1", "", "D1: DM-CICLO-COR1", "D3: DM-CICLO-AUD2", "", "", ""]);
  assert.match(demo.ORD.B.texto, new RegExp(`AUDITAR ENTREGA: repo=rf-sistemas/solutions-estudio ramo=claude/d1-maestro-distribuicao commit=${demo.COMMIT_1} execucao=${demo.ORD.A.codigo}`));
  assert.match(demo.ORD.C.texto, /^\[finalidade: correcao-1\]/);
});
test("CT-6 encerramento só com aprovação independente + decisão do Renato sobre a MESMA referência e o MESMO commit", () => {
  const p = proximoPasso(demo.painelFinal, demo.TAREFA, new Date(H(30)), { autoria: { [demo.COMMIT_1]: { verificado: true, d3: false }, [demo.COMMIT_2]: { verificado: true, d3: false } }, autenticidade: { [demo.ORD.B.codigo]: { autenticado: true }, [demo.ORD.D.codigo]: { autenticado: true } } });
  const d = demo.decisao, enc = (ds, pp = p) => encerrar(demo.DEMANDA, pp, ds, dep, demo.painelFinal);
  assert.equal(enc([d]).situacao, "encerrada");
  assert.equal(enc([{ ...d, commit: demo.COMMIT_1 }]).encerrada, false, "commit diferente do auditado");
  assert.equal(enc([{ ...d, referencia: demo.ORD.B.codigo }]).encerrada, false, "referência diferente");
  assert.equal(enc([{ ...d, resultado: "rejeitar" }]).encerrada, false, "Renato rejeitou");
  for (const por of ["joana", "desenvolvedor-3", "dev1-claude"]) assert.equal(enc([{ ...d, por }]).encerrada, false, "decisão de " + por);
  assert.equal(enc([d], { ...p, etapa: "4-aguardar-d3", acao: "aguardar" }).encerrada, false, "sem aprovação independente");
  // sem autenticidade Ed25519 da aprovação (V-5) o D4 não chega ao fim-aprovado → não encerra
  const semV5 = proximoPasso(demo.painelFinal, demo.TAREFA, new Date(H(30)), { autoria: { [demo.COMMIT_2]: { verificado: true, d3: false } } });
  assert.equal(enc([d], semV5).encerrada, false);
  assert.equal(situacaoDaDemanda({ etapa: "parecer-divergente" }), "em_decisao");
});

// ---------- conciliação das conclusões antigas (dados reais) ----------
const LEIT = process.env.LEITURA ? JSON.parse(fs.readFileSync(process.env.LEITURA, "utf8")) : null, EVID = process.env.EVIDENCIA ? JSON.parse(fs.readFileSync(process.env.EVIDENCIA, "utf8")) : null;
const painelReal = LEIT?.rpc["pts_central:painel{dias:14}"];
test("CT-7 conciliação REAL: as 14 conclusões sem ENTREGA conciliadas por evidência do git; histórico intocado", () => {
  const antes = JSON.stringify(painelReal);
  assert.equal(pendentesDeConciliacao(painelReal, dep, { escopo }).length, 14);
  const c = conciliar(painelReal, EVID, dep, { escopo });
  assert.deepEqual(c.resumo, { conciliada: 14 });
  for (const i of c.itens) {
    assert.match(i.proposta, /^ENTREGA-CONCILIADA: repo=rf-sistemas\/solutions-estudio ramo=entrega\/ord-\S+ commit=[0-9a-f]{40} ordem=ORD-\S+ evidencia=[0-9a-f]{64}$/);
    assert.equal(i.entrega.ramo, "entrega/" + i.codigo.toLowerCase());
    assert.equal(lerEntrega(i.proposta), null, "a proposta não pode ser lida como ENTREGA original");
  }
  assert.equal(JSON.stringify(painelReal), antes, "o painel real mudou");
  const { sha256, ...corpo } = EVID;
  assert.equal(crypto.createHash("sha256").update(JSON.stringify(corpo, null, 1)).digest("hex"), sha256, "evidência adulterada");
});
test("CT-8 visão conciliada: só com aceite (Joana/Renato) e mesmo commit; o D4 passa a reconhecer a entrega antiga", () => {
  const c = conciliar(painelReal, EVID, dep, { escopo }), i = c.itens.find((x) => x.codigo === "ORD-20261218-H0ATTCKD"), t = "TSK-20261217-MRRZGC";
  const comHist = (p) => ({ ...p, historico: { tarefa: t, completo: true, total: p.ordens.length } });   // só para a prova: a tarefa cabe nos 14 dias
  assert.equal(proximoPasso(comHist(painelReal), t, new Date("2026-12-21T04:00:00Z")).etapa, "entrega-sem-vinculo");
  for (const ac of [[], [{ codigo: i.codigo, commit: S40, por: "renato", em: "x" }], [{ codigo: i.codigo, commit: i.entrega.commit, por: "dev1-claude", em: "x" }]])
    assert.deepEqual(vistaConciliada(painelReal, c, ac).conciliadas, []);
  const v = vistaConciliada(painelReal, c, [{ codigo: i.codigo, commit: i.entrega.commit, por: "renato", em: "2026-12-21T04:00:00Z" }]);
  assert.deepEqual(v.conciliadas, [i.codigo]);
  const p = proximoPasso(comHist(v.painel), t, new Date("2026-12-21T04:00:00Z"));
  assert.equal(p.etapa, "conferir-autoria"); assert.equal(p.conferir.entrega.commit, i.entrega.commit);
  assert.ok(!JSON.stringify(painelReal).includes("conciliação MAESTRO"), "a visão vazou para o painel real");
});
test("CT-9 conciliação recusa o que não comprova (sintético): ramo de outra ordem, commit fora do ramo, sem citação, sha curto ambíguo", () => {
  const o = (id, cod, det) => ({ id, codigo: cod, para: "dev1-claude", tarefa: "TSK-20261221-ZZZ009", tipo: "executar", estado: "concluida", atividade: [{ fase: "conclusao", detalhe: det }] });
  const p = { ordens: [o(1, "ORD-20261221-AAAAAAAA", `ramo entrega/ord-20261221-bbbbbbbb commit ${S40}`), o(2, "ORD-20261221-CCCCCCCC", `ramo entrega/ord-20261221-cccccccc commit ${S40b}`),
    o(3, "ORD-20261221-DDDDDDDD", "testes passaram"), o(4, "ORD-20261221-EEEEEEEE", "ramo entrega/ord-20261221-eeeeeeee commit abcdef1")] };
  const ev = { lido_em: "t", sha256: "f".repeat(64), ramos: { "rf-sistemas/solutions-estudio": { "entrega/ord-20261221-bbbbbbbb": S40, "entrega/ord-20261221-cccccccc": S40, "entrega/ord-20261221-eeeeeeee": S40 } },
    commits: { [S40]: { repo: "rf-sistemas/solutions-estudio", existe: true, autor: "x", d3: false, contido_em: ["entrega/ord-20261221-bbbbbbbb", "entrega/ord-20261221-cccccccc"] },
      [S40b]: { repo: "rf-sistemas/solutions-estudio", existe: true, autor: "x", d3: false, contido_em: [] }, ["abcdef1" + "0".repeat(33)]: { repo: "rf-sistemas/solutions-estudio", existe: true, contido_em: [] }, ["abcdef1" + "1".repeat(33)]: { repo: "rf-sistemas/solutions-estudio", existe: true, contido_em: [] } } };
  const r = Object.fromEntries(conciliar(p, ev, dep, { escopo }).itens.map((i) => [i.codigo, [i.situacao, i.verificacoes.filter((v) => !v.ok).map((v) => v.id)]]));
  assert.deepEqual(r, { "ORD-20261221-AAAAAAAA": ["parcial", ["C-6"]], "ORD-20261221-CCCCCCCC": ["parcial", ["C-5"]], "ORD-20261221-DDDDDDDD": ["sem_evidencia", ["C-1"]], "ORD-20261221-EEEEEEEE": ["sem_evidencia", ["C-2", "C-4", "C-5"]] });
  const d3 = { ...ev, commits: { ...ev.commits, [S40]: { ...ev.commits[S40], d3: true } } };
  assert.equal(conciliar({ ordens: [p.ordens[0]].map((x) => ({ ...x, codigo: "ORD-20261221-BBBBBBBB" })) }, d3, dep, { escopo }).itens[0].situacao, "parcial");
});

// ---------- paridade da trava SQL (proposta, PG16 local descartável) ----------
const PG = "/usr/lib/postgresql/16/bin";
test("CT-10 paridade SQL × JS da trava ENTREGA (PG16 local descartável; nada no HML)", { skip: !fs.existsSync(PG + "/initdb") }, () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "pg-entrega-")), port = String(55000 + Math.floor(Math.random() * 900));
  const run = (bin, ...a) => execFileSync(path.join(PG, bin), a, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 60000, uid: process.getuid() === 0 ? 65534 : undefined });
  fs.chmodSync(d, 0o777);
  try {
    run("initdb", "-D", d + "/db", "-A", "trust", "-U", "t", "-E", "UTF8", "--locale=C");
    // -l: o postgres não herda os pipes (senão execFileSync espera para sempre)
    execFileSync(path.join(PG, "pg_ctl"), ["-D", d + "/db", "-l", d + "/pg.log", "-o", `-p ${port} -k ${d} -c listen_addresses=`, "-w", "-t", "30", "start"],
      { stdio: "ignore", timeout: 60000, uid: process.getuid() === 0 ? 65534 : undefined });
    const psql = (sql) => run("psql", "-h", d, "-p", port, "-U", "t", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-qAt", "-c", sql).trim();
    psql("create schema pts_hml"); run("psql", "-h", d, "-p", port, "-U", "t", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-q", "-f", path.join(AQUI, "sql/entrega_obrigatoria.sql"));
    const lit = (s) => "convert_from(decode('" + Buffer.from(s, "utf8").toString("hex") + "','hex'),'UTF8')";
    const esc = lit(JSON.stringify(escopo)) + "::jsonb";
    for (const [nome, t, esperado] of CORPUS) {
      const sql = psql(`select coalesce(left(pts_hml.d1_entrega_motivo(${lit(t)}, ${esc}), 3), 'ok')`);
      assert.equal(sql, esperado ?? "ok", "SQL: " + nome);
      assert.equal(cod(conferirConclusao(t, dep, { escopo })) ?? "ok", sql, "paridade: " + nome);
    }
    assert.equal(psql(`select left(pts_hml.d1_entrega_motivo(${lit(OK)}, null), 3)`), "E-4");
  } finally { try { execFileSync(path.join(PG, "pg_ctl"), ["-D", d + "/db", "-m", "immediate", "-w", "stop"], { stdio: "ignore", timeout: 60000, uid: process.getuid() === 0 ? 65534 : undefined }); } catch {} fs.rmSync(d, { recursive: true, force: true }); }
});
