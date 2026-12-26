// D4 · fila: demanda que já gerou ordem não volta à distribuição. Só cálculo; nada é gravado nem cancelado aqui.
// O cálculo do D1 só enxerga as ordens do painel (7 dias, no máximo 200) e trata a cancelada como inexistente. Sem este passo, ele sugere de novo a
// demanda cuja ordem foi cancelada, o banco recusa ("já gerou a ordem") e a sugestão recusada toma a vez do agente, rodada após rodada.
const SEM_VOLTA = new Set(["cancelada", "recusada"]), chave = (x) => `${x.tarefa}|${x.finalidade}`, pendente = (x) => (x.situacao ?? "pendente") === "pendente";

/**
 * @param {any[]} dems        pts_d4_acionamento('demandas'), só as sem destino fixo (a dirigida que já tem ordem o despachante não repete): { dados, codigo, venceu_na_fila }
 * @param {any[]} execucoes   pts_d4_acionamento('acompanhar').execucoes: todas as ordens de D4 a D8, sem corte de data
 * @param {Set<string>} noPainel  códigos que o cálculo do D1 já enxerga
 * @returns {{ marcar(l:any[], todas:any[]):any[], desfazer(l:Iterable<any>):void, motivos():any[] }}
 */
export function encerradas(dems, execucoes, noPainel) {
  const estado = new Map(execucoes.map((x) => [x.codigo, x.ordem_estado])), fora = new Map(), finalidade = new Map();
  for (const { dados, codigo, venceu_na_fila } of dems) {
    if (!codigo || venceu_na_fila || !estado.has(codigo)) continue;   // sem ordem, ou vencida sem ninguém receber: pode gerar outra
    if (SEM_VOLTA.has(estado.get(codigo))) fora.set(dados.id, { situacao: "cancelada", motivo: `a ordem ${codigo} foi ${estado.get(codigo)}: esta demanda não volta à fila. Para refazer, registrar outra demanda` });
    else if (!noPainel.has(codigo)) fora.set(dados.id, { situacao: "em_espera", motivo: `já gerou a ordem ${codigo} (${estado.get(codigo)}): não gerar outra` });   // antiga demais para o painel
  }
  return {
    /** todas = estado salvo + novas. A cancelada solta tarefa+finalidade se outra demanda as usa; se é a única dona, guarda, e a conclusão de uma ordem que a continue ainda a encontra */
    marcar(l, todas) {
      const dona = new Map(); for (const x of todas) { const a = dona.get(chave(x)); if (!a || fora.get(a.id)?.situacao === "cancelada") dona.set(chave(x), x); }
      return l.map((x) => { const f = fora.get(x.id); if (!f || !pendente(x)) return x;
        const solta = f.situacao === "cancelada" && dona.get(chave(x)).id !== x.id; if (solta) finalidade.set(x.id, x.finalidade);
        return { ...x, situacao: f.situacao, ...(solta ? { finalidade: `${x.finalidade}#${x.id}` } : {}) }; });
    },
    /** a marca é só desta rodada: o estado salvo continua no formato do D1, e a versão anterior do despachante o lê igual */
    desfazer(l) { for (const x of l) if (fora.get(x.id)?.situacao === x.situacao) { x.situacao = "pendente"; if (finalidade.has(x.id)) x.finalidade = finalidade.get(x.id); } else fora.delete(x.id); },
    motivos: () => [...fora].map(([demanda, f]) => ({ demanda, motivo: f.motivo })),
  };
}

/**
 * painel sem o que não gastou acionamento: a ordem de cancelar e a cancelada antes de sair. O cálculo do D1 conta toda ordem criada como uso das 24 h, e cada
 * cancelamento valia por duas: três cancelamentos já paravam um agente com teto 6. O teto de verdade continua na Central, que conta acionamentos.
 */
export const semGasto = (painel, execucoes) => { const nunca = new Set(execucoes.filter((x) => x.ordem_estado === "cancelada" && !x.acionamentos).map((x) => x.codigo));
  return { ...painel, ordens: painel.ordens.filter((o) => o.tipo !== "controle" && !nunca.has(o.codigo)) }; };
