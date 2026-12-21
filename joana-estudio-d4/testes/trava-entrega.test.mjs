// D4 · Demanda nº 20 · v5.3 — VALIDAÇÃO da trava SQL ORIGINAL do D1 para o padrão obrigatório ENTREGA (solutions-estudio,
// v5.4: a versão MAIS RECENTE do D1 — ramo claude/d1-maestro-piloto, commit 040253f (FS-5 do parecer D3: E-4 só repositório de classe
// 'execucao', E-6 ramo = entrega/<código da ordem>, função com 3 argumentos); a 63a50e3 validada na v5.3 foi substituída por ela.
// Arquivos: protocolo/maestro/ciclo/sql/entrega_obrigatoria.sql + entrega.mjs. Nada é reescrito:
// a função pts_hml.d1_entrega_motivo é aplicada como está no commit (git show) e o trecho comentado que o D1 propôs para a op 'fase'
// de public.pts_central é descomentado LITERALMENTE e encaixado "logo depois de conferir que a ordem não está encerrada", numa cópia
// de laboratório da Central (template `base`, Postgres 16 local, dados fictícios). O escopo é o escopo.json do Registro do D7 (da249c4),
// o mesmo que o D1 usa nos testes dele. CONTRAPROVA: as recusas rodam também num banco SEM a trava e lá entram.
// Paridade tripla: trava SQL (pela op real) × conferirConclusao/lerEntrega do D1 (JS, mesmo commit) × leitor M-1 do canal do Estúdio
// (a expressão do sql/d4_joana_estudio.sql, avaliada pelo Postgres sobre o detalhe GRAVADO).
// ACHADOS (os testes passam quando o achado se reproduz; viram recomendação ao D1/Central, sem mexer no código dele):
//   F-1 a trava confere p->>'detalhe' inteiro, mas _fase grava left(detalhe, 2000): ENTREGA depois do caractere 2000 passa e some.
//   F-2 sem pts_hml.config 'registro_escopo' toda conclusão de executar é recusada (falha fechada) — pré-requisito da implantação.
//   F-4 o trecho fica na op 'fase' de pts_central; pts_central_v57('credencial_registrar') grava 'conclusao' por _fase sem passar por ele.
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync, execSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { banco, PSQL, hex, pid, CARLA } from "./apoio/banco.mjs";

const RAIZ = new URL("../../", import.meta.url).pathname, D4DIR = new URL("../", import.meta.url).pathname;
const GIT = process.env.D4_GIT || RAIZ, D1_TRAVA = "040253fed702354cfa3ceb362ed69587984deac2", D7_REGISTRO = "da249c4";
const ARQ_SQL = "protocolo/maestro/ciclo/sql/entrega_obrigatoria.sql";
const git = (...a) => execFileSync("git", ["-C", GIT, ...a], { encoding: "utf8", maxBuffer: 1 << 26 });
const ORIGINAL = git("show", `${D1_TRAVA}:${ARQ_SQL}`);
const ESCOPO = JSON.parse(git("show", `${D7_REGISTRO}:registro-agentes/escopo.json`));
const CANAL = readFileSync(join(D4DIR, "sql/d4_joana_estudio.sql"), "utf8");
const FIXTURE = execFileSync(process.execPath, [join(D4DIR, "testes/apoio/acessos-ficticios.mjs")], { encoding: "utf8" });
const SUF = (process.env.D4_DB || "d4").replace(/[^a-z0-9]/g, "");
const psql = (args, input) => execSync(`${PSQL} ${args}`, { input, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] });

// o trecho do D1, como está no comentário do arquivo: linhas "--   " entre "Trecho a encaixar" e "(o escopo entraria"
const linhas = ORIGINAL.split("\n"), i0 = linhas.findIndex((l) => l.startsWith("-- Trecho a encaixar")), i1 = linhas.findIndex((l) => l.startsWith("-- (o escopo"));
const TRECHO = linhas.slice(i0 + 1, i1).map((l) => l.replace(/^--/, "")).join("\n");
const ENCAIXE = /(\n[ \t]*if o\.estado in \('concluida','cancelada','recusada'\) then return [^\n]*ordem já encerrada[^\n]*\n)/;   // o da op 'fase'

function novoBanco(nome, { trava = false, escopo = trava } = {}) {
  const db = `te_${nome}_${SUF}`;
  psql(`-q -c "drop database if exists ${db}" -c "create database ${db} template base"`);
  psql(`-d ${db} -q -1 -v ON_ERROR_STOP=1 -f -`, CANAL); psql(`-d ${db} -q -v ON_ERROR_STOP=1 -f -`, FIXTURE);
  const b = banco(db);
  const central = b.run("select pg_get_functiondef('public.pts_central(text,jsonb)'::regprocedure)", false);
  if (trava) {
    psql(`-d ${db} -q -1 -v ON_ERROR_STOP=1 -f -`, ORIGINAL);
    assert.equal(central.split(ENCAIXE).length, 3, "um único ponto de encaixe");
    psql(`-d ${db} -q -1 -v ON_ERROR_STOP=1 -f -`, central.replace(ENCAIXE, `$1${TRECHO}\n`) + ";");
  }
  if (escopo) b.run(`insert into pts_hml.config (chave, valor) values ('registro_escopo', $e$${JSON.stringify(ESCOPO)}$e$::jsonb)
                     on conflict (chave) do update set valor = excluded.valor`, false);
  return { db, b, central };
}
const com = novoBanco("com", { trava: true }), sem = novoBanco("sem"), semEsc = novoBanco("semesc", { trava: true, escopo: false });

// o JS do D1 no mesmo commit (entrega.mjs) com o leitor que ele injeta (autonomia-d4/coordenacao/proximo-passo.mjs → lerEntrega)
const tmp = mkdtempSync(join(tmpdir(), "d4-te-")); mkdirSync(join(tmp, "r"));
execSync(`git -C ${GIT} archive ${D1_TRAVA} protocolo/maestro/ciclo/entrega.mjs autonomia-d4/coordenacao autonomia-d4/fila | tar -x -C ${join(tmp, "r")}`);
const { conferirConclusao } = await import(pathToFileURL(join(tmp, "r/protocolo/maestro/ciclo/entrega.mjs")).href);
const { lerEntrega } = await import(pathToFileURL(join(tmp, "r/autonomia-d4/coordenacao/proximo-passo.mjs")).href);
const codJs = (t, ordem) => { const r = conferirConclusao(t, { lerEntrega }, { escopo: ESCOPO, ordem }); return r.ok ? "ok" : r.erros[0].slice(0, 3); };

// o leitor M-1 do canal: a expressão EXATA do sql/d4_joana_estudio.sql, aplicada pelo Postgres
const M1 = CANAL.match(/ent := \(select t\.m\[1\] from regexp_matches\(coalesce\(r\.detalhe, ''\),\s*('[^']+'), 'g'\) with ordinality t\(m, i\)\s*order by t\.i desc limit 1\)/);
assert.ok(M1, "a expressão M-1 do canal foi encontrada");
const leCanal = (b, sqlTexto) => b.run(`select coalesce((select t.m[1] from regexp_matches(coalesce(${sqlTexto}, ''), ${M1[1]}, 'g') with ordinality t(m, i) order by t.i desc limit 1), '')`, false);

const C = "0123456789abcdef0123456789abcdef01234567", C2 = "fedcba9876543210fedcba9876543210fedcba98";
let ATUAL = "ORD-20261221-XXXXXXXX";   // a ordem em curso: o ramo padrão é o DELA (E-6)
const REPO = "rf-sistemas/solutions-estudio";
const L = (c = C, repo = REPO, ramo = "entrega/" + ATUAL.toLowerCase()) => `ENTREGA: repo=${repo} ramo=${ramo} commit=${c}`;
/** uma ordem (executar ao D1 por padrão) numa tarefa nova, já em execução */
function ordem(b, para = "dev1-claude", tipo = "executar") {
  const r = b.rpc("registrar", { pedido_id: pid(), projeto: "teste", solicitante: CARLA, solicitante_nome: "Carla Fictícia", texto: "Pedido fictício " + hex(6) });
  const t = b.criarTarefa(r.demanda, { protocolo: r.protocolo }); assert.equal(t.status, 201, JSON.stringify(t));
  const o = b.emitir(t.tarefa, para, tipo); ATUAL = o.codigo; for (const f of ["recebida", "execucao"]) b.fase(o.codigo, f, "", para === "desenvolvedor-3" ? "d3-hml" : "dev1-claude");
  return o;
}
/** conclui pela op real 'fase'; devolve status, código do motivo (E-n) e o que ficou gravado */
function concluir(b, o, detalhe, emissor = "dev1-claude") {
  const r = b.fase(o.codigo, "conclusao", detalhe, emissor);
  const estado = b.run(`select estado from pts_hml.ordens where ordem_id = '${o.codigo}'`, false);
  const gravado = b.run(`select coalesce(max(a.id), 0) from pts_hml.ordem_atividade a join pts_hml.ordens o on o.id = a.ordem where o.ordem_id = '${o.codigo}' and a.fase = 'conclusao'`, false);
  const cod = r.status === 201 ? "ok" : (r.erro?.match(/E-\d/)?.[0] ?? `status ${r.status}`);
  return { status: r.status, erro: r.erro, cod, estado, atividade: Number(gravado) };
}
const recusada = (x) => x.status === 422 && x.atividade === 0 && x.estado === "em_execucao";

// corpus: cada caso com o código que a regra do D1 dá (o mesmo esperado no SQL e no JS)
const CORPUS = [
  ["canônica", () => "Entrega fictícia pronta.\n" + L(), "ok"],
  ["outro repositório de execução (IAP)", () => L(C2, "rf-sistemas/ia-propria-solutions"), "ok"],
  ["texto antes e depois", () => "antes\n" + L() + "\ndepois", "ok"],
  ["espaço no fim", () => L() + "  ", "ok"],
  ["espaços antes (aceito pelo D1)", () => "  " + L(), "ok"],
  ["dois espaços entre campos", () => L().replace(" ramo=", "  ramo="), "ok"],
  ["tab entre campos", () => L().replace(" ramo=", "\tramo="), "ok"],
  ["linha repetida igual", () => L() + "\n" + L(), "ok"],
  ["CRLF", () => "feito\r\n" + L() + "\r\n", "ok"],
  ["sem linha", () => "Concluído; ver o ramo.", "E-1"],
  ["no meio da frase", () => "Pronto. Veja " + L(), "E-1"],
  ["sha curto (7)", () => L("0123456"), "E-3"],
  ["sha com 39", () => L(C.slice(0, 39)), "E-3"],
  ["sha maiúsculo", () => L(C.toUpperCase()), "E-3"],
  ["repo sem dono", () => L(C, "solutions-tests"), "E-3"],
  ["minúsculas", () => L().replace("ENTREGA:", "entrega:"), "E-3"],
  ["commit ausente", () => "ENTREGA: repo=rf-sistemas/solutions-tests ramo=entrega/x", "E-3"],
  ["NBSP entre campos", () => L().replace(" ramo=", "\u00a0ramo="), "E-3"],
  ["uma boa e uma ruim", () => L() + "\nENTREGA: repo=x ramo=y", "E-3"],
  ["duas entregas diferentes", () => L(C) + "\n" + L(C2), "E-2"],
  ["repositório de cliente", () => L(C, "cliente-ficticio/sistema"), "E-4"],
  ["repo autorizado fora do escopo", () => L(C, "rf-sistemas/contas-por-empresa"), "E-4"],
  ["ramo main", () => L(C, "rf-sistemas/solutions-estudio", "main"), "E-5"],
  ["ramo od* (glob)", () => L(C, "rf-sistemas/solutions-estudio", "od017-conversa"), "E-5"],
  ["ramo marco/* da IAP", () => L(C, "rf-sistemas/ia-propria-solutions", "marco/v0.1.30"), "E-5"],
  ["ramo de outra ordem (FS-5, E-6)", () => L(C, REPO, "claude/d4-x"), "E-6"],
  ["ramo entrega/ de OUTRA ordem", () => L(C, REPO, "entrega/ord-20261221-outraaaa"), "E-6"],
  ["repositório de auditoria do D3 (classe auditoria)", () => L(C, "rf-sistemas/solutions-tests"), "E-4"],
  ["repositório do canal (classe canal)", () => L(C, "rf-sistemas/maestro-canal"), "E-4"],
];

test("TE-0 os originais: a trava aplicada é byte a byte a do commit do D1; o trecho encaixado é o comentário dele, só descomentado", () => {
  assert.equal(createHash("sha256").update(ORIGINAL).digest("hex"), createHash("sha256").update(git("show", `${D1_TRAVA}:${ARQ_SQL}`)).digest("hex"));
  assert.match(TRECHO, /^\s+if p->>'fase' = 'conclusao' and o\.tipo = 'executar' then\n[\s\S]*d1_entrega_motivo\(p->>'detalhe', \(pts_hml\.cfg\('registro_escopo'\)\)::jsonb, o\.ordem_id\)[\s\S]*\n\s+end if;$/);
  assert.equal(TRECHO.split("\n").length, 4);
  const nova = com.b.run("select pg_get_functiondef('public.pts_central(text,jsonb)'::regprocedure)", false);
  assert.ok(nova.includes("d1_entrega_motivo"), "a Central do laboratório chama a função do D1");
  assert.ok(!sem.central.includes("d1_entrega_motivo") && !sem.b.run("select to_regprocedure('pts_hml.d1_entrega_motivo(text,jsonb,text)')::text", false), "contraprova sem trava");
  assert.ok(!/function[^(]*d1_entrega_motivo|d1_entrega_motivo\s*\(/.test(CANAL), "o canal do D4 não redefine nem chama a trava do D1");
});

test("TE-1 regras E-1..E-5 pela op real 'fase': cada caso dá o motivo do D1; recusa = 422, nada gravado, ordem segue em execução — contraprova: sem trava tudo entra", () => {
  for (const [nome, mk, esperado] of CORPUS) {
    const o = ordem(com.b), det = mk(), x = concluir(com.b, o, det);
    assert.equal(x.cod, esperado, `${nome}: ${JSON.stringify(x)}`);
    if (esperado === "ok") assert.deepEqual([x.status, x.estado], [201, "concluida"], nome);
    else { assert.ok(recusada(x), nome); assert.match(x.erro, /^conclusão sem ENTREGA válida: E-\d/); }
    if (esperado !== "ok") { const o2 = ordem(sem.b); assert.equal(concluir(sem.b, o2, mk()).status, 201, `contraprova ${nome}`); }
  }
});

test("TE-2 paridade tripla: trava SQL (op real) = conferirConclusao/lerEntrega do D1 (JS) e, no aceito, o canal (M-1) lê do GRAVADO o mesmo commit que o laço", () => {
  for (const [nome, mk, esperado] of CORPUS) {
    const o = ordem(com.b), det = mk();
    assert.equal(codJs(det, o.codigo), esperado, "JS do D1: " + nome);
    if (esperado !== "ok") continue;
    const x = concluir(com.b, o, det); assert.equal(x.cod, "ok", nome);
    const canal = leCanal(com.b, `(select detalhe from pts_hml.ordem_atividade where id = ${x.atividade})`);
    const gravado = com.b.run(`select detalhe from pts_hml.ordem_atividade where id = ${x.atividade}`, false);
    assert.equal(canal, lerEntrega(gravado)?.commit ?? "", "canal = laço: " + nome);
    assert.equal(canal, lerEntrega(det).commit, "o gravado diz o que foi aceito: " + nome);
  }
  const dois = L(C) + "\n" + L(C2);   // sem a trava (o HML de hoje), duas entregas: o canal lê a ÚLTIMA, como o laço
  assert.equal(leCanal(sem.b, `$t$${dois}$t$`), lerEntrega(dois).commit);
});

test("TE-3 não muda o resto: impedimento e andamento sem a linha; conclusão do auditar (PARECER) e do revisar sem ENTREGA; ordem encerrada segue 409", () => {
  const o = ordem(com.b);
  assert.equal(com.b.fase(o.codigo, "impedimento", "falta acesso (fictício)").status, 201);
  const a = ordem(com.b, "desenvolvedor-3", "auditar");
  assert.equal(concluir(com.b, a, `PARECER: APROVADO ordem=${a.codigo} commit=${C} parecer=rf-sistemas/solutions-tests@${C2}/p.md sha256=${"a".repeat(64)}`, "d3-hml").status, 201);
  const e = ordem(com.b); assert.equal(concluir(com.b, e, L()).status, 201);
  assert.equal(com.b.fase(e.codigo, "conclusao", "de novo, sem linha").status, 409, "a conferência de encerrada vem antes da trava");
});

test("ACHADO F-1: a trava confere o detalhe INTEIRO, mas a Central grava left(detalhe, 2000) — ENTREGA depois do corte passa e some do registro", () => {
  const o = ordem(com.b), longo = "x".repeat(1990) + "\n" + L();
  assert.equal(codJs(longo, o.codigo), "ok");
  const x = concluir(com.b, o, longo);
  assert.deepEqual([x.status, x.estado], [201, "concluida"], "a trava aceita");
  const gravado = com.b.run(`select detalhe from pts_hml.ordem_atividade where id = ${x.atividade}`, false);
  assert.equal(com.b.run(`select length(detalhe) from pts_hml.ordem_atividade where id = ${x.atividade}`, false), "2000"); assert.equal(lerEntrega(gravado), null, "o laço não acha a entrega no gravado");
  assert.equal(leCanal(com.b, `(select detalhe from pts_hml.ordem_atividade where id = ${x.atividade})`), "", "o solicitante vê 'andamento', não 'entrega'");
  assert.equal(com.b.run(`select pts_hml.d1_entrega_motivo(left($t$${longo}$t$, 2000), (pts_hml.cfg('registro_escopo'))::jsonb, '${o.codigo}')`, false).slice(0, 3), "E-3",
    "conferir left(p->>'detalhe', 2000) (o que fica gravado) fecharia o furo");
  assert.equal(concluir(com.b, ordem(com.b), L() + "\n" + "x".repeat(2100)).status, 201, "linha no começo sobrevive ao corte");
});

test("ACHADO F-2: sem pts_hml.config 'registro_escopo' toda conclusão de executar é recusada (E-4, falha fechada); o resto do fluxo segue", () => {
  const x = concluir(semEsc.b, ordem(semEsc.b), L());
  assert.ok(recusada(x)); assert.match(x.erro, /E-4 sem o escopo do Registro/);
  assert.equal(semEsc.b.fase(ordem(semEsc.b).codigo, "impedimento", "falta escopo (fictício)").status, 201);
  assert.equal(com.b.run("select count(*) from pts_hml.config where chave = 'registro_escopo'", false), "1");
});

test("ACHADO F-4: o trecho fica só na op 'fase' de pts_central — pts_central_v57('credencial_registrar') (também do service_role) grava 'conclusao' por _fase e conclui o executar sem ENTREGA", () => {
  const o = ordem(com.b);
  const r = com.b.js(`select public.pts_central_v57('credencial_registrar', jsonb_build_object('codigo','${o.codigo}','para','dev1-claude','emissor','dev1-claude','chave_id','k-ficticia','cifra','cifra-ficticia'))`);
  assert.equal(r.status, 201);
  assert.equal(com.b.run(`select estado from pts_hml.ordens where ordem_id = '${o.codigo}'`, false), "concluida", "concluída sem ENTREGA");
  assert.equal(Number(com.b.run(`select count(*) from pg_proc where prosrc ~ '_fase\\(' and prosrc ~ '''conclusao''' and proname like 'pts_central%'`, false)) >= 2, true,
    "há mais de uma função da Central que grava conclusão");
});

test("TE-4 volta sem perda: restaurar a op 'fase' original e tirar a função do D1 não apaga nem muda a atividade gravada", () => {
  const v = novoBanco("volta", { trava: true });
  concluir(v.b, ordem(v.b), L());
  const hash = () => v.b.run("select md5(string_agg(id || fase || coalesce(detalhe, '') || hash, ',' order by id)) from pts_hml.ordem_atividade", false);
  const antes = hash();
  for (let k = 0; k < 2; k++) {   // repetível
    psql(`-d ${v.db} -q -1 -v ON_ERROR_STOP=1 -f -`, v.central + ";\ndrop function if exists pts_hml.d1_entrega_motivo(text, jsonb, text);\ndelete from pts_hml.config where chave = 'registro_escopo';");
  }
  assert.equal(hash(), antes);
  assert.equal(v.b.run("select pg_get_functiondef('public.pts_central(text,jsonb)'::regprocedure)", false), v.central);
  assert.equal(concluir(v.b, ordem(v.b), "feito, sem linha").status, 201);
});
