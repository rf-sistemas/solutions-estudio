#!/usr/bin/env node
// D8 · indicadores M1–M4 da comunicação Renato ↔ Joana e comparação ANTES × DEPOIS (alterações do D1 e do D4). Sem rede, sem dependências.
// Entradas (JSON puro ou o texto do conector Supabase):
//   --banco  saída de indicadores.sql (M1, M2, M3 e as contagens)
//   --logs   saída de logs-indicadores.sql (GET da tela em estudio-joana e POST do mcp-estudio/mcp-eventos-prova) → M4, tela e MCP
// Uso: node indicadores.mjs --banco b.json --logs l.json [--depois-banco b2.json --depois-logs l2.json] [--saida INDICADORES.md]
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { lerLinhas } from "../relatorio.mjs";

export const META_M1_S = 15, INTERVALO_TELA_S = 20;          // M1 = meta da coordenação; 20 s = INTERVALO_MS da tela (paineis/estudio-joana.js)
const ms = (t) => {   // "2026-12-21 03:58:24.118625+00" (SQL), "…T…+00:00" (jsonb) ou "2026-12-21T03:58:11.708000" (logs, UTC sem zona)
  if (!t) return null;
  let s = String(t).replace(" ", "T").replace(/(\.\d{3})\d*/, "$1").replace(/([+-]\d\d)$/, "$1:00");
  if (!/(Z|[+-]\d\d:\d\d)$/.test(s)) s += "Z";
  return Date.parse(s);
};
const s1 = (x) => (x === null || x === undefined ? null : Math.round(x * 10) / 10);
const num = (x) => (x === null || x === undefined || x === "" ? null : Number(x));

/** junta banco + logs: M4 (1ª leitura da tela da conversa depois da resposta definitiva), ritmo da tela e custo HTTP do MCP */
export function indicadores(banco, logs = []) {
  const L = logs.map((l) => ({ ...l, t: ms(l.em) })).sort((a, b) => a.t - b.t);
  return banco.map((b) => {
    const t0 = ms(b.t0), t2 = ms(b.t2), t4 = ms(b.t4d);
    const tela = L.filter((l) => l.metodo === "GET" && String(l.status) === "200" && l.url.includes("/pedidos/" + b.protocolo));
    const depois = t4 === null ? null : tela.find((l) => l.t >= t4);
    const janela = tela.filter((l) => l.t >= t0 && l.t <= (depois ? depois.t : (t4 ?? t0) + 60e3));
    const gaps = janela.slice(1).map((l, i) => (l.t - janela[i].t) / 1e3);
    const mcp = L.filter((l) => l.metodo === "POST" && /\/mcp-estudio/.test(l.url) && t2 !== null && l.t >= t2 && l.t <= (t4 ?? t2) + 2e3);
    const ferramentas = Object.values(b.chamadas_mcp || {}).reduce((s, n) => s + Number(n), 0);
    const m4 = depois ? s1((depois.t - t0) / 1e3) : null;                       // quando a resposta de fato chegou à tela, sem teto
    const achados = [...(Array.isArray(b.achados) ? b.achados : [])];
    if (t4 !== null && !depois) achados.push("TELA-SEM-LEITURA");
    else if (depois && (depois.t - t4) / 1e3 > INTERVALO_TELA_S + 5) achados.push("TELA-ATRASOU");
    if (gaps.some((g) => g > INTERVALO_TELA_S + 5)) achados.push("TELA-PAROU");
    if (janela.length && janela.every((l) => /desde=0\b/.test(l.url))) achados.push("TELA-RELE-TUDO(desde=0)");
    if (ferramentas && mcp.length / ferramentas >= 3) achados.push("MCP-4-HTTP-POR-CHAMADA");
    return { protocolo: b.protocolo, seq: b.seq, tipo: b.tipo,
      m1: num(b.m1_entrega_s), m2: num(b.m2_primeira_acao_s), m3: num(b.m3_definitiva_s), m4,
      tela_apos_resposta_s: depois && t4 !== null ? s1((depois.t - t4) / 1e3) : null,
      primeira_resposta_s: num(b.primeira_resposta_s), confirmacao_apos_definitiva_s: num(b.confirmacao_apos_definitiva_s),
      tela_leituras: janela.length, tela_maior_intervalo_s: gaps.length ? s1(Math.max(...gaps)) : null,
      mcp_http: mcp.length, mcp_ferramentas: ferramentas, mcp_http_mais_lento_ms: mcp.length ? Math.max(...mcp.map((l) => Number(l.ms))) : null,
      leituras_do_pedido: num(b.leituras_do_pedido), respostas_intermediarias: num(b.respostas_intermediarias),
      duplicidades: ["D-EVENTO", "D-CONFIRMACAO", "D-RESPOSTA-REPETIDA"].filter((c) => achados.includes(c)),
      achados };
  });
}
export function resumo(linhas, k) {
  const a = linhas.map((l) => l[k]).filter((x) => x !== null && Number.isFinite(x));
  return a.length ? { n: a.length, min: Math.min(...a), media: a.reduce((s, x) => s + x, 0) / a.length, max: Math.max(...a) } : { n: 0, min: null, media: null, max: null };
}
const f = (x) => (x === null ? "—" : (Math.round(x * 10) / 10).toFixed(1).replace(".", ","));
const dl = (a, b) => (a === null || b === null ? "—" : (b - a > 0 ? "+" : b - a < 0 ? "−" : "") + f(Math.abs(b - a)));
export const INDICADORES = [
  ["m1", "M1 entrega do evento (meta ≤ 15 s)"], ["m2", "M2 primeira ação da Joana"], ["m3", "M3 resposta definitiva"], ["m4", "M4 resposta na tela"],
  ["tela_apos_resposta_s", "tela depois da resposta (M4 − M3)"], ["confirmacao_apos_definitiva_s", "confirmação depois da definitiva"],
];

export function montar({ antes, depois = null }) {
  const L = ["# Indicadores M1–M4 · Renato ↔ Joana" + (depois ? " · antes × depois (D1 e D4)" : " · linha de base"), "",
    "M3 = resposta **definitiva** (confirmação de recebimento não conta). M4 = 1ª leitura da tela da conversa depois de M3 (logs da função estudio-joana).", ""];
  L.push(depois ? "| indicador | antes mín. | antes média | antes máx. | depois mín. | depois média | depois máx. | Δ média |" : "| indicador | n | mín. | média | máx. |",
    depois ? "|---|---|---|---|---|---|---|---|" : "|---|---|---|---|---|");
  for (const [k, n] of INDICADORES) {
    const a = resumo(antes, k);
    if (!depois) { L.push(`| ${n} | ${a.n} | ${f(a.min)} | ${f(a.media)} | ${f(a.max)} |`); continue; }
    const b = resumo(depois, k);
    L.push(`| ${n} | ${f(a.min)} | ${f(a.media)} | ${f(a.max)} | ${f(b.min)} | ${f(b.media)} | ${f(b.max)} | ${dl(a.media, b.media)} |`);
  }
  const naMeta = (ls) => `${ls.filter((l) => l.m1 !== null && l.m1 <= META_M1_S).length}/${ls.length}`;
  L.push("", "Segundos a partir da mensagem gravada (t0).", "", `M1 dentro de 15 s: antes ${naMeta(antes)}` + (depois ? ` · depois ${naMeta(depois)}` : ""), "");
  for (const [rot, ls] of depois ? [["antes", antes], ["depois", depois]] : [["antes", antes]]) {
    L.push(`## Por mensagem (${rot})`, "", "| protocolo | seq | M1 | M2 | M3 | M4 | tela: leituras / maior intervalo | MCP: HTTP / ferramentas | leituras do pedido | intermediárias | duplicidades | achados |",
      "|---|---|---|---|---|---|---|---|---|---|---|---|");
    for (const l of ls) L.push(`| ${l.protocolo} | ${l.seq} | ${f(l.m1)} | ${f(l.m2)} | ${f(l.m3)} | ${f(l.m4)} | ${l.tela_leituras} / ${f(l.tela_maior_intervalo_s)} | ${l.mcp_http} / ${l.mcp_ferramentas} | ${l.leituras_do_pedido ?? "—"} | ${l.respostas_intermediarias ?? "—"} | ${l.duplicidades.join(", ") || "nenhuma"} | ${l.achados.join(", ") || "—"} |`);
    L.push("");
  }
  return L.join("\n") + "\n";
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const arg = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : null; };
  if (!arg("--banco")) { console.error("uso: node indicadores.mjs --banco b.json [--logs l.json] [--depois-banco b2.json --depois-logs l2.json] [--saida arquivo.md]"); process.exit(2); }
  const ler = (p) => (p ? lerLinhas(readFileSync(p, "utf8")) : []), sha = (p) => createHash("sha256").update(readFileSync(p)).digest("hex");
  const antes = indicadores(ler(arg("--banco")), ler(arg("--logs")));
  const depois = arg("--depois-banco") ? indicadores(ler(arg("--depois-banco")), ler(arg("--depois-logs"))) : null;
  const origem = ["--banco", "--logs", "--depois-banco", "--depois-logs"].filter(arg).map((k) => `- ${k.slice(2)}: ${arg(k)} (sha256 ${sha(arg(k))})`);
  const texto = montar({ antes, depois }) + "Origem:\n" + origem.join("\n") + "\n";
  if (arg("--saida")) writeFileSync(arg("--saida"), texto); else process.stdout.write(texto);
}
