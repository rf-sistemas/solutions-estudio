// D4 · I-2: a pts-hml v2.14-d3 com a nova rota, inteira em Deno, contra o banco do pacote 8712f73. GitHub, login, passkey e site fictícios. Nada alcança o HML.
//   volta = a v2.14-d3 que está no ar · rota = volta + nova rota · completa = o mesmo sobre a v2.14-d3.1 do D1
import { test, before } from "node:test"; import assert from "node:assert/strict"; import { readFileSync, readdirSync } from "node:fs"; import { execFileSync } from "node:child_process"; import { pathToFileURL } from "node:url";
import { central, assinarPasskey, sha, h, TELA, REPO, PAR } from "../../decisao-segura-d4/testes/apoio/central.mjs"; import { corpoDecisao } from "../../decisao-segura-d4/cliente/decisao-cliente.mjs";
import { subir, chamadas } from "./ponte.mjs"; import { ligarMaestro, prontidao } from "../cliente/porta-maestro.mjs";
const { criarFluxo } = await import(pathToFileURL(process.env.D7_TELA + "/fluxo.mjs")), F = "/supabase/functions/pts-hml/", ler = (v, a) => readFileSync(`${process.env.MONTADAS}/${v}${F}${a}`, "utf8");
const V = ["volta", "rota", "completa"], NOVAS = ["rota", "completa"], E = {}, TOKEN_D3 = "token-do-d3-so-do-laboratorio"; let ultimo;
before(async () => { for (const v of V) E[v] = await subir(`${process.env.MONTADAS}/${v}${F}index.ts`); });
/** a bancada passa a falar com esta versão da função */
const usar = (v) => globalThis.Deno.serve(E[v]);
const pedir = async (v, rota, { sessao = "renato", metodo = "GET", corpo } = {}) => { const r = await E[v](new Request("http://x/pts-hml" + rota, { method: metodo, headers: sessao ? { authorization: "Bearer " + sessao } : {}, ...(metodo === "GET" ? {} : { body: corpo ?? "{}" }) })), t = await r.text(); let j = null; try { j = JSON.parse(t); } catch { /* não é JSON */ } return { st: r.status, t, j }; };
const antiga = (c, id, resultado) => { const em = new Date().toISOString(); return c.pede("decisoes/" + id, { resultado, motivo: "x", passkey_em: em, passkey: assinarPasskey(corpoDecisao({ decisao: id, resultado, motivo: "x", em })) }); };
const aberta = async (c, motivo) => (await c.decisoes()).filter((d) => !d.decidido_em && (!motivo || d.motivo === motivo)).at(-1)?.id;
const passos = (c, qual) => { const [cmd, ...a] = process.env.D4_PSQL.split(" "); for (const f of process.env[qual].trim().split(" ")) execFileSync(cmd, [...a, "-d", c.banco, "-q", "-v", "ON_ERROR_STOP=1", "-f", f], { stdio: ["ignore", "ignore", "pipe"] }); };
const tela = async (c, v) => { const { porta, depois, assinar } = ligarMaestro({ url: "http://x/pts-hml", sessao: () => "renato", tarefa: c.t, assinar: async (t) => assinarPasskey(t), buscar: (u, o) => (ultimo = u, E[v](new Request(u, o))) }); const f = criarFluxo({ porta, depois, assinar, tarefa: c.t, demanda: c.D, tela: TELA }); await f.abrir(); return f; };
const certo = (r, st = 201) => { assert.equal(r.st, st, JSON.stringify(r)); return r; };
/** a conferência de custódia que já existe, pedida por um serviço */
const conferida = async (t, v = "completa") => { const x = await pedir(v, `/pts/v1/tarefas/${t}/conferir`, { sessao: "token-publicador" }); return { st: x.st, ...x.j }; };
/** o GitHub fictício passa a ter os dois repositórios com o main consultável, como no GitHub de verdade */
const comGit = (c) => { c.gh.ramos[PAR + "|main"] = sha("a"); c.gh.noMain.add(sha("a")); return c; };
const pronto = async (v, o) => (await pedir(v, "/pts/v1/maestro/pronto", o));

test("RA-01 só acrescenta: sem as linhas do D4, cada index.ts é o original byte a byte, e os outros arquivos não mudam", () => {
  for (const [v, base, versao] of [["rota", "volta", "v2.14-d3"], ["completa", null, "v2.14-d3.1"]]) {
    let t = ler(v, "index.ts").replace(`"pts-hml ${versao}-m1"`, `"pts-hml ${versao}"`).replace('"publicada", "publicacao_autorizada", "cancelada"', '"publicada", "cancelada"').split("\n");
    const i = t.findIndex((l) => l.includes("D4 · CA-3 (parecer D3 9b43b2c)")), f = t.findIndex((l) => l.startsWith("    if (rm) { emissor")); assert.ok(i > 0 && f > i); t.splice(i, f - i + 1);
    t = t.filter((l) => !/rotaMaestro|rotaPronto|D4 · I-2$/.test(l)).join("\n");
    if (base) assert.equal(t, ler(base, "index.ts")); else assert.equal(h(t), "4d14a66427870a6a7fc087a3de82136c7422a25a639aadb0305625083d2925b9", "o index.ts do D1 (01a09cb)");
    for (const a of ["canonico.ts", "central.ts", "custodia.ts", "pts-1.2.schema.json", "d3/edge/porta-d3.mjs", "d3/lib/d3-chave.mjs", "d3/lib/limites.mjs", "d3/lib/mensagem.mjs", "../../../custodia/ordens-core.mjs"]) assert.equal(ler(v, a), ler("volta", a), a);
    const novos = readdirSync(`${process.env.MONTADAS}/${v}${F}`).filter((a) => !readdirSync(`${process.env.MONTADAS}/volta${F}`).includes(a)); assert.deepEqual(novos.filter((a) => a !== "rota-operacional.ts").sort(), ["decisao-maestro.ts", "decisao-tecnica.ts", "maestro-pronto.ts"]);
  }
});

const comD3 = async (nome, molde) => { const c = await central(nome, { molde }); await c.sql(`update pts_hml.emissores set token_sha256 = '${h(TOKEN_D3)}' where id = 'd3-hml'; update pts_hml.config set valor = '100000' where chave = 'taxa_min_anonimo'`); return c; };
test("RA-02 canal direto do D3: mesma resposta nas três versões, antes e depois do pacote; e a chave dele não decide nem publica", async () => {
  for (const molde of ["hml", "p19"]) { let c; const visto = {};
    for (const v of V) { c = await comD3("ra02_" + molde, molde); chamadas.length = 0; const p = await pedir(v, "/pts/v1/d3/publico", { sessao: TOKEN_D3 }), canal = chamadas.some((x) => x.fn === "pts_d3"), k = await pedir(v, "/pts/v1/painel/central/d3-chave", { metodo: "POST", corpo: '{"lote":[]}' }), fora = await pedir(v, "/pts/v1/d3/fora", { sessao: TOKEN_D3 }), msg = await pedir(v, "/pts/v1/d3/mensagens", { sessao: TOKEN_D3, metodo: "POST", corpo: '{"x":1}' }); visto[v] = [p.st, canal, p.t, k.st, k.t, fora.st, fora.t, msg.st, msg.t].map((x) => typeof x === "string" ? x.replace(/\d{4}-\d\d-\d\dT[\d:.]+\+00:00/g, "HORA") : x); }
    assert.deepEqual(visto.volta.slice(0, 2), [200, true], visto.volta[2]); for (const v of NOVAS) assert.deepEqual(visto[v], visto.volta, v + " " + molde);
    if (molde === "p19") for (const v of NOVAS) for (const r of ["apresentar", "decisoes", "retirada/decisoes", "publicacao/iniciar", "publicacao", "conferir"]) { const x = await pedir(v, "/pts/v1/maestro/" + r, { sessao: TOKEN_D3, metodo: "POST", corpo: JSON.stringify({ tarefa: c.t }) }); assert.ok([401, 403].includes(x.st), r + x.t); } }
});
test("RA-03 as rotas que já existem respondem igual nas três versões, com e sem login e com o token do D3", async () => {
  let n = 0; const limpo = (x) => x.t.replace(/pts-hml v2\.14-d3[\w.-]*/g, "VERSAO").replace(/\d{4}-\d\d-\d\dT[\d:.]+(\+00:00|Z)/g, "HORA");
  for (const molde of ["hml", "p19"]) { const c = await comD3("ra03_" + molde, molde), o = await c.emitir("dev1-claude", "executar", "[finalidade: iguais] x");
    const l = [["/saude"], ["/pts/v1/painel/central?dias=7"], ["/pts/v1/painel/resumo"], ["/pts/v1/painel/tarefas/" + c.t], ["/pts/v1/painel/central/fases/" + o], ["/pts/v1/painel/nada"], ["/pts/v1/ordens"], ["/pts/v1/tarefas/" + c.t], ["/pts/v1/tarefas/" + c.t + "/conferir"], ["/pts/v1/caixa"], ["/pts/v1/custodia/situacao"], ["/pts/v1/custodia/decisoes"],
      ["/pts/v1/painel/central/janela", "POST", "x"], ["/pts/v1/eventos", "POST", "{}"], ["/pts/v1/ordens/ORD-20261201-00000000/fase", "POST", "{}"], ["/pts/v1/decisoes/999999", "POST", '{"resultado":"rejeitada"}'], ["/pts/v1/decisoes/1", "POST", '{"resultado":"outra"}'], ["/pts/v1/nada"]];
    for (const [rota, metodo, corpo] of l) for (const sessao of ["renato", "joana", null, TOKEN_D3]) { const x = await pedir("volta", rota, { sessao, metodo, corpo }); for (const v of NOVAS) { const y = await pedir(v, rota, { sessao, metodo, corpo }); assert.deepEqual([y.st, limpo(y)], [x.st, limpo(x)], `${v} ${molde} ${rota} ${sessao}`); n++; } } }
  console.log("# RA-03 respostas iguais: " + n);
});

test("RA-04 contraprova do I-2: com o passo 08 e a função que está no ar, aprovar e publicar param; rejeitar e cancelar continuam", async () => {
  usar("volta"); for (const [r, st] of [["aprovada", 422], ["rejeitada", 201], ["cancelada", 201]]) { const c = await (await central("ra04", { molde: "p08" })).pronta(); const x = await antiga(c, await aberta(c), r); assert.equal(x.st, st, JSON.stringify(x)); if (st === 422) { assert.match(x.erro, /use a tela de decisão do Maestro/); assert.equal((await c.apresentar()).st, 401, "na versão que está no ar a rota nova não existe: cai no login de agente"); } }
});
test("RA-05 função nova ANTES do banco: aprovar, publicar, rejeitar e cancelar seguem pelo caminho de hoje; a rota nova avisa que falta o banco", async () => {
  for (const v of NOVAS) { usar(v); for (const molde of ["hml", "p07"]) {
    const c = await (await central("ra05", { molde })).pronta(); assert.equal((await c.apresentar()).st, 501); assert.equal(await c.estado(), "aguardando_aprovacao");
    certo(await antiga(c, await aberta(c), "aprovada")); certo(await antiga(c, await aberta(c, "publicacao"), "publicada")); assert.equal(await c.estado(), "publicada"); }
    for (const r of ["rejeitada", "cancelada"]) { const c = await (await central("ra05", { molde: "hml" })).pronta(); certo(await antiga(c, await aberta(c), r)); assert.equal(await c.estado(), r); } }
});
test("RA-06 sem intervalo: a tarefa que esperava aprovação antes do pacote é aprovada e publicada pela rota nova logo depois dos passos 08 a 19", async () => {
  usar("completa"); const c = comGit(await (await central("ra06", { molde: "p07" })).pronta()); let p = (await pronto("completa")).j; assert.deepEqual([p.pode_instalar_banco, p.pronto, p.banco], [true, false, "não instalado (passo 08)"]);
  passos(c, "PASSOS_IDA"); p = (await pronto("completa")).j; assert.deepEqual([p.pode_instalar_banco, p.pronto, p.banco], [true, true, "instalado"]);
  assert.equal((await antiga(c, await aberta(c), "aprovada")).st, 422, "o caminho antigo não aprova mais"); certo(await c.decidir(certo(await c.apresentar()), "aprovar")); certo(await c.decidir(certo(await c.apresentar()), "autorizar_publicacao")); assert.equal(await c.estado(), "publicacao_autorizada");
});

test("RA-07 pela tela do D7, sem mudar nada nela: ajuste, versão nova, aprovar, autorizar, publicar até o site", async () => {
  for (const v of NOVAS) { usar(v); const c = await (await central("ra07_" + v, { molde: "p19" })).pronta(); let f = await tela(c, v); assert.equal(f.estado.evento, null, JSON.stringify(f.estado.evento));
    await f.decidir("pedir_ajuste", { texto: "deixar o botão mais alto" }); assert.equal(f.estado.evento, null, JSON.stringify(f.estado.evento)); assert.equal((await c.situacao()).ajustes.length, 1);
    c.e = await c.entrega(sha("d"), "verde"); await c.parecer(sha("d")); f = await tela(c, v); await f.decidir("aprovar"); assert.equal(f.estado.evento, null, JSON.stringify(f.estado.evento)); assert.equal(await c.estado(), "aprovada");
    const humanas = async () => (await conferida(c.t, v)).ancoras.decisoes_humanas, n0 = await humanas();
    await f.decidir("autorizar_publicacao"); assert.equal(await c.estado(), "publicacao_autorizada"); assert.equal(await humanas(), n0 + 1, "a conferência de custódia examina a prova da autorização de publicação"); certo(await c.iniciar()); c.juntar(sha("d"), sha("f"), "verde"); assert.equal(certo(await c.publicacao()).estado, "incorporada"); c.noSite("verde"); assert.equal(certo(await c.publicacao()).estado, "publicada");
    await f.acompanhar(); assert.equal(f.resumo().concluida, true); const cf = certo(await conferida(c.t), 200); assert.equal(cf.integra, true, JSON.stringify(cf)); }
});
test("RA-08 rejeitar e cancelar: pela rota nova, pela antiga e depois de aprovar; nada fica pela metade", async () => {
  usar("completa"); const nova = async () => (await central("ra08", { molde: "p19" })).pronta();
  let c = await nova(); certo(await c.decidir(certo(await c.apresentar()), "rejeitar", { texto: "não é isto" })); assert.equal(await c.estado(), "rejeitada");
  for (const r of ["rejeitada", "cancelada"]) { c = await nova(); certo(await antiga(c, await aberta(c), r)); assert.equal(await c.estado(), r); }
  c = await nova(); certo(await c.decidir(certo(await c.apresentar()), "aprovar")); certo(await antiga(c, await aberta(c, "publicacao"), "cancelada")); assert.equal(await c.estado(), "cancelada");
  c = await (await central("ra08", { molde: "p19" })).autorizada(); const f = await tela(c, "completa"); await f.voltar("desistir", { texto: "não quero mais" }); assert.equal(f.estado.evento, null, JSON.stringify(f.estado.evento)); assert.equal(await c.estado(), "cancelada");
  const cf = certo(await conferida(c.t), 200); assert.equal(cf.integra, true, JSON.stringify(cf));
});
test("RA-09 pendência antiga, sem entrega registrada: não dá para aprovar e o motivo aparece; rejeitar e cancelar encerram", async () => {
  usar("completa"); for (const r of ["rejeitada", "cancelada"]) { const c = await central("ra09", { molde: "p07" }); await c.ate(); passos(c, "PASSOS_IDA"); const a = await c.apresentar(); assert.equal(a.st, 409); console.log("# RA-09 " + a.erro); assert.equal((await antiga(c, await aberta(c), "aprovada")).st, 422); certo(await antiga(c, await aberta(c), r)); assert.equal(await c.estado(), r); }
});

test("RA-10 prontidão: só o Renato consulta, nada é gravado, e a falta de qualquer peça impede instalar o banco", async () => {
  const c = comGit(await central("ra10", { molde: "p07" })), foto = () => c.sql("select (select count(*) from pts_hml.eventos)||' '||(select count(*) from pts_hml.decisoes)||' '||(select count(*) from pts_hml.custodia)"), antes = await foto();
  for (const [sessao, st] of [["joana", 403], [null, 401], [TOKEN_D3, 401]]) { const x = await pronto("rota", { sessao }); assert.equal(x.st, st, x.t); assert.ok(!/repositorios/.test(x.t)); } assert.equal((await pronto("rota", { metodo: "POST" })).st, 405);
  assert.equal((await pronto("rota")).j.pode_instalar_banco, true); assert.equal(await foto(), antes, "a consulta não grava nada");
  c.lab.semToken(); let p = (await pronto("rota")).j; assert.deepEqual([p.pode_instalar_banco, p.pronto], [false, false]); assert.match(p.repositorios[REPO], /não tem acesso de leitura/);
  const c2 = comGit(await central("ra10", { molde: "p19" })); delete c2.gh.ramos[PAR + "|main"]; p = (await pronto("rota")).j; assert.deepEqual([p.pode_instalar_banco, p.pronto, p.repositorios[PAR]], [false, false, "sem acesso (404)"], "credencial sem o repositório dos pareceres");
  c2.gh.ramos[PAR + "|main"] = sha("a"); assert.equal((await pronto("rota")).j.pronto, true); c2.gh.fora = 401; p = (await pronto("rota")).j; assert.equal(p.pronto, false); assert.match(p.repositorios[REPO], /401/);
  // o que a bancada não alcança por HTTP: sem a chave da passkey fixada, ou com o banco sem responder, também não está pronto
  const { rotaPronto } = await import(pathToFileURL(`${process.env.MONTADAS}/rota${F}maestro-pronto.ts`)), sim = async (u) => new Response(JSON.stringify(String(u).includes("/compare/") ? { merge_base_commit: { sha: sha("a") } } : { ref: "refs/heads/main", object: { sha: sha("a") } }), { headers: { "github-authentication-token-expiration": "2027-01-31 12:00:00 UTC" } });
  const so = async (x) => (await rotaPronto(new Request("http://x/"), { fetch: sim, token: "t", versao: "v", login: async () => ({ humano: "renato.couto" }), chaveFixada: async () => ({}), chamar: async () => null, ...x })).corpo;
  p = await so({}); assert.deepEqual([p.pronto, p.credencial_vence], [true, "2027-01-31 12:00:00 UTC"]); for (const chaveFixada of [async () => null, async () => { throw new Error("rede"); }]) { p = await so({ chaveFixada }); assert.deepEqual([p.pode_instalar_banco, p.pronto], [false, false]); }
  p = await so({ chamar: async () => ({ code: "57014" }) }); assert.deepEqual([p.banco, p.pronto], ["sem resposta", false]);
});
test("RA-11 credencial: ausente ou recusada, nada é decidido e a tarefa continua esperando; só leitura, só os dois repositórios, e o valor não sai em resposta nem no registro", async () => {
  usar("completa"); const c = await (await central("ra11", { molde: "p19" })).pronta(), urls = [], a = certo(await c.apresentar()), vistos = [];
  for (const cod of [401, 403, 404, 429, 500]) { c.gh.fora = cod; const x = await c.decidir(a, "aprovar"); assert.ok([409, 503].includes(x.st), cod + JSON.stringify(x)); vistos.push(JSON.stringify(x)); } c.gh.fora = 0; assert.equal(await c.estado(), "aguardando_aprovacao"); assert.equal(await c.feitas(), 0);
  c.gh.antes = async (u) => { urls.push(u.pathname); }; const conta = {}, mede = async (n, f) => { const k = c.gh.leituras; vistos.push(JSON.stringify(certo(await f()))); conta[n] = c.gh.leituras - k; };
  let p; await mede("abrir", async () => (p = await c.apresentar())); await mede("aprovar", () => c.decidir(p, "aprovar")); await mede("abrir a publicação", async () => (p = await c.apresentar())); await mede("autorizar", () => c.decidir(p, "autorizar_publicacao")); await mede("iniciar", () => c.iniciar()); c.juntar(); await mede("comprovar", () => c.publicacao());
  console.log("# RA-11 leituras no GitHub: " + JSON.stringify(conta)); assert.ok(urls.every((u) => u.startsWith(`/repos/${REPO}/`) || u.startsWith(`/repos/${PAR}/`)), String(urls)); assert.ok(!vistos.join().includes("leitura-ficticia"));
  const tabelas = (await c.sql("select string_agg(format('select count(*) n from %I.%I t where t::text like ''%%leitura-ficticia%%''', schemaname, tablename), ' union all ') from pg_tables where schemaname in ('pts_hml','public')")); assert.equal(await c.sql(`select sum(n) from (${tabelas}) x`), "0");
});

test("RA-12 volta sem intervalo: primeiro o banco (19 a 08), depois a função; aprovar, publicar, rejeitar e cancelar voltam a ser os de hoje e o que foi decidido fica", async () => {
  usar("completa"); const c = await (await central("ra12", { molde: "p07" })).pronta(), T = c.t; const outra = await c.criar("segunda"); passos(c, "PASSOS_IDA"); certo(await c.decidir(certo(await c.apresentar()), "aprovar")); const eventos = await c.sql(`select md5(string_agg(e::text, '|' order by seq)) from pts_hml.eventos e where tarefa = '${T}'`);
  passos(c, "PASSOS_VOLTA"); assert.equal((await pronto("completa")).j.banco, "não instalado (passo 08)"); assert.equal(await c.sql(`select md5(string_agg(e::text, '|' order by seq)) from pts_hml.eventos e where tarefa = '${T}'`), eventos);
  c.t = outra; c.D = "DM-OUTRA"; await c.pronta(); certo(await antiga(c, await aberta(c), "aprovada")); usar("volta"); certo(await antiga(c, await aberta(c, "publicacao"), "publicada")); assert.equal(await c.estado(), "publicada");
  const cf = certo(await conferida(T, "volta"), 200); assert.equal(cf.integra, true, "a aprovação feita pela rota nova continua íntegra na função antiga: " + JSON.stringify(cf)); assert.equal((await c.apresentar()).st, 401);
  c.t = T; certo(await antiga(c, await aberta(c, "publicacao"), "publicada"));
});
