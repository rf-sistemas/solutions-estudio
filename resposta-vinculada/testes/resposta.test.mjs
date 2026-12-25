// Resposta vinculada (responde_a) pelo MCP REAL: a Edge v28 inteira em Deno, com o módulo do D4 baixado do commit fixado, falando com o SQL REAL do
// canal num Postgres 16 descartável. Só o Supabase (login, REST e registro de uso) é falso. Dados fictícios.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import { spawn, execFileSync } from "node:child_process";
import { banco, PSQL, JOANA_MCP, OUTRO_LOGIN_MCP, CARLA, hex, pid } from "../../joana-estudio-d4/testes/apoio/banco.mjs";
const R = new URL("../..", import.meta.url).pathname, V = (n) => R + `protocolo/joana-integral/v18/mcp-estudio-v${n}/index.ts`, V28 = process.env.INDICE || V(28);
const FIXO = "9c1c9fed12ad5cd3da9e955df64e080589a458a0", C3C = "1b2585368b0217cd3cbc366c95746b352a69a3ad", INATIVO = "00000000-0000-4000-a000-0000000000ff";
const git = (...a) => execFileSync("git", ["-C", R, ...a], { encoding: "utf8", maxBuffer: 1 << 26 }).trim(), filhos = [], servidores = [];
const psqlAsync = (db, sql) => new Promise((ok, falha) => { const [c, ...a] = PSQL.split(" "), p = spawn(c, [...a, "-d", db, "-At", "-q", "-v", "ON_ERROR_STOP=1", "-f", "-"]); let o = "", e = "";
  p.stdout.on("data", (d) => (o += d)); p.stderr.on("data", (d) => (e += d)); p.on("close", (k) => (k ? falha(new Error(e)) : ok(o.trim()))); p.stdin.end(sql); });
const PORTAS = new Set(["estudio_joana", "pts_hml_joana"]);

/** Edge (índice) + Supabase falso ligado ao banco `db`; o token é o próprio id do login */
async function edge(indice, db) {
  const rpcs = [], log = [];
  const sb = http.createServer((q, s) => { let c = ""; q.on("data", (d) => (c += d)); q.on("end", async () => {
    const u = new URL(q.url, "http://x"), j = (o, st = 200, h = {}) => { s.writeHead(st, { "content-type": "application/json", ...h }); s.end(q.method === "HEAD" ? "" : JSON.stringify(o)); }, nome = u.pathname.split("/").pop();
    try {
      if (u.pathname === "/auth/v1/user") { const t = (q.headers.authorization || "").split(".")[1]; return t ? j({ id: Buffer.from(t, "base64").toString(), aud: "authenticated", email: "x@x" }) : j({ msg: "inválido" }, 401); }
      if (nome === "mcp_acessos") { const id = u.searchParams.get("user_id").slice(3); const r = await psqlAsync(db, `select coalesce((select to_jsonb(a) from public.mcp_acessos a where user_id = '${id}'), 'null')`); const o = JSON.parse(r); return j(o ? [o] : []); }
      if (nome === "mcp_log") { if (q.method === "POST") { log.push(JSON.parse(c)); s.writeHead(201); return s.end(); } return j([], 200, { "content-range": "*/0" }); }
      if (u.pathname.includes("/rpc/") && PORTAS.has(nome)) { const a = JSON.parse(c); rpcs.push([nome, a]); const args = Object.entries(a).map(([k, v]) => `${k} => ` + (typeof v === "string" ? `$j$${v}$j$` : `$j$${JSON.stringify(v)}$j$::jsonb`)).join(", ");
        return j(JSON.parse(await psqlAsync(db, `select public.${nome}(${args})`))); }
      j({ message: "fora da bancada: " + u.pathname }, 400);
    } catch (e) { j({ message: String(e.message).slice(0, 300) }, 400); } }); });
  await new Promise((k) => sb.listen(0, "127.0.0.1", k)); servidores.push(sb);
  const vaga = http.createServer(); await new Promise((k) => vaga.listen(0, "127.0.0.1", k)); const porta = vaga.address().port; await new Promise((k) => vaga.close(k));
  const p = spawn("deno", ["run", "-A", "--no-lock", "--node-modules-dir=none", indice], { stdio: ["ignore", "ignore", "pipe"], env: { ...process.env, DENO_SERVE_ADDRESS: `tcp:127.0.0.1:${porta}`, NO_PROXY: "127.0.0.1", no_proxy: "127.0.0.1",
    SUPABASE_URL: `http://127.0.0.1:${sb.address().port}`, SUPABASE_ANON_KEY: "a", SUPABASE_SERVICE_ROLE_KEY: "s" } });
  let e = ""; p.stderr.on("data", (d) => (e += d)); filhos.push(p); let saude = null;
  for (let i = 0; i < 300 && !saude && p.exitCode === null; i++) { try { const r = await fetch(`http://127.0.0.1:${porta}/?saude=1`); if (r.ok) saude = await r.json(); } catch { /* subindo */ } if (!saude) await new Promise((k) => setTimeout(k, 100)); }
  assert.ok(saude, "a Edge não subiu: " + e.slice(-600));
  const pedir = async (method, params, login = JOANA_MCP) => { const r = await fetch(`http://127.0.0.1:${porta}/`, { method: "POST", headers: { ...(login ? { authorization: `Bearer a.${Buffer.from(login).toString("base64")}.c` } : {}), "content-type": "application/json", accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) }); return { s: r.status, c: await r.json() }; };
  /** tools/call: devolve o resultado lido; recusa da ferramenta vira { erro } */
  const usar = async (name, args = {}, login) => { const r = await pedir("tools/call", { name, arguments: args }, login); assert.equal(r.s, 200, JSON.stringify(r.c)); const t = r.c.result.content[0].text; return r.c.result.isError ? { erro: t } : JSON.parse(t); };
  return { pedir, usar, rpcs, log, saude };
}
after(() => { filhos.forEach((p) => p.kill()); servidores.forEach((s) => s.close()); });
const [N, VELHO, SEMSQL] = await Promise.all([edge(V28, "d4"), edge(V(27), "d4"), edge(V28, "canal4")]);

const b = banco("d4"), b4 = banco("canal4");
const pedido = (x = b, texto = "Pedido fictício " + hex(8)) => x.rpc("registrar", { pedido_id: pid(), projeto: "teste", solicitante: CARLA, solicitante_nome: "Carla Fictícia", texto });
const msg = (prot, texto, x = b) => x.rpc("mensagem", { protocolo: prot, solicitante: CARLA, idem: "msg-" + hex(24), texto });
const caixa = async (prot) => (await N.usar("estudio_recebimento", { limite: 50 })).itens.filter((i) => i.protocolo === prot && i.exige === "resposta").map((i) => i.evento);
const situ = (ev) => b.run(`select situacao || ':' || coalesce(resposta::text, '-') from estudio_joana.recebimento where evento = ${ev}`, false);
const respostas = (prot, x = b) => JSON.parse(x.run(`select coalesce(jsonb_agg(jsonb_build_object('seq', seq, 'texto', texto, 'a', dados->'responde_a') order by seq), '[]') from estudio_joana.eventos where protocolo = '${prot}' and tipo = 'resposta_joana'`, false));
const duas = async () => { const p = pedido().protocolo; msg(p, "Segunda mensagem " + hex(6)); const e = await caixa(p); assert.equal(e.length, 2, "duas mensagens abertas"); return [p, ...e]; };

test("RV-01 delta v27 → v28: só cabeçalho, VERSAO, o commit do módulo do D4 e o login da sessão; o módulo é o da main, igual ao C-3c, sem reescrita", () => {
  const a = fs.readFileSync(V(27), "utf8").split("\n"), z = fs.readFileSync(V28, "utf8").split("\n"), saiu = a.filter((x) => !z.includes(x)), entrou = z.filter((x) => !a.includes(x));
  assert.equal(saiu.length, 2); assert.equal(entrou.length, 5); assert.equal(z.length - a.length, 3); assert.ok(entrou[0].startsWith("// mcp-estudio v28") && entrou[1].startsWith("// o módulo do D4"));
  assert.equal(entrou[2], saiu[0].replace("916b55facd3a19de0a9e8828d993780d8db20876", FIXO)); assert.ok(saiu[0].includes("joana-estudio-d4/mcp/joana-estudio.ts")); assert.match(entrou[3], /^const VERSAO = /); assert.match(entrou[4], /^    loginMcp: uid,/);
  const M = "joana-estudio-d4/mcp/joana-estudio.ts"; for (const c of [FIXO, C3C]) assert.equal(git("rev-parse", `${c}:${M}`), "35a2d48b3145fc4f26cd78e2919676b35dcd9206"); assert.equal(git("hash-object", M), "35a2d48b3145fc4f26cd78e2919676b35dcd9206");
});
test("RV-02 ferramentas: nenhuma sai; entram as 4 do recebimento; só estudio_responder e estudio_encaminhar mudam de parâmetros, e só com campos opcionais a mais", async () => {
  assert.match(N.saude.servidor, /^mcp-estudio v28/); const L = async (e) => new Map((await e.pedir("tools/list", {})).c.result.tools.map((t) => [t.name, t])), a = await L(VELHO), z = await L(N);
  assert.deepEqual([...z.keys()].filter((k) => !a.has(k)).sort(), ["estudio_recebimento", "estudio_recebimento_situacao", "estudio_tempos", "estudio_tratar"]); assert.deepEqual([...a.keys()].filter((k) => !z.has(k)), []);
  const mudou = [...a.keys()].filter((k) => JSON.stringify(a.get(k)) !== JSON.stringify(z.get(k))); assert.deepEqual(mudou.sort(), ["estudio_encaminhar", "estudio_responder"]);
  const novos = (k) => Object.keys(z.get(k).inputSchema.properties).filter((x) => !(x in a.get(k).inputSchema.properties)); assert.deepEqual(novos("estudio_responder"), ["responde_a", "avulsa"]); assert.deepEqual(novos("estudio_encaminhar"), ["hash_conteudo"]);
  for (const k of mudou) assert.deepEqual(z.get(k).inputSchema.required, a.get(k).inputSchema.required); console.log("RV-02 " + JSON.stringify({ v27: a.size, v28: z.size }));
});
test("RV-03 duas mensagens abertas, a 2ª respondida antes: cada resposta encerra só a sua; a 1ª segue aberta até a dela", async () => {
  const [p, m1, m2] = await duas(); const r2 = await N.usar("estudio_responder", { protocolo: p, texto: "Resposta à segunda", responde_a: m2 }); assert.equal(r2.ja_existia, false); assert.deepEqual(r2.respondidas, [m2]);
  assert.equal(situ(m1), "pendente:-"); assert.match(situ(m2), /^respondida:\d+$/); assert.deepEqual(await caixa(p), [m1]);
  const r1 = await N.usar("estudio_responder", { protocolo: p, texto: "Resposta à primeira", responde_a: m1 }); assert.deepEqual(r1.respondidas, [m1]); assert.deepEqual(await caixa(p), []);
  const E = respostas(p); assert.deepEqual(E.map((x) => [x.texto, x.a]), [["Resposta à segunda", m2], ["Resposta à primeira", m1]]); assert.equal(situ(m1), "respondida:" + E[1].seq); assert.equal(situ(m2), "respondida:" + E[0].seq);
});
test("RV-04 reentrega e repetição: volta só a mensagem aberta; a mesma chamada, outro texto ou três ao mesmo tempo deixam uma resposta", async () => {
  const [p, m1, m2] = await duas(); await N.usar("estudio_responder", { protocolo: p, texto: "Única", responde_a: m2 }); b.run(`update estudio_joana.recebimento set reservado_ate = now() - interval '1 minute' where evento = ${m1}`, false); assert.deepEqual(await caixa(p), [m1], "reserva vencida devolve só a aberta");
  for (const texto of ["Única", "Única com outras palavras"]) { const r = await N.usar("estudio_responder", { protocolo: p, texto, responde_a: m2 }); assert.equal(r.ja_respondida, true); assert.equal(r.texto, "Única"); }
  const T = await Promise.all([1, 2, 3].map((i) => N.usar("estudio_responder", { protocolo: p, texto: "Paralela " + i, responde_a: m1 }))); assert.equal(T.filter((r) => r.ja_existia === false).length, 1); assert.equal(T.filter((r) => r.ja_respondida === true).length, 2); assert.equal(respostas(p).length, 2);
  assert.match((await N.usar("estudio_responder", { protocolo: pedido().protocolo, texto: "de outro pedido", responde_a: m1 })).erro, /não está na caixa/);
});
test("RV-05 sem vínculo: resposta comum como antes; sem nada aberto é recusada; avulsa grava de propósito e repetida não duplica", async () => {
  const p = pedido().protocolo, f = (texto, x = {}) => N.usar("estudio_responder", { protocolo: p, texto, ...x }); assert.equal((await f("Resposta comum")).ja_existia, false); assert.equal((await f("Resposta comum")).ja_existia, true);
  assert.match((await f("Mais uma")).erro, /nenhuma mensagem pendente/); assert.equal((await f("Aviso da Joana", { avulsa: true })).ja_existia, false); assert.equal((await f("Aviso da Joana", { avulsa: true })).ja_existia, true); assert.deepEqual(respostas(p).map((x) => x.a), [null, null]);
});
test("RV-06 login e guardas: sem login 401, login desativado 403, outro papel não responde nem encaminha (Edge) nem usa a caixa (banco); o login vem da sessão, nunca do pedido", async () => {
  const [p, m1] = await duas(); b.run(`insert into public.mcp_acessos (user_id, nome, ativo, papel) values ('${INATIVO}', 'desativado (fictício)', false, 'joana') on conflict do nothing`, false);
  const X = { name: "estudio_responder", arguments: { protocolo: p, texto: "não pode", responde_a: m1 } }; assert.equal((await N.pedir("tools/call", X, null)).s, 401); assert.equal((await N.pedir("tools/call", X, INATIVO)).s, 403);
  let n = N.rpcs.length; assert.match((await N.usar("estudio_responder", { ...X.arguments, login_mcp: JOANA_MCP }, OUTRO_LOGIN_MCP)).erro, /login PRÓPRIO da Joana/); assert.match((await N.usar("estudio_encaminhar", { protocolo: p, titulo: "não pode", executor: "dev1-claude", revisor: "revisor-auto" }, OUTRO_LOGIN_MCP)).erro, /login PRÓPRIO da Joana/); assert.equal(N.rpcs.length, n, "recusado antes do banco");
  for (const [f, a] of [["estudio_recebimento", {}], ["estudio_tratar", { evento: m1, motivo: "não pode" }], ["estudio_recebimento_situacao", {}], ["estudio_tempos", {}]]) assert.match((await N.usar(f, a, OUTRO_LOGIN_MCP)).erro, /login próprio da Joana/); assert.equal(situ(m1), "pendente:-"); assert.equal(respostas(p).length, 0);
  await N.usar("estudio_responder", { protocolo: p, texto: "da sessão", responde_a: m1, login_mcp: OUTRO_LOGIN_MCP }); assert.equal(N.rpcs.at(-1)[1].p.login_mcp, JOANA_MCP); assert.equal((await N.usar("estudio_pedido", { protocolo: p }, OUTRO_LOGIN_MCP)).protocolo ?? p, p, "leitura de sempre continua");
  assert.deepEqual([N.log.at(-1).ferramenta, N.log.at(-1).user_id, N.log.at(-1).ok], ["estudio_pedido", OUTRO_LOGIN_MCP, true]);
});
test("RV-07 encaminhar continua criando uma tarefa só, também com duas chamadas ao mesmo tempo", async () => {
  const p = pedido().protocolo, a = { protocolo: p, titulo: "Tarefa fictícia", executor: "dev1-claude", revisor: "revisor-auto" }, r = await Promise.all([N.usar("estudio_encaminhar", a), N.usar("estudio_encaminhar", a)]);
  assert.equal(r.filter((x) => /^TSK-/.test(x.tarefa ?? "")).length, 1, JSON.stringify(r)); assert.equal((await N.usar("estudio_encaminhar", a)).ja_encaminhado, true); assert.equal(b.run(`select count(*) from pts_hml.tarefas t where to_jsonb(t)::text like '%${p}%'`, false), "1");
});
test("RV-08 pré-requisito: sobre o canal v4 a v28 não vincula, não tem caixa e não encaminha; e a v27 sobre o canal novo não consegue responder. Banco e Edge andam juntos", async () => {
  const p = pedido(b4).protocolo; msg(p, "Segunda", b4); const r = await SEMSQL.usar("estudio_responder", { protocolo: p, texto: "Resposta à segunda", responde_a: 2 }); assert.equal(r.respondidas, undefined); assert.deepEqual(respostas(p, b4).map((x) => x.a), [null], "gravada SEM vínculo");
  assert.match((await SEMSQL.usar("estudio_recebimento", {})).erro, /operação desconhecida/); assert.match((await SEMSQL.usar("estudio_encaminhar", { protocolo: p, titulo: "Tarefa fictícia", executor: "dev1-claude", revisor: "revisor-auto" })).erro, /operação desconhecida/); assert.ok(!SEMSQL.rpcs.some(([n]) => n === "pts_hml_joana"), "nenhuma tarefa criada");
  const q = pedido().protocolo; assert.match((await VELHO.usar("estudio_responder", { protocolo: q, texto: "v27" })).erro, /só o login próprio da Joana/); assert.equal(respostas(q).length, 0);
  const C = fs.readFileSync(R + "resposta-vinculada/sql/conferir.sql", "utf8"), v = (x) => x.run(C, false).split("\n").map((l) => l.split("|").pop()); assert.deepEqual(v(b), ["t", "t", "t", "t", "t"]); assert.deepEqual(v(b4), ["f", "f", "f", "t", "t"]);
});
