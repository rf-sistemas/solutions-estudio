// A leitura do ritmo pelo MCP: o mesmo caminho do central_janela (pts_central_janela + pts_central_leitura + resumoJanela da v31) sobre a Central real, num PG16 descartável.
// 'hoje' = P-1 + ritmo + conjunto, como no HML; 'lr' = com a correção. Simulados: /fire, rotinas, GitHub das chaves e o tempo.
import { test } from "node:test"; import assert from "node:assert/strict"; import { execFileSync } from "node:child_process";
const { X, Z, LR, RITMO, PSQL } = process.env, [cmd, ...arg] = PSQL.split(" ");
const { novo, abrir, emitir, ciclo, passar, rotinaD3, prep, est, K, D3, TSK, saidas, responder } = await import(X + "/apoio.mjs");
const { resumoJanela } = await import(Z + "/protocolo/joana-integral/v18/mcp-estudio-v31/janela-leitura.ts");
const D1 = "dev1-claude", PARECER = "PARECER: APROVADO (laboratório)";
const arq = (b, f, opc = "") => execFileSync(cmd, [...arg, "-d", b.db, "-At", "-q", "-v", "ON_ERROR_STOP=1", "-f", f], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, PGOPTIONS: opc } });
const IDA = LR + "/leitura_ritmo.sql", VOLTA = LR + "/leitura_ritmo_volta.sql", CONF = LR + "/conferir.sql";
const pronto = async ({ molde = "lr", janela = { [D1]: 6, [D3]: 6 }, ligar = true } = {}) => { prep(); const b = await novo({ molde, janela: null }); if (ligar) arq(b, RITMO + "/ligar.sql");
  if (janela) { const r = await abrir(b, janela, [TSK]); assert.equal(r.status, 201, JSON.stringify(r)); } return b; };
// como o PostgREST chama função STABLE: service_role, transação SÓ DE LEITURA
const ler = (b, op, p, papel = "service_role") => JSON.parse(b.run(`begin transaction read only; set local role ${papel}; select public.pts_central_leitura('${op}', '${JSON.stringify(p)}'); rollback`));
const min = (b, ag) => ler(b, "janela", { dias: 1 }).canais.find((c) => c.agente === ag).intervalo_min;
const painel = (b, ag) => JSON.parse(b.run(`select public.pts_central('painel', '{"dias": 1}')`)).canais.find((c) => c.agente === ag).intervalo_min;
const mcp = async (b, ag) => resumoJanela(await b.jan("situacao"), ler(b, "janela", { dias: 1 }), null, new Date(), { agente: ag, tarefa: TSK }).agentes[ag];
const ESPERA = /"intervalo"[,\]}]/;   // o motivo de espera no retorno do conector
const iguais = (b, ag, n, oque) => { assert.equal(min(b, ag), n, `leitura: ${oque}`); assert.equal(painel(b, ag), n, `painel: ${oque}`); };
const aud = (b, n) => emitir(b, { texto: `[finalidade: auditoria-${n}] audite` }), exe = (b, n) => emitir(b, { para: D1, tipo: "executar", texto: `[finalidade: entrega-${n}] faça` });
const concluir = async (b, r) => { const x = await rotinaD3(b, r.codigo, { conclusao: PARECER }); assert.deepEqual(x.st, [201, 201, 201, 201]); };
const linha = (c) => `feito\nENTREGA: repo=rf-sistemas/solutions-estudio ramo=entrega/${c.toLowerCase()} commit=${"a".repeat(40)}`;
const fase = (b, c, f, detalhe = "") => b.central("fase", { emissor: D1, codigo: c, fase: f, detalhe });
const concluirD1 = async (b, r, det) => { for (const f of ["recebida", "execucao"]) assert.equal((await fase(b, r.codigo, f)).status, 201); assert.equal((await fase(b, r.codigo, "conclusao", det ?? linha(r.codigo))).status, 201); };
const FUN = `select p.oid::regprocedure::text n, md5(pg_get_functiondef(p.oid) || coalesce(p.proacl::text, '') || p.proowner) h from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('pts_hml','public') and p.prokind = 'f' and p.prolang in (select oid from pg_language where lanname in ('sql','plpgsql'))`;
const funcoes = (b) => Object.fromEntries(b.run(`select n || '#' || h from (${FUN}) t order by 1`).split("\n").map((l) => l.split("#")));
const resto = (b) => b.run(`select md5(string_agg(x, '|' order by x)) from (select pg_get_triggerdef(oid) || tgenabled::text x from pg_trigger where not tgisinternal union all select chave || valor::text from pts_hml.config union all select jobname || schedule || command from cron.job
  union all select c::text from pts_hml.canais c union all select j::text from pts_hml.janelas j union all select o::text from pts_hml.ordens o union all select a::text from pts_hml.acionamentos_central a union all select a::text from pts_hml.ordem_atividade a union all select a::text from pts_hml.alertas a) t`);

test("LR-01 divergência reproduzida: sessão do D3 encerrada, painel 0, leitura 30 e o MCP manda esperar", async () => {
  const b = await pronto({ molde: "hoje" }); await concluir(b, await aud(b, 1)); assert.equal(b.run(`select pts_hml.d1_sessao_encerrada('${D3}')`), "t"); assert.equal(painel(b, D3), 0); assert.equal(min(b, D3), 30);
  const m = await mcp(b, D3); assert.equal(m.canal.intervalo_min, 30); assert.ok(m.intervalo.aguardar_min > 25, JSON.stringify(m.intervalo)); assert.match(JSON.stringify(m), ESPERA);
});
test("LR-02 corrigido: D3 e D1 com conclusão comprovada dão 0 nas duas leituras e o MCP não manda esperar; a ordem seguinte sai mesmo", async () => {
  const b = await pronto(); await concluir(b, await aud(b, 1)); await concluirD1(b, await exe(b, 1)); for (const ag of [D3, D1]) { iguais(b, ag, 0, ag); const m = await mcp(b, ag); assert.equal(m.canal.intervalo_min, 0); assert.equal(m.intervalo.aguardar_min, 0); assert.doesNotMatch(JSON.stringify(m), ESPERA); }
  assert.equal(b.run("select string_agg(agente || intervalo_min, ',' order by agente) from pts_hml.canais where agente in ('dev1-claude','desenvolvedor-3')"), "desenvolvedor-330,dev1-claude10", "o canal não muda");
  assert.equal((await aud(b, 2)).ac?.acionado, true); assert.equal(saidas(), 3); iguais(b, D3, 30, "ordem nova em curso");
});
test("LR-03 D3: em curso em qualquer fase, disparo recusado, resposta perdida, impedimento, cancelamento e conclusão sem Ed25519 mantêm 30, e a Central segura", async () => {
  for (const caso of ["acionada", "recebida", "sessao_iniciada", "execucao", "503", "rede", "impedimento", "cancelada", "hmac"]) { const b = await pronto();
    if (caso === "503") responder(() => new Response("fora", { status: 503 })); if (caso === "rede") responder(() => { throw new Error("caiu"); }); const r = await aud(b, 1); prep();
    if (["recebida", "sessao_iniciada", "execucao"].includes(caso)) await rotinaD3(b, r.codigo, { ate: caso, sessao: "s-1" }); if (["impedimento", "cancelada"].includes(caso)) b.run(`select pts_hml._fase(${r.id}, '${D3}', '${caso}', 'x', null, 'd3-hml')`);
    if (caso === "hmac") { for (const f of ["recebida", "conclusao"]) assert.equal((await b.central("fase", { emissor: "d3-hml", codigo: r.codigo, fase: f, detalhe: PARECER })).status, 201); assert.equal(est(b, r.codigo), "concluida"); }
    iguais(b, D3, 30, caso); assert.ok((await mcp(b, D3)).intervalo.aguardar_min > 0, caso); assert.equal((await aud(b, 2)).ac?.acionado ?? false, false, caso); assert.equal(saidas(), 0, caso); }
});
test("LR-04 D1: impedida ou sem linha ENTREGA válida mantém 10; reenvio concluído mantém 30 no D3; interruptor desligado devolve tudo ao canal", async () => {
  const a = await pronto(), r = await exe(a, 1); await fase(a, r.codigo, "recebida"); await fase(a, r.codigo, "impedimento", "falta acesso"); iguais(a, D1, 10, "impedida");
  const b = await pronto(); await concluirD1(b, await exe(b, 1), "feito"); iguais(b, D1, 10, "sem ENTREGA");
  const c = await pronto(); responder(() => new Response("fora", { status: 503 })); const x = await aud(c, 1); prep(); passar(c, 50); assert.equal((await ciclo(c))[0].acionado, true); await concluir(c, x); iguais(c, D3, 30, "reenvio");
  const d = await pronto(); await concluir(d, await aud(d, 1)); iguais(d, D3, 0, "ligado"); d.run("update pts_hml.config set valor = 'false'::jsonb where chave = 'd1_intervalo_por_conclusao'"); iguais(d, D3, 30, "desligado"); assert.equal((await aud(d, 2)).adiada, true);
});
test("LR-05 guardas e tetos: com a leitura em 0, duplicata viva é recusada, a mesma ordem não repete e a quantidade assinada segura", async () => {
  const b = await pronto({ janela: { [D3]: 2 } }), r = await aud(b, 1); assert.equal((await aud(b, 1)).status, 409); await concluir(b, r); iguais(b, D3, 0, "1ª"); await concluir(b, await aud(b, 2)); iguais(b, D3, 0, "2ª");
  assert.equal((await aud(b, 3)).ac?.acionado ?? false, false); assert.equal(saidas(), 2); assert.equal(b.run(`select count(*) from pts_hml.acionamentos_central where agente = '${D3}'`), "2"); assert.equal((await mcp(b, D3)).canal.limite_por_janela, 6);
});
test("LR-06 permissões: só a service_role lê; a auxiliar não é de ninguém; a leitura não grava nada", async () => {
  const b = await pronto(); await concluir(b, await aud(b, 1)); const f = resto(b); for (const p of ["anon", "authenticated"]) assert.throws(() => ler(b, "janela", {}, p), /permission denied/); ler(b, "janela", {}); ler(b, "abertas", {}); assert.equal(resto(b), f);
  for (const p of ["anon", "authenticated", "service_role"]) assert.throws(() => b.run(`begin; grant usage on schema pts_hml to ${p}; set local role ${p}; select pts_hml.d4_intervalo_informado('${D3}', 30)`), /permission denied for function d4_intervalo_informado/);
});
test("LR-07 com a janela aberta: só pts_central_leitura muda e só no intervalo; dados iguais; reaplicar e voltar duas vezes são recusados; a volta é idêntica", async () => {
  const b = await pronto({ molde: "hoje" }); await concluir(b, await aud(b, 1)); const f0 = funcoes(b), d0 = resto(b), j0 = ler(b, "janela", { dias: 3 }), a0 = ler(b, "abertas", {}); assert.throws(() => arq(b, VOLTA), /não está instalada/); arq(b, IDA);
  const f1 = funcoes(b), dif = [...new Set([...Object.keys(f0), ...Object.keys(f1)])].filter((k) => f0[k] !== f1[k]).sort(); assert.deepEqual(dif, ["pts_central_leitura(text,jsonb)", "pts_hml.d4_intervalo_informado(text,integer)"]); assert.equal(resto(b), d0);
  const j1 = ler(b, "janela", { dias: 3 }); assert.deepEqual({ ...j1, canais: j1.canais.map((c) => ({ ...c, intervalo_min: null })) }, { ...j0, canais: j0.canais.map((c) => ({ ...c, intervalo_min: null })) }); assert.deepEqual(ler(b, "abertas", {}), a0); assert.equal(ler(b, "janela", { dias: 31 }).status, 400); assert.equal(ler(b, "x", {}).status, 400);
  assert.throws(() => arq(b, IDA), /não é a conferida/); assert.deepEqual(funcoes(b), f1); arq(b, VOLTA); assert.deepEqual(funcoes(b), f0); assert.equal(resto(b), d0); assert.throws(() => arq(b, VOLTA), /não está instalada/); assert.deepEqual(funcoes(b), f0);
});
test("LR-08 estado inesperado: sem o ritmo, leitura alterada ou painel diferente param sem efeito", async () => {
  for (const [molde, q, m] of [["semritmo", "select 1", /ritmo não está instalado/], ["hoje", `do $x$ begin execute replace(pg_get_functiondef('public.pts_central_leitura(text,jsonb)'::regprocedure), 'limit 100', 'limit 99'); end $x$`, /não é a conferida/],
    ["hoje", `do $x$ begin execute replace(pg_get_functiondef('public.pts_central(text,jsonb)'::regprocedure), 'then 0 else cc.intervalo_min', 'then 1 else cc.intervalo_min'); end $x$`, /painel não informa/]]) {
    const b = await pronto({ molde, janela: null, ligar: false }); b.run(q); const f = funcoes(b); assert.throws(() => arq(b, IDA), m); assert.deepEqual(funcoes(b), f); }
});
test("LR-09 voltar o ritmo antes desta peça não derruba a leitura: volta a informar o canal, e esta volta continua funcionando", async () => {
  const b = await pronto({ janela: null, ligar: false }); arq(b, RITMO + "/ritmo_volta.sql"); assert.equal(min(b, D3), 30); assert.equal(min(b, D1), 10); arq(b, VOLTA);
  assert.equal(b.run("select md5(prosrc) from pg_proc where oid = 'public.pts_central_leitura(text,jsonb)'::regprocedure"), "504edc64057902560cc95b385a5586bd");
});
test("LR-10 a conferência só lê e aponta antes, depois e volta", async () => {
  const b = await pronto({ molde: "hoje" }); await concluir(b, await aud(b, 1)); const v = () => arq(b, CONF, "-c default_transaction_read_only=on").trim().split("\n").map((l) => l.split("|").at(-1)).join("");
  assert.equal(v(), "ttttttff"); arq(b, IDA); assert.equal(v(), "tttttftt"); arq(b, VOLTA); assert.equal(v(), "ttttttff");
});
