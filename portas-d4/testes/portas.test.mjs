import { test } from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs"; import { execFileSync } from "node:child_process";
const { banco } = await import(process.env.X + "/d1/testes/ponte.mjs"), SQL = process.env.SQL, BASE = process.env.BASE || "portas";
const sh = (c, ...a) => execFileSync(c, a, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
let k = 0; const novoBanco = (de = BASE) => { const db = BASE + "_t" + ++k; sh("createdb", "-T", de, db); const b = banco(db); b.db = db; b.arq = (...n) => n.forEach((x) => b.q(fs.readFileSync(`${SQL}/${x}.sql`, "utf8"))); return b; };
const falha = (f, re) => assert.throws(f, (e) => re.test(String(e.stderr)) || assert.fail(String(e.stderr)));
const cfgj = (c) => banco("d1").q(`select valor #>> '{}' from joana_memoria.config where chave = '${c}'`), RENATO = cfgj("renato_uid"), LOGIN = cfgj("encaminhar_login");   // os fictícios da bancada
const pode = (b, executor, projeto, projeto_conversa) => b.json(`select pts_hml.d4_pode(${b.lit(JSON.stringify({ executor, projeto, projeto_conversa }))}::jsonb)`);
const abertas = (r) => [r.executor.aberta, r.projeto.aberta, r.vinculo.aberta].map(Number).join("");
const criar = (b, executor, projeto, mais = {}) => b.json(`select public.pts_hml_joana('criar', ${b.lit(JSON.stringify({ titulo: "tarefa de bancada", executor, revisor: "revisor-auto", projeto, ...mais }))}::jsonb)`);
const libera = (b) => b.q(`insert into joana_memoria.config (chave, valor) values ('missao_projetos_alvo', '["mr"]'); update joana_memoria.competencias set executa = '{}' where agente = 'desenvolvedor-3'`);   // porta 1 e «D1 executa a NAFS»: do Renato
let n = 0; const T = "Missão: retome o desenvolvimento do sistema MR/NAFS.";
function pedido(b, projeto = "teste", pessoa = RENATO) { n++; const p = "DEM-20000102-T" + String(n).padStart(7, "0");
  b.q(`insert into public.demandas (id, titulo) overriding system value values (${8000 + n}, 'b${n}'); insert into estudio_joana.pedidos (protocolo, pedido_id, demanda, projeto, solicitante, solicitante_nome, texto_sha256) values ('${p}', 'ped-${String(n).padStart(24, "0")}', ${8000 + n}, '${projeto}', '${pessoa}', 'x', repeat('0', 64));
    select estudio_joana._evento('${p}', 'mensagem_solicitante', 'solicitante', 'renato', ${b.lit(T)}, '{}', 'b:${p}', clock_timestamp())`); return { p, demanda: 8000 + n, seq: Number(b.q(`select max(seq) from estudio_joana.eventos where protocolo = '${p}'`)) }; }
const missao = (b, c) => b.json(`select public.joana_missao('registrar', ${b.lit(JSON.stringify({ protocolo: c.p, seq: c.seq, objetivo: "retomar e concluir o MR/NAFS", autorizacao: { por: "missao", seq: c.seq, sha256: b.q(`select encode(sha256(convert_to(${b.lit(T)}, 'UTF8')), 'hex')`) }, etapas: [{ titulo: "Levantar o que falta no NAFS", objetivo: "Comparar e listar o que falta, com evidência" }] }))}::jsonb)`);
const vincular = (b, protocolo, tarefa) => b.json(`select public.estudio_joana('vincular', ${b.lit(JSON.stringify({ login_mcp: LOGIN, protocolo, tarefa }))}::jsonb)`);
const md5s = (b) => b.q(`select string_agg(md5(prosrc), ',' order by proname) from pg_proc where oid in ('public.pts_hml_joana(text,jsonb)'::regprocedure, 'public.estudio_joana(text,jsonb)'::regprocedure, 'pts_hml.d4_repos_do_projeto(text)'::regprocedure)`);

test("P-01 · instalado e fechado: d4_pode nega o mr nas três portas, com motivo, e abre o que já funciona hoje", () => {
  const b = novoBanco(); for (const e of ["dev1-claude", "desenvolvedor-3"]) { const r = pode(b, e, "mr", "teste"); assert.equal(abertas(r), e === "dev1-claude" ? "100" : "000"); assert.ok(r.projeto.motivo && r.vinculo.motivo); }
  assert.equal(abertas(pode(b, "dev1-claude", "teste", "teste")), "111"); assert.equal(abertas(pode(b, "desenvolvedor-2", "sol", "sol")), "111"); assert.equal(pode(b, "dev1-claude", "teste", "teste").contrato, "PORTAS/1");
});
test("P-02 · fechado, a Central responde igual a antes da instalação (criação, listas e vínculo)", () => {
  const fala = (b) => { const s = (x) => JSON.stringify(x).replace(/TSK-\d{8}-\w{6}/g, "TSK"), o = []; for (const e of ["dev1-claude", "desenvolvedor-3", "desenvolvedor-2", "outro"]) for (const p of ["teste", "sol", "iap", "mr", "xx"]) o.push(s(criar(b, e, p)));
    const c = pedido(b); o.push(s(vincular(b, c.p, criar(b, "dev1-claude", "sol", { demanda: c.demanda }).tarefa))); o.push(s(vincular(b, c.p, criar(b, "dev1-claude", "teste", { demanda: c.demanda }).tarefa).status)); return o; };
  const a = fala(novoBanco("d1")), d = fala(novoBanco()); assert.deepEqual(d, a); assert.ok(a.some((x) => /"status":201/.test(x)) && a.some((x) => /teste, sol e iap/.test(x)));
});
test("P-03 · d4_pode nunca diverge da Central: nas 8 combinações de portas, a resposta é a mesma da criação real", () => {
  const b = novoBanco(); b.q(`update pts_hml.config set valor = '["auditoria"]' where chave = 'agentes_auditores'; update pts_hml.emissores set projetos = '{teste,sol,iap}' where id in ('dev1-claude','d3-hml')`); let abriu = 0;
  for (let m = 0; m < 8; m++) { for (const [i, p] of [[0, 3], [1, 4], [2, 6]]) b.arq((m >> i & 1 ? "abrir" : "fechar") + "_porta" + p);
    for (const e of ["dev1-claude", "desenvolvedor-3", "outro"]) for (const p of ["teste", "sol", "mr", "xx"]) { const r = pode(b, e, p, "teste"), ok = criar(b, e, p).status === 201; assert.equal(r.executor.aberta && r.projeto.aberta, ok, JSON.stringify([m, e, p, r])); abriu += ok;
      if (p === "mr") assert.equal(r.vinculo.aberta, !!(m & 4) && !!(m & 2)); } }
  assert.equal(abriu, 8 * 2 + 4 * 2 + 4 + 2);
});
test("P-04 · cada porta abre só a sua, e fechar devolve o estado exato de antes", () => {
  const b = novoBanco(), foto = () => b.q(`select (select jsonb_object_agg(chave, valor) from pts_hml.config where chave <> 'd4_portas')::text || (select jsonb_agg(to_jsonb(e) order by id) from pts_hml.emissores e)::text`), antes = foto(), v = (e) => abertas(pode(b, e, "mr", "teste"));
  b.arq("abrir_porta3"); assert.equal(v("desenvolvedor-3"), "100"); assert.equal(foto(), antes); b.arq("fechar_porta3");
  b.arq("abrir_porta4", "abrir_porta4"); assert.equal(v("desenvolvedor-3"), "010"); assert.equal(v("dev1-claude"), "110"); assert.deepEqual(b.json(`select to_jsonb(projetos) from pts_hml.emissores where id = 'dev1-claude'`), ["teste", "mr"]); b.arq("fechar_porta4"); assert.equal(foto(), antes);
  b.arq("abrir_porta6"); assert.equal(v("dev1-claude"), "100", "sem a porta 4 o vínculo não abre"); b.arq("fechar_porta6"); assert.equal(foto(), antes); assert.equal(b.q(`select valor from pts_hml.config where chave = 'd4_portas'`), "{}");
  b.q(`update pts_hml.config set valor = '{"projetos":["mr"]}' where chave = 'd4_portas'`); assert.equal(b.q("select 'mr' = any(pts_hml.d4_projetos())"), "f", "lista sem homologação não abre"); b.arq("fechar_porta4");
});
test("P-05 · só leitura e só interno: roda em transação read only; ninguém de fora executa", () => {
  const b = novoBanco(); b.arq("abrir_porta3", "abrir_porta4", "abrir_porta6"); assert.match(b.q(`begin transaction read only; select pts_hml.d4_pode('{"executor":"dev1-claude","projeto":"mr","projeto_conversa":"teste"}'); commit`), /PORTAS\/1/);
  for (const r of ["anon", "authenticated", "service_role"]) for (const f of ["d4_pode(jsonb)", "d4_vinculo_missao(text,text)", "d4_vinculo_aceito(text,text)", "d4_projetos()", "d4_executores()", "d4_portas_lista(text)"]) assert.equal(b.q(`select has_function_privilege('${r}', 'pts_hml.${f}', 'execute')`), "f", r + f);
  assert.equal(b.q(`select has_table_privilege('service_role', 'pts_hml.d4_portas_original', 'select')`), "f");
});
test("P-06 · entrada vazia, nula ou estranha e configuração malformada ficam fechadas, sem erro", () => {
  const b = novoBanco(); for (const p of ["null", "'{}'", "'[]'", `'{"executor":null,"projeto":null}'`, `'{"executor":{"a":1},"projeto":["mr"],"projeto_conversa":7}'`]) assert.equal(abertas(b.json(`select pts_hml.d4_pode(${p}::jsonb)`)), "000", p);
  b.arq("abrir_porta4"); for (const v of [`"mr"`, `{"executores":"desenvolvedor-3","projetos":"mr","vinculos":{"teste>mr":true}}`, `{"executores":["outro","dev"],"projetos":["xx","nafs"],"vinculos":["*","teste>*"]}`, "null"]) { b.q(`update pts_hml.config set valor = '${v}' where chave = 'd4_portas'`); assert.equal(abertas(pode(b, "desenvolvedor-3", "mr", "teste")), "000", v); assert.equal(pode(b, "outro", "teste", "teste").executor.aberta, false); assert.ok(!pode(b, "dev1-claude", "xx", "teste").projeto.aberta); }
});
test("P-07 · emissor que não alcança o mr, desligado ou vencido fecha a porta 4; função antiga republicada também", () => {
  const b = novoBanco(); b.arq("abrir_porta3", "abrir_porta4", "abrir_porta6"); const f = (sql, re, e = "dev1-claude") => { const r = JSON.parse(b.q(`begin; ${sql.replace(/^select 1$/, "set local work_mem = '4MB'")}; select pts_hml.d4_pode('{"executor":"${e}","projeto":"mr","projeto_conversa":"teste"}'); rollback`)); assert.equal(r.projeto.aberta, false, sql); assert.match(r.projeto.motivo, re); };
  assert.equal(abertas(pode(b, "dev1-claude", "mr", "teste")), "111");
  f(`update pts_hml.emissores set projetos = '{teste}' where id = 'dev1-claude'`, /dev1-claude não alcança/); f(`update pts_hml.emissores set projetos = '{teste}' where id = 'solutions-estudio'`, /solutions-estudio não alcança/);
  f(`update pts_hml.emissores set ativo = false where id = 'solutions-estudio'`, /solutions-estudio não alcança/); f(`update pts_hml.emissores set ativo = false where id = 'dev1-claude'`, /desligado ou vencido/); f(`update pts_hml.emissores set expira_em = now() where id = 'd3-hml'`, /d3-hml está desligado ou vencido/, "desenvolvedor-3"); f(`select 1`, /nenhum emissor|executor/, "inexistente");
  const o = (fn) => b.q(`select definicao from pts_hml.d4_portas_original where funcao like '${fn}%'`); b.q(o("pts_hml_joana")); let r = pode(b, "desenvolvedor-3", "mr", "teste"); assert.equal(abertas(r), "001"); assert.match(r.projeto.motivo, /não é a de PORTAS/); assert.match(r.executor.motivo, /não é a de PORTAS/); b.q(o("estudio_joana")); r = pode(b, "dev1-claude", "mr", "teste"); assert.match(r.vinculo.motivo, /não é o de PORTAS/); assert.equal(abertas(pode(b, "dev1-claude", "teste", "teste")), "111");
});
test("P-08 · missão do MR/NAFS com o D1, portas 4 e 6 abertas: tarefa real no mr, selada, código CPE, ligada à conversa do teste e entrega registrável", () => {
  const b = novoBanco(); libera(b); b.arq("abrir_porta4", "abrir_porta6"); const c = pedido(b), r = missao(b, c); assert.equal(r.status, 201, JSON.stringify(r));
  const t = b.json(`select to_jsonb(t) from pts_hml.tarefas t join estudio_joana.encaminhamentos e on e.tarefa = t.id where e.protocolo = '${c.p}'`); assert.deepEqual([t.projeto, t.executor, t.envelope.projeto.codigo, t.estado], ["mr", "dev1-claude", "CPE", "atribuida"]); assert.ok(t.envelope.integridade.assinatura);
  assert.equal(b.q(`select count(*) from estudio_joana.eventos where protocolo = '${c.p}' and tipo = 'vinculo_recusado'`), "0");
  const ev = (em, por) => b.json(`select pts_hml.registrar_evento('${em}', '${t.id}', (select seq + 1 from pts_hml.tarefas where id = '${t.id}'), '${por}', now(), '{"tipo":"nota","texto":"andamento"}', null)`); assert.equal(ev("dev1-claude", "dev1-claude").status, 201, "D1 registra"); assert.equal(ev("d3-hml", "desenvolvedor-3").status, 201, "D3 registra o parecer");
  assert.ok(b.json(`select public.pts_hml_joana('novidades', '{}')`).itens.some((x) => x.tarefa === t.id), "a Joana vê a novidade do mr");
});
test("P-09 · mesma missão com uma porta a menos: nada é criado nem ligado", () => {
  for (const [abre, re] of [[["abrir_porta4"], /6\)/], [["abrir_porta6"], /4\)/], [[], /4\).*6\)/]]) { const b = novoBanco(); libera(b); b.arq(...abre); const c = pedido(b), r = missao(b, c); assert.equal(r.codigo, "impedimento", JSON.stringify(r)); assert.match(r.erro, re); assert.equal(b.q(`select count(*) from pts_hml.tarefas`), "0"); }
});
test("P-10 · porta 6 aberta não é passe livre: só tarefa de missão ativa, do titular, desta conversa e para o mr", () => {
  const b = novoBanco(); libera(b); b.arq("abrir_porta4", "abrir_porta6"); const c = pedido(b), r = (x) => [x.status, x.erro];
  const solta = criar(b, "dev1-claude", "mr", { demanda: c.demanda, descricao: "solta" }).tarefa, NAO = [409, "a tarefa é de outro projeto"]; assert.deepEqual(r(vincular(b, c.p, solta)), NAO, "sem missão");
  assert.equal(missao(b, c).status, 201); assert.deepEqual(r(vincular(b, c.p, solta)), NAO, "com missão, mas tarefa que não é dela");
  const cod = b.q(`select codigo from joana_memoria.missoes where protocolo = '${c.p}'`), desc = `Missão ${cod} do Solutions Estúdio ${c.p} (x)`, boa = () => criar(b, "dev1-claude", "mr", { demanda: c.demanda, descricao: desc }).tarefa;
  const tenta = (sql, t = boa(), p = c.p) => { const x = b.q(`begin; ${sql}; select public.estudio_joana('vincular', ${b.lit(JSON.stringify({ login_mcp: LOGIN, protocolo: p, tarefa: t }))}::jsonb); rollback`); return r(JSON.parse(x.split("\n").pop())); };
  assert.ok([200, 201].includes(tenta("select 1")[0]), "controle: a da missão liga"); assert.deepEqual(tenta(`update joana_memoria.missoes set estado = 'parada'`), NAO); assert.deepEqual(tenta(`update joana_memoria.missoes set projeto_alvo = 'teste'`), NAO); assert.deepEqual(tenta(`update joana_memoria.config set valor = '"${LOGIN}"' where chave = 'renato_uid'`), NAO); assert.deepEqual(tenta(`update joana_memoria.missoes set solicitante = '${LOGIN}'`), NAO); assert.deepEqual(tenta(`update pts_hml.config set valor = '{"projetos":["mr"]}' where chave = 'd4_portas'`), NAO);
  assert.deepEqual(tenta("select 1", criar(b, "dev1-claude", "sol", { demanda: c.demanda, descricao: desc }).tarefa), NAO, "sol no teste segue recusado"); assert.deepEqual(tenta("select 1", criar(b, "dev1-claude", "mr", { demanda: 1, descricao: desc }).tarefa), [409, "a tarefa é de outra demanda"]);
  assert.deepEqual(tenta("select 1", criar(b, "dev1-claude", "mr", { demanda: c.demanda, descricao: desc.replace(cod, "MIS-20000101-ABCDEF") }).tarefa), NAO, "código de outra missão"); assert.deepEqual(tenta(`update estudio_joana.pedidos set solicitante = '${LOGIN}'`), NAO, "o pedido é de outra pessoa");
  const outro = pedido(b); assert.deepEqual(tenta("select 1", boa(), outro.p), NAO, "outra conversa");
});
test("P-11 · repositório: no mr só vale contas-por-empresa, e ele não vale nos outros projetos", () => {
  const b = novoBanco(); assert.deepEqual(b.json(`select to_jsonb(pts_hml.d4_repos_do_projeto('mr'))`), ["rf-sistemas/contas-por-empresa"]); b.arq("abrir_porta4"); const mr = criar(b, "dev1-claude", "mr").tarefa, te = criar(b, "dev1-claude", "teste").tarefa;
  const inc = (t, repo) => b.q(`select pts_hml.d4_repo_incompativel('${t}', 'ENTREGA: repo=${repo} ramo=x commit=y')`); assert.equal(inc(mr, "rf-sistemas/contas-por-empresa"), ""); assert.match(inc(mr, "rf-sistemas/solutions-estudio"), /não é do projeto mr/); assert.match(inc(te, "rf-sistemas/contas-por-empresa"), /não é do projeto teste/);
  assert.deepEqual(b.json(`select to_jsonb(array[pts_hml.d4_repos_do_projeto('sol'), pts_hml.d4_repos_do_projeto('iap')])`), [["rf-sistemas/solutions-estudio"], ["rf-sistemas/ia-propria-solutions"]]);
});
test("P-12 · porta 3 aberta não passa por cima da R-PTS-09: o D3 segue recusado enquanto for auditor", () => {
  const b = novoBanco(); b.arq("abrir_porta3"); const r = criar(b, "desenvolvedor-3", "teste"); assert.equal(r.status, 422); assert.match(r.erro, /R-PTS-09/); assert.equal(b.q(`select valor from pts_hml.config where chave = 'agentes_auditores'`), '["auditoria", "desenvolvedor-3"]');
});
test("P-13 · fechar a porta 4 com tarefa em curso para as novas na hora, mas não corta o registro da que está viva; depois limpa", () => {
  const b = novoBanco(); b.arq("abrir_porta4"); const t = criar(b, "dev1-claude", "mr").tarefa; b.arq("fechar_porta4"); assert.match(criar(b, "dev1-claude", "mr").erro, /só nos projetos teste, sol e iap/);
  assert.equal(b.json(`select pts_hml.registrar_evento('dev1-claude', '${t}', 3, 'dev1-claude', now(), '{"tipo":"nota","texto":"fim"}', null)`).status, 201); falha(() => b.arq("volta"), /há porta aberta/);
  b.q(`set session_replication_role = replica; update pts_hml.tarefas set estado = 'cancelada'`); b.arq("fechar_porta4"); assert.equal(b.q(`select count(*) from pts_hml.emissores where 'mr' = any(projetos)`), "0");
});
test("P-14 · instalar em base diferente ou duas vezes PARA sem mudar nada; a volta reproduz o original e PARA com porta aberta", () => {
  const b = novoBanco("d1"), antes = md5s(b); falha(() => b.arq("abrir_porta4"), /PARAR: instale 01 e 02/); b.arq("01_d4_pode"); b.q(`create or replace function pts_hml.d4_repos_do_projeto(p_projeto text) returns text[] language sql immutable as $$ select array['x'] $$`); falha(() => b.arq("02_encaixe_criacao"), /PARAR: .* não é a base conferida/); assert.equal(md5s(b).split(",")[2], antes.split(",")[2], "a criação não mudou");
  const c = novoBanco(); assert.notEqual(md5s(c), antes); for (const f of ["01_d4_pode", "02_encaixe_criacao", "03_encaixe_vinculo"]) falha(() => c.arq(f), /PARAR/);
  c.arq("abrir_porta3"); falha(() => c.arq("volta"), /há porta aberta/); c.arq("fechar_porta3", "volta"); assert.equal(md5s(c), antes); assert.equal(c.q(`select count(*) from pg_proc where proname in ('d4_pode','d4_projetos','d4_executores','d4_vinculo_aceito','d4_vinculo_missao','d4_portas_lista')`), "0"); assert.equal(c.q(`select count(*) from pts_hml.config where chave = 'd4_portas'`), "0");
});

test("P-15 · achado no pacote do D1 (de5fe8c): com a Central real, nenhuma missão registra, nem a do teste; com a correção de uma linha, registra", () => {
  const t = (de) => { const b = novoBanco(de), c = pedido(b); const S = "Missão: integre o D2 ao Solutions Estúdio como segundo desenvolvedor principal.";
    b.q(`select estudio_joana._evento('${c.p}', 'mensagem_solicitante', 'solicitante', 'renato', ${b.lit(S)}, '{}', 'c:${c.p}', clock_timestamp())`); const seq = b.q(`select max(seq) from estudio_joana.eventos where protocolo = '${c.p}'`);
    return () => b.json(`select public.joana_missao('registrar', ${b.lit(JSON.stringify({ protocolo: c.p, seq: +seq, objetivo: "integrar o D2 ao Estúdio", autorizacao: { por: "missao", seq: +seq, sha256: b.q(`select encode(sha256(convert_to(${b.lit(S)}, 'UTF8')), 'hex')`) }, etapas: [{ titulo: "Integrar o D2", objetivo: "receber ordens como o D1" }] }))}::jsonb)`); };
  falha(t("d1puro"), /E-M3: estado/); assert.equal(t("d1")().status, 201);
});
