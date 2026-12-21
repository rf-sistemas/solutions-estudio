// Relatório da conciliação das conclusões antigas (D1, 21/12/2026). Uso:
//   node conciliacao-relatorio.mjs <leitura-hml.json> <evidencias-git.json> <escopo.json> <saida.md>   (gera também <saida>.json)
import fs from "node:fs";
import { conciliar } from "./conciliacao.mjs";
import { conferirConclusao } from "./entrega.mjs";
import { lerEntrega } from "../../../autonomia-d4/coordenacao/proximo-passo.mjs";
const [LEIT, EVID, ESC, SAI] = process.argv.slice(2);
const L = JSON.parse(fs.readFileSync(LEIT, "utf8")), ev = JSON.parse(fs.readFileSync(EVID, "utf8")), escopo = JSON.parse(fs.readFileSync(ESC, "utf8"));
const c = conciliar(L.rpc["pts_central:painel{dias:14}"], ev, { lerEntrega, conferirConclusao }, { escopo });
const md = ["# Conciliação das conclusões antigas sem a linha ENTREGA", "",
  `Painel lido em ${L.lido_em.painel_janela} (somente leitura). Evidência do git lida em ${ev.lido_em} (ls-remote + objetos), sha256 \`${ev.sha256}\`.`,
  "O histórico do banco não foi alterado. Cada linha abaixo é **proposta**: só vale depois do aceite da Joana ou do Renato, e o Maestro a usa numa visão em memória.", "",
  `Resultado: ${Object.entries(c.resumo).map(([k, v]) => `${v} ${k}`).join(", ")} de ${c.total}.`, "",
  "| Ordem | Tarefa | Situação | Ramo | Commit | Verificações |", "|---|---|---|---|---|---|"];
for (const i of c.itens) md.push(`| ${i.codigo} | ${i.tarefa} | ${i.situacao} | ${i.entrega?.ramo ?? "—"} | ${i.entrega?.commit?.slice(0, 12) ?? "—"} | ${i.verificacoes.map((v) => v.id + (v.ok ? " ok" : " FALHOU")).join(", ")} |`);
md.push("", "## Linhas propostas (para aceite)", "", "```", ...c.itens.filter((i) => i.proposta).map((i) => i.proposta), "```", "",
  "Autoria: o git mostra \"Claude\"/\"dev1-rotina\" em todos os commits, o que não distingue D1 de D3. A prova de autoria continua sendo a V-6 do D4 (porta de autoria) no momento de encaminhar ao D3.", "");
fs.writeFileSync(SAI, md.join("\n")); fs.writeFileSync(SAI.replace(/\.md$/, ".json"), JSON.stringify(c, null, 1)); console.log(c.resumo);
