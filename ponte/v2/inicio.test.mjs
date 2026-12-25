// node --test ponte/v2/inicio.test.mjs — início rápido (iniciar e fases). Parte 1: funções puras. Parte 2: ponta a ponta com o agente.mjs e o
// executar.mjs REAIS, Central de mentira por HTTP em 127.0.0.1 e chaves geradas na hora. Nenhuma rede externa, nenhum segredo real.
import { test, before, after } from "node:test"; import assert from "node:assert/strict";
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import http from "node:http"; import crypto from "node:crypto"; import { spawn } from "node:child_process";
const V2 = process.env.PONTE_V2 || path.dirname(new URL(import.meta.url).pathname), RAIZ = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..", "..");
const I = await import(path.join(V2, "inicio.mjs")), { decifrar, assinarPedido } = await import(path.join(V2, "cripto.mjs"));
const S = "cse_019f95wBKAubPgZJF7N61DPF", TSK = "TSK-20261225-WR6XAD", cod = (n) => "ORD-20261225-AAAAAAA" + n;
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
  let n = 0; const api = { chamar: async () => { n++; return { status: 201, d: {} }; } };
  for (const v of [[], null, "recebida", ["execucao", "recebida"], ["recebida", "execucao"], ["recebida", "recebida"], ["execucao", "conclusao"], ["conclusao"], ["impedimento"]]) await assert.rejects(I.fases(api, { codigo: cod(1), sessao: S, fases: v }), /nada gravado/);
  for (const x of [{ codigo: "ORD-1" }, { codigo: cod(1) + "/x" }, { sessao: "lixo" }, { sessao: undefined }, { tarefa: "../caixa" }]) await assert.rejects(I.fases(api, { codigo: cod(1), sessao: S, fases: ["execucao"], ...x }));
  assert.equal(n, 0);
});
test("IN-05 fases para na primeira recusa ou na falha de rede e não lê a tarefa", async () => {
  for (const ruim of ["409", "rede"]) {
    const ch = []; const api = { chamar: async (m, r, c) => { ch.push(c?.fase || r); if (c?.fase === "sessao_iniciada") { if (ruim === "rede") throw new Error("caiu"); return { status: 409, d: { erro: "ordem já encerrada" } }; } return { status: 201, d: {} }; } };
    const r = await I.fases(api, { codigo: cod(1), tarefa: TSK, sessao: S, fases: ["recebida", "sessao_iniciada", "execucao"] });
    assert.deepEqual(ch, ["recebida", "sessao_iniciada"]); assert.equal(r.tarefa, null); assert.equal(r.status, ruim === "rede" ? null : 409); assert.equal(r.fases[1].incerto, ruim === "rede" ? true : undefined);
  }
});
test("IN-06 iniciar sem sessão real, sem ordens legíveis ou com a Central fora: devolve a chave e não grava", async () => {
  const conferir = async () => ({ ok: true });
  for (const [sessao, get] of [[undefined, { status: 200, d: { ordens: [linha(1)] } }], ["https://github.com/x/actions/runs/1", { status: 200, d: { ordens: [linha(1)] } }], [S, { status: 401, d: { ordens: [linha(1)] } }], [S, { status: 200, d: {} }], [S, null]]) {
    const ch = []; const r = await I.iniciar({ chamar: async (m) => { ch.push(m); if (!get) throw new Error("fora"); return structuredClone(get); } }, { sessao }, "dev1-claude", "K", conferir);
    assert.equal(r.chave_pedido, "K"); assert.equal(r.recebida, null); assert.ok(r.motivo); assert.deepEqual(ch, ["GET"]);
  }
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
      if (central.recusa === corpo.fase) return resp(409, { erro: "ordem já encerrada (cancelada)" });
      const o = central.ordens.find((x) => x.codigo === m[1]); if (!o) return resp(404, { erro: "ordem inexistente ou de outro agente" });
      o.estado = corpo.fase === "execucao" ? "em_execucao" : "recebida"; central.fases.push({ codigo: m[1], ...resto }); return resp(201, { status: 201 });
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
const agente = (...a) => roda([path.join(COD, "ponte/v2/agente.mjs"), ...a], { PONTE_CHAVES: CH, CLAUDE_CODE_SESSION_ID: S });
const ponte = () => roda([path.join(COD, "ponte/v2/executar.mjs"), DADOS], { PTS_URL: url, PTS_DEV1_TOKEN: "t", PTS_DEV1_HMAC: HMAC, EXECUCAO_URL: "https://github.com/x/actions/runs/1", RUNNER_TEMP: T });
const novo = async (ordens, x = {}) => { fs.rmSync(DADOS, { recursive: true, force: true }); fs.mkdirSync(path.join(DADOS, "ponte/pedidos"), { recursive: true }); fs.rmSync(path.join(CH, "pedido.key"), { force: true }); central = { ordens, fases: [], log: [], ...x }; };
const resposta = (id) => JSON.parse(fs.readFileSync(path.join(DADOS, "ponte/respostas", id + ".json"), "utf8"));
const abre = (id) => { const r = resposta(id); return r.cifra ? { ...r, conteudo: decifrar(r.cifra, cif.priv) } : r; };
async function pedir(corpo) { const r = await agente("pedir", DADOS, "dev1-rotina", JSON.stringify(corpo)); assert.equal(r.c, 0, r.e); return path.basename(r.o.trim(), ".json"); }
const guardar = (id) => agente("guardar-chave", path.join(DADOS, "ponte/respostas", id + ".json"), "dev1-rotina");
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
  await novo([await ordem(1), await ordem(2, { prioridade: "maxima", por: intruso }), await ordem(3, { prioridade: "alta" }), await ordem(4, { prioridade: "maxima", estado: "em_execucao" })]);
  await pedir({ acao: "iniciar" }); await ponte();
  assert.deepEqual(central.fases.map((x) => x.codigo), [cod(3)]); assert.equal(central.ordens[3].estado, "em_execucao");
});
test("PP-05 pedido repetido: a ponte processa uma vez, mesmo sem o arquivo da resposta; segundo 'iniciar' não regrava", async () => {
  await novo([await ordem(1)]); const a = await pedir({ acao: "iniciar" }); await ponte(); await ponte(); assert.equal(central.fases.length, 1);
  fs.rmSync(path.join(DADOS, "ponte/respostas", a + ".json")); await ponte(); assert.equal(central.fases.length, 1);
  const b = await pedir({ acao: "iniciar" }); await ponte(); assert.equal(central.fases.length, 1); assert.equal(abre(b).conteudo.resultado.recebida, null);
  await guardar(b); const f = await pedir({ acao: "fases", codigo: cod(1), fases: ["sessao_iniciada", "execucao"] }); await ponte(); assert.equal(central.fases.length, 3);
  fs.rmSync(path.join(DADOS, "ponte/respostas", f + ".json")); await ponte(); assert.equal(central.fases.length, 3, "fases repetido não regrava");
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
  const r = abre(b).conteudo.resultado; assert.equal(r.status, 409); assert.match(r.fases[0].erro, /cancelada/); assert.deepEqual(central.fases.map((x) => x.fase), ["recebida"]); assert.ok(!central.log.some((x) => x.includes("execucao") || x.includes("/tarefas/")));
  await novo([await ordem(1)], { recusa: "recebida" }); const c = await pedir({ acao: "iniciar" }); await ponte(); const z = abre(c).conteudo.resultado; assert.equal(z.recebida.status, 409); assert.ok(z.chave_pedido);
});
test("PP-09 a rotina do D1 usa pedidos que a ponte aceita", async () => {
  const doc = fs.readFileSync(path.join(RAIZ, "docs/acionamento/dev1-rotina.md"), "utf8"); assert.ok(doc.includes(`'{"acao":"iniciar"}'`));
  const m = doc.match(/`(\{"acao":"fases"[^`]*\})`/)[1].replace("<ordem>", cod(1)).replace("<tarefa>", TSK);
  await novo([await ordem(1)]); await guardar(await pedir({ acao: "iniciar" }).then(async (a) => { await ponte(); return a; }));
  const b = await pedir(JSON.parse(m)); await ponte(); assert.equal(abre(b).conteudo.resultado.status, 201);
  assert.match(doc, /chave_pedido[\s\S]{0,200}"acao":"ordens"/, "a volta ao caminho antigo está escrita");
});
