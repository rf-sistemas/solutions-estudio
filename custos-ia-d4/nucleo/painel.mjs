// Contrato de dados PAINEL-FINANCEIRO-IA/1.0 (item 9 da Demanda 20). Só DADOS: nenhuma tela é feita aqui.
// O painel futuro do Solutions lê este objeto (pela função/visão do banco, ver sql/custos_ia_proposta.sql).
// Dinheiro sempre em inteiros de micro-R$ (campos *_micro); o painel divide por 1.000.000 para exibir.

import { economia } from "./economia.mjs";

export const FORMATO = "PAINEL-FINANCEIRO-IA/1.0";
export const DIMENSOES_PAINEL = ["ia", "funcionario", "projeto", "cliente", "demanda", "ordem", "dia", "mes"];

export function montarPainel({ orcamento, autorizacoes, ini, fim, agora = new Date(), cambio }) {
  const livro = orcamento.livro;
  const noPeriodo = (l) => l.dia >= ini && l.dia <= fim;
  const filtro = { dia: (d) => d >= ini && d <= fim };
  const [t] = livro.agregar([], filtro);
  const totais = t ?? { chamadas: 0, tokens_entrada: 0, tokens_saida: 0, usd_micro: 0, brl_micro: 0, energia_brl_micro: 0, infra_brl_micro: 0, total_brl_micro: 0 };
  delete totais.chave;
  const por_dimensao = Object.fromEntries(DIMENSOES_PAINEL.map((d) => [d, livro.agregar([d], filtro).map((g) => ({ valor: g.chave[d], ...g, chave: undefined }))]));
  // limites: a situação de cada regra para cada chave que apareceu no período (e as globais)
  const vistos = new Set(), limites = [];
  for (const l of [...livro.linhas.filter(noPeriodo), { ia: null }]) for (const s of orcamento.situacao(l, agora)) {
    const k = `${s.regra}|${s.chave}`; if (vistos.has(k)) continue; vistos.add(k);
    limites.push({ ...s, uso_pct: s.limite_micro ? Math.round(((s.gasto_micro + s.reservado_micro) * 1000) / s.limite_micro) / 10 : null });
  }
  const aut = [...(autorizacoes?.lista.values() ?? [])].map(({ aut: a, revogada }) => {
    const gasto = livro.linhas.filter((l) => l.autorizacao === a.id).reduce((s, l) => s + l.brl_micro, 0);
    const vig = !revogada && Date.parse(a.emitida_em) <= agora.getTime() && agora.getTime() < Date.parse(a.valida_ate);
    return { id: a.id, funcionarios: a.funcionarios, projetos: a.projetos, modelos: a.modelos, finalidade: a.finalidade,
      teto_brl_micro: Math.round(a.teto_brl * 1e6), gasto_brl_micro: gasto, valida_ate: a.valida_ate,
      situacao: revogada ? "revogada" : vig ? "vigente" : "vencida" };
  });
  const eco = economia(livro, noPeriodo);
  const cad = livro.conferir();
  return {
    formato: FORMATO, gerado_em: agora.toISOString(), periodo: { ini, fim, fuso: "America/Bahia" }, moeda: "BRL", cambio_usd_brl: cambio ?? null,
    totais, por_dimensao, limites,
    alertas: orcamento.alertas.filter((a) => !a.em || (a.em.slice(0, 10) >= ini && a.em.slice(0, 10) <= fim)),
    travas: [...orcamento.travas.entries()].map(([k, v]) => ({ regra: k.split("|")[0], chave: k.split("|").slice(1).join("|"), ...v })),
    autorizacoes: aut,
    economia: { estimada_micro: eco.estimada_micro, comprovada_micro: eco.comprovada_micro, evitado_estimado_micro: eco.evitado_estimado_micro,
      evitado_comprovado_micro: eco.evitado_comprovado_micro, custo_local_micro: eco.local_estimado_micro, falhas_locais_micro: eco.falhas_locais_micro,
      execucoes_locais: eco.execucoes_locais, comprovadas: eco.comprovadas, por_mes: eco.por_mes },
    integridade: { livro_ok: cad.ok, linhas: livro.linhas.length, ultimo_hash: livro.linhas.at(-1)?.hash ?? null },
  };
}

/** validação do contrato (sem dependência externa). Devolve lista de erros; vazia = válido. */
export function validarPainel(p) {
  const e = [], int = (v) => Number.isInteger(v);
  if (p?.formato !== FORMATO) e.push("formato");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(p?.periodo?.ini ?? "") || !/^\d{4}-\d{2}-\d{2}$/.test(p?.periodo?.fim ?? "")) e.push("periodo");
  for (const k of ["chamadas", "tokens_entrada", "tokens_saida", "usd_micro", "brl_micro", "energia_brl_micro", "infra_brl_micro", "total_brl_micro"])
    if (!int(p?.totais?.[k])) e.push(`totais.${k}`);
  if (p?.totais && p.totais.total_brl_micro !== p.totais.brl_micro + p.totais.energia_brl_micro + p.totais.infra_brl_micro) e.push("totais: total ≠ api + energia + infra");
  for (const d of DIMENSOES_PAINEL) {
    if (!Array.isArray(p?.por_dimensao?.[d])) { e.push(`por_dimensao.${d}`); continue; }
    const soma = p.por_dimensao[d].reduce((s, g) => s + g.total_brl_micro, 0);
    if (p.totais && soma !== p.totais.total_brl_micro) e.push(`por_dimensao.${d}: soma ≠ total`);
  }
  for (const l of p?.limites ?? []) if (!(l.regra && int(l.limite_micro) && int(l.gasto_micro))) e.push(`limites: ${l.regra}`);
  for (const k of ["estimada_micro", "comprovada_micro"]) if (!int(p?.economia?.[k])) e.push(`economia.${k}`);
  if (typeof p?.integridade?.livro_ok !== "boolean") e.push("integridade");
  return e;
}
