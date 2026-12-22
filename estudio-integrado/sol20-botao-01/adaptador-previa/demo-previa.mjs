// D8 · DEMONSTRAÇÃO do fluxo integrado em laboratório: piloto oficial SOL20-BOTAO-01 → Maestro (D1 @040253f, só no laboratório)
// → adaptador de leitura do D8 (ALTERACAO-MAESTRO/1 + vínculo) → tela "Alterações do Maestro" do D7 @83f6ccd, SEM alteração.
// Mostra as etapas (em auditoria → aguardando o Renato → encerrada por decisão de LABORATÓRIO) e as recusas (prévia alterada,
// prévia de outra demanda). Grava demonstracao-previa.html (imagens embutidas), .md, .json e as telas em PNG.
// Uso: node adaptador-previa/demo-previa.mjs <pasta de saída>
import { mkdirSync, writeFileSync, readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { createRequire } from "node:module";
import { montarLaboratorio, fecharNavegador } from "../laboratorio.mjs";
import { criarAdaptadorMaestro, conferirNoServidor } from "./adaptador-maestro.mjs";
import { iniciarServidor } from "./servidor-lab.mjs";
import { D7 } from "./alheios-d7.mjs";
import { carregarMaestro } from "../../canal-d4/integracao-maestro/maestro-alheio.mjs";

const VP = createRequire(import.meta.url)("./vinculo-previa.js");
const SAIDA = resolve(process.argv[2] || "demo-previa"); mkdirSync(SAIDA, { recursive: true });
const PILOTO = "Joana, alterar o botão Consultar de cinza #6B7280 para azul #1D4ED8 e aumentar sua altura de 40 para 48 px. O campo ao lado continua com 40 px; preservar o texto e os demais elementos.";
const esc = (t) => String(t ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const M = await carregarMaestro(), { chromium } = await import(process.env.PLAYWRIGHT || "/opt/node-tools/node_modules/playwright/index.mjs"), nav = await chromium.launch();
const servidores = [], fotos = [], recusas = [];

async function piloto({ falhas = {}, interromperEm, outro = false } = {}) {
  const L = await montarLaboratorio({ falhas }), f = L.fluxo({ interromperEm });
  const { pedido } = await f.solicitar({ texto: PILOTO, chave: "SOL20-BOTAO-01" });
  try { await f.ciclo(); } catch (e) { if (!interromperEm) throw e; }
  let dmB = null;
  if (outro) { const b = await f.solicitar({ texto: "Joana, mudar o botão Limpar de #FFFFFF para #E5E7EB e a altura de 40 para 48 px.", chave: "SOL20-BOTAO-02" }); await f.ciclo(); dmB = "DM-" + b.pedido.codigo; }
  const fluxoDir = join(L.dir, "estado"), ad = criarAdaptadorMaestro({ fluxoDir, lab: L.lab, M }), S = await iniciarServidor({ adaptador: ad });
  servidores.push(S); return { L, f, dm: "DM-" + pedido.codigo, dmB, fluxoDir, ad, S };
}
async function tela(S, demanda, nome, titulo) {
  const ctx = await nav.newContext({ viewport: { width: 1366, height: 900 }, locale: "pt-BR", timezoneId: "America/Bahia" }), p = await ctx.newPage();
  await p.goto(S.pagina(demanda)); await p.waitForSelector("html[data-pronto]");
  await p.waitForFunction(() => (document.getElementById("vazioTxt")?.textContent || "").trim() || (document.getElementById("mudancas")?.textContent || "").trim(), null, { timeout: 20000 });
  await p.waitForTimeout(300); await p.screenshot({ path: join(SAIDA, nome + ".png"), fullPage: true });
  const r = await p.evaluate(() => ({ recusa: getComputedStyle(document.getElementById("vazio")).display !== "none" ? document.getElementById("vazioTxt").textContent.trim() : "",
    mudancas: (document.getElementById("mudancas")?.innerText || "").trim(), passos: (document.getElementById("passos")?.innerText || "").trim(), trava: (document.getElementById("trava")?.innerText || "").trim() }));
  fotos.push({ nome, titulo, ...r }); await ctx.close(); return r;
}
const sem = (l) => ({ ...l, anterior: l.anterior && { ...l.anterior, html: `(${l.anterior.html.length} caracteres)` }, propostas: l.propostas.map((p) => ({ ...p, html: `(${p.html.length} caracteres)` })) });

// 1) em auditoria: a tela mostra a situação, sem decisão possível
const a = await piloto({ interromperEm: "apos_auditor" }), la = await a.ad.ler(a.dm);
await tela(a.S, a.dm, "01-em-auditoria", "Entregue, em auditoria");
// 2) piloto oficial pronto para o Renato (auditoria favorável)
const b = await piloto(), lb = await b.ad.ler(b.dm); await conferirNoServidor(lb, { lab: b.L.lab });
await tela(b.S, b.dm, "02-piloto-oficial-aguardando-renato", "Piloto oficial: auditoria favorável, aguardando o Renato");
// 3) recusas: prévia guardada alterada; tela alterada no caminho; forjada por inteiro (servidor)
const guarda = join(b.fluxoDir, "previa-maestro", b.dm), caminho = join(guarda, readdirSync(guarda).find((f) => f.startsWith("1-"))), orig = readFileSync(caminho, "utf8");
writeFileSync(caminho, orig.replace("background-color: #1d4ed8", "background-color: #1d4ed9"));
recusas.push({ caso: "prévia guardada alterada (#1d4ed8 → #1d4ed9 na cópia)", onde: "adaptador (servidor)", ...(await tela(b.S, b.dm, "03-recusa-previa-alterada", "Recusa: prévia guardada alterada")) });
writeFileSync(caminho, orig);
b.S.alterar = (l) => { l = JSON.parse(JSON.stringify(l)); l.propostas[0].html = l.propostas[0].html.replace("#1d4ed8", "#1d4ed9"); return l; };
recusas.push({ caso: "tela alterada no caminho (servidor → navegador)", onde: "navegador (vínculo)", ...(await tela(b.S, b.dm, "04-recusa-tela-no-caminho", "Recusa: tela alterada no caminho")) });
b.S.alterar = null;
const forj = JSON.parse(JSON.stringify(lb)); forj.propostas[0].html = forj.propostas[0].html.replace("#1d4ed8", "#1d4ed9");
forj.propostas[0].sha256 = forj.vinculo.integridade.proposta_sha256 = await VP.sha256(forj.propostas[0].html); forj.vinculo.integridade.propostas = [forj.propostas[0].sha256]; forj.vinculo.integridade.selo = await VP.selar(forj);
const forjNav = await VP.conferir(forj, { demanda: b.dm }).then(() => "passa (limite documentado)", (e) => "recusa: " + e.message);
const forjSrv = await conferirNoServidor(forj, { lab: b.L.lab }).then(() => "passa", (e) => "recusa: " + e.message);
recusas.push({ caso: "leitura forjada por inteiro (tela + sha256 + vínculo + selo refeitos)", onde: "navegador: " + forjNav + " · servidor", recusa: forjSrv });
// 4) outra demanda: resposta trocada e demanda inexistente
const c = await piloto({ outro: true });
c.S.alterar = (_, cod) => c.ad.ler(c.dmB);
recusas.push({ caso: `resposta da demanda ${c.dmB} entregue para ${c.dm}`, onde: "navegador (vínculo)", ...(await tela(c.S, c.dm, "05-recusa-outra-demanda", "Recusa: prévia de outra demanda")) });
c.S.alterar = null;
const est = M.carregarEstado(JSON.parse(readFileSync(join(c.fluxoDir, "fluxo.json"), "utf8")).maestro);
const A = est.demandas.find((d) => d.id === c.dm), B = est.demandas.find((d) => d.id === c.dmB); A.entregas = [...B.entregas];
const s = JSON.parse(readFileSync(join(c.fluxoDir, "fluxo.json"), "utf8")); s.maestro = M.salvarEstado(est); writeFileSync(join(c.fluxoDir, "fluxo.json"), JSON.stringify(s));
recusas.push({ caso: `estado do Maestro com a entrega de ${c.dmB} dentro de ${c.dm}`, onde: "adaptador (servidor)", recusa: await c.ad.ler(c.dm).then(() => "passou", (e) => e.message) });
// 5) decisão de LABORATÓRIO (porta simulada, não a PTS) → encerrada
const r = b.f.situacao(); await b.f.decidir({ demanda: b.dm, resultado: "aprovar", previa_sha256: r.previas[b.dm].manifesto_sha256 }); await b.f.ciclo();
const lc = await b.ad.ler(b.dm); await tela(b.S, b.dm, "06-encerrada-decisao-laboratorio", "Decisão de laboratório registrada: encerrada");

for (const S of servidores) await S.fechar(); await nav.close(); await fecharNavegador();

const v = lb.vinculo, img = (n) => "data:image/png;base64," + readFileSync(join(SAIDA, n + ".png")).toString("base64");
const linhasV = [["Demanda", v.demanda], ["Tarefa", v.tarefa], ["Pedido", v.pedido], ["Ordem de execução", v.ordem_execucao], ["Ramo", v.ramo], ["Commit", v.commit], ["Base", v.base],
  ["Auditoria", `${v.auditoria.resultado} · ordem ${v.auditoria.ordem} · ${v.auditoria.auditor} · rodada ${v.auditoria.rodada}`], ["Parecer", `${v.auditoria.parecer} (sha256 ${v.auditoria.parecer_sha256})`],
  ["Versões", `contrato ${v.versao.contrato} · tela D7 ${v.versao.tela_d7} · Maestro D1 ${v.versao.maestro_d1} · adaptador ${v.versao.adaptador} · proposta ${v.versao.proposta}`],
  ["sha256 anterior", v.integridade.anterior_sha256], ["sha256 proposta", v.integridade.proposta_sha256], ["Manifesto da prévia D8", v.integridade.previa_d8_manifesto], ["Selo da leitura", v.integridade.selo]];
const html = `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Adaptador da prévia do Maestro · demonstração (laboratório)</title>
<style>body{font-family:Arial,Helvetica,sans-serif;margin:0;background:#f6f7f9;color:#111827}main{max-width:1100px;margin:auto;padding:24px}h1{font-size:24px;margin:0 0 6px}h2{font-size:19px;margin:28px 0 10px}
.aviso{background:#fff7ed;border:1px solid #fdba74;padding:10px 14px;border-radius:6px}table{border-collapse:collapse;width:100%;background:#fff;font-size:13px}td,th{border-bottom:1px solid #e5e7eb;padding:6px 8px;text-align:left;vertical-align:top}
code,td.c{font-family:ui-monospace,Consolas,monospace;font-size:12px;word-break:break-all}figure{margin:0 0 20px;background:#fff;border:1px solid #e5e7eb;border-radius:6px;padding:10px}figure img{max-width:100%;border:1px solid #d1d5db}
.nok{color:#991b1b}</style><main>
<h1>Adaptador de leitura da prévia do Maestro — demonstração em laboratório</h1>
<p>Pedido do piloto oficial: “${esc(PILOTO)}”</p>
<p class="aviso"><b>Tudo aqui é laboratório e somente leitura.</b> App, repositórios, equipe e decisão são fictícios. O Maestro é o código do D1 @040253f executado só aqui; a tela é a “Alterações do Maestro” do D7 @${esc(D7.commit)}, lida do commit e sem alteração; o adaptador não tem <code>enviar()</code>. Nada foi publicado nem registrado fora da máquina.</p>
<h2>Resultado do piloto</h2><table><tr><th>Situação no Maestro</th><td>${esc(lb.ciclo.situacao)} → após a decisão de laboratório: ${esc(lc.ciclo.situacao)}</td></tr>
<tr><th>O que mudou (tela do D7)</th><td><pre>${esc(fotos[1].mudancas)}</pre></td></tr></table>
<h2>Vínculo da prévia (VINCULO-PREVIA-D8/1)</h2><table>${linhasV.map(([k, x]) => `<tr><th>${esc(k)}</th><td class="c">${esc(x)}</td></tr>`).join("")}</table>
<h2>Recusas</h2><table><tr><th>Caso</th><th>Quem barrou</th><th>Mensagem</th></tr>${recusas.map((x) => `<tr><td>${esc(x.caso)}</td><td>${esc(x.onde)}</td><td class="nok">${esc(x.recusa)}</td></tr>`).join("")}</table>
<h2>Telas</h2>${fotos.map((f) => `<figure><figcaption><b>${esc(f.titulo)}</b></figcaption><img src="${img(f.nome)}" alt="${esc(f.titulo)}"></figure>`).join("")}
</main></html>`;
writeFileSync(join(SAIDA, "demonstracao-previa.html"), html);
const md = ["# Adaptador de leitura da prévia do Maestro — demonstração (laboratório)", "", `Pedido: “${PILOTO}”`, "",
  `- Tela: D7 @${D7.commit} sem alteração · Maestro: D1 @040253f no laboratório · adaptador D8-ADAPTADOR-PREVIA/1, somente leitura`,
  `- Situação: ${la.ciclo.situacao} (interrompido após o auditor) · ${lb.ciclo.situacao} (piloto pronto) · ${lc.ciclo.situacao} (após decisão de laboratório)`, "",
  "## O que mudou (tela do D7)", "", "```", fotos[1].mudancas, "```", "", "## Vínculo", "", ...linhasV.map(([k, x]) => `- ${k}: ${x}`), "",
  "## Recusas", "", ...recusas.map((x) => `- ${x.caso} — ${x.onde}: ${x.recusa}`), "", "## Telas", "", ...fotos.map((f) => `- ${f.nome}.png — ${f.titulo}`), ""].join("\n");
writeFileSync(join(SAIDA, "demonstracao-previa.md"), md);
writeFileSync(join(SAIDA, "demonstracao-previa.json"), JSON.stringify({ leitura_em_auditoria: sem(la), leitura_piloto: sem(lb), leitura_encerrada: sem(lc), recusas, telas: fotos }, null, 1));
console.log(`demonstração em ${SAIDA}: ${lb.ciclo.situacao} → ${lc.ciclo.situacao}; ${recusas.length} recusas: ${recusas.map((x) => (x.recusa ? "ok" : "FALTOU")).join(" ")}`);
