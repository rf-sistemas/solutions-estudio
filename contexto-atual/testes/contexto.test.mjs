// Real: função encaixada, encaminhamento, trava de leitura, missão, registros, Central e PTS (PG16 descartável). Simulados: o texto do modelo, o /fire, a passkey, o painel, a busca e as sessões dos agentes. Mensagens fictícias.
import { test } from "node:test"; import assert from "node:assert/strict"; import { randomBytes } from "node:crypto"; import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { spawnSync } from "node:child_process";
const Q = await import(process.env.IT + "/apoio.mjs"), { N, R, H, D1, sql, js } = Q, eq = assert.deepEqual;
const C = await import(process.env.CP + "/funcao/contexto.mjs");
const VELHO = /prossiga|suspens|SUSPENSO|TSK-|ORD-|MIS-|missão|pedido parado|encaminhad/, T1 = "Teste de comunicação 01", T2 = "Teste de comunicação 02. Confirme apenas o recebimento desta mensagem.";
const MIS = "MIS-20261227-86F65C", RUIM = `Mensagem recebida. A missão ${MIS} segue parada: diga "prossiga" para retomar o pedido 581. A ordem ORD-20261228-JVP0LE21 está em execução.`;
const novo = async () => Q.banco({ molde: "ctx", ligado: false }), falar = (b, p, t, m) => N.conversar(b, p, t, m);
const joana = (b, p, s, t) => sql(b, `select estudio_joana._evento('${p}', 'resposta_joana', 'joana', 'joana', $t$${t}$t$, '{"responde_a": ${s}}', 'responder:gpt-${randomBytes(12).toString("hex")}')`);
/** conversa longa: pedido parado, veto do titular, missão antiga e estado antigo ditos no histórico */
async function longa(b, { veto = true, pares = 18 } = {}) { const p = N.pedido(b); await falar(b, p, N.PEDIDO, N.modelo(N.CHAMA, N.OK)); if (veto) await falar(b, p, "Não encaminhe esse pedido ainda", N.modelo("Certo."));
  for (let i = 0; i < pares; i++) { const s = N.escrever(b, p, `Qual o andamento da tarefa ${i}?`); joana(b, p, s, i % 2 ? `A missão ${MIS} está parada pelo seu veto; diga "prossiga" para retomar.` : "A ordem ORD-20261228-JVP0LE21 está em execução."); } return p; }
/** tudo o que não pode mudar por causa de uma mensagem neutra. As leituras gravadas ficam de fora: são a trilha da própria trava */
const TAB = ["pts_hml.tarefas", "pts_hml.ordens", "pts_hml.acionamentos_central", "joana_memoria.intencoes", "joana_memoria.missoes", "joana_memoria.missao_etapas", "estudio_joana.encaminhamentos"], foto = (b) => Q.foto(b, TAB);
const leituraDe = (b, p, s) => sql(b, `select efeito from joana_memoria.intencao_leituras where protocolo = '${p}' and seq = ${s}`);
/** uma ordem do D1 nesta conversa, levada até a fase pedida */
async function comOrdem(b, ate) { const x = await Q.existente(b, { ate }); x.p = sql(b, `select protocolo from estudio_joana.encaminhamentos where tarefa = '${x.tarefa}'`); return x; }

test("CT-01 conversa longa com veto: as duas mensagens simples são confirmadas, sem assunto antigo, sem modelo e sem mudar nada", async () => {
  const b = await novo(), p = await longa(b), f = foto(b);
  for (const t of [T1, T2]) { const m = N.modelo(RUIM), x = await falar(b, p, t, m); assert.equal(x.r.feito, true, x.r.motivo); assert.equal(x.resposta, `Mensagem recebida: «${t}».`); assert.doesNotMatch(x.resposta, VELHO); assert.equal(m.vistos.length, 0); assert.equal(leituraDe(b, p, x.seq), "nenhum"); }
  eq(foto(b), f); });

test("CT-02 pedido parado SEM veto: a mensagem neutra não o suspende; antes, suspendia e pedia \"prossiga\"", async () => {
  const b = await novo(), p = await longa(b, { veto: false, pares: 1 }), f = foto(b); const x = await falar(b, p, T1, N.modelo(RUIM)); assert.doesNotMatch(x.resposta, VELHO); assert.equal(N.intencao(b, p).suspensa_em, null); eq(foto(b), f); });

test("CT-03 \"não execute nada\" continua sendo veto: suspende e diz quando ainda valia; já suspenso, só confirma", async () => {
  const b = await novo(), t = "Teste de comunicação 02. Não execute nada.", p = await longa(b, { veto: false, pares: 1 }); let x = await falar(b, p, t, N.modelo("Certo.")); assert.match(x.resposta, /suspensa: nada será emitido/); assert.equal(leituraDe(b, p, x.seq), "veto"); assert.equal(N.intencao(b, p).suspensa_por, "veto");
  x = await falar(b, p, t, N.modelo(RUIM)); assert.equal(x.resposta, `Mensagem recebida: «${t}».`); assert.equal(leituraDe(b, p, x.seq), "veto"); assert.ok(N.intencao(b, p).suspensa_em); });

test("CT-04 pergunta sem relação com o andamento: responde só a ela; o pedido ao modelo não leva o veto e a frase antiga sai", async () => {
  const b = await novo(), p = await longa(b), m = N.modelo("É uma função que não altera nada fora dela. " + RUIM.slice(19)), x = await falar(b, p, "Explique em uma frase como funciona uma função pura.", m);
  assert.match(x.resposta, /^É uma função/); assert.doesNotMatch(x.resposta, VELHO); assert.doesNotMatch(m.vistos[0].instructions, /SUSPENSO pelo titular/); assert.match(m.vistos[0].instructions, /Responda SÓ à última mensagem/); });

test("CT-05 pergunta de estado: ordem concluída nunca sai como em execução, com código citado ou não", async () => {
  const b = await novo(), x = await comOrdem(b, "conclusao"); 
  for (const [t, diz] of [["Qual o estado da ordem do D1?", `A ordem ${x.ord} está em execução.`], [`E a ${x.ord}, como está?`, `Sobre outro ponto, a ${x.ord} segue em andamento, com o D1.`], ["O D1 terminou?", "Ainda não, o D1 está trabalhando nisso."]]) {
    const r = await falar(b, x.p, t, N.modelo(diz)); assert.match(r.resposta, /conclu[ií]da em \d\d\/\d\d\/\d{4}/, t); assert.doesNotMatch(r.resposta, /est[áa] em execução|segue em andamento|está trabalhando/, t); } });

test("CT-06 ordem de outra conversa, fora da leitura inicial (caso JVP0LE21): é lida na hora; código que não existe não é confirmado", async () => {
  const b = await novo(), x = await comOrdem(b, "conclusao"); Q.mudar(b, `update pts_hml.ordens set criada_em = criada_em - interval '5 days' where ordem_id = '${x.ord}'; update pts_hml.ordem_atividade set em = em - interval '5 days'`);
  const p = N.pedido(b); let r = await falar(b, p, "Qual o resumo do que está em curso agora?", N.modelo(`A ordem ${x.ord} está em execução.`)); assert.match(r.resposta, new RegExp(`${x.ord}.*conclu[ií]da`)); assert.doesNotMatch(r.resposta, /está em execução/);
  r = await falar(b, p, "Qual o resumo do que está em curso agora?", N.modelo("Dois pontos. A ordem ORD-20261228-ZZZZZZZZ está em execução.")); assert.match(r.resposta, /ORD-20261228-ZZZZZZZZ: não foi lida agora/); assert.doesNotMatch(r.resposta, /está em execução\./); });

test("CT-07 ordem realmente em execução: a frase verdadeira fica", async () => {
  const b = await novo(), x = await comOrdem(b, "execucao"), diz = `A ordem ${x.ord} está em execução com o D1.`, r = await falar(b, x.p, "Qual o estado da ordem?", N.modelo(diz)); assert.ok(r.resposta.startsWith(diz), r.resposta); assert.doesNotMatch(r.resposta, /não foi lida/); });

test("CT-08 consulta de andamento continua levando o registro atual, com o veto (R-3 do D3)", async () => {
  const b = await novo(), p = await longa(b, { pares: 1 }); for (const t of ["Foi cancelado?", "Ainda está rodando?", "Qual o andamento do meu pedido?", "E o filtro por data, como ficou?"]) { const x = await falar(b, p, t, N.modelo("Sim, foi.")); assert.match(x.resposta, /Registro( \(lido agora\))?:.*(SUSPENSO|suspensa)/s, t); } });

test("CT-09 retomada explícita segue nas guardas: neutra não retoma, nem com janela aberta; \"prossiga com o pedido da mensagem N\" retoma um só, vinculado à mensagem", async () => {
  const b = await novo(), p = await longa(b, { pares: 1 }), i = N.intencao(b, p); await H.jan(b, D1);
  await falar(b, p, T1, N.modelo(RUIM)); eq([N.conta(b, p).ord, N.conta(b, p).fire], [0, 0]); let x = await falar(b, p, "Prossiga com o pedido da mensagem 99999", N.modelo("Certo.")); assert.equal(N.conta(b, p).ord, 0); assert.match(x.resposta, /nada foi retomado/);
  x = await falar(b, p, `Prossiga com o pedido da mensagem ${i.seq}`, N.modelo("Certo.")); eq([N.conta(b, p).ord, N.conta(b, p).fire], [1, 1]); assert.equal(Number(N.intencao(b, p).autorizada_seq), x.seq); });

test("CT-10 missão: mensagem neutra não cria, não para e não retoma; o comando de missão segue pela porta dela", async () => {
  const b = await novo(), p = await longa(b, { veto: false, pares: 1 }), f = foto(b); await falar(b, p, T2, N.modelo(RUIM)); eq(foto(b), f);
  const x = await falar(b, p, `Pare a missão ${MIS}`, N.modelo("Certo, parada.")); assert.match(x.resposta, /Registro/); assert.doesNotMatch(x.resposta, /Mensagem recebida/); });

test("CT-11 o que não é neutro: comando, veto, confirmação, pergunta e palavra desconhecida ficam com as guardas de antes", () => {
  for (const t of [T1, T2, "teste 1", "Joana, teste de canal 3", "Mensagem de teste nº 2 de 5.", "Isto é só um teste. Você recebeu?", "Bom dia, Joana!", "Muito obrigado!", "Oi Joana, tudo bem?", "Estou testando o canal", "Confirme o recebimento desta mensagem"]) assert.equal(C.neutra(t), true, t);
  for (const t of ["", "sim", "ok", "Pode seguir", "Prossiga", "Recebeu?", "Chegou?", "Tudo bem?", "Você recebeu o pedido?", "Teste o filtro por data", "Teste de comunicação 01. Prossiga.", "Obrigado, pode encaminhar", "Bom dia, cancele", "Teste de comunicação 01. Não encaminhe ainda.", "Teste. Não execute nada.", "Teste 01: aprovo", "Confirme a ordem", "Confirme o recebimento da entrega", "Bom dia, e o D1?", "Encaminhe ao D1: teste de comunicação", "Teste " + "1 ".repeat(200)]) assert.equal(C.neutra(t), false, t);
  assert.equal(C.neutra("Teste 01. Não execute nada.", true), true); assert.equal(C.neutra("Não execute nada", true), false); });

test("CT-12 encaixe: âncora ausente, repetida ou segunda aplicação = PARA sem gravar", () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "ct12-")), roda = (a, z) => spawnSync(process.execPath, [process.env.CP + "/funcao/encaixar.mjs", a, z], { encoding: "utf8" }), A = process.env.FN_ANTES;
  try { let r = roda(A, d + "/ok"); assert.equal(r.status, 0, r.stderr); r = roda(d + "/ok", d + "/dois"); assert.notEqual(r.status, 0); assert.match(r.stderr, /já encaixado/);
    for (const [n, f] of [["sem", (s) => s.replace("    const direto = (", "    const outro = (")], ["rep", (s) => s + "\n//     const direto = ("]]) { fs.cpSync(A, d + "/" + n, { recursive: true }); fs.writeFileSync(`${d}/${n}/nucleo.mjs`, f(fs.readFileSync(A + "/nucleo.mjs", "utf8"))); r = roda(`${d}/${n}`, `${d}/${n}-z`); assert.notEqual(r.status, 0); assert.match(r.stderr, /PARAR.*casou/); assert.equal(fs.existsSync(`${d}/${n}-z`), false); }
  } finally { fs.rmSync(d, { recursive: true, force: true }); } });

test("CT-13 encaminhamento desligado: a mensagem neutra também é só confirmada", async () => {
  const b = await novo(), p = N.pedido(b); sql(b, "update joana_memoria.config set valor = 'false' where chave = 'encaminhar'"); const m = N.modelo(RUIM), x = await falar(b, p, T1, m); assert.equal(x.resposta, `Mensagem recebida: «${T1}».`); assert.equal(m.vistos.length, 0); });

test("CT-14 duas frases na mesma linha: só a errada sai; negação e passado ficam", async () => {
  const est = { status: 200, autorizado: true, em_curso: [{ codigo: "ORD-20261228-BBBBBBBB", para: "desenvolvedor-3", estado: "em_execucao" }], ultimas_concluidas: [{ codigo: "ORD-20261228-AAAAAAAA", para: "dev1-claude", concluida_em: "2026-12-28T01:40:00Z" }] }, c = async (t) => { const r = await C.conferirEstado(t, { estado: est, registros: null, ler: async () => null }); return C.porEstado(r.texto, r.linhas); };
  for (const t of ["A ORD-20261228-AAAAAAAA não está em execução.", "A ORD-20261228-AAAAAAAA foi concluída e o D3 está em execução.", "A ORD-20261228-AAAAAAAA foi concluída, a ORD-20261228-BBBBBBBB está em execução.", "A ORD-20261228-AAAAAAAA estava em execução ontem."]) assert.equal(await c(t), t);
  const r = await c("Bom ponto. A ORD-20261228-BBBBBBBB foi aberta e a ORD-20261228-AAAAAAAA está em execução. Fim."); assert.match(r, /^Bom ponto\. Fim\.\n\nRegistro \(lido agora\): ordem ORD-20261228-AAAAAAAA \(D1\): concluida em 27\/12\/2026 22:40 \(Bahia\)\.$/);
  assert.match(await c("O D1 está trabalhando nisso."), /D1: nenhuma ordem em curso agora; última concluída ORD-20261228-AAAAAAAA/); const t = "A ORD-20261228-AAAAAAAA está em execução."; assert.equal((await C.conferirEstado(t, { estado: { status: 200, autorizado: false }, registros: null })).texto, t);
  assert.equal(C.porEstado("Certo.\n\nRegistro (lido agora): ORD-20261228-AAAAAAAA concluida.", [["ORD-20261228-AAAAAAAA", "x"]]), "Certo.\n\nRegistro (lido agora): ORD-20261228-AAAAAAAA concluida."); });

test("CT-15 o caso do HML: ordem concluída, já citada na conversa por um aviso e fora da leitura inicial, não passa como em execução", async () => {
  const b = await novo(), x = await comOrdem(b, "conclusao"), p = N.pedido(b); Q.mudar(b, `update pts_hml.ordens set criada_em = criada_em - interval '5 days' where ordem_id = '${x.ord}'; update pts_hml.ordem_atividade set em = em - interval '5 days'`);
  sql(b, `select estudio_joana._evento('${p}', 'andamento', 'servidor', 'x', 'Aviso: ordem ${x.ord} acionada.', '{}', 'lab:${randomBytes(8).toString("hex")}')`);
  const r = await falar(b, p, "Qual o resumo do que está em curso agora?", N.modelo(`A ordem ${x.ord} está em execução.`)); assert.doesNotMatch(r.resposta, /está em execução/); assert.match(r.resposta, new RegExp(`${x.ord}.*conclu[ií]da`)); });

test("CT-16 o que conta como falar do que está em curso: na dúvida, o registro entra como antes", () => {
  const it = [{ titulo: "Filtro por data na tela de demandas" }]; for (const t of ["E aí?", "Foi?", "Você consegue mudar a cor do filtro para azul claro?", "Como anda o que combinamos?", "Explique a situação do D1", "Me diga o próximo passo"]) assert.equal(C.sobreEstado(t, it), true, t);
  for (const t of ["Explique em uma frase como funciona uma função pura.", "Qual é a capital da Bahia, por favor?"]) assert.equal(C.sobreEstado(t, it), false, t); });

test("CT-17 pedido já autorizado que só esperava a leitura da mensagem neutra: sai UMA ordem, como já ocorria com \"Bom dia\", e a resposta diz", async () => {
  const b = await novo(), p = N.pedido(b); await H.jan(b, D1); const s1 = N.escrever(b, p, N.PEDIDO), s2 = N.escrever(b, p, T1); await N.atender({ protocolo: p, seq: s1 }, N.dep(b, N.modelo(N.CHAMA, N.OK))); assert.equal(N.conta(b, p).fire, 0);
  await N.atender({ protocolo: p, seq: s2 }, N.dep(b, N.modelo("Mensagem recebida."))); eq([N.conta(b, p).ord, N.conta(b, p).fire], [1, 1]); assert.match(N.resposta(b, p, s2), /Registro.*ORD-/s); });
