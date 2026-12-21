// maestro_sugestoes sobre o retrato REAL do HML (D1, 21/12/2026). Só lê arquivos: o retrato já foi lido em transação somente leitura.
// Uso: node simulacao-real.mjs <dir com registro-agentes/ do D7 da249c4> <leitura-hml.json do solutions-tests> [saida.md]
import fs from "node:fs"; import path from "node:path"; import { pathToFileURL } from "node:url";
import { maestroSugestoes, ESTADOS } from "./sugestoes.mjs";
import { distribuir } from "../distribuicao/distribuicao.mjs";
import { DESENVOLVEDORES, ESPECIALIDADES } from "../distribuicao/cenarios.mjs";
import { classificarFila, conferirDuplicidade } from "../../../autonomia-d4/fila/classificar.mjs";
import { lerEntrega } from "../../../autonomia-d4/coordenacao/proximo-passo.mjs";

const AQUI = path.dirname(new URL(import.meta.url).pathname);
// o retrato do HML NÃO fica neste repositório (público): está no solutions-tests (privado). Passe o caminho por argumento ou LEITURA=.
const [REG = process.env.REGISTRO, LEIT = process.env.LEITURA, SAIDA] = process.argv.slice(2);
const { avaliarAcionamento } = await import(pathToFileURL(path.join(REG, "registro-agentes/registro-core.mjs")).href);
const dirA = path.join(REG, "registro-agentes/agentes");
const registro = fs.readdirSync(dirA).sort().map((f) => JSON.parse(fs.readFileSync(path.join(dirA, f), "utf8")));
const L = JSON.parse(fs.readFileSync(LEIT, "utf8")), R = L.rpc;
export const fontesReais = {
  painel: R["pts_central:painel{dias:14}"], janela: R["pts_central_janela:situacao"], tarefas: R["pts_hml_joana:listar"], decisoes: R["pts_hml_joana:decisoes"],
  registro, lido_em: { painel: L.lido_em.painel_janela, janela: L.lido_em.painel_janela, tarefas: L.lido_em.tarefas_decisoes, decisoes: L.lido_em.tarefas_decisoes },
  desenvolvedores: DESENVOLVEDORES, especialidades: ESPECIALIDADES, demandas: [],
};
export const dep = { avaliarAcionamento, classificarFila, conferirDuplicidade, lerEntrega, distribuir };
const agora = new Date(Math.max(Date.parse(L.lido_em.painel_janela), Date.parse(L.lido_em.tarefas_decisoes)));
export const resultado = maestroSugestoes(fontesReais, dep, agora, { textoLivre: true });   // evidência privada; a ferramenta MCP usa projeção fechada
export const resultadoFerramenta = maestroSugestoes(fontesReais, dep, agora);

if (SAIDA) {
  const r = resultado, md = [];
  md.push(`# maestro_sugestoes · retrato real do HML (${agora.toISOString()})`, "",
    "Só leitura. Fontes lidas em transação `transaction_read_only=on`: `pts_central('painel')` (14 dias), `pts_central_janela('situacao')`,",
    "`pts_hml_joana('listar')` e `pts_hml_joana('decisoes')`. Registro de Agentes: D7 `da249c4`. Nada foi emitido, acionado ou alterado.", "",
    "## Resumo", "", "| Estado | Agentes |", "|---|---|");
  for (const k of Object.keys(ESTADOS)) md.push(`| ${ESTADOS[k]} | ${r.agentes.filter((a) => a.estado === k).map((a) => a.dev).join(", ") || "—"} |`);
  md.push("", "## Por agente", "", "| Dev | Estado | Por quê |", "|---|---|---|");
  for (const a of r.agentes) md.push(`| ${a.dev} | ${a.rotulo} | ${a.motivo.replace(/\|/g, "/")} |`);
  for (const a of r.agentes) {
    md.push("", `### ${a.dev} — ${a.rotulo}`, "", "**Fatos (fonte):**", "");
    for (const x of a.sinais) md.push(`- [${x.fonte}] ${x.fato}`);
    md.push("", "**Próximas ações:**", "");
    for (const x of a.proximas_acoes) md.push(`- **${x.quem}**: ${x.acao} — _${String(x.porque).slice(0, 220)}_`);
    if (!a.proximas_acoes.length) md.push("- nenhuma");
  }
  md.push("", "## Sugestões de atividade", "", r.sugestoes.length ? r.sugestoes.map((s) => `- ${s.apelido}: ${s.demanda} — ${s.motivo.join("; ")}`).join("\n")
    : "Nenhuma: nenhum agente tem prova positiva de disponibilidade agora. O Maestro não sugere trabalho a quem não pode ser acionado.", "",
    "## Impedimentos para a Joana", "");
  for (const i of r.impedimentos) md.push(`- ${i.quem} (${ESTADOS[i.estado] ?? "demanda"}) → ${i.para}: ${i.motivo}`);
  md.push("", "## Observações", "", ...r.observacoes.map((x) => "- " + x), "");
  fs.writeFileSync(SAIDA, md.join("\n"));
  fs.writeFileSync(SAIDA.replace(/\.md$/, ".json"), JSON.stringify(r, null, 1));
  fs.writeFileSync(SAIDA.replace(/\.md$/, "-projecao-mcp.json"), JSON.stringify(resultadoFerramenta, null, 1));
}
