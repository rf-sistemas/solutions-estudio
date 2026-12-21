// Maestro fase 3 · demonstração do ciclo completo de uma demanda (D1, 21/12/2026). SÓ CÁLCULO, nada acionado nem gravado.
// demanda → sugestão (Maestro) → execução do D1 com ENTREGA → reconhecimento → auditoria do D3 (CORRIGIR) → correção com nova
// ENTREGA → 2ª auditoria (APROVADO, independente) → decisão do Renato → demanda ENCERRADA.
// Commits das entregas são REAIS (rf-sistemas/solutions-estudio: 31e9626 = fase 1, e22bd68 = fase 2, este descende daquele).
// Simulado (marcado SIMULADO): ordens, sessões, canais, o arquivo do parecer do D3, a autenticidade Ed25519 e a decisão do Renato.
// Uso: REGISTRO=<dir registro-agentes D7 da249c4> node ciclo-demo.mjs [saida.md]
import fs from "node:fs"; import path from "node:path"; import { pathToFileURL } from "node:url";
import { conferirConclusao, linhaEntrega } from "./entrega.mjs";
import { situacaoDaDemanda, encerrar } from "./ciclo.mjs";
import { estadoDosAgentes } from "../sugestoes/sugestoes.mjs";
import { distribuir } from "../distribuicao/distribuicao.mjs";
import { simulado } from "../distribuicao/cenarios.mjs";
import { classificarFila, conferirDuplicidade } from "../../../autonomia-d4/fila/classificar.mjs";
import { lerEntrega, lerAuditar, proximoPasso, textoDaOrdem } from "../../../autonomia-d4/coordenacao/proximo-passo.mjs";

const REG = process.env.REGISTRO;
const { avaliarAcionamento } = await import(pathToFileURL(path.join(REG, "registro-agentes/registro-core.mjs")).href);
const escopo = JSON.parse(fs.readFileSync(path.join(REG, "registro-agentes/escopo.json"), "utf8"));
export const dep = { avaliarAcionamento, classificarFila, conferirDuplicidade, lerEntrega, lerAuditar, conferirConclusao, proximoPasso, distribuir };

export const TAREFA = "TSK-20261221-CICLO1", D1 = "dev1-claude", D3 = "desenvolvedor-3";
export const COMMIT_1 = "31e9626a8de5f0bfc85fff0bab2b8885f0b00425", COMMIT_2 = "e22bd687780451919f0b9817fd42856359318283";
const H = (h) => new Date(Date.UTC(2026, 11, 21, 6, 0, 0) + h * 3600e3).toISOString();
const PARECER_SHA = "a".repeat(40), PARECER_256 = "b".repeat(64);   // SIMULADO: arquivo do parecer do D3
const devs = [{ id: D1, apelido: "D1" }, { id: D3, apelido: "D3" }];
const registro = [simulado(D1, "D1", "executor", ["executar", "informar"]), simulado(D3, "D3", "auditor", ["auditar", "informar"])];
const esp = { [D1]: { areas: ["backend", "mcp"] }, [D3]: { areas: ["auditoria"] } };
const canais = [D1, D3].map((a) => ({ agente: a, tipo: "claude_code_api", ativo: true, limite_dia: 12, acionamentos_24h: 0 }));   // SIMULADO
export const DEMANDA = { id: "DM-CICLO", titulo: "maestro_sugestoes (fase 2)", area: "backend", tipo: "executar", prioridade: 3, criada_em: H(0), tarefa: TAREFA, finalidade: "execucao" };

let seq = 0; const ordens = [];
const emitir = (para, tipo, texto, h) => { const o = { id: ++seq, codigo: `ORD-20261221-CICLO${String(seq).padStart(3, "0")}`, para, tarefa: TAREFA, tipo, texto,
  estado: "recebida", criada_em: H(h), expira_em: H(h + 20), atividade: [{ fase: "emitida", em: H(h) }, { fase: "recebida", em: H(h + 0.05) }] }; ordens.push(o); return o; };
const concluir = (o, detalhe, h) => { o.estado = "concluida"; o.atividade.push({ fase: "conclusao", detalhe, em: H(h) }); };
const painel = () => ({ ordens: JSON.parse(JSON.stringify(ordens)), canais, historico: { tarefa: TAREFA, completo: true, total: ordens.length } });
const fontes = (h) => ({ desenvolvedores: devs, especialidades: esp, registro, painel: painel(), tarefas: [], decisoes: [],
  janela: { aberta: { janela: "ORD-20261221-JANELA01", agentes: { [D1]: 6, [D3]: 6 }, escopo: [TAREFA], fim: H(30) }, saldos: { [D1]: { pode: true }, [D3]: { pode: true } } },
  lido_em: { painel: H(h), janela: H(h), tarefas: H(h), decisoes: H(h) } });
const autoria = { [COMMIT_1]: { verificado: true, d3: false, commits: [COMMIT_1] }, [COMMIT_2]: { verificado: true, d3: false, commits: [COMMIT_2] } };   // SIMULADO: porta V-6 do D4
const autenticidade = {};   // SIMULADO: registro válido do canal direto Ed25519 (V-5)
const opc = () => ({ autoria, autenticidade });

export const rodadas = [];
const passo = (h) => dep.proximoPasso(painel(), TAREFA, new Date(H(h)), opc());
const estados = (h) => Object.fromEntries(estadoDosAgentes(fontes(h), dep, new Date(H(h))).map((a) => [a.dev, a.estado]));
const registrar = (h, titulo, extra = {}) => { const p = passo(h); rodadas.push({ h: H(h), titulo, etapa: p.etapa, acao: p.acao, motivo: p.motivo, demanda: situacaoDaDemanda(p), agentes: estados(h), ...extra }); return p; };

// 0 · demanda nova: o Maestro sugere quem executa
const r0 = distribuir({ desenvolvedores: devs, especialidades: esp, registro, painel: painel(), janela: { [D1]: true, [D3]: true }, demandas: [DEMANDA], escopo }, dep, new Date(H(0)));
registrar(0, "demanda nova", { sugestoes: r0.sugestoes.map((s) => `${s.apelido}: ${s.demanda} (${s.motivo.join("; ")})`) });
// 1 · Joana emite a execução (SIMULADO) e o D1 recebe
const A = emitir(D1, "executar", `[finalidade: execucao] ${DEMANDA.titulo}`, 1);
registrar(1.1, `Joana emitiu ${A.codigo} ao D1; D1 recebeu`);
// 2 · D1 conclui com a linha ENTREGA (commit real) → Maestro reconhece e abre a auditoria; o D4 manda encaminhar ao D3
const det1 = `Entrega da fase 1. Testes 15/15.\n${linhaEntrega({ repo: "rf-sistemas/solutions-estudio", ramo: "claude/d1-maestro-distribuicao", commit: COMMIT_1 })}`;
concluir(A, det1, 2);
const rec1 = distribuir({ desenvolvedores: devs, especialidades: esp, registro, painel: painel(), janela: { [D1]: true, [D3]: true }, demandas: [DEMANDA], escopo,
  conclusoes: [{ tarefa: TAREFA, finalidade: "execucao", para: D1, detalhe: det1 }] }, dep, new Date(H(2)));
const p2 = registrar(2, `D1 concluiu ${A.codigo} com ENTREGA`, { reconhecimento: conferirConclusao(det1, dep, { escopo }), andamento: rec1.andamento, sugestoes: rec1.sugestoes.map((s) => `${s.apelido}: ${s.demanda}`) });
// 3 · Joana emite a auditoria com o texto que o D4 calculou (AUDITAR ENTREGA … execucao=A)
const B = emitir(D3, "auditar", textoDaOrdem(p2, "auditar a entrega"), 3);
registrar(3.1, `Joana emitiu ${B.codigo} ao D3 (rodada 1); D3 recebeu`);
// 4 · D3: CORRIGIR, vinculado à ordem e ao commit
concluir(B, `PARECER: CORRIGIR ordem=${B.codigo} commit=${COMMIT_1} parecer=rf-sistemas/solutions-tests@${PARECER_SHA}/maestro/parecer-1.md sha256=${PARECER_256}\nR-1: projeção fechada na ferramenta.`, 4);
autenticidade[B.codigo] = { autenticado: true };
const p4 = registrar(4, `D3 concluiu ${B.codigo}: CORRIGIR`);
// 5 · correção do D1 com NOVA entrega (commit real, descendente)
const C = emitir(D1, "executar", textoDaOrdem(p4, "corrigir R-1"), 5);
const det2 = `Correção R-1 feita.\n${linhaEntrega({ repo: "rf-sistemas/solutions-estudio", ramo: "claude/d1-maestro-sugestoes", commit: COMMIT_2 })}`;
concluir(C, det2, 6);
const p6 = registrar(6, `D1 concluiu a correção ${C.codigo} com nova ENTREGA`, { reconhecimento: conferirConclusao(det2, dep, { escopo }) });
// 7 · 2ª auditoria: APROVADO (aprovação independente)
const D = emitir(D3, "auditar", textoDaOrdem(p6, "reauditar"), 7);
concluir(D, `PARECER: APROVADO ordem=${D.codigo} commit=${COMMIT_2} parecer=rf-sistemas/solutions-tests@${PARECER_SHA}/maestro/parecer-2.md sha256=${PARECER_256}`, 8);
autenticidade[D.codigo] = { autenticado: true };
const p8 = registrar(8, `D3 concluiu ${D.codigo}: APROVADO`);
// 9 · antes da decisão do Renato: não encerra
export const antes = encerrar(DEMANDA, p8, [], dep, painel());
// 10 · decisão do Renato (SIMULADA) sobre a MESMA referência e o MESMO commit → encerrada
export const decisao = { demanda: DEMANDA.id, referencia: D.codigo, commit: COMMIT_2, resultado: "aprovar", por: "renato", em: H(9) };
export const final = encerrar(DEMANDA, passo(9), [decisao], dep, painel());
rodadas.push({ h: H(9), titulo: "decisão do Renato (SIMULADA)", etapa: "encerramento", acao: final.encerrada ? "encerrada" : "não encerrada", motivo: final.motivo, demanda: final.situacao, agentes: estados(9) });
// 11 · idempotência: recalcular não gera nada novo
const depois = distribuir({ desenvolvedores: devs, especialidades: esp, registro, painel: painel(), janela: { [D1]: true, [D3]: true }, demandas: [{ ...DEMANDA, situacao: "concluida" }], escopo }, dep, new Date(H(10)));
export const idempotente = { sugestoes: depois.sugestoes.length, passo: passo(10).etapa };
export const ORD = { A, B, C, D }, painelFinal = painel();

if (process.argv[2]) {
  const md = ["# Maestro · ciclo completo de uma demanda (demonstração)", "",
    "Só cálculo. Commits das entregas **reais** (`31e9626`, `e22bd68` em rf-sistemas/solutions-estudio). **Simulados:** ordens, sessões, canais, arquivo do parecer, autenticidade Ed25519, porta de autoria e decisão do Renato.", "",
    "| Hora (UTC) | Evento | Passo do D4 | Ação | Demanda | D1 | D3 |", "|---|---|---|---|---|---|---|"];
  for (const r of rodadas) md.push(`| ${r.h.slice(11, 16)} | ${r.titulo} | ${r.etapa} | ${r.acao} | ${r.demanda} | ${r.agentes.D1} | ${r.agentes.D3} |`);
  md.push("", "## Detalhes", "");
  for (const r of rodadas) {
    md.push(`- **${r.titulo}** — ${r.motivo}`);
    if (r.sugestoes) md.push(`  - sugestões do Maestro: ${r.sugestoes.join(" · ") || "nenhuma"}`);
    if (r.reconhecimento) md.push(`  - reconhecimento da ENTREGA: ${r.reconhecimento.ok ? "ok → " + r.reconhecimento.entrega.repo + "@" + r.reconhecimento.entrega.commit.slice(0, 7) + " (" + r.reconhecimento.entrega.ramo + ")" : r.reconhecimento.erros.join("; ")}`);
    if (r.andamento) md.push(`  - andamento: ${r.andamento.map((a) => `${a.demanda} ${a.situacao}${a.motivo ? " (" + a.motivo + ")" : ""}`).join(" · ")}`);
  }
  md.push("", `Antes da decisão do Renato: **${antes.situacao}** — ${antes.motivo}`, `Depois: **${final.situacao}** — ${final.motivo}`,
    `Recalcular depois do encerramento: ${idempotente.sugestoes} sugestões; passo do D4 continua em "${idempotente.passo}" (nada novo é emitido).`, "");
  fs.writeFileSync(process.argv[2], md.join("\n"));
}
