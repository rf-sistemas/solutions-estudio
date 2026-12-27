// D2 → Solutions Estúdio, ponta a ponta no laboratório. Rodar: bash integracao-d2/laboratorio/rodar.sh
import { test, before, after } from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs"; import path from "node:path"; import { execFileSync } from "node:child_process";
import * as L from "./apoio.mjs"; const { D1, D2, S1, S2, S3, novo, ordem, vai, iniciar, executar, reservar, fase, entregar, concluir, estado, fases, reservas } = L, eq = assert.deepEqual;
before(L.abrir); after(L.fechar);
const comeca = async (b, ag, o, s) => { const i = await iniciar(ag, s); eq([i.recebida?.codigo, i.recebida?.status], [o.codigo, 201], JSON.stringify(i)); const f = await executar(ag, o, s); assert.equal(f.status, 201, JSON.stringify(f)); return f; };
const HIST = { ordem_id: "ORD-20261227-AAAAAAAA", atividade: 1, intencao: 1, para: D2, tipo: "executar", finalidade: "x", commit_alvo: "x", texto: "x", em: "2026-12-27T00:00:00Z" };
const dump = (b) => b.run("select md5(string_agg(p.oid::regprocedure || pg_get_functiondef(p.oid) || coalesce(p.proacl::text, ''), '' order by p.oid::regprocedure::text)) from pg_proc p where p.prokind = 'f' and p.pronamespace in (select oid from pg_namespace where nspname in ('joana_memoria', 'pts_hml', 'public'))") + b.run("select md5(string_agg(conrelid::regclass || conname || pg_get_constraintdef(oid), '' order by conrelid::regclass::text, conname)) from pg_constraint where connamespace = 'joana_memoria'::regnamespace");

test("LI-01 ciclo do D2: iniciar, abrir, reservar, entregar, concluir e nota, tudo aceito pela Central real com o selo d2-hml", async () => {
  const b = await novo(), o = await ordem(b, D2), f = await comeca(b, D2, o); assert.equal(f.tarefa.status, 200); eq(estado(b, o.codigo), "em_execucao");
  eq((await reservar(D2, o, ["pasta:b/"])).status, 201); eq(reservas(), [o.codigo]);
  const c = await concluir(D2, o, entregar(o, { "b/y.mjs": "D2\n" })); eq([c.status, c.reserva_solta, c.aviso_recursos], [201, true, undefined], JSON.stringify(c)); eq([estado(b, o.codigo), reservas()], ["concluida", []]);
  eq(fases(b, o.codigo), ["recebida", "sessao_iniciada", "execucao", "conclusao"].map((x) => [x, "d2-hml", S2])); eq([...new Set(L.recebeu.filter((x) => x.selo).map((x) => x.selo))], ["d2-hml"]);
  const t = await vai(D2, { acao: "tarefa", tarefa: o.tarefa }), n = await vai(D2, { acao: "nota", tarefa: o.tarefa, seq_esperada: t.d.proximo_seq, texto: "[D2 rotina] ok" }); eq(n.status, 201, JSON.stringify(n)); });

test("LI-02 paralelo: D1 e D2 na mesma rodada da ponte, cada um com a sua ordem, sessão, selo e arquivos; as entregas se juntam", async () => {
  const b = await novo(), x = await ordem(b, D1), y = await ordem(b, D2); await comeca(b, D1, x); await comeca(b, D2, y);
  const ids = [await L.pedir(D1, { acao: "reservar", codigo: x.codigo, recursos: ["pasta:a/"] }), await L.pedir(D2, { acao: "reservar", codigo: y.codigo, recursos: ["pasta:b/"] })]; await L.rodada(); eq([L.abre(D1, ids[0]).status, L.abre(D2, ids[1]).status], [201, 201]); eq(reservas(), [x.codigo, y.codigo].sort());
  const cx = entregar(x, { "a/x.mjs": "D1\n" }), cy = entregar(y, { "b/y.mjs": "D2\n" }); eq([(await concluir(D2, y, cy)).status, (await concluir(D1, x, cx)).status], [201, 201]);
  eq([fases(b, x.codigo).every((f) => f[1] === D1 && f[2] === S1), fases(b, y.codigo).every((f) => f[1] === "d2-hml" && f[2] === S2)], [true, true]);
  L.g(L.OBRA, "checkout", "-qf", "main"); for (const o of [x, y]) L.g(L.OBRA, "merge", "-q", "--no-edit", o.ramo); eq(["a/x.mjs", "b/y.mjs"].map((f) => fs.readFileSync(path.join(L.OBRA, f), "utf8")), ["D1\n", "D2\n"]); });

test("LI-03 identidade: um não vê nem grava na ordem do outro", async () => {
  const b = await novo(), x = await ordem(b, D1), y = await ordem(b, D2), i = await iniciar(D2); eq(i.ordens.d.ordens.map((o) => o.codigo), [y.codigo]); eq((await iniciar(D1)).ordens.d.ordens.map((o) => o.codigo), [x.codigo]);
  eq([(await fase(D2, x, "impedimento")).status, (await fase(D1, y, "impedimento")).status], [404, 404]); eq([estado(b, x.codigo), estado(b, y.codigo)], ["recebida", "recebida"]); });

test("LI-04 mesmo arquivo: o D2 recebe 409 com quem está usando; quando o D1 conclui, o D2 reserva", async () => {
  const b = await novo(), x = await ordem(b, D1), y = await ordem(b, D2); await comeca(b, D1, x); await comeca(b, D2, y); eq((await reservar(D1, x, ["pasta:a/"])).status, 201);
  const r = await reservar(D2, y, ["arquivo:a/x.mjs", "pasta:b/"]); eq([r.status, r.conflitos[0].ordem, r.conflitos[0].agente, r.conflitos[0].recursos], [409, x.codigo, D1, ["arquivo:a/x.mjs"]]); eq(reservas(), [x.codigo]);
  eq((await concluir(D1, x, entregar(x, { "a/x.mjs": "D1\n" }))).status, 201); eq((await reservar(D2, y, ["arquivo:a/x.mjs"])).status, 201);
  const fora = await concluir(D2, y, entregar(y, { "b/y.mjs": "fora\n" })); eq([fora.status, fora.fora, estado(b, y.codigo)], [409, ["b/y.mjs"], "em_execucao"]); });

test("LI-05 mesma tarefa: com ordem do D1 aberta, a Central real não aceita a do D2 (trava do D6)", async () => {
  const b = await novo(), x = await ordem(b, D1); await assert.rejects(ordem(b, D2, { tarefa: x.tarefa }), /TAREFA OCUPADA/); });

test("LI-06 C4 com o D2: link simbólico no lugar da reserva não faz a ponte apagar nada fora da pasta", async () => {
  const b = await novo(), y = await ordem(b, D2); await comeca(b, D2, y); const alvo = path.join(L.T, "fora"); fs.rmSync(alvo, { recursive: true, force: true }); L.escreve(alvo, "importante.json", "{}"); L.escreve(L.DADOS, "ponte/reservas/.k", ""); fs.symlinkSync(alvo, path.join(L.DADOS, "ponte/reservas/ORD-20261227-ZZZZZZZZ.json"));
  const r = await reservar(D2, y, ["pasta:b/"]); eq(r.status, 201, JSON.stringify(r)); eq(fs.readFileSync(path.join(alvo, "importante.json"), "utf8"), "{}"); eq(reservas(), [y.codigo]);
  fs.rmSync(path.join(L.DADOS, "ponte/reservas"), { recursive: true }); fs.symlinkSync(alvo, path.join(L.DADOS, "ponte/reservas")); const s = await reservar(D2, y, ["pasta:b/"]); assert.match(s.erro, /não é pasta de verdade/); eq(fs.readdirSync(alvo), ["importante.json"]); });

test("LI-07 C5 com o D2: ordem impedida e reaberta por ordem assinada; a sessão nova abre por 'fase', reserva e conclui, e a antiga não", async () => {
  const b = await novo(), y = await ordem(b, D2); await comeca(b, D2, y); eq((await reservar(D2, y, ["pasta:b/"])).status, 201); eq((await fase(D2, y, "impedimento")).reserva_solta, true); eq([estado(b, y.codigo), reservas()], ["impedida", []]);
  await L.controle(b, "reabrir", y.codigo); for (const f of ["recebida", "sessao_iniciada", "execucao"]) eq((await fase(D2, y, f, "x", S3)).status, 201, f);
  eq((await reservar(D2, y, ["pasta:b/"], S2)).status, 409); eq((await reservar(D2, y, ["pasta:b/"], S3)).status, 201); const c = entregar(y, { "b/y.mjs": "D2\n" }); eq((await concluir(D2, y, c, S2)).status, 409); eq((await concluir(D2, y, c, S3)).status, 201); eq(estado(b, y.codigo), "concluida"); });

test("LI-08 modos: desligado (como nasce) conclui sem reserva; avisar conclui com aviso; exigir barra sem gravar na Central", async () => {
  eq(JSON.parse(fs.readFileSync(path.join(L.V2, "recursos-modo.json"), "utf8")).modo, "desligado"); const b = await novo({ m: "desligado" });
  const y = await ordem(b, D2); await comeca(b, D2, y); assert.match((await reservar(D2, y, ["pasta:b/"])).erro, /desligada/); eq((await concluir(D2, y, entregar(y, { "b/y.mjs": "1a\n" }))).status, 201);
  L.modo("avisar"); const z = await ordem(b, D2); await comeca(b, D2, z); const a = await concluir(D2, z, entregar(z, { "b/y.mjs": "2a\n" })); eq(a.status, 201); assert.match(a.aviso_recursos.erro, /não tem reserva/);
  L.modo("exigir"); const w = await ordem(b, D2); await comeca(b, D2, w); const e = await concluir(D2, w, entregar(w, { "b/y.mjs": "3a\n" })); eq([e.status, estado(b, w.codigo)], [409, "em_execucao"]); assert.match(e.erro, /não registrada/); });

// ------------------------------------------------------------------ nascimento, prontidão e recuperação (RECUPERACAO.md)
test("RE-01 instalado e desligado: o D2 é recusado pela Central, nada é gravado, e o D1 trabalha normalmente", async () => {
  const b = await novo({ ligado: false, m: "desligado" }), x = await ordem(b, D1), i = await iniciar(D2); eq([i.ordens?.status, i.recebida ?? null], [401, null], JSON.stringify(i)); await comeca(b, D1, x); eq((await concluir(D1, x, entregar(x, { "a/x.mjs": "D1\n" }))).status, 201); });

test("RE-02 parar o D2 no meio (desligar.sql): ele não grava mais, o D1 conclui; a reserva dele segura só o que declarou; para religar, primeiro se cancela a ordem dele, e aí a reserva solta", async () => {
  const b = await novo(), x = await ordem(b, D1), y = await ordem(b, D2); await comeca(b, D1, x); await comeca(b, D2, y); eq((await reservar(D2, y, ["pasta:b/"])).status, 201); assert.ok(!b.arq("desligar").startsWith("ERRO"));
  eq((await fase(D2, y, "impedimento")).status, 401); eq(estado(b, y.codigo), "em_execucao"); eq((await reservar(D1, x, ["pasta:a/"])).status, 201); eq((await reservar(D1, x, ["pasta:a/", "pasta:b/"])).status, 409, "na dúvida a reserva do D2 continua até vencer");
  eq((await concluir(D1, x, entregar(x, { "a/x.mjs": "D1\n" }))).status, 201); const r = L.ligar(b); assert.match(r, /há ordem do D2 em curso/, "ligar.sql não religa com ordem aberta");
  await L.controle(b, "cancelar", y.codigo); eq(estado(b, y.codigo), "cancelada"); const z = await ordem(b, D1); await comeca(b, D1, z); eq((await reservar(D1, z, ["pasta:b/"])).status, 409, "com o D2 desligado a ponte não consegue perguntar por ele"); assert.ok(!L.ligar(b).startsWith("ERRO")); const s = await reservar(D1, z, ["pasta:b/"]); eq([s.status, s.soltas], [201, [y.codigo]]); });

test("RE-03 com ordem do D2 presa e D2 desligado: reserva em 'desligado' libera o D1 na hora, sem apagar nada", async () => {
  const b = await novo(), x = await ordem(b, D1), y = await ordem(b, D2); await comeca(b, D1, x); await comeca(b, D2, y); await reservar(D2, y, ["pasta:b/"]); b.arq("desligar"); L.modo("desligado"); eq((await concluir(D1, x, entregar(x, { "b/y.mjs": "D1\n" }))).status, 201); eq(reservas(), [y.codigo]); });

test("RE-04 segredos do D2 ausentes na ponte, ou identidade desligada: só o D2 para", async () => {
  const b = await novo(), x = await ordem(b, D1), y = await ordem(b, D2); await comeca(b, D2, y); L.est.segredos = { PTS_D2_TOKEN: "", PTS_D2_HMAC: "" }; const s = await vai(D2, { acao: "ordens" }); assert.match(s.recusado ?? s.erro, /segredo|abrir o pedido/); await comeca(b, D1, x);
  L.est.segredos = {}; L.identidade(D2, false); assert.match((await vai(D2, { acao: "ordens" })).recusado, /ainda não liberada/); eq((await concluir(D1, x, "0".repeat(40))).status, 409); eq((await reservar(D1, x, ["pasta:a/"])).status, 201); eq((await concluir(D1, x, entregar(x, { "a/x.mjs": "D1\n" }))).status, 201);
  L.identidade(D2, true); eq((await fase(D2, y, "impedimento")).status, 201, "o D2 volta de onde parou"); });

test("RE-05 credencial do D2 trocada no registro (vazou): o token antigo deixa de valer na hora", async () => {
  const b = await novo(), y = await ordem(b, D2); await comeca(b, D2, y); b.run(`update pts_hml.emissores set token_sha256 = '${"cd".repeat(32)}' where id = 'd2-hml'`); eq((await fase(D2, y, "impedimento")).status, 401); eq(estado(b, y.codigo), "em_execucao"); });

test("RE-06 chave das reservas trocada: as antigas deixam de valer, ninguém fica preso e a dona pede de novo", async () => {
  const b = await novo(), y = await ordem(b, D2); await comeca(b, D2, y); await reservar(D2, y, ["pasta:b/"]); L.est.segredos = { PONTE_RESERVAS_HMAC: "n".repeat(40) }; const c = entregar(y, { "b/y.mjs": "D2\n" }); assert.match((await concluir(D2, y, c)).erro, /não tem reserva/);
  const r = await reservar(D2, y, ["pasta:b/"]); eq([r.status, r.ilegiveis_retiradas], [201, [y.codigo + ".json"]]); eq((await concluir(D2, y, c)).status, 201); });

test("RE-07 voltar o código da ponte ao main de hoje, com reservas guardadas no ramo: o D1 abre e conclui como antes; o D2 é recusado, sem gravar nada", async () => {
  const b = await novo(), y = await ordem(b, D2), x = await ordem(b, D1); await comeca(b, D2, y); await reservar(D2, y, ["pasta:a/"]); const velho = path.join(L.T, "main"), v2 = path.join(L.T, "main-git"); fs.rmSync(v2, { recursive: true, force: true }); fs.mkdirSync(v2);
  execFileSync("sh", ["-c", `git -C "$1" archive ${process.env.LAB_MAIN || "19a62e4646b468b36cd8321f1d2aaefbf635c0d7"} ponte/v2 | tar -x -C "$2"`, "x", L.RAIZ, v2]); L.montarCodigo(velho, path.join(v2, "ponte/v2")); assert.ok(!fs.existsSync(path.join(velho, "ponte/v2/recursos.mjs"))); L.est.codigo = velho;
  await comeca(b, D1, x); eq((await concluir(D1, x, entregar(x, { "a/x.mjs": "D1\n" }))).status, 201); eq(reservas(), [y.codigo]); eq([(await fase(D2, y, "impedimento")).status, estado(b, y.codigo)], [401, "em_execucao"], "a ponte de hoje não sabe selar pelo D2"); });

test("RE-08 banco: instalar não liga nada e a volta devolve tudo idêntico; com histórico do D2 a volta para e desligar basta", async () => {
  const b = await novo({ molde: "lab_antes", ligado: false }), d0 = dump(b), c = () => b.arq("conferir").split("\n").slice(0, 2).map((l) => l.split("|")[1]); eq(c(), ["15", "0"]); assert.match(L.ligar(b), /instalar/); assert.ok(!b.arq("d2_integracao").startsWith("ERRO")); eq([c(), b.run("select joana_memoria._d2_ligado()")], [["0", "15"], "f"]);
  assert.match(b.arq("d2_integracao"), /já instalado/); assert.ok(!L.ligar(b).startsWith("ERRO")); assert.match(b.arq("d2_integracao_volta"), /desligar antes/); assert.ok(!b.arq("desligar").startsWith("ERRO")); assert.ok(!b.arq("desligar").startsWith("ERRO"), "pode repetir");
  const v = b.arq("d2_integracao_volta"); assert.ok(!v.startsWith("ERRO"), v); eq(dump(b), d0); eq(b.run("select emissor from pts_hml.agentes where id = 'desenvolvedor-2'"), "ia-propria");
  assert.ok(!b.arq("d2_integracao").startsWith("ERRO")); b.run("set session_replication_role = replica; insert into joana_memoria.retorno_ordens select (jsonb_populate_record(null::joana_memoria.retorno_ordens, '" + JSON.stringify(HIST) + "')).*"); const m = dump(b); assert.match(b.arq("d2_integracao_volta"), /há pedido do D2/); eq(dump(b), m); });

test("RE-09 o workflow entrega à ponte os cinco segredos que as duas entregas pedem, cada um uma vez, e confere as reservas antes de subir", () => {
  eq(L.ENTREGUES.map(([n]) => n).sort(), ["PONTE_RESERVAS_HMAC", "PTS_D2_HMAC", "PTS_D2_TOKEN", "PTS_DEV1_HMAC", "PTS_DEV1_TOKEN"]); eq(L.ENTREGUES.every(([a, s]) => a === s), true); const y = fs.readFileSync(L.YML, "utf8"); assert.ok(y.indexOf("recursos.mjs conferir") < y.indexOf("git push origin HEAD:ponte-agentes") && y.includes("recursos.mjs conferir")); });
