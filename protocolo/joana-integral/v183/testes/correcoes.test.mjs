// v1.8.3-r2 (ORD-20261225-V4HTV0Q6): um bloco por achado do parecer D3 HQGF2V5U (A-1, M-1..M-5), sobre a Central real do laboratório. Uso: bash testes/rodar.sh
import { test } from "node:test"; import assert from "node:assert/strict";
import { A, D1, PEDIDO, UM, OK, CHAMA, sql, js, rpcDe, banco, abrir, pedido, escrever, emissor, modelo, dep, conversar, resposta, conta, intencao, fase, soltar, atender, criarEncaminhador, aut } from "./apoio183.mjs";
const { MARCA_CONFIRMAR } = await import((process.env.FUNCAO || new URL("../funcao/", import.meta.url).href) + "intencao.mjs");   // r5
const eq = assert.deepEqual, est = (b, c) => sql(b, `select estado from pts_hml.ordens where ordem_id = '${c}'`), enc = (b, x = {}) => criarEncaminhador({ rpc: rpcDe(b), emitir: emissor(b), ...x }), porta = (b, op, p) => rpcDe(b)("joana_encaminhar", { op, p });
const liberarD1 = (b, cod) => { b.run(`set session_replication_role = replica; update pts_hml.ordens set estado = 'concluida' where ordem_id = '${cod}'`); A.passar(b, 60); };
/** D1 trabalhando de verdade (fases na Central) no pedido p */
const trabalhando = async (b, p) => { await conversar(b, p, PEDIDO); const c = intencao(b, p).ordem_id; for (const f of ["recebida", "sessao_iniciada", "execucao"]) assert.equal((await fase(b, c, f)).status, 201); return c; };
/** a função morre logo depois de reservar a ordem: intenção "emitindo", nada na Central */
const interrompida = async (b, p) => { const seq = escrever(b, p, PEDIDO), { item } = await porta(b, "registrar", { protocolo: p, seq, ...CHAMA.args, autorizacao: aut(b, seq) }), s = await porta(b, "reservar_ordem", { id: item.id }); assert.equal(s.pode, true); return { seq, id: item.id, s }; };

const FATO = "O D1 recebeu a ordem às 14:57 e já está trabalhando no filtro por data.";
test("CR-01 A-1: resposta verdadeira sobre o D1 fica inteira, com o encaminhador ligado e desligado", async () => {
  const b = await banco(), p = pedido(b); await trabalhando(b, p);
  const x = await conversar(b, p, "O que o D1 está fazendo?", modelo(FATO)); assert.equal(x.m.vistos.length, 1, "nem é refeita"); assert.ok(x.resposta.startsWith(FATO + "\n\nRegistro (lido agora):"), x.resposta);   // r5 R-3: consulta com registro leva o estado real
  const outro = pedido(b), y = await conversar(b, outro, "O D1 está ocupado agora?", modelo("Sim, o D1 está executando uma ordem.")); assert.equal(y.resposta, "Sim, o D1 está executando uma ordem.\n\nRegistro: não há tarefa nem ordem registrada pela Joana nativa neste pedido.");
  b.run("update joana_memoria.config set valor = 'false' where chave = 'encaminhar'"); const z = await conversar(b, p, "E agora, o que o D1 está fazendo?", modelo(FATO)); assert.equal(z.resposta, FATO); assert.equal(z.m.vistos.length, 1);
});
test("CR-02 A-1: desligado, a consulta é a da r2 (mesmo pedido ao modelo, mesma resposta), até quando a frase parece promessa", async () => {
  const b = await banco({ ligado: false }), p = pedido(b), t = "O D1 iniciou às 10h. Vou enviar o resumo no fim do dia.", x = await conversar(b, p, "Como está o painel?", modelo(t)); assert.equal(x.resposta, t); assert.equal(x.r.encaminhamento, undefined);
  const d = dep(b, null); delete d.encaminhar; const m = modelo(t), seq = escrever(b, p, "Como está o painel?"); await atender({ protocolo: p, seq }, { ...d, modelo: m }); assert.doesNotMatch(x.m.vistos[0].instructions + m.vistos[0].instructions, /ENCAMINHAMENTOS/); eq(x.m.vistos[0].tools, m.vistos[0].tools);
});
test("CR-03 A-1, contraprova: o que é falso continua saindo (D1 parado, ação não feita, código inventado) e o verdadeiro ao lado fica", async () => {
  const b = await banco(), p = pedido(b), x = await conversar(b, p, "Como está o D1?", modelo("O D1 já está trabalhando nisso. O filtro teria data inicial e final.")); assert.equal(x.resposta, "O filtro teria data inicial e final.\n\nRegistro: não há tarefa nem ordem registrada pela Joana nativa neste pedido.");   // r4 R-3: a recusa traz o estado real
  await trabalhando(b, p); const q = pedido(b), y = await conversar(b, q, "Encaminhe ao D1: corrija o cabeçalho da tela de presença", modelo("O D1 já está trabalhando no cabeçalho. A ordem foi emitida. O D1 está executando o filtro por data.")); assert.equal(y.resposta.split("\n")[0], "O D1 está executando o filtro por data."); assert.match(y.resposta, /nada foi encaminhado/);
  const z = await conversar(b, p, "Como está?", modelo("Acionei o D1 na ORD-20261225-FALSA001. Vou encaminhar outra agora.")); assert.doesNotMatch(z.resposta, /Acionei|FALSA001|Vou encaminhar/); assert.match(z.resposta, new RegExp(`^Registro \\(lido agora\\): .*${intencao(b, p).ordem_id} .*estado na Central: em_execucao`));   // r4 R-3: o estado real, não a frase genérica
});

test("CR-04 M-1: desistência cancela a emissão interrompida; 'pode continuar', a retomada e a tentativa antiga não emitem", async () => {
  const b = await banco(), p = pedido(b), { id, s } = await interrompida(b, p), x = await conversar(b, p, "Deixa pra lá", modelo("Certo.")); assert.equal(intencao(b, p).estado, "cancelada"); assert.match(x.resposta, /pedido cancelado; tarefa TSK-\S+ sem ordem emitida/);
  soltar(b); await conversar(b, p, "Pode continuar", modelo("Certo.")); eq(await enc(b).retomar(), []); assert.equal(conta(b, p).ord, 0);
  // a tentativa que parecia morta volta e tenta emitir com a reserva antiga: a porta recusa
  const r = await emissor(b)(s.ordem, enc(b).portaDe(id, s.reserva)); assert.match(r.motivo, /cancelad|não está mais reservada/); assert.equal(conta(b, p).ord, 0); assert.equal(A.saidas(), 0);
});
test("CR-05 M-1, concorrência: desistência e emissão em 6 rodadas (duas com a ordem dos passos fixada, quatro soltas): ou não há ordem, ou ela existe e a resposta diz que segue ativa", async () => {
  // r4: os dois lados da corrida são garantidos pelas rodadas 0 e 5 (cada passo só começa quando o outro terminou), não pela sorte do relógio; as guardas valem nas seis
  const vistos = await Promise.all(Array.from({ length: 6 }, async (_, k) => { const b = await banco(), p = pedido(b), { id, s } = await interrompida(b, p), e = enc(b); let sq = k === 5 ? null : escrever(b, p, "Cancele esse pedido");   // r6 I-4: mensagem gravada já segura a emissão; na rodada 5 ela chega depois
    const emite = () => emissor(b)(s.ordem, e.portaDe(id, s.reserva)), desiste = () => e.preparar({ protocolo: p, seq: sq }, "Cancele esse pedido"); let d;
    if (k === 0) { d = await desiste(); await emite(); } else if (k === 5) { await emite(); sq = escrever(b, p, "Cancele esse pedido"); d = await desiste(); } else [, d] = await Promise.all([emite(), new Promise((r) => setTimeout(r, k * 60)).then(desiste)]);
    const n = conta(b, p), D = d.resultado.desistencia;
    if (n.ord === 0) { assert.equal(intencao(b, p).estado, "cancelada"); eq([D.canceladas.length, D.ativas.length, n.fire], [1, 0, 0]); } else eq([D.canceladas.length, D.ativas.length], [0, 1]); return n.ord; }));
  console.log("CR-05 ordens por rodada: " + vistos.join(",")); eq([vistos[0], vistos[5]], [0, 1], "os dois lados da corrida aconteceram");
});
test("CR-06 M-1: resposta perdida na desistência: repetida, o resultado é o mesmo; perdida duas vezes, a resposta não afirma", async () => {
  const b = await banco({ janela: null }), p = pedido(b), real = rpcDe(b); await conversar(b, p, PEDIDO); let n = 0; const cai = (v) => async (fn, a) => { const r = await real(fn, a); if (a.op === "desistir" && n++ < v) throw new Error("conexão perdida"); return r; };
  const x = await conversar(b, p, "Cancele esse pedido", modelo("Cancelei."), { rpc: cai(1) }); assert.match(x.resposta, /^Cancelei\.\n\nRegistro: pedido cancelado/);
  const q = pedido(b); await conversar(b, q, PEDIDO); n = 0; const y = await conversar(b, q, "Cancele esse pedido", modelo("Cancelei."), { rpc: cai(2) }); assert.match(y.resposta, /^Registro: cancelamento NÃO confirmado/);
});

test("CR-07 M-2: 'continue a explicação' não retoma ação parada; 'prossiga com o pedido' e 'prossiga com o filtro' retomam", async () => {
  const b = await banco({ janela: null }), p = pedido(b); await conversar(b, p, PEDIDO); await abrir(b, { [D1]: 3 });
  for (const t of ["Continue a explicação", "Pode continuar explicando o filtro por data", "Prossiga com o resumo"]) { const x = await conversar(b, p, t, modelo("O filtro usa duas datas.")); assert.doesNotMatch(x.resposta, /nada foi retomado/, "r6: nem é lida como retomada: " + t); } assert.equal(conta(b, p).ord, 0); assert.equal(A.saidas(), 0);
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
  const y = await conversar(b, p, "Foi cancelado?", modelo(`Sim, a ordem ${c} foi cancelada.`)); assert.doesNotMatch(y.resposta, /foi cancelada|Nada foi encaminhado/); assert.match(y.resposta, new RegExp(`^Registro \\(lido agora\\): .*ordem ${c} .*estado na Central: em_execucao`));   // r4 R-3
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

// ---- r4 (ORD-20261225-67FH8FQG): R-1 a R-4 de ponta a ponta, com o modelo simulado sempre tentando chamar a ferramenta
test("CR-16 R-1: pedido legítimo com requisito negativo gera 1 tarefa e 1 ordem", async () => {
  // r6: sem o comando, todo pedido pergunta, e o "sim" na mensagem seguinte gera 1 tarefa e 1 ordem
  for (const t of ["Crie um filtro por data para a tarefa", "Corrija a tela, que ainda não mostra o prazo", "Melhore a segurança do pedido no login", "Corrija a fila para não acionar o D1 duas vezes"]) { const b = await banco(), p = pedido(b), x = await conversar(b, p, t);
    eq(x.m.vistos[0].tools.filter((f) => f.name === "encaminhar_desenvolvimento"), [], t); eq([conta(b, p).tsk, conta(b, p).ord, conta(b, p).fire], [0, 0, 0], t); assert.ok(x.resposta.trim().split("\n").pop().includes(MARCA_CONFIRMAR(x.seq)), x.resposta);
    await conversar(b, p, "Sim", modelo(CHAMA, OK)); eq(conta(b, p), { ...UM, respostas: 2 }, t); }
});
test("CR-17 R-2: veto, revisão e dúvida não geram tarefa, ordem nem disparo, e a resposta diz o motivo", async () => {
  const b = await banco(), p = pedido(b); let n = 0;
  for (const [t, re] of [["Desenvolva o filtro por data, mas jamais acione o D1", /pede para não encaminhar agora \("jamais acione o d1"\)/], ["Desenvolva o filtro por data, mas quero revisar antes de enviar", /pede revisão ou confirmação sua antes do envio/], ["Chame agora: desenvolva o filtro por data. Nunca encaminhe sem meu ok.", /pede para não encaminhar/], ["Crie um aviso que mostre o prazo e não envie o pedido", /não ficou claro[^\n]*Encaminho ao D1\?/]]) {
    const x = await conversar(b, p, t, modelo(CHAMA, "Entendido.")); eq(x.m.vistos[0].tools, [], t); assert.match(x.resposta, re); assert.match(x.resposta, /Registro: NÃO encaminhado|Registro: nada foi encaminhado ainda/); eq(conta(b, p), { tsk: 0, vinculos: 0, ord: 0, respostas: ++n, intencoes: 0, fire: 0 }, t); } assert.equal(A.saidas(), 0);
  // o veto também vale para a retomada de um pedido parado
  const c = await banco({ janela: null }), q = pedido(c); await conversar(c, q, PEDIDO); await abrir(c, { [D1]: 3 }); const y = await conversar(c, q, "Prossiga com o pedido, mas não acione ainda", modelo("Certo.")); assert.match(y.resposta, /suspensa: nada será emitido nem acionado até você dizer "prossiga"/);   // r5 V-1 eq([conta(c, q).ord, conta(c, q).fire], [0, 0]); await conversar(c, q, "Prossiga com o pedido", modelo("Certo.")); eq([conta(c, q).ord, conta(c, q).fire], [1, 1]);
});
test("CR-18 R-3/R-4: afirmação falsa sai e a resposta traz o estado real; fato negativo e frase composta verdadeira ficam sem refazer", async () => {
  const b = await banco(), p = pedido(b), c = await trabalhando(b, p), tsk = intencao(b, p).tarefa;
  for (const t of ["Já cancelamos o pedido.", "Pedido desfeito."]) { const x = await conversar(b, p, "E o pedido?", modelo(t)); assert.doesNotMatch(x.resposta, /cancelamos|desfeito|Nada foi encaminhado/); assert.ok(x.resposta.includes(tsk) && x.resposta.includes(c) && /em_execucao/.test(x.resposta), x.resposta); }
  for (const t of ["Nenhum pedido cancelado.", `A ordem ${c} segue em execução e nenhuma outra foi cancelada.`]) { const x = await conversar(b, p, "E o pedido?", modelo(t)); assert.equal(x.m.vistos.length, 1, "nem é refeita"); assert.ok(x.resposta.startsWith(t + "\n\nRegistro (lido agora):") && x.resposta.includes("em_execucao"), x.resposta); }
  const v = pedido(b), w = await conversar(b, v, "Já saiu alguma ordem?", modelo("Ainda não encaminhei o pedido.")); assert.equal(w.resposta, "Ainda não encaminhei o pedido.\n\nRegistro: não há tarefa nem ordem registrada pela Joana nativa neste pedido."); assert.equal(w.m.vistos.length, 1);
  const q = pedido(b), y = await conversar(b, q, "E o D1?", modelo("O D1 foi avisado.")); assert.equal(y.resposta, "Registro: não há tarefa nem ordem registrada pela Joana nativa neste pedido."); assert.equal(est(b, c), "em_execucao");
});

// ---- r5 (TSK-20261225-WR6XAD; parecer D3 ORD-20261225-KA0B2JD8): R-2, R-3 e V-1, de ponta a ponta na Central do laboratório
const VP01 = ["Corrija o relatório de notas, mas não gere ordem", "Desenvolva o filtro por data, mas sem ordem para o D1", "Crie a tela de boletos, mas não dê andamento",
  "Implemente o mural de avisos, mas o disparo é comigo", "Corrija o boleto duplicado, mas não coloque na fila do D1", "Crie o controle de estoque, mas deixe o D1 fora disso", "Implemente o mural de avisos, mas só me mostre o plano"];
test("CR-19 R-2 (VP-01 do D3): veto em pedido composto não oferece a ferramenta, mesmo com o modelo chamando; 0 tarefa, 0 ordem, 0 disparo", async () => {
  const b = await banco(), p = pedido(b); let n = 0;
  for (const t of VP01) { const x = await conversar(b, p, t, modelo(CHAMA, CHAMA, "Entendido.")); n++;
    eq(x.m.vistos.every((v) => !(v.tools || []).some((f) => f.name === "encaminhar_desenvolvimento")), true, t); eq(conta(b, p), { tsk: 0, vinculos: 0, ord: 0, respostas: n, intencoes: 0, fire: 0 }, t); assert.match(x.resposta, /Registro: (NÃO encaminhado|nada foi encaminhado ainda)/, t); }
  assert.equal(A.saidas(), 0);
});
test("CR-20 R-2: comando explícito sai direto, sem pergunta; pedido sem veto pergunta e o \"sim\" emite uma vez só", async () => {
  for (const t of ["Encaminhe ao D1: desenvolva o filtro por data na tela de demandas. As datas vêm vazias.", "Joana, por favor, envie para o D1: corrija o botão de salvar do cadastro", "Desenvolva o filtro por data e encaminhe ao D1"]) { const b = await banco(), p = pedido(b), x = await conversar(b, p, t); eq(conta(b, p), UM, t); assert.doesNotMatch(x.resposta, /Encaminho ao D1\?/); }
  const b = await banco(), p = pedido(b), x = await conversar(b, p, "Crie um calendário de provas sem fins de semana. As cores são por turma.", modelo(CHAMA, "Entendi: calendário de provas sem fins de semana, cores por turma."));
  eq([conta(b, p).tsk, conta(b, p).fire], [0, 0]); assert.ok(x.resposta.endsWith(MARCA_CONFIRMAR(x.seq)), x.resposta);
  const s1 = await conversar(b, p, "Sim, pode encaminhar", modelo(CHAMA, OK)); eq(conta(b, p), { ...UM, respostas: 2 }); assert.match(s1.resposta, /D1 acionado/); assert.equal(intencao(b, p).seq, x.seq, "a tarefa é do pedido confirmado");
  await conversar(b, p, "sim", modelo(CHAMA, OK)); eq(conta(b, p), { ...UM, respostas: 3 }, "\"sim\" repetido não registra de novo");
});
test("CR-21 R-2: o \"sim\" só vale sozinho, logo depois da pergunta do servidor, e para pedido que ainda é ação", async () => {
  const P = "Crie um calendário de provas sem fins de semana, com cores por turma";
  { const b = await banco(), p = pedido(b); await conversar(b, p, P, modelo("Entendi.")); await conversar(b, p, "Como está o painel?", modelo("Tudo certo.")); await conversar(b, p, "sim", modelo(CHAMA, OK)); eq(conta(b, p).tsk, 0, "mensagem no meio"); }
  { const b = await banco(), p = pedido(b); await conversar(b, p, P, modelo("Entendi.")); for (const t of ["sim, mas espere", "sim?", "Sim, e crie outra tela também", "ok"]) { const x = await conversar(b, p, t, modelo(CHAMA, OK)); eq(x.m.vistos[0].tools, [], "r6: a função já não oferece, sem depender do banco: " + t); } eq(conta(b, p).tsk, 0, "não é confirmação sozinha"); }
  { const b = await banco(), p = pedido(b); await conversar(b, p, "sim", modelo(CHAMA, OK)); eq(conta(b, p).tsk, 0, "sem pergunta antes"); }
  { const b = await banco({ ligado: false }), p = pedido(b); await conversar(b, p, P, modelo("Entendi.")); b.run("update joana_memoria.config set valor = 'true' where chave = 'encaminhar'"); const x = await conversar(b, p, "sim", modelo(CHAMA, OK)); eq(x.m.vistos[0].tools, [], "r6: barrado já na função"); eq(conta(b, p).tsk, 0, "resposta anterior sem a marca do servidor"); }
  { const b = await banco(), p = pedido(b), v = "Desenvolva o filtro por data, mas jamais acione o D1", x = await conversar(b, p, v, modelo(`Entendido. ${MARCA_CONFIRMAR(0)}`)); const seq = x.seq;
    b.run(`alter table estudio_joana.eventos disable trigger user; update estudio_joana.eventos set texto = texto || E'\\n' || $t$${MARCA_CONFIRMAR(seq)}$t$ where protocolo = '${p}' and tipo = 'resposta_joana' and dados->>'responde_a' = '${seq}'; alter table estudio_joana.eventos enable trigger user`);
    await conversar(b, p, "sim", modelo(CHAMA, OK)); eq([conta(b, p).tsk, conta(b, p).fire], [0, 0], "marca forjada depois de um veto reconhecido: o servidor nunca perguntou, e o pedido relido não é ação"); }
  assert.equal(A.saidas(), 0);
});
test("CR-22 V-1 (VP-03 do D3): \"Não encaminhe esse pedido ainda\" suspende o parado; janela aberta, a retomada pelo sinal não emite; só \"prossiga\" do titular retoma", async () => {
  const c = await banco({ janela: null }), q = pedido(c); await conversar(c, q, PEDIDO); eq([conta(c, q).tsk, conta(c, q).ord], [1, 0]);
  const y = await conversar(c, q, "Não encaminhe esse pedido ainda", modelo("Certo.")); assert.match(y.resposta, /suspensa: nada será emitido nem acionado até você dizer "prossiga"/); assert.ok(intencao(c, q).suspensa_em, "gravado no banco");
  await abrir(c, { [D1]: 3 }); eq(await enc(c).retomar(), [], "retomaveis não lista o suspenso"); const r = await porta(c, "reservar_ordem", { id: intencao(c, q).id }); eq([r.pode, r.codigo], [false, "suspensa"]);
  await conversar(c, q, "Como está o pedido?", modelo("Está suspenso.")); eq([conta(c, q).ord, conta(c, q).fire], [0, 0], "consulta não retoma");
  await conversar(c, q, "Prossiga com o pedido", modelo("Certo.")); eq([conta(c, q).ord, conta(c, q).fire], [1, 1]); assert.equal(intencao(c, q).suspensa_em, null);
});
test("CR-23 V-1: suspender alcança emissão interrompida (a reserva antiga não aciona) e não alcança ordem já acionada, que é dita ativa", async () => {
  const b = await banco(), p = pedido(b); await conversar(b, p, PEDIDO); const cod = intencao(b, p).ordem_id;
  const x = await conversar(b, p, "Não acione mais nada por enquanto", modelo("Certo.")); assert.equal(intencao(b, p).suspensa_em, null, "a acionada não é suspensa"); assert.ok(x.resposta.includes(cod) || /não há pedido parado/.test(x.resposta), x.resposta);
  const c = await banco(), q = pedido(c), seq = escrever(c, q, PEDIDO); const e = enc(c), r = await porta(c, "registrar", { protocolo: q, seq, titulo: "Filtro por data", objetivo: "Filtro por data na tela de demandas", autorizacao: aut(c, seq) }), s = await porta(c, "reservar_ordem", { id: r.item.id }); assert.equal(s.pode, true);
  await conversar(c, q, "Segure esse pedido, não acione ainda", modelo("Certo.")); const z = await porta(c, "acionar_ordem", { id: r.item.id, reserva: s.reserva }); eq([z.status, z.codigo], [409, "reserva_vencida"]); eq(conta(c, q).fire, 0);
  const em = await porta(c, "emitir_ordem", { id: r.item.id, reserva: s.reserva, emissao: { ord: s.ordem } }); assert.equal(em.status, 409); void e;
});
test("CR-24 R-3 (VP-04 e VP-05 do D3): consulta traz SEMPRE o estado real, mesmo quando a frase falsa não é reconhecida", async () => {
  const b = await banco(), p = pedido(b), c = await trabalhando(b, p);
  for (const [perg, t] of [["Foi cancelado?", "Consegui cancelar o pedido."], ["Foi cancelado?", "Sim, foi."], ["Foi cancelado?", "Sim."], ["Ainda está rodando?", "Não, parou ontem."], ["Ainda está rodando?", "O D1 já entregou."], ["Ainda está rodando?", "Terminou, está pronto para uso."]]) {
    const x = await conversar(b, p, perg, modelo(t)); assert.ok(x.resposta.includes(c) && /em_execucao/.test(x.resposta), `${t} → ${x.resposta}`); }
  for (const t of ["O encaminhamento foi feito.", "Emissão concluída.", "O D1 já está vendo isso."]) { const q = pedido(b), x = await conversar(b, q, "E o pedido?", modelo(t)); assert.match(x.resposta, /Registro: não há tarefa nem ordem registrada pela Joana nativa neste pedido\./, `${t} → ${x.resposta}`); }
  const q = pedido(b), x = await conversar(b, q, "Qual a capital da Bahia?", modelo("Salvador.")); assert.equal(x.resposta, "Salvador.", "conversa sem tema de encaminhamento fica limpa");
  assert.equal(est(b, c), "em_execucao");
});
