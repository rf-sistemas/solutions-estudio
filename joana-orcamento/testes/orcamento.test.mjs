import { test } from "node:test"; import assert from "node:assert/strict"; import { execFileSync } from "node:child_process";
import { L, sql, js, escrever, modelo, atender, dep, rpcDe, banco, gastar, passar, recuperar, recuperarSolto, chamados, entregar, ch, sit, avisos, respostas, cuida, chatgpt, DIA } from "./apoio.mjs";
const [cmd, ...arg] = process.env.PSQL.split(" "), LD = process.env.LD;
const arq = (b, f) => { try { execFileSync(cmd, [...arg, "-d", b.db, "-q", "-v", "ON_ERROR_STOP=1", "-f", `${LD}/osql/${f}.sql`], { stdio: "pipe" }); return "ok"; } catch (e) { return String(e.stderr); } };
const Q = "Qual é o andamento da tela de demandas?", CMD = L.PEDIDO, R = "Está em desenvolvimento, sem pendência.";
const esperando = async (b, p, texto = Q) => { const s = escrever(b, p, texto), m = modelo(R); const [r] = await entregar(b, m); assert.equal(r.motivo, "aguardando_orcamento"); assert.equal(m.vistos.length, 0, "modelo chamado sem saldo"); return s; };

test("OR-01 ANTES (como está hoje, caso 589): o bloqueio do dia vira devolução definitiva e a virada do dia não traz a mensagem de volta", async () => {
  const b = await banco("orc_antes"), p = L.pedido(b); gastar(b); const s = escrever(b, p, Q), m = modelo(R); let r = await entregar(b, m); assert.equal(r[0].motivo, "teto diário");
  for (let i = 0; i < 2; i++) { passar(b, "25 seconds"); recuperar(b); r = await entregar(b, m); }
  const c = ch(b, p, s); assert.equal(c.tentativas, 3); assert.ok(c.devolvida_em); assert.equal(c.concluida_em, null); assert.equal(c.motivo, "teto diário"); assert.equal(sql(b, `select final from joana_memoria.rascunhos where seq_origem = ${s}`), "f");
  passar(b, DIA); assert.equal(sql(b, "select joana_memoria._gasto_hoje()::float"), "0"); recuperar(b); assert.deepEqual(chamados(b), []); assert.deepEqual(respostas(b, p), []); });

test("OR-02 sem saldo: espera explícita, aviso verdadeiro único no fio, sem modelo e sem gastar tentativa; recebida não é respondida", async () => {
  const b = await banco(), p = L.pedido(b), antes = sql(b, `select estudio_joana._situacao('${p}')`); gastar(b); const s = await esperando(b, p);
  for (let i = 0; i < 6; i++) { passar(b, "3 minutes"); recuperar(b); } assert.deepEqual(chamados(b), []);
  const x = sit(b, p, s); assert.equal(x.estado, "aguardando_orcamento"); assert.equal(x.respondida, false); assert.equal(x.tentativas_tecnicas, 1); assert.equal(x.esperas, 1);
  const a = avisos(b, p); assert.equal(a.length, 1); assert.match(a[0].texto, /AINDA NÃO foi respondida.*00h00 de \d\d\/\d\d \(Bahia\).*Não precisa reenviar/); assert.equal(a[0].autor, "servidor"); assert.equal(a[0].msg, s);
  sql(b, `update estudio_joana.recebimento set confirmado_em = clock_timestamp() where evento = ${s}`); const y = sit(b, p, s); assert.ok(y.recebida_tecnicamente_em); assert.equal(y.respondida, false); assert.equal(y.estado, "aguardando_orcamento");
  assert.equal(antes, "recebido"); assert.equal(sql(b, `select estudio_joana._situacao('${p}')`), "aguardando_joana", "o aviso não pode virar 'em execução'");
  assert.equal(cuida(b, p, s), false, "o caminho do ChatGPT continua podendo responder"); assert.deepEqual(respostas(b, p), []);
  assert.equal((await atender({ protocolo: p, seq: s }, dep(b, modelo(R)))).motivo, "aguardando_orcamento", "chamada atrasada não fura a espera"); });

test("OR-03 virada do dia: volta UMA vez, responde na mesma mensagem e não repete", async () => {
  const b = await banco(), p = L.pedido(b); gastar(b); const s = await esperando(b, p); passar(b, DIA); assert.equal((await atender({ protocolo: p, seq: s }, dep(b, modelo(R)))).motivo, "aguardando_orcamento", "com saldo de novo, só a recuperação (que confere veto e fila) tira da espera"); const r = recuperar(b); assert.deepEqual(r.orcamento, { esperando: 0, retomadas: 1, encerradas: 0 });
  assert.equal(cuida(b, p, s), true); const m = modelo(R), [x] = await entregar(b, m); assert.equal(x.feito, true); assert.equal(m.vistos.length, 1); assert.deepEqual(respostas(b, p).map((z) => z.a), [s]);
  const y = sit(b, p, s); assert.equal(y.estado, "respondida"); assert.equal(y.respondida, true); assert.equal(y.esperando_desde, null);
  for (let i = 0; i < 3; i++) { passar(b, "3 minutes"); recuperar(b); } assert.deepEqual(chamados(b), []); assert.equal(respostas(b, p).length, 1); assert.equal(avisos(b, p).length, 1); });

test("OR-04 o dia é o da Bahia: gasto às 23:59:59 de ontem não conta, às 00:00:00 de hoje conta; teto maior autorizado pelo titular também libera", async () => {
  const b = await banco(), meia = "(date_trunc('day', clock_timestamp() at time zone 'America/Bahia') at time zone 'America/Bahia')"; gastar(b, 0.1, meia + " - interval '1 second'"); assert.equal(sql(b, "select joana_memoria._orc_sem_saldo()"), "f");
  gastar(b, 0.1, meia); assert.equal(sql(b, "select joana_memoria._orc_sem_saldo()"), "t"); const p = L.pedido(b); await esperando(b, p); recuperar(b); assert.deepEqual(chamados(b), []);
  sql(b, "update joana_memoria.config set valor = '0.2' where chave = 'teto_dia_usd'"); recuperar(b); assert.equal(chamados(b).length, 1);
  sql(b, "update joana_memoria.config set valor = 'null' where chave = 'teto_dia_usd'"); assert.equal(sql(b, "select joana_memoria._orc_sem_saldo()"), "t", "teto ilegível fecha"); });

test("OR-05 o saldo acaba entre a trava e o núcleo, ou numa nova tentativa técnica: vira espera e a tentativa técnica é devolvida", async () => {
  const b = await banco(), p = L.pedido(b), s = escrever(b, p, Q), m = modelo({ cai: true }); await entregar(b, m); assert.equal(ch(b, p, s).tentativas, 1); passar(b, "25 seconds"); recuperar(b); assert.equal(ch(b, p, s).tentativas, 2);
  const base = rpcDe(b), rpc = async (f, a) => { const r = await base(f, a); if (f === "joana_integral_trava" && a.op === "reservar") gastar(b); return r; }, n = modelo(R), [r] = await entregar(b, n, { rpc }); assert.equal(r.motivo, "teto diário"); assert.equal(n.vistos.length, 0);
  const c = ch(b, p, s); assert.ok(c.orc_desde); assert.equal(c.devolvida_em, null); assert.equal(c.tentativas, 1); assert.equal(avisos(b, p).length, 1); passar(b, DIA); recuperar(b); const [z] = await entregar(b, modelo(R)); assert.equal(z.feito, true); });

test("OR-06 concorrência: três esperando e duas agendas juntas = uma chamada; a mesma chamada entregue duas vezes = um modelo e uma resposta", async () => {
  const b = await banco(), ps = [1, 2, 3].map(() => L.pedido(b)); gastar(b); const ss = []; for (const p of ps) ss.push(await esperando(b, p)); passar(b, DIA);
  await Promise.all([recuperarSolto(b), recuperarSolto(b), recuperarSolto(b)]); const c = chamados(b); assert.equal(c.length, 1); assert.equal(c[0].seq, ss[0], "a mais antiga primeiro entre conversas");
  recuperar(b); assert.deepEqual(chamados(b), [], "com uma em curso, a próxima espera (teto)"); const m = modelo(R), r = await Promise.all([atender(c[0], dep(b, m)), atender(c[0], dep(b, m))]); assert.equal(r.filter((x) => x.feito).length, 1); assert.equal(m.vistos.length, 1); assert.equal(respostas(b, ps[0]).length, 1);
  for (const i of [1, 2]) { recuperar(b); const [x] = await entregar(b, modelo(R)); assert.equal(x.feito, true); assert.deepEqual(respostas(b, ps[i]).map((z) => z.a), [ss[i]]); } });

test("OR-07 veto que também esperou: o 'não encaminhe' é lido primeiro e o pedido antigo NÃO volta; sem veto, o pedido volta e sai uma tarefa só", async () => {
  for (const [depois, veta] of [["Não encaminhe esse pedido ao D1.", true], ["Obrigado, Joana!", false]]) {
    const b = await banco("orc", { encaminhar: true }), p = L.pedido(b); gastar(b); const s1 = await esperando(b, p, CMD), s2 = await esperando(b, p, depois); passar(b, DIA); recuperar(b);
    let c = chamados(b); assert.deepEqual(c.map((x) => x.seq), [s2]); await atender(c[0], dep(b, modelo("Certo."))); passar(b, "2 minutes"); recuperar(b); c = chamados(b);
    if (veta) { assert.deepEqual(c, []); assert.equal(sit(b, p, s1).estado, "nao_retomada"); assert.equal(sit(b, p, s1).respondida, false); assert.deepEqual(avisos(b, p).map((x) => x.tipo), ["espera", "espera", "veto"]); assert.equal(L.conta(b, p).tsk, 0);
      assert.equal((await atender({ protocolo: p, seq: s1 }, dep(b, modelo(L.CHAMA, L.OK)))).motivo, "nao_retomada"); assert.equal(L.conta(b, p).intencoes, 0); assert.equal(cuida(b, p, s1), true, "vetado não é repassado ao ChatGPT"); }
    else { assert.deepEqual(c.map((x) => x.seq), [s1]); await atender(c[0], dep(b, modelo(L.CHAMA, L.OK))); await atender(c[0], dep(b, modelo(L.CHAMA, L.OK))); assert.equal(L.conta(b, p).tsk, 1); assert.equal(respostas(b, p).length, 2); } } });

test("OR-08 pedido de ação com mensagem posterior que a nativa não leu (respondida pelo ChatGPT) não volta; pergunta comum volta", async () => {
  for (const [texto, volta] of [[CMD, false], [Q, true]]) { const b = await banco("orc", { encaminhar: true }), p = L.pedido(b); gastar(b); const s1 = await esperando(b, p, texto), s2 = await esperando(b, p, "Pensando melhor, deixa para lá."); chatgpt(b, p, s2); passar(b, DIA); recuperar(b);
    assert.deepEqual(chamados(b).map((x) => x.seq), volta ? [s1] : []); if (!volta) { assert.equal(sit(b, p, s1).estado, "nao_retomada"); assert.equal(avisos(b, p).at(-1).tipo, "nao_lida"); } } });

test("OR-09 queda depois da retomada: a função some ou o modelo cai; a recuperação técnica assume, com prazo contado da retomada", async () => {
  const b = await banco(), p = L.pedido(b); gastar(b); const s = await esperando(b, p); passar(b, DIA); recuperar(b); const [c] = chamados(b);
  await rpcDe(b)("joana_integral_trava", { op: "reservar", p: { ...c, segredo: "5e".repeat(32) } }); passar(b, "95 seconds"); let r = recuperar(b); assert.equal(r.rechamadas, 1); assert.equal(r.devolvidas, 0);   // sumiu com a trava na mão
  const [x] = await entregar(b, modelo({ cai: true })); assert.equal(x.feito, false); assert.equal(ch(b, p, s).devolvida_em, null); passar(b, "21 seconds"); r = recuperar(b); assert.equal(r.rechamadas, 1); const [y] = await entregar(b, modelo(R)); assert.equal(y.feito, true); assert.equal(respostas(b, p).length, 1); });

test("OR-10 resposta pelo ChatGPT durante a espera encerra sem segunda resposta; reservada ou lida há pouco, a nativa aguarda", async () => {
  const b = await banco(), p = L.pedido(b); gastar(b); const s = await esperando(b, p); passar(b, DIA); sql(b, `update estudio_joana.recebimento set confirmado_em = clock_timestamp() where evento = ${s}`); recuperar(b); assert.deepEqual(chamados(b), []);
  passar(b, "31 minutes"); sql(b, `update estudio_joana.recebimento set reservado_por = 'gpt', reservado_ate = clock_timestamp() + interval '5 minutes' where evento = ${s}`); recuperar(b); assert.deepEqual(chamados(b), []);
  passar(b, "6 minutes"); recuperar(b); const [c] = chamados(b); assert.equal(c?.seq, s, "lida e não respondida: volta"); chatgpt(b, p, s); const m = modelo(R); assert.equal((await atender(c, dep(b, m))).motivo, "ja_respondida"); assert.equal(m.vistos.length, 0); assert.equal(respostas(b, p).length, 1);
  const q = L.pedido(b); gastar(b); const t = await esperando(b, q); chatgpt(b, q, t); recuperar(b); assert.ok(ch(b, q, t).concluida_em); assert.equal(sit(b, q, t).estado, "respondida"); assert.equal(respostas(b, q).length, 1); });

test("OR-11 fins da espera: 48 h, teto total e função desligada saem com motivo; os dois primeiros avisam no fio", async () => {
  const b = await banco(); const p = L.pedido(b); gastar(b); const s = await esperando(b, p); passar(b, "49 hours"); recuperar(b); assert.deepEqual(chamados(b), []); assert.match(ch(b, p, s).motivo, /48 h/); assert.equal(sit(b, p, s).estado, "devolvida"); assert.equal(avisos(b, p).at(-1).tipo, "venceu");
  const q = L.pedido(b); gastar(b); const t = await esperando(b, q); sql(b, "update joana_memoria.config set valor = '0.1' where chave = 'teto_total_usd'"); recuperar(b); assert.match(ch(b, q, t).motivo, /teto total/); assert.equal(avisos(b, q).at(-1).tipo, "total");
  const u = L.pedido(b), v = escrever(b, u, Q); const [r] = await entregar(b, modelo(R)); assert.equal(r.motivo, "teto_total"); assert.ok(ch(b, u, v).devolvida_em); assert.deepEqual(avisos(b, u).map((x) => x.tipo), ["total"]);
  sql(b, "update joana_memoria.config set valor = '5' where chave = 'teto_total_usd'"); const w = L.pedido(b), k = await esperando(b, w); sql(b, "update joana_memoria.config set valor = 'false' where chave = 'ligada'"); recuperar(b); assert.match(ch(b, w, k).motivo, /desligada/); });

test("OR-12 instalar não mexe em linha nem configuração (a 589 fica devolvida); base diferente e segunda vez param; a volta devolve as 4 funções byte a byte", async () => {
  const b = await banco("orc_antes"), p = L.pedido(b); gastar(b); const s = escrever(b, p, Q); chamados(b); sql(b, `update joana_memoria.chamadas set tentativas = 3, devolvida_em = clock_timestamp(), motivo = 'teto diário' where seq_origem = ${s}`);
  const foto = () => sql(b, "select md5(string_agg(n.nspname || p.proname || pg_get_functiondef(p.oid) || coalesce(p.proacl::text, ''), '|' order by p.oid::regprocedure::text)) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where p.prokind = 'f' and n.nspname in ('public', 'joana_memoria', 'estudio_joana')"), cfg = () => sql(b, "select md5(string_agg(c::text, '|' order by chave)) from joana_memoria.config c"), lin = () => { const { orc_desde, orc_primeira, orc_esperas, orc_retomada_em, orc_encerrada_em, ...r } = ch(b, p, s); return r; };
  const f0 = foto(), c0 = cfg(), l0 = lin(); assert.equal(arq(b, "instalar"), "ok"); assert.notEqual(foto(), f0); assert.equal(cfg(), c0); assert.deepEqual(lin(), l0); passar(b, DIA); recuperar(b); assert.deepEqual(chamados(b), []); assert.ok(ch(b, p, s).devolvida_em);
  assert.match(arq(b, "instalar"), /já está instalado/); assert.equal(arq(b, "volta"), "ok"); assert.equal(foto(), f0); assert.equal(cfg(), c0); assert.match(arq(b, "volta"), /não está instalado/);
  sql(b, "create or replace function joana_memoria._integral_cuida(p_protocolo text, p_seq bigint) returns boolean language sql as 'select true'"); const f1 = foto(); assert.match(arq(b, "instalar"), /não é a base esperada/); assert.equal(foto(), f1); assert.equal(sql(b, "select to_regclass('joana_memoria.orc_base') is null"), "t"); });

test("OR-13 porta fechada: anônimo e login comum não executam nem leem nada do pacote; sem segredo, a trava recusa", async () => {
  const b = await banco(); assert.equal(sql(b, "select count(*) from pg_proc p, unnest(array['anon', 'authenticated']) r where p.pronamespace = 'joana_memoria'::regnamespace and (p.proname like '\\_orc%' or p.proname = 'situacao_mensagem') and has_function_privilege(r, p.oid, 'execute')"), "0");
  assert.equal(sql(b, "select has_table_privilege('authenticated', 'joana_memoria.orc_base', 'select') or has_table_privilege('anon', 'joana_memoria.orc_base', 'select')"), "f"); const p = L.pedido(b), s = escrever(b, p, Q); assert.equal((await rpcDe(b)("joana_integral_trava", { op: "reservar", p: { protocolo: p, seq: s, segredo: "x" } })).status, 403); });

export const ACAO = ["Sua missão é entregar as partes em laboratório.", "Esta é a sua missão: 1) corrigir a tela; 2) auditar.", "Pode seguir", "Pode fazer", "Aprovo", "Abra a janela do D1", "Pode seguir.", "Siga com a etapa 2", "Vamos em frente", "Ok", "Faça a correção da tela", "Quero a tela pronta hoje", "Qual o andamento? Pode seguir.", "Como combinado, abra a janela do D1"];
test("OR-14 C-1: missão, 'Pode seguir', 'Pode fazer', 'Aprovo', 'Abra a janela do D1' e afins não voltam se há mensagem posterior que a nativa não leu; sem mensagem posterior, voltam", async () => {
  for (const texto of ACAO) { const b = await banco("orc", { encaminhar: true }), p = L.pedido(b); gastar(b); const s1 = await esperando(b, p, texto), s2 = await esperando(b, p, "Desisti, não quero mais isso."); chatgpt(b, p, s2, "Entendido."); passar(b, DIA); recuperar(b);
    assert.deepEqual(chamados(b), [], texto); assert.equal(sit(b, p, s1).estado, "nao_retomada", texto); assert.equal(avisos(b, p).at(-1).tipo, "nao_lida", texto); assert.equal(L.conta(b, p).tsk, 0);
    assert.equal((await atender({ protocolo: p, seq: s1 }, dep(b, modelo(L.CHAMA, L.OK)))).motivo, "nao_retomada"); }
  for (const texto of [ACAO[0], "Aprovo"]) { const b = await banco("orc", { encaminhar: true }), p = L.pedido(b); gastar(b); const s = await esperando(b, p, texto); passar(b, DIA); recuperar(b); assert.deepEqual(chamados(b).map((x) => x.seq), [s], texto); } });

test("OR-15 o que conta como inofensivo: pergunta simples e cumprimento; ordem, confirmação, frase dupla, vazio e pergunta com verbo de ação não", async () => {
  const b = await banco(), e = (t) => sql(b, `select joana_memoria._orc_inofensiva($q$${t}$q$)`) === "t";
  for (const t of [Q, "Joana, quanto falta para a tela ficar pronta?", "Bom dia! Quem está com a tarefa da tela?", "O que o D3 disse da tela?", "Obrigado, Joana!", "Oi"]) assert.equal(e(t), true, t);
  for (const t of [...ACAO, CMD, "", "Sim", "Quando puder abra a janela do D1?", "Como fica se você encaminhar ao D1?", "Quando você pode seguir?", "Qual é a missão?", "Você viu a tela?", "Qual o andamento?\nAprovo"]) assert.equal(e(t), false, t);
  assert.equal(sql(b, "select joana_memoria._orc_inofensiva(null)"), "f"); });
