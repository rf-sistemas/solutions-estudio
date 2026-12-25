// D7 · escreve o texto da JANELA/2 de cada etapa e confere com o leitor da própria custódia. Não assina, não abre janela, não fala com banco.
// Uso: node janela-texto.mjs <ordens-core.mjs com D4 a D8> <etapa|todas> <TSK-...,TSK-...> [etapas.json] [decisao.json] [--saldo=situacao.json]
// --saldo: a saída de pts_hml.d7_situacao(). O teto conta as últimas 24 horas CORRIDAS e não zera na janela nova; pedir mais que o saldo de UM agente faz a
// Central recusar a janela inteira. Com o saldo, cada um pede no máximo o que resta, e quem está sem saldo fica de fora. Sem ele, o texto é só modelo.
import fs from "node:fs"; import path from "node:path"; import { fileURLToPath, pathToFileURL } from "node:url";
const args = process.argv.slice(2), fs_ = args.find((x) => x.startsWith("--saldo="))?.slice(8), [core, etapa, escopo, arqE, arqD] = args.filter((x) => !x.startsWith("--")), AQUI = path.dirname(fileURLToPath(import.meta.url)), le = (f) => JSON.parse(fs.readFileSync(f, "utf8"));
const { lerJanela } = await import(pathToFileURL(path.resolve(core)).href), E = le(arqE ?? path.join(AQUI, "etapas.json")), D = le(arqD ?? path.join(AQUI, "../cadastro/decisao-proposta.json"));
const saldos = fs_ ? le(fs_).saldos : null; if (fs_ && (!saldos || typeof saldos !== "object")) throw new Error("arquivo de saldo sem o campo saldos");
const pol = { ...D.agentes, ...E.politica }, nomes = etapa === "todas" ? Object.keys(E.etapas) : [etapa];
for (const n of nomes) {
  const x = E.etapas[n]; if (!x) throw new Error(`etapa desconhecida: ${n}`); const ags = Object.entries(x.agentes);
  if (ags.length > x.maximo_simultaneo) throw new Error(`${n}: ${ags.length} agentes, acima do máximo de ${x.maximo_simultaneo}`);
  for (const [a, q] of ags) { if (E.fora[a]) throw new Error(`${n}: ${a} ${E.fora[a]}`); if (!pol[a]) throw new Error(`${n}: ${a} sem limite definido`); if (q > pol[a].max_janela) throw new Error(`${n}: ${a} pede ${q}, acima de ${pol[a].max_janela} por janela`); }
  const notas = [], pede = saldos ? ags.flatMap(([a, q]) => { const s = saldos[a]?.saldo_24h; if (!Number.isInteger(s)) throw new Error(`${n}: sem saldo lido de ${a}`);
    if (s < q) notas.push(`${a}: ${s > 0 ? `pede ${s} em vez de ${q}` : "fica de fora"}, saldo das últimas 24 h${saldos[a].proximo_libera_em ? `; libera mais a partir de ${new Date(saldos[a].proximo_libera_em).toLocaleString("pt-BR", { timeZone: "America/Bahia" })} (Bahia)` : ""}`); return s > 0 ? [[a, Math.min(q, s)]] : []; }) : ags;
  if (!pede.length) throw new Error(`${n}: ninguém tem saldo agora`);
  const texto = `JANELA/2 ${pede.map(([a, q]) => `${a}=${q}`).join(" ")} | teto24 ${pede.map(([a]) => `${a}=${pol[a].teto_24h}`).join(" ")} | escopo ${escopo}`;
  const t = Date.now(), i = (d) => new Date(d).toISOString().replace(/\.\d+Z/, "Z"), r = lerJanela({ emitida_em: i(t), expira_em: i(t + x.horas * 36e5), texto });
  if (!r.ok) throw new Error(`${n}: ${r.motivo}`);
  console.log(`${n} · ${x.horas} h · até ${pede.length} ao mesmo tempo · ${pede.reduce((s, [, q]) => s + q, 0)} acionamentos · exige: ${x.exige}\n${saldos ? "" : "MODELO, sem saldo lido: não assinar\n"}${notas.map((m) => m + "\n").join("")}${texto}`);
}
