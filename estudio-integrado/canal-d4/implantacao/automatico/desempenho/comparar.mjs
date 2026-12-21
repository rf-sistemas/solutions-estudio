#!/usr/bin/env node
// D8 · desempenho Renato ↔ Joana — comparação ANTES × DEPOIS da melhoria do D1 (mínimo, média, máximo por etapa e meta de 15 s).
// Entrada: saídas de tempos-etapas.sql (JSON puro ou o texto do conector Supabase). Sem rede e sem dependências.
// Uso: node comparar.mjs --antes antes.json [--depois depois.json] [--meta 15] [--saida COMPARACAO.md]
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { lerLinhas } from "../relatorio.mjs";

export const ETAPAS = [
  ["e1_agenda_s", "E1 espera da agenda (mensagem → evento criado)"],
  ["e2_despacho_s", "E2 despacho (evento criado → ChatGPT aceitou)"],
  ["e3_chatgpt_acordar_s", "E3 ChatGPT acordar (entregue → 1ª ferramenta)"],
  ["e4_leitura_contexto_s", "E4 leitura e contexto"],
  ["e5_analise_redacao_s", "E5 análise e redação (contexto → resposta gravada)"],
  ["total_s", "TOTAL mensagem → resposta na conversa"],
  ["e6_confirmacao_s", "E6 confirmação (fora do caminho visível)"],
];
const num = (x) => (x === null || x === undefined || x === "" ? null : Number(x));
export function estatistica(linhas, k) {
  const a = linhas.map((l) => num(l[k])).filter((x) => x !== null && Number.isFinite(x));
  if (!a.length) return { n: 0, min: null, media: null, max: null };
  return { n: a.length, min: Math.min(...a), media: a.reduce((s, x) => s + x, 0) / a.length, max: Math.max(...a) };
}
const f = (x) => (x === null ? "—" : x.toFixed(1).replace(".", ","));
const d = (a, b) => (a === null || b === null ? "—" : (b - a >= 0 ? "+" : "−") + Math.abs(b - a).toFixed(1).replace(".", ","));

/** gargalo = a etapa do caminho visível (E1–E5) com a maior média */
export function gargalos(linhas) {
  return ETAPAS.slice(0, 5).map(([k, n]) => ({ k, n, media: estatistica(linhas, k).media })).filter((x) => x.media !== null)
    .sort((a, b) => b.media - a.media);
}

export function comparar({ antes, depois = null, meta = 15 }) {
  const dentro = (ls) => ls.filter((l) => num(l.total_s) !== null && num(l.total_s) <= meta).length;
  const L = ["# Desempenho Renato ↔ Joana · antes × depois da melhoria do D1", "",
    `Meta: resposta na conversa em até **${meta} s** depois da mensagem gravada (t0 → t4). A tela ainda soma o intervalo de atualização dela.`, ""];
  const cab = depois ? "| etapa | antes mín. | antes média | antes máx. | depois mín. | depois média | depois máx. | Δ média |" : "| etapa | n | mín. | média | máx. |";
  L.push(cab, depois ? "|---|---|---|---|---|---|---|---|" : "|---|---|---|---|---|");
  for (const [k, n] of ETAPAS) {
    const a = estatistica(antes, k);
    if (!depois) { L.push(`| ${n} | ${a.n} | ${f(a.min)} | ${f(a.media)} | ${f(a.max)} |`); continue; }
    const b = estatistica(depois, k);
    L.push(`| ${n} | ${f(a.min)} | ${f(a.media)} | ${f(a.max)} | ${f(b.min)} | ${f(b.media)} | ${f(b.max)} | ${d(a.media, b.media)} |`);
  }
  L.push("", "Tempos em segundos.", "");
  L.push(`Dentro da meta: antes ${dentro(antes)}/${antes.length}` + (depois ? ` · depois ${dentro(depois)}/${depois.length}` : ""), "");
  for (const [rot, ls] of depois ? [["antes", antes], ["depois", depois]] : [["antes", antes]]) {
    const g = gargalos(ls);
    if (g.length) L.push(`Gargalos (${rot}), pela média: ` + g.map((x) => `${x.n.split(" ")[0]} ${f(x.media)} s`).join(" > "), "");
  }
  return { texto: L.join("\n") + "\n", dentroAntes: dentro(antes), dentroDepois: depois ? dentro(depois) : null };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const arg = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : null; };
  if (!arg("--antes")) { console.error("uso: node comparar.mjs --antes a.json [--depois d.json] [--meta 15] [--saida arquivo.md]"); process.exit(2); }
  const ler = (p) => lerLinhas(readFileSync(p, "utf8")), sha = (p) => createHash("sha256").update(readFileSync(p)).digest("hex");
  const r = comparar({ antes: ler(arg("--antes")), depois: arg("--depois") ? ler(arg("--depois")) : null, meta: Number(arg("--meta") || 15) });
  const origem = ["", "Origem:", `- antes: ${arg("--antes")} (sha256 ${sha(arg("--antes"))})`].concat(arg("--depois") ? [`- depois: ${arg("--depois")} (sha256 ${sha(arg("--depois"))})`] : []).join("\n") + "\n";
  if (arg("--saida")) writeFileSync(arg("--saida"), r.texto + origem); else process.stdout.write(r.texto + origem);
}
