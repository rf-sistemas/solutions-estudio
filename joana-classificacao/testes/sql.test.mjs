// ORD-20261227-7N61AYDE · SQL em PostgreSQL 16 descartável (PGHOST/PGPORT; nunca o HML) e paridade JS/SQL. Dados fictícios.
// Rodar por rodar.sh (busca a função em uso, as mensagens e o sql-leitura no solutions-tests, privado).
import { test } from "node:test"; import assert from "node:assert/strict"; import { execFileSync } from "node:child_process"; import fs from "node:fs"; import path from "node:path";
const AQ = path.resolve(import.meta.dirname, ".."), LEI = process.env.SQL_LEITURA, DB = "classif_" + process.pid;
const psql = (sql, db = DB, ok = true) => { try { return execFileSync("psql", ["-X", "-q", "-tA", "-v", "ON_ERROR_STOP=1", "-d", db, "-c", sql], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim(); } catch (e) { if (ok) throw new Error(e.stderr); return "ERRO: " + e.stderr; } };
const arq = (f, ok = true) => psql(fs.readFileSync(f, "utf8"), DB, ok);
const Q = (t) => "$q$" + t + "$q$";
const novo = await import(path.join(process.env.FUNCAO, "intencao.mjs")), velho = await import(path.join(process.env.FUNCAO_ANTES, "intencao.mjs"));
const R521 = JSON.parse(fs.readFileSync(process.env.INCIDENTES, "utf8")), inc = [339, 373, 520].map((q) => R521.find((m) => m.seq === q).texto);   // dados reais, privados
const CORPUS = [...inc,
  "Encaminhe ao D1: tela de login, se o Bruno aprovar.", "Encaminhe ao D1: tela de login. Validado pelo titular.", "Encaminhe ao D1: tela de login, após validar em laboratório com o Bruno.",
  "Encaminhe ao D1: tela de login, mediante autorização do Renato.", "Encaminhe ao D1: tela de login, depende da aprovação do Bruno.", "Encaminhe ao D1: tela de login, sem ultrapassar autorizações. Só depois que o Bruno aprovar.",
  "Desenvolva a tela de login e, após a entrega, encaminhe ao D1.", "Encaminhe ao D1: tela de login, aguardando o ok do Bruno.", "Encaminhe ao D1: tela de login, quando o titular aprovar.",
  "Encaminhe ao D1: tela de login. Validar em laboratório se o Bruno liberar.", "Encaminhe ao D1: tela de login. Validar em laboratório, quando o Bruno liberar.",
  "Encaminhe ao D1: tela de login. Validar em laboratório, sem implantação.", "Desenvolva a calculadora. Encaminhe ao D1 e, depois da entrega, ao D3 para auditoria.",
  "Encaminhe ao D1: relatório do que depende da minha aprovação.", "Encaminhe ao D1: tela de login sem exceder as permissões vigentes.", "Encaminhe ao D1: tela de login, valide no laboratório.",
  "Encaminhe ao D1: tela de login. Isso depende da minha assinatura.", "Encaminhe ao D1: tela de login, sem violar autorizações, se o Bruno deixar.",
  "Encaminhe ao D1: tela de login, após a entrega ao D3, se o Bruno aprovar.", "Encaminhe ao D1: crie um botão de exportar na tela.", "Oi Joana, como está o pedido?",
  "Encaminhe ao D1: tela com validade de 30 dias.", "Encaminhe ao D1: validar CPF no cadastro.",
  "Encaminhe ao D1: tela de login depois que o Bruno validar em laboratório."];
const D3 = [   // YEB1XTEH: condição real que a regra anterior soltava (as duas primeiras são do parecer do D3)
  "Encaminhe ao D1: tela de login. O Bruno precisa testar e validar em laboratório primeiro.",
  "Encaminhe ao D1: tela de login. É o que depende da autorização do Renato.",
  "Encaminhe ao D1: tela de login. O titular vai revisar e validar em laboratório.",
  "Encaminhe ao D1: tela de login. É o que depende da aprovação do Bruno.",
  "Encaminhe ao D1: tela de login. É o que depende da sua assinatura.",
  "Encaminhe ao D1: tela de login. É o que depende da minha assinatura ou da autorização do Renato.",
  "Encaminhe ao D1: tela de login. É o que depende da minha assinatura e aprovação pelo Bruno."];
test.before(() => { execFileSync("createdb", ["-T", "template0", DB]); psql("create schema joana_memoria; create schema estudio_joana;"); for (const r of ["anon", "authenticated"]) psql(`do $$ begin create role ${r}; exception when duplicate_object then null; end $$`);
  for (const f of ["_enc_norm", "_enc_condicao", "_enc_comando"]) arq(path.join(LEI, f + ".sql")); });
test.after(() => execFileSync("dropdb", [DB]));
const sqlCond = (t) => psql(`select joana_memoria._enc_condicao(${Q(t)})`) === "t";

test("S-01 · antes: o banco e a função em uso concordam (e ambos acusam condição falsa nas 3 mensagens)", () => {
  for (const t of [...CORPUS, ...D3]) assert.equal(sqlCond(t), velho.condicao(t) !== null, t);
  for (const t of inc) assert.equal(sqlCond(t), true);
});
test("S-02 · enc_neutro.sql instala só sobre a base conferida; segunda vez PARA", () => {
  arq(path.join(AQ, "sql/enc_neutro.sql")); assert.match(arq(path.join(AQ, "sql/enc_neutro.sql"), false), /PARAR: _enc_condicao não é a base conferida/);
});
test("S-03 · depois: JS e SQL concordam frase a frase; as 3 mensagens deixam de ter condição; contraprovas continuam com condição", () => {
  for (const t of D3) { assert.equal(sqlCond(t), true, "condição real (banco): " + t); assert.notEqual(novo.condicao(t), null, "condição real (função): " + t); }
  for (const t of CORPUS) assert.equal(sqlCond(t), novo.condicao(t) !== null, "paridade: " + t);
  for (const t of inc) assert.equal(sqlCond(t), false, t);
  for (const k of [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 19, 20, 21, CORPUS.length - 1]) assert.equal(sqlCond(CORPUS[k]), true, "contraprova (condição): " + CORPUS[k]);
  for (const k of [14, 15, 16, 17, 18]) assert.equal(sqlCond(CORPUS[k]), false, "descrição/limite (não é condição): " + CORPUS[k]);
  for (const t of CORPUS.slice(-7, -1)) assert.equal(sqlCond(t), velho.condicao(t) !== null, "inalterada: " + t);
});
test("S-04 · 520: o banco aceita a autorização por comando (_enc_comando e sem condição), como a função", () => {
  assert.equal(psql(`select joana_memoria._enc_comando(${Q(inc[2])}) and not joana_memoria._enc_condicao(${Q(inc[2])})`), "t"); assert.equal(novo.comando(inc[2]), true);
  assert.equal(psql(`select joana_memoria._enc_comando(${Q(CORPUS[3])}) and not joana_memoria._enc_condicao(${Q(CORPUS[3])})`), "f");
});
test("S-05 · volta: _enc_condicao volta ao corpo exato do HML e _enc_neutro sai", () => {
  const base = fs.readFileSync(path.join(LEI, "_enc_condicao.sql"), "utf8").split("AS $function$")[1].split("$function$")[0];
  arq(path.join(AQ, "sql/enc_neutro_volta.sql"));
  assert.equal(psql("select prosrc from pg_proc where proname = '_enc_condicao'"), base.trim());
  assert.equal(psql("select md5(prosrc) from pg_proc where proname = '_enc_condicao'"), psql(`select md5(${Q(base)})`));
  assert.equal(psql("select count(*) from pg_proc where proname = '_enc_neutro'"), "0");
  arq(path.join(AQ, "sql/enc_neutro.sql"));   // e instala de novo depois da volta
});
const resp = (s) => R521.find((m) => m.seq === s).resposta;
const tela = (t) => psql(`select estudio_joana._texto_sem_registro(${Q(t)})`);
test("T-01 · antes (corpo do HML, md5 72f70947): a resposta definitiva vira «Mensagem registrada.» — o defeito", () => {
  arq(path.join(AQ, "sql/texto_sem_registro_volta.sql"));
  assert.equal(psql("select md5(prosrc) from pg_proc where proname = '_texto_sem_registro'"), "72f7094730b46f9313410e7f80b04ff0");
  assert.equal(tela(resp(520)), "Mensagem registrada."); assert.equal(tela(resp(522)), "Mensagem registrada.");
});
test("T-02 · depois: a resposta real aparece (inclusive a recusa); o que não é resposta continua escondido", () => {
  arq(path.join(AQ, "sql/texto_sem_registro.sql"));
  assert.equal(tela(resp(522)), "NÃO encaminhado. Motivo: limite de 9 encaminhamentos em 24 h atingido.");
  assert.match(tela(resp(520)), /^nada foi encaminhado ainda: o pedido traz uma condição \(«Validar em laboratório»\)\. Essa condição já foi cumprida/);
  assert.equal(tela("Registro: NÃO encaminhado. Motivo: o teto diário de encaminhamentos da Joana nativa foi atingido (9 usados nas últimas 24 h)."), "NÃO encaminhado. Motivo: o teto diário de encaminhamentos da Joana nativa foi atingido (9 usados nas últimas 24 h).");
  assert.equal(tela("Pronto, Carla.\nRegistro: tarefa TSK-20261227-ABC123; ordem ORD-20261227-XYZ98765 emitida (protocolo DEM-20261227-ABCDEFGH).\nCOMMIT: " + "a".repeat(40)), "Pronto, Carla.\ntarefa TSK-20261227-ABC123; ordem ORD-20261227-XYZ98765 emitida.");
  assert.equal(tela("PROTOCOLO: DEM-20261227-ABCDEFGH"), "Mensagem registrada.");   // v55: só técnico continua escondido
  assert.equal(tela("Oi Carla, recebi.\nRegistro: auditoria interna\nAcompanhe por aqui."), "Oi Carla, recebi.\nAcompanhe por aqui.");   // v55 A02: registro técnico continua fora
  { const P = "DEM-20261227-ABCDEFGH", o = `Oi Carla, recebi (protocolo ${P}) e já está com a equipe.\nENTREGA: repo=rf-sistemas/solutions-estudio ramo=entrega/ord-x commit=${"a1".repeat(20)}\nRegistro: auditoria interna\nVersão ${"b2".repeat(20)} conferida com o idem abc-${"0".repeat(24)} e o evento evt_est_${"0f".repeat(8)}.\nAcompanhe por aqui (${P}).`;
    assert.equal(tela(o), "Oi Carla, recebi e já está com a equipe.\nVersão conferida com o idem e o evento.\nAcompanhe por aqui."); }   // o texto exato do A02 do D4
  assert.equal(tela("Registro: janela do D1 aberta: ORD-20261227-AAAA1111, 6 acionamento(s), até 27/12 20:00."), "janela do D1 aberta: ORD-20261227-AAAA1111, 6 acionamento(s), até 27/12 20:00.");
  assert.equal(tela("Registro: missão NÃO registrada. Motivo: o plano precisa de 1 a 6 etapas válidas."), "missão NÃO registrada. Motivo: o plano precisa de 1 a 6 etapas válidas.");
  assert.equal(tela("Tudo certo, Carla. Até amanhã!"), "Tudo certo, Carla. Até amanhã!");
  assert.equal(tela("ENTREGA: commit " + "b".repeat(40) + "\nAUDITORIA: ok"), "Mensagem registrada.");
  assert.match(arq(path.join(AQ, "sql/texto_sem_registro.sql"), false), /PARAR: _texto_sem_registro não é a base conferida/);
  arq(path.join(AQ, "sql/texto_sem_registro_volta.sql")); assert.equal(psql("select md5(prosrc) from pg_proc where proname = '_texto_sem_registro'"), "72f7094730b46f9313410e7f80b04ff0");
});
