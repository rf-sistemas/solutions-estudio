// D4 · DEV102 (terceira missão) — integra os cenários do laboratório do D8 (solutions-tests, ramo claude/d8-laboratorio-maestro @a97f7e4)
// SEM copiar nem alterar o laboratório: roda o simulador dele como está e passa o estado final da Central simulada pelos componentes
// do D4 (classificarFila e proximoPasso). O laboratório entra por caminho (variável D8_LAB), nunca por cópia.
// deno-lint-ignore-file no-explicit-any
const iso = (ms) => (Number.isFinite(ms) ? new Date(ms).toISOString() : null);
// estados do laboratório → estados da Central real (o laboratório tem "entregue" e "em_revisao", que no real são em_execucao até a conclusão;
// no laboratório "impedida" é terminal, no real é viva até retomada/cancelamento: mantida como impedida)
const ESTADO = { pendente: "pendente", acionada: "acionada", recebida: "recebida", em_execucao: "em_execucao", entregue: "em_execucao", em_revisao: "em_execucao",
  concluida: "concluida", impedida: "impedida", recusada: "recusada", cancelada: "cancelada" };
const FASE = { acionada: "acionamento", recebida: "recebida", em_execucao: "execucao", concluida: "conclusao", impedida: "impedimento", pendente: "retomada" };

/** estado da Central simulada do D8 → formato de pts_central('painel') que os componentes do D4 leem */
export function painelDoLaboratorio(central) {
  const ordens = Object.values(central?.e?.ordens || {}).map((o, i) => ({
    id: i + 1, codigo: o.id, para: o.para, tarefa: o.tarefa, tipo: o.tipo, classe: o.classe, texto: o.texto || "",
    estado: ESTADO[o.estado] || o.estado, estado_laboratorio: o.estado, criada_em: iso(o.criada_em), expira_em: iso(o.expira_em),
    atividade: (o.hist || []).filter((h) => FASE[h.estado]).map((h) => ({ fase: FASE[h.estado], em: iso(h.em), detalhe: h.motivo || null })),
  }));
  return { ordens, canais: [] };
}

/** invariantes do D4 sobre o estado final de um cenário do D8 (lista vazia = passou) */
export function conferirComD4(r, classificarFila) {
  const painel = painelDoLaboratorio(r.sim.central), agora = new Date(r.sim.relogio.agora());
  const c = classificarFila(painel, agora), falhas = [];
  const por = new Map(c.itens.map((i) => [i.codigo, i]));
  for (const o of painel.ordens) {
    const i = por.get(o.codigo);
    if (!i) { falhas.push(`${o.codigo}: sem classificação`); continue; }
    if (["concluida", "recusada", "cancelada"].includes(o.estado) && i.necessaria) falhas.push(`${o.codigo}: encerrada no laboratório e marcada como necessária`);
    if (i.categoria === "pendente_valida" && o.expira_em && Date.parse(o.expira_em) <= agora.getTime()) falhas.push(`${o.codigo}: vencida na fila real`);
  }
  const vivas = c.itens.filter((i) => ["pendente_valida", "em_andamento"].includes(i.categoria));
  const chaves = new Map(); for (const i of vivas) chaves.set(i.chave, (chaves.get(i.chave) || 0) + 1);
  for (const [k, n] of chaves) if (n > 1) falhas.push(`chave ${k} com ${n} principais`);
  return { falhas, contagem: c.contagem, fila_real: c.fila_real.length, ordens: painel.ordens.length };
}
