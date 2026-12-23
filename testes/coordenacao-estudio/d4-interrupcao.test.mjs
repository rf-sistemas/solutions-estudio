// D7 · interrupção assinada contra a Central REAL do D4 @2ca9fc4 (RETIRADA-MAESTRO/1, tipo "interromper"), em Postgres descartável; GitHub e passkey fictícios.
// A conversa (proposta já aprovada pelo D3) é montada aqui no formato da rota; a tarefa é a da Central de verdade.
import { test, before, after } from "node:test"; import assert from "node:assert/strict"; import { ligar, desligar, abrir } from "./estudio.mjs"; import { conversaAprovada } from "./conversa.mjs";
const real = globalThis.fetch, { central, assinarPasskey, outraChave } = await import(process.env.D4_WT + "/decisao-segura-d4/testes/apoio/central.mjs");
before(ligar); after(desligar);
async function cena(nome) {
  const c = await (await central(nome)).autorizada(), v = conversaAprovada(c.t), s = { perder: false, posts: [], assinar: (t) => assinarPasskey(t) };
  const z = await abrir({ ...v, assinar: (t) => s.assinar(t), central: async (m, rota, corpo) => { const { st, ...b } = await c.pede(rota.replace("/pts/v1/", ""), corpo ?? null, { metodo: m }); if (m === "POST") s.posts.push(corpo); if (s.perder && rota.endsWith("decisoes")) { s.perder = false; return null; } return { status: st, corpo: b }; } });
  await z.p.waitForSelector(".co-cartao"); return { ...z, cen: c, s, card: z.p.locator(".co-cartao"), f: z.p.locator("#coFolha"), fim: async () => { assert.deepEqual(z.erros, []); await z.c.close(); } };
}
test("I-01 só há botão com a publicação iniciada; o efeito do contrato aparece; assinatura recusada, queda e repetição; a Central registra uma interrupção", async () => {
  const z = await cena("d7_i1"); await z.card.getByText("Publicação autorizada. Ainda não começou").waitFor(); assert.equal(await z.card.locator('[data-co="interromper"]').count(), 0);
  assert.equal((await z.cen.iniciar("juncao-0001", { sessao: "token-publicador" })).st, 201); await z.reler(); assert.match(await z.card.innerText(), /Publicação em andamento[^]*Iniciada por serviço publicador-lab, versão ccccccc/); await z.foto("i01");
  await z.card.locator('[data-co="interromper"]').click(); await z.f.getByText("Confirmo que quem publica parou").waitFor(); const ok = z.f.locator(".co-pe .bt").first(); await ok.click(); assert.match(await z.f.locator(".co-falha").innerText(), /pelo menos 5 letras/);
  await z.f.locator("textarea").fill("Quem publicava parou"); z.s.assinar = (t) => assinarPasskey(t, { chave: outraChave() }); await ok.click(); await z.f.getByText("A Central não aceitou").waitFor(); assert.equal((await z.cen.situacao()).publicacao.estado, "publicacao_iniciada");
  let n = 0; z.s.assinar = (t) => { n++; assert.match(t, /"resultado":"publicacao_interrompida","motivo":"Quem publicava parou \[conteudo sha256=/); return assinarPasskey(t); }; z.s.perder = true; await ok.click(); await z.f.getByText("Sem resposta").waitFor(); await ok.click(); await z.f.waitFor({ state: "hidden" }); assert.equal(n, 1);
  const s = await z.cen.situacao(); assert.equal(s.inicios.length, 1); assert.equal(s.inicios[0].interrompida_por, "renato.couto"); await z.card.getByText("Publicação interrompida").waitFor(); assert.match(await z.card.innerText(), /por Renato[^]*Quem publicava parou[^]*Publicação autorizada\. Ainda não começou/); await z.fim(); });
test("I-02 a versão entrou no main enquanto a folha estava aberta: 409, nada é interrompido", async () => {
  const z = await cena("d7_i2"); await z.cen.iniciar("juncao-0001"); await z.reler(); await z.card.locator('[data-co="interromper"]').click(); await z.f.locator("textarea").fill("Quem publicava parou"); z.cen.juntar(); await z.f.locator(".co-pe .bt").first().click();
  await z.f.getByText("Mudou desde que você abriu").waitFor(); assert.equal((await z.cen.situacao()).inicios[0].interrompida_em, null); await z.fim(); });
test("I-03 GitHub sem resposta: 503, nada muda e dá para tentar de novo", async () => {
  const z = await cena("d7_i3"); await z.cen.iniciar("juncao-0001"); await z.reler(); await z.card.locator('[data-co="interromper"]').click(); await z.f.locator("textarea").fill("Quem publicava parou"); z.cen.gh.fora = 500; const ok = z.f.locator(".co-pe .bt").first(); await ok.click();
  await z.f.getByText("Não foi registrado. Nada mudou.").waitFor(); z.cen.gh.fora = 0; await ok.click(); await z.f.waitFor({ state: "hidden" }); assert.equal((await z.cen.situacao()).inicios[0].interrompida_por, "renato.couto"); await z.fim(); });
