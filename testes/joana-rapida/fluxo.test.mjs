// D4 · fluxo das mensagens na conversa (30/12/2026): enviada por, recebida por, dia e hora; sem o conteúdo.
// Chromium real sobre a SOL deste ramo; login, rota do D4 e Central simulados (bancada do historico-caixa.test.mjs, lida dele). Dados fictícios; nada sai da máquina.
// Uso: node --test --test-concurrency=1 testes/joana-rapida/fluxo.test.mjs      (FOTOS=<pasta> grava os PNGs)
import { test } from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { pathToFileURL } from "node:url";
const RAIZ = new URL("../../", import.meta.url).pathname, orig = fs.readFileSync(RAIZ + "testes/joana-rapida/historico-caixa.test.mjs", "utf8"), fim = orig.indexOf("\nfor (const tela of Object.keys(TELAS)) test("), raizTxt = 'new URL("../../", import.meta.url).pathname';
assert.ok(fim > 0 && orig.split(raizTxt).length === 2, "a bancada do D7 mudou");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "fl-")), arq = path.join(tmp, "bancada.mjs");
fs.writeFileSync(arq, orig.slice(0, fim).replace(raizTxt, JSON.stringify(RAIZ)) + "\nexport { aparelho, aba, quieto, projeto, foto };\n");
const { aparelho, aba, quieto, projeto, foto } = await import(pathToFileURL(arq).href); fs.rmSync(tmp, { recursive: true });

const P = "DEM-20261229-FLUXO001", DIA = "2026-12-29T", SEGREDO = "CONTEUDO-QUE-NAO-PODE-APARECER";
const at = (fase, por, hora, detalhe = SEGREDO) => ({ fase, por, em: DIA + hora + "+00:00", detalhe });
const ordem = (codigo, para, tarefa, atividade, x = {}) => ({ codigo, para, tarefa, tipo: "executar", emissor_ord: "joana", texto: SEGREDO, estado: "concluida", criada_em: atividade[0].em, atividade, ...x });
/** pedido 19h34, D1 faz, D3 audita; resposta da Joana no meio e no fim (horas UTC = Bahia + 3) */
function cenario() {
  const ev = (seq, tipo, autor, texto, hora, x = {}) => ({ prot: P, seq, tipo, autor, por: autor === "solicitante" ? "Renato" : "joana", texto, em: DIA + hora + "Z", ...x });
  return {
    ev: [ev(11, "pedido", "solicitante", "Joana, crie a lista de aniversários de exemplo, com testes.", "22:34:00"), ev(12, "encaminhado", "joana", "Pedido encaminhado à equipe.", "22:35:10", { tarefa: "TSK-20261229-AAAAAA" }),
      ev(13, "resposta_joana", "joana", "Certo. Vou passar para o D1 e depois para a auditoria do D3.", "22:35:20"),
      ev(20, "resposta_joana", "joana", "Pronto. O D3 aprovou a lista de aniversários. Nada foi publicado.", "22:46:30")],
    ordens: [
      ordem("ORD-1", "dev1-claude", "TSK-20261229-AAAAAA", [at("emitida", "joana", "22:35:49"), at("acionamento", "central", "22:35:50"), at("recebida", "dev1-claude", "22:36:59"), at("sessao_iniciada", "dev1-claude", "22:37:49"), at("execucao", "dev1-claude", "22:37:52"), at("conclusao", "dev1-claude", "22:40:53")]),
      ordem("ORD-2", "desenvolvedor-3", "TSK-20261229-AAAAAA", [at("emitida", "joana", "22:42:02"), at("recebida", "d3-hml", "22:43:09"), at("conclusao", "d3-hml", "22:46:10")]),
      ordem("ORD-9", "desenvolvedor-5", "TSK-20261229-ZZZZZZ", [at("emitida", "joana", "22:41:00")])],   // de outra conversa
  };
}
async function abrir(tela = "tablet-paisagem", cen = cenario()) {
  const { c, d4 } = await aparelho(tela); d4.ev = cen.ev; d4.seq = 100;
  const central = { ordens: cen.ordens, status: 200, n: 0, metodos: new Set() };
  await c.route((u) => u.pathname === "/functions/v1/pts-hml/pts/v1/painel/central", (r) => { central.n++; central.metodos.add(r.request().method()); return r.fulfill({ status: central.status, json: central.status === 200 ? { ordens: central.ordens, canais: [] } : {} }); });
  const { p, erros } = await aba(c); return { c, d4, central, p, erros };
}
const linhas = (p) => p.evaluate(() => [...document.querySelectorAll("#fio .ef-linha")].filter((x) => x.getBoundingClientRect().height > 0).map((x) => x.querySelector("span").textContent + " · " + x.querySelector("time").textContent));
const espera = (p, n) => p.waitForFunction((n) => document.querySelectorAll("#fio .ef-linha").length === n, n, { timeout: 15000 });
const ordemNaTela = (p) => p.evaluate(() => [...document.querySelectorAll("#fio > .m, #fio .ef-linha")].filter((x) => x.getBoundingClientRect().height > 0).map((x) => x.classList.contains("m") ? "msg" : x.querySelector("time").textContent.slice(-5)));
const CERTO = ["Enviada por Joana para D1 · 29/12 às 19:35", "Recebida por D1 · 29/12 às 19:36", "Enviada por D1 para Joana · 29/12 às 19:40",
  "Enviada por Joana para D3 · 29/12 às 19:42", "Recebida por D3 · 29/12 às 19:43", "Enviada por D3 para Joana · 29/12 às 19:46"];

for (const tela of ["tablet-paisagem", "tablet-retrato", "notebook-1366"]) test("FL-01 " + tela + ": o fluxo aparece entre as mensagens, na ordem, com dia e hora da Bahia, sem o conteúdo e sem outra conversa", async () => {
  const { c, p, erros, central } = await abrir(tela); await espera(p, 6); await quieto(p, 4);   // 3 da conversa + o aviso de encaminhado, que o Estúdio já mostra
  assert.deepEqual(await linhas(p), CERTO);
  assert.deepEqual(await ordemNaTela(p), ["msg", "msg", "msg", "19:35", "19:36", "19:40", "19:42", "19:43", "19:46", "msg"]);
  assert.ok(!(await p.content()).includes(SEGREDO), "o conteúdo da mensagem foi parar na página");
  assert.equal(await p.evaluate(() => { const f = document.getElementById("msgs"); return f.scrollWidth <= f.clientWidth; }), true, "sobra na largura");
  assert.deepEqual([...central.metodos], ["GET"]); await foto(p, "fluxo-" + tela); assert.deepEqual(erros, []); await c.close();
});

test("FL-02 passo novo: entra na leitura seguinte, sem repetir; mensagem nova da pessoa fica depois; reler não mexe na tela", async () => {
  const { c, p, erros, central } = await abrir(); await espera(p, 6); await quieto(p, 4);
  central.ordens = [...central.ordens, ordem("ORD-3", "dev1-claude", "TSK-20261229-AAAAAA", [at("emitida", "joana", "22:50:00")])];
  await p.evaluate(() => EstudioFluxo.atualizar()); await espera(p, 7); assert.deepEqual((await ordemNaTela(p)).slice(-2), ["msg", "19:50"]);
  await p.evaluate(() => { window.__n = 0; new MutationObserver((m) => (window.__n += m.length)).observe(document.getElementById("fio"), { childList: true, subtree: true }); });
  await p.evaluate(() => EstudioFluxo.atualizar()); await p.waitForTimeout(400); assert.equal(await p.evaluate(() => window.__n), 0, "releitura igual redesenhou");
  await p.fill("#txt", "E agora?"); await p.click("#btEnv"); await quieto(p, 6); assert.deepEqual((await ordemNaTela(p)).slice(-3), ["19:50", "msg", "msg"]); assert.deepEqual(erros, []); await c.close();
});

test("FL-03 todos os passos: impedimento, canal com falha, cancelada, enviada de novo e recado; controle não vira linha", async () => {
  const cen = cenario(); cen.ordens = [
    ordem("ORD-1", "desenvolvedor-6", "TSK-20261229-AAAAAA", [at("emitida", "renato.couto", "22:36:00"), at("acionamento_falhou", "central", "22:36:10"), at("impedimento", "central", "22:36:20"), at("retomada", "renato.couto", "22:36:30"), at("recebida", "d6-hml", "22:36:40"),
      at("impedimento", "d6-hml", "22:37:00", "parei\nRECADO: para=D3 tipo=duvida texto=" + SEGREDO)], { emissor_ord: "renato.couto" }),
    ordem("ORD-2", "dev1-claude", "TSK-20261229-AAAAAA", [at("emitida", "joana", "22:38:00"), at("cancelada", "joana", "22:39:00")]),
    ordem("ORD-3", "dev1-claude", "TSK-20261229-AAAAAA", [at("conclusao", "joana", "22:39:30")], { tipo: "controle" })];
  const { c, p, erros } = await abrir("notebook-1366", cen); await p.waitForSelector(".ef-mais"); await p.click(".ef-mais"); await espera(p, 9);
  assert.deepEqual((await linhas(p)).map((x) => x.split(" · ")[0]), ["Enviada por Renato para D6", "Não chegou a D6: o canal falhou", "Parada na Central (era para D6)", "Enviada de novo por Renato para D6", "Recebida por D6",
    "Enviada por D6 para Renato: não conseguiu seguir", "Recado enviado por D6 para D3", "Enviada por Joana para D1", "Cancelada por Joana (era para D1)"]);
  assert.ok(!(await p.content()).includes(SEGREDO)); assert.deepEqual(erros, []); await c.close();
});

test("FL-04 trocar de projeto e “+ Nova”: o fluxo não vaza para a outra conversa e volta com a dele", async () => {
  const { c, p, erros, central } = await abrir(); await espera(p, 6); await projeto(p, "outro"); await espera(p, 0); await p.waitForTimeout(800); assert.deepEqual(await linhas(p), []);
  await projeto(p, "teste"); await espera(p, 6); assert.deepEqual(await linhas(p), CERTO);
  await p.evaluate(() => novaConversa()); await p.waitForTimeout(600); await p.fill("#txt", "Assunto novo"); await p.click("#btEnv"); await quieto(p, 2);
  const depois = new Date(Date.now() + 60e3).toISOString();   // passo do trabalho antigo que chega com a conversa nova na tela
  central.ordens = [...central.ordens, ordem("ORD-4", "dev1-claude", "TSK-20261229-AAAAAA", [{ fase: "emitida", por: "joana", em: depois }])];
  await p.evaluate(() => EstudioFluxo.atualizar()); await p.waitForTimeout(400); assert.deepEqual(await linhas(p), []); assert.deepEqual(erros, []); await c.close();
});

test("FL-05 Central fora do ar: a conversa segue inteira, o que já estava fica, e a tela diz que não atualizou", async () => {
  const { c, p, erros, central } = await abrir(); await espera(p, 6); await quieto(p, 4); await p.evaluate(() => EstudioFluxo.atualizar()); central.status = 503;
  await p.evaluate(() => EstudioFluxo.atualizar()); assert.equal(await p.locator(".ef-falha").count(), 0);
  await p.evaluate(() => EstudioFluxo.atualizar()); assert.match(await p.locator(".ef-falha").innerText(), /Não consegui atualizar o fluxo das mensagens\. Última leitura: \d\d\/\d\d às \d\d:\d\d\./);
  assert.deepEqual(await linhas(p), CERTO); await quieto(p, 4); central.status = 200; await p.evaluate(() => EstudioFluxo.atualizar()); assert.equal(await p.locator(".ef-falha").count(), 0); assert.deepEqual(erros, []); await c.close();
});

test("FL-06 desligar tira tudo na hora; leituras: sem tarefa nova, a conversa não é relida", async () => {
  const { c, p, erros } = await abrir(); await espera(p, 6); const g = []; for (let i = 0; i < 3; i++) await p.evaluate(() => EstudioFluxo.atualizar());
  p.on("request", (r) => { if (/estudio-joana\/estudio\/v1\/pedidos/.test(r.url())) g.push(r.url()); });
  await p.evaluate(async () => { await EstudioFluxo.atualizar(); await EstudioFluxo.atualizar(); }); assert.equal(g.filter((x) => /projeto=/.test(x)).length, 0);
  await p.evaluate(() => EstudioFluxo.desligar()); assert.equal(await p.locator(".ef-bloco").count(), 0); assert.deepEqual(erros, []); await c.close();
});
