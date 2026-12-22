// D8 · monta a demonstração integrada da decisão segura a partir das saídas do teste (D-01..D-07), da suíte do D3, da contraprova e da RC2.
// Não roda nada de novo: lê <pasta>/evidencias-decisao-d4.json, <pasta>/telas/*.png, <pasta>/testes-decisao-d4.txt, <pasta>/suite-d3/,
// <pasta>/contraprova.txt e <pasta>/rc2/, e grava <pasta>/demonstracao-decisao.html (página única, imagens embutidas) e .md.
// Uso: node estudio-integrado/sol20-botao-01/decisao-d4/demo-decisao.mjs <pasta de saída do teste>
import { readFileSync, writeFileSync, existsSync, readdirSync } from "node:fs";
import { join } from "node:path";

const P = process.argv[2]; if (!P) { console.error("uso: demo-decisao.mjs <pasta>"); process.exit(2); }
const ler = (f) => (existsSync(join(P, f)) ? readFileSync(join(P, f), "utf8") : "");
const ev = JSON.parse(ler("evidencias-decisao-d4.json") || "{}");
const conta = (t, re) => (t.match(re) || [])[1] ?? "?";
const testes = ler("testes-decisao-d4.txt"), cp = ler("contraprova.txt"), suite = ler("suite-d3/suite-d3.txt");
const rc2 = ["v4", "v54"].map((v) => [v, ler(`rc2/${v}/testes-rc2-encaixe-${v}.txt`)]);
const num = (re, t) => Number(conta(t, re));
const r = {
  decisao: `${num(/ℹ pass (\d+)/, testes)}/${num(/ℹ pass (\d+)/, testes) + num(/ℹ fail (\d+)/, testes)}`,
  contraprova: (cp.match(/contraprova: (\d+ de \d+)/) || [])[1] || "?",
  suite: Object.fromEntries([...suite.matchAll(/^total\s+(\d+) (\w+)/gm)].map((m) => [m[2], +m[1]])),
  rc2: rc2.map(([v, t]) => `${v} ${num(/ℹ pass (\d+)/, t)}/${num(/ℹ pass (\d+)/, t) + num(/ℹ fail (\d+)/, t)}`).join(" · "),
};
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const TELAS = [
  ["31-d4-aguardando-renato", "1. A Central do D4 apresentou a prévia (selo APR-, 10 min, um uso). A tela do D7 mostra as duas versões e libera o Aprovar."],
  ["32-d4-aprovada", "2. O Renato tocou em Aprovar. O envio saiu pelo cliente do D4 (montarDecisao + passkey fictícia); a Central releu o GitHub do laboratório e gravou a decisão 1."],
  ["33-d4-autorizada-nao-publicada", "3. Autorização registrada (decisão 2). A Central guarda 'publicada'; o D8 e a tela mostram 'Autorizada'. Publicar continua bloqueado nesta tela e nada foi publicado."],
  ["34-d4-codigo-mudou-depois", "4. Um commit novo chegou ao ramo depois da aprovação. A Central diz 'o código mudou'; o D8 derruba aprovação e autorização, avisa o Renato e a tela recusa a leitura."],
];
const d1 = ev["D-01"] || {}, d2 = ev["D-02"] || {}, d3 = ev["D-03"] || {}, d5 = ev["D-05"] || {}, d7 = ev["D-07"] || {};
const linhas = [
  ["Item 2 · contrato DECISAO-MAESTRO/1", `apresentar → decisoes → conferir → situacao da Central do D4 @825bd24 (código real, Postgres descartável). sha256 da tela no D8 = na Central: ${(d1.tela_d8_sha256 || "?").slice(0, 16)}…`],
  ["Item 4 · código mudou depois", `${d3.commit_novo?.central || "?"} → D8: aprovação e autorização invalidadas; publicar: "${d3.commit_novo?.publicar || "?"}"`],
  ["Item 4 · prévia alterada", d3.previa_guardada || "?"],
  ["Item 4 · parecer alterado", `${d3.parecer_registrado || "?"} · ${d3.arquivo_do_parecer || "?"}`],
  ["Item 5 · queda depois da gravação", `decisão ${ev["D-04"]?.recuperada?.id ?? "?"} recuperada da Central; ${ev["D-04"]?.registros ?? "?"} registro só`],
  ["Item 6 · autorização ≠ publicação", `Central "${d2.central}", D8 "${d2.d8}", tela "${d2.tela}"; publicações antes do passo separado: ${d2.publicacoes_antes}; depois: 1, simulada`],
  ["CA-9 · mesma identificação, outro texto", `conflito guardado (${esc((d5.conflito?.texto || "").match(/\d+ px/g)?.join(" → ") || "")}) e avisado à Joana`],
  ["CA-8 · mesmo pedido, outra identificação", d5.pergunta || "?"],
  ["CA-10 · aprovar e depois rejeitar", d1.ca10 || "?"],
  ["CA-4 · leitura forjada", Object.entries(d7).map(([k, v]) => `${k}: ${v}`).join(" · ")],
];
const md = `# Demonstração integrada: decisão segura do D8 com o contrato do D4 e a tela congelada do D7

Piloto oficial: botão Consultar #6B7280 → #1D4ED8, altura 40 → 48 px (campo ao lado continua com 40 px).
Laboratório só com dados fictícios: Central do D4 @825bd24 real em Postgres descartável, Maestro do D1 @040253f real, tela do D7 @83f6ccd sem alteração.
Passkey, sessão do Renato e GitHub são do laboratório. A publicação é simulada (nada sai do laboratório).

## Resultados

| Conjunto | Resultado |
|---|---|
| Decisão segura (D-01..D-07) | ${r.decisao} |
| Suíte CONTRATO-ALVO/1 do D3 (37 regras) | ${r.suite.OK ?? "?"} OK · ${r.suite.FALHA ?? 0} FALHA · ${r.suite.SEM_PROVA ?? 0} SEM PROVA |
| Contraprova (uma regra desligada por vez) | ${r.contraprova} |
| Encaixe da Joana RC2 (R2-00..R2-04) | ${r.rc2} |

## Telas (D7 @83f6ccd, modo de decisão do laboratório)

${TELAS.map(([f, t]) => `- ${t}\n  ![${f}](telas/${f}.png)`).join("\n")}

## O que cada item da ordem mostrou

| Item | Evidência |
|---|---|
${linhas.map(([a, b]) => `| ${a} | ${String(b).replace(/\|/g, "/")} |`).join("\n")}
`;
writeFileSync(join(P, "demonstracao-decisao.md"), md);
const img = (f) => (existsSync(join(P, "telas", f + ".png")) ? `data:image/png;base64,${readFileSync(join(P, "telas", f + ".png")).toString("base64")}` : "");
const html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>D8 · decisão segura (D4 + D7)</title>
<style>body{font:15px/1.5 system-ui,sans-serif;margin:0;background:#f4f6fa;color:#1b2330}main{max-width:1100px;margin:auto;padding:24px}h1{font-size:22px}h2{font-size:18px;margin-top:28px}
table{border-collapse:collapse;width:100%;background:#fff}td,th{border:1px solid #dde3ec;padding:8px;text-align:left;vertical-align:top}th{background:#eef2f8}figure{background:#fff;border:1px solid #dde3ec;margin:16px 0;padding:12px}
figure img{width:100%;border:1px solid #e4e8ef}figcaption{margin-bottom:8px}.n{font-size:13px;color:#4b5565}</style></head><body><main>
<h1>Decisão segura do D8 com o contrato do D4 e a tela congelada do D7</h1>
<p class="n">Piloto oficial: botão Consultar #6B7280 → #1D4ED8, altura 40 → 48 px. Laboratório, dados fictícios: Central do D4 @825bd24 real em Postgres descartável, Maestro do D1 @040253f, tela do D7 @83f6ccd sem alteração. Passkey, sessão e GitHub do laboratório; publicação simulada.</p>
<h2>Resultados</h2><table><tr><th>Conjunto</th><th>Resultado</th></tr>
<tr><td>Decisão segura (D-01..D-07)</td><td>${esc(r.decisao)}</td></tr>
<tr><td>Suíte CONTRATO-ALVO/1 do D3 (37 regras)</td><td>${r.suite.OK ?? "?"} OK · ${r.suite.FALHA ?? 0} FALHA (PRJ-1, PRJ-3: CA-5, do D1) · ${r.suite.SEM_PROVA ?? 0} SEM PROVA</td></tr>
<tr><td>Contraprova</td><td>${esc(r.contraprova)} regras pegas</td></tr><tr><td>Encaixe da Joana RC2</td><td>${esc(r.rc2)}</td></tr></table>
<h2>Telas</h2>${TELAS.map(([f, t]) => `<figure><figcaption>${esc(t)}</figcaption><img alt="${f}" src="${img(f)}"></figure>`).join("")}
<h2>O que cada item da ordem mostrou</h2><table><tr><th>Item</th><th>Evidência</th></tr>${linhas.map(([a, b]) => `<tr><td>${esc(a)}</td><td>${esc(b)}</td></tr>`).join("")}</table>
</main></body></html>`;
writeFileSync(join(P, "demonstracao-decisao.html"), html);
console.log("demonstração:", join(P, "demonstracao-decisao.html"), r);
