// Leitura da janela de acionamento para a coordenação (DEV102; parecer D3 d4e3e68 §2, critérios CS-1..CS-6; nota 375).
// Só ORGANIZA o que o banco já devolve em pts_central_janela('situacao') e pts_central('painel'); quem decide o acionamento continua sendo
// o banco (avaliar, acionar_checar e o gatilho acionamento_guarda). A decisão "pode acionar agora" é a MESMA conta que a Central faz para
// uma ordem emitida agora (teste CS-5 compara com a Central caso a caso). Só leitura; lista fechada de campos; texto livre higienizado.
// deno-lint-ignore-file no-explicit-any
export const VALIDADE_MINIMA_MIN = 25;   // o que acionar_checar exige de validade restante (config central_validade_min_min = 25 no HML em 19/12/2026)
export const DIAS_PAINEL = 3;            // ordem acionada nas últimas 24 h foi criada há no máximo 48 h (validade ≤ 48 h): 3 dias cobre todas
const LIMITE_PAINEL = 200;               // o painel devolve no máximo 200 ordens; se vier cheio, a leitura pode estar incompleta
const ENCERRADAS = ["concluida", "cancelada", "recusada"], CONTROLE = ["reabrir", "cancelar"];
const MOTIVOS = ["bloqueado", "teto_24h", "orcamento", "sem_janela", "janela", "politica"];   // códigos que o banco usa em _central_saldo
const RE = { ord: /^ORD-\d{8}-[0-9A-Z]{8}$/, tsk: /^TSK-\d{8}-[0-9A-Z]{6}$/, ag: /^[a-z0-9][a-z0-9-]{0,39}$/, estado: /^[a-z_]{1,20}$/ };
// ---- higiene (CS-2): texto livre nunca sai com endereço, token, chave ou sequência longa que possa ser segredo ----
export function limpo(v: any, n = 300): string | null {
  if (typeof v !== "string") return null;
  return v.replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\b[a-z][a-z0-9+.-]{1,20}:\/\/\S*/gi, "[endereço removido]")                           // qualquer URL com esquema
    .replace(/\b[a-z0-9-]+(?:\.[a-z0-9-]+)+(?::\d+)?\/\S*/gi, "[endereço removido]")                  // host/caminho sem esquema (um ponto basta)
    .replace(/\bBearer\s+\S+/gi, "Bearer [removido]")
    .replace(/\beyJ[\w-]{4,}\.[\w-]{4,}\.?[\w-]*/g, "[removido]")                                    // JWT
    .replace(/\b(?:sb[pa]?_|sk-|ghp_|gho_|ghs_|github_pat_|rtn_|xox[a-z]-)[\w-]+/gi, "[removido]")      // prefixos de credencial conhecidos
    .replace(/[A-Za-z0-9+/=_-]{32,}/g, "[removido]")                                                 // sequência longa (hex, base64, chave)
    .slice(0, n);
}
const num = (v: any) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const inteiro = (v: any) => (Number.isInteger(v) && v >= 0 && v <= 1e6 ? v : null);
const iso = (v: any) => { if (v === null || v === undefined || v === "") return null; const d = new Date(v); return Number.isNaN(d.getTime()) ? null : d.toISOString().replace(/\.\d+Z$/, "Z"); };
const ms = (v: any) => { const d = iso(v); return d ? Date.parse(d) : null; };
const codigo = (v: any, re: RegExp) => (typeof v === "string" && re.test(v) ? v : null);
const escopoDe = (v: any) => (Array.isArray(v) ? v.filter((x) => typeof x === "string" && RE.tsk.test(x)).slice(0, 20) : null);
const porAgente = (v: any) => { const o: Record<string, number> = {}; if (v && typeof v === "object" && !Array.isArray(v)) for (const [k, q] of Object.entries(v)) if (RE.ag.test(k) && inteiro(q) !== null && Object.keys(o).length < 10) o[k] = q as number; return o; };
export type Pergunta = { agente?: string; tarefa?: string };
export function resumoJanela(situacao: any, painel: any, agora: Date, pergunta: Pergunta = {}) {
  const t = agora.getTime(), ab = situacao?.aberta && typeof situacao.aberta === "object" ? situacao.aberta : null;
  const fim = ab ? ms(ab.fim) : null, ini = ab ? ms(ab.inicio) : null, restam = fim !== null ? Math.floor((fim - t) / 60000) : null, vigente = fim !== null && fim > t;
  const agentesJanela = ab ? porAgente(ab.agentes) : {}, escopo = ab ? escopoDe(ab.escopo) : null;
  const janela = ab ? { aberta: vigente, codigo: codigo(ab.janela, RE.ord), versao: limpo(ab.versao, 20), inicio: iso(ab.inicio), fim: iso(ab.fim), minutos_restantes: restam,
      escopo, agentes: agentesJanela, teto24: porAgente(ab.teto24),
      aceita_ordem_nova: vigente && fim! - t >= VALIDADE_MINIMA_MIN * 60000, validade_minima_min: VALIDADE_MINIMA_MIN,
      aceita_ordem_nova_ate: fim !== null ? iso(fim - VALIDADE_MINIMA_MIN * 60000) : null }
    : { aberta: false, codigo: null, minutos_restantes: null, aceita_ordem_nova: false, validade_minima_min: VALIDADE_MINIMA_MIN };
  const canais: Record<string, any> = {}; for (const c of Array.isArray(painel?.canais) ? painel.canais : []) if (typeof c?.agente === "string" && RE.ag.test(c.agente)) canais[c.agente] = c;
  const ordens = Array.isArray(painel?.ordens) ? painel.ordens : [], incompleto = ordens.length >= LIMITE_PAINEL || !painel || !Array.isArray(painel?.ordens);
  // acionamentos desde o início da janela, por agente (a mesma contagem de acionar_checar: toda fase "acionamento" com em ≥ início)
  const desdeIni: Record<string, { n: number; ult: number | null }> = {}, abertas: Record<string, any[]> = {};
  for (const o of ordens) {
    const para = typeof o?.para === "string" && RE.ag.test(o.para) ? o.para : null; if (!para) continue;
    for (const a of Array.isArray(o?.atividade) ? o.atividade : []) { const e = ms(a?.em);
      if (a?.fase === "acionamento" && e !== null && ini !== null && e >= ini) { const d = desdeIni[para] ||= { n: 0, ult: null }; d.n++; if (d.ult === null || e > d.ult) d.ult = e; } }
    const exp = ms(o?.expira_em), estado = codigo(o?.estado, RE.estado);
    if (estado && !ENCERRADAS.includes(estado) && !CONTROLE.includes(o?.classe) && (exp === null || exp > t))
      (abertas[para] ||= []).push({ codigo: codigo(o?.codigo, RE.ord), tarefa: codigo(o?.tarefa, RE.tsk), tipo: codigo(o?.tipo, /^[a-z]{1,20}$/), estado, criada_em: iso(o?.criada_em), expira_em: iso(o?.expira_em) });
  }
  const tarefa = pergunta.tarefa && RE.tsk.test(pergunta.tarefa) ? pergunta.tarefa : null;
  const nomes = [...new Set([...Object.keys(situacao?.saldos || {}).filter((k) => RE.ag.test(k)), ...Object.keys(canais)])].sort().filter((ag) => !pergunta.agente || ag === pergunta.agente);
  const agentes: Record<string, unknown> = {};
  for (const ag of nomes) {
    const s = situacao?.saldos?.[ag] && typeof situacao.saldos[ag] === "object" ? situacao.saldos[ag] : {}, c = canais[ag] || null;
    const intervalo = inteiro(c?.intervalo_min), limite = inteiro(c?.limite_dia), d = desdeIni[ag] || { n: 0, ult: null }, naJanela = vigente && ag in agentesJanela;
    const s24 = inteiro(s.saldo_24h), sorc = inteiro(s.saldo_orcamento), sjan = inteiro(s.saldo_janela), custo = num(s.custo_brl_acionamento), orc = num(s.orcamento_brl_24h);
    const fimIntervalo = d.ult !== null && intervalo !== null ? d.ult + intervalo * 60000 : null;
    // ---- decisão para uma ordem emitida AGORA (CS-5): cada limite que a Central confere, na ordem em que ela confere ----
    const motivos: { codigo: string; detalhe: string; libera_em: string | null }[] = [], m = (codigo: string, detalhe: string, libera: number | null = null) => motivos.push({ codigo, detalhe, libera_em: libera === null ? null : iso(libera) });
    // os limites do saldo, TODOS (o banco só informa o primeiro em "motivo"): bloqueio, teto 24 h, orçamento, janela, quantidade da janela
    if (s.bloqueado === true) m("bloqueado", "agente bloqueado pela política: " + (limpo(s.motivo_bloqueio) || "sem motivo registrado"));
    if (s24 === 0) m("teto_24h", "teto das últimas 24 h atingido", ms(s.libera_em));
    if (sorc === 0 && s24 !== 0) m("orcamento", "orçamento das 24 h esgotado ou zero", custo && orc !== null && orc >= custo ? ms(s.proximo_libera_em) : null);
    if (!naJanela) m("sem_janela", "sem janela aberta que liste o agente");
    else if (sjan === 0) m("janela", `quantidade autorizada na janela já usada (${inteiro(s.usados_janela)} de ${inteiro(s.quantidade_janela)})`);
    if (s.pode !== true && motivos.length === 0) m(MOTIVOS.includes(s.motivo) ? s.motivo : "politica", limpo(s.detalhe) || "o banco não liberou o agente");   // qualquer recusa que não se explique pelos campos
    if (s.pode === true && motivos.length) m("politica", "o banco libera, mas os campos do saldo indicam limite: leitura inconsistente");
    if (naJanela && escopo && tarefa && !escopo.includes(tarefa)) m("escopo", `a tarefa ${tarefa} está fora do escopo da janela`);
    if (!c) m("canal", "agente sem canal");
    else if (c.ativo !== true || c.tipo === "consulta") m("canal", "canal desligado ou de consulta");
    if (naJanela && fim! - t < VALIDADE_MINIMA_MIN * 60000) m("validade", `a janela termina em menos de ${VALIDADE_MINIMA_MIN} min: uma ordem nova nasce com validade insuficiente`);
    if (naJanela && limite !== null && d.n >= limite) m("teto_canal", `limite do canal na janela atingido (${d.n} de ${limite})`);
    if (naJanela && fimIntervalo !== null && fimIntervalo > t) m("intervalo", `intervalo mínimo do canal (${intervalo} min) desde o último acionamento`, fimIntervalo);
    const precisaTarefa = naJanela && !!escopo && !tarefa;
    const pode = incompleto ? null : motivos.length === 0 ? (precisaTarefa ? null : true) : false;
    // ---- próximo acionamento efetivamente permitido (CS-3): o mais tarde entre os limites que se liberam sozinhos; null se algum só se resolve com decisão ----
    const definitivos = motivos.filter((x) => x.libera_em === null).map((x) => x.codigo);
    let proximo: number | null = null, porque: string[] = [];
    if (!incompleto && definitivos.length === 0) {
      proximo = Math.max(t, ...motivos.map((x) => Date.parse(x.libera_em!))); porque = motivos.map((x) => x.codigo);
      if (fim === null || proximo > fim - VALIDADE_MINIMA_MIN * 60000) { proximo = null; porque = [...porque, "janela termina antes"]; }
    }
    const minhas = abertas[ag] || [], dup = tarefa ? minhas.filter((o) => o.tarefa === tarefa) : [];
    const recomendacao = dup.length ? `NÃO EMITIR: já existe ordem aberta para ${ag} na tarefa ${tarefa} (${dup.map((o) => o.codigo + " " + o.estado).join(", ")})`
      : pode === true ? "pode emitir: uma ordem emitida agora seria acionada (sujeito à conferência do banco no acionamento)"
      : pode === null ? (incompleto ? "indeterminado: a leitura do painel pode estar incompleta; não emitir sem conferir" : "informe a tarefa: a janela tem escopo")
      : `não emitir agora: ${motivos.map((x) => x.codigo).join(", ")}` + (proximo !== null ? ` (próximo permitido ${iso(proximo)})` : definitivos.length ? " (depende de nova janela ou decisão)" : "");
    agentes[ag] = {
      na_janela: naJanela, escopo: naJanela ? escopo : null,
      decisao: { pode_acionar_agora: pode, para_tarefa: tarefa, motivos, proximo_acionamento_permitido_em: proximo === null ? null : iso(proximo),
        limitado_por: porque, depende_de_decisao: definitivos, recomendacao },
      duplicata: tarefa ? { existe: dup.length > 0, ordens: dup } : null, ordens_abertas: minhas.slice(0, 20),
      bloqueado: s.bloqueado === true, motivo_bloqueio: limpo(s.motivo_bloqueio),
      janela: { quantidade: inteiro(s.quantidade_janela), usados: inteiro(s.usados_janela), saldo: sjan },
      rolante_24h: { teto: inteiro(s.teto_24h), usados: inteiro(s.usados_24h), saldo: s24, libera_em: iso(s.libera_em), proximo_libera_em: iso(s.proximo_libera_em) },
      canal: c ? { ativo: c.ativo === true, tipo: codigo(c.tipo, /^[a-z_]{1,30}$/), intervalo_min: intervalo, limite_por_janela: limite, acionamentos_24h: inteiro(c.acionamentos_24h) } : null,
      intervalo: { acionamentos_na_janela: naJanela ? d.n : null, ultimo_acionamento_na_janela_em: naJanela && d.ult !== null ? iso(d.ult) : null,
        fim_do_intervalo_em: naJanela && fimIntervalo !== null ? iso(fimIntervalo) : null,
        observacao: "fim do intervalo NÃO é o próximo acionamento permitido: veja decisao.proximo_acionamento_permitido_em, que considera todos os limites" },
      custo: {
        configurado: { brl_por_acionamento: custo, orcamento_brl_24h: orc, fonte: "política da Central (valor configurado, não medido)" },
        estimado: { brl_24h: num(s.gasto_brl_24h), saldo_acionamentos_pelo_orcamento: sorc,
          observacao: custo === 0 ? "estimativa = acionamentos × custo configurado; com custo configurado 0 a estimativa não mede gasto" : "estimativa = acionamentos nas 24 h × custo configurado" },
        real: { disponivel: false, brl: null, observacao: "custo real indisponível: o uso da rotina entra na assinatura do Claude e não é exposto por API; o custo de IA do Motor está na ferramenta custos" } },
    };
  }
  return { lido_em: iso(agora), pergunta: { agente: pergunta.agente && RE.ag.test(pergunta.agente) ? pergunta.agente : null, tarefa },
    fonte: "banco da Central (pts_central_janela situacao + pts_central painel); quem decide o acionamento é o banco; esta leitura não autoriza nada",
    leitura_completa: !incompleto, janela, agentes,
    ultimas_janelas: (Array.isArray(situacao?.ultimas) ? situacao.ultimas : []).slice(0, 5).map((x: any) => ({ codigo: codigo(x?.janela, RE.ord), versao: limpo(x?.versao, 20), inicio: iso(x?.inicio), fim: iso(x?.fim),
      encerrada_em: iso(x?.encerrada_em), motivo: limpo(x?.motivo, 200), agentes: porAgente(x?.agentes), escopo: escopoDe(x?.escopo) })) };
}
