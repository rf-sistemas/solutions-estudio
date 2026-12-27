// node --test ponte/v2/recursos.test.mjs — reserva de recursos entre D1 e D2. Parte 1: regras puras. Parte 2: agente.mjs, executar.mjs e o passo de push do
// workflow REAIS, com git de verdade em pasta descartável, Central de mentira em 127.0.0.1 e chaves geradas na hora. Nenhuma rede externa, nenhum segredo real.
import { test, before, after } from "node:test"; import assert from "node:assert/strict";
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import http from "node:http"; import crypto from "node:crypto"; import { spawn, execFileSync } from "node:child_process";
const V2 = process.env.PONTE_V2 || path.dirname(new URL(import.meta.url).pathname), RAIZ = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..", "..");
const R = await import(path.join(V2, "recursos.mjs")), { decifrar } = await import(path.join(V2, "cripto.mjs"));
const D1 = "dev1-claude", D2 = "desenvolvedor-2", S1 = "cse_019f95wBKAubPgZJF7N61DPF", S2 = "8c60ce7a-c74a-5281-93d0-8aad503d6ea7";
const cod = (n) => "ORD-20261227-AAAAAAA" + n, ramoDe = (n) => "entrega/" + cod(n).toLowerCase(), TSK = (n) => "TSK-20261227-AAAAA" + n;

// ------------------------------------------------------------------ parte 1
test("RC-01 um só jeito de escrever cada recurso; caminho estranho, raiz inteira e curinga são recusados", () => {
  assert.equal(R.normalizar("pasta:a/b"), "pasta:a/b/"); assert.equal(R.normalizar("banco:PTS_HML.Joana_Op"), "banco:pts_hml.joana_op"); assert.equal(R.normalizar("arquivo:cafe\u0301.md"), "arquivo:caf\u00e9.md");
  for (const x of ["arquivo:", "arquivo:/etc/x", "arquivo:a/../b", "arquivo:./a", "arquivo:a//b", "pasta:/", "pasta:.", "pasta:*", "arquivo:a\\b", "arquivo:a\nb", "arquivo:.git/config", "banco:solta", "outro:x", "a/b", "", null, 7]) assert.throws(() => R.normalizar(x), /recurso inválido/, String(x));
  for (const x of [[], null, "arquivo:a", Array(R.MAX + 1).fill("arquivo:a")]) assert.throws(() => R.normalizarLista(x), /lista de 1/);
});
test("RC-02 cruzam: o mesmo, pasta que contém e pasta contida; nome parecido não cruza", () => {
  for (const [a, b, e] of [["arquivo:a/b", "arquivo:a/b", true], ["arquivo:a/b", "pasta:a/", true], ["pasta:a/", "pasta:a/b/", true], ["arquivo:a", "arquivo:a/b", true], ["pasta:a/", "arquivo:ab", false], ["pasta:a/b/", "pasta:a/bc/", false], ["banco:x.y", "banco:x.y", true], ["banco:x.y", "banco:x.z", false], ["artefato:x.y", "banco:x.y", false], ["arquivo:x.y", "banco:x.y", false]]) { assert.equal(R.cruza(a, b), e, a + b); assert.equal(R.cruza(b, a), e, b + a); }
});
test("RC-03 finalidade: a do texto assinado, na regra da Central (d4_finalidade); sem marca vale o tipo", () => {
  for (const [t, e] of [["[finalidade: joana-nativa-desenvolvimento]\nOBJETIVO", "joana-nativa-desenvolvimento"], [" [Finalidade:Tela] x", "tela"], ["x [finalidade: a]", "executar"], ["[finalidade: a b]", "executar"], ["[finalidade: " + "a".repeat(41) + "]", "executar"], [undefined, "executar"]]) assert.equal(R.finalidadeDe({ texto: t, tipo: "executar" }), e);
});
test("RC-04 choque: recurso comum, ou mesma finalidade na mesma tarefa; finalidades diferentes com recursos diferentes convivem", () => {
  const a = { ordem: cod(1), agente: D1, tarefa: TSK(1), finalidade: "sql", recursos: ["pasta:a/"] }, b = { ordem: cod(2), agente: D2, tarefa: TSK(1), finalidade: "tela", recursos: ["pasta:b/"] };
  assert.equal(R.choque(a, b), null); assert.equal(R.choque(a, { ...b, finalidade: "sql" }).mesma_finalidade_na_tarefa, true); assert.equal(R.choque(a, { ...b, finalidade: "sql", tarefa: TSK(2) }), null);
  assert.deepEqual(R.choque(a, { ...b, recursos: ["arquivo:a/x"] }).recursos, ["pasta:a/"]);
});
test("RC-05 linha ENTREGA: sozinha, no fim e inteira; objetos do banco lidos do SQL", () => {
  const l = `ENTREGA: repo=${R.REPO} ramo=${ramoDe(1)} commit=${"a".repeat(40)}`;
  assert.equal(R.linhaEntrega("ok\n" + l).ramo, ramoDe(1)); for (const x of ["ok " + l, l + "\nfim", l.slice(0, -1), "", null]) assert.equal(R.linhaEntrega(x), null);
  assert.deepEqual(R.objetosDoBanco("create or replace function PTS.f(a int)\n-- drop table pts.nao\ndrop table if exists pts.t; create index i on pts.u(x); alter view pts.v rename to w"), ["banco:pts.f", "banco:pts.t", "banco:pts.v"]);
});
test("RC-06 nasce desligado; modo desconhecido é erro, não 'desligado'", () => {
  assert.equal(R.modo(path.join(RAIZ, "ponte/v2/recursos-modo.json")), "desligado"); assert.equal(R.modo("/nao/existe"), "desligado");
  const f = path.join(os.tmpdir(), "modo-" + crypto.randomUUID()); fs.writeFileSync(f, '{"modo":"exijir"}'); assert.throws(() => R.modo(f), /desconhecido/); fs.rmSync(f);
});

// ------------------------------------------------------------------ parte 2
const T = fs.mkdtempSync(path.join(os.tmpdir(), "recursos-")), COD = path.join(T, "codigo"), DADOS = path.join(T, "dados"), ORIGEM = path.join(T, "origem.git"), OBRA = path.join(T, "obra");
const par = (t) => { const k = crypto.generateKeyPairSync(t); return { pub: k.publicKey.export({ type: "spki", format: "pem" }), priv: k.privateKey.export({ type: "pkcs8", format: "pem" }), k }; };
const joana = par("ed25519"), AG = { [D1]: { id: "dev1-rotina", seg: "PTS_DEV1", s: S1 }, [D2]: { id: "d2-rotina", seg: "PTS_D2", s: S2 } };
const GIT = { PATH: process.env.PATH, HOME: T, GIT_CONFIG_NOSYSTEM: "1", GIT_AUTHOR_NAME: "x", GIT_AUTHOR_EMAIL: "x@x", GIT_COMMITTER_NAME: "x", GIT_COMMITTER_EMAIL: "x@x" };
const g = (d, ...a) => execFileSync("git", ["-C", d, ...a], { encoding: "utf8", stdio: "pipe", env: GIT }).trim(), u = (b) => Buffer.from(b).toString("base64url");
let K, srv, url, central, troca = {};
before(async () => {
  K = await import(path.join(RAIZ, "custodia", "ordens-core.mjs"));
  fs.mkdirSync(path.join(COD, "ponte"), { recursive: true }); fs.cpSync(V2, path.join(COD, "ponte/v2"), { recursive: true }); fs.mkdirSync(path.join(COD, "custodia")); fs.copyFileSync(path.join(RAIZ, "custodia/ordens-core.mjs"), path.join(COD, "custodia/ordens-core.mjs"));
  for (const [agente, a] of Object.entries(AG)) { a.ass = par("ed25519"); a.cif = par("x25519"); a.ch = path.join(T, a.id); fs.mkdirSync(a.ch); fs.writeFileSync(path.join(a.ch, "assinatura.pem"), a.ass.priv); fs.writeFileSync(path.join(a.ch, "cifra.pem"), a.cif.priv);
    fs.writeFileSync(path.join(COD, `ponte/v2/chaves/${a.id}.json`), JSON.stringify({ agente, identidade: a.id, assinatura_ed25519: a.ass.pub, cifra_x25519: a.cif.pub, segredos: a.seg, pedido_cifrado_obrigatorio: true, ativa: true })); }
  fs.rmSync(path.join(COD, "ponte/v2/chaves/dev1-claude.json"), { force: true });
  const pk = crypto.generateKeyPairSync("ec", { namedCurve: "P-256" }), rp = "rf-sistemas.github.io", origem = "https://rf-sistemas.github.io", sha = (x) => crypto.createHash("sha256").update(x).digest();
  const arq = { versao: "PTS-CHAVES/1", chaves: [{ emissor: "joana", chave_id: "j1", tipo: "agente", publica_b64url: joana.k.publicKey.export({ format: "jwk" }).x, valida_ate: "2099-01-01T00:00:00Z" }], delegacoes: { joana: { classes: ["hml_baixo_risco"], validade_max_horas: 48, para: [D1, D2], tipos: ["executar", "informar"] } } };
  const cli = Buffer.from(JSON.stringify({ type: "webauthn.get", origin: origem, challenge: u(sha(K.corpoAutorizacao(arq))) })), aut = Buffer.concat([sha(rp), Buffer.from([5, 0, 0, 0, 1])]);
  arq.autorizacao = { credencial: "teste", cliente: u(cli), autenticador: u(aut), assinatura: u(crypto.sign("sha256", Buffer.concat([aut, sha(cli)]), pk.privateKey)) };
  fs.writeFileSync(path.join(COD, "custodia/renato-passkey.json"), JSON.stringify({ credencial: "teste", spki: u(pk.publicKey.export({ type: "spki", format: "der" })), rp, origem })); fs.writeFileSync(path.join(COD, "custodia/chaves-ordens.json"), JSON.stringify(arq));
  srv = http.createServer((q, s) => { let b = ""; q.on("data", (x) => b += x).on("end", () => {
    const corpo = b ? JSON.parse(b) : null, eu = q.headers.authorization === "Bearer PTS_DEV1" ? D1 : D2, resp = (st, d) => { s.writeHead(st); s.end(JSON.stringify(d)); }; let m;
    if (q.url === "/pts/v1/ordens") return central.fora === eu ? resp(503, {}) : resp(200, { ordens: central.ordens.filter((o) => o.ord.para === eu && o.estado !== "concluida") });
    if ((m = q.url.match(/ordens\/(.+)\/fase$/))) { const o = central.ordens.find((x) => x.codigo === m[1]); central.fases.push(corpo.fase); if (central.recusa) return resp(central.recusa, { erro: "x" }); o.estado = { execucao: "em_execucao", conclusao: "concluida", impedimento: "impedida" }[corpo.fase] || "recebida"; if (central.perde === "conexão") return q.socket.destroy(); return resp(central.perde || 201, {}); }
    resp(404, {});
  }); }); await new Promise((r) => srv.listen(0, "127.0.0.1", r)); url = `http://127.0.0.1:${srv.address().port}`;
});
after(() => { srv.close(); fs.rmSync(T, { recursive: true, force: true }); });

const roda = (cmd, args, env, cwd) => new Promise((ok) => { const p = spawn(cmd, args, { cwd, env: { ...GIT, ...env } }); let o = "", e = ""; p.stdout.on("data", (x) => o += x); p.stderr.on("data", (x) => e += x); p.on("close", (c) => ok({ c, o, e })); });
const ponte = (dir = DADOS) => roda(process.execPath, [path.join(COD, "ponte/v2/executar.mjs"), dir], { PTS_URL: url, PTS_DEV1_TOKEN: "PTS_DEV1", PTS_DEV1_HMAC: "h1", PTS_D2_TOKEN: "PTS_D2", PTS_D2_HMAC: "h2", PONTE_RESERVAS_HMAC: "r".repeat(32), RUNNER_TEMP: T, ...troca });
/** o passo "Devolver as respostas" do workflow, tirado do próprio .yml */
const PASSO = (() => { const y = fs.readFileSync(path.join(RAIZ, ".github/workflows/ponte-agentes.yml"), "utf8"); return y.slice(y.indexOf("run: |", y.indexOf("Devolver as respostas")) + 7).split("\n").map((l) => l.replace(/^ {10}/, "")).join("\n").replace("${{ github.run_id }}", "1").replace("sleep 5", "sleep 0.2"); })();
const sobe = (dir = DADOS) => roda("bash", ["-e", "-c", PASSO], {}, dir);
async function ordem(n, para, { finalidade = "f" + n, tarefa = TSK(n), horas = 1, tipo = "executar" } = {}) {
  const ord = { versao: "ORD/1", ordem_id: cod(n), emissor: "joana", chave_id: "j1", classe: "hml_baixo_risco", tarefa, texto: `[finalidade: ${finalidade}] teste`, emitida_em: new Date(Date.now() - 6e4).toISOString(), expira_em: new Date(Date.now() + horas * 36e5).toISOString(), para, tipo };
  return { codigo: cod(n), ord, assinatura: await K.assinarEd25519(ord, joana.priv), tarefa, tipo, prioridade: "normal", estado: "acionada" };
}
const escreve = (d, f, t) => { fs.mkdirSync(path.dirname(path.join(d, f)), { recursive: true }); fs.writeFileSync(path.join(d, f), t); };
const liga = (agente, ativa) => { const f = path.join(COD, `ponte/v2/chaves/${AG[agente].id}.json`); fs.writeFileSync(f, JSON.stringify({ ...JSON.parse(fs.readFileSync(f, "utf8")), ativa })); };
const arqReserva = (n) => path.join(DADOS, "ponte/reservas", cod(n) + ".json"), vence = (x) => new Promise((s) => setTimeout(s, Math.max(0, Date.parse(x.ate) - Date.now() + 50)));
/** origem com main e ponte-agentes; ordens já abertas (em execução) pelas sessões dos seus agentes */
async function novo(ordens, modo = "exigir", abrir = true) {
  troca = {}; liga(D1, true);
  for (const d of [ORIGEM, OBRA, DADOS]) fs.rmSync(d, { recursive: true, force: true });
  fs.writeFileSync(path.join(COD, "ponte/v2/recursos-modo.json"), JSON.stringify({ modo })); central = { ordens, fases: [] };
  execFileSync("git", ["init", "-q", "--bare", "-b", "main", ORIGEM], { env: GIT }); execFileSync("git", ["clone", "-q", ORIGEM, OBRA], { env: GIT, stdio: "pipe" });
  g(OBRA, "checkout", "-qb", "main"); escreve(OBRA, "a/x.mjs", "1\n"); escreve(OBRA, "b/y.mjs", "1\n"); g(OBRA, "add", "-A"); g(OBRA, "commit", "-qm", "base"); g(OBRA, "push", "-q", "origin", "main");
  g(OBRA, "checkout", "-q", "--orphan", "p"); g(OBRA, "rm", "-rqf", "."); escreve(OBRA, "ponte/pedidos/.k", ""); escreve(OBRA, "ponte/respostas/.k", ""); escreve(OBRA, "ponte/processados.txt", ""); g(OBRA, "add", "-A"); g(OBRA, "commit", "-qm", "ponte"); g(OBRA, "push", "-q", "origin", "p:ponte-agentes");
  execFileSync("git", ["clone", "-q", "-b", "ponte-agentes", ORIGEM, DADOS], { env: GIT, stdio: "pipe" });
  for (const a of Object.values(AG)) { fs.rmSync(path.join(a.ch, "pedido.key"), { force: true }); const id = await pedir(a, { acao: "chave_pedido" }); await ponte(); await roda(process.execPath, [path.join(COD, "ponte/v2/agente.mjs"), "guardar-chave", path.join(DADOS, "ponte/respostas", id + ".json"), a.id], { PONTE_CHAVES: a.ch }); }
  if (abrir) for (const o of ordens) await vai(o.ord.para, { acao: "fases", codigo: o.codigo, fases: ["recebida", "sessao_iniciada", "execucao"] }); central.fases = [];
}
async function pedir(a, corpo, dir = DADOS, s = a.s) { const r = await roda(process.execPath, [path.join(COD, "ponte/v2/agente.mjs"), "pedir", dir, a.id, JSON.stringify(corpo)], { PONTE_CHAVES: a.ch, CLAUDE_CODE_SESSION_ID: s }); assert.equal(r.c, 0, r.e); return path.basename(r.o.trim(), ".json"); }
const abre = (agente, id, dir = DADOS) => { const r = JSON.parse(fs.readFileSync(path.join(dir, "ponte/respostas", id + ".json"), "utf8")); assert.ok(r.cifra, JSON.stringify(r)); const c = decifrar(r.cifra, AG[agente].cif.priv); return c.erro ? { erro: c.erro } : c.resultado; };
const vai = async (agente, corpo, s) => { const id = await pedir(AG[agente], corpo, DADOS, s); await ponte(); return abre(agente, id); };
const reserva = (agente, n, recursos, s) => vai(agente, { acao: "reservar", codigo: cod(n), recursos }, s), guardadas = (d = DADOS) => (fs.existsSync(path.join(d, "ponte/reservas")) ? fs.readdirSync(path.join(d, "ponte/reservas")).sort() : []);
function entrega(n, arquivos, ramo = ramoDe(n)) { g(OBRA, "checkout", "-qf", "main"); g(OBRA, "checkout", "-qB", ramo); for (const [f, t] of Object.entries(arquivos)) t === null ? fs.rmSync(path.join(OBRA, f)) : escreve(OBRA, f, t); g(OBRA, "add", "-A"); g(OBRA, "commit", "-qm", ramo); g(OBRA, "push", "-qf", "origin", ramo); return g(OBRA, "rev-parse", "HEAD"); }
const conclui = (agente, n, commit, { ramo = ramoDe(n), repo = R.REPO, texto = "pronto", s } = {}) => vai(agente, { acao: "fase", codigo: cod(n), fase: "conclusao", detalhe: `${texto}\nENTREGA: repo=${repo} ramo=${ramo} commit=${commit}` }, s);

test("RP-01 desligado: reservar é recusado, a conclusão passa como hoje e nada é criado", async () => {
  await novo([await ordem(1, D1)], "desligado"); assert.match((await reserva(D1, 1, ["pasta:a/"])).erro, /desligada/); assert.deepEqual(guardadas(), []);
  const r = await vai(D1, { acao: "fase", codigo: cod(1), fase: "conclusao", detalhe: "sem linha" }); assert.deepEqual(r, { status: 201, d: {} }); assert.deepEqual(central.fases, ["conclusao"]);
});
test("RP-02 em paralelo: D1 e D2 com finalidades e recursos diferentes reservam, entregam e concluem os dois; a reserva sai sozinha", async () => {
  await novo([await ordem(1, D1, { finalidade: "sql", tarefa: TSK(9) }), await ordem(2, D2, { finalidade: "tela", tarefa: TSK(9) })]);
  const a = await reserva(D1, 1, ["pasta:a/", "banco:pts.f"]), b = await reserva(D2, 2, ["arquivo:b/y.mjs"]); assert.deepEqual([a.status, a.finalidade, b.status, b.finalidade], [201, "sql", 201, "tela"]); assert.equal((await reserva(D1, 1, ["banco:PTS.F", "pasta:a"])).status, 200, "igual não regrava"); assert.equal(guardadas().length, 2);
  const ra = await conclui(D1, 1, entrega(1, { "a/x.mjs": "D1\n", "a/novo.mjs": "n\n" })), rb = await conclui(D2, 2, entrega(2, { "b/y.mjs": "D2\n" }));
  assert.deepEqual([ra.status, ra.reserva_solta, rb.status, rb.reserva_solta], [201, true, 201, true]); assert.deepEqual(guardadas(), []);
  g(OBRA, "checkout", "-qf", "main"); for (const n of [1, 2]) g(OBRA, "merge", "-q", "--no-edit", ramoDe(n)); assert.deepEqual(["a/x.mjs", "b/y.mjs"].map((f) => fs.readFileSync(path.join(OBRA, f), "utf8")), ["D1\n", "D2\n"], "as duas entregas se juntam sem perda");
});
test("RP-03 recurso em uso: recusa tudo (nem o que estava livre), diz quem usa, e a reserva anterior de quem pediu continua", async () => {
  await novo([await ordem(1, D1), await ordem(2, D2)]); await reserva(D1, 1, ["pasta:a/"]); await reserva(D2, 2, ["pasta:b/"]); const antes = fs.readFileSync(path.join(DADOS, "ponte/reservas", cod(2) + ".json"), "utf8");
  const r = await reserva(D2, 2, ["pasta:b/", "pasta:c/", "arquivo:a/x.mjs"]); assert.equal(r.status, 409); assert.deepEqual([r.conflitos[0].ordem, r.conflitos[0].agente, r.conflitos[0].recursos], [cod(1), D1, ["arquivo:a/x.mjs"]]); assert.equal(fs.readFileSync(path.join(DADOS, "ponte/reservas", cod(2) + ".json"), "utf8"), antes);
});
test("RP-04 mesma finalidade na mesma tarefa: o segundo é recusado mesmo com arquivos diferentes", async () => {
  await novo([await ordem(1, D1, { finalidade: "x", tarefa: TSK(9) }), await ordem(2, D2, { finalidade: "x", tarefa: TSK(9) })]); await reserva(D1, 1, ["pasta:a/"]); const r = await reserva(D2, 2, ["pasta:b/"]); assert.equal(r.status, 409); assert.equal(r.conflitos[0].mesma_finalidade_na_tarefa, true);
});
test("RP-05 a conclusão é barrada, sem chegar à Central, quando a entrega não é a reservada", async () => {
  await novo([await ordem(1, D1)]); const c = entrega(1, { "a/x.mjs": "2\n" }); const barra = async (r, m) => { assert.equal(r.status, 409); assert.match(r.erro, m); assert.match(r.erro, /não registrada/); };
  await barra(await conclui(D1, 1, c), /não tem reserva/); await reserva(D1, 1, ["pasta:a/"]);
  const f = entrega(1, { "a/x.mjs": "2\n", "b/y.mjs": null }), r = await conclui(D1, 1, f); await barra(r, /não reservou/); assert.deepEqual(r.fora, ["b/y.mjs"], "apagar também conta");
  await barra(await conclui(D1, 1, c), /não é a ponta/); await barra(await conclui(D1, 1, c, { ramo: ramoDe(7) }), /não é o desta ordem/); await barra(await conclui(D1, 1, c, { repo: "x/y" }), /só confiro/); await barra(await conclui(D1, 1, f, { texto: "x".repeat(2000) }), /falta a linha/); await barra(await conclui(D1, 1, f, { s: S2 }), /por esta sessão/);
  g(OBRA, "push", "-q", "origin", ":" + ramoDe(1)); await barra(await conclui(D1, 1, f), /não consegui conferir/); assert.deepEqual(central.fases, []); assert.equal(guardadas().length, 1);
  const ok = await conclui(D1, 1, entrega(1, { "a/x.mjs": "3\n", "a/f.sql": "create function pts.g() x;\n" })); assert.equal(ok.status, 201); assert.deepEqual(ok.aviso_recursos.banco_sem_reserva, ["banco:pts.g"]);
});
test("RP-06 modo avisar: conclui, mas leva o aviso", async () => {
  await novo([await ordem(1, D1)], "avisar"); const r = await conclui(D1, 1, entrega(1, { "a/x.mjs": "2\n" })); assert.equal(r.status, 201); assert.match(r.aviso_recursos.erro, /não tem reserva/); assert.deepEqual(central.fases, ["conclusao"]);
});
test("RP-07 quem segura já encerrou: vencida, cancelada, impedida ou concluída por fora solta; Central fora do ar não solta", async () => {
  await novo([await ordem(1, D1), await ordem(2, D2)]); await reserva(D1, 1, ["pasta:a/"]); const pede = () => reserva(D2, 2, ["pasta:a/"]);
  central.fora = D1; assert.equal((await pede()).status, 409, "dúvida mantém"); central.fora = null; central.ordens[0].estado = "impedida"; const r = await pede(); assert.equal(r.status, 201); assert.deepEqual(r.soltas, [cod(1)]);
  central.ordens[0].estado = "em_execucao"; const c = await conclui(D1, 1, entrega(1, { "a/x.mjs": "2\n" })); assert.equal(c.status, 409, "a sessão antiga que volta não conclui por cima"); assert.match(c.erro, /não tem reserva/);
  await novo([await ordem(1, D1), await ordem(2, D2)]); await reserva(D1, 1, ["pasta:a/"]); central.ordens = central.ordens.slice(1); assert.equal((await pede()).status, 201);
  await novo([await ordem(1, D1, { horas: 6 / 3600 }), await ordem(2, D2)]); const x = await reserva(D1, 1, ["pasta:a/"]); assert.equal(x.status, 201, "a ordem curta precisa valer aqui"); central.fora = D1; await new Promise((s) => setTimeout(s, Math.max(0, Date.parse(x.ate) - Date.now() + 50))); assert.equal((await pede()).status, 201, "vencida solta sem perguntar");
});
test("RP-08 impedimento solta; recusa ou falha da Central não solta", async () => {
  await novo([await ordem(1, D1)]); await reserva(D1, 1, ["pasta:a/"]); const c = entrega(1, { "a/x.mjs": "2\n" }); for (const st of [409, 503]) { central.recusa = st; assert.equal((await conclui(D1, 1, c)).status, st); assert.equal(guardadas().length, 1); }
  central.recusa = null; assert.equal((await vai(D1, { acao: "fase", codigo: cod(1), fase: "impedimento", detalhe: "x" })).reserva_solta, true); assert.deepEqual(guardadas(), []);
});
test("RP-09 só a sessão que executa, em ordem executar deste agente, reserva", async () => {
  await novo([await ordem(1, D1), await ordem(2, D2), await ordem(3, D1, { tipo: "informar" })]); for (const [a, n, s, m] of [[D1, 1, S2, /por esta sessão/], [D1, 2, S1, /ausente/], [D1, 3, S1, /só ordem executar/]]) { const r = await reserva(a, n, ["pasta:a/"], s); assert.equal(r.status, 409); assert.match(r.erro, m); }
  assert.match((await reserva(D1, 1, ["pasta:../x"])).erro, /inválido/); assert.deepEqual(guardadas(), []);
});
test("RP-10 reserva mexida à mão no ramo vale como apagada: não segura nada, a dona não conclui com ela, e a próxima reserva a retira", async () => {
  await novo([await ordem(1, D1), await ordem(2, D2)]); await reserva(D1, 1, ["pasta:a/"]); const f = path.join(DADOS, "ponte/reservas", cod(1) + ".json"); fs.writeFileSync(f, fs.readFileSync(f, "utf8").replace("pasta:a/", "pasta:z/"));
  fs.writeFileSync(arqReserva(7), "{"); assert.match((await conclui(D1, 1, entrega(1, { "z/q": "1" }))).erro, /não tem reserva/);
  const r = await reserva(D2, 2, ["pasta:a/"]); assert.equal(r.status, 201); assert.deepEqual(r.ilegiveis_retiradas, [cod(1) + ".json", cod(7) + ".json"]); assert.deepEqual(guardadas(), [cod(2) + ".json"]); assert.equal((await sobe()).c, 0);
  assert.equal((await reserva(D1, 1, ["pasta:a/"])).status, 409, "a dona antiga não passa por cima");
});
test("RP-11 sem a reserva no ramo público: sessão não aparece; o push leva reserva e resposta no mesmo commit, e também a retirada", async () => {
  await novo([await ordem(1, D1)]); assert.equal((await sobe()).c, 0); await reserva(D1, 1, ["pasta:a/"]); const s = await sobe(); assert.equal(s.c, 0, s.e);
  const m = g(ORIGEM, "show", "--name-only", "--format=", "ponte-agentes"); assert.match(m, /ponte\/reservas\/ORD/); assert.match(m, /ponte\/respostas\//); assert.ok(!g(ORIGEM, "show", `ponte-agentes:ponte/reservas/${cod(1)}.json`).includes(S1));
  await conclui(D1, 1, entrega(1, { "a/x.mjs": "2\n" })); assert.equal((await sobe()).c, 0); assert.equal(g(ORIGEM, "ls-tree", "-r", "--name-only", "ponte-agentes", "ponte/reservas"), "");
});

/** duas execuções da ponte ao mesmo tempo (o `concurrency` do workflow evita; aqui ele é ignorado de propósito), cada uma num clone, com o push real */
async function corrida(r1, r2) {
  await novo([await ordem(1, D1), await ordem(2, D2)]); const x = await sobe(); assert.equal(x.c, 0, x.e); const B = path.join(T, "dados-b"); fs.rmSync(B, { recursive: true, force: true }); execFileSync("git", ["clone", "-q", "-b", "ponte-agentes", ORIGEM, B], { env: GIT, stdio: "pipe" });
  const ids = [await pedir(AG[D1], { acao: "reservar", codigo: cod(1), recursos: r1 }, DADOS), await pedir(AG[D2], { acao: "reservar", codigo: cod(2), recursos: r2 }, B)];
  await Promise.all([ponte(DADOS), ponte(B)]); assert.deepEqual([abre(D1, ids[0]).status, abre(D2, ids[1], B).status], [201, 201], "cada execução, sozinha, concede");
  const p = await Promise.all([sobe(DADOS), sobe(B)]); return { subiram: p.map((y) => y.c === 0), erros: p.map((y) => y.e).join(""), no_ramo: g(ORIGEM, "ls-tree", "-r", "--name-only", "ponte-agentes", "ponte/reservas").split("\n").filter(Boolean).length };
}
test("RP-12 corrida pelo MESMO arquivo, 5 vezes: sempre sobe uma reserva só", async () => {
  for (let i = 0; i < 5; i++) { const r = await corrida(["pasta:a/"], ["arquivo:a/x.mjs"]); assert.deepEqual([r.subiram.filter(Boolean).length, r.no_ramo], [1, 1], r.erros); assert.match(r.erros, /reservas em choque/); }
});
test("RP-13 corrida por recursos DIFERENTES: as duas sobem, nenhuma se perde", async () => {
  const r = await corrida(["pasta:a/"], ["pasta:b/"]); assert.deepEqual([r.subiram, r.no_ramo], [[true, true], 2], r.erros);
});
test("RP-14 dez pedidos disputando na mesma execução: um leva; choque antigo no ramo não para a ponte", async () => {
  await novo([await ordem(1, D1), await ordem(2, D2)]); const ids = []; for (let i = 0; i < 10; i++) { const a = i % 2 ? D2 : D1; ids.push([a, await pedir(AG[a], { acao: "reservar", codigo: cod(i % 2 ? 2 : 1), recursos: ["pasta:a/"] })]); }
  await ponte(); const st = ids.map(([a, id]) => [a, abre(a, id).status]), dona = st.find((x) => x[1] === 201)[0]; assert.equal(st.filter((x) => x[1] === 201).length, 1); assert.ok(st.every(([a, s]) => (a === dona ? s !== 409 : s === 409))); assert.equal(guardadas().length, 1);
  const f = path.join(DADOS, "ponte/reservas"), r = JSON.parse(fs.readFileSync(path.join(f, guardadas()[0]), "utf8")); fs.writeFileSync(path.join(f, cod(8) + ".json"), JSON.stringify({ ...r, ordem: cod(8) })); g(DADOS, "add", "-A"); g(DADOS, "commit", "-qm", "à mão"); g(DADOS, "push", "-q", "origin", "HEAD:ponte-agentes");
  await vai(D1, { acao: "caixa" }); const s = await sobe(); assert.equal(s.c, 0, s.e);
  assert.deepEqual(R.choquesVivos(DADOS, [cod(5)]), [], "nem quando esta execução gravou outra reserva"); assert.equal(R.choquesVivos(DADOS, [cod(8)]).length, 1, "a desta execução em choque é vista");
});

// ------------------------------------------------------------------ parecer do D3 em ORD-20261227-CV05MPW2
test("RP-15 (C1) identidade desligada com reserva guardada: segura só o que declarou, e só até vencer; quem venceu não atrapalha a conclusão", async () => {
  await novo([await ordem(1, D1, { horas: 12 / 3600 }), await ordem(2, D2)]); const x = await reserva(D1, 1, ["pasta:a/"]); assert.equal(x.status, 201, "a ordem curta precisa valer aqui"); const velha = fs.readFileSync(arqReserva(1)); liga(D1, false);
  assert.equal((await reserva(D2, 2, ["pasta:b/"])).status, 201, "recurso alheio livre"); const r = await reserva(D2, 2, ["pasta:a/"]); assert.equal(r.status, 409); assert.equal(r.conflitos[0].ordem, cod(1)); assert.ok(Date.now() < Date.parse(x.ate), "o 409 é de antes do vencimento");
  await vence(x); const y = await reserva(D2, 2, ["pasta:a/"]); assert.equal(y.status, 201); assert.deepEqual(y.soltas, [cod(1)]);
  fs.writeFileSync(arqReserva(1), velha); assert.equal((await conclui(D2, 2, entrega(2, { "a/x.mjs": "2\n" }))).status, 201);
});
test("RP-16 (C1) chave trocada: a do agente não muda nada; a da ponte invalida as reservas antigas sem parar ninguém", async () => {
  await novo([await ordem(1, D1), await ordem(2, D2)]); await reserva(D1, 1, ["pasta:a/"]); troca = { PTS_DEV1_HMAC: "outra" };
  assert.equal((await reserva(D2, 2, ["pasta:b/"])).status, 201); assert.equal((await reserva(D2, 2, ["pasta:a/"])).status, 409, "ainda viva"); central.ordens[0].estado = "impedida"; assert.deepEqual((await reserva(D2, 2, ["pasta:a/"])).soltas, [cod(1)]);
  await novo([await ordem(1, D1), await ordem(2, D2)]); await reserva(D1, 1, ["pasta:a/"]); troca = { PONTE_RESERVAS_HMAC: "n".repeat(32) };
  const r = await reserva(D2, 2, ["pasta:a/"]); assert.equal(r.status, 201); assert.deepEqual(r.ilegiveis_retiradas, [cod(1) + ".json"]); assert.match((await conclui(D1, 1, entrega(1, { "a/x.mjs": "1b\n" }))).erro, /não tem reserva/);
});
test("RP-17 (C2) reserva antiga, com selo verdadeiro, recolocada no ramo: os dois nunca concluem com o mesmo arquivo", async () => {
  await novo([await ordem(1, D1), await ordem(2, D2)]); await reserva(D1, 1, ["pasta:a/"]); const velha = fs.readFileSync(arqReserva(1)); central.ordens[0].estado = "impedida"; assert.equal((await reserva(D2, 2, ["pasta:a/"])).status, 201);
  central.ordens[0].estado = "em_execucao"; fs.writeFileSync(arqReserva(1), velha); const c1 = entrega(1, { "a/x.mjs": "D1\n" }), c2 = entrega(2, { "a/x.mjs": "D2\n" });
  for (const [a, n, c, o] of [[D1, 1, c1, 2], [D2, 2, c2, 1]]) { const r = await conclui(a, n, c); assert.equal(r.status, 409); assert.match(r.erro, /se cruza/); assert.deepEqual([r.conflitos[0].ordem, r.conflitos[0].recursos], [cod(o), ["pasta:a/"]]); } assert.deepEqual(central.fases, []);
  central.ordens[0].estado = "impedida"; assert.deepEqual((await reserva(D2, 2, ["pasta:a/"])).soltas, [cod(1)], "pedir de novo a mesma lista retira a antiga já encerrada"); assert.deepEqual(guardadas(), [cod(2) + ".json"]);
  fs.writeFileSync(arqReserva(1), velha); assert.equal((await conclui(D2, 2, c2)).status, 201, "a de ordem encerrada não barra a dona de verdade");
});
test("RP-18 (C3) ordem aberta pelo pedido 'fase' reserva e conclui em exigir; outra sessão não toma a ordem; desligado não anota nada", async () => {
  const abreUma = async (s) => { for (const fase of ["recebida", "sessao_iniciada", "execucao"]) assert.equal((await vai(D1, { acao: "fase", codigo: cod(1), fase }, s)).status, 201); };
  await novo([await ordem(1, D1)], "exigir", false); await abreUma(); await abreUma(S2); assert.match((await reserva(D1, 1, ["pasta:a/"], S2)).erro, /por esta sessão/);
  assert.equal((await reserva(D1, 1, ["pasta:a/"])).status, 201); assert.equal((await conclui(D1, 1, entrega(1, { "a/x.mjs": "2\n" }))).status, 201);
  await novo([await ordem(1, D1)], "desligado", false); await abreUma(); assert.ok(!fs.readFileSync(path.join(DADOS, "ponte/processados.txt"), "utf8").includes("dona="));
});
test("RP-19 ponte sem a chave das reservas: não reserva nem conclui em exigir, e diz o que falta; desligada, nada muda", async () => {
  await novo([await ordem(1, D1)]); const c = entrega(1, { "a/x.mjs": "2\n" }); for (const v of ["", "curta"]) { troca = { PONTE_RESERVAS_HMAC: v }; assert.match((await reserva(D1, 1, ["pasta:a/"])).erro, /PONTE_RESERVAS_HMAC/); assert.match((await conclui(D1, 1, c)).erro, /PONTE_RESERVAS_HMAC/); } assert.deepEqual([guardadas(), central.fases], [[], []]);
  await novo([await ordem(1, D1)], "desligado"); troca = { PONTE_RESERVAS_HMAC: "" }; assert.equal((await conclui(D1, 1, c)).status, 201);
});

// ------------------------------------------------------------------ parecer do D3 em ORD-20261227-PH703TNK
const FORA = path.join(T, "fora"), RES = path.join(DADOS, "ponte/reservas");
/** tudo o que existe na pasta, com conteúdo; link aparece como link, sem ser seguido */
const retrato = (d) => fs.readdirSync(d, { recursive: true }).sort().map((n) => { const f = path.join(d, n), s = fs.lstatSync(f); return [n, s.isSymbolicLink() ? "-> " + fs.readlinkSync(f) : s.isFile() ? fs.readFileSync(f, "utf8") : "pasta"]; });
const enche = (d) => { fs.rmSync(d, { recursive: true, force: true }); escreve(d, "importante.txt", "não apagar"); escreve(d, "sub/dentro.txt", "nem aqui"); };
test("RP-20 (C4) ponte/reservas trocada por link simbólico ou por arquivo: reservar e concluir são recusados e nada do destino é lido, gravado ou apagado", async () => {
  for (const tipo of ["link para fora", "link para outra pasta do ramo", "link quebrado", "arquivo"]) {
    await novo([await ordem(1, D1)]); const c = entrega(1, { "a/x.mjs": "2\n" }); assert.equal((await reserva(D1, 1, ["pasta:a/"])).status, 201); const boa = fs.readFileSync(arqReserva(1), "utf8"); fs.rmSync(RES, { recursive: true }); enche(FORA); fs.writeFileSync(path.join(FORA, cod(1) + ".json"), boa);
    if (tipo === "arquivo") fs.writeFileSync(RES, "x"); else fs.symlinkSync({ "link para fora": FORA, "link para outra pasta do ramo": "respostas", "link quebrado": path.join(T, "nao-existe") }[tipo], RES);
    const antes = retrato(FORA), respostas = guardadasEm("respostas");
    assert.match((await reserva(D1, 1, ["pasta:a/", "pasta:b/"])).erro, /ponte\/reservas não é pasta de verdade/, tipo); const r = await conclui(D1, 1, c); assert.equal(r.status, 409, tipo); assert.match(r.erro, /não é pasta de verdade.*não registrada/);
    assert.deepEqual(retrato(FORA), antes, tipo); assert.ok(respostas.every((n) => guardadasEm("respostas").includes(n)), tipo + ": as respostas continuam"); assert.ok(!fs.existsSync(path.join(T, "nao-existe"))); assert.ok(!fs.lstatSync(RES).isDirectory(), "o que estava no ramo fica para alguém ver"); assert.deepEqual(central.fases, []);
  }
});
const guardadasEm = (p) => fs.readdirSync(path.join(DADOS, "ponte", p));
test("RP-21 (C4) a pasta ponte inteira trocada por link simbólico: a reserva é recusada e as reservas do destino ficam como estavam", async () => {
  await novo([await ordem(1, D1)]); fs.rmSync(FORA, { recursive: true, force: true }); fs.renameSync(path.join(DADOS, "ponte"), FORA); fs.symlinkSync(FORA, path.join(DADOS, "ponte")); enche(path.join(FORA, "reservas")); const antes = retrato(path.join(FORA, "reservas"));
  assert.match((await reserva(D1, 1, ["pasta:a/"])).erro, /^ponte não é pasta de verdade/); assert.deepEqual(retrato(path.join(FORA, "reservas")), antes);
});
test("RP-22 (C4) limpeza sem apagar recursivo: sai o arquivo ilegível e o próprio link; o destino do link e a subpasta ficam, e a reserva nova vale", async () => {
  await novo([await ordem(1, D1), await ordem(2, D2)]); enche(FORA); escreve(RES, "lixo.json", "{"); escreve(RES, "sub/dentro.txt", "fica"); fs.symlinkSync(FORA, path.join(RES, "elo-pasta")); fs.symlinkSync(path.join(FORA, "importante.txt"), path.join(RES, cod(1) + ".json")); const antes = retrato(FORA);
  const r = await reserva(D1, 1, ["pasta:a/"]); assert.equal(r.status, 201); assert.deepEqual(r.ilegiveis_retiradas, [cod(1) + ".json", "elo-pasta", "lixo.json"]); assert.deepEqual(r.pastas_mantidas, ["sub"]);
  assert.deepEqual(retrato(FORA), antes, "o destino dos links não muda"); assert.deepEqual(guardadas(), [cod(1) + ".json", "sub"]); assert.ok(fs.lstatSync(arqReserva(1)).isFile()); assert.equal(fs.readFileSync(path.join(RES, "sub/dentro.txt"), "utf8"), "fica");
  central.ordens[0].estado = "impedida"; escreve(RES, cod(2) + ".json/x", "1"); const tudo = retrato(RES), n = await reserva(D2, 2, ["pasta:a/"]); assert.equal(n.status, 409); assert.match(n.erro, /pasta no lugar da reserva/); assert.deepEqual(retrato(RES), tudo, "recusou sem soltar nem apagar nada");
});
test("RP-23 (C4) com o link no ramo, a ponte segue: avisar conclui com aviso, desligado não muda, as respostas sobem; reserva desta execução não sobe por cima de link", async () => {
  await novo([await ordem(1, D1)], "avisar"); assert.equal((await sobe()).c, 0); enche(FORA); fs.symlinkSync(FORA, RES); g(DADOS, "add", "-A"); g(DADOS, "commit", "-qm", "link à mão"); g(DADOS, "push", "-q", "origin", "HEAD:ponte-agentes"); const antes = retrato(FORA);
  const r = await conclui(D1, 1, entrega(1, { "a/x.mjs": "2\n" })); assert.deepEqual([r.status, r.reserva_solta], [201, false]); assert.match(r.aviso_recursos.erro, /não é pasta de verdade/); const s = await sobe(); assert.equal(s.c, 0, s.e); assert.match(g(ORIGEM, "show", "--name-only", "--format=", "ponte-agentes"), /ponte\/respostas\//);
  assert.throws(() => R.choquesVivos(DADOS, [cod(1)]), /não é pasta de verdade/); assert.deepEqual(retrato(FORA), antes);
  await novo([await ordem(1, D1)], "desligado"); fs.symlinkSync(FORA, RES); assert.deepEqual(await vai(D1, { acao: "fase", codigo: cod(1), fase: "conclusao", detalhe: "x" }), { status: 201, d: {} }); assert.deepEqual(retrato(FORA), antes);
});

// ------------------------------------------------------------------ C5: ordem retomada e aberta pelo pedido `fase` por sessão nova
const ABRE = ["recebida", "sessao_iniciada", "execucao"], S3 = "cse_019f95wTerceiraSessao0000", faseDe = (fase, s) => vai(D1, { acao: "fase", codigo: cod(1), fase, detalhe: "x" }, s);
const abreCom = async (s, fases = ABRE) => { for (const f of fases) assert.equal((await faseDe(f, s)).status, 201, f); };
test("RP-24 (C5) impedida, retomada (pendente ou acionada) e aberta por 'fase' por sessão nova: ela reserva e conclui em exigir; a antiga não", async () => {
  for (const estado of ["pendente", "acionada"]) for (const primeira of ["fases", "fase"]) {
    const caso = `${estado}, primeira aberta por ${primeira}`; await novo([await ordem(1, D1)], "exigir", primeira === "fases"); if (primeira === "fase") await abreCom(S1);
    assert.equal((await reserva(D1, 1, ["pasta:a/"])).status, 201); assert.equal((await faseDe("impedimento", S1)).reserva_solta, true); central.ordens[0].estado = estado;
    await abreCom(S2); const r = await reserva(D1, 1, ["pasta:a/"], S2); assert.equal(r.status, 201, `${caso}: ${r.erro}`);
    const c = entrega(1, { "a/x.mjs": "2\n" }); central.fases = []; for (const x of [await reserva(D1, 1, ["pasta:a/"], S1), await conclui(D1, 1, c, { s: S1 })]) { assert.equal(x.status, 409, caso); assert.match(x.erro, /por esta sessão/); } assert.deepEqual(central.fases, []);
    const f = await conclui(D1, 1, c, { s: S2 }); assert.deepEqual([f.status, f.reserva_solta, f.aviso_recursos], [201, true, undefined], `${caso}: ${f.erro}`);
  }
});
test("RP-25 (C5) sem retomada ninguém toma a ordem: em 'recebida' ou em execução, a dona continua a mesma e a outra sessão segue barrada", async () => {
  await novo([await ordem(1, D1)], "exigir", false); await abreCom(S1, ["recebida"]); await abreCom(S2, ["recebida", "sessao_iniciada"]); await abreCom(S1, ["sessao_iniciada", "execucao"]); await abreCom(S2, ["execucao"]);
  assert.match((await reserva(D1, 1, ["pasta:a/"], S2)).erro, /por esta sessão/); assert.equal((await reserva(D1, 1, ["pasta:a/"])).status, 201);
  central.ordens[0].estado = "acionada"; await abreCom(S2, ["recebida"]); await abreCom(S3, ["sessao_iniciada", "execucao"]); assert.match((await reserva(D1, 1, ["pasta:a/"], S3)).erro, /por esta sessão/, "no ciclo novo, só a primeira que abriu"); assert.equal((await reserva(D1, 1, ["pasta:a/"], S2)).status, 201);
});
test("RP-26 (C5) reserva que a sessão antiga deixou: a dona nova não conclui com ela; pede de novo e passa a ser dela", async () => {
  await novo([await ordem(1, D1)]); await reserva(D1, 1, ["pasta:a/"]); central.ordens[0].estado = "pendente"; await abreCom(S2); const c = entrega(1, { "a/x.mjs": "2\n" });
  assert.match((await conclui(D1, 1, c, { s: S2 })).erro, /reserva é de outra sessão/); assert.equal((await reserva(D1, 1, ["pasta:a/"], S2)).status, 201); assert.equal(guardadas().length, 1); assert.equal((await conclui(D1, 1, c, { s: S2 })).status, 201);
});
test("RP-27 (C5) resposta perdida: sem saber o estado, nada é gravado e a mesma fase repetida resolve; fase incerta não deixa a ordem presa à sessão antiga", async () => {
  await novo([await ordem(1, D1)]); central.ordens[0].estado = "pendente"; central.fora = D1; assert.match((await faseDe("recebida", S2)).erro, /retomada \(nada gravado/); assert.deepEqual(central.fases, []); central.fora = null; await abreCom(S2); assert.equal((await reserva(D1, 1, ["pasta:a/"], S2)).status, 201);
  for (const perde of [500, "conexão"]) { await novo([await ordem(1, D1)]); central.ordens[0].estado = "acionada"; central.perde = perde; await faseDe("recebida", S2); assert.equal(central.ordens[0].estado, "recebida", "a Central gravou"); central.perde = null; await abreCom(S2, ["sessao_iniciada", "execucao"]); assert.equal((await reserva(D1, 1, ["pasta:a/"], S2)).status, 201, String(perde)); }
  await novo([await ordem(1, D1)]); central.ordens[0].estado = "acionada"; central.recusa = 409; assert.equal((await faseDe("recebida", S2)).status, 409); central.recusa = null; central.ordens[0].estado = "em_execucao"; assert.equal((await reserva(D1, 1, ["pasta:a/"])).status, 201, "recusa certa não troca a dona");
});
test("RP-28 (C5) desligado: a fase não consulta as ordens nem anota dona, mesmo com a ordem retomada", async () => {
  await novo([await ordem(1, D1)], "desligado"); central.ordens[0].estado = "pendente"; central.fora = D1; const livro = () => (fs.readFileSync(path.join(DADOS, "ponte/processados.txt"), "utf8").match(/dona=/g) || []).length, antes = livro(); await abreCom(S2); assert.equal(livro(), antes); assert.ok(antes > 0);
});
