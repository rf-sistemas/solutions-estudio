// Leitura da janela de acionamento para a coordenação (DEV102, notas 364–373): a Joana precisava conferir janela, validade, saldo, intervalo
// e custo ANTES de emitir, e a Central só expunha isso no painel do titular. Aqui só se ORGANIZA o que o banco já calcula
// (pts_central_janela('situacao') e pts_central('painel')): nenhuma regra é decidida neste arquivo — quem decide continua sendo o banco
// (acionar_checar, avaliar e o gatilho acionamento_guarda). Só leitura; lista fechada de campos; nada de credencial, URL ou token.
// deno-lint-ignore-file no-explicit-any
export const VALIDADE_MINIMA_MIN = 25;   // referência do que acionar_checar exige de validade restante (config central_validade_min_min no HML em 19/12/2026)
const num = (v: any) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const iso = (v: any) => { const d = new Date(v); return v && !Number.isNaN(d.getTime()) ? d.toISOString().replace(/\.\d+Z$/, "Z") : null; };
const texto = (v: any, n = 300) => (typeof v === "string" ? v.slice(0, n) : null);
export function resumoJanela(situacao: any, painel: any, agora: Date) {
  const ab = situacao?.aberta || null, t = agora.getTime(), fim = ab ? new Date(ab.fim).getTime() : NaN;
  const restam = ab && Number.isFinite(fim) ? Math.floor((fim - t) / 60000) : null, vigente = restam !== null && restam > 0;
  const janela = ab ? { aberta: vigente, codigo: texto(ab.janela, 40), versao: texto(ab.versao, 20), inicio: iso(ab.inicio), fim: iso(ab.fim), minutos_restantes: restam,
      escopo: Array.isArray(ab.escopo) ? ab.escopo.filter((x: any) => typeof x === "string").slice(0, 20) : null,
      agentes: ab.agentes && typeof ab.agentes === "object" ? Object.fromEntries(Object.entries(ab.agentes).filter(([, q]) => num(q) !== null).slice(0, 10)) : {},
      teto24: ab.teto24 && typeof ab.teto24 === "object" ? Object.fromEntries(Object.entries(ab.teto24).filter(([, q]) => num(q) !== null).slice(0, 10)) : {},
      // uma ordem emitida agora vale até o fim da janela; a Central só aciona com pelo menos VALIDADE_MINIMA_MIN de validade restante
      aceita_ordem_nova: vigente && (restam as number) >= VALIDADE_MINIMA_MIN, validade_minima_min: VALIDADE_MINIMA_MIN }
    : { aberta: false, codigo: null, minutos_restantes: null, aceita_ordem_nova: false, validade_minima_min: VALIDADE_MINIMA_MIN };
  const canais: Record<string, any> = {}; for (const c of Array.isArray(painel?.canais) ? painel.canais : []) if (typeof c?.agente === "string") canais[c.agente] = c;
  const ultimo: Record<string, number> = {};   // último acionamento por agente, lido da atividade real das ordens
  for (const o of Array.isArray(painel?.ordens) ? painel.ordens : []) for (const a of Array.isArray(o?.atividade) ? o.atividade : [])
    if (a?.fase === "acionamento" && typeof o?.para === "string") { const e = new Date(a.em).getTime(); if (Number.isFinite(e) && e > (ultimo[o.para] || 0)) ultimo[o.para] = e; }
  const nomes = [...new Set([...Object.keys(situacao?.saldos || {}), ...Object.keys(canais)])].sort(), agentes: Record<string, unknown> = {};
  for (const ag of nomes) {
    const s = situacao?.saldos?.[ag] || {}, c = canais[ag] || {}, intervalo = num(c.intervalo_min), u = ultimo[ag] || null;
    const proximo = u && intervalo !== null ? u + intervalo * 60000 : null, naJanela = !!(ab && ab.agentes && ag in ab.agentes && vigente);
    agentes[ag] = {
      na_janela: naJanela, escopo: naJanela ? janela.escopo : null,
      pode_acionar: s.pode === true, motivo: texto(s.motivo, 40), detalhe: texto(s.detalhe),
      bloqueado: s.bloqueado === true, motivo_bloqueio: texto(s.motivo_bloqueio),
      janela: { quantidade: num(s.quantidade_janela), usados: num(s.usados_janela), saldo: num(s.saldo_janela) },
      rolante_24h: { teto: num(s.teto_24h), usados: num(s.usados_24h), saldo: num(s.saldo_24h), libera_em: iso(s.libera_em), proximo_libera_em: iso(s.proximo_libera_em) },
      saldo: num(s.saldo),
      canal: { ativo: c.ativo === true, intervalo_min: intervalo, limite_por_janela: num(c.limite_dia), acionamentos_24h: num(c.acionamentos_24h) },
      intervalo: { ultimo_acionamento_em: u ? iso(u) : null, proximo_permitido_em: proximo ? iso(proximo) : null, aguardar_min: proximo && proximo > t ? Math.ceil((proximo - t) / 60000) : 0,
        observacao: u ? null : "nenhum acionamento na atividade lida (últimos dias): sem espera conhecida" },
      custo: { brl_por_acionamento: num(s.custo_brl_acionamento), orcamento_brl_24h: num(s.orcamento_brl_24h), gasto_brl_24h: num(s.gasto_brl_24h), saldo_orcamento_acionamentos: num(s.saldo_orcamento) },
    };
  }
  return { lido_em: iso(agora), fonte: "banco da Central (pts_central_janela situacao + pts_central painel); quem decide o acionamento é o banco, esta leitura não autoriza nada",
    janela, agentes,
    ultimas_janelas: (Array.isArray(situacao?.ultimas) ? situacao.ultimas : []).slice(0, 5).map((x: any) => ({ codigo: texto(x.janela, 40), inicio: iso(x.inicio), fim: iso(x.fim), encerrada_em: iso(x.encerrada_em), motivo: texto(x.motivo, 200), agentes: x.agentes && typeof x.agentes === "object" ? x.agentes : {}, escopo: Array.isArray(x.escopo) ? x.escopo.slice(0, 20) : null })) };
}
