// Simulação do Maestro com os 8 desenvolvedores (D1, 21/12/2026). Uso: node simulacao.mjs <dir com registro-agentes/ do D7 da249c4> [saida.md]
// Carrega cada peça do seu dono, sem cópia: Registro (D7) pelo diretório dado; fila e coordenação (D4) do próprio repositório.
import fs from "node:fs"; import path from "node:path"; import { pathToFileURL } from "node:url";
import { distribuir } from "./distribuicao.mjs";
import { classificarFila, conferirDuplicidade } from "../../../autonomia-d4/fila/classificar.mjs";
import { lerEntrega } from "../../../autonomia-d4/coordenacao/proximo-passo.mjs";
import { DESENVOLVEDORES, ESPECIALIDADES, DEMANDAS, PAINEL_R1, JANELA_TODOS, simulado, H, ord } from "./cenarios.mjs";
const REG = process.argv[2]; const { avaliarAcionamento } = await import(pathToFileURL(path.join(REG, "registro-agentes/registro-core.mjs")).href);
const dep = { avaliarAcionamento, classificarFila, conferirDuplicidade, lerEntrega };
const reais = fs.readdirSync(path.join(REG, "registro-agentes/agentes")).map((f) => JSON.parse(fs.readFileSync(path.join(REG, "registro-agentes/agentes", f), "utf8")));
const linhas = []; const L = (s = "") => linhas.push(s);
function relatorio(titulo, r) {
  L(`### ${titulo}`); L(); L("| Dev | Estado | Motivo |"); L("|---|---|---|");
  for (const a of r.agentes) L(`| ${a.apelido} | ${a.estado} | ${a.motivos.join("; ")} |`);
  L(); if (r.andamento.length) { L("**Andamento recebido:**"); L(); for (const x of r.andamento) L(`- ${x.demanda}: ${x.situacao}${x.por ? " por " + x.por : ""}${x.entrega ? " — " + x.entrega : ""}${x.motivo ? " — " + x.motivo : ""}`); L(); }
  L("**Sugestões (a Joana emite; nada é acionado aqui):**"); L(); L("| Dev | Demanda | Tipo | Por quê |"); L("|---|---|---|---|");
  for (const s of r.sugestoes) L(`| ${s.apelido} | ${s.demanda} — ${s.titulo} | ${s.tipo} | ${s.motivo.join("; ")} |`);
  if (!r.sugestoes.length) L("| — | — | — | nenhuma |");
  L(); if (r.aguardando.length) { L("**Aguardando (não duplicar / respeitar andamento / dependência):**"); L(); for (const x of r.aguardando) L(`- ${x.demanda}: ${x.motivo}`); L(); }
  if (r.impedimentos.length) { L("**Impedimentos → Joana:**"); L(); for (const x of r.impedimentos) L(`- [${x.tipo}] ${x.quem ? x.quem + ": " : ""}${x.demanda ? x.demanda + " — " : ""}${x.motivo}`); L(); }
  if (r.livres_sem_atividade.length) { L("**Livres sem atividade:**"); L(); for (const x of r.livres_sem_atividade) L(`- ${x.apelido}: ${x.motivo}`); L(); }
}
const resultado = {};
// ---------- A: Registro REAL de hoje ----------
const rtA = { desenvolvedores: DESENVOLVEDORES, especialidades: ESPECIALIDADES, registro: reais, painel: PAINEL_R1, janela: JANELA_TODOS, demandas: DEMANDAS, lido_em: H(7) };
L("# Simulação do Maestro — distribuição entre D1–D8"); L(); L("Dados fictícios de tarefas e ordens. Nada foi acionado, emitido ou gravado."); L();
L("## Cenário A — Registro de Agentes REAL (D7 `da249c4`), janela aberta para todos"); L();
resultado.A = distribuir(rtA, dep, new Date(H(7))); relatorio("Rodada única", resultado.A);
// ---------- B: Registro completo (D2–D8 simulados) em 3 rodadas ----------
const regB = [reais.find((a) => a.id === "dev1-claude"),
  simulado("desenvolvedor-2", "D2", "executor", ["executar", "informar", "parar"]), simulado("desenvolvedor-3", "D3", "auditor", ["auditar", "informar", "parar"]),
  simulado("desenvolvedor-4", "D4", "executor", ["executar", "informar", "parar"]), simulado("desenvolvedor-5", "D5", "revisor", ["auditar", "revisar", "informar", "parar"]),
  simulado("desenvolvedor-6", "D6", "executor", ["executar", "informar", "parar"]), simulado("desenvolvedor-7", "D7", "executor", ["executar", "informar", "parar"]),
  simulado("desenvolvedor-8", "D8", "executor", ["executar", "informar", "parar"])];
const janelaB = { ...JANELA_TODOS, "desenvolvedor-3": false };   // D3 fora da JANELA/2 nesta simulação (como no HML: canal inativo)
L("## Cenário B — Registro completo (D2–D8 SIMULADOS como ativos), 3 rodadas"); L(); L("D3 fica fora da JANELA/2 (no HML o canal dele está inativo). D2 já trabalha na DM-02. D8 tem uma ordem impedida antiga."); L();
const r1 = distribuir({ desenvolvedores: DESENVOLVEDORES, especialidades: ESPECIALIDADES, registro: regB, painel: PAINEL_R1, janela: janelaB, demandas: DEMANDAS , lido_em: H(7)}, dep, new Date(H(7)));
relatorio("Rodada 1 (07:00 UTC)", r1);
// Joana emite as sugestões da rodada 1 → viram ordens vivas; D1 e D4 entregam; D7 conclui sem a linha ENTREGA
let n = 10; const emitidas = r1.sugestoes.map((s) => ord(++n, s.agente, s.ordem_proposta.tarefa, s.tipo, s.ordem_proposta.texto.match(/finalidade: ([^\]]+)/)[1], "em_execucao", 7, { atividade: [{ fase: "recebida", em: H(7) }] }));
const conc = (para, tarefa, detalhe) => { const o = emitidas.find((x) => x.para === para && x.tarefa === tarefa); o.estado = "concluida"; o.atividade.push({ fase: "conclusao", em: H(8) }); return { ordem: o.codigo, para, tarefa, finalidade: "execucao", detalhe }; };
const sha = (c) => c.repeat(40).slice(0, 40);
const conclusoes2 = [conc("dev1-claude", "TSK-20261221-SIM001", "pronto\nENTREGA: repo=rf-sistemas/solutions-estudio ramo=claude/d1-mcp-v18 commit=" + sha("a")),
  conc("desenvolvedor-4", "TSK-20261221-SIM003", "pronto\nENTREGA: repo=rf-sistemas/solutions-estudio ramo=claude/d4-v51 commit=" + sha("b")),
  conc("desenvolvedor-7", "TSK-20261221-SIM005", "terminei, sem link")];
const painel2 = { ordens: [...PAINEL_R1.ordens, ...emitidas] };
const r2 = distribuir({ desenvolvedores: DESENVOLVEDORES, especialidades: ESPECIALIDADES, registro: regB, painel: painel2, janela: janelaB, estado: r1.estado, demandas: [], conclusoes: conclusoes2 , lido_em: H(9)}, dep, new Date(H(9)));
relatorio("Rodada 2 (09:00 UTC) — entregas de D1 e D4; D7 conclui sem ENTREGA", r2);
// rodada 3: emitidas as sugestões da rodada 2; D2 termina a DM-02; D3 volta à janela
const emitidas3 = r2.sugestoes.map((s) => ord(++n, s.agente, s.ordem_proposta.tarefa, s.tipo, s.ordem_proposta.texto.match(/finalidade: ([^\]]+)/)[1], "em_execucao", 9, { atividade: [{ fase: "recebida", em: H(9) }] }));
const p3 = { ordens: [...painel2.ordens.map((o) => o.id === 1 ? { ...o, estado: "concluida", atividade: [...o.atividade, { fase: "conclusao", em: H(10) }] } : o), ...emitidas3] };
// DS-A5: o estado sai da rodada anterior (r1.estado → r2, r2.estado → r3); só demandas novas entram em rt.demandas
const r3 = distribuir({ desenvolvedores: DESENVOLVEDORES, especialidades: ESPECIALIDADES, registro: regB, painel: p3, janela: { ...janelaB, "desenvolvedor-3": true }, estado: r2.estado, demandas: [],
  conclusoes: [{ ordem: PAINEL_R1.ordens.find((o) => o.id === 1).codigo, para: "desenvolvedor-2", tarefa: "TSK-20261221-SIM002", finalidade: "execucao", detalhe: "ENTREGA: repo=rf-sistemas/ia-propria-solutions ramo=claude/d2-m7 commit=" + sha("c") }] , lido_em: H(11)}, dep, new Date(H(11)));
relatorio("Rodada 3 (11:00 UTC) — D2 entrega a DM-02; D3 volta à janela", r3);
Object.assign(resultado, { B1: r1, B2: r2, B3: r3 });
const saida = process.argv[3]; if (saida) { fs.writeFileSync(saida, linhas.join("\n") + "\n"); fs.writeFileSync(saida.replace(/\.md$/, ".json"), JSON.stringify(resultado, null, 1)); }
else console.log(linhas.join("\n"));
export { resultado };
