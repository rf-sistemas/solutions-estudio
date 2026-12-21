// Maestro fase 3 · demonstração do ciclo completo de uma demanda (D1, 21/12/2026). SÓ CÁLCULO, nada acionado nem gravado.
// demanda → sugestão (Maestro) → execução do D1 com ENTREGA → reconhecimento → auditoria do D3 (CORRIGIR) → correção com nova
// ENTREGA → 2ª auditoria (APROVADO, independente) → decisão do Renato → demanda ENCERRADA.
// Desde o parecer D3 sobre 63a50e3 (FS-5), a entrega tem de estar no ramo entrega/<código da ordem> e ser a ponta dele; como as ordens
// do demo são fictícias, os commits e as pontas também são (SIMULADO). Simulado também: ordens, sessões, canais, arquivo do parecer,
// autenticidade Ed25519, porta de autoria e a decisão do Renato (com a linha da PTS que a prova, FS-9).
// Uso: REGISTRO=<dir registro-agentes D7 da249c4> node ciclo-demo.mjs [saida.md]
import fs from "node:fs"; import path from "node:path"; import { pathToFileURL } from "node:url";
import { conferirConclusao, linhaEntrega } from "./entrega.mjs";
import { situacaoDaDemanda, encerrar, proximoPassoConferido, verificarDecisaoPTS } from "./ciclo.mjs";
import { salvarEstado, carregarEstado } from "./estado.mjs";
import { estadoDosAgentes } from "../sugestoes/sugestoes.mjs";
import { distribuir } from "../distribuicao/distribuicao.mjs";
import { simulado } from "../distribuicao/cenarios.mjs";
import { classificarFila, conferirDuplicidade } from "../../../autonomia-d4/fila/classificar.mjs";
import { lerEntrega, lerAuditar, lerParecerVinculado, proximoPasso, textoDaOrdem } from "../../../autonomia-d4/coordenacao/proximo-passo.mjs";

const REG = process.env.REGISTRO;
const { avaliarAcionamento } = await import(pathToFileURL(path.join(REG, "registro-agentes/registro-core.mjs")).href);
const escopo = JSON.parse(fs.readFileSync(path.join(REG, "registro-agentes/escopo.json"), "utf8"));
export const dep = { avaliarAcionamento, classificarFila, conferirDuplicidade, lerEntrega, lerAuditar, lerParecerVinculado, conferirConclusao, proximoPasso, distribuir };

export const TAREFA = "TSK-20261221-CICLO1", D1 = "dev1-claude", D3 = "desenvolvedor-3";
export const COMMIT_1 = "c1".repeat(20), COMMIT_2 = "c2".repeat(20);   // SIMULADOS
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
const pontas = { "rf-sistemas/solutions-estudio": {} };   // SIMULADO: o que o ls-remote mostraria (E-7)
const opc = () => ({ autoria, autenticidade, escopo, pontas });
export const LINHAS_PTS = [];   // SIMULADO: pts_hml.decisoes (a linha entra quando o Renato decide)
dep.verificarDecisao = verificarDecisaoPTS(LINHAS_PTS);

export const rodadas = [];
const passo = (h) => proximoPassoConferido(painel(), TAREFA, new Date(H(h)), opc(), dep);   // FS-6: passo do D4 + conferência da entrega
const estados = (h) => Object.fromEntries(estadoDosAgentes(fontes(h), dep, new Date(H(h))).map((a) => [a.dev, a.estado]));
// O MAESTRO em cada passo: o estado da rodada anterior é salvo em texto (JSON + sha256) e recarregado (DS-A5); só demandas novas entram
export let estadoSalvo = null; export const maestroLog = [];
const maestro = (h, conclusoes = [], decisoes = []) => {
  const r = distribuir({ desenvolvedores: devs, especialidades: esp, registro, painel: painel(), janela: { [D1]: true, [D3]: true }, escopo, pontas, lido_em: H(h),
    estado: estadoSalvo ? carregarEstado(estadoSalvo) : null, demandas: estadoSalvo ? [] : [DEMANDA], conclusoes, decisoes }, dep, new Date(H(h)));
  estadoSalvo = salvarEstado(r.estado);
  const sit = Object.fromEntries(r.estado.demandas.map((d) => [d.id, d.situacao]));
  maestroLog.push({ h: H(h), demanda: sit[DEMANDA.id], demandas: sit, sugestoes: r.sugestoes.map((x) => `${x.apelido}: ${x.demanda}`), andamento: r.andamento, impedimentos: r.impedimentos });
  return r;
};
const conc = (o) => ({ ordem: o.codigo, para: o.para, tarefa: TAREFA, finalidade: (o.texto.match(/\[finalidade: ([^\]]+)\]/) || [])[1] ?? "execucao", detalhe: o.atividade.filter((a) => a.fase === "conclusao").pop().detalhe });
const registrar = (h, titulo, extra = {}) => { const p = passo(h); rodadas.push({ h: H(h), titulo, etapa: p.etapa, acao: p.acao, motivo: p.motivo, demanda: situacaoDaDemanda(p), agentes: estados(h), maestro: maestroLog.at(-1), ...extra }); return p; };

// 0 · demanda nova: o Maestro sugere quem executa
const r0 = maestro(0);
registrar(0, "demanda nova", { sugestoes: r0.sugestoes.map((s) => `${s.apelido}: ${s.demanda} (${s.motivo.join("; ")})`) });
// 1 · Joana emite a execução (SIMULADO) e o D1 recebe
const A = emitir(D1, "executar", `[finalidade: execucao] ${DEMANDA.titulo}`, 1);
maestro(1.1); registrar(1.1, `Joana emitiu ${A.codigo} ao D1; D1 recebeu`);
// 2 · D1 conclui com a linha ENTREGA (commit real) → Maestro reconhece e abre a auditoria; o D4 manda encaminhar ao D3
pontas["rf-sistemas/solutions-estudio"]["entrega/" + A.codigo.toLowerCase()] = COMMIT_1;
const det1 = `Entrega da fase 1. Testes 15/15.\n${linhaEntrega({ repo: "rf-sistemas/solutions-estudio", ramo: "entrega/" + A.codigo.toLowerCase(), commit: COMMIT_1 })}`;
concluir(A, det1, 2);
const rec1 = maestro(2, [conc(A)]);
const p2 = registrar(2, `D1 concluiu ${A.codigo} com ENTREGA`, { reconhecimento: conferirConclusao(det1, dep, { escopo }), andamento: rec1.andamento, sugestoes: rec1.sugestoes.map((s) => `${s.apelido}: ${s.demanda}`) });
// 3 · Joana emite a auditoria com o texto que o D4 calculou (AUDITAR ENTREGA … execucao=A)
const B = emitir(D3, "auditar", textoDaOrdem(p2, "auditar a entrega"), 3);
maestro(3.1); registrar(3.1, `Joana emitiu ${B.codigo} ao D3 (rodada 1); D3 recebeu`);
// 4 · D3: CORRIGIR, vinculado à ordem e ao commit
concluir(B, `PARECER: CORRIGIR ordem=${B.codigo} commit=${COMMIT_1} parecer=rf-sistemas/solutions-tests@${PARECER_SHA}/maestro/parecer-1.md sha256=${PARECER_256}\nR-1: projeção fechada na ferramenta.`, 4);
autenticidade[B.codigo] = { autenticado: true };
maestro(4, [conc(B)]); const p4 = registrar(4, `D3 concluiu ${B.codigo}: CORRIGIR`);
// 5 · correção do D1 com NOVA entrega (commit real, descendente)
const C = emitir(D1, "executar", textoDaOrdem(p4, "corrigir R-1"), 5);
pontas["rf-sistemas/solutions-estudio"]["entrega/" + C.codigo.toLowerCase()] = COMMIT_2;
const det2 = `Correção R-1 feita.\n${linhaEntrega({ repo: "rf-sistemas/solutions-estudio", ramo: "entrega/" + C.codigo.toLowerCase(), commit: COMMIT_2 })}`;
concluir(C, det2, 6);
maestro(6, [conc(C)]); const p6 = registrar(6, `D1 concluiu a correção ${C.codigo} com nova ENTREGA`, { reconhecimento: conferirConclusao(det2, dep, { escopo }) });
// 7 · 2ª auditoria: APROVADO (aprovação independente)
const D = emitir(D3, "auditar", textoDaOrdem(p6, "reauditar"), 7);
concluir(D, `PARECER: APROVADO ordem=${D.codigo} commit=${COMMIT_2} parecer=rf-sistemas/solutions-tests@${PARECER_SHA}/maestro/parecer-2.md sha256=${PARECER_256}`, 8);
autenticidade[D.codigo] = { autenticado: true };
maestro(8, [conc(D)]); const p8 = registrar(8, `D3 concluiu ${D.codigo}: APROVADO`);
// 9 · antes da decisão do Renato: não encerra
export const antes = encerrar(DEMANDA, p8, [], dep, painel());
// 10 · decisão do Renato (SIMULADA) sobre a MESMA referência e o MESMO commit → encerrada
LINHAS_PTS.push({ id: 101, tarefa: TAREFA, motivo: "aprovacao", por: "renato.couto", decisao: "aprovada", decidido_em: H(9) });   // SIMULADO
export const decisao = { demanda: DEMANDA.id, referencia: D.codigo, commit: COMMIT_2, resultado: "aprovar", por: "renato", em: H(9), prova: { tipo: "pts_decisao", id: 101 } };
export const final = encerrar(DEMANDA, passo(9), [decisao], dep, painel());
maestro(9, [], [decisao]);
rodadas.push({ h: H(9), titulo: "decisão do Renato (SIMULADA)", etapa: "encerramento", acao: final.encerrada ? "encerrada" : "não encerrada", motivo: final.motivo, demanda: final.situacao, agentes: estados(9), maestro: maestroLog.at(-1) });
// 11 · idempotência: recalcular não gera nada novo
const depois = maestro(10, [conc(A), conc(B), conc(C), conc(D)], [decisao]);   // tudo reenviado: nada é reaplicado (DS-A5)
export const idempotente = { sugestoes: depois.sugestoes.length, passo: passo(10).etapa, ignoradas: depois.andamento.filter((x) => x.situacao === "ignorada").length, demanda: maestroLog.at(-1).demanda };
export const ORD = { A, B, C, D }, painelFinal = painel();

if (process.argv[2]) {
  const md = ["# Maestro · ciclo completo de uma demanda (demonstração)", "",
    "Só cálculo. **Simulados:** ordens, commits e pontas dos ramos `entrega/<código>` (exigidos desde o FS-5), sessões, canais, arquivo do parecer, autenticidade Ed25519, porta de autoria e a decisão do Renato com a linha da PTS que a prova (FS-9).", "",
    "| Hora (UTC) | Evento | Passo do D4 | Ação | Demanda (D4) | Demanda (Maestro) | Sugestão do Maestro | D1 | D3 |", "|---|---|---|---|---|---|---|---|---|"];
  for (const r of rodadas) md.push(`| ${r.h.slice(11, 16)} | ${r.titulo} | ${r.etapa} | ${r.acao} | ${r.demanda} | ${r.maestro?.demanda ?? "—"} | ${r.maestro?.sugestoes.join(", ") || "—"} | ${r.agentes.D1} | ${r.agentes.D3} |`);
  md.push("", "## Detalhes", "");
  for (const r of rodadas) {
    md.push(`- **${r.titulo}** — ${r.motivo}`);
    if (r.sugestoes) md.push(`  - sugestões do Maestro: ${r.sugestoes.join(" · ") || "nenhuma"}`);
    if (r.reconhecimento) md.push(`  - reconhecimento da ENTREGA: ${r.reconhecimento.ok ? "ok → " + r.reconhecimento.entrega.repo + "@" + r.reconhecimento.entrega.commit.slice(0, 7) + " (" + r.reconhecimento.entrega.ramo + ")" : r.reconhecimento.erros.join("; ")}`);
    if (r.andamento) md.push(`  - andamento: ${r.andamento.map((a) => `${a.demanda} ${a.situacao}${a.motivo ? " (" + a.motivo + ")" : ""}`).join(" · ")}`);
  }
  md.push("", `Antes da decisão do Renato: **${antes.situacao}** — ${antes.motivo}`, `Depois: **${final.situacao}** — ${final.motivo}`,
    `Recalcular depois do encerramento, reenviando as 4 conclusões e a decisão: ${idempotente.ignoradas} conclusões ignoradas (já processadas), ${idempotente.sugestoes} sugestões, demanda continua "${idempotente.demanda}"; passo do D4 continua em "${idempotente.passo}".`,
    "", "O estado do Maestro passou de um passo ao outro salvo em texto (JSON canônico + sha256) e recarregado — sem memória escondida entre as rodadas.", "");
  fs.writeFileSync(process.argv[2], md.join("\n"));
}
