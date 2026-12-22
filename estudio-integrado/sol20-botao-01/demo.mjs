// D8 · SOL20-BOTAO-01 · DEMONSTRAÇÃO: roda o caminho completo e um caminho com falha (cor errada → correção) no laboratório e
// grava uma página única (demonstracao.html, imagens embutidas) + demonstracao.md + a prévia. Uso: node demo.mjs <pasta de saída>
import { mkdirSync, writeFileSync, readFileSync, cpSync } from "node:fs";
import { join, resolve } from "node:path";
import { montarLaboratorio, fecharNavegador } from "./laboratorio.mjs";
import { git } from "./portas/git-lab.mjs";

const SAIDA = resolve(process.argv[2] || "demo-sol20"); mkdirSync(SAIDA, { recursive: true });
const PEDIDO = "Joana, alterar o botão Consultar de cinza #6B7280 para azul #1D4ED8 e aumentar sua altura de 40 para 48 px. O campo ao lado continua com 40 px; preservar o texto e os demais elementos.";   // piloto oficial (22/12)
const esc = (t) => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const ETAPAS = { 1: "Renato solicita", 2: "Joana interpreta", 3: "Maestro distribui", 4: "Desenvolvedor executa", 5: "Auditor verifica", 6: "Solutions apresenta a prévia", 7: "Renato decide" };
const ROTULO = { simulado: "SIMULADO", componente_real_laboratorio: "REAL (D1) NO LABORATÓRIO", orquestrador: "ORQUESTRADOR D8", real: "REAL" };

async function cenario(nome, falhas) {
  const t0 = Date.now(), L = await montarLaboratorio({ falhas }), f = L.fluxo();
  const { pedido } = await f.solicitar({ texto: PEDIDO, chave: "SOL20-BOTAO-01" }), dm = "DM-" + pedido.codigo;
  const r1 = await f.ciclo(), t1 = Date.now();
  await f.mensagem({ texto: "APROVO" });   // mostra que o texto solto não decide
  const d = await f.decidir({ demanda: dm, resultado: "aprovar", previa_sha256: r1.previas[dm].manifesto_sha256 });
  const r = await f.ciclo(), t2 = Date.now();
  const ex = r.ordens.filter((o) => o.tipo === "executar").pop();
  const diff = git(L.lab.dir, ["--git-dir", L.lab.bare("laboratorio/app-ficticio"), "diff", "main", "entrega/" + ex.codigo.toLowerCase(), "--", "estilo.css"]);
  return { nome, L, f, dm, r, d, diff, previa: r.previas[dm], tempos: { ate_previa_s: (t1 - t0) / 1000, total_s: (t2 - t0) / 1000 }, origens: f.origens };
}
const a = await cenario("Caminho completo", {});
const b = await cenario("Com falha: entrega com a cor errada", { dev: { "desenvolvedor-7": { falhas: { cor_errada: true, so_em: "execucao" } } } });
await fecharNavegador();

const img = (dir, f) => "data:image/png;base64," + readFileSync(join(dir, f)).toString("base64");
cpSync(a.previa.dir, join(SAIDA, "previa"), { recursive: true, filter: (s) => !/\/_(antes|depois)/.test(s) });
const linhas = (c) => c.r.eventos.filter((e) => e.tipo !== "informativo");
const tabela = (c) => linhas(c).map((e) => `<tr><td>${e.etapa}</td><td>${esc(ETAPAS[e.etapa])}</td><td><span class="o ${e.origem}">${ROTULO[e.origem]}</span></td><td>${esc(e.texto)}</td></tr>`).join("\n");
const parecer = (c) => c.r.eventos.filter((e) => e.tipo === "parecer").map((p) => `<p><b>${esc(p.texto)}</b></p><ul>${p.dados.achados.map((x) => `<li class="${x.ok ? "ok" : "nok"}">${x.ok ? "✔" : "✖"} ${x.id} ${esc(x.txt)}</li>`).join("")}</ul>`).join("");
const pv = a.previa;
const html = `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>SOL20-BOTAO-01 · demonstração do fluxo autônomo (laboratório)</title>
<style>body{font-family:Arial,Helvetica,sans-serif;margin:0;background:#f6f7f9;color:#111827}main{max-width:1100px;margin:auto;padding:24px}
h1{font-size:24px;margin:0 0 6px}h2{font-size:19px;margin:28px 0 10px}.aviso{background:#fff7ed;border:1px solid #fdba74;padding:10px 14px;border-radius:6px}
table{border-collapse:collapse;width:100%;background:#fff;font-size:13px}td,th{border-bottom:1px solid #e5e7eb;padding:6px 8px;text-align:left;vertical-align:top}
.o{font-size:11px;padding:2px 6px;border-radius:4px;white-space:nowrap}.simulado{background:#e5e7eb}.componente_real_laboratorio{background:#dbeafe;color:#1e3a8a}.orquestrador{background:#f3e8ff;color:#581c87}
.g{display:grid;grid-template-columns:1fr 1fr;gap:16px}.g img{max-width:100%;border:1px solid #d1d5db;background:#fff}.c{background:#fff;border:1px solid #e5e7eb;border-radius:6px;padding:12px}
.ok{color:#166534}.nok{color:#991b1b}pre{background:#111827;color:#e5e7eb;padding:10px;border-radius:6px;overflow:auto;font-size:12px}</style>
<main>
<h1>SOL20-BOTAO-01 — 1º teste completo de desenvolvimento autônomo (laboratório)</h1>
<p>Pedido: “${esc(PEDIDO)}”</p>
<p class="aviso"><b>Tudo aqui é laboratório.</b> App, repositórios, equipe e decisões são fictícios. O <b>Maestro é o código real do D1 (@${esc(a.L.maestro.commit)})</b>, executado só aqui. Joana, Central, desenvolvedor, auditor, prévia e PTS são <b>simuladores substituíveis</b> do D8. Nenhum componente real em operação foi acionado: sem banco compartilhado, sem merge, sem publicação, sem custo.</p>
<h2>Prévia apresentada ao Renato (etapa 6)</h2>
<div class="g"><div class="c"><b>Antes</b>: ${esc(pv.medidas.antes.cor)}, altura ${esc(pv.medidas.antes.altura)}<br><img src="${img(pv.dir, "botao-antes.png")}" alt="botão antes"><img src="${img(pv.dir, "antes.png")}" alt="tela antes"></div>
<div class="c"><b>Depois</b>: ${esc(pv.medidas.depois.cor)}, altura ${esc(pv.medidas.depois.altura)}<br><img src="${img(pv.dir, "botao-depois.png")}" alt="botão depois"><img src="${img(pv.dir, "depois.png")}" alt="tela depois"></div></div>
<p>Commit aprovado pelo auditor: <code>${esc(pv.commit)}</code> (ordem ${esc(pv.ordem)}). Manifesto da prévia: <code>${esc(pv.manifesto_sha256)}</code>.<br>
Decisão do Renato: <b>${esc(a.d.decisao.resultado)}</b>, vinculada à ordem, ao commit e à prévia (linha PTS simulada ${esc(a.d.decisao.prova.id)}). O “APROVO” escrito na conversa foi registrado e não decidiu nada.</p>
<h2>Mudança entregue (diff do estilo.css)</h2><pre>${esc(a.diff)}</pre>
<h2>Parecer do auditor (etapa 5)</h2><div class="c">${parecer(a)}</div>
<h2>Diário do caminho completo — ${a.tempos.total_s.toFixed(1)} s no laboratório</h2>
<table><tr><th>Etapa</th><th></th><th>Origem</th><th>O que aconteceu</th></tr>${tabela(a)}</table>
<h2>Cenário com falha: a 1ª entrega veio com a cor errada (#1D4ED9)</h2>
<div class="c">${parecer(b)}</div>
<table><tr><th>Etapa</th><th></th><th>Origem</th><th>O que aconteceu</th></tr>${tabela(b)}</table>
<h2>Portas (troca de simulador por componente real)</h2>
<table><tr><th>Porta</th><th>Origem</th><th>Componente usado</th></tr>${Object.entries(a.origens).map(([k, v]) => `<tr><td>${k}</td><td><span class="o ${v.origem}">${ROTULO[v.origem]}</span></td><td>${esc(v.componente)}</td></tr>`).join("")}</table>
</main></html>`;
writeFileSync(join(SAIDA, "demonstracao.html"), html);
const md = [`# SOL20-BOTAO-01 — demonstração (laboratório)`, "", `Pedido: “${PEDIDO}”`, "",
  `- Prévia: ${pv.medidas.antes.cor} ${pv.medidas.antes.altura} → ${pv.medidas.depois.cor} ${pv.medidas.depois.altura}; commit ${pv.commit}; manifesto ${pv.manifesto_sha256}`,
  `- Decisão: ${a.d.decisao.resultado} (ordem ${a.d.decisao.referencia}, PTS simulada ${a.d.decisao.prova.id}); situação final: ${a.r.pedidos[0].situacao}`,
  `- Tempo no laboratório: ${a.tempos.ate_previa_s.toFixed(1)} s até a prévia; ${a.tempos.total_s.toFixed(1)} s no total`, "",
  "## Diário (caminho completo)", "", ...linhas(a).map((e) => `${e.n}. [etapa ${e.etapa} · ${ROTULO[e.origem]}] ${e.texto}`), "",
  "## Diário (cor errada → correção)", "", ...linhas(b).map((e) => `${e.n}. [etapa ${e.etapa} · ${ROTULO[e.origem]}] ${e.texto}`), ""].join("\n");
writeFileSync(join(SAIDA, "demonstracao.md"), md);
writeFileSync(join(SAIDA, "demonstracao.json"), JSON.stringify({ caminho: { previa: pv, decisao: a.d.decisao, tempos: a.tempos, situacao: a.r.pedidos }, falha: { pareceres: b.r.eventos.filter((e) => e.tipo === "parecer").map((e) => e.texto), situacao: b.r.pedidos, tempos: b.tempos }, portas: a.origens }, null, 1) + "\n");
console.log(`demonstração em ${SAIDA}: caminho ${a.r.pedidos[0].situacao} (${a.tempos.total_s.toFixed(1)} s), falha ${b.r.pedidos[0].situacao} (${b.tempos.total_s.toFixed(1)} s)`);
