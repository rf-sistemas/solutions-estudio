// Economia com a IA própria (item 8 da Demanda 20), separada em ESTIMADA e COMPROVADA.
//
// Para cada execução local:  economia = custo evitado − (energia + infraestrutura rateada)
//   custo evitado = o que a IA paga MAIS BARATA e CAPAZ daquela tarefa teria cobrado pelos MESMOS tokens
//                   (não o modelo mais caro: comparar com o mais caro inflaria a economia).
// ESTIMADA   = todas as execuções locais concluídas, menos o custo local das que falharam.
// COMPROVADA = só as execuções que passam em TODAS as provas abaixo, menos o custo local das que falharam:
//   C1 execução real (não simulada) com prova SHA-256 do resultado;
//   C2 IA própria homologada para o tipo, com evidência registrada na hora;
//   C3 aprovação humana com âncora conferida (a mesma exigência da meta de 25% da IAP, D5-07.2);
//   C4 havia alternativa paga permitida (dado sensível não conta: a API nem poderia ser usada);
//   C5 tokens medidos (> 0).
// Falha local conta CONTRA a economia nas duas colunas (gastou energia e a tarefa teve de ser refeita).

import { Livro } from "./livro.mjs";

export function provasComprovada(l) {
  const falta = [];
  if (l.simulado || !l.prova_sha256 || !/^[0-9a-f]{64}$/.test(l.prova_sha256)) falta.push("C1 execução real com prova SHA-256");
  if (!l.homologacao) falta.push("C2 homologação");
  if (!(l.aprovada_por_humano && l.ancora_aprovacao)) falta.push("C3 aprovação humana com âncora");
  if (!l.referencia) falta.push("C4 alternativa paga permitida");
  if (!(l.tokens_entrada > 0 && l.tokens_saida > 0)) falta.push("C5 tokens medidos");
  return falta;
}

/** livro → {estimada, comprovada, por_mes, nao_comprovadas:[{seq, falta}]}, valores em micro-R$ */
export function economia(livro, filtro = () => true) {
  const r = { evitado_estimado_micro: 0, local_estimado_micro: 0, evitado_comprovado_micro: 0, local_comprovado_micro: 0,
    falhas_locais_micro: 0, energia_micro: 0, falhas_energia_micro: 0, execucoes_locais: 0, comprovadas: 0, nao_comprovadas: [], por_mes: {} };
  const mes = (m) => (r.por_mes[m] ??= { estimada_micro: 0, comprovada_micro: 0, execucoes: 0, comprovadas: 0 });
  for (const l of livro.linhas) {
    if (l.rota !== "local" || !filtro(l)) continue;
    const local = Livro.totalBrl(l), pm = mes(l.mes);
    r.execucoes_locais++; pm.execucoes++;
    if (l.resultado !== "ok") { r.falhas_locais_micro += local; r.falhas_energia_micro += l.energia_brl_micro; pm.estimada_micro -= local; pm.comprovada_micro -= local; continue; }
    const evitado = l.referencia?.brl_micro ?? 0;
    r.evitado_estimado_micro += evitado; r.local_estimado_micro += local; r.energia_micro += l.energia_brl_micro; pm.estimada_micro += evitado - local;
    const falta = provasComprovada(l);
    if (falta.length) { r.nao_comprovadas.push({ seq: l.seq, falta }); continue; }
    r.evitado_comprovado_micro += evitado; r.local_comprovado_micro += local; r.comprovadas++;
    pm.comprovada_micro += evitado - local; pm.comprovadas++;
  }
  r.estimada_micro = r.evitado_estimado_micro - r.local_estimado_micro - r.falhas_locais_micro;
  // marginal: a máquina já existe (Dell/Inspiron); só a energia é custo novo. Mostrada ao lado, nunca no lugar da líquida.
  r.marginal_micro = r.evitado_estimado_micro - r.energia_micro - r.falhas_energia_micro;
  r.comprovada_micro = r.evitado_comprovado_micro - r.local_comprovado_micro - r.falhas_locais_micro;
  return r;
}

/**
 * Ponto de equilíbrio de um servidor próprio: a partir de quantas tarefas por mês ele se paga.
 * custo_fixo_mensal_brl (infra + depreciação), custo_variavel_tarefa_brl (energia), custo_api_tarefa_brl (o que a API cobraria)
 */
export function equilibrio({ custo_fixo_mensal_brl, custo_variavel_tarefa_brl, custo_api_tarefa_brl }) {
  const margem = custo_api_tarefa_brl - custo_variavel_tarefa_brl;
  if (!(margem > 0)) return { tarefas_mes: Infinity, motivo: "a energia por tarefa já custa mais que a API" };
  return { tarefas_mes: Math.ceil(custo_fixo_mensal_brl / margem), margem_por_tarefa_brl: margem };
}
