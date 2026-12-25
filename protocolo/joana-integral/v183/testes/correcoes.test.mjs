// v1.8.3-r2 (ORD-20261225-V4HTV0Q6): um bloco por achado do parecer D3 HQGF2V5U (A-1, M-1..M-5), sobre a Central real do laboratório. Uso: bash testes/rodar.sh
import { test } from "node:test"; import assert from "node:assert/strict";
import { A, D1, PEDIDO, UM, OK, CHAMA, sql, js, rpcDe, banco, abrir, pedido, escrever, emissor, modelo, dep, conversar, resposta, conta, intencao, fase, soltar, atender, criarEncaminhador } from "./apoio183.mjs";
const eq = assert.deepEqual, est = (b, c) => sql(b, `select estado from pts_hml.ordens where ordem_id = '${c}'`), enc = (b, x = {}) => criarEncaminhador({ rpc: rpcDe(b), emitir: emissor(b), ...x }), porta = (b, op, p) => rpcDe(b)("joana_encaminhar", { op, p });
const liberarD1 = (b, cod) => { b.run(`set session_replication_role = replica; update pts_hml.ordens set estado = 'concluida' where ordem_id = '${cod}'`); A.passar(b, 60); };
/** D1 trabalhando de verdade (fases na Central) no pedido p */
const trabalhando = async (b, p) => { await conversar(b, p, PEDIDO); const c = intencao(b, p).ordem_id; for (const f of ["recebida", "sessao_iniciada", "execucao"]) assert.equal((await fase(b, c, f)).status, 201); return c; };
/** a função morre logo depois de reservar a ordem: intenção "emitindo", nada na Central */
const interrompida = async (b, p) => { const seq = escrever(b, p, PEDIDO), { item } = await porta(b, "registrar", { protocolo: p, seq, ...CHAMA.args }), s = await porta(b, "reservar_ordem", { id: item.id }); assert.equal(s.pode, true); return { seq, id: item.id, s }; };

const FATO = "O D1 recebeu a ordem às 14:57 e já está trabalhando no filtro por data.";
test("CR-01 A-1: resposta verdadeira sobre o D1 fica inteira, com o encaminhador ligado e desligado", async () => {
  const b = await banco(), p = pedido(b); await trabalhando(b, p);
  const x = await conversar(b, p, "O que o D1 está fazendo?", modelo(FATO)); assert.equal(x.m.vistos.length, 1, "nem é refeita"); assert.equal(x.resposta, FATO);
  const outro = pedido(b), y = await conversar(b, outro, "O D1 está ocupado agora?", modelo("Sim, o D1 está executando uma ordem.")); assert.equal(y.resposta, "Sim, o D1 está executando uma ordem.");
  b.run("update joana_memoria.config set valor = 'false' where chave = 'encaminhar'"); const z = await conversar(b, p, "E agora, o que o D1 está fazendo?", modelo(FATO)); assert.equal(z.resposta, FATO); assert.equal(z.m.vistos.length, 1);
});
test("CR-02 A-1: desligado, a consulta é a da r2 (mesmo pedido ao modelo, mesma resposta), até quando a frase parece promessa", async () => {
  const b = await banco({ ligado: false }), p = pedido(b), t = "O D1 iniciou às 10h. Vou enviar o resumo no fim do dia.", x = await conversar(b, p, "Como está o painel?", modelo(t)); assert.equal(x.resposta, t); assert.equal(x.r.encaminhamento, undefined);
  const d = dep(b, null); delete d.encaminhar; const m = modelo(t), seq = escrever(b, p, "Como está o painel?"); await atender({ protocolo: p, seq }, { ...d, modelo: m }); assert.doesNotMatch(x.m.vistos[0].instructions + m.vistos[0].instructions, /ENCAMINHAMENTOS/); eq(x.m.vistos[0].tools, m.vistos[0].tools);
});
test("CR-03 A-1, contraprova: o que é falso continua saindo (D1 parado, ação não feita, código inventado) e o verdadeiro ao lado fica", async () => {
  const b = await banco(), p = pedido(b), x = await conversar(b, p, "Como está o D1?", modelo("O D1 já está trabalhando nisso. O filtro teria data inicial e final.")); assert.equal(x.resposta, "O filtro teria data inicial e final.");
  await trabalhando(b, p); const q = pedido(b), y = await conversar(b, q, "Corrija o cabeçalho da tela de presença", modelo("O D1 já está trabalhando no cabeçalho. A ordem foi emitida. O D1 está executando o filtro por data.")); assert.equal(y.resposta.split("\n")[0], "O D1 está executando o filtro por data."); assert.match(y.resposta, /nada foi encaminhado/);
  const z = await conversar(b, p, "Como está?", modelo("Acionei o D1 na ORD-20261225-FALSA001. Vou encaminhar outra agora.")); assert.equal(z.resposta, "Nada foi encaminhado nesta mensagem.");
});

test("CR-04 M-1: desistência cancela a emissão interrompida; 'pode continuar', a retomada e a tentativa antiga não emitem", async () => {
  const b = await banco(), p = pedido(b), { id, s } = await interrompida(b, p), x = await conversar(b, p, "Deixa pra lá", modelo("Certo.")); assert.equal(intencao(b, p).estado, "cancelada"); assert.match(x.resposta, /pedido cancelado; tarefa TSK-\S+ sem ordem emitida/);
  soltar(b); await conversar(b, p, "Pode continuar", modelo("Certo.")); eq(await enc(b).retomar(), []); assert.equal(conta(b, p).ord, 0);
  // a tentativa que parecia morta volta e tenta emitir com a reserva antiga: a porta recusa
  const r = await emissor(b)(s.ordem, enc(b).portaDe(id, s.reserva)); assert.match(r.motivo, /cancelad|não está mais reservada/); assert.equal(conta(b, p).ord, 0); assert.equal(A.saidas(), 0);
});
test("CR-05 M-1, concorrência: desistência e emissão ao mesmo tempo, 6 vezes: ou não há ordem, ou ela existe e a resposta diz que segue ativa", async () => {
  const vistos = await Promise.all(Array.from({ length: 6 }, async (_, k) => { const b = await banco(), p = pedido(b), { id, s } = await interrompida(b, p), sq = escrever(b, p, "Cancele esse pedido"), e = enc(b);
    const [, d] = await Promise.all([emissor(b)(s.ordem, e.portaDe(id, s.reserva)), new Promise((r) => setTimeout(r, k * 60)).then(() => e.preparar({ protocolo: p, seq: sq }, "Cancele esse pedido"))]), n = conta(b, p), D = d.resultado.desistencia;
    if (n.ord === 0) { assert.equal(intencao(b, p).estado, "cancelada"); eq([D.canceladas.length, D.ativas.length, n.fire], [1, 0, 0]); } else eq([D.canceladas.length, D.ativas.length], [0, 1]); return n.ord; })); console.log("CR-05 ordens por rodada: " + vistos.join(",")); eq([...new Set(vistos)].sort(), [0, 1], "os dois lados da corrida aconteceram");
});
test("CR-06 M-1: resposta perdida na desistência: repetida, o resultado é o mesmo; perdida duas vezes, a resposta não afirma", async () => {
  const b = await banco({ janela: null }), p = pedido(b), real = rpcDe(b); await conversar(b, p, PEDIDO); let n = 0; const cai = (v) => async (fn, a) => { const r = await real(fn, a); if (a.op === "desistir" && n++ < v) throw new Error("conexão perdida"); return r; };
  const x = await conversar(b, p, "Cancele esse pedido", modelo("Cancelei."), { rpc: cai(1) }); assert.match(x.resposta, /^Cancelei\.\n\nRegistro: pedido cancelado/);
  const q = pedido(b); await conversar(b, q, PEDIDO); n = 0; const y = await conversar(b, q, "Cancele esse pedido", modelo("Cancelei."), { rpc: cai(2) }); assert.match(y.resposta, /^Registro: cancelamento NÃO confirmado/);
});

test("CR-07 M-2: 'continue a explicação' não retoma ação parada; 'prossiga com o pedido' e 'prossiga com o filtro' retomam", async () => {
  const b = await banco({ janela: null }), p = pedido(b); await conversar(b, p, PEDIDO); await abrir(b, { [D1]: 3 });
  for (const t of ["Continue a explicação", "Pode continuar explicando o filtro por data", "Prossiga com o resumo"]) await conversar(b, p, t, modelo("O filtro usa duas datas.")); assert.equal(conta(b, p).ord, 0); assert.equal(A.saidas(), 0);
  await conversar(b, p, "Prossiga com o filtro", modelo("Certo.")); assert.equal(conta(b, p).ord, 1);
});
test("CR-08 M-3: 'mas não encaminhe ainda' prevalece e pergunta com infinitivo não gera nada, mesmo com o modelo chamando a ferramenta", async () => {
  const b = await banco(), p = pedido(b); let n = 0;
  for (const t of ["Desenvolva um filtro por data na tela de demandas, mas não encaminhe ainda", "Criar um filtro por data na tela demora quanto?", "Corrigir o login do celular é difícil?"]) { const x = await conversar(b, p, t, modelo(CHAMA, "Análise.")); eq(x.m.vistos[0].tools, [], t); eq(conta(b, p), { tsk: 0, vinculos: 0, ord: 0, respostas: ++n, intencoes: 0, fire: 0 }); }
});

test("CR-09 M-4: ordem ativa não é dita cancelada; a Central não muda e a resposta traz o estado real", async () => {
  const b = await banco(), p = pedido(b), c = await trabalhando(b, p), n = sql(b, "select count(*) from pts_hml.ordens");
  const x = await conversar(b, p, "Cancele esse pedido", modelo("Pronto, cancelei a ordem. O D1 parou. O pedido foi cancelado.")); console.log("CR-09 " + x.resposta);
  assert.doesNotMatch(x.resposta, /cancelei|parou|foi cancelado/i); assert.match(x.resposta, new RegExp(`a ordem ${c} NÃO foi cancelada: segue ativa na Central \\(em_execucao`)); assert.equal(est(b, c), "em_execucao"); assert.equal(sql(b, "select count(*) from pts_hml.ordens"), n, "a nativa não emite ordem de controle");
  const y = await conversar(b, p, "Foi cancelado?", modelo(`Sim, a ordem ${c} foi cancelada.`)); assert.equal(y.resposta, "Nada foi encaminhado nesta mensagem.");
});
test("CR-10 M-4: cancelada de verdade na Central (ordem assinada, fora da nativa) ou sem ordem: aí a resposta pode dizer", async () => {
  const b = await banco(), p = pedido(b), c = await trabalhando(b, p), agora = Date.now(), ord = { versao: "ORD/1", ordem_id: A.K.novoIdOrdem(), emissor: "joana", chave_id: "j1", classe: "cancelar", referencia: c, tarefa: intencao(b, p).tarefa, texto: "cancelada no laboratório", emitida_em: A.iso(agora), expira_em: A.iso(agora + 36e5) }, ass = await A.K.assinarEd25519(ord, A.joPem);
  assert.equal((await A.K.conferirOrdem(ord, ass, await A.C.contexto())).ok, true); assert.equal((await b.central("emitir", { ord, assinatura: ass, conferida: true, origem: "joana_mcp", humano: "joana" })).status, 201); assert.equal(est(b, c), "cancelada");
  const x = await conversar(b, p, "Cancele esse pedido", modelo("A ordem foi cancelada.")); assert.match(x.resposta, new RegExp(`^A ordem foi cancelada\\.\\n\\nRegistro: .*${c} já está cancelada na Central`));
  const q = pedido(b), v = await conversar(b, q, "Cancele esse pedido", modelo("Cancelei.")); assert.equal(v.resposta, "Registro: não há encaminhamento ativo neste pedido para cancelar.");
});
test("CR-11 M-4/M-5: desistir de ordem emitida e não acionada: a nativa não a aciona mais, e diz que ela segue pendente na Central", async () => {
  const { b, p, c } = await semDisparo(), x = await conversar(b, p, "Cancele esse pedido", modelo("Cancelei.")); assert.match(x.resposta, new RegExp(`${c} NÃO foi cancelada: segue ativa na Central \\(pendente, sem acionamento`)); assert.doesNotMatch(x.resposta, /Cancelei/);
  liberarD1(b, "ORD-NENHUMA"); eq(await enc(b).retomar(), []); await conversar(b, p, "prossiga", modelo("Certo.")); eq([est(b, c), conta(b, p).fire], ["pendente", 0]);
});

/** ordem na Central sem nenhum acionamento: a função caiu entre emitir e acionar */
async function semDisparo(o) { const b = await banco(o), p = pedido(b), e = emissor(b, { acionar: async () => { throw new Error("função encerrada"); } }); await conversar(b, p, PEDIDO, undefined, { emitir: e }); const i = intencao(b, p); eq([i.estado, conta(b, p).ord, conta(b, p).fire], ["emitida", 1, 0]); return { b, p, c: i.ordem_id, id: i.id }; }
test("CR-12 M-5: emitida sem disparo → sinal, e 'prossiga' aciona a MESMA ordem uma vez; repetir não aciona de novo", async () => {
  const { b, p, c, id } = await semDisparo(); eq((await porta(b, "retomaveis", {})).itens.map((x) => x.id), [id]); const x = await conversar(b, p, "Prossiga com o pedido", modelo("Certo.")); console.log("CR-12 " + x.resposta.split("\n").at(-1));
  assert.match(x.resposta, new RegExp(`ordem ${c} emitida e D1 acionado`)); eq([conta(b, p).ord, conta(b, p).fire, A.saidas(), est(b, c)], [1, 1, 1, "acionada"]); await conversar(b, p, "prossiga", modelo("Certo.")); eq(await enc(b).retomar(), []); eq([conta(b, p).fire, A.saidas()], [1, 1]);
});
test("CR-13 M-5, concorrência: 5 retomadas juntas da mesma ordem = 1 acionamento; disparo aceito com resposta perdida é só conciliado", async () => {
  const { b, p } = await semDisparo(); await Promise.all(Array.from({ length: 5 }, () => enc(b).retomar())); eq([conta(b, p).ord, conta(b, p).fire, A.saidas()], [1, 1, 1]); assert.equal(intencao(b, p).estado, "acionada");
  const k = await semDisparo(), real = emissor(k.b), cai = Object.assign(async (...a) => real(...a), { retomar: async (...a) => { await real.retomar(...a); throw new Error("timeout"); } }); await enc(k.b, { emitir: cai }).retomar(); assert.equal(intencao(k.b, k.p).estado, "acionada"); eq(await enc(k.b).retomar(), []); assert.equal(conta(k.b, k.p).fire, 1);
});
test("CR-14 M-5: não elegível → nada é acionado, a ordem não vira impedida, e o motivo e o sinal são os reais", async () => {
  const ver = async (q, cod, re) => { const { b, p, c } = await semDisparo(); await q(b, c); const x = await conversar(b, p, "prossiga", modelo("Certo.")), i = intencao(b, p); console.log(`CR-14 ${cod}: ${i.motivo}`); assert.equal(i.motivo_codigo, cod); assert.match(x.resposta, re); eq([conta(b, p).fire, A.saidas()], [0, 0]); eq((await porta(b, "retomaveis", {})).itens, []); return est(b, c); }, rep = (q) => (b, c) => b.run("set session_replication_role = replica; " + q(c));
  eq(await Promise.all([ver(rep(() => "update pts_hml.janelas set fim = now() - interval '1 minute'"), "sem_janela", /ainda NÃO foi acionado.*Nenhuma janela aberta/), ver(rep((c) => `update pts_hml.ordens set expira_em = now() - interval '1 minute' where ordem_id = '${c}'`), "ordem_vencida", /só com novo pedido/)]), ["pendente", "pendente"]);
  eq(await ver(rep((c) => `update pts_hml.ordens set estado = 'impedida' where ordem_id = '${c}'`), "ordem_impedida", /reabrir/), "impedida"); eq(await ver(rep((c) => `update pts_hml.ordens set estado = 'cancelada' where ordem_id = '${c}'`), "ordem_cancelada", /cancelada na Central/), "cancelada");
  eq(await ver(rep(() => `update pts_hml.config set valor = jsonb_set(valor, '{dev1-claude,custo_brl_acionamento}', '1') where chave = 'central_politica'`), "orcamento", /orçamento/), "pendente");
});
test("CR-15 M-5: disparo recusado (HTTP 500) fica com a retomada automática da Central: a nativa não dispara em dobro e diz quando", async () => {
  const b = await banco(), p = pedido(b); A.responder(() => new Response("erro", { status: 500 })); await conversar(b, p, PEDIDO); const i = intencao(b, p); assert.equal(i.motivo_codigo, "retomada_da_central"); assert.ok(i.retomar_em); A.responder(() => new Response("{}", { status: 200 }));
  A.passar(b, 11); await conversar(b, p, "prossiga", modelo("Certo.")); eq(await enc(b).retomar(), []); eq([conta(b, p).fire, A.saidas()], [1, 1]);
  A.passar(b, 60); await A.ciclo(b); eq([conta(b, p).fire, A.saidas()], [2, 2], "a retomada é a da Central"); const x = await conversar(b, p, "prossiga", modelo("Certo.")); assert.match(x.resposta, /emitida e D1 acionado/); eq([conta(b, p).ord, conta(b, p).fire, intencao(b, p).estado], [1, 2, "acionada"]);
});
