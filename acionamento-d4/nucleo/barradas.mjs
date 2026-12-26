// D4 · fila: demanda que não pode virar ordem agora sai do cálculo ANTES de ocupar a vez de alguém. Só cálculo; nada é gravado nem cancelado aqui.
// O cálculo do D1 não sabe quem precisa de autorização: sugeria, a emissão recusava e a vez já estava gasta. A demanda barrada fica registrada com o motivo,
// continua pendente e volta sozinha à distribuição quando a causa acabar.
const pendente = (x) => (x.situacao ?? "pendente") === "pendente";

/** solta = a barrada não reserva tarefa+finalidade: outra demanda com a mesma chave, já existente ou nascida nesta rodada, sai no lugar dela, e a conclusão é dessa outra */
export function barradas() {
  const fora = new Map(), finalidade = new Map();
  return {
    barrar: (id, { motivo, para, solta = false }) => fora.set(id, { motivo, para, solta }), tem: (id) => fora.has(id),
    marcar: (l) => l.map((x) => { const f = fora.get(x.id); if (!f || !pendente(x)) return x;
      if (f.solta) finalidade.set(x.id, x.finalidade);
      return { ...x, situacao: "em_espera", ...(f.solta ? { finalidade: `${x.finalidade}#${x.id}` } : {}) }; }),
    /** a marca é só desta rodada. No estado salvo fica apenas `espera`, o motivo, que some quando a demanda deixa de estar barrada */
    desfazer(l) { for (const x of l) { delete x.espera; const f = fora.get(x.id); if (!f) continue; if (finalidade.has(x.id)) x.finalidade = finalidade.get(x.id);
      if (x.situacao === "em_espera") { x.situacao = "pendente"; x.espera = f.motivo; } else fora.delete(x.id); } },
    recusas: () => [...fora].map(([demanda, f]) => ({ demanda, para: f.para, status: "coordenacao", motivo: f.motivo })),
  };
}
