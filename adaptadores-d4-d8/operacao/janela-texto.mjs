// D7 · escreve o texto da JANELA/2 de cada etapa e confere com o leitor da própria custódia. Não assina, não abre janela, não fala com banco.
// Uso: node janela-texto.mjs <ordens-core.mjs com D4 a D8> <etapa|todas> <TSK-...,TSK-...> [etapas.json] [decisao.json]
import fs from "node:fs"; import path from "node:path"; import { fileURLToPath, pathToFileURL } from "node:url";
const [core, etapa, escopo, arqE, arqD] = process.argv.slice(2), AQUI = path.dirname(fileURLToPath(import.meta.url)), le = (f) => JSON.parse(fs.readFileSync(f, "utf8"));
const { lerJanela } = await import(pathToFileURL(path.resolve(core)).href), E = le(arqE ?? path.join(AQUI, "etapas.json")), D = le(arqD ?? path.join(AQUI, "../cadastro/decisao-proposta.json"));
const pol = { ...D.agentes, ...E.politica }, nomes = etapa === "todas" ? Object.keys(E.etapas) : [etapa];
for (const n of nomes) {
  const x = E.etapas[n]; if (!x) throw new Error(`etapa desconhecida: ${n}`); const ags = Object.entries(x.agentes);
  if (ags.length > x.maximo_simultaneo) throw new Error(`${n}: ${ags.length} agentes, acima do máximo de ${x.maximo_simultaneo}`);
  for (const [a, q] of ags) { if (E.fora[a]) throw new Error(`${n}: ${a} ${E.fora[a]}`); if (!pol[a]) throw new Error(`${n}: ${a} sem limite definido`); if (q > pol[a].max_janela) throw new Error(`${n}: ${a} pede ${q}, acima de ${pol[a].max_janela} por janela`); }
  const texto = `JANELA/2 ${ags.map(([a, q]) => `${a}=${q}`).join(" ")} | teto24 ${ags.map(([a]) => `${a}=${pol[a].teto_24h}`).join(" ")} | escopo ${escopo}`;
  const t = Date.now(), i = (d) => new Date(d).toISOString().replace(/\.\d+Z/, "Z"), r = lerJanela({ emitida_em: i(t), expira_em: i(t + x.horas * 36e5), texto });
  if (!r.ok) throw new Error(`${n}: ${r.motivo}`);
  console.log(`${n} · ${x.horas} h · até ${ags.length} ao mesmo tempo · ${ags.reduce((s, [, q]) => s + q, 0)} acionamentos · exige: ${x.exige}\n${texto}`);
}
