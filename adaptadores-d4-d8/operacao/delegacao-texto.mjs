// D7 · escreve o texto da DELEGACAO-JANELA/1 de cada etapa, com os limites aprovados, e o monta com o código do próprio D4. Não assina, não registra, não fala com banco.
// Com as janelas delegadas, esta assinatura única por etapa substitui a JANELA/2 diária. A tela do Renato monta o mesmo texto; aqui é a referência para conferir os números.
// Uso: node delegacao-texto.mjs <janelas-delegadas-d4/cliente/delegacao.mjs> <etapa|todas> [horas por janela, padrão 12] [etapas.json] [decisao.json]
import fs from "node:fs"; import path from "node:path"; import { fileURLToPath, pathToFileURL } from "node:url";
const [modulo, etapa, horas = "12", arqE, arqD] = process.argv.slice(2), AQUI = path.dirname(fileURLToPath(import.meta.url)), le = (f) => JSON.parse(fs.readFileSync(f, "utf8"));
const { montarTexto, resumo } = await import(pathToFileURL(path.resolve(modulo)).href), E = le(arqE ?? path.join(AQUI, "etapas.json")), pol = { ...le(arqD ?? path.join(AQUI, "../cadastro/decisao-proposta.json")).agentes, ...E.politica };
for (const n of etapa === "todas" ? Object.keys(E.etapas) : [etapa]) {
  const x = E.etapas[n]; if (!x) throw new Error(`etapa desconhecida: ${n}`); const agentes = {};
  for (const [a, q] of Object.entries(x.agentes)) { if (E.fora[a]) throw new Error(`${n}: ${a} ${E.fora[a]}`); if (!pol[a]) throw new Error(`${n}: ${a} sem limite definido`); if (q > pol[a].max_janela) throw new Error(`${n}: ${a} pede ${q}, acima de ${pol[a].max_janela} por janela`);
    agentes[a] = { janela: q, dia: pol[a].teto_24h, horas: Math.min(Number(horas), x.horas) }; }
  console.log(`${n} · até ${Object.keys(agentes).length} ao mesmo tempo · exige: ${x.exige}\n${resumo({ agentes }).map((l) => "  " + l).join("\n")}\n${montarTexto({ agentes })}`);
}
