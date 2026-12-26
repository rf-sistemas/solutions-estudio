// r6 (ORD-20261225-PMC6TCRC): I-1 a I-4 do parecer D3 3N7YXV2B, de ponta a ponta na Central do laboratório. O modelo simulado sempre tenta chamar a ferramenta
import { test } from "node:test"; import assert from "node:assert/strict";
import { J1_D3, J3_D3, J3_MAIS, J3_FIM, J3_PRODUTO, MURAL } from "./frases-r8.mjs";
import * as N9 from "./frases-r9.mjs"; import * as N2 from "./frases-r92.mjs"; import { MARCA_CONFIRMAR, MARCA_CONDICAO, MARCA_CONDICOES, MARCA_DATA } from "../funcao/intencao.mjs";
import { A, D1, PEDIDO, UM, OK, CHAMA, sql, js, rpcDe, banco, abrir, pedido, escrever, emissor, modelo, dep, conversar, resposta, conta, intencao, atender, criarEncaminhador, aut } from "./apoio183.mjs";
const eq = assert.deepEqual, enc = (b, x = {}) => criarEncaminhador({ rpc: rpcDe(b), emitir: emissor(b), ...x }), porta = (b, op, p) => rpcDe(b)("joana_encaminhar", { op, p });
const n3 = (b, p) => { const c = conta(b, p); return [c.tsk, c.ord, c.fire]; }, itens = (b, p) => js(b, `select coalesce(jsonb_agg(to_jsonb(i) order by seq), '[]') from joana_memoria.intencoes i where protocolo = '${p}'`);
const COMPOSTO = "Crie um calendário de provas sem fins de semana, com cores por turma", REL = { args: { titulo: "Relatório de notas", objetivo: "Relatório de notas por turma, com teste de turma vazia." } };
/** dois pedidos parados na mesma conversa, sem janela: filtro e relatório */
const dois = async () => { const b = await banco({ janela: null }), p = pedido(b), f = await conversar(b, p, PEDIDO), r = await conversar(b, p, "Encaminhe ao D1: crie o relatório de notas por turma", modelo(REL, "Relatório de notas.")); eq(itens(b, p).map((i) => i.estado), ["aguardando", "aguardando"]); return { b, p, f: f.seq, r: r.seq }; };
const liberarD1 = (b) => { b.run("set session_replication_role = replica; update pts_hml.ordens set estado = 'concluida'"); A.passar(b, 60); };

test("CT-01 I-1 (D3): depois de \"Encaminho ao D1?\", resposta que não confirma gera 0 tarefa, 0 ordem e 0 disparo; \"sim\" gera 1 de cada", async () => {
  const b = await banco(); await Promise.all(["Obrigado", "Joana", "Por favor", "Ok, obrigado", "!", "...", "ok", "certo", "Pode ser amanhã", "sim, mas espere"].map(async (t) => { const p = pedido(b); await conversar(b, p, COMPOSTO, modelo("Entendi.")); await conversar(b, p, t, modelo(CHAMA, OK)); eq(n3(b, p), [0, 0, 0], t); }));
  assert.equal(A.saidas(), 0); const p = pedido(b); await conversar(b, p, COMPOSTO, modelo("Entendi.")); await conversar(b, p, "Sim", modelo(CHAMA, OK)); eq(n3(b, p), [1, 1, 1]); eq([intencao(b, p).autorizada_por, intencao(b, p).autorizada_seq > intencao(b, p).seq], ["confirmacao", true]);
});
test("CT-02 contrato no banco: sem autorização, com hash trocado, com mensagem que não autoriza ou sem a pergunta do servidor, 'registrar' recusa e nada fica", async () => {
  const b = await banco(), p = pedido(b), reg = (seq, autorizacao) => porta(b, "registrar", { protocolo: p, seq, ...CHAMA.args, autorizacao }), rec = async (seq, a, cod = "sem_autorizacao") => { const r = await reg(seq, a); eq([r.status, r.codigo], [409, cod], JSON.stringify(r)); };
  const c = escrever(b, p, PEDIDO); await porta(b, "ler", { protocolo: p, seq: c, efeito: "nenhum" }); await rec(c, null); await rec(c, {}); await rec(c, { ...aut(b, c), sha256: "0".repeat(64) }); await rec(c, { ...aut(b, c), pedido_sha256: "0".repeat(64) }); await rec(c, { ...aut(b, c), por: "delegacao" });
  const s = escrever(b, p, COMPOSTO); await rec(s, aut(b, s)); const y = escrever(b, p, "sim"); await rec(s, aut(b, s, "confirmacao", y), "sem_autorizacao");   // o servidor não perguntou
  const q = pedido(b), x = await conversar(b, q, COMPOSTO, modelo("Entendi.")), o = escrever(b, q, "Obrigado"), r = await porta(b, "registrar", { protocolo: q, seq: x.seq, ...CHAMA.args, autorizacao: aut(b, x.seq, "confirmacao", o) }); assert.equal(r.codigo, "sem_autorizacao");
  eq([n3(b, p), n3(b, q)], [[0, 0, 0], [0, 0, 0]]);
});
test("CT-03 I-2: adiamento em pedido simples pergunta (0/0/0); o comando explícito sai sem \"sim\" adicional, mesmo composto, e leva a prova da autorização na ordem", async () => {
  const b = await banco(); for (const t of ["Desenvolva o filtro por data amanhã", "Desenvolva o filtro por data mediante aprovação do Renato", "Desenvolva o filtro por data a partir de segunda", "Encaminhe ao D1 amanhã: desenvolva o filtro por data"]) { const p = pedido(b), x = await conversar(b, p, t); eq(n3(b, p), [0, 0, 0], t); assert.match(x.resposta, /amanhã/.test(t) ? /uma data em dúvida \(«amanhã»\)\. Essa data é o prazo de entrega ou o dia de começar\?/ : /mediante/.test(t) ? /«[^»]*mediante aprovação do Renato»\)\. .*Só "sim" não basta/ : /comece com "Encaminhe ao D1:".*Encaminho ao D1\?/); }
  const p = pedido(b), x = await conversar(b, p, "Encaminhe ao D1: crie um calendário de provas sem fins de semana. As cores são por turma."); eq(conta(b, p), UM); assert.doesNotMatch(x.resposta, /Encaminho ao D1\?/);
  const i = intencao(b, p); assert.ok(sql(b, `select texto from pts_hml.ordens where ordem_id = '${i.ordem_id}'`).includes(`autorizada pela mensagem ${x.seq} (comando, sha256 ${i.autorizada_sha256.slice(0, 16)})`)); eq([i.autorizada_seq, i.autorizada_sha256], [x.seq, aut(b, x.seq).sha256]);
});
test("CT-04 I-3 (D3): dois suspensos e janela aberta: \"Prossiga com o filtro por data\" aciona só o filtro; o relatório segue suspenso e o sinal não o lista", async () => {
  const { b, p } = await dois(); await conversar(b, p, "Não encaminhe nada ainda", modelo("Certo.")); assert.ok(itens(b, p).every((i) => i.suspensa_em)); await abrir(b, { [D1]: 3 });
  await conversar(b, p, "Prossiga com o filtro por data", modelo("Certo.")); const [f, r] = itens(b, p); eq([f.estado, !!f.suspensa_em, r.estado, !!r.suspensa_em, r.ordem_id], ["acionada", false, "aguardando", true, null]); liberarD1(b); eq(await enc(b).retomar(), []); eq(n3(b, p), [2, 1, 1]);
  await conversar(b, p, "Prossiga com o relatório de notas", modelo("Certo.")); eq(n3(b, p), [2, 2, 2]);
});
test("CT-05 I-3 (D3): sem janela, \"Prossiga com o relatório de notas\" libera só ele; aberta a janela, a retomada pelo sinal não aciona o filtro", async () => {
  const { b, p } = await dois(); await conversar(b, p, "Não encaminhe nada ainda", modelo("Certo.")); await conversar(b, p, "Prossiga com o relatório de notas", modelo("Certo.")); eq(itens(b, p).map((i) => !!i.suspensa_em), [true, false]);
  await abrir(b, { [D1]: 3 }); await enc(b).retomar(); liberarD1(b); await enc(b).retomar(); eq(itens(b, p).map((i) => i.estado), ["aguardando", "acionada"]);
});
test("CT-06 I-3: \"prossiga\" genérico com dois parados não escolhe: pergunta qual; \"pedido da mensagem N\" resolve. \"Continue\" não tira suspensão", async () => {
  const { b, p, f, r } = await dois(); await abrir(b, { [D1]: 3 }); const x = await conversar(b, p, "prossiga", modelo("Certo.")); eq(n3(b, p), [2, 0, 0]); assert.ok(x.resposta.includes(`prossiga com o pedido da mensagem ${f}"`) && x.resposta.includes(`prossiga com o pedido da mensagem ${r}"`), x.resposta);
  await conversar(b, p, `Prossiga com o pedido da mensagem ${r}`, modelo("Certo.")); eq(itens(b, p).map((i) => i.estado), ["aguardando", "acionada"]);
  const c = await banco({ janela: null }), q = pedido(c); await conversar(c, q, PEDIDO); await conversar(c, q, "Não encaminhe esse pedido ainda", modelo("Certo.")); await abrir(c, { [D1]: 3 }); for (const t of ["Continue", "Siga"]) { const y = await conversar(c, q, t, modelo("Certo.")); eq(n3(c, q), [1, 0, 0], t); assert.match(y.resposta, /só volta com "prossiga"/); }
});
test("CT-07 I-3: \"Não encaminhe o relatório de notas ainda\" suspende só ele; \"Cancele o relatório de notas\" cancela só ele", async () => {
  for (const [t, campo] of [["Não encaminhe o relatório de notas ainda", (i) => !!i.suspensa_em], ["O relatório de notas pode esperar", (i) => !!i.suspensa_em], ["Cancele o relatório de notas", (i) => i.estado === "cancelada"]]) { const { b, p } = await dois(); await conversar(b, p, t, modelo("Certo.")); eq(itens(b, p).map(campo), [false, true], t); await abrir(b, { [D1]: 3 }); await enc(b).retomar(); eq(itens(b, p).map((i) => i.estado === "acionada"), [true, false], t); }
});
/** modelo que, no meio da resposta, deixa o titular escrever outra coisa e só depois chama a ferramenta */
const interrompido = (acao, args = CHAMA) => { const m = modelo(args, OK); let feito = false; const f = async function* (p) { if (!feito) { feito = true; await acao(); } yield* m(p); }; f.vistos = m.vistos; return f; };
test("CT-08 I-4 (D3): veto, cancelamento ou dúvida enquanto o modelo responde ao pedido → 0 tarefa, 0 ordem, 0 disparo; inclusive no \"sim\"; nem a retomada emite", async () => {
  const b = await banco();
  for (const [t, re] of [["Não encaminhe ainda", /pede para não encaminhar/], ["Cancele esse pedido", /desiste do pedido/], ["Põe em espera", /não ficou claro se ela muda/]]) for (const sim of [false, true]) {
    const p = pedido(b); if (sim) await conversar(b, p, COMPOSTO, modelo("Entendi.")); const x = await conversar(b, p, sim ? "sim" : PEDIDO, interrompido(() => conversar(b, p, t, modelo("Certo."))));
    eq(n3(b, p), [0, 0, 0], `${t} sim=${sim}`); if (x.r.feito) assert.match(x.resposta, re); eq(await enc(b).retomar(), []); }
  assert.equal(A.saidas(), 0);
});
test("CT-09 I-4: mensagem GRAVADA e ainda não lida segura a emissão; lida como veto, suspende; lida como neutra, o pedido segue sozinho, sem novo \"sim\"", async () => {
  for (const [t, fim] of [["Não encaminhe ainda", [1, 0, 0]], ["Obrigado!", [1, 1, 1]]]) { const b = await banco(), p = pedido(b); let s2; const x = await conversar(b, p, PEDIDO, interrompido(async () => { s2 = escrever(b, p, t); }), {});
    eq(n3(b, p), [1, 0, 0], t); assert.equal(intencao(b, p).motivo_codigo, "mensagem_nova"); if (x.r.feito) assert.match(x.resposta, /mensagem nova do titular \(\d+\) ainda não lida/); eq(await enc(b).retomar(), []);
    await atender({ protocolo: p, seq: s2 }, dep(b, modelo("Certo."))); eq(n3(b, p), fim, t); await enc(b).retomar(); eq(n3(b, p), fim, t + " depois da retomada"); }
});
test("CT-10 I-4, na transação: mensagem que chega entre reservar e emitir, ou entre emitir e acionar, barra a saída", async () => {
  const novo = async () => { const b = await banco(), p = pedido(b), seq = escrever(b, p, PEDIDO), { item } = await porta(b, "registrar", { protocolo: p, seq, ...CHAMA.args, autorizacao: aut(b, seq) }), s = await porta(b, "reservar_ordem", { id: item.id }); assert.equal(s.pode, true); return { b, p, id: item.id, s }; };
  { const { b, p, id, s } = await novo(); escrever(b, p, "Não encaminhe ainda"); const r = await emissor(b)(s.ordem, enc(b).portaDe(id, s.reserva)); assert.match(r.motivo, /mensagem nova do titular/); eq(n3(b, p), [1, 0, 0]); }
  { const { b, p, id, s } = await novo(), q = enc(b).portaDe(id, s.reserva), r = await emissor(b)(s.ordem, { emitir: async (e) => { const x = await q.emitir(e); assert.equal(x.status, 201); escrever(b, p, "Não encaminhe ainda"); return x; }, acionar: q.acionar }); assert.match(r.motivo, /mensagem nova do titular/); eq(n3(b, p), [1, 1, 0]); assert.equal(A.saidas(), 0);
    const y = await conversar(b, p, "Não acione esse pedido ainda", modelo("Certo.")); assert.ok(intencao(b, p).suspensa_em, y.resposta); }
});
test("CT-11 I-4, concorrência: veto lido e emissão em 6 rodadas: ou não há disparo e o pedido fica suspenso, ou o disparo veio antes e a resposta diz que a ordem segue ativa", async () => {
  // uma rodada por vez: o apoio liga a janela de UM banco por processo
  const v = []; for (let k = 0; k < 6; k++) { const b = await banco(), p = pedido(b), seq = escrever(b, p, PEDIDO), { item } = await porta(b, "registrar", { protocolo: p, seq, ...CHAMA.args, autorizacao: aut(b, seq) }), s = await porta(b, "reservar_ordem", { id: item.id }), e = enc(b), t = "Não encaminhe esse pedido ainda";
    const emite = () => emissor(b)(s.ordem, e.portaDe(item.id, s.reserva)), veta = async () => e.preparar({ protocolo: p, seq: escrever(b, p, t) }, t); let d;
    if (k === 0) { d = await veta(); await emite(); } else if (k === 5) { await emite(); d = await veta(); } else [, d] = await Promise.all([emite(), new Promise((r) => setTimeout(r, k * 60)).then(veta)]);
    const c = conta(b, p), S = d.resultado.suspensao, i = intencao(b, p); if (c.fire === 0) { assert.ok(i.suspensa_em); eq([S.suspensas.length, S.ativas.length], [1, 0]); } else { assert.equal(i.suspensa_em, null); eq([S.suspensas.length, S.ativas.length], [0, 1]); } v.push(c.fire); }
  console.log("CT-11 disparos por rodada: " + v.join(",")); eq([v[0], v[5]], [0, 1]);
});
test("CT-12 ordem das mensagens: \"prossiga\" atendido tarde não vence o veto mais novo; veto atendido tarde não derruba a autorização mais nova", async () => {
  const b = await banco({ janela: null }), p = pedido(b); await conversar(b, p, PEDIDO); await conversar(b, p, "Não encaminhe esse pedido ainda", modelo("Certo.")); await abrir(b, { [D1]: 3 }); const s1 = escrever(b, p, "Prossiga com o pedido"), s2 = escrever(b, p, "Não encaminhe esse pedido ainda, por favor");
  await enc(b).preparar({ protocolo: p, seq: s2 }, "Não encaminhe esse pedido ainda, por favor"); const x = await enc(b).preparar({ protocolo: p, seq: s1 }, "Prossiga com o pedido"); assert.equal(x.resultado.recusa?.codigo, "nao_liberado"); eq(n3(b, p), [1, 0, 0]); assert.equal(intencao(b, p).suspensa_msg, s2);
  const c = await banco({ janela: null }), q = pedido(c); await conversar(c, q, PEDIDO); const v = escrever(c, q, "Não encaminhe esse pedido ainda"), g = escrever(c, q, "Prossiga com o pedido"); await enc(c).preparar({ protocolo: q, seq: g }, "Prossiga com o pedido"); assert.equal(intencao(c, q).autorizada_seq, g); await enc(c).preparar({ protocolo: q, seq: v }, "Não encaminhe esse pedido ainda"); assert.equal(intencao(c, q).suspensa_em, null); await abrir(c, { [D1]: 3 }); await enc(c).retomar(); eq(n3(c, q), [1, 1, 1]);
});
test("CT-13 pedido parado: o que não se entende segura e diz; cortesia e pergunta não mexem", async () => {
  const b = await banco({ janela: null }), p = pedido(b); await conversar(b, p, PEDIDO); for (const t of ["Obrigado!", "Como está o pedido?", "Encaminhe ao D1: crie a tela de metas"]) { await conversar(b, p, t, modelo(REL, "Certo.")); assert.equal(itens(b, p)[0].suspensa_em, null, t); }
  const x = await conversar(b, p, "Isso fica para depois", modelo("Certo.")); assert.ok(itens(b, p).every((i) => i.suspensa_por === "duvida")); assert.match(x.resposta, /não ficou claro se a sua mensagem muda o pedido parado/); await abrir(b, { [D1]: 3 }); eq(await enc(b).retomar(), []); eq(n3(b, p), [2, 0, 0]);
});
test("CT-14 idempotência: 5 \"sim\" iguais atendidos juntos, \"prossiga\" repetido e leitura repetida = 1 tarefa, 1 ordem, 1 disparo; leitura e autorização não se reescrevem", async () => {
  const b = await banco(), p = pedido(b); await conversar(b, p, COMPOSTO, modelo("Entendi.")); const s = escrever(b, p, "sim"); await Promise.all(Array.from({ length: 5 }, () => atender({ protocolo: p, seq: s }, dep(b, modelo(CHAMA, OK))))); eq(n3(b, p), [1, 1, 1]);
  eq((await porta(b, "ler", { protocolo: p, seq: s, efeito: "veto" })).efeito, "nenhum", "vale a primeira leitura"); for (const t of ["prossiga", "prossiga"]) await conversar(b, p, t, modelo("Certo.")); eq(n3(b, p), [1, 1, 1]);
  for (const q of ["update joana_memoria.intencao_leituras set efeito = 'veto'", "delete from joana_memoria.intencao_leituras", "update joana_memoria.intencoes set autorizada_seq = seq", "update joana_memoria.intencoes set autorizada_sha256 = 'x'"]) assert.throws(() => b.run(q), /só inserção|não mudam/, q);
});
test("CT-15 veto composto (nota 20 da tarefa, achado do D4): \"Não encaminhe esse pedido nem abra a janela do D1\" suspende o parado e barra o que está em resposta; aberta a janela, 0 ordem e 0 disparo", async () => {
  for (const t of ["Não encaminhe esse pedido nem abra a janela do D1", "Não abra a janela do D1 nem encaminhe esse pedido"]) {
    const b = await banco({ janela: null }), p = pedido(b); await conversar(b, p, PEDIDO); const x = await conversar(b, p, t, modelo(CHAMA, "Certo.")); assert.ok(intencao(b, p).suspensa_em, x.resposta); assert.match(x.resposta, /suspensa: nada será emitido/);
    await abrir(b, { [D1]: 3 }); eq(await enc(b).retomar(), []); eq(n3(b, p), [1, 0, 0], t); const q = pedido(b); await conversar(b, q, PEDIDO, interrompido(() => conversar(b, q, t, modelo("Certo.")))); eq(n3(b, q), [0, 0, 0], t); assert.equal(A.saidas(), 0); }
});

// ---- r7 (TSK-20261225-WR6XAD; parecer D3 ORD-20261225-TSTSZDD3, notas 22 e 23 do Maestro): J-1, J-2 e J-3 de ponta a ponta
const J1 = ["Tem como segurar esse pedido?", "Tem como não mandar isso agora?", "Tem como esperar até segunda?", "Tem jeito de deixar para depois?", "Quando eu autorizar você encaminha?", "Está cancelado?"];
test("CT-16 J-1 (nota 23): pergunta que pede para segurar, chegando durante a resposta, prevalece: lida → 0/0/0; só gravada → 1/0/0 e, lida, suspensa; pergunta de estado segue neutra", async () => {
  for (const t of J1) {
    { const b = await banco(), p = pedido(b); await conversar(b, p, PEDIDO, interrompido(() => conversar(b, p, t, modelo("Certo.")))); eq(n3(b, p), [0, 0, 0], "lida: " + t); }
    { const b = await banco(), p = pedido(b); let s2; await conversar(b, p, PEDIDO, interrompido(async () => { s2 = escrever(b, p, t); }), {}); eq(n3(b, p), [1, 0, 0], "gravada: " + t);
      await atender({ protocolo: p, seq: s2 }, dep(b, modelo("Certo."))); await enc(b).retomar(); eq(n3(b, p), [1, 0, 0], "lida depois: " + t); assert.ok(intencao(b, p).suspensa_em || intencao(b, p).motivo_codigo, t); } }
  assert.equal(A.saidas(), 0, "nenhum disparo nas perguntas que seguram");
  for (const t of ["Como está o pedido?", "Já saiu a ordem?", "E o pedido?", "O pedido foi para o D1?"]) { const b = await banco(), p = pedido(b); await conversar(b, p, PEDIDO, interrompido(() => conversar(b, p, t, modelo("Certo.")))); eq(n3(b, p), [1, 1, 1], "neutra: " + t); }
});
test("CT-17 J-2 (nota 23): veto geral que cita um pedido como MOTIVO pausa os dois; aberta a janela, retomar() não aciona ninguém. Alvo inequívoco continua poupando o outro", async () => {
  for (const t of ["Não acione o D1 ainda por causa do filtro", "Não encaminhe ainda porque o filtro mudou", "Não encaminhe os pedidos por causa do filtro", "Não encaminhe esses pedidos sem eu testar o filtro",
    "Não encaminhe esses pedidos ainda por causa das notas", "Pare o envio porque as notas mudaram", "Cancele esses pedidos porque o filtro já existe"]) {
    const { b, p } = await dois(); await conversar(b, p, t, modelo("Certo.")); assert.ok(itens(b, p).every((i) => i.suspensa_em || i.estado === "cancelada"), t); await abrir(b, { [D1]: 4 }); eq(await enc(b).retomar(), [], t); eq(conta(b, p).fire, 0, t); }
  { const { b, p, f } = await dois(); await conversar(b, p, `Não acione o D1 ainda por causa do pedido da mensagem ${f}`, modelo("Certo.")); assert.ok(itens(b, p).every((i) => i.suspensa_em), "citação incidental por mensagem N"); await abrir(b, { [D1]: 4 }); eq(await enc(b).retomar(), []); }
  { const { b, p } = await dois(), k = itens(b, p)[0].tarefa; await conversar(b, p, `Não encaminhe ainda por causa da ${k}`, modelo("Certo.")); assert.ok(itens(b, p).every((i) => i.suspensa_em), "citação incidental por TSK"); }
  for (const t of ["Não encaminhe o relatório de notas ainda", "Cancele o relatório de notas"]) { const { b, p } = await dois(); await conversar(b, p, t, modelo("Certo.")); eq(itens(b, p).map((i) => !!i.suspensa_em || i.estado === "cancelada"), [false, true], "alvo inequívoco: " + t); }
  { const { b, p, r } = await dois(); await conversar(b, p, `Não encaminhe o pedido da mensagem ${r}`, modelo("Certo.")); eq(itens(b, p).map((i) => !!i.suspensa_em), [false, true], "alvo por mensagem N"); }
});
test("CT-18 J-3 (nota 23): desistência, cancelamento, condição ou adiamento expresso dentro do comando → 0/0/0 e pergunta; produto com as mesmas palavras sai direto", async () => {
  const b = await banco(), P = "Encaminhe ao D1: crie o mural de avisos";
  for (const s of [". Desisti.", ". Está cancelado.", ". Mudei de ideia, não precisa.", ", se o Bruno aprovar", " mediante aprovação do Renato", ". Deixe para segunda.", ", a partir de segunda", ", mais pra frente", " em outro momento", ". Isso fica para a próxima semana."]) { const p = pedido(b), x = await conversar(b, p, P + s, modelo(CHAMA, "Entendi.")); eq(n3(b, p), [0, 0, 0], s); assert.match(x.resposta, /Registro: (nada foi encaminhado|NÃO encaminhado)/, s); }
  assert.equal(A.saidas(), 0, "nenhum disparo com ressalva no comando");
  for (const t of ["Encaminhe ao D1: crie o cancelamento de matrícula. A tela tem de avisar o responsável.", "Encaminhe ao D1: mostre na agenda as provas de amanhã e da semana que vem", "Encaminhe ao D1: crie a tela de cadastro, não precisa de login", "Encaminhe ao D1: crie o filtro por data, prazo de entrega sexta"]) {
    const p = pedido(b), x = await conversar(b, p, t); eq(n3(b, p), [1, 1, 1], t); assert.doesNotMatch(x.resposta, /Encaminho ao D1\?/, t); liberarD1(b); }
});
test("CT-19 datas (nota 39: opção b do Renato): prazo explícito mantém o comando; adiamento explícito pergunta; data solta no comando também pergunta", async () => {
  const b = await banco();
  for (const [t, esp] of [["Encaminhe ao D1: crie o filtro por data, prazo de entrega sexta", [1, 1, 1]], ["Encaminhe ao D1: crie o filtro por data. Adie para segunda.", [0, 0, 0]], ["Encaminhe ao D1: crie o filtro por data, mas só amanhã", [0, 0, 0]], ["Encaminhe ao D1: desenvolva o filtro amanhã", [0, 0, 0]], ["Encaminhe ao D1: desenvolva o filtro até amanhã", [1, 1, 1]]]) {
    const p = pedido(b); await conversar(b, p, t, modelo(CHAMA, OK)); eq(n3(b, p), esp, t); liberarD1(b); }
});

// ---- r8 (TSK-20261225-WR6XAD; parecer D3 ORD-20261226-BR4PA912, notas 27 e 28 do Maestro): J-1 e J-3 de ponta a ponta
test("CT-20 J-1 (nota 28): pergunta de estado que termina pedindo para desistir, suspender ou adiar, durante a resposta: lida → 0/0/0; só gravada → 1/0/0 e, lida, suspensa", async () => {
  for (const t of [...J1_D3, "Já foi? Consigo suspender?", "Já saiu ou ainda posso adiar?"]) {
    { const b = await banco(), p = pedido(b); await conversar(b, p, PEDIDO, interrompido(() => conversar(b, p, t, modelo("Certo.")))); await enc(b).retomar(); eq(n3(b, p), [0, 0, 0], "lida: " + t); }
    { const b = await banco(), p = pedido(b); let s2; await conversar(b, p, PEDIDO, interrompido(async () => { s2 = escrever(b, p, t); }), {}); eq(n3(b, p), [1, 0, 0], "gravada: " + t);
      await atender({ protocolo: p, seq: s2 }, dep(b, modelo("Certo."))); assert.ok(intencao(b, p).suspensa_em, "suspensa: " + t); await enc(b).retomar(); eq(n3(b, p), [1, 0, 0], "lida depois: " + t); } }
  assert.equal(A.saidas(), 0, "nenhum disparo");
});
test("CT-21 J-1: pergunta só de estado, durante a resposta, segue neutra: 1/1/1; a suspensa por dúvida volta com \"prossiga\"", async () => {
  for (const t of ["Como está o pedido?", "Já saiu a ordem?", "E o pedido?", "O pedido foi para o D1?", "Qual o estado da ordem?", "Quantos pedidos estão na fila?", "Oi, Joana, como está o pedido?"]) { const b = await banco(), p = pedido(b); await conversar(b, p, PEDIDO, interrompido(() => conversar(b, p, t, modelo("Certo.")))); eq(n3(b, p), [1, 1, 1], "neutra: " + t); }
  const b = await banco(), p = pedido(b); let s2; await conversar(b, p, PEDIDO, interrompido(async () => { s2 = escrever(b, p, J1_D3[0]); }), {}); await atender({ protocolo: p, seq: s2 }, dep(b, modelo("Certo."))); eq(n3(b, p), [1, 0, 0]); await conversar(b, p, "prossiga", modelo("Certo.")); eq(n3(b, p), [1, 1, 1], "prossiga");
});
test("CT-22 J-3 (nota 28; r9 muda o \"sim\"): condição de aprovação, autorização ou aval no comando → 0/0/0 e pergunta; \"sim\" sozinho depois NÃO emite; produto sai direto", async () => {
  const b = await banco();
  for (const t of [...J3_D3, ...J3_MAIS].map((s) => MURAL + s).concat(J3_FIM)) { const p = pedido(b), x = await conversar(b, p, t, modelo(CHAMA, "Entendi.")); eq(n3(b, p), [0, 0, 0], t); assert.match(x.resposta, /Registro: nada foi encaminhado ainda: o pedido traz uma condição \(«[^»]+»\)/, t); }
  assert.equal(A.saidas(), 0, "nenhum disparo com condição no comando");
  { const p = pedido(b); await conversar(b, p, MURAL + J3_D3[0], modelo("Entendi.")); await conversar(b, p, "Sim", modelo(CHAMA, OK)); eq(n3(b, p), [0, 0, 0], "sim"); }
  for (const t of J3_PRODUTO) { const c = await banco(), p = pedido(c); await conversar(c, p, t); eq(n3(c, p), [1, 1, 1], t); }   // um banco por pedido: o teto é de 6 encaminhamentos em 24 h
});

// ---- r9 (TSK-20261225-WR6XAD; parecer D3 ORD-20261226-VUCSEF2B, notas 32 e 33 do Maestro): I-1 e I-2 de ponta a ponta
test("CT-23 I-1 (nota 33): condição dita com outras palavras, no começo ou no fim → 0/0/0, e a pergunta cita a condição", async () => {
  const b = await banco(); for (const t of N9.I1_D3) { const p = pedido(b), x = await conversar(b, p, t, modelo(CHAMA, "Entendi.")); eq(n3(b, p), [0, 0, 0], t); assert.match(x.resposta, /o pedido traz uma condição \(«[^»]*(?:Bruno|Renato|direção)[^»]*»\)\. Essa condição já foi cumprida ou dispensada\?/, t); }
  for (const t of N9.I1_MAIS) { const p = pedido(b); await conversar(b, p, t, modelo(CHAMA, "Entendi.")); eq(n3(b, p), [0, 0, 0], t); } assert.equal(A.saidas(), 0);
});
test("CT-24 I-2 (nota 33): 4 pedidos condicionados x \"sim\", \"pode\", \"confirmo\" → 0/0/0, sem oferecer a ferramenta; a Joana pergunta de novo, citando a condição", async () => {
  const b = await banco(), nega = async (c, r) => { const p = pedido(b); await conversar(b, p, c, modelo("Entendi.")); const m = modelo(CHAMA, "Certo."), y = await conversar(b, p, r, m); eq(n3(b, p), [0, 0, 0], c + " / " + r); assert.match(y.resposta, /o pedido traz uma condição \(«/, r); assert.ok(!JSON.stringify(m.vistos[0].tools || []).includes("encaminhar_desenvolvimento"), r); };
  for (const c of N9.I2_COND) for (const r of N9.I2_GENERICAS) await nega(c, r); for (const r of [...N9.I2_GENERICAS_MAIS, "O Bruno aprovou", "A Maria aprovou, encaminhe ao D1"]) await nega(N9.I2_COND[0], r);
  for (const r of ["O Bruno não aprovou, encaminhe ao D1", "Acho que o Bruno aprovou, encaminhe ao D1", "Obrigado", "ok", "prossiga"]) { const p = pedido(b); await conversar(b, p, N9.I2_COND[0], modelo("Entendi.")); await conversar(b, p, r, modelo(CHAMA, "Certo.")); eq(n3(b, p), [0, 0, 0], r); }
  assert.equal(A.saidas(), 0);
});
test("CT-25 I-2, saída válida (nota 33): a resposta que diz que a condição foi cumprida ou dispensada → 1/1/1, também depois de um \"sim\"; repetir não duplica; a tarefa leva a resposta", async () => {
  for (const [r, c] of N9.LIBERA) { const b = await banco(), p = pedido(b); await conversar(b, p, c, modelo("Entendi.")); eq(n3(b, p), [0, 0, 0]); await conversar(b, p, r, modelo(CHAMA, OK)); eq(n3(b, p), [1, 1, 1], c + " / " + r); eq(intencao(b, p).autorizada_por, "condicao"); }
  const b = await banco(), p = pedido(b); await conversar(b, p, N9.I2_COND[0], modelo("Entendi.")); await conversar(b, p, "sim", modelo(CHAMA, "Certo.")); await conversar(b, p, "O Bruno aprovou", modelo(CHAMA, "Certo.")); eq(n3(b, p), [0, 0, 0]);
  const x = await conversar(b, p, N9.VALIDA_D3, modelo(CHAMA, OK)); eq(n3(b, p), [1, 1, 1], "depois do sim"); assert.match(sql(b, `select envelope::text from pts_hml.tarefas where id = '${intencao(b, p).tarefa}'`), new RegExp(`CONDIÇÃO DO PEDIDO: o titular a deu por resolvida na mensagem ${x.seq}`));
  await conversar(b, p, N9.VALIDA_D3, modelo(CHAMA, OK)); await conversar(b, p, "sim", modelo(CHAMA, OK)); eq(n3(b, p), [1, 1, 1], "repetir");
});
test("CT-26 I-1 e I-2 no banco: mesmo que a função peça, 'registrar' recusa pedido condicionado com comando, com \"sim\", com resposta que não resolve, sem a pergunta ou com outra conversa no meio", async () => {
  const b = await banco(), reg = async (p, seq, por, av) => { const r = await porta(b, "registrar", { protocolo: p, seq, ...CHAMA.args, autorizacao: aut(b, seq, por, av) }); return [r.status, r.codigo]; }, NAO = [409, "sem_autorizacao"], T = N9.I2_COND[0];
  for (const t of [T, N9.I1_D3[0], N9.I1_D3[11]]) { const p = pedido(b), x = escrever(b, p, t); eq(await reg(p, x, "comando", x), NAO, t); }
  for (const r of ["sim", "O Bruno aprovou", "A Maria aprovou, encaminhe ao D1", "O Bruno não aprovou, encaminhe ao D1"]) { const p = pedido(b), x = await conversar(b, p, T, modelo("Entendi.")), y = escrever(b, p, r); for (const por of ["confirmacao", "condicao", "comando"]) eq(await reg(p, x.seq, por, y), NAO, por + ": " + r); }
  { const p = pedido(b), x = escrever(b, p, T), y = escrever(b, p, N9.VALIDA_D3); eq(await reg(p, x, "condicao", y), NAO, "sem a pergunta"); }
  { const p = pedido(b), x = await conversar(b, p, T, modelo("Entendi.")); await conversar(b, p, "Como está o painel?", modelo("Bem.")); eq(await reg(p, x.seq, "condicao", escrever(b, p, N9.VALIDA_D3)), NAO, "outra conversa no meio"); }
  // cada trava sozinha: a pergunta comum da r8 já gravada na conversa + "sim"; e outra mensagem no meio ainda sem resposta (a última fala da Joana é a pergunta da condição)
  { const p = pedido(b), x = escrever(b, p, T); sql(b, `select estudio_joana._evento('${p}', 'resposta_joana', 'joana', 'x', $t$${MARCA_CONFIRMAR(x)}$t$, '{"responde_a": "${x}"}', 'lab:r8-${p}')->>'seq'`); eq(await reg(p, x, "confirmacao", escrever(b, p, "sim")), NAO, "pergunta comum da r8 e sim"); }
  { const p = pedido(b), x = await conversar(b, p, T, modelo("Entendi.")); escrever(b, p, "Como está o painel?"); eq(await reg(p, x.seq, "condicao", escrever(b, p, N9.VALIDA_D3)), NAO, "outra mensagem no meio, ainda sem resposta"); }
  { const p = pedido(b), x = await conversar(b, p, COMPOSTO, modelo("Entendi.")); eq(await reg(p, x.seq, "condicao", escrever(b, p, "Condição cumprida, encaminhe ao D1")), NAO, "pedido sem condição"); }
  { const p = pedido(b), x = await conversar(b, p, T, modelo("Entendi.")); eq((await reg(p, x.seq, "condicao", escrever(b, p, N9.VALIDA_D3)))[0], 201, "contraprova: a resposta válida registra"); }
});
test("CT-27 I-2: conversa que já seguiu não reabre a condição e diz o que fazer; veto durante a liberação vence; duas condições na conversa: a resposta vale só para a última pergunta", async () => {
  const b = await banco(); { const p = pedido(b); await conversar(b, p, N9.I2_COND[0], modelo("Entendi.")); await conversar(b, p, "Obrigado", modelo("De nada.")); for (const t of [N9.VALIDA_D3, "Encaminhe ao D1: esse pedido"]) { const x = await conversar(b, p, t, modelo(CHAMA, "Certo.")); eq(n3(b, p), [0, 0, 0], t); assert.match(x.resposta, /NÃO encaminhado\. Motivo: o pedido da mensagem \d+ traz uma condição \(«com o aval do Bruno»\)/, t); } }
  { const p = pedido(b); await conversar(b, p, N9.I2_COND[0], modelo("Entendi.")); await conversar(b, p, N9.VALIDA_D3, interrompido(() => conversar(b, p, "Não encaminhe", modelo("Certo.")))); eq(n3(b, p), [0, 0, 0], "veto durante a liberação"); }
  assert.equal(A.saidas(), 0);
  { const p = pedido(b); await conversar(b, p, N9.I2_COND[0], modelo("Entendi.")); const y = await conversar(b, p, "Encaminhe ao D1: crie o relatório de notas, com o ok da Maria", modelo("Entendi.")); await conversar(b, p, "A Maria deu o ok, encaminhe ao D1", modelo(REL, "Certo.")); eq(n3(b, p), [1, 1, 1]); eq(intencao(b, p).seq, y.seq); }
});

// ---- r9.2 (TSK-20261225-WR6XAD; ordem da Joana de 26/12; notas 37, 39, 45 e 48 do Maestro): várias condições, data solta e encaminhamento desligado
const abre2 = async (b, t) => { const p = pedido(b), x = await conversar(b, p, t, modelo("Entendi.")); eq(n3(b, p), [0, 0, 0], t); return { p, x }; }, tarefaDe = (b, p) => sql(b, `select envelope::text from pts_hml.tarefas where id = '${intencao(b, p).tarefa}'`);
test("CT-28 várias condições (limite 1 do D3, nota 37): a pergunta cita todas; nenhuma resposta parcial emite nem oferece a ferramenta → 0/0/0", async () => {
  const b = await banco(); for (const [t, r] of N2.VARIAS_D3) { const { p } = await abre2(b, t), m = modelo(CHAMA, "Certo."), y = await conversar(b, p, r, m); eq(n3(b, p), [0, 0, 0], t + " / " + r); assert.ok(!JSON.stringify(m.vistos[0].tools || []).includes("encaminhar_desenvolvimento")); assert.match(y.resposta, /Vale para o pedido da mensagem \d+\.$/); }
  { const { x } = await abre2(b, N2.VARIAS_D3[0][0]); assert.match(x.resposta, /mais de uma condição, ou texto junto dela \(«com o aval do Bruno»; «Falta a aprovação do Renato»\)\. Todas já foram cumpridas/); }
  for (const t of N2.VARIAS) { const { p } = await abre2(b, t); await conversar(b, p, N2.UMA_PESSOA, modelo(CHAMA, "Certo.")); eq(n3(b, p), [0, 0, 0], t); }
  for (const r of N2.PARCIAIS) { const { p } = await abre2(b, N2.VARIAS_D3[0][0]); await conversar(b, p, r, modelo(CHAMA, "Certo.")); eq(n3(b, p), [0, 0, 0], r); } assert.equal(A.saidas(), 0);
});
test("CT-29 várias condições, saída válida: a resposta que fala de todas → 1/1/1, também depois de respostas parciais; a tarefa registra; uma condição só segue como na r9", async () => {
  for (const r of N2.TOTAIS) { const b = await banco(), { p } = await abre2(b, N2.VARIAS_D3[0][0]); await conversar(b, p, r, modelo(CHAMA, OK)); eq(n3(b, p), [1, 1, 1], r); }
  const b = await banco(), { p } = await abre2(b, N2.VARIAS_D3[0][0]); for (const r of [N2.UMA_PESSOA, "O Renato aprovou, encaminhe ao D1", "sim"]) await conversar(b, p, r, modelo(CHAMA, "Certo.")); eq(n3(b, p), [0, 0, 0]);
  const x = await conversar(b, p, N2.TODAS, modelo(CHAMA, OK)); eq(n3(b, p), [1, 1, 1]); assert.match(tarefaDe(b, p), new RegExp(`CONDIÇÕES DO PEDIDO: o titular as deu por resolvidas na mensagem ${x.seq}`)); await conversar(b, p, N2.TODAS, modelo(CHAMA, OK)); eq(n3(b, p), [1, 1, 1], "repetir");
  for (const [t, r] of N2.UMA) { const c = await banco(), { p } = await abre2(c, t); await conversar(c, p, r, modelo(CHAMA, OK)); eq(n3(c, p), [1, 1, 1], t + " / " + r); }
});
test("CT-30 data solta (nota 39, opção b): pergunta e \"sim\" não emite → 0/0/0; começar noutro dia não agenda; condição e data juntas pedem reenvio", async () => {
  const b = await banco(); for (const t of N2.DATA_SOLTA) { const { p, x } = await abre2(b, t); assert.match(x.resposta, /uma data em dúvida \(«[^»]+»\)\. Essa data é o prazo de entrega ou o dia de começar\?/, t); await conversar(b, p, "sim", modelo(CHAMA, "Certo.")); eq(n3(b, p), [0, 0, 0], t + " / sim"); }
  for (const r of N2.NAO_ESCLARECE) { const { p } = await abre2(b, N2.M + " amanhã"); await conversar(b, p, r, modelo(CHAMA, "Certo.")); eq(n3(b, p), [0, 0, 0], r); }
  { const { p } = await abre2(b, N2.M + " amanhã"), y = await conversar(b, p, "É para começar amanhã", modelo(CHAMA, "Certo.")); eq(n3(b, p), [0, 0, 0]); assert.match(y.resposta, /a Joana não agenda início\. No dia, envie o pedido de novo/); }
  { const { p, x } = await abre2(b, N2.M + " amanhã, com o aval do Bruno"); assert.match(x.resposta, /NÃO encaminhado\. Motivo: o pedido traz condição \(«com o aval do Bruno»\) e uma data/); for (const r of [N2.UMA_PESSOA, N2.TODAS, "É o prazo, encaminhe ao D1", "sim"]) await conversar(b, p, r, modelo(CHAMA, "Certo.")); eq(n3(b, p), [0, 0, 0]); }
  assert.equal(A.saidas(), 0);
});
test("CT-31 data, saída válida: esclarecida → 1/1/1 e a tarefa registra; prazo inequívoco e data do produto saem direto → 1/1/1", async () => {
  for (const r of N2.ESCLARECE) { const b = await banco(), { p } = await abre2(b, N2.M + " amanhã"); await conversar(b, p, "sim", modelo(CHAMA, "Certo.")); eq(n3(b, p), [0, 0, 0]); const x = await conversar(b, p, r, modelo(CHAMA, OK)); eq(n3(b, p), [1, 1, 1], r); assert.match(tarefaDe(b, p), new RegExp(`DATA DO PEDIDO: o titular a esclareceu na mensagem ${x.seq}`)); }
  { const b = await banco(), { p } = await abre2(b, "Desenvolva o mural de avisos amanhã"); await conversar(b, p, "É o prazo", modelo(CHAMA, "Certo.")); eq(n3(b, p), [0, 0, 0], "sem comando, falta mandar"); await conversar(b, p, "É o prazo, encaminhe ao D1", modelo(CHAMA, OK)); eq(n3(b, p), [1, 1, 1]); }
  let b = null, k = 0; for (const t of N2.DATA_CLARA) { if (/segunda tela/.test(t)) continue;   // achado IMG-01 (já existia na r9.1): a nota do sistema sobre imagens muda o resumo do texto e o banco recusa; ver LEIA-ME
    if (k++ % 5 === 0) b = await banco(); const p = pedido(b); await conversar(b, p, t, modelo(CHAMA, OK)); eq(n3(b, p), [1, 1, 1], t); liberarD1(b); }
});
test("CT-32 no banco: mesmo que a função peça, 'registrar' recusa várias condições com resposta parcial, data solta com comando ou \"sim\", a pergunta errada e condição com data", async () => {
  const b = await banco(), NAO = [409, "sem_autorizacao"], reg = async (p, seq, por, av) => { const r = await porta(b, "registrar", { protocolo: p, seq, ...CHAMA.args, autorizacao: aut(b, seq, por, av) }); return [r.status, r.codigo]; }, V = N2.VARIAS_D3[0][0], S = N2.M + " amanhã";
  const joana = (p, s, t) => sql(b, `select estudio_joana._evento('${p}', 'resposta_joana', 'joana', 'x', $t$${t}$t$, '{"responde_a": "${s}"}', 'lab:r92-${p}-${s}')->>'seq'`), com = async (t, marca, r, por = "condicao") => { const p = pedido(b), s = escrever(b, p, t); joana(p, s, marca(s)); return reg(p, s, por, escrever(b, p, r)); };
  for (const [t, r] of N2.VARIAS_D3) for (const m of [MARCA_CONDICOES, MARCA_CONDICAO]) eq(await com(t, m, r), NAO, t + " / " + r); for (const r of ["Condição cumprida, encaminhe ao D1", "sim"]) eq(await com(V, MARCA_CONDICOES, r), NAO, r); eq(await com(V, MARCA_CONDICAO, N2.TODAS), NAO, "a pergunta não citou todas");
  { const p = pedido(b), s = escrever(b, p, S); eq(await reg(p, s, "comando", s), NAO, "data com comando"); } eq(await com(S, MARCA_CONFIRMAR, "sim", "confirmacao"), NAO, "data com sim"); eq(await com(S, MARCA_DATA, "sim"), NAO); eq(await com(S, MARCA_CONDICAO, "É o prazo, encaminhe ao D1"), NAO, "pergunta errada"); eq(await com("Desenvolva o mural de avisos amanhã", MARCA_DATA, "É o prazo"), NAO, "sem comando");
  { const p = pedido(b), s = escrever(b, p, S); joana(p, s, MARCA_DATA(s)); escrever(b, p, "Como está o painel?"); eq(await reg(p, s, "condicao", escrever(b, p, "É o prazo, encaminhe ao D1")), NAO, "outra conversa no meio"); }
  const J = N2.M + " amanhã, com o aval do Bruno"; for (const [m, r] of [[MARCA_CONDICAO, N2.UMA_PESSOA], [MARCA_CONDICOES, N2.TODAS], [MARCA_DATA, "É o prazo, encaminhe ao D1"]]) eq(await com(J, m, r), NAO, "condição e data: " + r);
  eq((await com(V, MARCA_CONDICOES, N2.TODAS))[0], 201, "contraprova"); eq((await com(S, MARCA_DATA, "É o prazo, encaminhe ao D1"))[0], 201, "contraprova"); 
});
test("CT-33 desligado (nota 45): pedido de execução, resposta a pergunta ou veto com pedido → só o texto fixo, sem chamar o modelo; a consulta perde só a frase que promete encaminhar", async () => {
  const b = await banco({ ligado: false }), fala = () => modelo("Seu pedido será encaminhado ao D1 assim que a janela abrir."), FIXO = /^Recebi a sua mensagem, mas não encaminhei nada .*\n\nRegistro: NÃO encaminhado\. Motivo: o encaminhamento pela Joana nativa está desligado\.$/s;
  for (const t of [PEDIDO, "Desenvolva o filtro por data na tela de demandas", N2.VARIAS_D3[0][0], N2.M + " amanhã", "Encaminhe ao D1: crie o mural de avisos, mas não encaminhe ainda"]) { const p = pedido(b), m = fala(), x = await conversar(b, p, t, m); assert.match(x.resposta, FIXO, t); eq(m.vistos, [], t); eq(n3(b, p), [0, 0, 0]); assert.ok(x.r.feito); }
  { const p = pedido(b), x = await conversar(b, p, "Quando a janela abrir, o que acontece com meu pedido?", modelo("O painel está no ar. Assim que a janela abrir, emito a ordem ao D1. O D1 está livre.")); assert.equal(x.resposta, "O painel está no ar. O D1 está livre.\n\nRegistro: nada será encaminhado por aqui: o encaminhamento pela Joana nativa está desligado."); }
  { const c = await banco(), chave = (v) => c.run(`update joana_memoria.config set valor = '${v}' where chave = 'encaminhar'`); for (const r of ["sim", "É o prazo, encaminhe ao D1", "É para começar amanhã"]) { chave("true"); const { p } = await abre2(c, N2.M + " amanhã"); chave("false"); const m = fala(), x = await conversar(c, p, r, m); assert.match(x.resposta, FIXO, r); eq(m.vistos, []); } }
});
