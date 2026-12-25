// v1.8.3: o que o SQL muda (e o que não muda), permissões, volta e o diagnóstico do despertar da ponte de mensagens. Uso: bash testes/rodar.sh
import { test } from "node:test"; import assert from "node:assert/strict"; import { execFileSync } from "node:child_process";
import { A, D1, PEDIDO, sql, js, rpcDe, banco, pedido, escrever, conversar, modelo, conta, dep, atender, OK, aut } from "./apoio183.mjs";
const [cmd, ...arg] = process.env.PSQL.split(" "), arquivo = (b, f) => execFileSync(cmd, [...arg, "-d", b.db, "-q", "-v", "ON_ERROR_STOP=1", "-f", process.env.X + "/" + f], { stdio: "pipe", encoding: "utf8" });
const foto = (b) => sql(b, `select md5(string_agg(x, E'\\n' order by x)) from (select pg_get_functiondef(p.oid) || coalesce(p.proacl::text, '') x from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public','pts_hml','estudio_joana','joana_memoria','prova_eventos') and p.prokind = 'f'
  union all select t.tgrelid::regclass || pg_get_triggerdef(t.oid) || t.tgenabled::text from pg_trigger t where not tgisinternal union all select c.oid::regclass || c.relkind::text || coalesce(c.relacl::text, '') from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname in ('public','pts_hml','estudio_joana','joana_memoria') and c.relkind in ('r','v') union all select chave || valor from joana_memoria.config) z`);
test("SQ-01 aditivo: nenhuma função, gatilho, tabela, permissão ou configuração existente muda; nasce desligado; a volta sem uso é idêntica", async () => {
  const a = await banco({ molde: "jn182", janela: null }), b = await banco({ ligado: false, janela: null }); assert.equal(sql(b, "select valor from joana_memoria.config where chave = 'encaminhar'"), "false"); assert.notEqual(foto(a), foto(b)); arquivo(b, "joana_integral_v1_8_3_encaminhar_volta.sql"); assert.equal(foto(a), foto(b));
  arquivo(b, "joana_integral_v1_8_3_encaminhar.sql"); assert.throws(() => arquivo(b, "joana_integral_v1_8_3_encaminhar.sql"), /PARAR: v1.8.3 já instalada/);
});
test("SQ-02 volta depois do uso: a porta sai, a trilha e o que está na Central ficam, e a função v1.8.3 segue respondendo sem prometer", async () => {
  const b = await banco(), p = pedido(b); await conversar(b, p, PEDIDO); const antes = sql(b, "select count(*) from pts_hml.ordens"); arquivo(b, "joana_integral_v1_8_3_encaminhar_volta.sql"); assert.equal(sql(b, "select count(*) from joana_memoria.intencoes"), "1"); assert.equal(sql(b, "select count(*) from pts_hml.ordens"), antes);
  const x = await conversar(b, pedido(b), PEDIDO, modelo("Encaminhei ao D1.")); assert.equal(x.r.feito, true); assert.match(x.resposta, /encaminhamento NÃO confirmado: o registro de encaminhamentos não respondeu/); assert.doesNotMatch(x.resposta, /Encaminhei/);
});
test("SQ-03 permissões: só service_role executa a porta; anon e authenticated não leem as tabelas; a trilha não se reescreve", async () => {
  const b = await banco(), p = pedido(b); await conversar(b, p, PEDIDO); for (const r of ["anon", "authenticated"]) { assert.throws(() => sql(b, `set role ${r}; select public.joana_encaminhar('retomaveis', '{}')`), /permission denied/); assert.throws(() => sql(b, `set role ${r}; select * from joana_memoria.intencoes`), /permission denied/); }
  assert.equal(js(b, "select public.joana_encaminhar('retomaveis', '{}')").status, 403); for (const q of ["delete from joana_memoria.intencoes", "update joana_memoria.intencoes set tarefa = 'TSK-20261225-ZZZZZZ'", "update joana_memoria.intencoes set estado = 'aguardando'", "update joana_memoria.intencao_passos set passo = 'x'"]) assert.throws(() => b.run(q), /não se apaga|não mudam|só inserção/);
});
test("SQ-04 tudo ou nada: falha ao criar a tarefa ou ao ligar ao pedido não deixa tarefa, reserva nem intenção", async () => {
  const b = await banco(), p = pedido(b), e = (await import("./apoio183.mjs")), s = escrever(b, p, PEDIDO), r = rpcDe(b), reg = () => r("joana_encaminhar", { op: "registrar", p: { protocolo: p, seq: s, titulo: "Filtro por data", objetivo: "Filtro por data na tela", autorizacao: aut(b, s) } });
  b.run("alter function public.estudio_joana(text, jsonb) rename to ej_real; create function public.estudio_joana(op text, p jsonb) returns jsonb language sql as $$ select case when op = 'vincular' then '{\"status\":409,\"erro\":\"lab\"}'::jsonb else public.ej_real(op, p) end $$"); await assert.rejects(reg(), /RECUSA_ENCAMINHAR: lab/);
  const c = conta(b, p); assert.deepEqual([c.tsk, c.vinculos, c.intencoes, sql(b, "select count(*) from estudio_joana.reservas_encaminhamento")], [0, 0, 0, "0"]);
});
// ---- diagnóstico: por que a automação antiga (eventos v0.2 → ChatGPT) não desperta desde 21/12
test("DG-01 com a nativa ligada, a mensagem atendida por ela NÃO sai no evento do ChatGPT (exclusão da v1.1); devolvida ou com a nativa desligada, sai uma vez", async () => {
  const b = await banco(), ev = () => js(b, "select public.prova_eventos('emitir_estudio', '{}')").envios.length; b.run(`insert into prova_eventos.assinaturas (id, user_id, nome, argumentos, url, host, segredo, refresh_before, verificada_em) values ('sub_lab', '00000000-0000-4000-a000-00000000d0a1', 'solutions.estudio.mensagem', '{}', 'https://exemplo.invalid', 'exemplo.invalid', 'x', now() + interval '1 day', now())`);
  const p = pedido(b), s = escrever(b, p, "Como está o painel?"), r = [ev()]; await atender({ protocolo: p, seq: s }, dep(b, modelo("Está no ar."))); r.push(ev());
  const s2 = escrever(b, p, "E a agenda?"); r.push(ev()); b.run(`update joana_memoria.chamadas set devolvida_em = now() where seq_origem = ${s2}`); r.push(ev(), ev());
  b.run("update joana_memoria.config set valor = 'false' where chave = 'ligada'"); escrever(b, p, "E o login?"); r.push(ev(), ev()); console.log("DG-01 " + JSON.stringify({ chegou: r[0], respondida: r[1], segunda: r[2], devolvida: r[3], repetida: r[4], nativa_desligada: r[5], repetida2: r[6] })); assert.deepEqual(r, [0, 0, 0, 1, 0, 1, 0]);
});
test("DG-02 um consumidor por mensagem: a v1.8.3 não cria gatilho, agenda nem assinatura; cada mensagem gera uma chamada", async () => {
  const b = await banco(), a = await banco({ molde: "jn182", janela: null }), q = "select (select count(*) from pg_trigger where not tgisinternal and tgrelid::regclass::text not like 'joana_memoria.intenc%') || '/' || (select count(*) from cron.job) || '/' || (select count(*) from prova_eventos.assinaturas)"; assert.equal(sql(b, q), sql(a, q)); const p = pedido(b); escrever(b, p, PEDIDO); assert.equal(sql(b, `select count(*) from joana_memoria.chamadas where protocolo = '${p}'`), "1");
});
// ---- r6: a gramática da autorização é a mesma na função e no banco
test("SQ-05 paridade: comando e confirmação dão o mesmo resultado na função e no banco, nas frases do contrato e nas 393 do D3 e do D1", async () => {
  const L = (process.env.FUNCAO || new URL("../funcao/", import.meta.url).href) + "intencao.mjs", { temComando, confirmacao } = await import(L), R = await import("./frases-r6.mjs"), F = await import("./frases-r4.mjs"), G = await import("./frases-d3.mjs");
  const l = [...Object.values(R).flat(), ...["DEV", "N1", "N2", "N3"].flatMap((k) => [...F[k].veto, ...F[k].acao]), ...Object.values(G.VETO).flat(), ...Object.values(G.ACAO).flat(), ...G.VETO2, ...G.VETO3, ...G.ACAO2, ...G.ACAO3], todas = [...l, ...l.map((t) => "Encaminhe ao D1: " + t), "Sim".normalize("NFD"), "Encaminhe ao D1: correção".normalize("NFD")];
  const b = await banco({ ligado: false, janela: null }), r = js(b, `select jsonb_agg(jsonb_build_array(joana_memoria._enc_comando(t), joana_memoria._enc_confirma(t)) order by n) from jsonb_array_elements_text($j$${JSON.stringify(todas)}$j$::jsonb) with ordinality x(t, n)`);
  assert.deepEqual(todas.filter((t, i) => temComando(t) !== r[i][0] || confirmacao(t) !== r[i][1]), []); console.log(`SQ-05 ${todas.length} frases; comandos ${r.filter((x) => x[0]).length}, confirmações ${r.filter((x) => x[1]).length}`);
});
