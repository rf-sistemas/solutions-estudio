// D1 · ORD-20261228-WRX7440L (JNA-001 da Joana + leituras coalescidas): a mensagem enviada ganha o seq oficial sem esperar a resposta.
// Chromium real sobre a SOL deste ramo; login e rota do D4 simulados pela MESMA bancada do historico-caixa.test.mjs (lida dele, sem copiar). Nada sai da máquina.
// Uso: node --test testes/joana-rapida/historico-envio.test.mjs      (RAIZ_SOL=<outro checkout> roda contra ele: é o "antes")
import { test } from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { pathToFileURL } from "node:url";
const AQUI = new URL("../../", import.meta.url).pathname, RAIZ = process.env.RAIZ_SOL || AQUI, orig = fs.readFileSync(AQUI + "testes/joana-rapida/historico-caixa.test.mjs", "utf8"), fim = orig.indexOf("\nfor (const tela of Object.keys(TELAS)) test("), raizTxt = 'new URL("../../", import.meta.url).pathname';
assert.ok(fim > 0 && orig.split(raizTxt).length === 2, "a bancada do D7 mudou"); const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "he-")), arq = path.join(tmp, "bancada.mjs");
fs.writeFileSync(arq, orig.slice(0, fim).replace(raizTxt, JSON.stringify(RAIZ.replace(/\/?$/, "/"))).replace("}), d4.atraso);", "}), d4.atraso).unref();") + "\nexport { aparelho, aba, fio, quieto, projeto };\n"); const { aparelho, aba, fio, quieto, projeto } = await import(pathToFileURL(arq)); fs.rmSync(tmp, { recursive: true });
const LONGE = 600000, enviar = async (p, t) => { await p.fill("#txt", t); await p.click("#btEnv"); };
/** o fio como a pessoa vê: [seq oficial ou null, texto] */
const seqs = (p) => p.evaluate(() => [...document.querySelectorAll("#fio > .m")].filter((x) => x.getBoundingClientRect().height > 0).map((x) => [Number(((x.dataset.minhaId || x.dataset.joanaId || "").split("#")[1])) || null, x.querySelector(".corpo").innerText.trim()]));
const comSeq = (p, n, ms = 6000) => p.waitForFunction((n) => document.querySelectorAll("#fio > .m.c[data-minha-id]").length === n, n, { timeout: ms });
const crescente = (l) => { const s = l.map((x) => x[0]); assert.ok(!s.includes(null), "bolha sem seq: " + JSON.stringify(l.slice(-4))); assert.deepEqual(s, [...s].sort((a, b) => a - b)); };
const ela = (d4, prot, seq, texto, x = {}) => d4.ev.push({ prot, seq, tipo: "resposta_joana", autor: "joana", por: "joana", texto, em: new Date().toISOString(), ...x });

test("HE-01 caso 589/588: sem resposta da Joana, a mensagem ganha o seq; a resposta antiga que chega depois fica ACIMA dela e o recibo não se solta", async () => {
  const { c, d4 } = await aparelho("notebook-1366"), { p, erros } = await aba(c); await quieto(p, 12); d4.atraso = LONGE; const velho = ++d4.seq; await enviar(p, "Mensagem 589 fictícia"); await comSeq(p, 7);
  ela(d4, "DEM-20261221-HIST0005", velho, "Resposta 588 fictícia"); await p.evaluate(() => EstudioJoana.buscar()); await p.waitForFunction(() => document.querySelectorAll("#fio > .m.joana").length === 7); await p.waitForTimeout(500);
  const l = await seqs(p); crescente(l); assert.deepEqual(l.slice(-2).map((x) => x[1]), ["Resposta 588 fictícia", "Mensagem 589 fictícia"]);
  assert.equal(await p.evaluate(() => [...document.querySelectorAll("#fio > .m.c")].at(-1).nextElementSibling?.classList.contains("registro-joana")), true, "o recibo saiu de perto da mensagem"); assert.equal(d4.posts.length, 1); assert.deepEqual(erros, []); await c.close(); });

test("HE-02 confirmação antes da projeção: a leitura ainda não traz a mensagem; o seq não é inventado e chega na nova tentativa, sem reenviar", async () => {
  const { c, d4 } = await aparelho("tablet-paisagem"), { p, erros } = await aba(c); await quieto(p, 12); d4.atraso = LONGE; let esconde = true; d4.ev.filter = function (f) { return Array.prototype.filter.call(this, (e) => !(esconde && e.texto === "Projeção atrasada") && f(e)); };
  await enviar(p, "Projeção atrasada"); await p.waitForTimeout(1200); assert.equal((await seqs(p)).at(-1)[0], null); esconde = false; await comSeq(p, 7, 9000); crescente(await seqs(p)); assert.equal(d4.posts.length, 1); assert.deepEqual(erros, []); await c.close(); });

test("HE-03 textos iguais enviados em seguida: duas mensagens, dois seqs diferentes, na ordem; as respostas entram e recarregar mostra o mesmo", async () => {
  const { c, d4 } = await aparelho("notebook-1366"), { p, erros } = await aba(c); await quieto(p, 12); d4.atraso = LONGE; await enviar(p, "Repita"); await comSeq(p, 7); await p.waitForTimeout(3300); await enviar(p, "Repita"); await comSeq(p, 8);
  let l = await seqs(p); crescente(l); const [a, b] = l.slice(-2).map((x) => x[0]); assert.ok(a && b && a !== b); assert.equal(d4.posts.length, 2); const pr = d4.posts[1].prot; ela(d4, pr, ++d4.seq, "Uma", { responde_a: a }); ela(d4, pr, ++d4.seq, "Outra", { responde_a: b }); await p.evaluate(() => EstudioJoana.buscar()); await quieto(p, 16);
  l = await seqs(p); crescente(l); assert.deepEqual(l.slice(-4).map((x) => x[1]), ["Repita", "Repita", "Uma", "Outra"]); await p.reload(); await quieto(p, 16); assert.deepEqual(await seqs(p), l); assert.deepEqual(erros, []); await c.close(); });

test("HE-04 troca de projeto ou de conta com a leitura do envio no caminho: nada aparece no outro; ao voltar, a mensagem está lá uma vez", async () => {
  await Promise.all(["projeto", "conta"].map(async (troca) => { const { c, d4 } = await aparelho("notebook-1366"), { p, erros } = await aba(c); await quieto(p, 12); d4.atraso = LONGE; d4.getEspera = 700; await enviar(p, "Só deste projeto"); await p.waitForFunction(() => document.querySelector("#fio .m.c[data-protocolo]:not([data-minha-id])"));
    if (troca === "projeto") await projeto(p, "outro"); else await p.evaluate(() => { EstudioConversa.desligar(); EstudioJoanaHistorico.limpar(); sessao.user = { ...sessao.user, id: "u-2", email: "outra@teste.invalid", user_metadata: { usuario: "outra" } }; desenharMsgs([]); });
    await p.waitForTimeout(3500); assert.equal(await p.locator("#fio .m.c").count(), 0, troca); if (troca === "projeto") { d4.getEspera = 0; await projeto(p, "teste"); await comSeq(p, 7); assert.equal((await seqs(p)).filter((x) => x[1] === "Só deste projeto").length, 1); } assert.deepEqual(erros, []); await c.close(); })); });

test("HE-05 leituras: sem resposta por 8 s, a conversa inteira (desde=0) não é relida a cada segundo; a resposta chega, aparece e nada do histórico se perde", async () => {
  const { c, d4 } = await aparelho("notebook-1366"), { p, erros } = await aba(c); await quieto(p, 12); d4.atraso = LONGE; const g = []; p.on("request", (r) => { const m = /pedidos\/(DEM-[^/?]+)\?desde=(\S+)$/.exec(r.url()); if (m && r.method() === "GET") g.push([m[1], m[2]]); });
  await enviar(p, "Sem saldo hoje"); await comSeq(p, 7).catch(() => {}); await p.waitForTimeout(8000); const prot = d4.posts[0].prot, meus = g.filter((x) => x[0] === prot), zeros = meus.filter((x) => x[1] === "0").length; console.log(`# GET do protocolo em 8 s: ${meus.length}, com desde=0: ${zeros}`); assert.ok(zeros <= 5, "desde=0 repetido: " + zeros);
  ela(d4, prot, ++d4.seq, "Agora respondi.", { responde_a: d4.ev.find((e) => e.texto === "Sem saldo hoje").seq }); await quieto(p, 14); crescente(await seqs(p)); assert.equal((await fio(p)).length, 14); assert.deepEqual(erros, []); await c.close(); });

test("HE-06 aviso de orçamento no mesmo fio: aparece depois da mensagem, não conta como resposta; a resposta de verdade vem depois", async () => {
  const { c, d4 } = await aparelho("tablet-retrato"), { p, erros } = await aba(c); await quieto(p, 12); d4.atraso = LONGE; await enviar(p, "Pergunta sem saldo"); await comSeq(p, 7); const prot = d4.posts[0].prot, m = d4.ev.find((e) => e.texto === "Pergunta sem saldo").seq;
  d4.ev.push({ prot, seq: ++d4.seq, tipo: "andamento", autor: "servidor", por: "rotina:joana-integral", texto: "Aviso do Estúdio: sua mensagem foi recebida, mas AINDA NÃO foi respondida.", em: new Date().toISOString() }); await p.evaluate(() => EstudioJoana.buscar()); await quieto(p, 14);
  const l = await seqs(p); crescente(l); assert.match(l.at(-1)[1], /AINDA NÃO foi respondida/); assert.notEqual(await p.evaluate((x) => fetch(FUNC.replace(/\/$/, "") + "/estudio-joana/estudio/v1/pedidos/" + x + "?desde=0").then((r) => r.json()).then((d) => EstudioConversa.estadoDe(d.eventos).estado), prot), "concluida");
  ela(d4, prot, ++d4.seq, "Resposta depois da virada.", { responde_a: m }); await p.evaluate(() => EstudioJoana.buscar()); await quieto(p, 15); assert.equal((await fio(p)).at(-1)[1], "Resposta depois da virada."); assert.deepEqual(erros, []); await c.close(); });

test("HE-07 duas enviadas nesta tela gravadas no servidor na ordem inversa: valem os seqs do servidor e cada recibo vai junto com a sua mensagem", async () => {
  const { c, d4 } = await aparelho("notebook-1366"), { p, erros } = await aba(c); await quieto(p, 12); d4.atraso = LONGE; let esconde = true; const minhas = ["Escrita primeiro", "Escrita depois"]; d4.ev.filter = function (f) { return Array.prototype.filter.call(this, (e) => !(esconde && minhas.includes(e.texto)) && f(e)); };
  for (const [i, t] of minhas.entries()) { await enviar(p, t); await p.waitForFunction((n) => document.querySelectorAll("#fio > .registro-joana").length >= n, i + 1); } const [x, y] = minhas.map((t) => d4.ev.find((e) => e.texto === t)); [x.seq, y.seq] = [y.seq, x.seq]; esconde = false; await comSeq(p, 8, 12000); await p.waitForTimeout(300);
  const l = await seqs(p); crescente(l); assert.deepEqual(l.slice(-2).map((z) => z[1]), ["Escrita depois", "Escrita primeiro"]); assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll("#fio > .m.c")].slice(-2).map((b) => !!b.nextElementSibling?.classList.contains("registro-joana"))), [true, true]); assert.equal(d4.posts.length, 2); assert.deepEqual(erros, []); await c.close(); });

test("HE-08 duas à espera e resposta sem responde_a: o vínculo vem do acompanhamento da mensagem ANTIGA, que muda sem mudar o seq; a leitura coalescida o enxerga", async () => {
  const { c, d4 } = await aparelho("notebook-1366"), { p, erros } = await aba(c); await quieto(p, 12); d4.atraso = LONGE; await enviar(p, "Pergunta A"); await comSeq(p, 7); await enviar(p, "Pergunta B"); await comSeq(p, 8); await p.waitForTimeout(2500);
  const a = d4.ev.find((e) => e.texto === "Pergunta A"), r = ++d4.seq; ela(d4, a.prot, r, "Resposta da A"); a.acompanhamento = { estado: "respondida", resposta: r };
  await p.waitForFunction((s) => JSON.parse(sessionStorage.getItem("sol_medicao_joana_v1") || "[]").some((m) => m.seq_mensagem === s && m.vinculo === "acompanhamento"), a.seq, { timeout: 9000 }); assert.deepEqual(erros, []); await c.close(); });
