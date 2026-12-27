// ORD-20261227-7N61AYDE · classificação (339, 373, 520) e motivo do limite, sobre a função joana-integral-tst EM USO (Edge v23: v24 + entrega única).
// node encaixar.mjs <pasta da função em uso> <pasta nova>. LABORATÓRIO: só gera arquivos; não implanta.
// A base tem de ser a função em uso, arquivo por arquivo (base-hml-v23.SHA256SUMS). Cada troca casa o número exato de vezes; senão PARA sem gravar.
import fs from "node:fs"; import path from "node:path"; import crypto from "node:crypto";
const [de, para] = process.argv.slice(2); if (!de || !para) { console.error("uso: node encaixar.mjs <de> <para>"); process.exit(2); }
const h = (f) => crypto.createHash("sha256").update(fs.readFileSync(f)).digest("hex");
const base = Object.fromEntries(fs.readFileSync(path.join(import.meta.dirname, "base-hml-v23.SHA256SUMS"), "utf8").trim().split("\n").map((l) => l.split(/\s+/).reverse()));
const tem = fs.readdirSync(de).filter((f) => fs.statSync(path.join(de, f)).isFile());
const fora = [...new Set([...tem, ...Object.keys(base)])].filter((f) => !tem.includes(f) || base[f] !== h(path.join(de, f)));
if (fora.length) { console.error("PARAR: a função não é a Edge v23 conferida; diferem: " + fora.join(", ")); process.exit(1); }
if (path.resolve(de) === path.resolve(para)) { console.error("PARAR: a saída não pode ser a pasta de origem"); process.exit(2); }
const T = {
  "intencao.mjs": [
    ['import { vetoDe } from "./veto.mjs";', 'import { vetoDe } from "./veto.mjs"; import { neutro, AUDITA_SO } from "./neutro.mjs";   // 7N61AYDE: descrição do trabalho e limite de segurança não são condição', 1],
    ["  if (CONDICAO.test(n)) return false;   // r9 I-1", "  if (CONDICAO.test(neutro(n))) return false;   // r9 I-1 (7N61AYDE: depois de tirar o que só descreve o trabalho, como _enc_condicao)", 1],
    ["(!CONTRADIZ.test(corpo) || !!limitado)", '(!CONTRADIZ.test(corpo.replace(AUDITA_SO, " ")) || !!limitado)', 1],
    ["  if (!CONDICAO.test(normEnc(texto))) return null;\n  const T = String(texto).normalize(\"NFC\"), partes = T.split(/(?<=[.!?;:\\n])\\s+|(?<=,)\\s+/), p = partes.find((x, k) => CONDICAO.test(normEnc((k ? \", \" : \"\") + x))) ?? T;",
     "  if (!CONDICAO.test(neutro(normEnc(texto)))) return null;\n  const T = String(texto).normalize(\"NFC\"), partes = T.split(/(?<=[.!?;:\\n])\\s+|(?<=,)\\s+/), ve = (a, b) => CONDICAO.test(neutro(normEnc((a ? \", \" : \"\") + partes.slice(Math.max(0, a), b + 1).join(\" \"))));\n  const p = partes.find((x, k) => ve(k, k) && ve(k - 1, k) && ve(k, k + 1)) ?? T;   // 7N61AYDE: o trecho citado é o que condiciona também junto dos vizinhos",
     1],
  ],
  "encaminhar.mjs": [
    ['return { recusa: { codigo: r?.codigo || "recusado", motivo: r?.erro || "recusado" } };',
     'const uso = r?.codigo === "limite_dia" && /^limite de (\\d+) encaminhamentos em 24 h atingido$/.exec(String(r?.erro || ""));   // 7N61AYDE: o número do banco é o USO, não o teto\n    return { recusa: { codigo: r?.codigo || "recusado", motivo: uso ? `o teto diário de encaminhamentos da Joana nativa foi atingido (${uso[1]} usados nas últimas 24 h${Number.isFinite(Number(r?.teto)) ? `, teto ${Number(r.teto)}` : ""})` : r?.erro || "recusado" } };',
     1],
  ],
  "nucleo.mjs": [['+entrega-unica1";', '+entrega-unica1+classif1";', 1]],
};
const novo = {}; for (const [f, l] of Object.entries(T)) { let s = fs.readFileSync(path.join(de, f), "utf8");
  for (const [a, b, n] of l) { const k = s.split(a).length - 1; if (k !== n) { console.error(`PARAR: ${f}: "${a.slice(0, 70)}" casou ${k}, esperado ${n}`); process.exit(1); } s = s.split(a).join(b); } novo[f] = s; }
fs.mkdirSync(para, { recursive: true }); for (const f of tem) fs.copyFileSync(path.join(de, f), path.join(para, f));
for (const [f, s] of Object.entries(novo)) fs.writeFileSync(path.join(para, f), s);
fs.copyFileSync(path.join(import.meta.dirname, "neutro.mjs"), path.join(para, "neutro.mjs")); console.log("encaixado em " + para);
