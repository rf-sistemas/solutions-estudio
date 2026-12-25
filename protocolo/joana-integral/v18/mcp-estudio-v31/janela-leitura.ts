// GERADO de supabase/functions/mcp-estudio-v21/janela-leitura.ts (916b55f) por validade-pos-janela/implantacao/gerar-v30.mjs: só muda a conta da validade (VJ-2). Não editar à mão.
// Leitura da janela de acionamento para a coordenação — mcp-estudio v15 (DEV102, 20/12/2026).
// Monta, a partir do que o BANCO devolve, a resposta da central_janela no CONTRATO do D3 (CONTRATO-M2-ELEGIBILIDADE.md, aceito pelo D1 — P-4).
// Este arquivo só calcula; a PROTEÇÃO DE DADOS (lista fechada de campos, texto livre, varredura final) é do módulo do D3
// (protecao-dados.ts), aplicado por cima no index.ts: protegerResumoJanela(resumoJanela(...)). Nenhum texto livre é tratado aqui.
// Fontes (só leitura): pts_central_janela('situacao') e pts_central_leitura('janela') — v15_leitura_mcp.sql; na v16 as ordens vivas
// vêm da fila classificada do D4 (pts_central_fila), convertida por abertasDaFila (sem superadas nem vencidas).
// O último acionamento e a contagem na janela vêm da MESMA consulta de acionar_checar (M-3); a validade mínima vem da configuração (B-2).
// deno-lint-ignore-file no-explicit-any
/** precedência do contrato do D3: os sem hora primeiro (o tempo sozinho não os resolve) */
export const PRECEDENCIA = ["bloqueado", "politica", "orcamento", "sem_janela", "nova_janela", "janela", "validade", "duplicata", "teto_24h", "intervalo"] as const;
export const COM_HORA = ["teto_24h", "intervalo"];
const num = (v: any) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const inteiro = (v: any) => (Number.isInteger(v) && v >= 0 && v <= 1e6 ? v : null);
const iso = (v: any) => { if (v === null || v === undefined || v === "") return null; const d = new Date(v); return Number.isNaN(d.getTime()) ? null : d.toISOString().replace(/\.\d+Z$/, "Z"); };
const ms = (v: any) => { const d = iso(v); return d ? Date.parse(d) : null; };
const RE_TSK = /^TSK-\d{8}-[0-9A-Z]{6}$/;
export type Pergunta = { agente?: string; tarefa?: string; finalidade?: string };
/**
 * situacao = pts_central_janela('situacao'); leitura = pts_central_leitura('janela'); abertas = pts_central_leitura('abertas', {para?, tarefa?}).
 * Com `tarefa`, cada agente traz a decisão completa (pode_emitir_agora, elegibilidade_motivo, proximo_elegivel_em); sem tarefa, não há como
 * conferir escopo nem duplicata, e esses campos não aparecem.
 */
export function resumoJanela(situacao: any, leitura: any, abertas: any, agora: Date, pergunta: Pergunta = {}, prazo?: ((em: number) => number) | null) {
  const t = agora.getTime(), ab = situacao?.aberta && typeof situacao.aberta === "object" ? situacao.aberta : null;
  const validadeMin = inteiro(leitura?.validade_min_min) ?? 25;
  const fim = ab ? ms(ab.fim) : null, restam = fim !== null ? Math.floor((fim - t) / 60000) : null, vigente = fim !== null && fim > t;
  const util = (em: number) => (prazo ? prazo(em) : fim!) - em >= validadeMin * 60000;   // v30.1: a ordem emitida em `em` nasceria com a validade mínima?
  const agentesJanela: Record<string, number> = ab?.agentes && typeof ab.agentes === "object" ? ab.agentes : {};
  const escopo = Array.isArray(ab?.escopo) ? ab.escopo : null;
  const janela = ab ? { aberta: vigente, codigo: ab.janela ?? null, versao: ab.versao ?? null, inicio: iso(ab.inicio), fim: iso(ab.fim), minutos_restantes: restam,
      escopo, agentes: agentesJanela, teto24: ab.teto24 ?? {}, aceita_ordem_nova: vigente && util(t), validade_minima_min: validadeMin }
    : { aberta: false, codigo: null, minutos_restantes: null, aceita_ordem_nova: false, validade_minima_min: validadeMin };
  const canais: Record<string, any> = {}; for (const c of Array.isArray(leitura?.canais) ? leitura.canais : []) if (typeof c?.agente === "string") canais[c.agente] = c;
  const tarefa = typeof pergunta.tarefa === "string" && RE_TSK.test(pergunta.tarefa) ? pergunta.tarefa : null;
  const finalidade = typeof pergunta.finalidade === "string" && /^[a-z0-9][a-z0-9_-]{0,39}$/.test(pergunta.finalidade) ? pergunta.finalidade : null;
  const abertasLegivel = !!abertas && Array.isArray(abertas.ordens);
  const abertasPor: Record<string, any[]> = {}; for (const o of Array.isArray(abertas?.ordens) ? abertas.ordens : []) if (typeof o?.para === "string") (abertasPor[o.para] ||= []).push(o);
  const nomes = [...new Set([...Object.keys(situacao?.saldos || {}), ...Object.keys(canais)])].sort().filter((ag) => !pergunta.agente || ag === pergunta.agente);
  const agentes: Record<string, unknown> = {};
  for (const ag of nomes) {
    const s = situacao?.saldos?.[ag] && typeof situacao.saldos[ag] === "object" ? situacao.saldos[ag] : {}, c = canais[ag] || null;
    const naJanela = vigente && Object.prototype.hasOwnProperty.call(agentesJanela, ag);
    const s24 = inteiro(s.saldo_24h), sorc = inteiro(s.saldo_orcamento), sjan = inteiro(s.saldo_janela), intervalo = inteiro(c?.intervalo_min), limite = inteiro(c?.limite_dia);
    const ult = naJanela ? ms(c?.ultimo_acionamento_na_janela_em) : null, nJan = naJanela ? inteiro(c?.acionamentos_na_janela) ?? 0 : null;
    const fimIntervalo = ult !== null && intervalo !== null ? ult + intervalo * 60000 : null, libera = ms(s.libera_em);
    const minhas = (abertasPor[ag] || []).map((o) => ({ codigo: o.codigo, tarefa: o.tarefa, estado: o.estado, expira_em: iso(o.expira_em),
      ...(typeof o.finalidade === "string" ? { finalidade: o.finalidade } : {}) }));
    const out: Record<string, any> = {
      na_janela: naJanela, escopo: naJanela ? escopo : null,
      pode_acionar: s.pode === true, motivo: s.motivo ?? null, detalhe: s.detalhe ?? null,
      bloqueado: s.bloqueado === true, motivo_bloqueio: s.motivo_bloqueio ?? null,
      janela: { quantidade: inteiro(s.quantidade_janela), usados: inteiro(s.usados_janela), saldo: sjan },
      rolante_24h: { teto: inteiro(s.teto_24h), usados: inteiro(s.usados_24h), saldo: s24, libera_em: iso(s.libera_em), proximo_libera_em: iso(s.proximo_libera_em) },
      saldo: num(s.saldo),
      canal: { ativo: c?.ativo === true, intervalo_min: intervalo, limite_por_janela: limite, acionamentos_24h: inteiro(c?.acionamentos_24h) },
      intervalo: { ultimo_acionamento_em: ult !== null ? iso(ult) : null, proximo_permitido_em: fimIntervalo !== null ? iso(fimIntervalo) : null,
        fim_do_intervalo_em: fimIntervalo !== null ? iso(fimIntervalo) : null, aguardar_min: fimIntervalo !== null && fimIntervalo > t ? Math.ceil((fimIntervalo - t) / 60000) : 0, observacao: null },
      custo: { brl_por_acionamento: num(s.custo_brl_acionamento), orcamento_brl_24h: num(s.orcamento_brl_24h), gasto_brl_24h: num(s.gasto_brl_24h),
        saldo_orcamento_acionamentos: sorc, natureza: "estimativa" },
      ordens_abertas: minhas,
    };
    if (tarefa) {
      // cada impedimento que a Central confere para uma ordem emitida AGORA (avaliar + acionar_checar + gatilho), no vocabulário do contrato
      const tem = new Set<string>();
      if (s.bloqueado === true) tem.add("bloqueado");
      if (s.motivo === "politica" || (naJanela && (!c || c.ativo !== true || c.tipo === "consulta"))) tem.add("politica");   // sem política válida; canal desligado/de consulta com a janela aberta
      if (sorc === 0 && s24 !== 0) tem.add("orcamento");
      if (!vigente) tem.add("sem_janela");
      else if (!naJanela || (escopo && !escopo.includes(tarefa))) tem.add("nova_janela");                                   // a janela vigente não cobre o agente ou a tarefa
      if (naJanela && (sjan === 0 || (limite !== null && nJan !== null && nJan >= limite))) tem.add("janela");               // quantidade da janela ou limite do canal na janela
      if (naJanela && !util(t)) tem.add("validade");
      // item 4: com finalidade, só a MESMA finalidade é duplicata (ordem da leitura sem finalidade conta sempre: falha fechada)
      // v16: lista de ordens ilegível (fila do D4 indisponível ou fora do formato) conta como duplicata — não se libera sem conferir
      if (!abertasLegivel || minhas.some((o: any) => o.tarefa === tarefa && (!finalidade || typeof o.finalidade !== "string" || o.finalidade === finalidade))) tem.add("duplicata");
      if (s24 === 0) tem.add("teto_24h");
      if (naJanela && fimIntervalo !== null && fimIntervalo > t) tem.add("intervalo");
      if (s.pode !== true && tem.size === 0) tem.add("politica");                                                              // recusa do banco sem explicação nos campos
      let motivo: string | null = PRECEDENCIA.find((m) => tem.has(m)) ?? null, proximo: number | null = null;
      if (!motivo) proximo = t;
      else if ([...tem].every((m) => COM_HORA.includes(m))) {
        proximo = Math.max(...[...tem].map((m) => (m === "intervalo" ? fimIntervalo! : libera ?? Infinity)));
        if (!Number.isFinite(proximo) || fim === null || proximo >= fim || !util(proximo)) { proximo = null; motivo = "validade"; }   // só libera com a janela já fechada, ou sem a validade mínima
      }
      out.pode_emitir_agora = motivo === null; out.elegibilidade_motivo = motivo; out.proximo_elegivel_em = proximo === null ? null : iso(proximo);
      out.impedimentos = [...tem];   // para os testes de paridade; a projeção do D3 não o publica
    }
    agentes[ag] = out;
  }
  return { lido_em: iso(agora), janela, agentes, ordens_no_periodo: leitura?.ordens_no_periodo ?? null,
    ultimas_janelas: (Array.isArray(situacao?.ultimas) ? situacao.ultimas : []).slice(0, 5).map((x: any) => ({ codigo: x?.janela ?? null, versao: x?.versao ?? null,
      inicio: iso(x?.inicio), fim: iso(x?.fim), encerrada_em: iso(x?.encerrada_em), motivo: x?.motivo ?? null, agentes: x?.agentes ?? {}, escopo: x?.escopo ?? null })) };
}

/** v16: categorias VIVAS do D4 (as que a trava emitir_unico/abertas_chave conta). Superada, vencida, encerrada e controle não contam. */
export const VIVAS_D4 = ["pendente_valida", "em_andamento", "duplicada", "impedida", "sem_validade_legado"];
/**
 * Converte a fila classificada do D4 (pts_central_fila, FILA-D4/2) no formato de pts_central_leitura('abertas'): {total, ordens}.
 * Fila ilegível → null: resumoJanela então marca "duplicata" (falha fechada), nunca libera a emissão sem conferir.
 */
export function abertasDaFila(fila: any): { total: number; ordens: any[] } | null {
  if (!fila || fila.versao !== "FILA-D4/2" || !Array.isArray(fila.itens)) return null;
  const ordens = fila.itens.filter((i: any) => VIVAS_D4.includes(i?.categoria)).map((i: any) => ({ codigo: i.codigo, para: i.para, tarefa: i.tarefa, tipo: i.tipo,
    finalidade: typeof i.finalidade === "string" ? i.finalidade : undefined, estado: i.estado, criada_em: i.criada_em, expira_em: i.expira_em }));
  return { total: ordens.length, ordens };
}
