// D4 (30/12) · correções dos testes do Renato no tablet: dia e hora no rodapé de cada mensagem; o "Hoje" conta só o que pede ação dele.
// Bancada do historico-caixa.test.mjs, lida dele. Dados fictícios. Uso: node --test --test-concurrency=1 testes/joana-rapida/hoje-horario.test.mjs   (FOTOS=<pasta>)
import { test } from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { pathToFileURL } from "node:url";
const RAIZ = new URL("../../", import.meta.url).pathname, orig = fs.readFileSync(RAIZ + "testes/joana-rapida/historico-caixa.test.mjs", "utf8"), fim = orig.indexOf("\nfor (const tela of Object.keys(TELAS)) test("), raizTxt = 'new URL("../../", import.meta.url).pathname';
assert.ok(fim > 0 && orig.split(raizTxt).length === 2, "a bancada do D7 mudou");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "hh-")), arq = path.join(tmp, "bancada.mjs");
fs.writeFileSync(arq, orig.slice(0, fim).replace(raizTxt, JSON.stringify(RAIZ)) + "\nexport { aparelho, aba, quieto, projeto, pronta, foto };\n");
const { aparelho, aba, quieto, projeto, pronta, foto } = await import(pathToFileURL(arq).href); fs.rmSync(tmp, { recursive: true });
const P = "DEM-20261229-HOJE0001", ev = (seq, tipo, autor, texto, em, prot = P) => ({ prot, seq, tipo, autor, por: autor === "joana" ? "joana" : "Renato", texto, em });
const rodapes = (p) => p.evaluate(() => [...document.querySelectorAll("#fio > .m")].filter((x) => x.getBoundingClientRect().height > 0).map((x) => getComputedStyle(x, "::after").content.replace(/^"|"$/g, "")));
const hoje = (p) => p.evaluate(async () => { const d = await EstudioDia.atualizar(); return { total: d.total, novas: d.joana.length, numero: document.getElementById("edHojeN").hidden ? 0 : Number(document.getElementById("edHojeN").textContent) }; });
const agoraBahia = (t) => new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Bahia", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(t).replace(", ", " às ");

test("HH-01 cada mensagem, dele e da Joana, mostra dia e hora do registro na hora da Bahia; o texto e o histórico não mudam", async () => {
  const ano = new Date().getFullYear();
  for (const tela of ["tablet-paisagem", "tablet-retrato"]) {
    const { c, d4 } = await aparelho(tela); d4.seq = 100;
    d4.ev = [ev(11, "pedido", "solicitante", "Pode montar a lista de aniversários?", `${ano - 1}-12-31T23:30:00Z`), ev(12, "resposta_joana", "joana", "Posso. Já passei para o D1 e aviso quando ficar pronto.", `${ano}-01-01T02:59:00Z`), ev(13, "mensagem_solicitante", "solicitante", "Certo, obrigado.", `${ano}-01-02T12:05:00Z`), ev(14, "resposta_joana", "joana", "Pronto: a lista está na aba Prévia.", `${ano}-01-02T12:06:00Z`)];
    const { p, erros } = await aba(c); await quieto(p, 4); const v = `/${ano - 1}`;
    assert.deepEqual(await rodapes(p), [`31/12${v} às 20:30`, `31/12${v} às 23:59`, "02/01 às 09:05", "02/01 às 09:06"]); await foto(p, "hh-" + tela);
    const m = await p.evaluate(() => { const x = document.getElementById("msgs"); return x.scrollHeight - x.scrollTop - x.clientHeight; }); assert.ok(m < 80, "abre no fim: " + m);
    const t0 = Date.now(); await p.fill("#txt", "mensagem de agora"); await p.click("#btEnv"); await quieto(p, 6); await p.waitForFunction(() => document.querySelectorAll("#fio > .m[data-quando]").length === 6);
    const u = (await rodapes(p)).slice(4), podem = [agoraBahia(t0), agoraBahia(Date.now())]; assert.ok(u.every((x) => podem.includes(x)), JSON.stringify([u, podem]));
    assert.equal(await p.locator("#fio > .m.joana .corpo").last().textContent(), "Resposta da Joana a: mensagem de agora");
    await p.reload(); await pronta(p); await quieto(p, 6); assert.deepEqual((await rodapes(p)).slice(4), u, "a hora é a do registro, igual ao recarregar"); assert.deepEqual(erros, []); await c.close();
  }
});

test("HH-02 mensagem sem rede fica sem hora até ser registrada", async () => {
  const { c, d4 } = await aparelho("notebook-1366", { vazio: true }), { p, erros } = await aba(c); d4.postFalha = true;
  await p.fill("#txt", "mensagem sem rede"); await p.click("#btEnv"); await p.waitForFunction(() => SolCanalJoana.pendentes("teste").length === 1); await p.waitForTimeout(500); assert.equal(await p.locator("#fio > .m.c[data-quando]").count(), 0);
  d4.postFalha = false; await p.evaluate(() => dispatchEvent(new Event("online"))); await quieto(p, 2); await p.waitForFunction(() => document.querySelectorAll("#fio > .m[data-quando]").length === 2); assert.deepEqual(erros, []); await c.close();
});

test("HH-03 histórico de 250 respostas já respondidas: o Hoje mostra 0, em aba nova e ao recarregar; nada some da conversa", async () => {
  const { c, d4 } = await aparelho("tablet-paisagem"), t0 = Date.now() - 864e5; d4.seq = 900;
  d4.ev = [ev(1, "pedido", "solicitante", "Pedido", new Date(t0).toISOString()), ...Array.from({ length: 250 }, (_, i) => ev(i + 2, "resposta_joana", "joana", "Registro " + (i + 1), new Date(t0 + (i + 1) * 1000).toISOString()))];
  const { p, erros } = await aba(c); await p.waitForFunction(() => EstudioJoana.mensagens("teste").length === 200, null, { timeout: 15000 });
  assert.deepEqual(await hoje(p), { total: 0, novas: 0, numero: 0 }); await p.click("#edHoje"); await p.waitForFunction(() => /Nada pendente/.test(document.getElementById("edSub").textContent)); assert.match(await p.innerText("#edSub"), /lido às \d\d:\d\d/); assert.equal(await p.locator("#edAntigo").count(), 0, "leitura boa não é dado antigo"); assert.equal(await p.locator("#edCorpo .ed-bloco", { hasText: "Recebimento" }).locator(".ed-q").count(), 0); await foto(p, "hh-hoje-zero");
  await p.reload(); await pronta(p); await p.waitForFunction(() => EstudioJoana.mensagens("teste").length === 200); assert.deepEqual(await hoje(p), { total: 0, novas: 0, numero: 0 });
  const outra = await c.newPage(); await outra.goto(p.url()); await pronta(outra); await outra.waitForFunction(() => EstudioJoana.mensagens("teste").length === 200); assert.deepEqual(await hoje(outra), { total: 0, novas: 0, numero: 0 }, "aba nova");
  assert.ok(await outra.locator("#fio > .m.joana").count() >= 200); assert.deepEqual(erros, []); await c.close();
});

test("HH-04 resposta que chega com a pessoa em outro projeto: aviso à parte, sem somar no número; abrir a conversa tira o aviso, e ele não volta em aba nova", async () => {
  const { c, d4 } = await aparelho("notebook-1366"), { p, erros } = await aba(c); await quieto(p, 12); await hoje(p); await projeto(p, "outro"); await p.waitForTimeout(1500);
  // o Estúdio só busca respostas do projeto aberto: a chegada pelo outro projeto é simulada na mesma lista que o painel lê
  await p.evaluate(() => { const orig = EstudioJoana.mensagens; window.__nova = { id: "DEM-20261229-HOJE0001#77", protocolo: "DEM-20261229-HOJE0001", tipo: "resposta_joana", texto: "Resposta nova", em: new Date(Date.now() + 1000).toISOString() }; EstudioJoana.mensagens = (x) => orig(x).concat(x === "teste" ? [window.__nova] : []); });
  assert.deepEqual(await hoje(p), { total: 0, novas: 1, numero: 0 }); assert.match(await p.textContent("#edSub").catch(() => ""), /^$|resposta nova/); assert.match(await p.innerText("#edFaixa"), /1 resposta nova da Joana/);
  await projeto(p, "teste"); await p.waitForFunction(() => EstudioDia.estado().ultimo.joana.length === 0, null, { timeout: 5000 }); assert.equal(await p.locator("#edFaixa").count(), 0);
  await projeto(p, "outro"); await p.waitForTimeout(500); assert.equal((await hoje(p)).novas, 0); assert.ok(await p.evaluate(() => Object.keys(localStorage).some((k) => k === "sol_dia_lidas_v1:u-1"))); assert.deepEqual(erros, []); await c.close();
});

test("HH-05 o que pede ação continua contando: impedimento e entrega sem aprovação somam no número; mensagem sem resposta aparece como aguardando", async () => {
  const { c, d4 } = await aparelho("notebook-1366"), h = (m) => new Date(Date.now() - m * 6e4).toISOString(); d4.seq = 50;
  d4.ev = [ev(1, "pedido", "solicitante", "A", h(50)), ev(2, "impedimento", "maestro", "Falta acesso", h(40)), ev(3, "pedido", "solicitante", "B", h(39), "DEM-20261229-HOJE0002"), ev(4, "resposta_joana", "joana", "ok", h(38), "DEM-20261229-HOJE0002"), ev(5, "entrega", "maestro", "pronto", h(30), "DEM-20261229-HOJE0002")];
  const { p, erros } = await aba(c); await p.waitForTimeout(800); const r = await p.evaluate(async () => { const d = await EstudioDia.atualizar(); return [d.total, d.falhasCanal.length, d.entregas.length, d.aguardando.length, d.joana.length]; });
  assert.deepEqual(r, [2, 1, 1, 1, 0]); assert.deepEqual(erros, []); await c.close();
});

test("HH-06 seis conversas antigas (só as três mais novas são acompanhadas ao vivo): todas as mensagens têm dia e hora", async () => {
  const { c, d4 } = await aparelho("notebook-1366"); d4.seq = 100;
  d4.ev = Array.from({ length: 6 }, (_, i) => [ev(10 + i * 2, "pedido", "solicitante", "Pergunta " + i, `2026-12-2${i}T12:00:00Z`, "DEM-2026122" + i + "-VELHA000"), ev(11 + i * 2, "resposta_joana", "joana", "Resposta " + i, `2026-12-2${i}T12:01:00Z`, "DEM-2026122" + i + "-VELHA000")]).flat();
  const { p, erros } = await aba(c); await quieto(p, 12); assert.deepEqual(await rodapes(p), Array.from({ length: 6 }, (_, i) => [`2${i}/12`, `2${i}/12`]).flat().map((d, i) => d + (new Date().getFullYear() === 2026 ? "" : "/2026") + " às 09:0" + (i % 2))); assert.deepEqual(erros, []); await c.close();
});

test("HH-07 (P-08 do D8) resposta com a conversa aberta e ninguém tocando: o Hoje avisa, a faixa espera 1 min; depois do aviso, toque, rolagem ou tecla não o tiram (2.8.0); tocar em Ler, sim", async () => {
  for (const jeito of ["toque", "rolagem", "tecla"]) {
    const { c, d4 } = await aparelho(jeito === "toque" ? "tablet-paisagem" : "notebook-1366"), { p, erros } = await aba(c); await quieto(p, 12); await p.click("#msgs", { position: { x: 60, y: 60 } }); assert.equal((await hoje(p)).novas, 0); await p.waitForTimeout(100);
    d4.ev.push(ev(++d4.seq, "resposta_joana", "joana", "Pode seguir com a opção A?", new Date(Date.now() + 1000).toISOString(), "DEM-20261221-HIST0001")); await p.evaluate(() => EstudioJoana.buscar()); await quieto(p, 13);
    assert.deepEqual(await hoje(p), { total: 0, novas: 1, numero: 0 }, jeito); assert.equal(await p.locator("#edFaixa").count(), 0, "a faixa não pula na frente de quem está conversando");
    await p.click("#edHoje"); await p.waitForFunction(() => /1 resposta nova da Joana/.test(document.getElementById("edSub").textContent)); assert.match(await p.innerText("#edCorpo"), /opção A/); await p.keyboard.press("Escape"); assert.equal((await hoje(p)).novas, 1, "abrir o Hoje não é ler a conversa");
    await p.evaluate(() => { const r = Date.now; Date.now = () => r() + 61000; }); await hoje(p); assert.match(await p.innerText("#edNova"), /1 resposta nova da Joana/);
    if (jeito === "toque") await p.touchscreen.tap(700, 400); else if (jeito === "rolagem") { await p.mouse.move(700, 400); await p.mouse.wheel(0, -40); } else { await p.focus("#txt"); await p.keyboard.type("s"); }
    await p.waitForTimeout(600); assert.equal((await hoje(p)).novas, 1, jeito + " não é ler"); assert.equal(await p.locator("#edNova").count(), 1);
    await p.click("#edNova"); await p.waitForFunction(() => EstudioDia.estado().ultimo.joana.length === 0 && !document.getElementById("edNova"), null, { timeout: 5000 }); assert.deepEqual(erros, []); await c.close();
  }
});

test("HH-08 (R-1 do D8) aba nova com 200 respostas no histórico: o Hoje lê uma vez, não uma por resposta", async () => {
  const { c, d4 } = await aparelho("notebook-1366"), t0 = Date.now() - 864e5; let n = 0; c.on("request", (q) => { if (/\/estudio\/v1\/pedidos/.test(q.url())) n++; }); d4.seq = 900;
  d4.ev = Array.from({ length: 6 }, (_, k) => [ev(1 + k, "pedido", "solicitante", "Pedido", new Date(t0).toISOString(), "DEM-20261229-RAJADA0" + k), ...Array.from({ length: 34 }, (_, i) => ev(10 + k * 40 + i, "resposta_joana", "joana", "R" + k + "-" + i, new Date(t0 + (k * 40 + i + 1) * 1000).toISOString(), "DEM-20261229-RAJADA0" + k))]).flat();
  const { p, erros } = await aba(c); await p.waitForFunction(() => EstudioJoana.mensagens("teste").length === 200, null, { timeout: 15000 }); await p.waitForTimeout(6000); assert.ok(n < 90, "leituras: " + n); assert.deepEqual(erros, []); await c.close();
});

test("HH-09 (P-09 do D8) resposta que ficou 5 s na tela e recebeu um toque: recarregar não a mostra como nova; sem o toque, ou com toque antes dos 5 s (2.8.0), mostra", async () => {
  for (const [toca, espera] of [[true, 5600], [true, 0], [false, 0]]) {
    const { c } = await aparelho("tablet-paisagem"), { p, erros } = await aba(c); await quieto(p, 12); await p.fill("#txt", "nova do roteiro"); await p.locator("#btEnv").tap(); await quieto(p, 14); await p.waitForTimeout(500 + espera);
    if (toca) await p.touchscreen.tap(700, 400); await p.reload(); await pronta(p); await quieto(p, 14); await p.waitForTimeout(1000); assert.deepEqual(await hoje(p), { total: 0, novas: toca && espera ? 0 : 1, numero: 0 }); assert.deepEqual(erros, []); await c.close();
  }
});
