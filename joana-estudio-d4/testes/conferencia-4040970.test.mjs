// D4 · Demanda nº 20 · v5.1 — conferência do commit 4040970 pedida pela coordenação: CV-2 (só a própria Joana responde como coordenadora),
// I-1 do D5 (funções SQL só do service_role) e I-2 (aprovações isoladas por projeto, revisão e demanda), com CONTRAPROVA: cada sonda roda
// no SQL de 4040970 (lido por git show, sem copiar) e no SQL atual, em bancos descartáveis feitos do mesmo `base`. A sonda mostra a falha
// no 4040970 e a correção agora. E a evolução segura da v4 implantada (9835cf8) para a v5.1, com volta (V01–V04). Dados fictícios.
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync, execSync } from "node:child_process";
import { createHash, webcrypto } from "node:crypto";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { banco, PSQL, JOANA_MCP, OUTRO_LOGIN_MCP, ANA, CARLA, hex, pid, CHAVE_TESTE } from "./apoio/banco.mjs";
import { pAcesso, pRevisor } from "./apoio/assinar.mjs";
import { rotaEstudioJoana } from "../rota/estudio-joana.ts";
import { rotaAprovacoes, criarAssinadorDeJwk } from "../rota/aprovacoes.ts";
import { criarConferenciaCadastro } from "../rota/conferir-cadastro.ts";
import { ferramentasJoanaEstudio } from "../mcp/joana-estudio.ts";

const RAIZ = new URL("../../", import.meta.url).pathname, D4DIR = new URL("../", import.meta.url).pathname;
const GIT = process.env.D4_GIT || RAIZ;
const git = (...a) => execFileSync("git", ["-C", GIT, ...a], { maxBuffer: 64 << 20 });
const SQL_ATUAL = readFileSync(join(D4DIR, "sql/d4_joana_estudio.sql"), "utf8");
const SQL_4040970 = git("show", "4040970:joana-estudio-d4/sql/d4_joana_estudio.sql").toString();
const SQL_V4 = git("show", "9835cf8:joana-estudio-d4/sql/d4_joana_estudio.sql").toString();
const SHA_V4 = "604090d1abbbaa7e52677b8ee44b8869d48bb6b5d2992bc870a7b360a1a95be0";
const sha = (x) => createHash("sha256").update(x).digest("hex"), H = (t) => "sha256:" + sha(t);
const SUF = (process.env.D4_DB || "d4").replace(/[^a-z0-9]/g, "");
const psql = (args, input) => execSync(`${PSQL} ${args}`, { input, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] });
const FIXTURE = execFileSync(process.execPath, [join(D4DIR, "testes/apoio/acessos-ficticios.mjs")], { encoding: "utf8" });
const supabasePadrao = ["alter default privileges grant all on tables to anon, authenticated, service_role;",
  "alter default privileges grant all on sequences to anon, authenticated, service_role;",
  "alter default privileges grant all on functions to anon, authenticated, service_role;",
  "alter default privileges in schema public grant all on functions to anon, authenticated, service_role;"].join("\n");
/** banco descartável novo, do template `base` (o mesmo de rodar.sh), com o SQL dado e o cadastro fictício */
function novoBanco(nome, sql, { padroes = false, fixture = true } = {}) {
  const db = `c40_${nome}_${SUF}`;
  psql(`-q -c "drop database if exists ${db}" -c "create database ${db} template base"`);
  if (padroes) psql(`-d ${db} -q -v ON_ERROR_STOP=1 -f -`, supabasePadrao);
  psql(`-d ${db} -q -1 -v ON_ERROR_STOP=1 -f -`, sql);
  if (fixture) psql(`-d ${db} -q -v ON_ERROR_STOP=1 -f -`, FIXTURE);
  return { db, b: banco(db) };
}
const velho = novoBanco("velho", SQL_4040970), novo = novoBanco("novo", SQL_ATUAL);
for (const { b } of [velho, novo]) {   // Ana: revisora visual em 'teste' e dona + revisora em 'mr' (um segundo projeto, para o I-2)
  for (const p of [pRevisor("teste", ANA), pAcesso("mr", ANA, "dono"), pRevisor("mr", ANA)])
    assert.equal(b.rpc(p.corpo.includes(" revisor ") ? "incluir_revisor" : "autorizar_acesso", p).status, 201);
}
const reg = (b, o = {}) => b.rpc("registrar", { pedido_id: pid(), projeto: "teste", solicitante: CARLA, solicitante_nome: "Carla Fictícia", texto: "Pedido fictício " + hex(8), ...o });
const respostas = (b, prot) => b.rpc("conversa", { protocolo: prot, solicitante: CARLA }).eventos.filter((e) => e.tipo === "resposta_joana").map((e) => e.texto);

// ---------------------------------------------------------------- CV-2 ----------------------------------------------------------------
test("CV-2 contraprova: no 4040970 o login do Renato (ou nenhum) responde e encaminha como a Joana; agora só o login de papel 'joana'", () => {
  for (const [nome, { b }, aberto] of [["4040970", velho, true], ["atual", novo, false]]) {
    const r = reg(b);
    const outro = b.rpc("responder", { login_mcp: OUTRO_LOGIN_MCP, protocolo: r.protocolo, idem: "jna-" + hex(24), texto: "Sou o Renato falando como Joana" });
    const nenhum = b.rpc("responder", { login_mcp: null, protocolo: r.protocolo, idem: "jna-" + hex(24), texto: "Sem login nenhum" });
    assert.equal(outro.status, aberto ? 201 : 403, nome + ": outro login responde"); assert.equal(nenhum.status, aberto ? 201 : 403, nome + ": sem login responde");
    assert.equal(b.rpc("guarda_maestro", { login_mcp: OUTRO_LOGIN_MCP, protocolo: r.protocolo }).status, aberto ? 200 : 403, nome + ": outro login encaminha");
    const t = b.criarTarefa(r.demanda, { projeto: "teste" });
    assert.equal(b.rpc("vincular", { login_mcp: OUTRO_LOGIN_MCP, protocolo: r.protocolo, tarefa: t.tarefa }).status, aberto ? 201 : 403, nome + ": outro login vincula");
    assert.equal(b.rpc("responder", { protocolo: r.protocolo, idem: "jna-" + hex(24), texto: "Resposta da Joana" }).status, 201, nome + ": a Joana responde");
    assert.deepEqual(respostas(b, r.protocolo).includes("Sou o Renato falando como Joana"), aberto, nome);
    if (!aberto) assert.deepEqual(respostas(b, r.protocolo), ["Resposta da Joana"]);
  }
});

test("CV-2 contraprova: comentar_demanda (MCP do D1 grava por='joana' para qualquer login) só vira resposta da Joana se o mcp_log mostra o login dela", () => {
  for (const [nome, { b }, aberto] of [["4040970", velho, true], ["atual", novo, false]]) {
    const r = reg(b);
    b.comentarDemanda(r.demanda, "Comentário pelo login do Renato", OUTRO_LOGIN_MCP);
    b.run(`insert into public.demanda_eventos (demanda, por, texto) values (${r.demanda}, 'joana', 'Comentário sem registro no MCP')`);
    b.comentarDemanda(r.demanda, "Comentário da Joana pelo login dela");
    b.comentarDemanda(r.demanda, "Texto que o log não confirma");
    b.run(`update public.mcp_log set args = jsonb_set(args, '{texto}', '"outro texto"') where args->>'texto' = 'Texto que o log não confirma'`);
    const v = respostas(b, r.protocolo);
    assert.equal(v.includes("Comentário da Joana pelo login dela"), true, nome);
    for (const x of ["Comentário pelo login do Renato", "Comentário sem registro no MCP", "Texto que o log não confirma"]) assert.equal(v.includes(x), aberto, nome + ": " + x);
  }
  // a resposta da Joana entra com a hora em que ela comentou (não a da leitura); a do estudio_responder fica marcada 'joana:estudio'
  const { b } = novo, r = reg(b);
  b.run(`insert into public.demanda_eventos (demanda, por, texto, quando) values (${r.demanda}, 'joana', 'Comentário de 3 horas atrás', '2026-12-20T09:00:00Z');
         insert into public.mcp_log (quando, user_id, client_id, ferramenta, args, ok, ms) values ('2026-12-20T09:00:04Z', '${JOANA_MCP}', 'chatgpt-ficticio', 'comentar_demanda',
           jsonb_build_object('id', ${r.demanda}, 'texto', 'Comentário de 3 horas atrás'), true, 5);`);
  const e = b.rpc("conversa", { protocolo: r.protocolo, solicitante: CARLA }).eventos.find((x) => x.texto === "Comentário de 3 horas atrás");
  assert.equal(new Date(e.em).toISOString(), "2026-12-20T09:00:00.000Z");
  assert.equal(b.rpc("responder", { protocolo: r.protocolo, idem: "jna-" + hex(24), texto: "Pelo responder" }).status, 201);
  assert.equal(b.run(`select por from public.demanda_eventos where demanda = ${r.demanda} and texto = 'Pelo responder'`), "joana:estudio");
  assert.equal(respostas(b, r.protocolo).filter((x) => x === "Pelo responder").length, 1);
});

test("CV-2: login da Joana desativado deixa de responder; a ferramenta do MCP manda o login da sessão e falha fechada sem ele (nada é criado no PTS)", async () => {
  const { b } = novo, r = reg(b);
  b.run(`update public.mcp_acessos set ativo = false where user_id = '${JOANA_MCP}'`);
  try { assert.equal(b.rpc("responder", { protocolo: r.protocolo, idem: "jna-" + hex(24), texto: "depois de desativada" }).status, 403); }
  finally { b.run(`update public.mcp_acessos set ativo = true where user_id = '${JOANA_MCP}'`); }
  const zf = new Proxy({}, { get: () => (..._a) => zf });
  const ferramentas = (loginMcp) => { const regs = {}, criadas = [];
    ferramentasJoanaEstudio((n, _d, _s, fn) => (regs[n] = fn), zf, b.rpcAsync, { ...(loginMcp ? { loginMcp } : {}), criarTarefa: async (p) => { criadas.push(p); return { tarefa: "TSK-X" }; } });
    return { regs, criadas }; };
  for (const login of [undefined, OUTRO_LOGIN_MCP]) {
    const m = ferramentas(login);
    await assert.rejects(() => m.regs.estudio_responder({ protocolo: r.protocolo, texto: "pelo MCP sem ser a Joana" }), /login próprio da Joana/);
    await assert.rejects(() => m.regs.estudio_encaminhar({ protocolo: r.protocolo, titulo: "Encaminhar fictício", executor: "dev1-claude", revisor: "revisor-auto" }), /login próprio da Joana/);
    assert.equal(m.criadas.length, 0);
  }
  assert.equal((await ferramentas(JOANA_MCP).regs.estudio_responder({ protocolo: r.protocolo, texto: "pelo MCP, login da Joana" })).ja_existia, false);
  assert.ok(respostas(b, r.protocolo).includes("pelo MCP, login da Joana"));
});

// ---------------------------------------------------------------- I-1 ----------------------------------------------------------------
const exposto = (b) => b.run(`
  select r.rolname || ' ' || p.oid::regprocedure from pg_proc p cross join (values ('anon'), ('authenticated'), ('service_role')) r(rolname)
   where (p.pronamespace = 'estudio_joana'::regnamespace or (p.oid = 'public.estudio_joana(text, jsonb)'::regprocedure and r.rolname <> 'service_role'))
     and has_function_privilege(r.rolname, p.oid, 'execute')
  union all select r.rolname || ' ' || c.oid::regclass from pg_class c cross join (values ('anon'), ('authenticated'), ('service_role')) r(rolname)
   where c.relnamespace = 'estudio_joana'::regnamespace and ((c.relkind in ('r','v') and has_table_privilege(r.rolname, c.oid, 'select,insert,update,delete,truncate'))
      or (c.relkind = 'S' and has_sequence_privilege(r.rolname, c.oid, 'usage,select,update')))
  union all select r.rolname || ' esquema' from (values ('anon'), ('authenticated'), ('service_role')) r(rolname) where has_schema_privilege(r.rolname, 'estudio_joana', 'usage')`, false)
  .split("\n").filter(Boolean);

test("I-1 contraprova: com os privilégios padrão de uma instalação Supabase, o 4040970 deixa sequências e funções internas abertas; agora só a porta, só ao service_role", () => {
  const v = novoBanco("i1velho", SQL_4040970, { padroes: true, fixture: false }), n = novoBanco("i1novo", SQL_ATUAL, { padroes: true, fixture: false });
  const ev = exposto(v.b);
  assert.ok(ev.some((x) => /^(anon|authenticated) estudio_joana\..*_seq$/.test(x)), "4040970: sequência aberta a anon/authenticated");
  assert.ok(ev.some((x) => /^service_role estudio_joana\._/.test(x)), "4040970: funções internas executáveis pelo service_role");
  assert.deepEqual(exposto(n.b), []);
  assert.equal(n.b.run("select has_function_privilege('service_role', 'public.estudio_joana(text, jsonb)', 'execute')", false), "t");
  for (const r of ["anon", "authenticated", "public"]) assert.equal(n.b.run(`select has_function_privilege('${r}', 'public.estudio_joana(text, jsonb)', 'execute')`, false), "f", r);
  assert.deepEqual(exposto(novo.b), []);   // o banco das outras sondas também
});

test("I-1: a conferência do fim do SQL ABORTA a aplicação (transação inteira) se sobrar permissão que o revoke não alcança (ex.: herdada por papel)", () => {
  const { db, b } = novoBanco("i1aborta", SQL_ATUAL, { fixture: false });
  b.run("create role c40_intermediario nologin; grant usage on schema estudio_joana to c40_intermediario; grant execute on function estudio_joana._sha(text) to c40_intermediario; grant c40_intermediario to anon;", false);
  try {
    const antes = b.run("select md5(string_agg(oid::regprocedure::text || prosrc, '' order by oid)) from pg_proc where pronamespace = 'estudio_joana'::regnamespace", false);
    assert.throws(() => psql(`-d ${db} -q -1 -v ON_ERROR_STOP=1 -f -`, SQL_ATUAL.replace("'estudio_joana/4'", "'estudio_joana/4'")), /I-1: permissão além do service_role/);
    assert.equal(b.run("select md5(string_agg(oid::regprocedure::text || prosrc, '' order by oid)) from pg_proc where pronamespace = 'estudio_joana'::regnamespace", false), antes);
  } finally { b.run("revoke c40_intermediario from anon; drop owned by c40_intermediario; drop role c40_intermediario;", false); }
});

// ---------------------------------------------------------------- I-2 ----------------------------------------------------------------
const par = await webcrypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
const assinador = await criarAssinadorDeJwk(await webcrypto.subtle.exportKey("jwk", par.privateKey));
const postar = (b, corpo, quem = ANA) => rotaEstudioJoana("POST", "/estudio/v1/aprovacoes", JSON.stringify(corpo), { id: quem, nome: "Ana" }, b.rpcAsync, undefined,
  criarConferenciaCadastro(b.rpcAsync, CHAVE_TESTE), assinador);
// o idem do D6 (idemDe): SHA-256 de contrato, pessoa, tipo, demanda e hash — sem projeto nem revisão
const idemD6 = (tipo, demanda, hc) => "apv-" + sha(`sol.aprovacoes-visuais/1\n${ANA}\n${tipo}\n${demanda}\n${hc}`).slice(0, 24);
const dec = (o) => ({ idem: idemD6(o.tipo || "aprovacao", o.demanda, o.hash_conteudo), tipo: "aprovacao", versao: { marcada: H("tela") }, ...o });

test("I-2 contraprova: o mesmo idem do D6 na DV-001 de OUTRA revisão (ou outro projeto) dá 409 no 4040970; agora cada (projeto, revisão, demanda) é independente", async () => {
  for (const [nome, { b }, aberto] of [["4040970", velho, true], ["atual", novo, false]]) {
    const hc = H("mesmo conteúdo " + hex(6)), r1 = "REV-" + hex(6), r2 = "REV-" + hex(6);
    assert.equal((await postar(b, dec({ projeto: "teste", revisao: r1, demanda: "DV-001", hash_conteudo: hc }))).status, 201, nome);
    assert.equal((await postar(b, dec({ projeto: "teste", revisao: r2, demanda: "DV-001", hash_conteudo: hc }))).status, aberto ? 409 : 201, nome + ": outra revisão");
    assert.equal((await postar(b, dec({ projeto: "mr", revisao: r1, demanda: "DV-001", hash_conteudo: hc }))).status, aberto ? 409 : 201, nome + ": outro projeto");
  }
});

test("I-2 contraprova: no 4040970 o recibo e o histórico de um projeto carregam a cadeia de outro (anterior = hash alheio, seq e contagem globais); agora não", async () => {
  for (const [nome, { b }, aberto] of [["4040970", velho, true], ["atual", novo, false]]) {
    const rv = "REV-" + hex(6);
    const a = (await postar(b, dec({ projeto: "mr", revisao: rv, demanda: "DV-002", hash_conteudo: H("mr " + hex(6)) }))).corpo.recibo.evento;
    const t = (await postar(b, dec({ projeto: "teste", revisao: rv, demanda: "DV-002", hash_conteudo: H("teste " + hex(6)) }))).corpo.recibo.evento;
    assert.equal(t.anterior === a.hash, aberto, nome + ": o anterior do recibo de 'teste' é o hash da decisão de 'mr'");
    assert.equal(t.seq === 1 && t.anterior === "0".repeat(64), !aberto, nome);
    const hT = b.rpc("aprovacoes_historico", { pessoa: ANA, projeto: "teste" }), nT = Number(b.run("select count(*) from estudio_joana.aprovacoes_visuais where projeto = 'teste'"));
    assert.equal(hT.cadeia.ok, true);
    assert.equal(hT.cadeia.eventos === nT, !aberto, nome + ": a contagem da cadeia é só do projeto");
    assert.equal(hT.recibos.every((x) => x.evento.projeto === "teste"), true);
  }
});

test("I-2: guarda, histórico e rota isolam por projeto, revisão e demanda (filtro por demanda; rota recusa recibo fora do filtro)", async () => {
  const { b } = novo, rv = "REV-" + hex(6), hc = H("isolado " + hex(6));
  assert.equal((await postar(b, dec({ projeto: "mr", revisao: rv, demanda: "DV-003", hash_conteudo: hc }))).status, 201);
  assert.equal(b.run(`select estudio_joana.guarda_maestro_visual('mr', '${rv}', 'DV-003', '${hc}')->>'resultado'`, false), "ok");
  for (const [pj, r, d] of [["teste", rv, "DV-003"], ["mr", "REV-outra", "DV-003"], ["mr", rv, "DV-004"]])
    assert.equal(b.run(`select estudio_joana.guarda_maestro_visual('${pj}', '${r}', '${d}', '${hc}')->>'resultado'`, false), "sem_aprovacao", pj + r + d);
  assert.equal((await postar(b, dec({ projeto: "mr", revisao: rv, demanda: "DV-004", hash_conteudo: H("outra " + hex(6)) }))).status, 201);
  const h = b.rpc("aprovacoes_historico", { pessoa: ANA, projeto: "mr", revisao: rv, demanda: "DV-003" });
  assert.deepEqual(h.recibos.map((x) => x.evento.demanda), ["DV-003"]);
  assert.equal(b.rpc("aprovacoes_historico", { pessoa: CARLA, projeto: "mr" }).status, 403);                       // sem cadastro em 'mr'
  const g = await rotaAprovacoes("GET", `/estudio/v1/aprovacoes?projeto=mr&revisao=${rv}&demanda=DV-003`, null, { id: ANA }, b.rpcAsync, assinador);
  assert.equal(g.status, 200); assert.deepEqual(g.corpo.eventos.map((e) => e.demanda), ["DV-003"]);
  // falha fechada: um banco que devolvesse decisão de outro projeto, revisão ou demanda não passa pela rota
  for (const campo of ["projeto", "revisao", "demanda"]) {
    const falso = async (op, p) => { const r = await b.rpcAsync(op, p); if (op === "aprovacoes_historico" && r.recibos?.[0]) r.recibos[0].evento[campo] = "x"; return r; };
    assert.equal((await rotaAprovacoes("GET", `/estudio/v1/aprovacoes?projeto=mr&revisao=${rv}&demanda=DV-003`, null, { id: ANA }, falso, assinador)).status, 502, campo);
  }
});

// ------------------------------------------------------- evolução v4 → v5.1 -------------------------------------------------------
const foto = (b) => b.run(`select md5(string_agg(x, '|' order by x)) from (
  select 'p' || (to_jsonb(t) - 'demanda_visual' - 'revisao_visual')::text x from estudio_joana.pedidos t
  union all select 'e' || to_jsonb(t)::text from estudio_joana.eventos t union all select 'n' || (to_jsonb(t) - 'aprovacao')::text from estudio_joana.encaminhamentos t
  union all select 'a' || to_jsonb(t)::text from estudio_joana.acessos t union all select 'c' || to_jsonb(t)::text from estudio_joana.cadastro_assinaturas t
  union all select 'm' || to_jsonb(t)::text from estudio_joana.autorizacoes_motor t union all select 'x' || to_jsonb(t)::text from estudio_joana.anexos t) z`, false);
const evo = novoBanco("evo", SQL_V4);
const dadosV4 = (() => { const b = evo.b, r = reg(b), r2 = reg(b, { solicitante: ANA, solicitante_nome: "Ana Fictícia" });
  b.comentarDemanda(r.demanda, "Resposta da Joana ainda na v4");
  b.rpc("responder", { protocolo: r.protocolo, idem: "jna-" + hex(24), texto: "Resposta pelo responder da v4" });
  const t = b.criarTarefa(r.demanda, { projeto: "teste", protocolo: r.protocolo }); b.rpc("conversa", { protocolo: r.protocolo, solicitante: CARLA });
  return { r, r2, t }; })();

test("V01 evolução v4 → v5.1: nada da v4 muda (mesma foto das tabelas, cadeia íntegra, contrato estudio_joana/4); as conferências do roteiro rodam", () => {
  const { db, b } = evo;
  assert.equal(sha(SQL_V4), SHA_V4);
  const antes = foto(b), nEv = b.run("select count(*) from estudio_joana.eventos", false);
  const passo0 = psql(`-d ${db} -At -v ON_ERROR_STOP=1 -f -`, readFileSync(join(D4DIR, "evolucao-v4-v5/00-conferir-antes-v5.sql"), "utf8"));
  assert.match(passo0, /v4 implantada .*\|t/); assert.match(passo0, /papel joana no MCP .*\|1/); assert.match(passo0, /anon\/authenticated .*\|t/);
  psql(`-d ${db} -q -1 -v ON_ERROR_STOP=1 -f -`, SQL_ATUAL);
  assert.equal(foto(b), antes); assert.equal(b.run("select count(*) from estudio_joana.eventos", false), nEv);
  const passo2 = psql(`-d ${db} -At -v ON_ERROR_STOP=1 -f -`, readFileSync(join(D4DIR, "evolucao-v4-v5/02-conferir-depois-v5.sql"), "utf8"));
  assert.match(passo2, /continua estudio_joana\/4.*\|t/); assert.match(passo2, /C-2 presente\|t/); assert.match(passo2, /cadeia de eventos íntegra\|t/);
  assert.equal(b.rpc("conferir_cadeia").ok, true);
  assert.deepEqual(b.rpc("versao"), { status: 200, contrato: "estudio_joana/4", aprovacoes: "estudio_joana.aprovacoes/1", recebimento: "estudio_joana.recebimento/1" });
  const c = b.rpc("conversa", { protocolo: dadosV4.r.protocolo, solicitante: CARLA });
  assert.deepEqual(c.eventos.filter((e) => e.tipo === "resposta_joana").map((e) => e.texto), ["Resposta da Joana ainda na v4", "Resposta pelo responder da v4"]);
  psql(`-d ${db} -q -1 -v ON_ERROR_STOP=1 -f -`, SQL_ATUAL);   // reaplicar não muda nada
  assert.equal(foto(b), antes); assert.deepEqual(exposto(b), []);
});

test("V02 a rota da v4 (9835cf8, como está implantada) continua funcionando sobre o banco v5.1", async () => {
  const dir = mkdtempSync(join(tmpdir(), "d4-v4-"));
  execSync(`git -C ${GIT} archive 9835cf8 joana-estudio-d4/rota joana-estudio-d4/motor joana-estudio-d4/nucleo joana-estudio-d4/adaptador custodia | tar -x -C ${dir}`);
  const v4rota = await import(join(dir, "joana-estudio-d4/rota/estudio-joana.ts")), v4conf = await import(join(dir, "joana-estudio-d4/rota/conferir-cadastro.ts"));
  const b = evo.b, conf = v4conf.criarConferenciaCadastro(b.rpcAsync, CHAVE_TESTE);
  const rota = (m, cam, corpo) => v4rota.rotaEstudioJoana(m, cam, corpo === undefined ? null : JSON.stringify(corpo), { id: ANA, nome: "Ana Fictícia" }, b.rpcAsync, undefined, conf);
  const novo4 = await rota("POST", "/estudio/v1/pedidos", { pedido_id: pid(), projeto: "teste", texto: "Pedido pela rota da v4 sobre o banco v5.1 " + hex(6) });
  assert.equal(novo4.status, 201);
  assert.equal((await rota("GET", `/estudio/v1/pedidos/${novo4.corpo.protocolo}`)).status, 200);
  assert.equal((await rota("GET", `/estudio/v1/pedidos/${dadosV4.r2.protocolo}`)).status, 200);   // pedido criado ainda na v4
  assert.ok((await rota("GET", "/estudio/v1/pedidos")).corpo.pedidos.some((p) => p.protocolo === dadosV4.r2.protocolo));
});

test("V03 volta v5.1 → v4 sem perder dado: a porta volta a ser a da v4 (byte a byte), os dados ficam e a v5.1 pode ser reaplicada", () => {
  const { db, b } = evo, volta = readFileSync(join(D4DIR, "sql/d4_joana_estudio_volta_v5_para_v4.sql"), "utf8");
  const ini = "-- ===== INÍCIO DA V4 (9835cf8) =====\n", fim = "-- ===== FIM DA V4 (9835cf8) =====\n";
  assert.equal(sha(volta.slice(volta.indexOf(ini) + ini.length, volta.indexOf(fim))), SHA_V4);
  const antes = foto(b), nAp = b.run("select count(*) from estudio_joana.aprovacoes_visuais", false);
  psql(`-d ${db} -q -1 -v ON_ERROR_STOP=1 -f -`, volta);
  assert.deepEqual(b.rpc("versao"), { status: 200, contrato: "estudio_joana/4" });
  assert.equal(foto(b), antes); assert.equal(b.run("select count(*) from estudio_joana.aprovacoes_visuais", false), nAp);
  assert.equal(b.run("select count(*) from pg_proc where pronamespace = 'estudio_joana'::regnamespace and proname in ('guarda_maestro_visual','_revisor_valido','_cadeia_aprovacoes','_login_joana','_comentario_da_joana','_recebimento_evento','_recebimento_protegido','_item_recebimento','_tipo_entrada','_confirmar_recebimento','_confirmar_pelos_eventos','_sessao_protegida','_texto_sem_registro','_joana_integral_atende','mensagem_respondida')", false), "0");
  assert.equal(b.run("select count(*) from pg_proc where proname = 'estudio_joana_monitor'", false), "0");
  assert.equal(b.run("select md5(prosrc) from pg_proc where oid = 'public.estudio_joana(text, jsonb)'::regprocedure", false),
    novoBanco("v4puro", SQL_V4, { fixture: false }).b.run("select md5(prosrc) from pg_proc where oid = 'public.estudio_joana(text, jsonb)'::regprocedure", false));
  assert.equal(reg(b).status, 201);                                                                       // a v4 segue atendendo
  psql(`-d ${db} -q -1 -v ON_ERROR_STOP=1 -f -`, SQL_ATUAL);
  assert.equal(b.rpc("versao").aprovacoes, "estudio_joana.aprovacoes/1"); assert.equal(b.rpc("conferir_cadeia").ok, true);
});

test("V04 a evolução não toca no Motor: guarda, implantação e wrapper iguais aos da v4 implantada (9835cf8)", () => {
  for (const f of ["motor/guarda-motor.ts", "implantacao/estudio-motor/index.ts", "pacote-1a-utilizacao/wrapper-estudio-motor-hml.ts"])
    assert.equal(sha(readFileSync(join(D4DIR, f))), sha(git("show", `9835cf8:joana-estudio-d4/${f}`)), f);
});
