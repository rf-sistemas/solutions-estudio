// Registro de Agentes — estimativa de consumo da M1 no GitHub Actions (DEV102 etapa 2, entrega 3, item 4). Só cálculo: não chama nada.
// Preços e franquias: docs.github.com/en/billing/concepts/product-billing/github-actions e /reference/actions-runner-pricing (lidos em 20/12/2026).
export const TABELA = {
  linux_2core_usd_min: 0.006,           // ubuntu-latest (runner padrão)
  franquia_usd_mes: { free: 12, pro: 18, free_org: 12, team: 18, enterprise: 300 },
  armazenamento_incluido_mb: { free: 500, pro: 1024, free_org: 500, team: 2048, enterprise: 51200 },
  armazenamento_usd_gb_mes: 0.25,
};
/** execucoes_dia: rodadas agendadas por dia; min_job: minutos cobrados por rodada (arredondado para cima);
 *  manuais_mes: rodadas manuais (workflow_dispatch); dias: dias no mês; publico: repositório público (runner padrão gratuito). */
export function estimar({ execucoes_dia = 2, min_job = 1, manuais_mes = 0, dias = 31, publico = true, plano = "free_org", artefato_kb = 8, retencao_dias = 30 } = {}) {
  const rodadas = execucoes_dia * dias + manuais_mes, minutos = rodadas * Math.ceil(min_job);
  const custo_bruto = +(minutos * TABELA.linux_2core_usd_min).toFixed(4);
  const franquia = TABELA.franquia_usd_mes[plano];
  const armazenamento_mb = +((Math.min(rodadas, (execucoes_dia * retencao_dias) + manuais_mes) * artefato_kb) / 1024).toFixed(2);
  const custo_usd = publico ? 0 : Math.max(0, +(custo_bruto - franquia).toFixed(4));
  return { rodadas, minutos, custo_bruto_usd: custo_bruto, franquia_usd: franquia, uso_da_franquia: publico ? 0 : +(custo_bruto / franquia).toFixed(4),
    armazenamento_mb, armazenamento_incluido_mb: TABELA.armazenamento_incluido_mb[plano], custo_usd };
}
