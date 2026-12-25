// CN-2 (D4): mensagem confirmada e não respondida é lembrada, sem duplicidade. Rodar: rodar.sh. Peças reais e simuladas: ../../integracao-comunicacao-d4/testes/lab.mjs.
import { test, after } from "node:test"; import assert from "node:assert/strict"; import { readFileSync } from "node:fs";
import { novo, item, D, DEV, EV, J, subirEdge, descerEdge } from "../../integracao-comunicacao-d4/testes/lab.mjs";
const PARTES = +(process.env.PARTES ?? 1), PARTE = +(process.env.PARTE ?? 0); let n = 0;
await subirEdge(); after(descerEdge);
// o relógio do laboratório do pacote não move a hora da confirmação dos avisos (nada dependia dela); aqui ela anda junto com o resto
const relogio = (l) => { const p = l.passarEventos; l.passarEventos = async (min) => { await p(min); await l.s(`set session_replication_role = replica; update prova_eventos.envios set confirmado_em = confirmado_em - interval '${min} minutes' where confirmado_em is not null`); }; };
const caso = (nome, f, opc) => n++ % PARTES === PARTE && test(nome, async () => { const l = await novo(opc); relogio(l); try { await f(l); assert.equal(await l.erros(), "", "erro engolido no canal"); } finally { await l.encerrar(); } });
const avisos = (l, seq) => l.recebidos.filter((x) => x.nome === EV && x.data.seq === seq);
const confirmar = async (l, a) => { const r = await l.eventos("estudio_confirmar", { eventId: a.id }); assert.ok(!r.erro, J(r)); };
const estados = async (l) => JSON.parse(await l.s("select public.prova_eventos_canal('situacao')")).por_estado;
const semRepetir = (l) => { const ids = l.recebidos.filter((x) => x.status === 202).map((x) => x.id); assert.equal(new Set(ids).size, ids.length, "o mesmo aviso entregue duas vezes"); };
const notas = async (l, c, re) => (await l.avisos(c.prot)).filter((t) => re.test(t)).length;

caso("LC-01 confirmada e não respondida: um lembrete depois de 10 min, uma vez só; respondida por ele, para, e fica uma resposta", async (l) => {
  await l.inscrever("a"); const c = await l.pedir("Qual é o prazo?"); await l.ciclo(); await confirmar(l, avisos(l, c.seq)[0]); await l.correr(8, 2); assert.equal(avisos(l, c.seq).length, 1, "antes da hora"); assert.deepEqual(await estados(l), { confirmada_sem_resposta: 1 });
  await l.correr(6, 2); for (let i = 0; i < 4; i++) await l.ciclo(); assert.equal(avisos(l, c.seq).length, 2); semRepetir(l); assert.equal(new Set(avisos(l, c.seq).map((x) => [x.data.protocolo, x.data.seq, x.data.tipo].join())).size, 1, "é a mesma mensagem");
  const r = await l.atender(avisos(l, c.seq)[1], "Sexta."); assert.deepEqual(r.respondidas, [c.seq]); await l.correr(1800, 60); assert.equal(l.recebidos.length, 2); assert.deepEqual(await l.respostas(c.prot), [["Sexta.", c.seq]]); });
caso("LC-02 confirma todos e nunca responde: no máximo 4 lembretes (10 min, 30 min, 4 h, 24 h); depois para e a situação acusa", async (l) => {
  await l.inscrever("a"); const c = await l.pedir(), q = []; await l.ciclo(); await confirmar(l, avisos(l, c.seq)[0]);
  for (const min of [10, 30, 240, 1440]) { await l.passarEventos(min - 2); await l.inscrever("a"); await l.ciclo(); q.push(avisos(l, c.seq).length); await l.correr(4, 2); q.push(avisos(l, c.seq).length); await confirmar(l, avisos(l, c.seq).at(-1)); }
  assert.deepEqual(q, [1, 2, 2, 3, 3, 4, 4, 5]); semRepetir(l); for (let i = 0; i < 3; i++) { await l.passarEventos(1440); await l.inscrever("a"); await l.ciclo(); } assert.equal(avisos(l, c.seq).length, 5); assert.deepEqual(await estados(l), { lembretes_esgotados: 1 }); });
caso("LC-03 a espera conta da confirmação, e não da entrega; confirmar de novo não a empurra", async (l) => {
  await l.inscrever("a"); const c = await l.pedir(); await l.ciclo(); await l.passarEventos(8); await confirmar(l, avisos(l, c.seq)[0]); await l.correr(8, 2); assert.equal(avisos(l, c.seq).length, 1); await confirmar(l, avisos(l, c.seq)[0]); await l.correr(4, 2); assert.equal(avisos(l, c.seq).length, 2); });
caso("LC-04 confirmada, mas o registro da entrega se perdeu: o mesmo aviso não é entregue de novo; na hora certa sai um lembrete", async (l) => {
  await l.inscrever("a"); const c = await l.pedir(); await l.ciclo(); await confirmar(l, avisos(l, c.seq)[0]); await l.s("update prova_eventos.envios set entregue_em = null, status_http = null"); await l.correr(8, 2); assert.equal(avisos(l, c.seq).length, 1);
  await l.correr(6, 2); assert.equal(avisos(l, c.seq).length, 2); semRepetir(l); });
caso("LC-05 o caminho normal não muda: respondida e confirmada, ou tratada sem resposta e confirmada, não há lembrete", async (l) => {
  await l.inscrever("a"); const c = await l.pedir(), m = await l.mandar(c.prot, "Obrigado!"); await l.ciclo(); await l.atender(avisos(l, c.seq)[0], "Hoje."); assert.ok(!(await l.usar("estudio_tratar", { evento: m, motivo: "só agradecimento" })).erro);
  for (const x of [...l.recebidos]) await confirmar(l, x); await l.correr(300, 20); assert.equal(l.recebidos.length, 2); assert.deepEqual(await estados(l), {}); });
caso("LC-06 duas confirmadas na mesma conversa e uma respondida: só a outra é lembrada", async (l) => {
  await l.inscrever("a"); const c = await l.pedir("Primeira pergunta"), m = await l.mandar(c.prot, "Segunda"); await l.ciclo(); for (const x of [...l.recebidos]) await confirmar(l, x); await l.atender(avisos(l, m)[0], "À segunda."); await l.correr(20);
  assert.deepEqual([avisos(l, c.seq).length, avisos(l, m).length], [2, 1]); assert.deepEqual(await l.pend(c.prot), [c.seq]); });
caso("LC-07 na hora do lembrete o ChatGPT está fora e volta com endereço novo: o lembrete chega uma vez", async (l) => {
  const a = await l.inscrever("a"), c = await l.pedir(); await l.ciclo(); await confirmar(l, avisos(l, c.seq)[0]); l.status = 503; await l.correr(14, 2); const falhas = avisos(l, c.seq).filter((x) => x.status === 503); assert.ok(falhas.length >= 1); assert.equal(new Set(falhas.map((x) => x.id)).size, 1, "as tentativas são do mesmo lembrete");
  await l.vencer(a); l.status = 202; await l.inscrever("b"); await l.correr(8, 2); assert.deepEqual(avisos(l, c.seq).filter((x) => x.status === 202).map((x) => x.onde), ["a", "b"]); semRepetir(l); });
caso("LC-08 dois ciclos no mesmo instante, na hora do lembrete: sai um só", async (l) => {
  await l.inscrever("a"); const c = await l.pedir(); await l.ciclo(); await confirmar(l, avisos(l, c.seq)[0]); await l.passarEventos(11); await Promise.all([1, 2, 3, 4].map(() => l.s("begin; select public.prova_eventos_ciclo(); select pg_sleep(0.3); commit;"))); await l.borda(); await l.ciclo();
  assert.equal(avisos(l, c.seq).length, 2); assert.equal(await l.s(`select count(*) from prova_eventos.canal_avisos where evento = ${c.seq}`), "2"); });
caso("LC-09 confirmada e em atendimento pela caixa: a reserva segura o lembrete; vencida, ele sai", async (l) => {
  await l.inscrever("a"); const c = await l.pedir(); await l.ciclo(); await confirmar(l, avisos(l, c.seq)[0]); assert.ok((await l.usar("estudio_recebimento", { limite: 50 })).itens.some((i) => i.evento === c.seq)); await l.s(`update estudio_joana.recebimento set reservado_ate = clock_timestamp() + interval '25 minutes' where evento = ${c.seq}`);
  await l.correr(20); assert.equal(avisos(l, c.seq).length, 1); await l.correr(10); assert.equal(avisos(l, c.seq).length, 2); });
caso("LC-10 o caso do D3: a mensagem confirmada prendia o aviso da coordenação; o lembrete traz a resposta e o aviso sai uma vez", async (l) => {
  await l.inscrever("a"); const c = await l.partida([item(1)]), m = await l.mandar(c.prot, "Pergunta"); await l.ciclo(); await confirmar(l, avisos(l, m)[0]); await l.d1(c); await l.rodar(); assert.equal(await notas(l, c, /D1 entregou/), 0); await l.correr(15); assert.equal(avisos(l, m).length, 2);
  await l.atender(avisos(l, m)[1], "Já entregou."); await l.rodar(); await l.rodar(); assert.equal(await notas(l, c, /D1 entregou/), 1); });
caso("LC-11 correção pedida pelo Renato na comparação visual, confirmada: é lembrada; a conclusão do D3, confirmada, não vira lembrete de mensagem", async (l) => {
  await l.inscrever("a"); await l.inscrever("d", DEV); const c = await l.partida([item(1)]); await l.d1(c); await l.rodar();
  const v = Number(await l.s(`select estudio_joana._evento('${c.prot}', 'correcao_solicitada', 'servidor', 'c2', 'Correção pedida na comparação (DV-001): a cor não mudou', '{"decisao":"pedido_correcao"}', 'c2:lc11')->>'seq'`));
  await l.d3(c, "CORRIGIR"); await l.ciclo(); for (const x of [...l.recebidos]) await confirmar(l, x); await l.correr(20); assert.deepEqual(l.recebidos.filter((x) => x.nome === EV).map((x) => x.data.seq), [v, v]); semRepetir(l); });
caso("LC-12 instalar com mensagens já confirmadas e paradas: uma lembrança para cada, sem rajada; a volta no meio não perde nada e reinstalar não repete", async (l) => {
  const aplicar = (f) => l.s(readFileSync(f, "utf8")); await aplicar(process.env.CN2_VOLTA); await l.inscrever("a"); const c = await l.pedir("Uma pergunta"), m = await l.mandar(c.prot, "Outra"); await l.ciclo(); for (const x of [...l.recebidos]) await confirmar(l, x); await l.correr(300, 60); assert.equal(l.recebidos.length, 2, "sem o CN-2 ninguém lembra");
  await aplicar(process.env.CN2); for (let i = 0; i < 5; i++) await l.ciclo(); await l.correr(20); assert.deepEqual([avisos(l, c.seq).length, avisos(l, m).length], [2, 2]); semRepetir(l);
  const retrato = () => l.s("select md5(string_agg(x::text, '|' order by x::text)) from (select to_jsonb(e) x from estudio_joana.eventos e union all select to_jsonb(r) from estudio_joana.recebimento r union all select to_jsonb(v) from prova_eventos.envios v union all select to_jsonb(a) from prova_eventos.canal_avisos a) z");
  const antes = await retrato(); await aplicar(process.env.CN2_VOLTA); assert.equal(await retrato(), antes); await l.ciclo(); await aplicar(process.env.CN2); await l.ciclo(); assert.equal(l.recebidos.length, 4); await l.atender(avisos(l, m)[1], "À outra."); assert.deepEqual(await l.pend(c.prot), [c.seq]); });
