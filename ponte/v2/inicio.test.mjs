// node --test ponte/v2/inicio.test.mjs — início rápido (iniciar e fases). Parte 1: funções puras. Parte 2: ponta a ponta com o agente.mjs e o
// executar.mjs REAIS, Central de mentira por HTTP em 127.0.0.1 e chaves geradas na hora. Nenhuma rede externa, nenhum segredo real.
import { test, before, after } from "node:test"; import assert from "node:assert/strict";
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import http from "node:http"; import crypto from "node:crypto"; import { spawn } from "node:child_process";
const V2 = process.env.PONTE_V2 || path.dirname(new URL(import.meta.url).pathname), RAIZ = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..", "..");
const I = await import(path.join(V2, "inicio.mjs")), { decifrar, assinarPedido } = await import(path.join(V2, "cripto.mjs"));
const S = "cse_019f95wBKAubPgZJF7N61DPF", TSK = "TSK-20261225-WR6XAD", cod = (n) => "ORD-20261225-AAAAAAA" + n;
const S2 = "8c60ce7a-c74a-5281-93d0-8aad503d6ea7", vale = async () => ({ ok: true }), livre = () => I.registro("segredo");
const linha = (n, x = {}) => ({ codigo: cod(n), estado: "acionada", prioridade: "normal", pode_executar: true, ord: { ordem_id: cod(n), para: "dev1-claude", tarefa: TSK }, ...x });

// ------------------------------------------------------------------ parte 1
test("IN-01 escolhe só ordem conferida, deste agente, acionada e com o código igual ao assinado", () => {
  const e = (l) => I.escolherOrdem(l, "dev1-claude")?.codigo ?? null;
  assert.equal(e([linha(1)]), cod(1));
  for (const x of [{ pode_executar: false }, { pode_executar: undefined }, { estado: "pendente" }, { estado: "recebida" }, { estado: "em_execucao" }, { estado: "impedida" }, { codigo: cod(9) },
    { ord: { ordem_id: cod(1), para: "desenvolvedor-3" } }, { ord: { ordem_id: cod(1) } }]) assert.equal(e([linha(1, x)]), null, JSON.stringify(x));
  assert.equal(e([]), null); assert.equal(e(undefined), null);
});
test("IN-02 maior prioridade primeiro; empate fica com a mais antiga; valor estranho vale normal", () => {
  const e = (...p) => I.escolherOrdem(p.map((prioridade, k) => linha(k + 1, { prioridade })), "dev1-claude").codigo;
  assert.equal(e("baixa", "normal", "maxima", "alta"), cod(3)); assert.equal(e("normal", "normal"), cod(1)); assert.equal(e("baixa", "xyz"), cod(2)); assert.equal(e("xyz", "alta"), cod(2)); assert.equal(e("normal", "alta", "alta"), cod(2));
});
test("IN-03 sem cifra só passam chave_pedido e iniciar, e iniciar não leva nada além da sessão", () => {
  assert.equal(I.podeSemCifra({ acao: "chave_pedido" }), true); assert.equal(I.podeSemCifra({ v: 2, id: "x", agente: "a", em: "e", assinatura: "s", acao: "iniciar", sessao: S }), true);
  for (const acao of ["ordens", "fase", "fases", "nota", "tarefa", undefined]) assert.equal(I.podeSemCifra({ acao }), false);
  assert.throws(() => I.podeSemCifra({ acao: "iniciar", texto: "segredo" }), /só leva a sessão/);
});
test("IN-04 fases: só trecho seguido, na ordem; resto é recusado sem gravar", async () => {
  for (const v of [["recebida"], ["sessao_iniciada", "execucao"], ["recebida", "sessao_iniciada", "execucao"], ["execucao"]]) assert.deepEqual(I.fasesDoPedido(v), v);
  let n = 0; const api = { chamar: async () => { n++; return { status: 201, d: {} }; } }, F = (p) => I.fases(api, p, "dev1-claude", vale, livre());
  for (const v of [[], null, "recebida", ["execucao", "recebida"], ["recebida", "execucao"], ["recebida", "recebida"], ["execucao", "conclusao"], ["conclusao"], ["impedimento"]]) await assert.rejects(F({ codigo: cod(1), sessao: S, fases: v }), /nada gravado/);
  for (const x of [{ codigo: "ORD-1" }, { codigo: cod(1) + "/x" }, { sessao: "lixo" }, { sessao: undefined }, { tarefa: "../caixa" }]) await assert.rejects(F({ codigo: cod(1), sessao: S, fases: ["execucao"], ...x }));
  assert.equal(n, 0);
});
test("IN-05 fases para na primeira recusa ou na falha de rede e não lê a tarefa", async () => {
  for (const ruim of ["409", "rede"]) {
    const ch = []; const api = { chamar: async (m, r, c) => { if (r === "/pts/v1/ordens") return { status: 200, d: { ordens: [linha(1)] } }; ch.push(c?.fase || r); if (c?.fase === "sessao_iniciada") { if (ruim === "rede") throw new Error("caiu"); return { status: 409, d: { erro: "ordem já encerrada" } }; } return { status: 201, d: {} }; } };
    const r = await I.fases(api, { codigo: cod(1), tarefa: TSK, sessao: S, fases: ["recebida", "sessao_iniciada", "execucao"] }, "dev1-claude", vale, livre());
    assert.deepEqual(ch, ["recebida", "sessao_iniciada"]); assert.equal(r.tarefa, null); assert.equal(r.status, ruim === "rede" ? null : 409); assert.equal(r.fases[1].incerto, ruim === "rede" ? true : undefined);
  }
});
test("IN-06 iniciar sem sessão real, sem ordens legíveis ou com a Central fora: devolve a chave e não grava", async () => {
  const conferir = async () => ({ ok: true });
  for (const [sessao, get] of [[undefined, { status: 200, d: { ordens: [linha(1)] } }], ["https://github.com/x/actions/runs/1", { status: 200, d: { ordens: [linha(1)] } }], [S, { status: 401, d: { ordens: [linha(1)] } }], [S, { status: 200, d: {} }], [S, null]]) {
    const ch = []; const r = await I.iniciar({ chamar: async (m) => { ch.push(m); if (!get) throw new Error("fora"); return structuredClone(get); } }, { sessao }, "dev1-claude", "K", conferir, livre());
    assert.equal(r.chave_pedido, "K"); assert.equal(r.recebida, null); assert.ok(r.motivo); assert.deepEqual(ch, ["GET"]);
  }
});
test("IN-07 próximas fases: pelo estado real e pela sessão dona; ordem que não vale ou é de outra sessão dá null", () => {
  const reg = livre(), P = (estado, s = S, x = {}) => I.proximas(linha(1, { estado, ...x }), "dev1-claude", s, reg), [r, i, e] = I.ABERTURA;
  for (const x of ["acionada", "pendente"]) assert.deepEqual(P(x), [r, i, e]);
  assert.deepEqual(P("recebida"), [i, e], "sem dona anotada"); assert.equal(P("em_execucao"), null, "em execução sem dona anotada");
  reg.anotar(cod(1), S, r); assert.deepEqual(P("recebida"), [i, e]); assert.equal(P("recebida", S2), null); assert.deepEqual(P("em_execucao"), []); assert.equal(P("em_execucao", S2), null);
  reg.anotar(cod(1), S, i); assert.deepEqual(P("recebida"), [e]); reg.anotar(cod(1), S, e); assert.deepEqual(P("recebida"), [e], "execução tentada e não gravada"); assert.deepEqual(P("em_execucao"), []);
  assert.deepEqual(P("acionada", S2), [r, i, e], "reaberta: ciclo novo, outra sessão pode"); reg.anotar(cod(1), S2, r); assert.equal(P("recebida"), null); assert.deepEqual(P("recebida", S2), [i, e]);
  for (const x of [{ pode_executar: false }, { codigo: cod(9) }, { ord: { ordem_id: cod(1), para: "desenvolvedor-3" } }]) assert.equal(P("acionada", S, x), null); for (const x of ["impedida", "concluida", "cancelada", undefined]) assert.equal(P(x), null);
});
test("IN-08 registro: só HMAC no livro, a última linha vale, segredo ou linha estranha não forja dona", () => {
  const a = I.registro("k"); a.anotar(cod(1), S, "recebida"); const l1 = "id ok 2026" + a.marca(), b = I.registro("k", [l1]); assert.deepEqual(b.ver(cod(1), S), { minha: true, n: 0 }); assert.equal(b.ver(cod(1), S2).minha, false); assert.equal(b.ver(cod(2), S).minha, null); assert.equal(b.marca(), "");
  for (const x of [cod(1), S, "recebida"]) assert.ok(!l1.includes(x)); b.anotar(cod(1), S2, "recebida"); assert.equal(I.registro("k", [l1, "id2 ok 2026" + b.marca()]).ver(cod(1), S).minha, false);
  assert.equal(I.registro("outro", [l1]).ver(cod(1), S).minha, null); assert.equal(I.registro("k", ["id ok 2026", "", l1 + "x", l1.replace("dona", "x")]).ver(cod(1), S).minha, null);
});
test("IN-09 incerto (rede cortada, conexão que nem abriu, 5xx com ou sem corpo): a sessão segue dona e a fase incerta NÃO conta como gravada", async () => {
  const falhas = [new Error("fetch failed", { cause: { code: "UND_ERR_SOCKET" } }), new Error("fetch failed", { cause: { code: "ECONNREFUSED" } }), { status: 502, d: { txt: "bad gateway" } }, { status: 500, d: { erro: "falha interna" } }];
  for (const falha of falhas) for (const [k, fase] of I.ABERTURA.entries()) {
    const reg = livre(), o = linha(1, { estado: k ? "recebida" : "acionada" }), P = (estado, s = S) => I.proximas({ ...o, estado }, "dev1-claude", s, reg); if (k === 2) reg.anotar(cod(1), S, "sessao_iniciada");
    const r = await I.fases({ chamar: async (m) => { if (m === "GET") return { status: 200, d: { ordens: [o] } }; if (falha instanceof Error) throw falha; return falha; } }, { codigo: cod(1), sessao: S, fases: I.ABERTURA.slice(k) }, "dev1-claude", vale, reg);
    assert.equal(r.incerto, true); assert.deepEqual(r.fases.map((x) => x.fase), [fase]); assert.ok(!r.ja_registradas.includes(fase)); assert.equal(reg.ver(cod(1), S).minha, true); assert.equal(P("recebida", S2), null); assert.equal(P("em_execucao", S2), null);
    assert.deepEqual(P("recebida"), I.ABERTURA.slice(k === 2 ? 2 : 1), "a incerta volta a ser mandada antes da seguinte: " + fase); assert.deepEqual(P("em_execucao"), []);
  }
});
test("IN-10 ordens ilegíveis antes de gravar: 'fases' não grava; falha passageira vem como incerta, recusa não", async () => {
  for (const [g, inc] of [[null, true], [{ status: 503, d: {} }, true], [{ status: 200, d: {} }, true], [{ status: 401, d: { erro: "x" } }, undefined]]) { const ch = [], r = await I.fases({ chamar: async (m) => { ch.push(m); if (!g) throw new Error("fora"); return g; } }, { codigo: cod(1), sessao: S, fases: ["execucao"] }, "dev1-claude", vale, livre()); assert.equal(r.incerto, inc); assert.ok(![200, 201].includes(r.status)); assert.match(r.erro, /nada gravado/); assert.deepEqual(ch, ["GET"]); }
});

// ------------------------------------------------------------------ parte 2
const T = fs.mkdtempSync(path.join(os.tmpdir(), "inicio-")), COD = path.join(T, "codigo"), DADOS = path.join(T, "dados"), CH = path.join(T, "chaves");
const par = (t) => { const k = crypto.generateKeyPairSync(t); return { pub: k.publicKey.export({ type: "spki", format: "pem" }), priv: k.privateKey.export({ type: "pkcs8", format: "pem" }), k }; };
const ass = par("ed25519"), cif = par("x25519"), joana = par("ed25519"), intruso = par("ed25519"), HMAC = "hmac-de-teste";
let K, srv, url, central, seqReq = 0;
const u = (b) => Buffer.from(b).toString("base64url");
before(async () => {
  K = await import(path.join(RAIZ, "custodia", "ordens-core.mjs"));
  fs.mkdirSync(path.join(COD, "ponte"), { recursive: true }); fs.cpSync(V2, path.join(COD, "ponte", "v2"), { recursive: true }); fs.mkdirSync(path.join(COD, "custodia")); fs.mkdirSync(CH);
  fs.copyFileSync(path.join(RAIZ, "custodia", "ordens-core.mjs"), path.join(COD, "custodia", "ordens-core.mjs"));
  fs.writeFileSync(path.join(COD, "ponte/v2/chaves/dev1-rotina.json"), JSON.stringify({ agente: "dev1-claude", identidade: "dev1-rotina", assinatura_ed25519: ass.pub, cifra_x25519: cif.pub, segredos: "PTS_DEV1", pedido_cifrado_obrigatorio: true, ativa: true }));
  // passkey de teste (P-256) que autoriza a delegação de teste da "joana"
  const pk = crypto.generateKeyPairSync("ec", { namedCurve: "P-256" }), rp = "rf-sistemas.github.io", origem = "https://rf-sistemas.github.io";
  const chave = { credencial: "teste", spki: u(pk.publicKey.export({ type: "spki", format: "der" })), rp, origem }, sha = (x) => crypto.createHash("sha256").update(x).digest();
  const arq = { versao: "PTS-CHAVES/1", chaves: [{ emissor: "joana", chave_id: "j1", tipo: "agente", publica_b64url: joana.k.publicKey.export({ format: "jwk" }).x, valida_ate: "2099-01-01T00:00:00Z" }],
    delegacoes: { joana: { classes: ["hml_baixo_risco"], validade_max_horas: 48, para: ["dev1-claude", "desenvolvedor-3"], tipos: ["executar", "auditar"] } } };
  const cliente = Buffer.from(JSON.stringify({ type: "webauthn.get", origin: origem, challenge: u(sha(K.corpoAutorizacao(arq))) })), aut = Buffer.concat([sha(rp), Buffer.from([5, 0, 0, 0, 1])]);
  arq.autorizacao = { credencial: "teste", cliente: u(cliente), autenticador: u(aut), assinatura: u(crypto.sign("sha256", Buffer.concat([aut, sha(cliente)]), pk.privateKey)) };
  fs.writeFileSync(path.join(COD, "custodia/renato-passkey.json"), JSON.stringify(chave)); fs.writeFileSync(path.join(COD, "custodia/chaves-ordens.json"), JSON.stringify(arq));
  fs.writeFileSync(path.join(CH, "assinatura.pem"), ass.priv); fs.writeFileSync(path.join(CH, "cifra.pem"), cif.priv);
  srv = http.createServer((q, s) => { let b = ""; q.on("data", (x) => b += x).on("end", () => {
    const corpo = b ? JSON.parse(b) : null, resp = (st, d) => { s.writeHead(st, { "Content-Type": "application/json" }); s.end(JSON.stringify(d)); };
    central.log.push(`${q.method} ${q.url}${corpo?.fase ? " " + corpo.fase : ""}`); let m;
    if (q.url === "/pts/v1/ordens") return resp(200, { ordens: central.ordens });
    if ((m = q.url.match(/tarefas\/(.+)$/))) return resp(200, { id: m[1], proximo_seq: 7 });
    if ((m = q.url.match(/ordens\/(.+)\/fase$/))) {
      const { integridade, ...resto } = corpo; assert.equal(integridade.emissor, "dev1-claude");
      if (central.cai?.[corpo.fase] === "antes") { delete central.cai[corpo.fase]; return s.destroy(); }
      if (central.recusa === corpo.fase) return resp(409, { erro: "ordem já encerrada (cancelada)" });
      const o = central.ordens.find((x) => x.codigo === m[1]); if (!o) return resp(404, { erro: "ordem inexistente ou de outro agente" });
      o.estado = corpo.fase === "execucao" ? "em_execucao" : "recebida"; central.fases.push({ codigo: m[1], ...resto }); if (central.cai?.[corpo.fase] === "depois") { delete central.cai[corpo.fase]; return s.destroy(); } return resp(201, { status: 201 });
    }
    resp(404, {});
  }); });
  await new Promise((r) => srv.listen(0, "127.0.0.1", r)); url = `http://127.0.0.1:${srv.address().port}`;
});
after(() => { srv.close(); fs.rmSync(T, { recursive: true, force: true }); });

async function ordem(n, { prioridade = "normal", estado = "acionada", por = joana, codigo, ...x } = {}) {
  const ord = { versao: "ORD/1", ordem_id: cod(n), emissor: "joana", chave_id: "j1", classe: "hml_baixo_risco", tarefa: TSK, texto: "trabalho de teste", emitida_em: new Date(Date.now() - 6e4).toISOString(), expira_em: new Date(Date.now() + 36e5).toISOString(), para: "dev1-claude", tipo: "executar", ...x };
  return { codigo: codigo || cod(n), ord, assinatura: await K.assinarEd25519(ord, por.priv), tarefa: TSK, tipo: "executar", prioridade, estado };
}
const roda = (args, env) => new Promise((ok) => { const p = spawn(process.execPath, args, { env: { PATH: process.env.PATH, ...env } }); let o = "", e = ""; p.stdout.on("data", (x) => o += x); p.stderr.on("data", (x) => e += x); p.on("close", (c) => ok({ c, o, e })); });
let sessaoAtual = S; const agente = (...a) => roda([path.join(COD, "ponte/v2/agente.mjs"), ...a], { PONTE_CHAVES: CH, CLAUDE_CODE_SESSION_ID: sessaoAtual });
const ponte = () => roda([path.join(COD, "ponte/v2/executar.mjs"), DADOS], { PTS_URL: url, PTS_DEV1_TOKEN: "t", PTS_DEV1_HMAC: HMAC, EXECUCAO_URL: "https://github.com/x/actions/runs/1", RUNNER_TEMP: T });
const novo = async (ordens, x = {}) => { fs.rmSync(DADOS, { recursive: true, force: true }); fs.mkdirSync(path.join(DADOS, "ponte/pedidos"), { recursive: true }); fs.rmSync(path.join(CH, "pedido.key"), { force: true }); central = { ordens, fases: [], log: [], ...x }; };
const resposta = (id) => JSON.parse(fs.readFileSync(path.join(DADOS, "ponte/respostas", id + ".json"), "utf8"));
const abre = (id) => { const r = resposta(id); return r.cifra ? { ...r, conteudo: decifrar(r.cifra, cif.priv) } : r; };
async function pedir(corpo, s = S) { sessaoAtual = s; const r = await agente("pedir", DADOS, "dev1-rotina", JSON.stringify(corpo)); sessaoAtual = S; assert.equal(r.c, 0, r.e); return path.basename(r.o.trim(), ".json"); }
const guardar = (id) => agente("guardar-chave", path.join(DADOS, "ponte/respostas", id + ".json"), "dev1-rotina");
const vai = async (corpo, s) => { const id = await pedir(corpo, s); await ponte(); return abre(id).conteudo.resultado; }, comeca = async (s) => { const a = await pedir({ acao: "iniciar" }, s); await ponte(); await guardar(a); return abre(a).conteudo.resultado; };
const FASES = (fases, n = 1) => ({ acao: "fases", codigo: cod(n), fases, tarefa: TSK }), gravadas = (n = 1) => central.fases.filter((x) => x.codigo === cod(n)).map((x) => x.fase);
/** o push das respostas de UMA execução falhou: some o que ela escreveu, o pedido fica */
const livro = () => path.join(DADOS, "ponte/processados.txt"), perde = async (corpo, s) => { const antes = fs.existsSync(livro()) ? fs.readFileSync(livro(), "utf8") : ""; const id = await pedir(corpo, s); await ponte(); fs.rmSync(path.join(DADOS, "ponte/respostas", id + ".json")); fs.writeFileSync(livro(), antes); await ponte(); return abre(id).conteudo.resultado; };
function forjar(corpo, priv = ass.priv, em = new Date()) { const id = `forjado-${++seqReq}`; fs.writeFileSync(path.join(DADOS, "ponte/pedidos", id + ".json"), JSON.stringify(assinarPedido({ v: 2, id, agente: "dev1-rotina", em: em.toISOString(), ...corpo }, priv))); return id; }

test("PP-01 caminho novo: 2 idas à ponte até 'em execução', na sequência real e com a sessão real em todas as fases", async () => {
  await novo([await ordem(1)]);
  const a = await pedir({ acao: "iniciar" }); assert.equal((await ponte()).c, 0);
  assert.equal(central.ordens[0].estado, "recebida"); assert.equal((await guardar(a)).c, 0);
  const r = abre(a).conteudo.resultado; assert.equal(r.recebida.status, 201); assert.equal(r.recebida.codigo, cod(1)); assert.equal(r.ordens.d.ordens[0].pode_executar, true);
  const b = await pedir({ acao: "fases", codigo: cod(1), fases: ["sessao_iniciada", "execucao"], tarefa: TSK }); await ponte();
  const f = abre(b).conteudo.resultado; assert.equal(f.status, 201); assert.equal(f.tarefa.d.proximo_seq, 7);
  assert.deepEqual(central.fases.map((x) => [x.fase, x.sessao]), [["recebida", S], ["sessao_iniciada", S], ["execucao", S]]);
});
test("PP-02 caminho antigo continua igual: chave_pedido, ordens, tarefa e três fases separadas", async () => {
  await novo([await ordem(1)]);
  const a = await pedir({ acao: "chave_pedido" }); await ponte(); assert.equal((await guardar(a)).c, 0);
  const b = await pedir({ acao: "ordens" }); await ponte(); assert.equal(abre(b).conteudo.resultado.d.ordens[0].pode_executar, true); assert.deepEqual(central.fases, []);
  await pedir({ acao: "tarefa", tarefa: TSK }); await ponte();
  for (const fase of I.ABERTURA) { await pedir({ acao: "fase", codigo: cod(1), fase }); await ponte(); }
  assert.deepEqual(central.fases.map((x) => x.fase), I.ABERTURA);
});
test("PP-03 ordem vencida, com assinatura alheia, alterada, de outro agente ou com código trocado no banco: nada é gravado", async () => {
  const alterada = await ordem(3); alterada.ord.texto = "outro texto";
  const l = [await ordem(1, { emitida_em: new Date(Date.now() - 72e5).toISOString(), expira_em: new Date(Date.now() - 1e3).toISOString() }), await ordem(2, { por: intruso }), alterada, await ordem(4, { para: "desenvolvedor-3", tipo: "auditar" }), await ordem(5, { codigo: cod(6) })];
  await novo(l); const a = await pedir({ acao: "iniciar" }); await ponte();
  const r = abre(a).conteudo.resultado; assert.equal(r.recebida, null); assert.match(r.motivo, /nada gravado/); assert.deepEqual(central.log, ["GET /pts/v1/ordens"]);
  assert.deepEqual(r.ordens.d.ordens.map((o) => o.pode_executar), [false, false, false, false, true]); assert.match(r.ordens.d.ordens[0].motivo, /vencida/);
});
test("PP-04 várias ordens: só UMA recebe 'recebida', a válida de maior prioridade, mesmo com uma inválida acima dela", async () => {
  await novo([await ordem(1), await ordem(2, { prioridade: "maxima", por: intruso }), await ordem(3, { prioridade: "alta" })]);
  await pedir({ acao: "iniciar" }); await ponte();
  assert.deepEqual(central.fases.map((x) => x.codigo), [cod(3)]);
  await novo([await ordem(1), await ordem(4, { estado: "em_execucao" })]); const r = await comeca(); assert.equal(r.recebida, null); assert.match(r.motivo, /já há ordem/); assert.deepEqual(central.fases, []); assert.equal(r.ordens.d.ordens[1].proximas, null);
  assert.equal((await vai(FASES(r.ordens.d.ordens[0].proximas))).status, 201); assert.deepEqual(gravadas(), I.ABERTURA, "a ordem nova não fica bloqueada: abre inteira na segunda ida");
});
test("PP-05 pedido repetido: a ponte processa uma vez, mesmo sem o arquivo da resposta; segundo 'iniciar' não regrava", async () => {
  await novo([await ordem(1)]); const a = await pedir({ acao: "iniciar" }); await ponte(); await ponte(); assert.equal(central.fases.length, 1);
  fs.rmSync(path.join(DADOS, "ponte/respostas", a + ".json")); await ponte(); assert.equal(central.fases.length, 1);
  const b = await pedir({ acao: "iniciar" }); await ponte(); assert.equal(central.fases.length, 1); assert.equal(abre(b).conteudo.resultado.recebida, null);
  await guardar(b); const f = await pedir({ acao: "fases", codigo: cod(1), fases: ["sessao_iniciada", "execucao"] }); await ponte(); assert.equal(central.fases.length, 3);
  const chamadas = central.log.length; fs.rmSync(path.join(DADOS, "ponte/respostas", f + ".json")); await ponte(); assert.equal(central.fases.length, 3, "fases repetido não regrava"); assert.equal(central.log.length, chamadas, "id já processado nem chega à Central");
});
test("PP-06 pedido de 'iniciar' com outra chave, adulterado, vencido ou com campo a mais é recusado sem tocar a Central", async () => {
  await novo([await ordem(1)]);
  const ids = [forjar({ acao: "iniciar", sessao: S }, intruso.priv), forjar({ acao: "iniciar", sessao: S }, ass.priv, new Date(Date.now() - 31 * 6e4)), forjar({ acao: "iniciar", sessao: S, texto: "x" }), forjar({ acao: "fases", codigo: cod(1), fases: ["recebida"], sessao: S }), forjar({ acao: "ordens" })];
  const ad = forjar({ acao: "iniciar", sessao: S }), f = path.join(DADOS, "ponte/pedidos", ad + ".json"); fs.writeFileSync(f, fs.readFileSync(f, "utf8").replace(S, "cse_outrasessao99")); ids.push(ad);
  await ponte(); for (const id of ids) assert.equal(resposta(id).situacao, "recusado", id); assert.deepEqual(central.log, []);
});
test("PP-07 sigilo: a resposta pública não mostra chave, ordem nem sessão; 'ler' esconde a chave", async () => {
  await novo([await ordem(1)]); const a = await pedir({ acao: "iniciar" }); const p = await ponte();
  const chave = abre(a).conteudo.resultado.chave_pedido, pub = JSON.stringify(resposta(a)); assert.equal(Buffer.from(chave, "base64").length, 32);
  for (const x of [chave, cod(1), TSK, S]) assert.ok(!pub.includes(x)); for (const x of [chave, S]) assert.ok(!p.o.includes(x));
  const l = await agente("ler", path.join(DADOS, "ponte/respostas", a + ".json"), "dev1-rotina"); assert.equal(l.c, 0); assert.ok(!l.o.includes(chave)); assert.ok(l.o.includes(cod(1)));
  await guardar(a); const b = await pedir({ acao: "fases", codigo: cod(1), fases: ["execucao"] }), t = fs.readFileSync(path.join(DADOS, "ponte/pedidos", b + ".json"), "utf8"); assert.ok(!t.includes(cod(1)) && !t.includes("execucao"));
});
test("PP-08 a Central recusa uma fase: a sequência para ali e o agente recebe o motivo", async () => {
  await novo([await ordem(1)], { recusa: "sessao_iniciada" }); const a = await pedir({ acao: "iniciar" }); await ponte(); await guardar(a);
  const b = await pedir({ acao: "fases", codigo: cod(1), fases: ["sessao_iniciada", "execucao"], tarefa: TSK }); await ponte();
  const r = abre(b).conteudo.resultado; assert.equal(r.status, 409); assert.equal(r.incerto, undefined); assert.match(r.fases[0].erro, /cancelada/); assert.deepEqual(central.fases.map((x) => x.fase), ["recebida"]); assert.ok(!central.log.some((x) => x.includes("execucao") || x.includes("/tarefas/")));
  await novo([await ordem(1)], { recusa: "recebida" }); const c = await pedir({ acao: "iniciar" }); await ponte(); const z = abre(c).conteudo.resultado; assert.equal(z.recebida.status, 409); assert.ok(z.chave_pedido);
});
test("PP-09 a rotina do D1 usa pedidos que a ponte aceita", async () => {
  const doc = fs.readFileSync(path.join(RAIZ, "docs/acionamento/dev1-rotina.md"), "utf8"); assert.ok(doc.includes(`'{"acao":"iniciar"}'`));
  const m = doc.match(/`(\{"acao":"fases"[^`]*\})`/)[1].replace("<ordem>", cod(1)).replace("<tarefa>", TSK);
  await novo([await ordem(1)]); await guardar(await pedir({ acao: "iniciar" }).then(async (a) => { await ponte(); return a; }));
  const b = await pedir(JSON.parse(m)); await ponte(); assert.equal(abre(b).conteudo.resultado.status, 201);
  assert.match(doc, /chave_pedido[\s\S]{0,200}"acao":"ordens"/, "a volta ao caminho antigo está escrita");
});

// ------------------------------------------------------------------ E-1 e E-2 do parecer do D3 (solutions-tests 1cd571a)
test("PP-10 (P-1) push do 'iniciar' perdido e reprocessado: nenhuma outra ordem é marcada e a sessão segue na dela", async () => {
  await novo([await ordem(1), await ordem(2)]); const r = await perde({ acao: "iniciar" }); assert.equal(r.recebida, null); assert.deepEqual(central.ordens.map((o) => o.estado), ["recebida", "acionada"]); assert.deepEqual(r.ordens.d.ordens[0].proximas, ["sessao_iniciada", "execucao"]);
  await guardar(fs.readdirSync(path.join(DADOS, "ponte/respostas"))[0].slice(0, -5)); assert.equal((await vai(FASES(r.ordens.d.ordens[0].proximas))).status, 201); assert.deepEqual(gravadas(), I.ABERTURA);
});
test("PP-11 (P-2) salto: 'execucao' em ordem só acionada ou só recebida é recusada sem gravar", async () => {
  await novo([await ordem(1, { estado: "pendente" })]); await comeca(); for (const f of [["execucao"], ["sessao_iniciada", "execucao"]]) assert.equal((await vai(FASES(f))).status, 409); assert.deepEqual(central.fases, []);
  await novo([await ordem(1)]); await comeca(); const r = await vai(FASES(["execucao"])); assert.equal(r.status, 409); assert.match(r.erro, /próxima é sessao_iniciada/); assert.equal(r.tarefa, null); assert.deepEqual(gravadas(), ["recebida"]);
});
test("PP-12 (P-3) outra sessão não abre nem continua ordem que já tem dona, em 'recebida' ou em execução", async () => {
  await novo([await ordem(1)]); await comeca(); const b = await comeca(S2); assert.equal(b.recebida, null); assert.equal(b.ordens.d.ordens[0].pode_executar, true); assert.equal(b.ordens.d.ordens[0].proximas, null);
  const tenta = async () => { for (const f of [I.ABERTURA, ["sessao_iniciada", "execucao"], ["execucao"]]) { const r = await vai(FASES(f), S2); assert.equal(r.status, 409); assert.match(r.erro, /outra sessão/); } };
  await tenta(); assert.deepEqual(gravadas(), ["recebida"]); assert.equal((await vai(FASES(["sessao_iniciada", "execucao"]))).status, 201); await tenta(); assert.ok(central.fases.every((x) => x.sessao === S)); assert.deepEqual(gravadas(), I.ABERTURA);
});
test("PP-13 (P-4) repetição: push de 'fases' perdido ou pedido reenviado não regrava, e a sessão recebe 200 com a tarefa", async () => {
  await novo([await ordem(1)]); await comeca(); const r = await perde(FASES(["sessao_iniciada", "execucao"])); assert.equal(r.status, 200); assert.deepEqual(r.ja_registradas, ["sessao_iniciada", "execucao"]); assert.equal(r.tarefa.d.proximo_seq, 7); assert.deepEqual(gravadas(), I.ABERTURA);
  assert.equal((await vai(FASES(I.ABERTURA))).status, 200); assert.deepEqual(gravadas(), I.ABERTURA);
});
test("PP-14 (E-2, N-1) resposta incerta: o mesmo pedido, mandado mais uma vez, completa a trilha; nenhuma fase falta nem é dada por gravada sem confirmação", async () => {
  const [r0, i, e] = I.ABERTURA, f = FASES([i, e]);
  for (const [fase, quando, trilha, ja] of [[i, "antes", I.ABERTURA, []], [i, "depois", [r0, i, i, e], []], [e, "antes", I.ABERTURA, [i]], [e, "depois", I.ABERTURA, [i, e]]]) {
    await novo([await ordem(1)], { cai: { [fase]: quando } }); await comeca(); const a = await vai(f), nome = fase + " " + quando; assert.equal(a.incerto, true); assert.equal(a.tarefa, null); assert.ok(!a.ja_registradas.includes(fase));
    assert.equal((await vai(f, S2)).status, 409, "outra sessão não entra no meio: " + nome);
    const b = await vai(f); assert.equal(b.status, ja.includes(e) ? 200 : 201, nome); assert.deepEqual(b.ja_registradas, ja, nome); assert.equal(b.tarefa.status, 200); assert.deepEqual(gravadas(), trilha, nome); assert.ok(central.fases.every((x) => x.sessao === S));
    assert.equal((await vai(f)).status, 200); assert.deepEqual(gravadas(), trilha, "depois de completa não repete: " + nome);
  }
  for (const quando of ["antes", "depois"]) { await novo([await ordem(1), await ordem(2)], { cai: { recebida: quando } }); const r = await comeca(); assert.equal(r.recebida.incerto, true); assert.equal((await vai(FASES(r.ordens.d.ordens[0].proximas))).status, 201); assert.deepEqual(gravadas(), I.ABERTURA, "recebida " + quando); assert.deepEqual(gravadas(2), [], "nenhuma outra ordem é tocada"); }
});
test("PP-16 (N-1) 'sessao_iniciada' que cai duas vezes: 'execucao' nunca entra antes dela", async () => {
  await novo([await ordem(1)]); await comeca(); const f = FASES(["sessao_iniciada", "execucao"]);
  for (let k = 0; k < 2; k++) { central.cai = { sessao_iniciada: "antes" }; const r = await vai(f); assert.equal(r.incerto, true); assert.deepEqual(gravadas(), ["recebida"]); assert.equal((await vai(FASES(["execucao"]), S)).status, 409, "nem pedindo só execucao"); }
  assert.equal((await vai(FASES(["sessao_iniciada"]))).status, 201); const r = await vai(f); assert.equal(r.status, 201); assert.deepEqual(r.ja_registradas, ["sessao_iniciada"], "confirmada: não se repete"); assert.deepEqual(gravadas(), I.ABERTURA);
});
test("PP-15 fluxo normal: continuam 2 idas; a conferência é uma leitura a mais dentro da mesma execução; o livro público só ganha HMAC", async () => {
  await novo([await ordem(1)]); const r = await comeca(); central.log.length = 0; assert.equal((await vai(FASES(r.ordens.d.ordens[0].proximas))).status, 201);
  assert.deepEqual(central.log, ["GET /pts/v1/ordens", `POST /pts/v1/ordens/${cod(1)}/fase sessao_iniciada`, `POST /pts/v1/ordens/${cod(1)}/fase execucao`, "GET /pts/v1/tarefas/" + TSK]);
  const l = fs.readFileSync(livro(), "utf8"); assert.equal(l.trim().split("\n").length, 2); for (const x of [cod(1), TSK, S, "execucao"]) assert.ok(!l.includes(x)); assert.match(l, /^(\S+ ok \S+ dona=[0-9a-f]{32}\.[0-9a-f]{32}\n){2}$/);
});
