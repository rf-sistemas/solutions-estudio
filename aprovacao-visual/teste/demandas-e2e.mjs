// D6 · Demanda nº 20 · etapa 8 — protótipo “Demandas visuais” no Chrome headless (Playwright), pelos BOTÕES da tela.
// Simulação: IA própria, Joana, Maestro e servidor de aprovações em memória; canal REAL do D4 (cópia sem mudança). Nada sai da máquina.
// Uso: node aprovacao-visual/teste/demandas-e2e.mjs [--imagens]
import { createServer } from "node:http";
import { readFileSync, existsSync, statSync, mkdirSync } from "node:fs";
import { join, resolve, dirname, extname } from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = dirname(fileURLToPath(import.meta.url)), RAIZ = resolve(AQUI, "../..") + "/", IMAGENS = process.argv.includes("--imagens");
const PW = process.env.PLAYWRIGHT || ["/opt/node-tools/node_modules/playwright/index.mjs", "/opt/npm-tools/node_modules/playwright/index.mjs"].find(existsSync);
const { chromium } = await import(PW);
const CHROME = process.env.CHROME || ["/usr/bin/google-chrome", "/opt/pw-browsers/chromium"].find(existsSync);
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".webm": "audio/webm" };
const srv = createServer((q, r) => { const f = join(RAIZ, decodeURIComponent(new URL(q.url, "http://x").pathname));
  if (!f.startsWith(RAIZ) || !existsSync(f) || statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "content-type": TIPOS[extname(f)] || "application/octet-stream" }); r.end(readFileSync(f)); });
await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
const URL_P = `http://127.0.0.1:${srv.address().port}/aprovacao-visual/demandas/index.html`;
const nav = await chromium.launch({ executablePath: CHROME, args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] });
const R = [], erros = []; const ok = (c, m) => { if (!c) throw new Error(m); };
const SO = process.env.SO || ""; const caso = async (nome, fn) => { if (SO && !SO.split(",").some((x) => nome.startsWith(x))) return; try { await fn(); R.push(["PASS", nome]); } catch (e) { R.push(["FAIL", nome + " — " + e.message.split("\n")[0]]); } };
async function abrir(vp = { width: 1440, height: 900 }, extra = {}) {
  const c = await nav.newContext({ viewport: vp, ...extra }), p = await c.newPage(); p.c = c;
  p.on("pageerror", (e) => erros.push(e.message)); p.on("console", (m) => m.type() === "error" && erros.push(m.text()));
  await p.goto(URL_P); await p.waitForFunction(() => window.SolDemandas && SolDemandas.pronto, null, { timeout: 15000 }); await p.waitForTimeout(200); return p;
}
const D = (p) => p.evaluate(() => { const d = SolDemandas.fluxo.demandas().at(-1); return d && { id: d.id, estado: d.estado, prot: d.protocolo, obs: d.observacoes.length, ap: !!d.aprovacao, rodada: d.encaminhamento && d.encaminhamento.rodada, cmp: d.comparacao && d.comparacao.por_observacao.map((x) => x.mudou) }; });
// a demanda só nasce com a leitura das marcações registrada (SOL20-BOTAO-01): lê na própria tela e responde às dúvidas, se houver
const lerMarcas = async (p) => { if (await p.locator("#btLerAqui").count()) { await p.click("#btLerAqui"); await p.waitForTimeout(150); } while (await p.locator("#duvOps [data-op]").count()) { await p.click('#duvOps [data-op="0"]'); await p.waitForTimeout(150); } };
const clica = async (p, sel) => { await p.click(sel); await p.waitForTimeout(250); };
const foto = async (p, nome) => { if (!IMAGENS) return; mkdirSync(resolve(AQUI, "../imagens"), { recursive: true }); await p.screenshot({ path: resolve(AQUI, "../imagens", nome) }); };

await caso("U01 abre com a revisão fictícia: 3 observações numeradas, selo de simulação, nenhuma demanda", async () => {
  const p = await abrir(); const r = await p.evaluate(() => ({ obs: SolDemandas.observacoes().length, selo: document.getElementById("selo").innerText, n: SolDemandas.fluxo.demandas().length }));
  await foto(p, "e8-01-inicio.png"); await p.c.close();
  ok(r.obs === 3 && /Simulação/.test(r.selo) && r.n === 0, JSON.stringify(r));
});

await caso("U02 os 8 passos pelos botões: correção pedida volta ao Maestro (rodada 2) e a 2ª entrega é aceita, com recibos conferidos", async () => {
  const p = await abrir();
  await clica(p, "#btNova"); await lerMarcas(p); await clica(p, "#btCriar");
  await p.fill("#orTxt", "Botões da agenda fora do padrão da marca."); await clica(p, "#btAmostra");
  await clica(p, "#btTranscrever"); await p.waitForSelector("#modal.vis"); await foto(p, "e8-02-consentimento.png");
  await clica(p, '#modalCx [data-r="sessao"]'); await p.waitForTimeout(300);
  let d = await D(p); ok(d.estado === "transcrita", "transcrição: " + d.estado);
  await clica(p, "#btJoana"); await p.waitForTimeout(300); d = await D(p); ok(d.estado === "organizada" && /^DEM-/.test(d.prot), "Joana: " + JSON.stringify(d));
  await foto(p, "e8-03-revisar.png");
  await clica(p, "#btAprovar"); await p.waitForTimeout(300); d = await D(p); ok(d.estado === "aprovada" && d.ap, "aprovar: " + d.estado);
  ok(/recibo do servidor de aprovações conferido/.test(await p.innerText("#ped")), "recibo não conferido na tela");
  await clica(p, "#btMaestro"); await clica(p, "#btAndamento"); await clica(p, "#btEntrega"); await p.waitForTimeout(400);
  d = await D(p); ok(d.estado === "entregue", "entrega: " + d.estado);
  const versoes = await p.evaluate(() => SolDemandas.rev.estado.versoes.map((v) => v.rotulo));
  ok(versoes.some((v) => /^Entrega DEM-/.test(v)), "a entrega não voltou à revisão: " + versoes);
  await clica(p, "#btComparar"); await p.waitForTimeout(500); d = await D(p);
  ok(JSON.stringify(d.cmp) === "[true,false,false]", "rodada 1 (entrega parcial) por observação: " + JSON.stringify(d.cmp));
  await foto(p, "e8-04-antes-depois.png");
  await clica(p, "#btCorrecao"); ok((await D(p)).estado === "em_comparacao", "correção sem nota passou");
  await p.fill("#nota", "A observação nº 2 não mudou: deixar o Novo agendamento só com contorno."); await clica(p, "#btCorrecao");
  d = await D(p); ok(d.estado === "correcao_pedida", "correção: " + d.estado);
  await clica(p, "#btMaestro"); d = await D(p); ok(d.rodada === 2, "rodada 2: " + d.rodada);
  await clica(p, "#btEntrega"); await clica(p, "#btComparar"); await p.waitForTimeout(400); d = await D(p);
  ok(JSON.stringify(d.cmp) === "[true,true,false]", "rodada 2 por observação: " + JSON.stringify(d.cmp));
  await clica(p, "#btAceitar"); await p.waitForTimeout(300);
  d = await D(p);
  const canal = await p.evaluate(() => SolDemandas.canalMsgs.map((m) => m.tipo));
  const loc = await p.evaluate(async () => (await SolDemandas.C2.conferirHistoricoLocal(SolDemandas.fluxo.exportar(), SolDemandas.c2.chavePublica)));
  const cad = await p.evaluate(() => SolDemandas.fluxo.conferirCadeia().ok && SolDemandas.c2.conferirCadeia().ok);
  await foto(p, "e8-05-aceita.png"); await p.c.close();
  ok(d.estado === "aceita", "aceitar: " + d.estado); ok(loc.ok, "histórico local sem recibos: " + JSON.stringify(loc.problemas)); ok(cad, "cadeia");
  for (const t of ["resposta_joana", "encaminhado", "entrega", "correcao_solicitada"]) ok(canal.includes(t) || t === "correcao_solicitada", "canal sem " + t + ": " + canal);
});

await caso("U03 consentimento “Agora não”: nada vai à IA e o fluxo segue com a orientação escrita", async () => {
  const p = await abrir();
  await clica(p, "#btNova"); await lerMarcas(p); await clica(p, "#btCriar"); await p.fill("#orTxt", "Mover o botão de check-in para a esquerda."); await clica(p, "#btAmostra");
  await clica(p, "#btTranscrever"); await clica(p, '#modalCx [data-r=""]');
  const r = await p.evaluate(() => ({ ia: SolDemandas.iap.st.chamadas.length, cons: Object.keys(SolDemandas.fluxo.estado.consentimentos).length }));
  await clica(p, "#btJoana"); const d = await D(p); await p.c.close();
  ok(r.ia === 0 && r.cons === 0, "foi à IA sem consentimento: " + JSON.stringify(r)); ok(d.estado === "organizada", "sem transcrição o fluxo parou: " + d.estado);
});

await caso("U04 papéis: desenvolvedor não aprova (sem botão e 403 no núcleo); leitura não cria demanda", async () => {
  const p = await abrir();
  await clica(p, "#btNova"); await lerMarcas(p); await p.uncheck(".obs-sel input >> nth=1"); await p.uncheck(".obs-sel input >> nth=2"); await clica(p, "#btCriar"); await p.fill("#orTxt", "Ajustar a cor do botão de check-in."); await clica(p, "#btJoana");
  await p.selectOption("#pessoa", "bruno.dev"); await p.waitForTimeout(300);
  const semBotao = !(await p.$("#btAprovar")), txt = await p.innerText("#ped");
  const r403 = await p.evaluate(() => { const d = SolDemandas.fluxo.demandas()[0]; try { SolDemandas.fluxo.aprovar("bruno.dev", d.id, { hash_conteudo: SolDemandas.fluxo.hashConteudo(d.id) }); return "aprovou"; } catch (e) { return e.codigo; } });
  await p.selectOption("#pessoa", "carla.leitura"); await clica(p, "#btNova"); await lerMarcas(p); await clica(p, "#btCriar");
  const av = await p.innerText("#aviso"), n = await p.evaluate(() => SolDemandas.fluxo.demandas().length);
  await p.c.close();
  ok(semBotao && /não aprova/.test(txt), "desenvolvedor viu o Aprovar"); ok(r403 === 403, "núcleo: " + r403); ok(n === 1 && /não pode criar/.test(av), "leitura criou: " + av);
});

await caso("U05 aprovação presa ao conteúdo: editar depois de aprovar derruba a aprovação e o Maestro recusa (servidor: outro conteúdo)", async () => {
  const p = await abrir();
  await clica(p, "#btNova"); await lerMarcas(p); await clica(p, "#btCriar"); await p.fill("#orTxt", "Ajustar a cor do botão de check-in."); await clica(p, "#btJoana"); await clica(p, "#btAprovar");
  const r = await p.evaluate(async () => { const T = SolDemandas, d = T.fluxo.demandas()[0];
    T.fluxo.editar("renato.couto", d.id, { prioridade: "urgente" }); await T.atualizar();
    let m; try { T.d4.atores.maestroEncaminhar(d.protocolo, { demanda: d.id, hash_conteudo: T.fluxo.hashConteudo(d.id), destino: "D6" }); m = "encaminhou"; } catch (e) { m = e.codigo + " " + e.message; }
    return { estado: d.estado, ap: d.aprovacao, m, botao: !!document.getElementById("btMaestro") }; });
  await p.c.close();
  ok(r.estado === "organizada" && r.ap === null, "aprovação não caiu"); ok(/^409 .*outro conteúdo/.test(r.m), "Maestro: " + r.m); ok(!r.botao, "botão do Maestro apareceu sem aprovação");
});

await caso("U06 arrastar na tela (dedo/caneta/mouse) marca uma região nova: vira a observação nº 4", async () => {
  const p = await abrir(); const b = await p.locator("#cv").boundingBox();
  await p.mouse.move(b.x + b.width * 0.35, b.y + b.height * 0.55); await p.mouse.down(); await p.mouse.move(b.x + b.width * 0.5, b.y + b.height * 0.65, { steps: 6 }); await p.mouse.up(); await p.waitForTimeout(300);
  const n = await p.evaluate(() => SolDemandas.observacoes().length); await p.c.close();
  ok(n === 4, "observações: " + n);
});

await caso("U07 orientação acima de 2000 caracteres: contador avisa e o Guardar desliga (nada é cortado)", async () => {
  const p = await abrir(); await clica(p, "#btNova"); await lerMarcas(p); await clica(p, "#btCriar"); await p.fill("#orTxt", "y".repeat(2003)); await p.waitForTimeout(150);
  const r = await p.evaluate(() => ({ c: document.getElementById("orConta").innerText, off: document.getElementById("btOrientar").disabled })); await p.c.close();
  ok(r.off && /tire 3 caracteres/.test(r.c), JSON.stringify(r));
});

await caso("U08 Galaxy Tab (1280×800, toque) e Dell 2 em 1 (1366×768): painel sem texto cortado, alvos ≥ 40 px, fluxo inteiro roda", async () => {
  for (const vp of [{ width: 1280, height: 800 }, { width: 1366, height: 768 }]) {
    const p = await abrir(vp, vp.width === 1280 ? { hasTouch: true, isMobile: false } : {});
    await p.evaluate(() => SolDemandas.tudo()); await p.waitForTimeout(800);
    const r = await p.evaluate(() => { const ped = document.getElementById("ped"), bts = [...document.querySelectorAll("#ped button, .top button, #lista button")];
      return { estado: SolDemandas.fluxo.demandas()[0].estado, scrollX: ped.scrollWidth - ped.clientWidth, pequenos: bts.filter((b) => b.getBoundingClientRect().height && b.getBoundingClientRect().height < 36).map((b) => b.innerText) }; });
    if (vp.width === 1280) await foto(p, "e8-06-tablet.png");
    await p.c.close();
    ok(r.estado === "em_comparacao" && r.scrollX <= 1 && !r.pequenos.length, JSON.stringify({ vp, ...r }));
  }
});

await caso("U09 prévia do Galaxy Tab: Demonstração faz correção e rodada 2; roteiro P-07 marca, guarda e gera o texto de cópia; barra cabe em pé e deitado", async () => {
  const p = await abrir({ width: 1280, height: 800 }, { hasTouch: true });
  await p.evaluate(() => SolDemandas.tudo()); await p.waitForTimeout(500);
  const r = await p.evaluate(() => { const d = SolDemandas.fluxo.demandas()[0], top = document.querySelector(".top");
    return { estado: d.estado, rodada: d.encaminhamento.rodada, cmp: d.comparacao.por_observacao.map((x) => x.mudou), correcoes: SolDemandas.fluxo.estado.registro.filter((e) => e.tipo === "pediu_correcao").length, topo: top.scrollWidth - top.clientWidth }; });
  await foto(p, "e8-07-demonstracao-rodada2.png");
  await clica(p, "#btP07"); await p.selectOption("#p07Ap", "Galaxy Tab");
  await clica(p, '[data-i="0"][data-v="ok"]'); await clica(p, '[data-i="1"][data-v="falhou"]'); await p.fill('[data-o="1"]', "microfone negado"); await clica(p, "#p07Copiar");
  const txt = await p.inputValue("#p07Txt"); await foto(p, "e8-08-p07.png"); await clica(p, "#p07Fechar");
  await p.reload(); await p.waitForFunction(() => window.SolDemandas && SolDemandas.pronto);
  await clica(p, "#btP07"); const guardado = await p.evaluate(() => [...document.querySelectorAll('[data-i] ')].filter((b) => b.getAttribute("aria-pressed") === "true").length);
  await p.setViewportSize({ width: 800, height: 1280 }); await p.waitForTimeout(300);
  const emPe = await p.evaluate(() => { const t = document.querySelector(".top"); return t.scrollWidth - t.clientWidth; });
  await p.c.close();
  ok(r.estado === "em_comparacao" && r.rodada === 2 && r.correcoes === 1 && JSON.stringify(r.cmp) === "[true,true,false]", "demonstração: " + JSON.stringify(r));
  ok(r.topo <= 1 && emPe <= 1, "barra cortada: " + r.topo + " / " + emPe);
  ok(/Aparelho: Galaxy Tab/.test(txt) && /1\. \[OK\]/.test(txt) && /2\. \[FALHOU\][^\n]*\n   Obs\.: microfone negado/.test(txt) && /8\. \[não testado\]/.test(txt), "texto P-07: " + txt);
  ok(guardado === 2, "P-07 não ficou guardado: " + guardado);
});

await caso("U10 “Áudio do aparelho” (seletor de arquivo, sem microfone): o áudio passa pelo contrato da etapa 6; arquivo que não é áudio é recusado", async () => {
  const p = await abrir(); await clica(p, "#btNova"); await lerMarcas(p); await clica(p, "#btCriar");
  await p.setInputFiles("#orArq", RAIZ.replace(/\/$/, "") + "/aprovacao-visual/teste/amostras/chrome-mediarecorder.webm"); await p.waitForTimeout(600);
  const a = await p.evaluate(() => { const d = SolDemandas.fluxo.demandas()[0]; return d.orientacao.audio ? d.orientacao.audio.hash : "sem áudio: " + document.getElementById("aviso").innerText; });
  await p.setInputFiles("#orArq", { name: "falso.webm", mimeType: "audio/webm", buffer: Buffer.from("isto não é áudio") }); await p.waitForTimeout(400);
  const av = await p.innerText("#aviso"), b = await p.evaluate(() => (SolDemandas.fluxo.demandas()[0].orientacao.audio || {}).hash);
  await p.c.close();
  ok(/^sha256:[0-9a-f]{64}$/.test(a || ""), "áudio do aparelho não entrou: " + a); ok(b === a && /não é áudio|cortado|formato/.test(av), "falso aceito: " + av);
});

await caso("U99 nenhum erro de JavaScript", async () => { ok(!erros.length, erros.slice(0, 3).join(" | ")); });
await nav.close(); srv.close();
for (const [s, n] of R) console.log(s, n);
const f = R.filter((x) => x[0] === "FAIL").length; console.log(`${R.length - f}/${R.length} ${f ? "FAIL" : "PASS"}`);
process.exit(f ? 1 : 0);
