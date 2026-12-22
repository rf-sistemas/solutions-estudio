// D4 · S20-6 (parecer D3 98d7424) — a publicação do Motor exige a passkey do Renato para AQUELA prévia. Função real do ramo, Postgres descartável,
// GitHub fictício (nenhuma chamada sai), passkey fictícia. ANTES=1 roda a contraprova com o index.ts de 9835cf8.
import { CRED } from "./apoio/gancho-publicacao.mjs"; import { test } from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs";
import { assinarPasskey as assinarBase, outraChave, CHAVE_TESTE as CH0 } from "./apoio/assinar.mjs"; import { consulta } from "./apoio/supabase-pg.mjs";
const CHAVE_TESTE = { ...CH0, credencial: CRED }, assinarPasskey = (c, o) => assinarBase(c, { credencial: CRED, ...o });
const RENATO = "renato@ficticio.invalid", sha = (c) => c.repeat(40), BASE = sha("b"), PREVIA = sha("c"), REPO = "exemplo/sistema-ficticio";
globalThis.LAB = { banco: process.env.D4_DB, sessoes: { s_renato: RENATO, s_joana: "joana@ficticio.invalid" } };
const adm = (q) => consulta(q, null); let porta, git, chamadas = [];
globalThis.Deno = { env: { get: (k) => ({ SUPABASE_URL: "http://banco.ficticio", SUPABASE_SERVICE_ROLE_KEY: "service-ficticia" }[k]) }, serve: (f) => { porta = f; } }; globalThis.EdgeRuntime = { waitUntil() {} };
globalThis.fetch = async (u, o = {}) => { const url = new URL(u), m = (o.method || "GET") + " " + url.pathname; assert.equal(url.host, "api.github.com", "rede inesperada: " + u); chamadas.push({ m, b: o.body ? JSON.parse(o.body) : null });
  if (/POST .*\/merges$/.test(m)) { if (git.falha) return new Response("{}", { status: 502 }); git.main = sha("f"); return new Response("{}", { status: 201 }); }
  const r = /GET .*\/git\/ref\/heads\/(.+)$/.exec(m); if (r) { const s = decodeURIComponent(r[1]) === "main" ? git.main : git.ramo; return s ? new Response(JSON.stringify({ object: { sha: s } })) : new Response("{}", { status: 404 }); }
  return new Response("{}", { status: 200 }); };
await import(process.env.D4_MOTOR_INDEX || new URL("../implantacao/estudio-motor/index.ts", import.meta.url).href);
const pede = async (corpo, sessao = "s_renato", h = {}) => { const r = await porta(new Request("http://x/", { method: "POST", headers: { "content-type": "application/json", ...(sessao ? { authorization: "Bearer " + sessao } : {}), ...h }, body: JSON.stringify(corpo) })); return { st: r.status, j: await r.json() }; };
const merges = () => chamadas.filter((c) => /POST .*\/merges$/.test(c.m));
async function cena(x = {}) { chamadas = []; git = { main: BASE, ramo: PREVIA };
  const id = Number(await adm(`insert into public.pedidos (projeto, texto, titulo, etapa, status, versao, ramo, base_sha) values ('${x.projeto ?? "demo-pub"}', 'x', 'Fictício', ${x.etapa ?? 4}, '${x.status ?? "aguardando"}', 7, 'estudio/p1', '${BASE}') returning id`));
  const pub = (autorizacao, y = {}, s) => pede({ acao: "aprovar", projeto: "demo-pub", pedido: id, autorizacao, ...y }, s);
  const prep = () => pede({ acao: "preparar_publicacao", projeto: "demo-pub", pedido: id });
  const estado = () => adm(`select status from public.pedidos where id = ${id}`), provas = async () => Number(await adm(`select count(*) from public.motor_publicacoes where pedido = ${id}`));
  return { id, pub, prep, estado, provas }; }
const assina = (corpo, o) => ({ corpo, assinatura: assinarPasskey(corpo, o) });
const nada = async (c, r, st, re) => { assert.equal(r.st, st, JSON.stringify(r.j)); assert.match(r.j.erro, re); assert.equal(merges().length, 0, "houve merge"); assert.equal(await c.estado(), "aguardando"); };
await adm(`insert into public.operadores (email, nome) values ('${RENATO}', 'Fictício') on conflict do nothing; insert into public.projetos (id, sigla, nome, codigo, repo, versao) values ('demo-pub', 'DP', 'Fictício', 'DPB', '${REPO}', 6), ('demo-dois', 'DD', 'Fictício', 'DDS', 'exemplo/outro', 1) on conflict do nothing`);

if (process.env.ANTES) {
  test("B0 contraprova (9835cf8): só a sessão aberta basta para o merge no main", async () => { const c = await cena(); assert.equal((await c.pub(undefined)).st, 200); assert.equal(merges().length, 1); assert.equal(await c.estado(), "publicado"); });
} else {
test("B1 só a sessão do operador não publica (o achado S20-6)", async () => { const c = await cena(); for (const a of [undefined, null, {}, "sim", { corpo: "x" }, { assinatura: {} }, true]) await nada(c, await c.pub(a), 428, /falta a autorização do Renato/); assert.equal(await c.provas(), 0); });
test("B2 com a passkey do Renato para a prévia: publica o commit assinado, uma vez, e a prova fica gravada e reconferível", async () => {
  const c = await cena(), p = await c.prep(); assert.equal(p.st, 200); assert.equal(merges().length, 0);
  assert.match(p.j.corpo, new RegExp(`^ESTUDIO-MOTOR-PUBLICA/1 ${c.id} demo-pub ${REPO} 7 ${PREVIA} ${BASE} \\d{4}-`)); assert.equal(p.j.rp, "rf-sistemas.github.io"); assert.equal(p.j.credencial, CHAVE_TESTE.credencial);
  const r = await c.pub(assina(p.j.corpo)); assert.equal(r.st, 200, JSON.stringify(r.j)); assert.equal(merges().length, 1); assert.equal(merges()[0].b.head, PREVIA, "vai o commit assinado, não o ramo"); assert.equal(merges()[0].b.base, "main");
  assert.equal(await c.estado(), "publicado"); const g = JSON.parse(await adm(`select to_json(x) from public.motor_publicacoes x where pedido = ${c.id}`)); assert.equal(g.operador, RENATO); assert.match(merges()[0].b.commit_message, new RegExp(`autorização ${g.id}\\)`));
  const { conferirPasskey } = await import("../../custodia/ordens-core.mjs"); assert.equal(await conferirPasskey(CHAVE_TESTE, g.corpo, g.assinatura), null);
});
test("B3 a mesma autorização não serve de novo, nem depois de falha no GitHub; uma nova serve", async () => {
  const c = await cena(), a = assina((await c.prep()).j.corpo); git.falha = true; assert.equal((await c.pub(a)).st, 500); assert.equal(await c.estado(), "aguardando"); git.falha = false; chamadas = [];
  await nada(c, await c.pub(a), 409, /já foi usada/); await new Promise((r) => setTimeout(r, 5));
  assert.equal((await c.pub(assina((await c.prep()).j.corpo))).st, 200); assert.equal(await c.provas(), 2);
});
test("B4 dois toques ao mesmo tempo com a mesma autorização: um merge", async () => { const c = await cena(), a = assina((await c.prep()).j.corpo); const r = await Promise.all([c.pub(a), c.pub(a), c.pub(a)]); assert.equal(merges().length, 1); assert.equal(r.filter((x) => x.st === 200).length, 1); assert.equal(await c.provas(), 1); });
test("B5 autorização de outra coisa não serve: pedido, projeto, repositório, versão, commit, main ou formato", async () => {
  const c = await cena(), corpo = (await c.prep()).j.corpo;
  for (const x of [corpo.replace(` ${c.id} `, ` ${c.id + 1} `), corpo.replace("demo-pub", "demo-dois"), corpo.replace(REPO, "exemplo/outro"), corpo.replace(" 7 ", " 8 "), corpo.replace(PREVIA, sha("d")), corpo.replace(BASE, sha("e")), corpo.replace("PUBLICA/1", "AUTORIZA/2"), corpo + " ", corpo.toLowerCase()]) await nada(c, await c.pub(assina(x)), 409, /não é desta prévia/);
});
test("B6 a prévia mudou depois da assinatura: recusa; o main mudou: recusa", async () => {
  const c = await cena(), a = assina((await c.prep()).j.corpo); git.ramo = sha("d"); await nada(c, await c.pub(a), 409, /não é desta prévia/); git.ramo = PREVIA; git.main = sha("e"); await nada(c, await c.pub(a), 500, /atualizado por fora/); });
test("B7 vencida (mais de 10 min) ou com hora no futuro: recusa", async () => { const c = await cena(), corpo = (await c.prep()).j.corpo, em = (ms) => corpo.replace(/\S+$/, new Date(Date.now() + ms).toISOString());
  await nada(c, await c.pub(assina(em(-10.2 * 6e4))), 403, /vencida/); await nada(c, await c.pub(assina(em(3 * 6e4))), 403, /futuro/); });
test("B8 assinatura que não é da passkey fixada: outra chave, outra credencial, outro site, sem verificação da pessoa, de outro texto, vazia", async () => {
  const c = await cena(), corpo = (await c.prep()).j.corpo, x = (o) => assina(corpo, o);
  for (const a of [x({ chave: outraChave() }), x({ credencial: "outra" }), x({ origem: "https://exemplo.invalid" }), x({ flags: 0x01 }), { corpo, assinatura: assinarPasskey(corpo + "x") }, { corpo, assinatura: {} }, { corpo, assinatura: "sim" }]) await nada(c, await c.pub(a), 403, /passkey do Renato não confere/); assert.equal(await c.provas(), 0); });
test("B9 a passkey não dispensa a sessão do operador; a chave interna não publica", async () => {
  const c = await cena(), a = assina((await c.prep()).j.corpo); for (const s of [null, "s_joana", "falsa"]) { const r = await c.pub(a, {}, s); assert.equal(r.st, 401); assert.equal(merges().length, 0); }
  const r = await pede({ acao: "aprovar", projeto: "demo-pub", pedido: c.id, autorizacao: a }, "s_renato", { "x-interno": "service-ficticia" }); assert.ok(r.st >= 400); assert.equal(merges().length, 0); assert.equal(await c.estado(), "aguardando"); });
test("B10 SOL, pedido de outro projeto, inexistente ou fora da etapa: recusa antes de tocar no GitHub", async () => {
  await adm(`insert into public.projetos (id, sigla, nome, codigo, repo) values ('sol', 'SO', 'x', 'SOL', 'exemplo/sol') on conflict do nothing`);
  let c = await cena({ projeto: "sol" }); await nada(c, await c.pub(undefined, { projeto: "sol" }), 403, /SOL nunca/); await nada(c, await c.pub(undefined), 403, /SOL nunca/);
  c = await cena(); await nada(c, await c.pub(undefined, { projeto: "demo-dois" }), 409, /outro projeto/); await nada(c, await c.pub(undefined, { pedido: 999999 }), 404, /inexistente/);
  for (const x of [{ status: "aberto" }, { status: "publicado", etapa: 5 }, { etapa: 3 }]) { c = await cena(x); const r = await c.pub(undefined); assert.equal(r.st, 409); } assert.equal(chamadas.length, 0); });
test("B11 falha fechada: sem o registro da prova (banco sem a função, erro ou resposta estranha) não há merge", async () => {
  const c = await cena(), corpo = (await c.prep()).j.corpo; try { for (const f of [async () => ({ data: null, error: { message: "function does not exist" } }), async () => { throw new Error("rede"); }, async () => ({ data: { status: 201 }, error: null }), async () => ({ data: "ok", error: null }), async () => ({ data: null, error: null })]) { LAB.rpc = f; await nada(c, await c.pub(assina(corpo)), 503, /nada foi publicado/); } } finally { delete LAB.rpc; } });
test("B12 no banco: a prova não se altera, não se apaga, não se grava por fora; corpo que não bate com o pedido é recusado", async () => {
  const c = await cena(), corpo = (await c.prep()).j.corpo, reg = async (co, as = assinarPasskey(co), papel) => JSON.parse(await consulta(`select public.motor_publicacao('registrar', $j$${JSON.stringify({ corpo: co, assinatura: as, operador: RENATO })}$j$::jsonb)`, papel)).status;
  assert.equal(await reg(corpo, assinarPasskey(corpo + "x")), 403); assert.equal(await reg(corpo, {}), 403); assert.equal(await reg(corpo, { cliente: "%%", assinatura: "x", autenticador: "x" }), 422); assert.equal(await reg("x"), 422); assert.equal(await reg(corpo.replace(" 7 ", " 8 ")), 409); assert.equal(await reg(corpo.replace(/\S+$/, "2026-01-01T00:00:00.000Z")), 403); assert.equal(await c.provas(), 0);
  assert.equal(await reg(corpo), 201); assert.equal(await reg(corpo), 409);
  for (const q of ["update public.motor_publicacoes set operador = 'x'", "delete from public.motor_publicacoes", "truncate public.motor_publicacoes"]) { await assert.rejects(adm(q), /não se altera nem se apaga/); await assert.rejects(consulta(q), /permission denied/); }
  await assert.rejects(consulta("insert into public.motor_publicacoes (operador) values ('x')"), /permission denied/); for (const papel of ["anon", "authenticated"]) await assert.rejects(reg(corpo, undefined, papel), /permission denied/); });
test("B13 a peça de tela: mostra os dados, só abre a passkey depois do sim e publica; com 'não', nada acontece", async () => {
  const { publicarComPasskey } = await import("../assinatura/publicar-com-passkey.mjs"), c = await cena(); let abriu = 0; const motor = async (x) => { const r = await pede(x); if (r.st !== 200) throw new Error(r.j.erro); return r.j; };
  const buf = (t) => Uint8Array.from(Buffer.from(t, "base64url")).buffer;
  const credenciais = { get: async ({ publicKey: k }) => { abriu++; assert.equal(k.userVerification, "required"); assert.equal(Buffer.from(k.allowCredentials[0].id).toString("base64url"), CHAVE_TESTE.credencial); const corpo = ultimo.corpo; const a = assinarPasskey(corpo);
    assert.equal(JSON.parse(Buffer.from(a.cliente, "base64url")).challenge, Buffer.from(k.challenge).toString("base64url")); return { rawId: buf(a.credencial), response: { authenticatorData: buf(a.autenticador), clientDataJSON: buf(a.cliente), signature: buf(a.assinatura) } }; } };
  let ultimo; const m = async (x) => { const r = await motor(x); if (r.corpo) ultimo = r; return r; }, base = { motor: m, projeto: "demo-pub", pedido: c.id, credenciais };
  assert.equal(await publicarComPasskey({ ...base, confirmar: async () => false }), null); assert.equal(abriu, 0); assert.equal(await c.estado(), "aguardando");
  let visto; await publicarComPasskey({ ...base, confirmar: async (d) => (visto = d, true) }); assert.equal(visto.commit, PREVIA); assert.equal(visto.titulo, "Fictício"); assert.equal(await c.estado(), "publicado"); });
test("B14 abrir e custo seguem iguais; a chave fixada no código é a passkey pública do Renato na main", async () => {
  assert.equal((await pede({ acao: "abrir", projeto: "demo-pub" })).st, 200); assert.equal((await pede({ acao: "custo" })).st, 200);
  const g = fs.readFileSync(new URL("../motor/guarda-motor.ts", import.meta.url), "utf8"), k = JSON.parse(process.env.D4_PASSKEY_MAIN); assert.ok(g.includes(`"${k.credencial}"`) && g.includes(`"${k.spki}"`)); });
}
