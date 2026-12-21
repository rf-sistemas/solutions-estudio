// D8 · integração D1 × D4 × D7 em LABORATÓRIO (21/12/2026) — ver ../LEIA-ME.md. Rodar: bash bin/rodar-integrado.sh
// Duas famílias de teste:
//   "COMO ESTÁ (achado)" → mostra a incompatibilidade com o código dos donos exatamente como está; passa enquanto o defeito existir
//                          (se o dono corrigir, o teste falha e avisa que o achado fechou).
//   os demais            → o fluxo com as CORREÇÕES propostas (correcoes/), aplicadas só no laboratório.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { montar } from "../lab-integrado.mjs";

const AQUI = new URL("..", import.meta.url).pathname;
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const marca = () => Date.now().toString(36).toUpperCase();
const RESP = (seq) => new RegExp(`^\\[LAB D8\\] resposta simulada à mensagem seq ${seq}\\.$`);
let L;
before(async () => { L = await montar(); await L.ligarIntegral(true); });
const achados = {};   // o que cada teste observou (vai para observado.json, ao lado da saída)
after(async () => { await L?.fechar(); writeFileSync(join(process.env.SAIDA_BANCO, "..", `observado-${process.env.D4_PAGINA || "v4"}.json`), JSON.stringify(achados, null, 2) + "\n"); });

async function aguardar(cond, ms = 10000, passo = 100) { const fim = Date.now() + ms; for (;;) { const v = await cond(); if (v) return v; if (Date.now() > fim) return v; await espera(passo); } }
const respostasDe = async (prot) => (await L.eventos(prot)).filter((e) => e.tipo === "resposta_joana");
const recebimento = async (seq) => (await L.sql("select situacao, resposta::int from estudio_joana.recebimento where evento = $1", [seq]))[0];
const chamada = async (prot, seq) => (await L.sql("select tentativas, concluida_em is not null as concluida, devolvida_em is not null as devolvida, motivo from joana_memoria.chamadas where protocolo = $1 and seq_origem = $2", [prot, seq]))[0];
const correcao = (f) => L.sql(readFileSync(join(AQUI, "correcoes", f), "utf8"));
async function aplicarCorrecaoD1() { await correcao("C3-d1-resposta-por-mensagem.sql"); await correcao("C3b-d4-resposta-ligada.sql"); }

test("I-01 banco: a Joana integral do D1 (v1 → implantado → v1.1) entra sobre o D4 v5.4 e o D4 v5.4 reaplica sobre ela (as duas ordens)", () => {
  const s = readFileSync(process.env.SAIDA_BANCO, "utf8");
  assert.doesNotMatch(s, /^FALHA/m, s);
  for (const k of ["joana_integral_v1.sql", "apoio-implantado", "implantado-funcoes", "implantado-prova_eventos", "joana_integral_v1_1_tst.sql", "D4 v5.4 reaplicado"]) assert.match(s, new RegExp(k), k);
});

test("I-02 COMO ESTÁ (achado C-1): a resposta da Joana integral é RECUSADA pela porta do D4 v5.x (só o login da Joana responde) → a tela mostra falha e a mensagem fica sem resposta", async () => {
  L.fx.modo = "como_esta"; L.fx.resultados.length = 0;
  const { p, erros, sair } = await L.pagina("ana");
  const { prot, seq } = await L.enviar(p, `Joana, pergunta 1 do I-02 (${marca()}).`);
  await L.ocioso(); await aguardar(() => L.fx.resultados.some((r) => r.seq === seq), 8000);
  const r = L.fx.resultados.find((x) => x.seq === seq);
  assert.equal(r.feito, false); assert.match(r.motivo, /responder 403: só o login próprio da Joana/);
  await p.waitForFunction((pr) => (document.querySelector(`.ec-cartao[data-protocolo="${pr}"] .ec-rot`) || {}).dataset?.estado === "falha", prot, { timeout: 8000 });
  assert.equal((await respostasDe(prot)).length, 0, "nada gravado na cadeia");
  const c = await chamada(prot, seq); assert.equal(c.concluida, false); assert.match(c.motivo, /403/);
  assert.equal((await recebimento(seq)).situacao, "pendente", "a mensagem continua na caixa da Joana (caminho atual)");
  assert.deepEqual(erros, []); await sair();
});

test("I-03 texto (com C-1 e C-3): a Joana integral responde pela porta do D4 ligada à mensagem; a tela mostra trechos e a definitiva, uma bolha, medição pela seq; a caixa do ChatGPT fica 'respondida'", async () => {
  L.fx.modo = "corrigido"; await aplicarCorrecaoD1();
  const { p, erros, sair } = await L.pagina("ana");
  const { prot, seq } = await L.enviar(p, `Joana, pergunta do I-03 (${marca()}).`);
  await L.esperarBolha(p, RESP(seq));
  await p.waitForFunction((pr) => (document.querySelector(`.ec-cartao[data-protocolo="${pr}"] .ec-rot`) || {}).dataset?.estado === "concluida", prot, { timeout: 8000 });
  const rs = await respostasDe(prot); const minha = rs.filter((e) => Number(e.dados?.responde_a) === seq);
  assert.equal(minha.length, 1, JSON.stringify(rs)); assert.match(minha[0].texto, RESP(seq));
  assert.deepEqual(await recebimento(seq), { situacao: "respondida", resposta: minha[0].seq });
  assert.equal((await chamada(prot, seq)).concluida, true);
  assert.equal((await L.bolhas(p)).filter((t) => RESP(seq).test(t)).length, 1, "uma bolha só");
  await p.waitForFunction((s) => EstudioJoanaRapida.medidas().some((m) => m.seq_mensagem === s && m.seq_resposta != null), seq, { timeout: 6000 });
  const m = (await p.evaluate(() => EstudioJoanaRapida.medidas())).find((x) => x.seq_mensagem === seq);
  assert.equal(m.seq_resposta, minha[0].seq); assert.equal(m.via, "realtime", JSON.stringify(m)); assert.ok(m.dentro_da_meta, JSON.stringify(m));
  // a Joana pelo ChatGPT, se pegar a mesma mensagem depois, não duplica (responde_a já respondida)
  const dup = await L.joana.estudio_responder({ protocolo: prot, texto: "Resposta do caminho atual (não deve entrar).", responde_a: seq });
  assert.equal(dup.ja_respondida, true); assert.equal((await respostasDe(prot)).length, rs.length);
  assert.deepEqual(erros, []); await sair();
});

test("I-04 TEXTO, IMAGEM e NOVO TEXTO no mesmo protocolo: três mensagens na mesma DEM, cada uma com a SUA resposta; a imagem chega com o mesmo SHA-256 — mas a Joana integral não a vê (achado C-2)", async () => {
  L.fx.modo = "corrigido"; await aplicarCorrecaoD1(); L.fx.contextos.length = 0;
  const { p, erros, sair } = await L.pagina("ana");
  const m1 = await L.enviar(p, `Joana, texto 1 do I-04 (${marca()}).`);
  await L.esperarBolha(p, RESP(m1.seq));
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFklEQVR4nGP8z8Dwn4GBgYGJgYGBAQAh9gIDXb5NAQAAAABJRU5ErkJggg==", "base64");
  const sha = createHash("sha256").update(png).digest("hex");
  const m2 = await L.enviar(p, `Joana, segue a tela do problema (I-04, ${marca()}).`, { arquivo: { name: "tela-i04.png", mimeType: "image/png", buffer: png } });
  await L.esperarBolha(p, RESP(m2.seq));
  const m3 = await L.enviar(p, `Joana, e um texto novo depois da imagem (I-04, ${marca()}).`);
  await L.esperarBolha(p, RESP(m3.seq));
  assert.equal(m2.prot, m1.prot); assert.equal(m3.prot, m1.prot, "continuidade na MESMA DEM");
  assert.ok(m1.seq < m2.seq && m2.seq < m3.seq);
  const anexos = await L.sql("select sha256, seq_evento::int from estudio_joana.anexos where protocolo = $1", [m1.prot]);
  assert.deepEqual(anexos.map((a) => [a.sha256, a.seq_evento]), [[sha, m2.seq]], "a imagem fica na mensagem 2, com o mesmo SHA-256");
  for (const m of [m1, m2, m3]) {
    const r = (await respostasDe(m.prot)).filter((e) => Number(e.dados?.responde_a) === m.seq);
    assert.equal(r.length, 1, `mensagem ${m.seq}`); assert.equal((await recebimento(m.seq)).situacao, "respondida");
  }
  for (const m of [m1, m2, m3]) assert.equal((await L.bolhas(p)).filter((t) => RESP(m.seq).test(t)).length, 1, `uma bolha para ${m.seq}`);
  // C-2: o contexto que a função do D1 manda ao modelo para a mensagem 2 não tem a imagem (nem o nome, nem o SHA-256)
  const ctx2 = L.fx.contextos.find((c) => c.seq === m2.seq);
  assert.ok(ctx2, "contexto da mensagem 2"); assert.ok(!JSON.stringify(ctx2).includes(sha) && !/tela-i04\.png|anexo/.test(JSON.stringify(ctx2.conversa)), "a imagem apareceu no contexto (achado C-2 fechou)");
  await p.waitForFunction((ss) => ss.every((s) => EstudioJoanaRapida.medidas().some((x) => x.seq_mensagem === s && x.seq_resposta != null)), [m1.seq, m2.seq, m3.seq], { timeout: 8000 }).catch(() => {});
  const medidas = await p.evaluate(() => EstudioJoanaRapida.medidas());
  for (const m of [m1, m2, m3]) assert.ok(medidas.some((x) => x.seq_mensagem === m.seq && x.seq_resposta != null), `medição da mensagem ${m.seq}: ` + JSON.stringify({ m1, m2, m3, medidas }));
  assert.deepEqual(erros, []); await sair();
});

test("I-05 COMO ESTÁ (achado C-3): duas mensagens SEGUIDAS no mesmo protocolo antes da 1ª resposta → a 2ª fica SEM resposta e mesmo assim é marcada 'respondida' (some também da caixa do ChatGPT)", async () => {
  // as correções C-3/C-3b são desfeitas só neste teste: banco do D1 e do D4 como estão + porta do D4 aceitando (C-1)
  await correcao("C3-d1-resposta-por-mensagem-volta.sql"); await correcao("C3b-d4-resposta-ligada-volta.sql");
  try {
    L.fx.modo = "corrigido"; L.fx.atraso_ms = 250; L.fx.resultados.length = 0;
    const { p, sair } = await L.pagina("ana");
    const m1 = await L.enviar(p, `Joana, primeira de duas seguidas (I-05, ${marca()}).`);
    const m2 = await L.enviar(p, `Joana, segunda logo em seguida (I-05, ${marca()}).`);
    assert.equal(m1.prot, m2.prot);
    await aguardar(async () => L.fx.resultados.filter((r) => [m1.seq, m2.seq].includes(r.seq)).length >= 2, 15000); await L.ocioso();
    const rs = await respostasDe(m1.prot);
    assert.equal(rs.length, 1, "achado C-3 fechou: as duas foram respondidas " + JSON.stringify(rs.map((e) => e.dados)));
    const respondida = Number(rs[0].dados?.responde_a), perdida = respondida === m1.seq ? m2.seq : m1.seq;
    assert.ok(perdida > respondida, "a perdida é a que chegou depois da mensagem respondida");
    assert.ok(rs[0].seq > perdida, "a resposta foi gravada depois da mensagem perdida");
    const rec = await recebimento(perdida);
    assert.deepEqual(rec, { situacao: "respondida", resposta: rs[0].seq }, "a perdida aparece como respondida pela resposta de outra mensagem");
    achados["I-05"] = { m1: m1.seq, m2: m2.seq, resposta: rs[0].seq, responde_a: respondida, perdida, resultados: L.fx.resultados.filter((r) => [m1.seq, m2.seq].includes(r.seq)) };
    await sair();
  } finally { L.fx.atraso_ms = 60; await aplicarCorrecaoD1(); }
});

test("I-06 mensagens SIMULTÂNEAS (com C-3/C-3b): duas seguidas no mesmo protocolo e duas pessoas ao mesmo tempo → no BANCO cada mensagem com a sua resposta, nenhuma duplicada; nenhum rascunho na tela de outra pessoa; a TELA da Ana perde a 2ª resposta (achado C-5)", async () => {
  L.fx.modo = "corrigido"; await aplicarCorrecaoD1(); L.fx.atraso_ms = 250;
  try {
    const A = await L.pagina("ana"), B = await L.pagina("bruno");
    // duas da Ana seguidas (sem esperar a resposta) + uma do Bruno, as três ao mesmo tempo
    const [a1, b1] = await Promise.all([L.enviar(A.p, `Joana, Ana 1 simultânea (I-06, ${marca()}).`), L.enviar(B.p, `Joana, Bruno simultâneo (I-06, ${marca()}).`)]);
    const a2 = await L.enviar(A.p, `Joana, Ana 2 logo depois (I-06, ${marca()}).`);
    assert.equal(a1.prot, a2.prot); assert.notEqual(a1.prot, b1.prot);
    await aguardar(async () => { for (const m of [a1, a2, b1]) if (!(await respostasDe(m.prot)).some((e) => Number(e.dados?.responde_a) === m.seq)) return false; return true; }, 15000);
    await L.ocioso();
    const resp = {};
    for (const m of [a1, a2, b1]) {
      const r = (await respostasDe(m.prot)).filter((e) => Number(e.dados?.responde_a) === m.seq);
      assert.equal(r.length, 1, `uma resposta para ${m.seq}`); resp[m.seq] = r[0].seq;
      assert.deepEqual(await recebimento(m.seq), { situacao: "respondida", resposta: r[0].seq }, `caixa da mensagem ${m.seq}`);
    }
    await L.esperarBolha(B.p, RESP(b1.seq), 10000);
    await espera(6000);   // tempo de sobra para a tela da Ana (leitura de 1 s do D7 + Realtime)
    const bB = await L.bolhas(B.p); assert.ok(!bB.some((t) => RESP(a1.seq).test(t) || RESP(a2.seq).test(t)), "texto da Ana na tela do Bruno");
    const bA = await L.bolhas(A.p); assert.ok(!bA.some((t) => RESP(b1.seq).test(t)), "texto do Bruno na tela da Ana");
    const faltam = [a1, a2].filter((m) => !bA.some((t) => RESP(m.seq).test(t))).map((m) => m.seq);
    const parado = bA.filter((t) => /^\[LAB D8\]/.test(t) && !/\.$/.test(t));
    const med = await A.p.evaluate(() => EstudioJoanaRapida.medidas());
    const medErrada = [a1, a2].filter((m) => { const x = med.find((y) => y.seq_mensagem === m.seq); return !x || x.seq_resposta !== resp[m.seq]; }).map((m) => m.seq);
    achados["I-06"] = { a1: a1.seq, a2: a2.seq, b1: b1.seq, resp, faltam, parado, medErrada, medidas: med.filter((y) => y.protocolo === a1.prot).map((y) => ({ seq_mensagem: y.seq_mensagem, seq_resposta: y.seq_resposta })) };
    assert.ok(faltam.length > 0 || medErrada.length > 0, "achado C-5 fechou: a tela mostrou as duas respostas e mediu cada uma pela sua " + JSON.stringify(achados["I-06"]));
    assert.deepEqual([...A.erros, ...B.erros], []); await A.sair(); await B.sair();
  } finally { L.fx.atraso_ms = 60; }
});

test("I-07 PERDA DE CONEXÃO do aparelho no envio e RECUPERAÇÃO: a mensagem não se perde nem duplica e é respondida depois que a rede volta (achado C-7: sem reenvio automático)", async () => {
  L.fx.modo = "corrigido"; await aplicarCorrecaoD1();
  const novo = process.env.D8_ENCAIXE === "novo";
  const { p, ctx, erros, sair } = await L.pagina("ana");
  const m0 = await L.enviar(p, `Joana, antes da queda (I-07, ${marca()}).`); await L.esperarBolha(p, RESP(m0.seq));
  const texto = `Joana, enviada SEM rede (I-07, ${marca()}).`;
  const antes = (await L.eventos(m0.prot)).length;
  L.rede.fora(true); await ctx.setOffline(true);
  await L.enviar(p, texto, { esperar: false }); await espera(2500);
  assert.equal((await L.eventos(m0.prot)).length, antes, "nada chega ao banco sem rede");
  const telaOffline = await p.evaluate(() => ({ caixa: document.getElementById("txt")?.value || "", guardados: (JSON.parse(localStorage.getItem("sol_joana:envios") || "[]")).length,
    cartaoNaoEnviada: document.querySelectorAll(".ec-pendente").length }));
  assert.equal(telaOffline.guardados, 1, "o envio ficou guardado no aparelho");
  await p.evaluate(() => { window.__reenvio = null; addEventListener("sol-canal-joana:reenvio", (e) => { window.__reenvio = e.detail; }); });
  L.rede.fora(false); await ctx.setOffline(false);
  // sem tocar em nada: o encaixe reenvia sozinho? (C-7)
  let seq = await aguardar(() => L.seqDe(m0.prot, texto), 6000, 300), reenvioManual = false;
  if (novo) assert.ok(seq, "C-7: com o encaixe novo o envio guardado volta sozinho quando a rede volta");
  else assert.equal(seq, null, "achado C-7 fechou: o encaixe do D7 reenviou sozinho");
  if (!seq) { reenvioManual = true; const r = await L.enviar(p, texto); seq = r.seq; }   // a pessoa toca Enviar de novo: mesma chave
  const doTexto = (await L.eventos(m0.prot)).filter((e) => e.texto === texto);
  assert.equal(doTexto.length, 1, "a mensagem entrou uma vez só");
  await aguardar(async () => (await respostasDe(m0.prot)).some((e) => Number(e.dados?.responde_a) === seq), 10000);
  assert.equal((await respostasDe(m0.prot)).filter((e) => Number(e.dados?.responde_a) === seq).length, 1, "respondida uma vez");
  const naTela = await L.esperarBolha(p, RESP(seq), 8000).then(() => true, () => false);
  const depois = await p.evaluate(() => ({ caixa: document.getElementById("txt")?.value || "", reenvio: window.__reenvio, guardados: (JSON.parse(localStorage.getItem("sol_joana:envios") || "[]")).length }));
  achados["I-07"] = { encaixe: novo ? "D8 com C-7" : "o do D7 (3589450)", telaOffline, reenvioManual, respostaNaTela: naTela, depois };
  assert.equal(depois.guardados, 0, "nada fica guardado depois do reenvio");
  if (novo && depois.caixa === texto) {   // a página do D7 ainda mostra o texto na caixa: a pessoa toca Enviar de novo → MESMA chave, nada duplica
    await L.enviar(p, texto); await espera(800);
    achados["I-07"].segundoToque = (await L.eventos(m0.prot)).filter((e) => e.texto === texto).length;
    assert.equal(achados["I-07"].segundoToque, 1, "o 2º toque depois do reenvio automático duplicou a mensagem");
  }
  if (!novo) assert.ok(naTela, "com o reenvio manual a resposta aparece");
  assert.deepEqual(erros.filter((e) => !/Failed to fetch|NetworkError|internetdisconnected/i.test(e)), []); await sair();
});

test("I-08 QUEDA DO REALTIME durante a resposta: a leitura da rota (D7 1.1.0) entrega a resposta definitiva; uma bolha", async () => {
  L.fx.modo = "corrigido"; await aplicarCorrecaoD1(); L.fx.atraso_ms = 300;
  try {
    const { p, erros, sair } = await L.pagina("ana");
    const texto = `Joana, pergunta com o Realtime caindo (I-08, ${marca()}).`;
    L.realtime.parar(true);
    await p.evaluate(() => { for (const c of window.__rt.canais) { c.fechado = true; c.estado && c.estado("CLOSED"); } });
    const { prot, seq } = await L.enviar(p, texto);
    await L.esperarBolha(p, RESP(seq), 12000);
    assert.equal((await L.bolhas(p)).filter((t) => RESP(seq).test(t)).length, 1);
    await p.waitForFunction((s) => EstudioJoanaRapida.medidas().some((x) => x.seq_mensagem === s && x.seq_resposta != null), seq, { timeout: 8000 }).catch(() => {});
    const med = await p.evaluate(() => EstudioJoanaRapida.medidas()), m = med.find((x) => x.seq_mensagem === seq);
    assert.ok(m && m.dentro_da_meta, JSON.stringify({ seq, med: med.slice(-3) })); assert.notEqual(m.via, "realtime", "sem Realtime a medida veio pela rota");
    achados["I-08"] = { seq, via: m.via, resposta_visivel_ms: m.resposta_visivel_ms };
    void prot; assert.deepEqual(erros, []); await sair();
  } finally { L.realtime.parar(false); L.fx.atraso_ms = 60; }
});

test("I-09 QUEDA DA FUNÇÃO no meio da resposta e RECUPERAÇÃO pela agenda do D1: a tela mostra a falha, a recuperação responde uma vez e a tela passa a 'concluída'", async () => {
  L.fx.modo = "corrigido"; await aplicarCorrecaoD1(); L.fx.cair = "durante";
  await L.configurar("recuperar_apos_s", 1);
  try {
    const { p, erros, sair } = await L.pagina("ana");
    const { prot, seq } = await L.enviar(p, `Joana, pergunta com a função caindo (I-09, ${marca()}).`);
    await aguardar(async () => (await chamada(prot, seq))?.motivo, 8000);
    assert.match((await chamada(prot, seq)).motivo, /queda simulada/);
    await p.waitForFunction((pr) => (document.querySelector(`.ec-cartao[data-protocolo="${pr}"] .ec-rot`) || {}).dataset?.estado === "falha", prot, { timeout: 8000 });
    await espera(1200);
    await L.sql("select public.joana_integral_recuperar()");   // o que a agenda de 1 min do D1 (cron) faz
    await L.ocioso();
    await L.esperarBolha(p, RESP(seq), 10000);
    await p.waitForFunction((pr) => (document.querySelector(`.ec-cartao[data-protocolo="${pr}"] .ec-rot`) || {}).dataset?.estado === "concluida", prot, { timeout: 8000 });
    assert.equal((await respostasDe(prot)).filter((e) => Number(e.dados?.responde_a) === seq).length, 1);
    const c = await chamada(prot, seq); assert.equal(c.concluida, true); assert.equal(c.tentativas, 2, "1ª chamada (gatilho) + 1 recuperação");
    assert.deepEqual(erros, []); await sair();
  } finally { L.fx.cair = null; await L.configurar("recuperar_apos_s", 20); }
});

test("I-10 a MESMA mensagem chega duas vezes à função ao mesmo tempo (reentrega do pg_net / agenda): a trava do D1 deixa uma só responder", async () => {
  L.fx.modo = "corrigido"; await aplicarCorrecaoD1(); L.fx.atraso_ms = 200; L.fx.parado = true;
  try {
    const { p, sair } = await L.pagina("ana");
    const { prot, seq } = await L.enviar(p, `Joana, mensagem entregue em dobro (I-10, ${marca()}).`);
    await L.ocioso(); L.fx.parado = false;
    const [r1, r2] = await Promise.all([L.executar({ protocolo: prot, seq }), L.executar({ protocolo: prot, seq })]);
    assert.equal([r1, r2].filter((r) => r.feito).length, 1, JSON.stringify([r1, r2]));
    assert.match([r1, r2].find((r) => !r.feito).motivo, /em_andamento|ja_respondida/);
    assert.equal((await respostasDe(prot)).filter((e) => Number(e.dados?.responde_a) === seq).length, 1);
    await L.esperarBolha(p, RESP(seq)); await sair();
  } finally { L.fx.atraso_ms = 60; L.fx.parado = false; }
});

test("I-11 COMO ESTÁ (achado C-4): enquanto a Joana integral escreve, a MESMA mensagem é entregue à Joana do ChatGPT pela caixa do D4 (risco de as duas trabalharem; com C-3 só uma resposta entra)", async () => {
  L.fx.modo = "corrigido"; await aplicarCorrecaoD1(); L.fx.atraso_ms = 400;
  try {
    const { p, sair } = await L.pagina("ana");
    const { prot, seq } = await L.enviar(p, `Joana, quem responde esta? (I-11, ${marca()}).`);
    await aguardar(async () => (await L.sql("select 1 from joana_memoria.chamadas where protocolo = $1 and seq_origem = $2 and lease_ate > clock_timestamp()", [prot, seq])).length, 5000, 50);
    const caixa = await L.joana.estudio_recebimento({ consumidor: "joana-chatgpt", limite: 50 });
    const itens = JSON.stringify(caixa);
    assert.ok(itens.includes(`"evento":${seq}`) || itens.includes(`"evento": ${seq}`), "achado C-4 fechou: a caixa não entregou a mensagem que a Joana integral está atendendo " + itens.slice(0, 300));
    // a Joana do ChatGPT responde primeiro: a integral desiste (contexto 409 / trava) e nada duplica
    await L.joana.estudio_responder({ protocolo: prot, texto: `Resposta pelo caminho atual (I-11, ${marca()}).`, responde_a: seq });
    await L.ocioso();
    assert.equal((await respostasDe(prot)).filter((e) => Number(e.dados?.responde_a) === seq).length, 1, "duas respostas para a mesma mensagem");
    await sair();
  } finally { L.fx.atraso_ms = 60; }
});

test("I-12 a Joana integral FORA do ar: depois das tentativas a mensagem é DEVOLVIDA ao caminho atual e a Joana do ChatGPT responde pela caixa do D4; a tela mostra essa resposta", async () => {
  L.fx.modo = "corrigido"; await aplicarCorrecaoD1(); L.fx.parado = true;
  await L.configurar("recuperar_apos_s", 1); await L.configurar("tentativas_max", 1);
  try {
    const { p, erros, sair } = await L.pagina("ana");
    const { prot, seq } = await L.enviar(p, `Joana, com a função fora do ar (I-12, ${marca()}).`);
    await L.ocioso();
    for (let i = 0; i < 3; i++) { await espera(1100); await L.sql("select public.joana_integral_recuperar()"); await L.ocioso(); }
    const c = await chamada(prot, seq); assert.equal(c.devolvida, true, JSON.stringify(c));
    assert.equal((await L.sql("select joana_memoria._integral_cuida($1, $2) as v", [prot, seq]))[0].v, false, "a integral larga a mensagem");
    const caixa = JSON.stringify(await L.joana.estudio_recebimento({ consumidor: "joana-chatgpt", limite: 50 }));
    assert.ok(caixa.includes(String(seq)), "a mensagem devolvida está na caixa da Joana");
    const texto = `Renato, resposta pelo caminho atual depois da devolução (I-12, ${marca()}).`;
    await L.joana.estudio_responder({ protocolo: prot, texto, responde_a: seq });
    await L.esperarBolha(p, new RegExp("^" + texto.replace(/[().]/g, "\\$&") + "$"), 12000);
    assert.equal((await recebimento(seq)).situacao, "respondida");
    assert.deepEqual(erros, []); await sair();
  } finally { L.fx.parado = false; await L.configurar("recuperar_apos_s", 20); await L.configurar("tentativas_max", 3); }
});
