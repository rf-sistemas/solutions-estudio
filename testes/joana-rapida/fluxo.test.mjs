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
  const { c, d4 } = await aparelho(tela); d4.ev = cen.ev; d4.seq = 100; const banco = { fluxo: cen.fluxo, zero: 0 };
  // o banco soma `fluxo` à conversa só na leitura desde o começo (solutions-tests, fluxo-historico-20261230); undefined = peça não instalada
  await c.route((u) => u.pathname.endsWith("/estudio/v1/pedidos/" + P), (r) => { const n = Number(new URL(r.request().url()).searchParams.get("desde") || 0); if (r.request().method() !== "GET" || banco.fluxo === undefined) return r.fallback();
    if (!n) banco.zero++; return r.fulfill({ json: { situacao: "em_conversa", eventos: d4.ev.filter((e) => e.prot === P && e.seq > n).map(({ prot, ...e }) => e), fluxo: n ? null : banco.fluxo } }); });
  const central = { ordens: cen.ordens, status: 200, n: 0, metodos: new Set() };
  await c.route((u) => u.pathname === "/functions/v1/pts-hml/pts/v1/painel/central", (r) => { central.n++; central.metodos.add(r.request().method()); return r.fulfill({ status: central.status, json: central.status === 200 ? { ordens: central.ordens, canais: [] } : {} }); });
  const { p, erros } = await aba(c); return { c, d4, central, banco, p, erros };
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

const abrirLinha = (p, i) => p.locator("#fio .ef-abrir").nth(i).click();
const painel = (p) => p.evaluate(() => [...document.querySelectorAll("#fio .ef-det")].map((d) => ({ campos: [...d.querySelectorAll("dt")].map((t) => t.textContent), dados: [...d.querySelectorAll(":scope > dd")].slice(0, 3).map((x) => x.textContent),
  horas: [...d.querySelectorAll("li")].map((l) => l.querySelector("span").textContent + " " + l.querySelector("time").textContent), este: d.querySelector("[aria-current]")?.textContent })));

for (const tela of ["tablet-paisagem", "tablet-retrato"]) test("FL-10 " + tela + ": tocar na linha abre ordem, tarefa, situação e horários, sem o conteúdo; fica aberta quando a tela atualiza; tocar de novo fecha", async () => {
  const { c, p, erros, central } = await abrir(tela); await espera(p, 6); await quieto(p, 4); assert.deepEqual(await painel(p), []); await abrirLinha(p, 1);
  assert.deepEqual(await painel(p), [{ campos: ["Ordem", "Tarefa", "Situação", "Horários"], dados: ["ORD-1", "TSK-20261229-AAAAAA", "Concluída"], este: "Recebida29/12 às 19:36",
    horas: ["Enviada 29/12 às 19:35", "Acionada 29/12 às 19:35", "Recebida 29/12 às 19:36", "Começou 29/12 às 19:37", "Em execução 29/12 às 19:37", "Concluída 29/12 às 19:40"] }]);
  assert.equal(await p.locator("#fio .ef-abrir").nth(1).getAttribute("aria-expanded"), "true"); await foto(p, "detalhes-" + tela);
  assert.equal(await p.evaluate(() => { const m = document.getElementById("msgs").getBoundingClientRect(), l = document.querySelector(".ef-det").parentElement.getBoundingClientRect(); return l.top >= m.top - 1 && l.bottom <= m.bottom + 1; }), true, "a linha tocada saiu da vista");
  assert.equal(await p.evaluate(() => { const f = document.getElementById("msgs"); return f.scrollWidth <= f.clientWidth; }), true, "sobra na largura"); assert.ok(!(await p.content()).includes(SEGREDO), "o conteúdo foi parar nos detalhes");
  central.ordens = [ordem("ORD-1", "dev1-claude", "TSK-20261229-AAAAAA", [...central.ordens[0].atividade, at("execucao", "dev1-claude", "22:41:00")], { estado: "em_execucao" }), ...central.ordens.slice(1)];
  await p.evaluate(() => EstudioFluxo.atualizar()); await p.waitForFunction(() => /Em execução29\/12 às 19:41/.test(document.querySelector("#fio .ef-det")?.textContent)); const d = await painel(p); assert.equal(d.length, 1); assert.equal(d[0].dados[2], "Em execução"); assert.equal(d[0].horas.length, 7);
  await p.locator("#fio .ef-abrir").nth(1).focus(); await p.keyboard.press("Enter"); assert.deepEqual(await painel(p), []); await p.keyboard.press("Enter"); assert.equal((await painel(p)).length, 1, "o teclado perdeu a linha"); assert.deepEqual(erros, []); await c.close();
});

test("FL-11 histórico: ordem que a Central não devolve mais vem pela conversa; a da Central vale quando há as duas; a que sai da lista dela não some da tela", async () => {
  const cen = cenario(), sem = (o) => ({ codigo: o.codigo, para: o.para, tarefa: o.tarefa, tipo: o.tipo, emissor_ord: o.emissor_ord, estado: o.estado, criada_em: o.criada_em, atividade: o.atividade.map(({ fase, por, em }) => ({ fase, por, em })) });
  const [um, dois, outra] = cen.ordens; cen.ordens = [dois, outra];   // ORD-1 já passou do limite de 200 da Central
  cen.fluxo = [sem(um), { ...sem(dois), estado: "acionada", atividade: sem(dois).atividade.slice(0, 1) }]; cen.fluxo[0].atividade[5].recados = ["D3", "todos"];
  const { c, p, erros, central, banco } = await abrir("tablet-paisagem", cen); await p.waitForSelector(".ef-mais"); await p.click(".ef-mais"); await espera(p, 8);
  const certo = [...CERTO.slice(0, 3), "Recado enviado por D1 para D3 · 29/12 às 19:40", "Recado enviado por D1 para todos · 29/12 às 19:40", ...CERTO.slice(3)]; assert.deepEqual(await linhas(p), certo);
  central.ordens = []; await p.evaluate(() => EstudioFluxo.atualizar()); await p.waitForTimeout(300); assert.deepEqual(await linhas(p), certo);
  await p.waitForTimeout(1500); const z = banco.zero; for (let i = 0; i < 3; i++) await p.evaluate(() => EstudioFluxo.atualizar()); assert.equal(banco.zero, z, "o histórico é lido de novo a cada atualização"); assert.deepEqual(erros, []); await c.close();
});

test("FL-12 histórico que o banco não conseguiu montar: a tela diz, usa a Central e completa sozinha quando ele volta", async () => {
  const cen = cenario(), [um, ...resto] = cen.ordens; cen.ordens = resto; cen.fluxo = null;
  const { c, p, erros, banco } = await abrir("notebook-1366", cen); await espera(p, 3); for (let i = 0; i < 2; i++) await p.evaluate(() => EstudioFluxo.atualizar()); await p.waitForSelector(".ef-falha");
  banco.fluxo = [um]; await p.evaluate(() => EstudioFluxo.atualizar()); await espera(p, 6); assert.deepEqual(await linhas(p), CERTO); assert.equal(await p.locator(".ef-falha").count(), 0); assert.deepEqual(erros, []); await c.close();
});

test("FL-13 só evento real: sem registro não há linha, cada linha é um registro, e nada é gravado nem digitado pela tela", async () => {
  const cen = cenario(), cheias = cen.ordens; cen.ordens = []; cen.fluxo = []; const { c, p, erros, central } = await abrir("tablet-paisagem", cen); const outros = []; p.on("request", (r) => { if (r.method() !== "GET") outros.push(r.method() + " " + r.url()); });
  await quieto(p, 4); await p.evaluate(() => EstudioFluxo.atualizar()); assert.deepEqual(await linhas(p), [], "a conversa fala de encaminhamento, mas não há registro");
  central.ordens = cheias; await p.evaluate(() => EstudioFluxo.atualizar()); await espera(p, 6); await abrirLinha(p, 0); await abrirLinha(p, 0);
  const reais = new Set(cheias.flatMap((o) => o.atividade.map((a, i) => o.codigo + "#" + i + "|" + a.em)));
  for (const x of await p.evaluate(() => [...document.querySelectorAll("#fio .ef-linha")].map((l) => l.dataset.efId + "|" + l.querySelector("time").dateTime))) assert.ok(reais.has(x), "linha sem registro: " + x);
  assert.deepEqual(outros, []); assert.equal(await p.locator(".ef-bloco input, .ef-bloco textarea, .ef-bloco [contenteditable]").count(), 0);
  assert.ok(!/method:|localStorage|sessionStorage|\bPOST\b/.test(fs.readFileSync(RAIZ + "paineis/estudio-fluxo.js", "utf8")), "o módulo ganhou um caminho de gravação"); assert.deepEqual(erros, []); await c.close();
});

// ---- 2ª etapa: recebimento dos recados (rota da conversa com a lista 'recados'; só com a equipe instalada) ----
const REC = (x = {}) => ({ atividade: 17, linha: 0, ordem: "ORD-1", de: "D1", para: "D3", enviado_em: DIA + "22:40:53Z", recebimentos: [], ...x });
async function comRecados(recados) {
  const cen = cenario(); cen.ordens[0].atividade.at(-1).detalhe = "pronto\nRECADO: para=D3 tipo=duvida texto=" + SEGREDO;
  const a = await aparelho("tablet-paisagem"); a.d4.ev = cen.ev; a.d4.seq = 100; const est = { recados, ordens: cen.ordens, conversa: 0 };
  await a.c.route((u) => u.pathname.endsWith("/pts/v1/painel/central"), (r) => r.fulfill({ json: { ordens: est.ordens, canais: [] } }));
  await a.c.route((u) => u.pathname.endsWith("/pedidos/" + P), (r) => { est.conversa++; const d = Number(new URL(r.request().url()).searchParams.get("desde") || 0);
    return r.fulfill({ json: { situacao: "em_conversa", recados: d ? null : est.recados, eventos: a.d4.ev.filter((e) => e.seq > d).map(({ prot, ...e }) => e) } }); });
  return { ...a, est, ...(await aba(a.c)) };
}
const soRecado = async (p) => (await linhas(p)).filter((x) => /^Recado/.test(x));

test("FL-07 recado: o envio sai uma vez; o recebimento só aparece quando existe, com dia e hora, na releitura seguinte ao passo novo", async () => {
  const { c, p, est, erros } = await comRecados([REC()]); await p.waitForSelector(".ef-mais"); await p.click(".ef-mais"); await espera(p, 7); assert.deepEqual(await soRecado(p), ["Recado enviado por D1 para D3 · 29/12 às 19:40"]);
  est.recados = [REC({ recebimentos: [{ por: "D3", em: DIA + "22:47:00Z", destinatario: true, ordem: "ORD-3" }] })];
  est.ordens = [...est.ordens, ordem("ORD-3", "desenvolvedor-3", "TSK-20261229-AAAAAA", [at("emitida", "joana", "22:46:50"), at("recebida", "d3-hml", "22:47:00")])];
  await p.evaluate(() => EstudioFluxo.atualizar()); await p.waitForFunction(() => /recebido/.test(document.getElementById("fio").innerText)); assert.deepEqual(await soRecado(p), ["Recado enviado por D1 para D3 · 29/12 às 19:40", "Recado de D1 recebido por D3 · 29/12 às 19:47"]);
  if (await p.locator(".ef-mais").count()) await p.locator(".ef-mais").first().click(); const abre = async (t) => { await p.locator(".ef-abrir", { hasText: t }).click(); const d = await painel(p); await p.locator(".ef-abrir", { hasText: t }).click(); return [d[0].dados[0], d[0].este]; };
  assert.deepEqual([await abre("Recado enviado por"), await abre("recebido por")], [["ORD-1", "Concluída29/12 às 19:40"], ["ORD-3", "Recebida29/12 às 19:47"]]);
  assert.ok(!(await p.content()).includes(SEGREDO)); assert.deepEqual(erros, []); await c.close();
});
test("FL-08 recado para todos e o de quem junta as partes; “+ Nova” leva os recados junto", async () => {
  const { c, p, est, erros } = await comRecados([REC({ para: "TODOS", recebimentos: [{ por: "D3", em: DIA + "22:41:10Z", destinatario: true }, { por: "D5", em: DIA + "22:41:20Z", destinatario: true }] }), REC({ linha: 1, recebimentos: [{ por: "D1", em: DIA + "22:41:30Z", destinatario: false }] })]);
  await p.waitForSelector(".ef-mais"); await p.click(".ef-mais"); await espera(p, 11);
  assert.deepEqual((await soRecado(p)).map((x) => x.split(" · ")[0]), ["Recado enviado por D1 para todos", "Recado enviado por D1 para D3", "Recado de D1 recebido por D3", "Recado de D1 recebido por D5", "Recado de D1 recebido por D1, só para juntar as partes"]);
  await p.evaluate(() => novaConversa()); await p.waitForTimeout(600); await p.fill("#txt", "Assunto novo"); await p.click("#btEnv"); await quieto(p, 2);
  const depois = new Date(Date.now() + 60e3).toISOString();   // recebimento do trabalho antigo que chega com a conversa nova na tela
  est.recados = [REC({ recebimentos: [{ por: "D3", em: depois, destinatario: true, ordem: "ORD-3" }] })]; est.ordens = [...est.ordens, ordem("ORD-3", "desenvolvedor-3", "TSK-20261229-AAAAAA", [{ fase: "recebida", por: "d3-hml", em: depois }])];
  const lidas = est.conversa; await p.evaluate(() => EstudioFluxo.atualizar()); await p.waitForTimeout(500); assert.ok(est.conversa > lidas); assert.deepEqual(await linhas(p), []); assert.deepEqual(erros, []); await c.close();
});
test("FL-09 equipe não instalada (recados nulo): fica como na 1ª etapa, só o envio lido da Central", async () => {
  const { c, p, erros } = await comRecados(null); await p.waitForSelector(".ef-mais"); await p.click(".ef-mais"); await espera(p, 7); assert.deepEqual(await soRecado(p), ["Recado enviado por D1 para D3 · 29/12 às 19:40"]); assert.deepEqual(erros, []); await c.close();
});
test("FL-14 recado de ordem que não está na lista (fora de missão): o envio não some", async () => {
  const { c, p, erros } = await comRecados([]); await p.waitForSelector(".ef-mais"); await p.click(".ef-mais"); await espera(p, 7); assert.deepEqual(await soRecado(p), ["Recado enviado por D1 para D3 · 29/12 às 19:40"]); assert.deepEqual(erros, []); await c.close();
});
test("FL-15 resposta do banco com as funções reais da equipe (solutions-tests, fluxo-recados-20261230/testes/rodar-real.sh; dados fictícios): a tela mostra quem recebeu", async () => {
  const b = JSON.parse(fs.readFileSync(RAIZ + "testes/joana-rapida/fluxo-banco-equipe.json", "utf8")), a = await aparelho("tablet-paisagem"), cen = cenario(); a.d4.ev = cen.ev; a.d4.seq = 100;
  await a.c.route((u) => u.pathname.endsWith("/pts/v1/painel/central"), (r) => r.fulfill({ json: { ordens: [], canais: [] } }));
  await a.c.route((u) => u.pathname.endsWith("/pedidos/" + P), (r) => { const d = Number(new URL(r.request().url()).searchParams.get("desde") || 0); return r.fulfill({ json: { situacao: "em_conversa", eventos: cen.ev.filter((e) => e.seq > d).map(({ prot, ...e }) => e), fluxo: d ? null : b.fluxo, recados: d ? null : b.recados } }); });
  const { p, erros } = await aba(a.c); await p.waitForSelector(".ef-mais"); await p.click(".ef-mais");
  assert.deepEqual((await soRecado(p)).map((x) => x.split(" · ")[0]).sort(), ["Recado de D4 recebido por D1, só para juntar as partes", "Recado de D4 recebido por D3", "Recado de D4 recebido por D5", "Recado enviado por D4 para D3", "Recado enviado por D4 para D5"]);
  await p.locator(".ef-abrir", { hasText: "recebido por D5" }).click(); const [d] = await painel(p); assert.equal(d.dados[0], "ORD-5"); assert.match(d.este, /^Recebida/); assert.deepEqual(erros, []); await a.c.close();
});
