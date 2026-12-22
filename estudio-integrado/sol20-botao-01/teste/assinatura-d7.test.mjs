// D8 · ordem da Joana de 22/12 (15:03Z): a tela de ASSINATURA do D7 @f1644d3 ligada ao servidor do D4 @f977c0e (DECISAO-MAESTRO/1 + estados
// de publicação), em LABORATÓRIO. Piloto oficial (Consultar #6B7280 → #1D4ED8, 40 → 48 px). Tamanho do Galaxy Tab S9 (1205×753, como o D7 mede).
// Itens: 2 (tela do D7 → servidor do D4), 3 (comprovação depois da junção simulada), 4 (cinco passos separados), 5 (Novo ajuste e Desistir
// ocultos), 6 (expiração, interrupção, recuperação, versão nova e histórico) e 7 (telas para a demonstração).
// Uso: D4C=f977c0e bash estudio-integrado/sol20-botao-01/bin/central-d4.sh node --test --test-concurrency=1 estudio-integrado/sol20-botao-01/teste/assinatura-d7.test.mjs
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, appendFileSync, mkdirSync, mkdtempSync } from "node:fs";
import { join } from "node:path";
import { montarLaboratorio, fecharNavegador } from "../laboratorio.mjs";
import { criarAdaptadorMaestro } from "../adaptador-previa/adaptador-maestro.mjs";
import { iniciarServidorAssinatura } from "../assinatura-d7/servidor-assinatura.mjs";
import { carregarMaestro } from "../../canal-d4/integracao-maestro/maestro-alheio.mjs";
import { git } from "../portas/git-lab.mjs";
import { mergeSimulado } from "../portas/publicacao-lab.mjs";

const PILOTO = "Joana, alterar o botão Consultar de cinza #6B7280 para azul #1D4ED8 e aumentar sua altura de 40 para 48 px. O campo ao lado continua com 40 px; preservar o texto e os demais elementos.";
const FOTOS = process.env.FOTOS, SAIDA = process.env.SOL20_SAIDA, evid = {};
const GALAXY = { width: 1205, height: 753 }, GALAXY_RETRATO = { width: 753, height: 1205 };
let M, nav; const abertos = [];
before(async () => { M = await carregarMaestro(); const { chromium } = await import(process.env.PLAYWRIGHT || "/opt/node-tools/node_modules/playwright/index.mjs"); nav = await chromium.launch(); if (FOTOS) mkdirSync(FOTOS, { recursive: true }); });
after(async () => { for (const S of abertos) await S.fechar().catch(() => {}); await nav?.close(); await fecharNavegador(); if (SAIDA) writeFileSync(join(SAIDA, "evidencias-assinatura-d7.json"), JSON.stringify(evid, null, 1) + "\n"); });

/** piloto oficial até "aguardando o Renato" e a tela de assinatura do D7 ligada ao D4 */
async function piloto() {
  const L = await montarLaboratorio({ decisao: "d4" }), f = L.fluxo();
  const { pedido } = await f.solicitar({ texto: PILOTO, chave: "SOL20-BOTAO-01" }); await f.ciclo();
  const dm = "DM-" + pedido.codigo, fluxoDir = join(L.dir, "estado"), ad = criarAdaptadorMaestro({ fluxoDir, lab: L.lab, M, fluxo: f, d4: L.d4 });
  const S = await iniciarServidorAssinatura({ fluxo: f, d4: L.d4, demanda: dm, pedido: (await ad.ler(dm)).pedido }); abertos.push(S);
  const estado = () => JSON.parse(JSON.parse(readFileSync(join(fluxoDir, "fluxo.json"), "utf8")).maestro).estado.demandas.find((d) => d.id === dm);
  const main = () => git(L.lab.dir, ["--git-dir", L.lab.bare("laboratorio/app-ficticio"), "rev-parse", "main"]);
  const juncoes = () => +git(L.lab.dir, ["--git-dir", L.lab.bare("laboratorio/app-ficticio"), "rev-list", "--count", "--merges", "main"]);
  const decisoes = async () => (await L.d4.situacao({ tarefa: estado().tarefa })).decisoes.filter((d) => d.resultado);
  const pub = async () => (await L.d4.situacao({ tarefa: estado().tarefa })).publicacao;
  return { L, f, dm, S, estado, main, juncoes, decisoes, pub };
}
async function abrir(S, tamanho = GALAXY) {
  const ctx = await nav.newContext({ viewport: tamanho, locale: "pt-BR", timezoneId: "America/Bahia", hasTouch: true }), p = await ctx.newPage(), base = new URL(S.base).origin;
  p.erros = []; p.fora = [];
  p.on("pageerror", (e) => p.erros.push(e.message)); p.on("request", (q) => { const u = q.url(); if (!u.startsWith(base) && !/^(data|about|blob):/.test(u)) p.fora.push(u); });
  await p.goto(S.pagina); await p.waitForSelector("html[data-pronto]", { timeout: 30000 }); await quieta(p); return p;
}
const quieta = (p) => p.waitForFunction(() => document.body.dataset.ocupado !== "1", null, { timeout: 30000 });
const fechar = async (p) => { assert.deepEqual(p.erros, [], "erros na página"); assert.deepEqual(p.fora, [], "pedido para fora do laboratório"); await p.context().close(); };
const foto = (p, n) => FOTOS && p.screenshot({ path: join(FOTOS, n + ".png"), fullPage: true });
const etapas = async (p) => (await p.innerText("#etapas")).replace(/\s+/g, " ");
const aviso = async (p) => (await p.innerText("#aviso")).replace(/\s+/g, " ").trim();
/** toca no botão da etapa, confirma na folha ("Assinar com passkey") e no "tablet" (Digital reconhecida) */
async function assinar(p, acao, { tablet = "ok" } = {}) {
  await p.click(`.decidir [data-acao="${acao}"]`); await p.waitForSelector("#folha[open]");
  await p.click("#fForm button.bt:not([data-fechar])"); await p.waitForSelector(`#fForm [data-r="${tablet}"]`); await p.click(`#fForm [data-r="${tablet}"]`);
  await p.waitForFunction(() => !document.getElementById("folha").open, null, { timeout: 30000 }); await quieta(p);
}
const recarregar = async (p) => { await p.reload(); await p.waitForSelector("html[data-pronto]", { timeout: 30000 }); await quieta(p); };
const novoCommit = (x, linha = ".bt-limpar { display: none; }") => { const e = x.estado().entregas.at(-1), w = mkdtempSync(join(x.L.dir, "mexe-")); git(w, ["clone", "-q", "-b", e.ramo, x.L.lab.bare(e.repo), "."]); appendFileSync(join(w, "estilo.css"), "\n" + linha + "\n"); git(w, ["commit", "-qam", "mudança posterior"], "desenvolvedor-7"); git(w, ["push", "-q", "origin", "HEAD:" + e.ramo]); return git(w, ["rev-parse", "HEAD"]); };

test("S-01 itens 2 e 5: a tela de assinatura do D7 aprova e autoriza pela Central do D4; Novo ajuste e Desistir não aparecem; autorizar não publica", async () => {
  const x = await piloto(), p = await abrir(x.S);
  assert.match((await p.textContent("#mudancas")).replace(/\s+/g, ""), /#6B7280→.*#1D4ED8/); assert.match(await etapas(p), /Aprovar alteração/);
  assert.equal(await p.isVisible("details.sim"), false, "o painel de simulação do D7 apareceu"); await foto(p, "41-galaxy-pronta-para-decidir");
  await assinar(p, "aprovar"); assert.match(await etapas(p), /Alteração aprovada Assinada por Renato/); assert.equal(await aviso(p), "");
  assert.equal(await p.isVisible("#voltar"), false, "Novo ajuste / Desistir apareceram sem o contrato"); assert.equal(await p.locator('[data-acao="novo_ajuste"]:visible, [data-acao="desistir"]:visible').count(), 0);
  await foto(p, "42-galaxy-aprovada");
  const main0 = x.main(); await assinar(p, "autorizar_publicacao");
  assert.match(await etapas(p), /Publicação autorizada Assinada por Renato/); assert.match(await etapas(p), /Aguardando publicação Autorizada, mas ainda não publicada/);
  assert.equal(await p.isVisible("#voltar"), false); await foto(p, "43-galaxy-autorizada-aguardando");
  const ds = await x.decisoes(), pb = await x.pub();
  assert.deepEqual(ds.map((d) => [d.motivo, d.resultado, d.estado]), [["aprovacao", "aprovada", "aprovada"], ["publicacao", "publicada", "publicacao_autorizada"]]);
  assert.equal(pb.estado, "publicacao_autorizada"); assert.equal(x.main(), main0, "o main mudou só com a autorização");
  const e = x.f.estadoPublicacao(x.dm); assert.equal(e.estado, "publicacao_autorizada"); assert.equal(e.inicio, null); assert.equal(x.f.situacao().publicacoes.length, 0);
  assert.ok(x.S.chamadas.filter((c) => c.rota === "decidir").every((c) => c.status === 201), JSON.stringify(x.S.chamadas));
  evid["S-01"] = { decisoes: ds.map((d) => ({ id: d.id, motivo: d.motivo, resultado: d.resultado, estado: d.estado, commit: d.commit })), central: pb.estado, d8: e.estado, novo_ajuste_desistir_visiveis: false };
  await fechar(p);
});

test("S-02 itens 3 e 4: início, junção SIMULADA, comprovação pela Central e site, cada passo separado; só a Central troca a tela para 'Publicação concluída'", async () => {
  const x = await piloto(), p = await abrir(x.S); await assinar(p, "aprovar"); await assinar(p, "autorizar_publicacao");
  const passos = [];
  const marca = async (nome) => { const e = x.f.estadoPublicacao(x.dm), c = (await x.pub()).estado; passos.push({ passo: nome, d8: e.estado, central: c, main: x.main().slice(0, 7) }); return { e, c }; };
  // (1) início da publicação, sem junção: nada no main, a Central continua "autorizada"
  let r = await x.f.publicar(x.dm, { merge: "nenhum", site: "nenhum" }); assert.equal(r.ok, true, r.motivo);
  let { e, c } = await marca("inicio"); assert.equal(e.estado, "publicacao_iniciada"); assert.equal(c, "publicacao_autorizada"); assert.ok(e.inicio);
  await recarregar(p); assert.match(await etapas(p), /Aguardando publicação/); assert.doesNotMatch(await etapas(p), /Publicação concluída/);
  // (2) junção simulada ao main + (3) comprovação: a Central lê o main do laboratório e só então diz "publicada"; o site ainda não
  r = await x.f.publicar(x.dm, { site: "nenhum" }); assert.equal(r.ok, true, r.motivo);
  ({ e, c } = await marca("main")); assert.equal(c, "publicada"); assert.equal(e.estado, "incorporada_ao_main"); assert.equal(e.site, null); assert.equal(e.juncao.simulada, true);
  await recarregar(p); assert.match(await etapas(p), /Publicação concluída Confirmada às/); await foto(p, "44-galaxy-publicacao-concluida");
  // (4) site do laboratório: implantado a partir do main e conferido byte a byte
  r = await x.f.publicar(x.dm); assert.equal(r.ok, true, r.motivo); ({ e, c } = await marca("site")); assert.equal(e.estado, "disponivel_no_site"); assert.ok(e.site_conferido.ok);
  const ordem = [e.aprovacao, e.autorizacao, e.inicio, e.main, e.site].map((t) => Date.parse(t)); assert.deepEqual([...ordem].sort((a, b) => a - b), ordem, "passos fora de ordem");
  assert.equal((await x.f.publicar(x.dm)).repetida, true); assert.equal(x.juncoes(), 1, "juntou duas vezes");
  const sit = await (await fetch(x.S.base + "/lab/d4/situacao?tarefa=" + (await (await fetch(x.S.base + "/lab/config")).json()).tarefa)).json();
  assert.equal(sit.corpo.d8_publicacao.estado, "disponivel_no_site"); assert.equal(sit.corpo.publicacao.estado, "publicada");
  evid["S-02"] = { passos, cinco: { aprovacao: e.aprovacao, autorizacao: e.autorizacao, inicio: e.inicio, main: e.main, site: e.site }, comprovacao: e.comprovacao, site: e.site_conferido };
  await fechar(p);
});

test("S-03 item 3: junção por squash cria outro commit — a Central NÃO comprova; o D8 não declara main nem site; a tela continua aguardando", async () => {
  const x = await piloto(), p = await abrir(x.S); await assinar(p, "aprovar"); await assinar(p, "autorizar_publicacao");
  const r = await x.f.publicar(x.dm, { merge: "squash" }); assert.equal(r.ok, true, r.motivo);
  const e = x.f.estadoPublicacao(x.dm); assert.equal(e.estado, "publicacao_iniciada"); assert.equal(e.main, null); assert.equal(e.site, null);
  assert.equal((await x.pub()).estado, "publicacao_autorizada"); assert.equal(e.comprovacao.st, 409); assert.match(e.comprovacao.erro, /não está no main/);
  await recarregar(p); assert.doesNotMatch(await etapas(p), /Publicação concluída/); assert.match(await etapas(p), /Aguardando publicação/);
  evid["S-03"] = { comprovacao: e.comprovacao, d8: e.estado }; await fechar(p);
});

test("S-04 item 6, expiração: a prévia vencida na tela fecha sozinha; vencida no servidor é recusada pela Central; nada é registrado e abrir de novo funciona", async () => {
  const x = await piloto(), p = await abrir(x.S);
  await p.evaluate(() => window.D8_LAB.avancarRelogio(10 * 60e3 + 2000)); await p.waitForFunction(() => /O prazo para decidir venceu/.test(document.getElementById("aviso").textContent), null, { timeout: 5000 });
  assert.equal(await p.locator('.decidir [data-acao="aprovar"]').count(), 0, "ainda dava para aprovar a prévia vencida"); await foto(p, "45-galaxy-prazo-vencido");
  await p.evaluate(() => window.D8_LAB.avancarRelogio(-(10 * 60e3 + 2000)));
  await p.click('.decidir [data-acao="abrir"]'); await quieta(p); assert.match(await etapas(p), /Aprovar alteração/);
  // vencida no SERVIDOR: o relógio do banco descartável passa da validade do selo (o gatilho do D4 protege a linha; só o laboratório recua o prazo)
  await x.L.d4.central.sql("set session_replication_role = replica; update pts_hml.d4_apresentacoes set vence_em = now() - interval '1 second' where uso is null; set session_replication_role = origin;");
  await assinar(p, "aprovar"); const av = await aviso(p);
  assert.match(av, /prazo para decidir venceu|Assinatura recusada/); assert.equal((await x.decisoes()).length, 0, "a Central registrou a prévia vencida");
  const venc = x.S.chamadas.filter((c) => c.rota === "decidir").at(-1); assert.equal(venc.status, 409); assert.match(venc.erro, /venceu/);
  await p.click('.decidir #aviso [data-acao]'); await quieta(p); await assinar(p, "aprovar"); assert.match(await etapas(p), /Alteração aprovada/); assert.equal((await x.decisoes()).length, 1);
  evid["S-04"] = { tela: "O prazo para decidir venceu", servidor: venc.erro, aviso: av }; await fechar(p);
});

test("S-05 item 6, interrupção e recuperação: resposta perdida → 'Tentar de novo' com a mesma chave (1 decisão); queda no meio da publicação → o ciclo continua sem juntar duas vezes", async () => {
  const x = await piloto(), p = await abrir(x.S);
  x.S.perderResposta(); await assinar(p, "aprovar"); assert.match(await aviso(p), /Sem resposta da Central/); await foto(p, "46-galaxy-sem-resposta");
  assert.equal((await x.decisoes()).length, 1, "a Central não gravou (o cenário não aconteceu)");
  await p.click('.decidir [data-acao="repetir"]'); await quieta(p); assert.match(await etapas(p), /Alteração aprovada/); assert.equal((await x.decisoes()).length, 1, "o reenvio criou outra decisão");
  const rep = x.S.chamadas.filter((c) => c.rota === "decidir"); assert.equal(rep.at(-1).status, 200, "o reenvio não foi reconhecido como repetição: " + JSON.stringify(rep));
  await assinar(p, "autorizar_publicacao");
  // queda do processo do D8 logo depois da junção (antes da comprovação), e outra logo depois do início
  await assert.rejects(x.L.fluxo({ interromperEm: "apos_merge" }).publicar(x.dm), /INTERRUPÇÃO SIMULADA/);
  assert.equal(x.f.estadoPublicacao(x.dm).estado, "publicacao_iniciada"); assert.equal(x.juncoes(), 1);
  await x.f.ciclo(); const e = x.f.estadoPublicacao(x.dm); assert.equal(e.estado, "disponivel_no_site", JSON.stringify(e)); assert.equal(x.juncoes(), 1, "juntou de novo depois da queda");
  assert.equal(x.f.situacao().publicacoes.length, 1);
  await recarregar(p); assert.match(await etapas(p), /Publicação concluída/);
  evid["S-05"] = { reenvio: rep.map((c) => c.status), juncoes: x.juncoes(), estado: e.estado }; await fechar(p);
});

test("S-05b item 6: queda logo depois do início da publicação — o próximo ciclo faz a junção, comprova e confere o site; 1 publicação", async () => {
  const x = await piloto(), p = await abrir(x.S); await assinar(p, "aprovar"); await assinar(p, "autorizar_publicacao"); await p.context().close();
  await assert.rejects(x.L.fluxo({ interromperEm: "apos_iniciar" }).publicar(x.dm), /INTERRUPÇÃO SIMULADA/);
  assert.equal(x.juncoes(), 0); assert.equal(x.f.estadoPublicacao(x.dm).estado, "publicacao_iniciada");
  await x.f.ciclo(); assert.equal(x.f.estadoPublicacao(x.dm).estado, "disponivel_no_site"); assert.equal(x.juncoes(), 1); assert.equal(x.f.situacao().publicacoes.length, 1);
  // queda entre a junção e a gravação dela: repetir a junção do mesmo commit não junta de novo
  const g = mergeSimulado(x.L.lab, { repo: "laboratorio/app-ficticio", commit: x.f.estadoPublicacao(x.dm).commit }); assert.equal(g.ja_estava, true); assert.equal(x.juncoes(), 1);
});

test("S-06 item 6, alteração de versão: commit novo depois da aprovação derruba a aprovação na tela e na Central; autorizar e publicar ficam impossíveis; o histórico marca", async () => {
  const x = await piloto(), p = await abrir(x.S); await assinar(p, "aprovar");
  const novo = novoCommit(x); await recarregar(p);
  const av = await aviso(p), et = await etapas(p);
  assert.match(av + et, /não vale mais|A versão mudou|caiu/); assert.doesNotMatch(et, /Alteração aprovada/);
  assert.equal(await p.locator('.decidir [data-acao="autorizar_publicacao"]').count(), 0, "ofereceu autorizar com a aprovação caída");
  await p.click("#historico summary"); const hist = (await p.innerText("#historico")).replace(/\s+/g, " "); assert.match(hist, /perdeu a validade/); await foto(p, "47-galaxy-versao-mudou");
  await x.f.ciclo(); assert.equal((await x.f.publicar(x.dm)).ok, false); assert.equal(x.f.estadoPublicacao(x.dm).estado, "invalidada");
  const c = await x.L.d4.conferir({ tarefa: x.estado().tarefa }); assert.equal(c.vigente, false);
  evid["S-06"] = { novo_commit: novo, central: c.motivo, tela: av, historico: hist.slice(0, 300) }; await fechar(p);
});

test("S-07 item 6, histórico: aprovação, autorização e conclusão em ordem, com versão; nada some; retrato do Galaxy", async () => {
  const x = await piloto(), p = await abrir(x.S); await assinar(p, "aprovar"); await assinar(p, "autorizar_publicacao"); await x.f.publicar(x.dm);
  await p.context().close(); const q = await abrir(x.S, GALAXY_RETRATO); await q.click("#historico summary");
  const itens = await q.$$eval("#historico li b", (l) => l.map((b) => b.textContent));
  assert.deepEqual(itens, ["Alteração aprovada", "Publicação autorizada", itens[2]]); assert.match(itens[2], /Publicação confirmada|Publicação concluída/);
  const versoes = await q.$$eval("#historico li small", (l) => l.map((s) => s.textContent)); assert.ok(versoes.every((v) => v.includes(x.f.estadoPublicacao(x.dm).commit.slice(0, 7))));
  await foto(q, "48-galaxy-retrato-historico"); evid["S-07"] = { historico: itens, versoes };
  await fechar(q);
});

test("S-08 nada é fingido pela página: o endereço #aprovada (cenário da prévia do D7) não assina nem registra; o painel de simulação não aparece", async () => {
  const x = await piloto(), ctx = await nav.newContext({ viewport: GALAXY }), p = await ctx.newPage(); p.erros = []; p.fora = []; p.on("pageerror", (e) => p.erros.push(e.message));
  await p.goto(x.S.pagina + "#aprovada"); await p.waitForSelector("html[data-pronto]", { timeout: 30000 }); await quieta(p);
  await p.evaluate(() => { location.hash = "#concluida"; }); await p.waitForTimeout(1500); await quieta(p);
  assert.equal((await x.decisoes()).length, 0, "o cenário do endereço registrou uma decisão"); assert.match(await etapas(p), /Aprovar alteração Você confirma/);
  assert.equal(await p.isVisible("details.sim"), false); assert.equal(x.S.chamadas.filter((c) => c.rota === "decidir").length, 0);
  evid["S-08"] = { decisoes: 0, painel_simulacao_visivel: false }; await fechar(p);
});
