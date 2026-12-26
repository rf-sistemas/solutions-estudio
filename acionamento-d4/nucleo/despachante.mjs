// D4 · SOL20-BOTAO-01 — o despachante: uma rodada por chamada, sem guardar nada em memória (cair e recomeçar é só rodar de novo).
// Ordem da rodada: interruptor → vez exclusiva → recuperação → distribuição (cálculo do D1) → emissão assinada → acionamento.
// Portas injetadas: rpc (banco), assinar (chave do emissor), disparar (canal do agente). Em produção as três ficam na Edge.
import { randomUUID } from "node:crypto";
import { distribuir, classificarFila, conferirDuplicidade, lerEntrega, lerParecerVinculado, conferirConclusao, salvarEstado, carregarEstado, DESENVOLVEDORES, ESPECIALIDADES, Registro, escopo } from "./pecas.mjs";
import { encerradas, semGasto } from "./encerradas.mjs";
import { barradas } from "./barradas.mjs";
const D4D8 = /^desenvolvedor-[4-8]$/;

/**
 * Conclusão de D4–D8 no padrão ENTREGA do D1, com UMA diferença: o Registro só dá a D4–D8 os ramos claude/dN-*, e a regra E-6 do D1 exige
 * entrega/<ordem>. Aqui o ramo tem de estar no alcance do próprio agente E terminar com o código da ordem (o vínculo do E-6 continua).
 */
export function conferirEntregaDe(registro, paraDaOrdem) {
  return (detalhe, dep, opc) => {
    const para = paraDaOrdem(opc.ordem);
    if (!D4D8.test(para ?? "")) return conferirConclusao(detalhe, dep, opc);
    const r = conferirConclusao(detalhe, dep, { ...opc, exigirRamoDaOrdem: false });
    if (!r.ok) return r;
    const al = (registro.find((a) => a.id === para)?.alcance ?? []).find((x) => x.repositorio === r.entrega.repo), erros = [];
    if (!(al?.escrita_ramos ?? []).some((p) => Registro.casaRamo(p, r.entrega.ramo))) erros.push(`E-6 ramo ${r.entrega.ramo} fora do alcance de ${para} no Registro`);
    if (!opc.ordem || !r.entrega.ramo.endsWith("-" + opc.ordem.toLowerCase())) erros.push("E-6 o ramo não termina com o código da ordem");
    return erros.length ? { ok: false, entrega: null, erros } : r;
  };
}

/**
 * opc.fluxo (opcional, coordenacao-d4): quem coordena propostas autorizadas amplia a MESMA rodada para D1–D3 sem outro despachante.
 *   { especialidades, livres(), conclusoes(), preparar(demanda, ordem) → ordem | {erro}, emitir(p), acionaveis(), acionar(id),
 *     presas(ids) → {id: motivo}: demandas que não podem gerar ordem agora; ficam fora desta distribuição e não tomam a vez de outra,
 *     semAutorizacao(demanda) → {motivo, para} | null: demanda comum que só D1–D3 poderiam atender; sai do cálculo já na entrada,
 *     examinar(demanda, ordem) → {motivo, solta} | null: a mesma conferência do preparar, feita antes de a sugestão ocupar a vez do agente,
 *     extras(plano) → sugestões que não dependem de agente acionável (auditoria do D3 pelo canal segregado),
 *     conferir(ordem) → motivo | null: conferência antes de cada acionamento }. Sem ele, nada muda.
 */
/** @param {{ rpc:Function, assinar:Function, disparar:Function }} portas  @param {{ registro:any[], agora?:()=>Date, dono?:string, validadeH?:number, aposEmitir?:Function, fluxo?:any }} opc */
export async function rodada(portas, opc) {
  const { rpc } = portas, ac = (op, p = {}) => rpc("pts_d4_acionamento", op, p), agora = opc.agora ?? (() => new Date()), fx = opc.fluxo;
  const disp = await ac("disponibilidade");
  if (disp.ligado !== true) return { executou: false, motivo: "interruptor desligado ou ausente" };
  const dono = `${opc.dono ?? "despachante"}:${randomUUID()}`;
  if (!(await ac("vez_tomar", { dono, ttl: 300 })).ok) return { executou: false, motivo: "outro despachante está na vez" };
  try {
    // 1. recuperação: sessão sem sinal (D4) e acionamento sem recebimento (ciclo oficial da Central, 1 reacionamento)
    const recuperacao = await ac("vigiar");
    // 2. retrato e distribuição
    const [painel, sit, d2, dems, lido, conc, acomp] = [await rpc("pts_central", "painel", { dias: 7 }), await rpc("pts_central_janela", "situacao"), await ac("disponibilidade"), await ac("demandas"), await ac("estado_ler"), [...await ac("conclusoes"), ...(fx ? await fx.conclusoes() : [])], await ac("acompanhar")];
    const centrais = fx ? await fx.livres() : {};
    const para = new Map([...painel.ordens.map((o) => [o.codigo, o.para]), ...conc.map((c) => [c.ordem, c.para])]);
    const livre = Object.fromEntries(DESENVOLVEDORES.map(({ id }) => [id, D4D8.test(id) ? ["livre", "ocupado"].includes(d2.agentes[id]?.situacao) : centrais[id] === true]));   // sem fluxo, D1–D3 não são acionados por aqui
    const dirigidas = dems.filter((x) => x.dados.para), abertas = dems.filter((x) => !x.dados.para);
    const estado = lido.texto ? carregarEstado(lido.texto) : null;
    const presas = fx ? await fx.presas([...new Set([...(estado?.demandas ?? []).filter((x) => x.situacao === "pendente").map((x) => x.id), ...abertas.map((x) => x.dados.id)])]) : {};
    const segura = (l) => l.map((x) => (x.id in presas && (x.situacao ?? "pendente") === "pendente" ? { ...x, situacao: "em_espera" } : x));
    // demanda com ordem cancelada (ou fora do alcance do painel) não é sugerida e não toma a vez de outra
    const enc = encerradas(abertas, acomp.execucoes, new Set(painel.ordens.map((o) => o.codigo))), salvas = new Set((estado?.demandas ?? []).map((x) => x.id));
    const novasNoEstado = abertas.map((x) => x.dados).filter((x) => !salvas.has(x.id)), todas = [...(estado?.demandas ?? []), ...novasNoEstado];
    // demanda sem autorização para sair não ocupa a vez de ninguém: o cálculo é refeito sem ela até sobrar só sugestão que pode ser emitida
    const bar = barradas(), salvasM = enc.marcar(segura(estado?.demandas ?? []), todas), novasM = enc.marcar(segura(novasNoEstado), todas), nascidas = [], conferidas = new Set();
    if (fx?.semAutorizacao) for (const x of todas) { const m = fx.semAutorizacao(x); if (m) bar.barrar(x.id, { ...m, solta: true }); }
    const instante = new Date(Math.max(agora().getTime(), Date.parse(d2.lido_em))), calcular = () => distribuir({ lido_em: d2.lido_em, painel: semGasto(painel, acomp.execucoes), janelaCentral: sit.aberta, janela: livre, registro: opc.registro, desenvolvedores: DESENVOLVEDORES, especialidades: fx?.especialidades ?? ESPECIALIDADES,
        escopo, demandas: bar.marcar([...novasM, ...nascidas]), conclusoes: conc, estado: estado && { ...estado, demandas: bar.marcar(salvasM) } },
      { avaliarAcionamento: Registro.avaliarAcionamento, classificarFila, conferirDuplicidade, lerEntrega, lerParecerVinculado, conferirConclusao: conferirEntregaDe(opc.registro, (c) => para.get(c)) }, instante);
    let plano = calcular(); const { andamento } = plano;   // as conclusões são as mesmas em todo cálculo da rodada
    for (let refazer = !!fx?.examinar; refazer; ) { refazer = false;
      for (const s of plano.sugestoes) { if (conferidas.has(s.demanda) || bar.tem(s.demanda)) continue;   // cada demanda é examinada uma vez: o laço sempre termina
        const d = plano.demandas.find((x) => x.id === s.demanda), m = await fx.examinar(d, s.ordem_proposta); if (!m) { conferidas.add(d.id); continue; }
        bar.barrar(d.id, { ...m, para: s.agente }); refazer = true; if (!todas.some((x) => x.id === d.id)) nascidas.push(d); }   // nasceu nesta rodada (auditoria ou correção)
      if (refazer) plano = { ...calcular(), andamento }; }
    plano.sugestoes = plano.sugestoes.filter((s) => !bar.tem(s.demanda)); bar.desfazer(plano.demandas); enc.desfazer(plano.demandas); plano.aguardando.push(...enc.motivos());
    for (const x of new Set([...plano.demandas, ...plano.estado.demandas])) if (x.situacao === "em_espera") x.situacao = "pendente";   // a espera é só desta rodada
    const g = await ac("estado_gravar", { dono, lida: lido.versao, texto: salvarEstado(plano.estado) });
    if (g.status !== 201) return { executou: false, motivo: "estado da distribuição: " + g.erro };
    // 3. emissão: sugestões do D1 + ordens dirigidas (informar/parar, que não passam por especialidade)
    const extras = fx ? await fx.extras(plano, presas) : [];
    const novas = [...[...plano.sugestoes, ...extras].filter((s) => D4D8.test(s.agente) || fx).map((s) => ({ demanda: plano.demandas.find((x) => x.id === s.demanda), ordem: s.ordem_proposta, motivo: s.motivo })),
      ...dirigidas.filter((x) => !x.codigo || x.venceu_na_fila).map(({ dados: d }) => ({ demanda: d, ordem: { para: d.para, tarefa: d.tarefa, tipo: d.tipo, texto: `[finalidade: ${d.finalidade}] ${d.titulo}` }, motivo: ["ordem dirigida"] }))];
    const emitidas = [], recusadas = bar.recusas();
    for (const n of novas) {
      if (fx) { const o = await fx.preparar(n.demanda, n.ordem); if (o.erro) { recusadas.push({ demanda: n.demanda.id, para: n.ordem.para, status: "coordenacao", motivo: o.erro }); continue; } n.ordem = o; }
      let ord, assinatura;   // recusa da assinatura (fora da delegação) é desta demanda, não derruba as outras
      try { ({ ord, assinatura } = await portas.assinar({ para: n.ordem.para, tarefa: n.ordem.tarefa, tipo: n.ordem.tipo, texto: n.ordem.texto, classe: "hml_baixo_risco" }, Math.min(opc.validadeH ?? 6, n.ordem.validadeH ?? 24))); }
      catch (e) { recusadas.push({ demanda: n.demanda.id, para: n.ordem.para, status: "assinatura", motivo: String(e.message).slice(0, 200) }); continue; }
      const pe = { demanda: n.demanda, ord, assinatura, conferida: true, origem: "joana_mcp", humano: "joana" };
      let r; try { r = await (fx ? fx.emitir(pe) : ac("emitir", pe)); } catch (e) { r = { status: "banco", erro: String(e.message).slice(0, 200) }; }   // trava do banco: recusa só esta
      if (r.status === 201) { emitidas.push({ demanda: n.demanda.id, codigo: ord.ordem_id, para: ord.para, motivo: n.motivo }); await opc.aposEmitir?.(ord); }
      else recusadas.push({ demanda: n.demanda.id, para: ord.para, status: r.status, motivo: r.erro });
    }
    // 4. acionamento: tudo o que está pendente e pode agora (novas, adiadas e retomadas)
    const acionadas = [], esperando = [];
    for (const o of [...await ac("acionaveis"), ...(fx ? await fx.acionaveis() : [])]) {
      const fora = fx && !o.espera ? await fx.conferir(o) : null;
      let r; try { r = o.espera || fora ? { acionar: false, motivo: o.espera ?? fora } : D4D8.test(o.para) ? await ac("acionar", { id: o.id }) : await fx.acionar(o.id); }
      catch (e) { r = { acionar: false, motivo: String(e.message).slice(0, 200) }; }   // trava do banco: esta espera, as outras seguem
      if (!r.acionar) { esperando.push({ codigo: o.codigo, para: o.para, motivo: r.motivo }); continue; }
      let status = 0, resposta = "";
      try { ({ status, resposta } = await portas.disparar(o.para, o.codigo)); } catch (e) { resposta = "falha de rede: " + String(e.message).slice(0, 120); }
      await rpc("pts_central", "acionamento_resultado", { acionamento: r.acionamento, status_http: status, resposta });
      acionadas.push({ codigo: o.codigo, para: o.para, status });
    }
    return { executou: true, recuperacao, ...(fx ? { presas } : {}), emitidas, recusadas, acionadas, esperando, plano: { agentes: plano.agentes, aguardando: plano.aguardando, impedimentos: plano.impedimentos, andamento: plano.andamento, demandas: plano.demandas } };
  } finally { await ac("vez_soltar", { dono }); }
}
