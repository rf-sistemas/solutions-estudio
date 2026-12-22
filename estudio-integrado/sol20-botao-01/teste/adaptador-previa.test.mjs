// D8 · adaptador de LEITURA da prévia do Maestro (ALTERACAO-MAESTRO/1, tela do D7 @83f6ccd) sobre o piloto SOL20-BOTAO-01.
// Piloto oficial (22/12): botão Consultar de #6B7280 para #1D4ED8, altura de 40 para 48 px; campo ao lado continua com 40 px; texto e
// demais elementos preservados. A tela do D7 roda SEM alteração (arquivos lidos do commit e conferidos pelo blob). Somente leitura.
// Uso: node --test --test-concurrency=1 teste/adaptador-previa.test.mjs   (FOTOS=<pasta> grava as telas; SOL20_SAIDA=<pasta> grava evidências)
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, readdirSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { montarLaboratorio, fecharNavegador } from "../laboratorio.mjs";
import { criarAdaptadorMaestro, telaDoCommit, conferirNoServidor } from "../adaptador-previa/adaptador-maestro.mjs";
import { iniciarServidor } from "../adaptador-previa/servidor-lab.mjs";
import { carregarMaestro } from "../../canal-d4/integracao-maestro/maestro-alheio.mjs";
import { git } from "../portas/git-lab.mjs";
import { execFileSync } from "node:child_process";

const VP = createRequire(import.meta.url)("../adaptador-previa/vinculo-previa.js");
const PILOTO = "Joana, alterar o botão Consultar de cinza #6B7280 para azul #1D4ED8 e aumentar sua altura de 40 para 48 px. O campo ao lado continua com 40 px; preservar o texto e os demais elementos.";
const FOTOS = process.env.FOTOS, SAIDA = process.env.SOL20_SAIDA, evid = {};
const sha = (t) => createHash("sha256").update(t).digest("hex");
let M, nav; const abertos = [];
before(async () => { M = await carregarMaestro(); const { chromium } = await import(process.env.PLAYWRIGHT || "/opt/node-tools/node_modules/playwright/index.mjs"); nav = await chromium.launch(); if (FOTOS) mkdirSync(FOTOS, { recursive: true }); });
after(async () => { for (const S of abertos) await S.fechar().catch(() => {}); await nav?.close(); await fecharNavegador(); if (SAIDA) writeFileSync(join(SAIDA, "evidencias-adaptador.json"), JSON.stringify(evid, null, 1) + "\n"); });

/** piloto até a prévia (ou até o ponto pedido) + adaptador + servidor */
async function piloto({ falhas = {}, texto = PILOTO, chave = "SOL20-BOTAO-01", janela, interromperEm, outro = false } = {}) {
  const L = await montarLaboratorio({ falhas }), f = L.fluxo({ janela, interromperEm });
  const { pedido } = await f.solicitar({ texto, chave }); let r;
  try { r = await f.ciclo(); } catch (e) { if (!interromperEm) throw e; r = f.situacao(); }
  let dmB = null;
  if (outro) { const b = await f.solicitar({ texto: "Joana, mudar o botão Limpar de #FFFFFF para #E5E7EB e a altura de 40 para 48 px.", chave: "SOL20-BOTAO-02" }); r = await f.ciclo(); dmB = "DM-" + b.pedido.codigo; }
  const fluxoDir = join(L.dir, "estado"), ad = criarAdaptadorMaestro({ fluxoDir, lab: L.lab, M }), S = await iniciarServidor({ adaptador: ad }); abertos.push(S);
  return { L, f, r, dm: "DM-" + pedido.codigo, dmB, fluxoDir, ad, S, fim: async () => {} };
}
async function abrir(S, demanda, vp = { width: 1366, height: 900 }) {
  const ctx = await nav.newContext({ viewport: vp, locale: "pt-BR", timezoneId: "America/Bahia" }), p = await ctx.newPage(), base = new URL(S.base).origin;
  p.erros = []; p.fora = [];
  p.on("pageerror", (e) => p.erros.push(e.message)); p.on("response", (x) => x.status() >= 400 && !x.url().includes("/maestro/leitura") && p.erros.push(x.status() + " " + x.url()));
  p.on("request", (q) => { const u = q.url(); if (!u.startsWith(base) && !/^(data|about|blob):/.test(u)) p.fora.push(u); });
  await p.goto(S.pagina(demanda)); await p.waitForSelector("html[data-pronto]");
  await p.waitForFunction(() => (document.getElementById("vazioTxt")?.textContent || "").trim() || (document.getElementById("mudancas")?.textContent || "").trim(), null, { timeout: 20000 });
  await p.waitForTimeout(300); return p;
}
const fechar = async (p) => { assert.deepEqual(p.erros, [], "erros na página"); assert.deepEqual(p.fora, [], "pedido para fora do laboratório"); await p.context().close(); };
const foto = async (p, n, sel) => FOTOS && (sel ? p.locator(sel).screenshot({ path: join(FOTOS, n + ".png") }) : p.screenshot({ path: join(FOTOS, n + ".png"), fullPage: true }));
const recusada = async (p) => ((await p.isVisible("#vazio")) ? (await p.textContent("#vazioTxt")).trim() : "");
/** medidas dentro das duas telas desenhadas pelo D7 (iframes sem script) */
const dentro = (p, sel) => p.evaluate((s) => ["#tAntes", "#tDepois"].map((t) => { const d = document.querySelector(t + " iframe").contentDocument, e = d.querySelector(s), c = d.defaultView.getComputedStyle(e);
  return { altura: c.height, fundo: c.backgroundColor, texto: e.textContent.trim() }; }), sel);

test("P-01 piloto oficial na tela do D7: só cor (#6B7280 → #1D4ED8) e altura (40 → 48 px) do botão; campo ao lado com 40 px; texto preservado; somente leitura", async () => {
  const x = await piloto(), p = await abrir(x.S, x.dm);
  assert.equal(await recusada(p), ""); assert.equal(await p.locator(".mud").count(), 2, "duas mudanças, as pedidas");
  const t = (await p.textContent("#mudancas")).replace(/\s+/g, "");
  assert.match(t, /CordefundoBotãoConsultar#6B7280#1D4ED8Pedida/); assert.match(t, /AlturaBotãoConsultar40px48pxPedida/); assert.doesNotMatch(t, /Nãopedida|nãofeita/);
  assert.match(await p.textContent("#efeito"), /nenhuma alteração não pedida/);
  const [bA, bD] = await dentro(p, "#btConsultar"), [cA, cD] = await dentro(p, "#codigo"), [lA, lD] = await dentro(p, "#btLimpar");
  assert.deepEqual([bA.fundo, bA.altura, bD.fundo, bD.altura], ["rgb(107, 114, 128)", "40px", "rgb(29, 78, 216)", "48px"]);
  assert.deepEqual([cA.altura, cD.altura], ["40px", "40px"], "campo adjacente continua com 40 px"); assert.deepEqual([bA.texto, bD.texto], ["Consultar", "Consultar"]); assert.deepEqual(lA, lD);
  assert.match(await p.textContent("#passos"), /AuditoriaFavorável/);
  for (const b of ["#btAprovar", "#btAjuste", "#btPublicar"]) assert.equal(await p.isDisabled(b), true, b);
  assert.match(await p.textContent("#trava"), /Somente leitura/);
  // a tela do D7 guarda só preferências de tela ({ e: null, ui }); nenhum dado do Maestro (demanda, ordem, commit, tela) fica no navegador
  const guardado = await p.evaluate(() => Object.fromEntries(Object.keys(localStorage).map((k) => [k, localStorage.getItem(k)])));
  assert.ok(Object.values(guardado).every((v) => !/DM-|ORD-|[0-9a-f]{40}|<html/i.test(v)), "nada do Maestro guardado no navegador: " + JSON.stringify(guardado));
  for (const v of Object.values(guardado)) assert.equal(JSON.parse(v).e ?? null, null);
  await foto(p, "21-tela-d7-piloto-oficial"); await foto(p, "22-antes", "#tAntes"); await foto(p, "23-depois", "#tDepois");
  evid["P-01"] = { mudancas: t, efeito: await p.textContent("#efeito"), botao: { antes: bA, depois: bD }, campo_adjacente: { antes: cA, depois: cD } };
  await fechar(p); await x.fim();
});

test("P-02 vínculo completo e conferível: demanda, tarefa, pedido, ordem, ramo, commit, auditoria (parecer e sha256), versões e integridade", async () => {
  const x = await piloto(), l = await x.ad.ler(x.dm), v = l.vinculo, s = x.f.situacao(), central = JSON.parse(readFileSync(join(x.fluxoDir, "central.json"), "utf8")).ordens;
  const ex = central.find((o) => o.tipo === "executar"), au = central.find((o) => o.tipo === "auditar");
  assert.equal(v.demanda, x.dm); assert.equal(l.demanda.codigo, x.dm); assert.equal(v.pedido, s.pedidos[0].codigo); assert.equal(v.tarefa, ex.tarefa);
  assert.equal(v.ordem_execucao, ex.codigo); assert.equal(v.ramo, "entrega/" + ex.codigo.toLowerCase());
  const ponta = git(x.L.lab.dir, ["--git-dir", x.L.lab.bare("laboratorio/app-ficticio"), "rev-parse", v.ramo]); assert.equal(v.commit, ponta); assert.equal(l.propostas[0].commit, ponta);
  assert.equal(v.auditoria.ordem, au.codigo); assert.equal(l.parecer.ordem, au.codigo); assert.equal(l.parecer.commit, ponta); assert.equal(v.auditoria.resultado, "APROVADO");
  const [repoPar, resto] = v.auditoria.parecer.split("@"), [cPar, ...cam] = resto.split("/"), textoPar = execFileSync("git", ["--git-dir", x.L.lab.bare(repoPar), "show", `${cPar}:${cam.join("/")}`]);
  assert.equal(sha(textoPar), v.auditoria.parecer_sha256, "o sha256 do parecer é o do arquivo no repositório de pareceres");
  assert.deepEqual(v.versao, { contrato: "ALTERACAO-MAESTRO/1", tela_d7: "83f6ccd", maestro_d1: "040253f", adaptador: "D8-ADAPTADOR-PREVIA/1", proposta: 1 });
  assert.equal(l.anterior.html, telaDoCommit(x.L.lab, x.L.lab.base)); assert.equal(l.propostas[0].html, telaDoCommit(x.L.lab, ponta));
  assert.equal(v.integridade.anterior_sha256, sha(l.anterior.html)); assert.equal(v.integridade.proposta_sha256, sha(l.propostas[0].html));
  assert.equal(v.integridade.previa_d8_manifesto, s.previas[x.dm].manifesto_sha256); assert.equal(v.integridade.selo, await VP.selar(l));
  assert.ok(!/<script/i.test(l.anterior.html + l.propostas[0].html)); assert.equal(l.anterior.largura, l.propostas[0].largura);
  assert.equal(await VP.conferir(l, { demanda: x.dm }), l); await conferirNoServidor(l, { lab: x.L.lab });
  evid["P-02"] = { vinculo: v, parecer: l.parecer, ciclo: l.ciclo };
  await x.fim();
});

test("P-03 prévia ALTERADA no armazenamento: o adaptador refaz a tela do commit, vê a diferença e recusa; a tela do D7 mostra a recusa", async () => {
  const x = await piloto(); await x.ad.ler(x.dm);
  const dir = join(x.fluxoDir, "previa-maestro", x.dm), arq = readdirSync(dir).find((f) => f.startsWith("1-"));
  writeFileSync(join(dir, arq), readFileSync(join(dir, arq), "utf8").replace("background-color: #1d4ed8", "background-color: #1d4ed9"));
  const p = await abrir(x.S, x.dm), m = await recusada(p);
  assert.match(m, /Leitura recusada: prévia alterada: a tela guardada da proposta 1/); assert.equal(await p.isVisible("#btAprovar"), false);
  await foto(p, "24-previa-alterada-recusada"); evid["P-03"] = m; await fechar(p); await x.fim();
});

test("P-04 leitura alterada no caminho: tela, sha256, vínculo, parecer ou selo mexidos → recusa; a forjada por inteiro passa no navegador mas o servidor recusa", async () => {
  const x = await piloto(), ok = await x.ad.ler(x.dm), casos = {
    tela: async (l) => { l.propostas[0].html = l.propostas[0].html.replace("#1d4ed8", "#1d4ed9"); return l; },
    tela_e_sha: async (l) => { l.propostas[0].html = l.propostas[0].html.replace("#1d4ed8", "#1d4ed9"); l.propostas[0].sha256 = sha(l.propostas[0].html); return l; },
    tela_sha_e_vinculo: async (l) => { l.propostas[0].html = l.propostas[0].html.replace("#1d4ed8", "#1d4ed9"); l.propostas[0].sha256 = l.vinculo.integridade.proposta_sha256 = sha(l.propostas[0].html); l.vinculo.integridade.propostas = [l.propostas[0].sha256]; return l; },
    parecer_outra_ordem: async (l) => { l.parecer.ordem = "ORD-20261222-00000000"; return l; },
    texto_do_historico: async (l) => { l.historico[0].texto += " (editado)"; return l; },
  }, msgs = {};
  for (const [n, alt] of Object.entries(casos)) {
    x.S.alterar = (l) => alt(JSON.parse(JSON.stringify(l))); const p = await abrir(x.S, x.dm); msgs[n] = await recusada(p);
    assert.match(msgs[n], /Leitura recusada/, n); assert.equal(await p.isVisible("#btAprovar"), false, n); await fechar(p);
  }
  assert.match(msgs.tela, /conteúdo de uma tela não confere|sha256 das telas/); assert.match(msgs.tela_e_sha, /sha256 das telas diferente do vínculo/);
  assert.match(msgs.tela_sha_e_vinculo, /selo da leitura não confere/); assert.match(msgs.parecer_outra_ordem, /parecer sem vínculo/); assert.match(msgs.texto_do_historico, /selo/);
  // forjada por inteiro (tela + sha + vínculo + selo refeitos): o navegador não tem como saber; o servidor relê pelo código (CA-4: a proposta difere) e recusa; sem essa releitura, a tela refeita do commit também recusa
  const forjar = async (l) => { l = (await casos.tela_sha_e_vinculo(l)); l.vinculo.integridade.selo = await VP.selar(l); return l; };
  const forjada = await forjar(JSON.parse(JSON.stringify(ok)));
  assert.equal(await VP.conferir(forjada, { demanda: x.dm }), forjada, "limite documentado: no navegador a forjada inteira passa");
  await assert.rejects(conferirNoServidor(forjada, { lab: x.L.lab }), /não é a tela do commit|não é a que o servidor relê agora \(propostas\)/);
  x.S.alterar = null; evid["P-04"] = msgs; await x.fim();
});

test("P-05 prévia de OUTRA demanda: resposta trocada, vínculo trocado, commit de outra demanda no estado do Maestro, estado adulterado e demanda inexistente → recusa", async () => {
  const x = await piloto({ outro: true }), msgs = {};
  const l = (d) => x.ad.ler(d);
  x.S.alterar = (_, cod) => l(x.dmB); let p = await abrir(x.S, x.dm); msgs.resposta_trocada = await recusada(p); await fechar(p);
  assert.match(msgs.resposta_trocada, new RegExp(`pertence a outra demanda \\(${x.dmB}\\), não a ${x.dm}`));
  x.S.alterar = async (lx) => { lx.vinculo.demanda = x.dmB; lx.vinculo.integridade.selo = await VP.selar(lx); return lx; }; p = await abrir(x.S, x.dm); msgs.vinculo_trocado = await recusada(p); await fechar(p);
  assert.match(msgs.vinculo_trocado, /vínculo de outra demanda/); x.S.alterar = null;
  p = await abrir(x.S, "DM-INEXISTENTE-01"); msgs.inexistente = await recusada(p); await fechar(p); assert.match(msgs.inexistente, /não existe/);
  // estado do Maestro com a entrega da demanda B dentro da A (re-hash pelo próprio D1: estado "válido", mas misturado)
  const arq = join(x.fluxoDir, "fluxo.json"), s = JSON.parse(readFileSync(arq, "utf8")), original = s.maestro, est = M.carregarEstado(s.maestro);
  const A = est.demandas.find((d) => d.id === x.dm), B = est.demandas.find((d) => d.id === x.dmB); A.entregas = [...B.entregas];
  s.maestro = M.salvarEstado(est); writeFileSync(arq, JSON.stringify(s));
  await assert.rejects(l(x.dm), /não vem de uma ordem da demanda/); p = await abrir(x.S, x.dm); msgs.commit_de_outra = await recusada(p); await fechar(p);
  assert.match(msgs.commit_de_outra, /não vem de uma ordem da demanda/);
  // estado adulterado sem refazer o hash do D1
  const s2 = JSON.parse(readFileSync(arq, "utf8")); s2.maestro = original.replace(/"situacao": "aprovada_pelo_auditor"/, '"situacao": "encerrada"'); writeFileSync(arq, JSON.stringify(s2));
  await assert.rejects(l(x.dm), /estado do Maestro recusado: estado adulterado/);
  evid["P-05"] = msgs; await x.fim();
});

test("P-06 a tela acompanha o ciclo: em auditoria (sem decisão possível) → correção (Proposta 2) → aprovada pela auditoria → decisão de laboratório → encerrada", async () => {
  const etapas = {};
  // 1) parou antes de o parecer ser gravado: em auditoria
  const a = await piloto({ interromperEm: "apos_auditor" });
  const la = await a.ad.ler(a.dm); assert.equal(la.ciclo.situacao, "em_auditoria"); assert.equal(la.parecer, null);
  let p = await abrir(a.S, a.dm); etapas.em_auditoria = (await p.textContent("#trava")).trim(); assert.match(await p.textContent("#passos"), /AuditoriaEm andamento/); await foto(p, "25-em-auditoria"); await fechar(p); await a.fim();
  // 2) cor errada na 1ª entrega: a tela mostra a Proposta 2 (corrigida), com o parecer só dela
  const b = await piloto({ falhas: { dev: { "desenvolvedor-7": { falhas: { cor_errada: true, so_em: "execucao" } } } } });
  const lb = await b.ad.ler(b.dm); assert.equal(lb.propostas.length, 2); assert.equal(lb.parecer.commit, lb.propostas[1].commit); assert.equal(lb.vinculo.versao.proposta, 2);
  assert.match(lb.propostas[0].html, /#1d4ed9/); assert.match(lb.propostas[1].html, /#1d4ed8/);
  p = await abrir(b.S, b.dm); assert.equal(await p.inputValue("#versao"), "2"); assert.deepEqual(await p.$$eval("#versao option", (o) => o.map((x) => x.textContent)), ["Proposta 1", "Proposta 2"]);
  assert.match((await p.textContent("#mudancas")).replace(/\s+/g, ""), /#6B7280#1D4ED8Pedida/); await foto(p, "26-proposta-2-corrigida"); await fechar(p);
  // 3) decisão de LABORATÓRIO (porta simulada do piloto, não a PTS real) → a tela mostra aprovada; o Maestro encerra
  const r = b.f.situacao(); await b.f.decidir({ demanda: b.dm, resultado: "aprovar", previa_sha256: r.previas[b.dm].manifesto_sha256 });
  let lc = await b.ad.ler(b.dm); assert.equal(lc.decisao.resultado, "aprovada"); assert.equal(lc.decisao.commit, lc.propostas[1].commit);
  await b.f.ciclo(); lc = await b.ad.ler(b.dm); assert.equal(lc.ciclo.situacao, "encerrada");
  p = await abrir(b.S, b.dm); etapas.encerrada = (await p.textContent("#passos")).replace(/\s+/g, " "); assert.match(etapas.encerrada, /Sua aprovação ?Aprovada/); assert.equal(await p.isDisabled("#btPublicar"), true);
  await foto(p, "27-aprovada-encerrada"); await fechar(p); await b.fim();
  evid["P-06"] = etapas;
});

test("P-07 antes de haver proposta (ninguém disponível): a tela mostra a situação do Maestro, sem recusa e sem comparar nada", async () => {
  const x = await piloto({ janela: { "desenvolvedor-7": false, "desenvolvedor-8": false, "desenvolvedor-3": true, "desenvolvedor-5": true } });
  const l = await x.ad.ler(x.dm); assert.equal(l.ciclo.situacao, "pendente"); assert.deepEqual(l.propostas, []); assert.equal(l.anterior, undefined);
  const p = await abrir(x.S, x.dm); const t = await recusada(p); assert.doesNotMatch(t, /recusada/); assert.match(t, /ainda não começou/);
  await fechar(p); await x.fim();
});

test("P-08 somente leitura: o adaptador não tem enviar(), o servidor não aceita POST e nenhuma decisão é registrada pela tela", async () => {
  const x = await piloto(), p = await abrir(x.S, x.dm);
  assert.equal(await p.evaluate(() => typeof window.MAESTRO_ADAPTADOR.enviar), "undefined");
  const st = await p.evaluate(async () => (await fetch("/maestro/leitura?demanda=x", { method: "POST", body: "{}" })).status); assert.equal(st, 405);
  assert.equal(await p.isDisabled("#btAprovar"), true); await p.click("#btAprovar", { force: true }).catch(() => {});
  assert.deepEqual(JSON.parse(readFileSync(join(x.fluxoDir, "fluxo.json"), "utf8")).decisoes, []); await fechar(p); await x.fim();
});
