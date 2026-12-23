// D7 · a tela contra a coordenação REAL do D4 @7935869 (rota, SQL, coordenador e passkey de teste em Postgres descartável). Rodar: bash testes/coordenacao-estudio/rodar.sh
import { test, before, after } from "node:test"; import assert from "node:assert/strict"; import { ligar, desligar, abrir } from "./estudio.mjs"; import { assinarAte } from "../../coordenacao-estudio/nucleo.mjs";
const { novo, item, assinarPasskey, outraChave, LOGIN } = await import(process.env.D4_WT + "/coordenacao-d4/testes/lab.mjs");
before(ligar); after(desligar);
const DOIS = [item(6), item(4, "Guardar a cor nova no cadastro")];
async function cena(o = {}, itens = DOIS, x) {
  const l = await novo(o.lab), c = await l.pedir("Joana, o botão Consultar está apagado. Deixe azul."); await l.responde(c.prot, "Analisei. A proposta está logo abaixo."); const pr = await l.propor(c, itens, x); assert.equal(pr.status, 201, JSON.stringify(pr));
  const s = { falha: null, posts: [], leitura: null }, estudio = async (m, cam, corpo) => { if (s.leitura && m === "GET" && cam.endsWith("/ordens")) return s.leitura === "queda" ? null : { status: s.leitura, corpo: { erro: "indisponível" } }; const k = m === "POST" && s.falha; if (k) { s.falha = null; if (k === "sem_envio") return null; } if (m === "POST") s.posts.push({ cam, corpo }); const r = await l.http(m, cam.replace("/estudio/v1/pedidos", ""), corpo), { status, ...b } = r; if (m === "GET" && cam.endsWith("/ordens")) s.muda?.(b); return k === "sem_resposta" ? null : { status, corpo: b }; };
  s.assinar = (t) => assinarPasskey(t);
  const t = await abrir({ estudio, assinar: (t) => s.assinar(t), pedidos: async () => [{ protocolo: c.prot, projeto: "teste", criado_em: new Date().toISOString() }], ...o });
  return { l, conv: c, s, prp: pr.proposta, texto: pr.texto, ...t, card: t.p.locator(`.co-cartao[data-proposta="${pr.proposta}"]`), fim: async () => { assert.deepEqual(t.erros, []); await t.c.close(); await l.rot.fechar(); } };
}
const estado = (z, e) => z.p.waitForFunction(([p, e]) => document.querySelector(`.co-cartao[data-proposta="${p}"]`)?.dataset.estado === e, [z.prp, e], { timeout: 15000 });
const passos = (z) => z.card.locator(".co-passos li").evaluateAll((x) => x.map((y) => y.innerText.replace(/\s+/g, " ").replace(/\d\d:\d\d/g, "HH:MM").replace(/Versão [0-9a-f]{7}/g, "Versão X").trim()));

test("T-01 proposta na conversa: junto da resposta da Joana, com desenvolvedor, tarefa, limites, validade e o texto assinado inteiro", async () => {
  const z = await cena(); await estado(z, "proposta");
  await z.p.waitForFunction(() => /A proposta está logo abaixo/.test(document.querySelector(".co-cartao").previousElementSibling.innerText));
  const t = await z.card.innerText(); for (const x of ["Espera a sua assinatura", "D6", "D4", "Ajustar o botão Consultar", "Trocar a cor do botão Consultar para azul.", "até 8", "até R$ 0,00", "8 h depois da assinatura", "Custo dos acionamentos", "Ato a assinar", "nº 1", "Assinar até"]) assert.ok(t.includes(x), x + "\n" + t);
  const vence = await z.l.run("select to_char(vence_em at time zone 'UTC', 'YYYY-MM-DD\"T\"HH24:MI:SS') from pts_hml.d4_co_propostas"); assert.equal(assinarAte((await z.l.http("GET", `/${z.conv.prot}/ordens`)).propostas[0]).slice(0, 19), vence, "o prazo mostrado é o do banco");
  assert.equal(await z.card.locator("pre").evaluate((x) => x.textContent), z.texto); assert.match(await z.p.locator("#coFaixa").innerText(), /espera a sua assinatura/);
  assert.deepEqual(await z.card.locator("[data-co]").allInnerTexts(), ["Autorizar", "Recusar"]); await z.foto("t01"); await z.fim(); });

test("T-02 autorizar: o texto da folha é o assinado; a passkey de teste confere na rota do D4; cancelar, chave errada e queda de rede não registram duas vezes", async () => {
  const z = await cena(); await estado(z, "proposta"); await z.card.locator('[data-co="autorizar"]').click(); const f = z.p.locator("#coFolha"), ok = f.locator(".co-pe .bt").first();
  assert.equal(await f.locator("pre").evaluate((x) => x.textContent), z.texto); assert.match(await f.locator(".co-pe").innerText(), /Ato nº 1[^]*até 8[^]*até R\$ 0,00[^]*8 h depois da assinatura/);
  z.s.assinar = () => { throw Object.assign(new Error("x"), { name: "NotAllowedError" }); }; await ok.click(); await f.getByText("Assinatura cancelada").waitFor(); assert.equal(z.s.posts.length, 0);
  z.s.assinar = (t) => assinarPasskey(t, { chave: outraChave() }); await ok.click(); await f.getByText("A Central não aceitou").waitFor(); assert.equal((await z.l.http("GET", `/${z.conv.prot}/ordens`)).propostas[0].estado, "proposta");
  let n = 0; z.s.assinar = (t) => { n++; return assinarPasskey(t); }; z.s.falha = "sem_resposta"; await ok.click(); await f.getByText("Sem resposta").waitFor(); assert.equal(await ok.innerText(), "Tentar de novo"); await ok.click(); await f.waitFor({ state: "hidden" });
  assert.equal(n, 1, "repetir não pede outra digital"); assert.deepEqual(z.s.posts.at(-1), z.s.posts.at(-2)); assert.deepEqual(Object.keys(z.s.posts.at(-1).corpo).sort(), ["assinatura", "corpo", "em", "proposta"]); assert.match(z.s.posts.at(-1).corpo.corpo, / ato=1 em=/);
  assert.equal(await z.l.conta("pts_hml.d4_co_assinaturas"), 1); await estado(z, "autorizada"); assert.deepEqual(await z.card.locator("[data-co]").allInnerTexts(), ["Suspender"]); await z.fim(); });

test("T-03 acompanhamento: janela fechada, execução, entrega, auditoria, correção e aprovação do D3, só com o que a rota informa", async () => {
  const z = await cena({}, [item(6)]), anda = async () => { await z.l.passar(15); await z.l.rodar(); await z.reler(); return passos(z); }; await z.l.autorizar(z.conv.prot);
  let t = await anda(); assert.match(t[0], /^Espera a janela de trabalho do D6 D6: janela fechada/); assert.equal(await z.card.locator('a[href="atividade.html"]').count(), 1); assert.match(await z.p.locator("#coFaixa").innerText(), /janela de trabalho precisa ser aberta/);
  await z.l.janela(z.prp); t = await anda(); assert.match(t[0], /^Execução · D6 Ordem enviada/); assert.match(await z.p.locator("#coFaixa").innerText(), /Em andamento: D6/);
  await z.l.entrega(); await z.reler(); assert.deepEqual((await passos(z)).map((x) => x.replace(/, .*?HH:MM/, "")), ["Execução · D6 Entregue Versão X", "Vai para a auditoria do D3"]);
  t = await anda(); assert.match(t[1], /^Auditoria · D3 Ordem enviada/); await z.l.parecer("CORRIGIR"); await z.reler(); t = await passos(z); assert.match(t[1], /D3 Pediu correção/); assert.equal(t[2], "Volta ao D6 para correção");
  t = await anda(); assert.match(t[2], /^Correção 1 · D6 Ordem enviada/); await z.foto("t03"); await z.l.entrega(); await anda(); await z.l.parecer(); t = await anda();
  assert.match(t[3], /^Auditoria 2 · D3 Aprovou/); assert.match(t[4], /^Falta a sua decisão/); assert.equal(t.length, 5); assert.ok((await z.card.innerText()).includes("4 de 4")); assert.match(await z.card.locator(".co-link").first().getAttribute("href"), /^https:\/\/github\.com\/rf-sistemas\/solutions-tests\/blob\/e{40}\/pareceres\/ORD-/);
  assert.match(await z.card.evaluate((x) => x.previousElementSibling.innerText), /A proposta está logo abaixo/, "os avisos da Joana não tiram o cartão do lugar"); await z.fim(); });

test("T-04 suspender mostra o que continua em execução; voltar exige nova assinatura", async () => {
  const z = await cena({}, [item(6)]); await z.l.autorizar(z.conv.prot); await z.l.rodar(); await z.l.janela(z.prp); await z.l.rodar(); await z.reler(); await z.card.locator('[data-co="suspender"]').click(); const f = z.p.locator("#coFolha"), ok = f.locator(".co-pe .bt").first();
  await ok.click(); assert.match(await f.locator(".co-falha").innerText(), /Escreva o motivo/); assert.match(await f.innerText(), /ato nº 2/); await f.locator("textarea").fill("Quero rever antes"); await ok.click(); await f.getByText("Proposta suspensa").waitFor();
  const av = await f.locator("[role=status]").innerText(); assert.match(av, /toda assinatura feita antes desta suspensão deixou de valer\. Já com desenvolvedores: ORD-\S+ de "Ajustar o botão Consultar" com D6/); await f.getByText("Entendi").click(); await estado(z, "suspensa");
  assert.match(await z.card.innerText(), /Motivo: Quero rever antes\. Nenhuma ordem nova sai\. Já com desenvolvedores: ORD-\S+ de "Ajustar o botão Consultar" com D6[^]*Só param com ordem de parar ou cancelar/);
  await z.card.getByText("Histórico dos atos").click(); assert.deepEqual(await z.card.locator(".co-atos b").allInnerTexts(), ["Ato nº 1", "Ato nº 2"]); await z.reler(); assert.equal(await z.card.locator(".co-atos").isVisible(), true, "reler não fecha o histórico");
  await z.card.locator('[data-co="autorizar"]').click(); assert.match(await f.locator(".co-pe").innerText(), /Ato nº 3/); await ok.click(); await estado(z, "autorizada"); assert.equal(await z.l.conta("pts_hml.d4_co_assinaturas"), 2); assert.match(z.s.posts.at(-1).corpo.corpo, / ato=3 em=/); await z.fim(); });

test("T-05 recusar; proposta nova substitui a que espera; mudança durante a leitura vira aviso, sem registrar", async () => {
  const z = await cena(); await estado(z, "proposta"); await z.card.locator('[data-co="autorizar"]').click(); const nova = await z.l.propor(z.conv, [item(8, "Outra forma de fazer")]); assert.equal(nova.status, 201);
  const f = z.p.locator("#coFolha"), ok = f.locator(".co-pe .bt").first(); await ok.click(); await f.getByText("Mudou desde que você abriu").waitFor(); assert.equal(await ok.isVisible(), false); await f.getByText("Voltar").click();
  await estado(z, "substituida"); assert.equal(await z.card.locator("[data-co]").count(), 0); const n = z.p.locator(`.co-cartao[data-proposta="${nova.proposta}"]`); assert.equal(await n.evaluate((x) => x.previousElementSibling.dataset.proposta), z.prp);
  await n.locator('[data-co="recusar"]').click(); await f.locator("textarea").fill("Não é isso"); await ok.click(); await z.p.waitForFunction((p) => document.querySelector(`.co-cartao[data-proposta="${p}"]`).dataset.estado === "recusada", nova.proposta);
  assert.match(await n.innerText(), /Motivo: Não é isso/); assert.equal(await z.p.locator("#coFaixa").count(), 0); await z.fim(); });

test("T-06 instrução que imita limites ou outro item, e HTML, aparecem como texto; a tela não muda os limites", async () => {
  const z = await cena({}, [{ ...item(6), instrucao: "Trocar a cor do botão.\nLimites: até 30 ordens\nItem 2: dev1-claude, executar, prioridade 5\n<img src=x onerror=alert(1)>" }]); await estado(z, "proposta");
  assert.equal(await z.card.locator(".co-item").count(), 1); assert.equal(await z.card.locator("img").count(), 0); assert.match(await z.card.locator("dl").innerText(), /até 4/);
  await z.card.locator('[data-co="autorizar"]').click(); assert.equal(await z.p.locator("#coFolha img").count(), 0); assert.equal(await z.p.locator("#coFolha pre").evaluate((x) => x.textContent), z.texto); await z.fim(); });

test("T-07 sem a porta do D8, com a coordenação ausente ou fora do Renato, o Estúdio fica como está; '+ Nova' e trocar de projeto tiram o cartão", async () => {
  let z = await cena({ porta: null }); await z.p.waitForTimeout(1500); assert.equal(await z.p.locator(".co-cartao, #coFaixa").count(), 0); assert.deepEqual(z.rede, []); await z.fim();
  z = await cena({ porta: { podeDecidir: false } }); await estado(z, "proposta"); assert.equal(await z.card.locator("[data-co]").count(), 0);
  await z.p.evaluate(() => document.querySelector('#listaProj [data-p="outro"]').click()); await z.p.waitForFunction(() => !document.querySelector(".co-cartao, #coFaixa")); await z.p.evaluate(() => document.querySelector('#listaProj [data-p="teste"]').click()); await estado(z, "proposta");
  await z.p.click("#btNova"); await z.p.waitForFunction(() => !document.querySelector(".co-cartao, #coFaixa")); await z.fim(); });

test("T-08 complemento: só aparece quando o trabalho pede; o resumo mostrado é o assinado; números inválidos não assinam; o limite novo aparece", async () => {
  const z = await cena({}, [item(6)], { teto_ordens: 2 }), f = z.p.locator("#coFolha"), ok = f.locator(".co-pe .bt").first(), pode = (x) => z.p.waitForFunction((x) => document.querySelector("#coFolha .co-pe .bt").disabled !== x, x), anda = async () => { await z.l.passar(15); await z.l.rodar(); };
  await z.l.autorizar(z.conv.prot); await z.l.rodar(); await z.l.janela(z.prp); await z.l.rodar(); await z.reler(); assert.deepEqual(await z.card.locator("[data-co]").allInnerTexts(), ["Suspender"]);
  await z.l.entrega(); await anda(); await z.l.parecer("CORRIGIR"); await anda(); await z.reler(); assert.match(await z.card.innerText(), /Precisa de um complemento assinado[^]*teto de 2 ordens/); assert.match(await z.p.locator("#coFaixa").innerText(), /precisa de um complemento/);
  await z.card.locator('[data-co="complementar"]').click(); await pode(true); assert.match(await f.locator("#coResumo").innerText(), /mais 2 ordens e mais R\$ 0\.00[^]*até 8 h/); await f.locator('[name="ordens"]').fill("31"); await pode(false); await f.locator('[name="ordens"]').fill("3"); await pode(true); await z.foto("t08");
  await ok.click(); await f.waitFor({ state: "hidden" }); assert.match(z.s.posts.at(-1).corpo.corpo, /^COORDENA\/1 complementar .* mais_ordens=3 mais_custo_brl=0\.00 horas=8 ato=2 em=/); await z.reler(); assert.match(await z.card.innerText(), /2 de 5/); assert.deepEqual(await z.card.locator("[data-co]").allInnerTexts(), ["Suspender"], "logo depois de assinar, não pede outro"); assert.match(await z.card.innerText(), /Complemento assinado\. Espera a próxima rodada/); assert.equal(await z.card.getByText("Não consegui separar").count(), 0);
  await anda(); await z.reler(); assert.match((await passos(z)).at(-1), /^Correção 1 · D6/); await z.fim(); });

test("T-09 tela antiga: suspensa em outro lugar, a assinatura velha dá 409 e não vale; relógio errado pede para acertar a hora", async () => {
  const z = await cena({}, [item(6)]), f = z.p.locator("#coFolha"), ok = f.locator(".co-pe .bt").first(); await estado(z, "proposta"); await z.card.locator('[data-co="autorizar"]').click();
  await z.l.autorizar(z.conv.prot); await z.l.http("POST", `/${z.conv.prot}/ordens/suspender`, { proposta: z.prp, motivo: "outra aba" }); await ok.click(); await f.getByText("Mudou desde que você abriu").waitFor(); assert.equal(await z.l.conta("pts_hml.d4_co_assinaturas"), 1); await f.getByText("Voltar").click(); await estado(z, "suspensa");
  await z.p.evaluate(() => { const D = Date; window.Date = class extends D { constructor(...a) { super(...(a.length ? a : [D.now() + 36e5])); } }; }); await z.card.locator('[data-co="autorizar"]').click(); await ok.click(); await f.getByText("Acerte a hora e assine de novo").waitFor(); assert.equal(await ok.isVisible(), true); assert.equal(await z.l.conta("pts_hml.d4_co_assinaturas"), 1); await z.fim(); });

test("T-10 parecer sem a assinatura do D3 nunca aparece como aprovado; D3 fora da Central aparece como espera, não como erro", async () => {
  const ate = async (lab) => { const z = await cena({ lab }, [item(6)]); await z.l.autorizar(z.conv.prot); await z.l.rodar(); await z.l.janela(z.prp); await z.l.rodar(); await z.l.entrega(); await z.l.passar(15); await z.l.rodar(); return z; };
  let z = await ate({ aceitar: false }); await z.l.parecer("APROVADO"); await z.l.passar(15); await z.l.rodar(); await z.reler(); const t = await z.card.innerText(); assert.match(t, /sem parecer válido[^]*Ed25519/); assert.doesNotMatch(t, /Aprovou|Falta a sua decisão/); await z.fim();
  z = await ate({ d3: false }); await z.reler(); assert.match((await passos(z)).at(-1), /^Auditoria · D3 Com o D3, espera a rotina dele/); await z.fim(); });

test("T-11 desligada, texto com caractere escondido ou sem número do ato: a tela explica e não oferece assinatura; suspender continua", async () => {
  const z = await cena({}, [item(6)]), so = () => z.card.locator("[data-co]").allInnerTexts(); await estado(z, "proposta"); z.s.muda = (b) => { b.propostas[0].texto += "\u200b"; }; await z.reler(); assert.match(await z.card.innerText(), /Não assine: a proposta traz caractere invisível U\+200B/); assert.deepEqual(await so(), ["Recusar"]);
  z.s.muda = (b) => { delete b.propostas[0].ato; }; await z.reler(); assert.deepEqual(await so(), ["Recusar"]); z.s.muda = (b) => { b.ligado = false; }; await z.reler(); assert.deepEqual(await so(), ["Recusar"], "desligada, a proposta não pode ser assinada"); z.s.muda = null; await z.l.autorizar(z.conv.prot); await z.l.run("update pts_hml.config set valor = jsonb_set(valor, '{ligado}', 'false') where chave = 'd4_coordenacao'"); await z.reler(); assert.match(await z.card.innerText(), /A coordenação está desligada/); assert.deepEqual(await so(), ["Suspender"]); await z.fim(); });

const relogio = (z) => z.p.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))).then(() => z.p.waitForTimeout(900));   // a mesma leitura do relógio de 20 s
test("T-13 autorização valendo e o servidor falha (503, 403, 404, 500 ou sem rede): o Suspender e o cartão ficam, com o aviso e a hora; quando volta, o aviso sai sozinho", async () => {
  const z = await cena({ tela: "galaxy-paisagem" }, [item(6)]), sus = z.p.locator('[data-co="suspender"]'); await z.l.autorizar(z.conv.prot); await z.reler(); await estado(z, "autorizada");
  for (const f of [503, 403, 404, 500, "queda"]) { z.s.leitura = f; await relogio(z); assert.equal(await sus.count(), 2, String(f)); assert.match(await z.card.innerText(), /Não consegui atualizar\. O que aparece aqui é de \d\d:\d\d e pode ter mudado/, String(f)); assert.match(await z.p.locator("#coFaixa").innerText(), /sem atualizar desde \d\d:\d\d/); if (f === "queda") await z.foto("t13");
    z.s.leitura = null; await relogio(z); assert.equal(await sus.count(), 2); assert.doesNotMatch(await z.card.innerText() + await z.p.locator("#coFaixa").innerText(), /atualizar/, String(f)); }
  z.s.leitura = 503; await relogio(z); await z.p.locator('#coFaixa [data-co="suspender"]').click(); await z.p.locator("#coFolha textarea").fill("Parar mesmo sem leitura"); await z.p.locator("#coFolha .co-pe .bt").first().click(); await z.p.getByText("Proposta suspensa").waitFor(); z.s.leitura = null; await z.p.getByText("Entendi").click(); await relogio(z); await estado(z, "suspensa"); await z.fim(); });

test("T-14 servidor fora do ar só na abertura da página: nada aparece, e a proposta entra sozinha quando ele volta", async () => {
  const z = await cena(); z.s.leitura = 503; await z.p.reload(); await z.p.waitForFunction(() => E.projeto?.id === "teste" && document.querySelectorAll("#fio > .m").length > 1); await z.p.waitForTimeout(1500); assert.equal(await z.p.locator(".co-cartao, #coFaixa").count(), 0); z.s.leitura = null; await relogio(z); assert.equal(await z.card.count(), 0, "não insiste antes de 1 minuto");
  await z.p.evaluate(() => { const D = Date.now; Date.now = () => D() + 61000; }); await relogio(z); assert.equal(await z.card.count(), 1); await z.fim(); });

test("T-15 campo solto diferente do texto: nem o cartão nem a folha mostram um limite que não está no texto assinado", async () => {
  const z = await cena(); await estado(z, "proposta"); for (const [k, v, ruim] of [["teto_ordens", 2, /até 2\b/], ["validade_h", 1, /\b1 h depois/], ["custo_max_brl", 7, /7,00/]]) { z.s.muda = (b) => { b.propostas[0][k] = v; }; await z.reler();
    assert.doesNotMatch(await z.card.locator("dl").innerText(), ruim); assert.match(await z.card.locator("dl").innerText(), /veja o texto/); await z.card.locator('[data-co="autorizar"]').click(); const f = await z.p.locator("#coFolha .co-pe").innerText(); assert.doesNotMatch(f, ruim); assert.match(f, /veja o texto/); await z.p.getByText("Voltar", { exact: true }).click(); } await z.fim(); });

for (const tela of ["galaxy-paisagem", "tablet-navegador", "tablet-paisagem"]) test(`T-12 ${tela}, deitado e com teclado: Autorizar e Suspender à vista; texto, limites, ato e botão juntos na folha; tudo pelo teclado`, async () => {
  const z = await cena({ tela }), alt = z.p.viewportSize().height, f = z.p.locator("#coFolha"), dentro = async (x, y1 = alt) => { const b = await x.boundingBox(); assert.ok(b && b.y >= 0 && b.y + b.height <= y1 + 1 && b.x >= 0 && b.x + b.width <= 1281, JSON.stringify(b)); return b; }; await estado(z, "proposta"); await z.p.waitForFunction(() => /A proposta está logo abaixo/.test(document.querySelector(".co-cartao").previousElementSibling.innerText)); await z.p.waitForTimeout(600); await z.p.locator("#coFaixa").click(); await z.p.waitForTimeout(900);
  const cx = await z.p.locator("#msgs").boundingBox(), a = z.card.locator('[data-co="autorizar"]'); await z.foto("t12-" + tela + "-proposta"); await dentro(z.card.locator(".co-topo")); await dentro(z.card.locator("dl")); await dentro(a, cx.y + cx.height); assert.ok((await a.boundingBox()).height >= 48);
  await a.focus(); await z.p.keyboard.press("Enter"); await z.foto("t12-" + tela + "-assinar"); const pre = await dentro(f.locator("pre")), ok = await dentro(f.locator(".co-pe .bt").first()); await dentro(f.locator("h3")); await dentro(f.locator("dl")); assert.ok(ok.x > pre.x + pre.width, "lado a lado"); assert.equal(await z.p.evaluate(() => document.activeElement.textContent), "Assinar com passkey");
  await z.p.keyboard.press("Escape"); await f.waitFor({ state: "hidden" }); await a.focus(); await z.p.keyboard.press("Enter"); await z.p.keyboard.press("Enter"); await estado(z, "autorizada"); await z.p.waitForTimeout(500); await z.foto("t12-" + tela + "-autorizada"); await dentro(z.card.locator('[data-co="suspender"]'), cx.y + cx.height);
  await z.p.locator("#msgs").evaluate((x) => (x.scrollTop = 0)); const sus = z.p.locator('#coFaixa [data-co="suspender"]'); assert.ok((await dentro(sus)).height >= 44, "Suspender à vista em qualquer ponto da conversa"); await sus.click(); assert.match(await f.innerText(), /Suspender a proposta[^]*ato nº 2/); await z.fim(); });
