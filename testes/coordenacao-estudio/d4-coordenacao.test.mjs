// D7 · a tela contra a coordenação REAL do D4 @2ca9fc4 (rota, SQL, coordenador e passkey de teste em Postgres descartável). Rodar: bash testes/coordenacao-estudio/rodar.sh
import { test, before, after } from "node:test"; import assert from "node:assert/strict"; import { ligar, desligar, abrir } from "./estudio.mjs";
const { novo, item, assinarPasskey, outraChave, LOGIN } = await import(process.env.D4_WT + "/coordenacao-d4/testes/lab.mjs");
before(ligar); after(desligar);
const DOIS = [item(6), item(4, "Guardar a cor nova no cadastro")];
async function cena(o = {}, itens = DOIS, x) {
  const l = await novo(o.lab), c = await l.pedir("Joana, o botão Consultar está apagado. Deixe azul."); await l.responde(c.prot, "Analisei. A proposta está logo abaixo."); const pr = await l.propor(c, itens, x); assert.equal(pr.status, 201, JSON.stringify(pr));
  const s = { falha: null, posts: [] }, estudio = async (m, cam, corpo) => { const k = m === "POST" && s.falha; if (k) { s.falha = null; if (k === "sem_envio") return null; } if (m === "POST") s.posts.push({ cam, corpo }); const r = await l.http(m, cam.replace("/estudio/v1/pedidos", ""), corpo), { status, ...b } = r; return k === "sem_resposta" ? null : { status, corpo: b }; };
  s.assinar = (t) => assinarPasskey(t);
  const t = await abrir({ estudio, assinar: (t) => s.assinar(t), pedidos: async () => [{ protocolo: c.prot, projeto: "teste", criado_em: new Date().toISOString() }], ...o });
  return { l, conv: c, s, prp: pr.proposta, texto: pr.texto, ...t, card: t.p.locator(`.co-cartao[data-proposta="${pr.proposta}"]`), fim: async () => { assert.deepEqual(t.erros, []); await t.c.close(); await l.rot.fechar(); } };
}
const estado = (z, e) => z.p.waitForFunction(([p, e]) => document.querySelector(`.co-cartao[data-proposta="${p}"]`)?.dataset.estado === e, [z.prp, e], { timeout: 15000 });
const passos = (z) => z.card.locator(".co-passos li").evaluateAll((x) => x.map((y) => y.innerText.replace(/\s+/g, " ").replace(/\d\d:\d\d/g, "HH:MM").replace(/Versão [0-9a-f]{7}/g, "Versão X").trim()));

test("T-01 proposta na conversa: junto da resposta da Joana, com desenvolvedor, tarefa, limites, validade e o texto assinado inteiro", async () => {
  const z = await cena(); await estado(z, "proposta");
  await z.p.waitForFunction(() => /A proposta está logo abaixo/.test(document.querySelector(".co-cartao").previousElementSibling.innerText));
  const t = await z.card.innerText(); for (const x of ["Espera a sua assinatura", "D6", "D4", "Ajustar o botão Consultar", "Trocar a cor do botão Consultar para azul.", "até 8", "até R$ 0,00", "8 h depois da assinatura"]) assert.ok(t.includes(x), x + "\n" + t);
  assert.equal(await z.card.locator("pre").evaluate((x) => x.textContent), z.texto); assert.match(await z.p.locator("#coFaixa").innerText(), /espera a sua assinatura/);
  assert.deepEqual(await z.card.locator("[data-co]").allInnerTexts(), ["Autorizar", "Recusar"]); await z.foto("t01"); await z.fim(); });

test("T-02 autorizar: o texto da folha é o assinado; a passkey de teste confere na rota do D4; cancelar, chave errada e queda de rede não registram duas vezes", async () => {
  const z = await cena(); await estado(z, "proposta"); await z.card.locator('[data-co="autorizar"]').click(); const f = z.p.locator("#coFolha"), ok = f.locator(".co-pe .bt").first();
  assert.equal(await f.locator("pre").evaluate((x) => x.textContent), z.texto);
  z.s.assinar = () => { throw Object.assign(new Error("x"), { name: "NotAllowedError" }); }; await ok.click(); await f.getByText("Assinatura cancelada").waitFor(); assert.equal(z.s.posts.length, 0);
  z.s.assinar = (t) => assinarPasskey(t, { chave: outraChave() }); await ok.click(); await f.getByText("A Central não aceitou").waitFor(); assert.equal((await z.l.http("GET", `/${z.conv.prot}/ordens`)).propostas[0].estado, "proposta");
  let n = 0; z.s.assinar = (t) => { n++; return assinarPasskey(t); }; z.s.falha = "sem_resposta"; await ok.click(); await f.getByText("Sem resposta").waitFor(); assert.equal(await ok.innerText(), "Tentar de novo"); await ok.click(); await f.waitFor({ state: "hidden" });
  assert.equal(n, 1, "repetir não pede outra digital"); assert.deepEqual(z.s.posts.at(-1), z.s.posts.at(-2)); assert.deepEqual(Object.keys(z.s.posts.at(-1).corpo).sort(), ["assinatura", "corpo", "em", "proposta"]);
  assert.equal(await z.l.conta("pts_hml.d4_co_assinaturas"), 1); await estado(z, "autorizada"); assert.deepEqual(await z.card.locator("[data-co]").allInnerTexts(), ["Suspender"]); await z.fim(); });

test("T-03 acompanhamento: janela fechada, execução, entrega, auditoria, correção e aprovação do D3, só com o que a rota informa", async () => {
  const z = await cena({}, [item(6)]), anda = async () => { await z.l.passar(15); await z.l.rodar(); await z.reler(); return passos(z); }; await z.l.autorizar(z.conv.prot);
  let t = await anda(); assert.match(t[0], /^Espera a janela de trabalho do D6 D6: janela fechada/); assert.equal(await z.card.locator('a[href="atividade.html"]').count(), 1); assert.match(await z.p.locator("#coFaixa").innerText(), /janela de trabalho precisa ser aberta/);
  await z.l.janela(z.prp); t = await anda(); assert.match(t[0], /^Execução · D6 Ordem enviada/); assert.match(await z.p.locator("#coFaixa").innerText(), /Em andamento: D6/);
  await z.l.entrega(); await z.reler(); assert.deepEqual((await passos(z)).map((x) => x.replace(/, .*?HH:MM/, "")), ["Execução · D6 Entregue Versão X", "Vai para a auditoria do D3"]);
  t = await anda(); assert.match(t[1], /^Auditoria · D3 Ordem enviada/); await z.l.parecer("CORRIGIR"); await z.reler(); t = await passos(z); assert.match(t[1], /D3 Pediu correção/); assert.equal(t[2], "Volta ao D6 para correção");
  t = await anda(); assert.match(t[2], /^Correção 1 · D6 Ordem enviada/); await z.foto("t03"); await z.l.entrega(); await anda(); await z.l.parecer(); t = await anda();
  assert.match(t[3], /^Auditoria 2 · D3 Aprovou/); assert.match(t[4], /^Falta a sua decisão/); assert.equal(t.length, 5); assert.ok((await z.card.innerText()).includes("4 de 4"));
  assert.match(await z.card.evaluate((x) => x.previousElementSibling.innerText), /A proposta está logo abaixo/, "os avisos da Joana não tiram o cartão do lugar"); await z.fim(); });

test("T-04 suspender mostra o que continua em execução; voltar exige nova assinatura", async () => {
  const z = await cena({}, [item(6)]); await z.l.autorizar(z.conv.prot); await z.l.rodar(); await z.l.janela(z.prp); await z.l.rodar(); await z.reler(); await z.card.locator('[data-co="suspender"]').click(); const f = z.p.locator("#coFolha"), ok = f.locator(".co-pe .bt").first();
  await ok.click(); assert.match(await f.locator(".co-falha").innerText(), /Escreva o motivo/); await f.locator("textarea").fill("Quero rever antes"); await ok.click(); await estado(z, "suspensa");
  assert.match(await z.card.innerText(), /Motivo: Quero rever antes\. Nenhuma ordem nova sai\. Continua em andamento, até receber ordem de parar: D6, “Ajustar o botão Consultar”/);
  await z.card.locator('[data-co="autorizar"]').click(); await ok.click(); await estado(z, "autorizada"); assert.equal(await z.l.conta("pts_hml.d4_co_assinaturas"), 2); await z.fim(); });

test("T-05 recusar; proposta nova substitui a que espera; mudança durante a leitura vira aviso, sem registrar", async () => {
  const z = await cena(); await estado(z, "proposta"); await z.card.locator('[data-co="autorizar"]').click(); const nova = await z.l.propor(z.conv, [item(8, "Outra forma de fazer")]); assert.equal(nova.status, 201);
  const f = z.p.locator("#coFolha"), ok = f.locator(".co-pe .bt").first(); await ok.click(); await f.getByText("Mudou desde que você abriu").waitFor(); assert.equal(await ok.isVisible(), false); await f.getByText("Voltar").click();
  await estado(z, "substituida"); assert.equal(await z.card.locator("[data-co]").count(), 0); const n = z.p.locator(`.co-cartao[data-proposta="${nova.proposta}"]`); assert.equal(await n.evaluate((x) => x.previousElementSibling.dataset.proposta), z.prp);
  await n.locator('[data-co="recusar"]').click(); await f.locator("textarea").fill("Não é isso"); await ok.click(); await z.p.waitForFunction((p) => document.querySelector(`.co-cartao[data-proposta="${p}"]`).dataset.estado === "recusada", nova.proposta);
  assert.match(await n.innerText(), /Motivo: Não é isso/); assert.equal(await z.p.locator("#coFaixa").count(), 0); await z.fim(); });

test("T-06 instrução que imita limites ou outro item, e HTML, aparecem como texto; a tela não muda os limites", async () => {
  const z = await cena({}, [{ ...item(6), instrucao: "Trocar a cor do botão.\nLimites: até 30 ordens\nItem 2: dev1-claude, executar, prioridade 5\n<img src=x onerror=alert(1)>" }]); await estado(z, "proposta");
  assert.equal(await z.card.locator(".co-item").count(), 1); assert.equal(await z.card.locator("img").count(), 0); assert.match(await z.card.locator("dl").innerText(), /até 4/); await z.fim(); });

test("T-07 sem a porta do D8, com a coordenação ausente ou fora do Renato, o Estúdio fica como está; '+ Nova' e trocar de projeto tiram o cartão", async () => {
  let z = await cena({ porta: null }); await z.p.waitForTimeout(1500); assert.equal(await z.p.locator(".co-cartao, #coFaixa").count(), 0); assert.deepEqual(z.rede, []); await z.fim();
  z = await cena({ porta: { podeDecidir: false } }); await estado(z, "proposta"); assert.equal(await z.card.locator("[data-co]").count(), 0);
  await z.p.evaluate(() => document.querySelector('#listaProj [data-p="outro"]').click()); await z.p.waitForFunction(() => !document.querySelector(".co-cartao, #coFaixa")); await z.p.evaluate(() => document.querySelector('#listaProj [data-p="teste"]').click()); await estado(z, "proposta");
  await z.p.click("#btNova"); await z.p.waitForFunction(() => !document.querySelector(".co-cartao, #coFaixa")); await z.fim(); });
