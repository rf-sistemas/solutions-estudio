// D8 · demonstração integrada da ASSINATURA do Maestro (tela do D7 @f1644d3 + servidor do D4 @f977c0e), para avaliar no Galaxy Tab S9.
// Não roda nada de novo: lê as saídas do teste (assinatura-d7.test.mjs) e grava uma página única, com as telas embutidas, pensada para a
// largura do tablet: <pasta>/demonstracao-assinatura.html e .md.
// Uso: node estudio-integrado/sol20-botao-01/assinatura-d7/demo-assinatura.mjs <pasta de saída do teste>
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";

const P = process.argv[2]; if (!P) { console.error("uso: demo-assinatura.mjs <pasta>"); process.exit(2); }
const ler = (f) => (existsSync(join(P, f)) ? readFileSync(join(P, f), "utf8") : "");
const ev = JSON.parse(ler("evidencias-assinatura-d7.json") || "{}"), testes = ler("testes-assinatura-d7.txt"), cp = ler("contraprova.txt"), suite = ler("suite-d3/suite-d3.txt");
const n = (re, t) => Number((t.match(re) || [])[1] ?? NaN);
const r = {
  testes: `${n(/ℹ pass (\d+)/, testes)}/${n(/ℹ pass (\d+)/, testes) + n(/ℹ fail (\d+)/, testes)}`,
  contraprova: (cp.match(/contraprova: (\d+ de \d+)/) || [])[1] || "?",
  suite: Object.fromEntries([...suite.matchAll(/^total\s+(\d+) (\w+)/gm)].map((m) => [m[2], +m[1]])),
};
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const hora = (t) => (t ? new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone: "America/Bahia" }).format(new Date(t)) : "—");
const TELAS = [
  ["41-galaxy-pronta-para-decidir", "1. A Central do D4 apresentou a versão. A tela do D7 compara antes e depois (cor #6B7280 → #1D4ED8, altura 40 → 48 px) e libera Aprovar."],
  ["42-galaxy-aprovada", "2. Aprovada com a passkey (fictícia no laboratório). Novo ajuste e Desistir não aparecem: o contrato complementar do D4 ainda não existe."],
  ["43-galaxy-autorizada-aguardando", "3. Publicação autorizada, com outra assinatura. A tela diz \"Autorizada, mas ainda não publicada\": nada foi para o main."],
  ["44-galaxy-publicacao-concluida", "4. Depois da junção simulada, a Central do D4 leu o main do laboratório e comprovou. Só então a tela mostra \"Publicação concluída\"."],
  ["45-galaxy-prazo-vencido", "5. Expiração: a prévia tem 10 minutos. Vencida, a tela fecha sozinha e pede para abrir de novo; nada foi registrado."],
  ["46-galaxy-sem-resposta", "6. Interrupção: a decisão chegou à Central e a resposta se perdeu. \"Tentar de novo\" repete o mesmo envio e não cria outra decisão."],
  ["47-galaxy-versao-mudou", "7. Alteração de versão: um commit novo depois da aprovação derruba a aprovação; o histórico marca \"perdeu a validade\"."],
  ["48-galaxy-retrato-historico", "8. Histórico no tablet em pé: aprovação, autorização e conclusão, em ordem, com a versão."],
];
const s2 = ev["S-02"] || {}, c5 = s2.cinco || {};
const CINCO = [["Aprovação", c5.aprovacao, "assinada pelo Renato; registrada na Central do D4"], ["Autorização", c5.autorizacao, "segunda assinatura; a Central guarda publicacao_autorizada"],
  ["Início da publicação", c5.inicio, "registrado pelo D8; ainda nada no main"], ["Incorporação ao main", c5.main, "comprovada pela Central do D4 (POST /maestro/publicacao), depois da junção simulada"],
  ["Disponível no site", c5.site, "conferida pelo D8 no site do laboratório, arquivo por arquivo"]];
const LINHAS = [
  ["Item 2 · tela do D7 no servidor do D4", `aprovar e autorizar pela tela @f1644d3; Central: ${(ev["S-01"]?.decisoes || []).map((d) => `${d.motivo} ${d.estado}`).join(", ")}`],
  ["Item 3 · comprovação depois da junção simulada", `${s2.comprovacao?.estado ?? "?"} (HTTP ${s2.comprovacao?.st ?? "?"}); squash: ${ev["S-03"]?.comprovacao?.erro ?? "?"}`],
  ["Item 4 · cinco passos", (s2.passos || []).map((p) => `${p.passo}: D8 ${p.d8} / Central ${p.central}`).join(" · ")],
  ["Item 5 · Novo ajuste e Desistir", "ocultos (sem o parâmetro \"depois\"); o endereço #aprovada não assina nada"],
  ["Item 6 · expiração", `${ev["S-04"]?.tela ?? "?"}; no servidor: ${ev["S-04"]?.servidor ?? "?"}`],
  ["Item 6 · interrupção e recuperação", `reenvio ${JSON.stringify(ev["S-05"]?.reenvio ?? [])}; queda no meio da publicação → ${ev["S-05"]?.estado ?? "?"}, ${ev["S-05"]?.juncoes ?? "?"} junção`],
  ["Item 6 · versão nova", ev["S-06"]?.central ?? "?"],
  ["Item 6 · histórico", (ev["S-07"]?.historico || []).join(" → ")],
];
const resumo = `Testes S-01..S-08: ${r.testes} · contraprova: ${r.contraprova} · suíte do D3: ${r.suite.OK ?? "?"} OK, ${r.suite.FALHA ?? 0} FALHA, ${r.suite.SEM_PROVA ?? 0} SEM PROVA`;
writeFileSync(join(P, "demonstracao-assinatura.md"), `# Assinatura do Maestro no Galaxy: tela do D7 @f1644d3 + servidor do D4 @f977c0e (laboratório)

Piloto oficial: botão Consultar #6B7280 → #1D4ED8, 40 → 48 px. Dados fictícios; passkey de laboratório; junção e site simulados (git local).

${resumo}

## Os cinco passos (S-02)

| Passo | Quando | Quem registra |
|---|---|---|
${CINCO.map(([a, t, q]) => `| ${a} | ${hora(t)} | ${q} |`).join("\n")}

## Telas (1205×753, como o D7 mede o Tab S9)

${TELAS.map(([f, t]) => `- ${t}\n  ![${f}](telas/${f}.png)`).join("\n")}

## Evidências por item

| Item | Evidência |
|---|---|
${LINHAS.map(([a, b]) => `| ${a} | ${String(b).replace(/\|/g, "/")} |`).join("\n")}
`);
const img = (f) => (existsSync(join(P, "telas", f + ".png")) ? `data:image/png;base64,${readFileSync(join(P, "telas", f + ".png")).toString("base64")}` : "");
writeFileSync(join(P, "demonstracao-assinatura.html"), `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>D8 · Assinatura do Maestro no Galaxy</title><style>
body{font:16px/1.5 system-ui,Roboto,sans-serif;margin:0;background:#eef2f8;color:#1b2330}main{max-width:1240px;margin:auto;padding:20px}h1{font-size:24px;margin:.2em 0}h2{font-size:19px;margin:28px 0 10px}
.n{color:#4b5565;font-size:14px}.res{background:#0b2a6b;color:#fff;border-radius:12px;padding:12px 16px;font-weight:600}
table{border-collapse:collapse;width:100%;background:#fff;border-radius:12px;overflow:hidden}td,th{border-bottom:1px solid #dde3ec;padding:10px;text-align:left;vertical-align:top}th{background:#e3e9f3}
.passos{display:grid;grid-template-columns:repeat(5,1fr);gap:8px}.p{background:#fff;border-radius:12px;padding:12px;border-top:5px solid #15803d}.p b{display:block}.p time{font-size:20px;font-weight:700;color:#0b2a6b}.p small{color:#4b5565}
@media (max-width:900px){.passos{grid-template-columns:1fr 1fr}}figure{background:#fff;border-radius:12px;margin:14px 0;padding:12px}figure img{width:100%;border:1px solid #dde3ec;border-radius:8px}figcaption{margin-bottom:8px}
</style></head><body><main>
<h1>Assinatura do Maestro no Galaxy Tab S9</h1>
<p class="n">Tela do D7 @f1644d3 ligada ao servidor do D4 @f977c0e pelo D8, em laboratório. Piloto oficial: botão Consultar #6B7280 → #1D4ED8, altura 40 → 48 px. Dados fictícios, passkey de laboratório, junção ao main e site simulados num git local. Nada foi publicado de verdade.</p>
<p class="res">${esc(resumo)}</p>
<h2>Os cinco passos, separados</h2><div class="passos">${CINCO.map(([a, t, q]) => `<div class="p"><b>${esc(a)}</b><time>${esc(hora(t))}</time><br><small>${esc(q)}</small></div>`).join("")}</div>
<h2>Telas</h2>${TELAS.map(([f, t]) => `<figure><figcaption>${esc(t)}</figcaption><img alt="${f}" src="${img(f)}"></figure>`).join("")}
<h2>Evidências por item</h2><table><tr><th>Item</th><th>Evidência</th></tr>${LINHAS.map(([a, b]) => `<tr><td>${esc(a)}</td><td>${esc(b)}</td></tr>`).join("")}</table>
</main></body></html>`);
console.log("demonstração:", join(P, "demonstracao-assinatura.html"), r);
