// D4 · DEV102 (segunda missão) · Entrega 1 — classificação da fila de ordens da Central (SÓ LEITURA).
// Entrada: o que pts_central('painel') já devolve (ordens com atividade). Saída: cada ordem numa categoria, com o motivo e,
// quando houver, a ordem que a explica. NÃO altera, cancela nem reemite nada: o histórico fica como está no banco.
// Compatível com o MCP do D1 (mcp-estudio v2.5/2.6, commit 41522391): mesma entrada que central_janela/resumoJanela usa.
//
// Categorias (a primeira regra que vale ganha, nesta ordem):
//   encerrada  estado concluida | cancelada | recusada (não é fila)
//   controle   ordem de controle (reabrir/cancelar) — não é fila
//   superada   ordem ainda aberta (pendente, acionada ou impedida) para a qual existe ordem POSTERIOR com a mesma chave
//              (agente + tarefa + finalidade) que já foi CONCLUÍDA: a entrega posterior tornou esta sem objeto
//   vencida    pendente ou acionada (sem "recebida") com expira_em OFICIAL (o da ORD/1 assinada) no passado
//   sem_validade_legado  pendente sem expira_em (antes da v5.6). NÃO é declarada vencida: a validade de 48 h é só uma PROPOSTA
//              do D4 (campo vencimento_proposto), separada da validade oficial; decide o Renato
//   impedida   estado impedida e ainda não superada (precisa de retomada assinada, nova ordem ou decisão)
//   duplicada  mais de uma ordem viva com a mesma chave: fica a PRINCIPAL (a mais adiantada; empate = a mais nova) e as outras
//              são duplicadas dela
//   em_andamento  acionada (dentro da validade), recebida ou em_execucao — e é a principal da chave
//   pendente_valida  pendente, dentro da validade, principal da chave. Campo "aguarda" diz o que falta para acionar
//
// Chave de duplicidade: para | tarefa | finalidade. finalidade = marca "[finalidade: xxx]" no início do texto, se houver;
// senão o tipo da ordem (executar, revisar, auditar, informar, parar). Assim "executar" original e "executar" de correção
// só colidem se as duas estiverem vivas ao mesmo tempo; a correção pode levar "[finalidade: correcao-1]" para ficar separada.
// deno-lint-ignore-file no-explicit-any

export const VALIDADE_PROPOSTA_LEGADO_H = 48;   // PROPOSTA (não oficial) para ordens antigas sem expira_em; ordem_emitir aceita ≤ 48 h
export const VERSAO_CLASSIFICADOR = "FILA-D4/3";
export const SILENCIO_MIN = 120;   // recebida/em execução sem fase nova por 2 h = sessão possivelmente perdida (o laboratório do D8 usa 120 min de execução)
const ENCERRADAS = new Set(["concluida", "cancelada", "recusada"]);
const VIVAS = new Set(["pendente", "acionada", "recebida", "em_execucao", "impedida"]);
const AVANCO = { pendente: 0, impedida: 0, acionada: 1, recebida: 2, em_execucao: 3 };
// v16 final (item 6): espaço só ASCII, idêntico ao SQL d4_finalidade (o \s do JS aceitava NBSP e o do Postgres não → chaves diferentes)
const RE_FIN = /^[ \t\n\r\f\v]*\[finalidade:[ \t\n\r\f\v]*([a-z0-9][a-z0-9_-]{0,39})[ \t\n\r\f\v]*\]/i;

const ms = (v) => { if (v === null || v === undefined || v === "") return null; const t = Date.parse(v); return Number.isNaN(t) ? null : t; };
const iso = (t) => (t === null ? null : new Date(t).toISOString().replace(/\.\d+Z$/, "Z"));
export const finalidadeDe = (o) => {
  const m = typeof o?.texto === "string" ? o.texto.match(RE_FIN) : null;
  return m ? m[1].toLowerCase() : (typeof o?.tipo === "string" ? o.tipo : "?");
};
export const chaveDe = (o) => `${o?.para ?? "?"}|${o?.tarefa ?? "-"}|${finalidadeDe(o)}`;
const recebeu = (o) => (Array.isArray(o?.atividade) ? o.atividade : []).some((a) => a?.fase === "recebida" || a?.fase === "sessao_iniciada");
const concluidaEm = (o) => {
  const fs = (Array.isArray(o?.atividade) ? o.atividade : []).filter((a) => a?.fase === "conclusao").map((a) => ms(a.em)).filter((x) => x !== null);
  return fs.length ? Math.max(...fs) : ms(o?.atualizada_em);
};
const ordemNum = (o) => (Number.isFinite(o?.id) ? o.id : ms(o?.criada_em) ?? 0);   // id cresce com a emissão; sem id, a hora

/** validade OFICIAL (expira_em da ordem assinada) ou, no legado sem expira_em, a PROPOSTA de 48 h (marcada como proposta) */
export function venceEm(o) {
  const e = ms(o?.expira_em); if (e !== null) return { em: e, legado: false };
  const c = ms(o?.criada_em); return { em: null, legado: true, proposto: c === null ? null : c + VALIDADE_PROPOSTA_LEGADO_H * 3600e3 };
}

/**
 * @param {any} painel  retorno de pts_central('painel') ({ordens:[...], canais:[...]}) ou só o array de ordens
 * @param {Date} agora
 * @param {{ janela?: any, saldos?: any, silencioMin?: number }} [opc]  janela aberta e saldos (pts_central_janela situacao.aberta / .saldos), para "aguarda"
 */
export function classificarFila(painel, agora = new Date(), opc = {}) {
  const t = agora.getTime();
  const ordens = (Array.isArray(painel) ? painel : Array.isArray(painel?.ordens) ? painel.ordens : []).filter((o) => o && typeof o === "object");
  const canais = new Map((Array.isArray(painel?.canais) ? painel.canais : []).map((c) => [c.agente, c]));
  const jan = opc.janela && ms(opc.janela.fim) > t ? opc.janela : null;
  const res = new Map();
  const marca = (o, categoria, motivo, extra = {}) => res.set(o, { codigo: o.codigo ?? null, para: o.para ?? null, tarefa: o.tarefa ?? null, tipo: o.tipo ?? null,
    finalidade: finalidadeDe(o), chave: chaveDe(o), estado: o.estado ?? null, criada_em: iso(ms(o.criada_em)), expira_em: iso(ms(o.expira_em)),
    categoria, motivo, ...extra });

  // 1. encerradas e controle
  for (const o of ordens) {
    if (o.tipo === "controle" || o.classe === "reabrir" || o.classe === "cancelar") marca(o, "controle", "ordem de controle (" + (o.classe || "controle") + ")");
    else if (ENCERRADAS.has(o.estado)) marca(o, "encerrada", "estado " + o.estado);
    else if (!VIVAS.has(o.estado)) marca(o, "desconhecida", "estado fora do contrato: " + String(o.estado));
  }
  const abertas = ordens.filter((o) => !res.has(o));
  const concluidas = ordens.filter((o) => o.estado === "concluida" && o.tipo !== "controle");

  // 2. superada: há ordem POSTERIOR da mesma chave já concluída
  for (const o of abertas) {
    if (!["pendente", "acionada", "impedida"].includes(o.estado)) continue;   // recebida/em_execucao: o agente já está nela
    const k = chaveDe(o), depois = concluidas.filter((c) => chaveDe(c) === k && ordemNum(c) > ordemNum(o)).sort((a, b) => ordemNum(b) - ordemNum(a));
    if (depois.length) marca(o, "superada", `a ordem posterior ${depois[0].codigo} (mesma chave) já foi concluída em ${iso(concluidaEm(depois[0]))}`, { superada_por: depois[0].codigo });
  }
  // 3. vencida
  for (const o of abertas) {
    if (res.has(o)) continue;
    if (o.estado === "pendente" || (o.estado === "acionada" && !recebeu(o))) {
      const v = venceEm(o);
      if (v.legado) marca(o, "sem_validade_legado", "ordem sem validade oficial (anterior à v5.6); fora da fila até decisão", { vencimento_proposto: iso(v.proposto),
        proposta_vencida: v.proposto !== null && v.proposto <= t, base_do_vencimento: `PROPOSTA D4: criada_em + ${VALIDADE_PROPOSTA_LEGADO_H} h (não é a validade oficial)` });
      else if (v.em <= t) marca(o, "vencida", "validade oficial vencida em " + iso(v.em) +
        "; o banco ainda mostra '" + o.estado + "' porque nada muda o estado de uma ordem que vence sem acionamento", { vencida_em: iso(v.em), base_do_vencimento: "expira_em da ordem assinada (oficial)" });
    }
  }
  // 4. impedida
  for (const o of abertas) {
    if (res.has(o) || o.estado !== "impedida") continue;
    const imp = (Array.isArray(o.atividade) ? o.atividade : []).filter((a) => a?.fase === "impedimento").pop();
    marca(o, "impedida", "impedimento: " + String(imp?.detalhe ?? "sem detalhe").slice(0, 300), { impedida_em: iso(ms(imp?.em)) });
  }
  // 5. duplicada × principal entre as vivas que sobraram
  const grupos = new Map();
  for (const o of abertas) { if (res.has(o)) continue; const k = chaveDe(o); (grupos.get(k) || grupos.set(k, []).get(k)).push(o); }
  for (const [k, g] of grupos) {
    g.sort((a, b) => (AVANCO[b.estado] ?? 0) - (AVANCO[a.estado] ?? 0) || ordemNum(b) - ordemNum(a));
    const principal = g[0];
    for (const o of g.slice(1)) marca(o, "duplicada", `mesma chave (${k}) que ${principal.codigo}, que fica como principal`, { duplicada_de: principal.codigo });
    if (principal.estado === "pendente") {
      const c = canais.get(principal.para), aguarda = [];
      if (opc.saldos?.[principal.para]?.bloqueado === true) aguarda.push("rotina do próprio agente (bloqueado na Central por decisão: a Central não o aciona; ele lê a ordem em GET /pts/v1/ordens)");
      else if (!jan || !(jan.agentes && principal.para in jan.agentes)) aguarda.push("janela aberta que liste o agente");
      else if (Array.isArray(jan.escopo) && !jan.escopo.includes(principal.tarefa)) aguarda.push("tarefa fora do escopo da janela");
      if (!c) aguarda.push("canal do agente"); else if (c.tipo === "consulta") aguarda.push("canal de consulta não aciona");
      const v = venceEm(principal);
      marca(principal, "pendente_valida", "pendente e dentro da validade", { vence_em: iso(v.em), aguarda, duplicatas: g.length - 1 });
    } else {
      const v = venceEm(principal), aviso = v.em !== null && v.em <= t ? "validade já passou, mas o agente já recebeu: a execução segue" : null;
      // sessão parada (3ª missão): recebida/em execução sem nenhuma fase nova há mais que o prazo de silêncio — a Central não tem vigia para isso
      const ult = Math.max(...(Array.isArray(principal.atividade) ? principal.atividade : []).map((x) => ms(x?.em) ?? 0), ms(principal.atualizada_em) ?? 0, ms(principal.criada_em) ?? 0);
      const silencio = opc.silencioMin ?? SILENCIO_MIN, parada = principal.estado !== "acionada" && t - ult > silencio * 60000;
      marca(principal, "em_andamento", "estado " + principal.estado, { duplicatas: g.length - 1, ...(aviso ? { aviso } : {}),
        ...(parada ? { parada: true, sem_fase_desde: iso(ult), aviso_parada: `sem fase nova há mais de ${silencio} min: a sessão pode ter caído` } : {}) });
    }
  }
  const NECESSARIAS = new Set(["pendente_valida", "em_andamento", "impedida"]);
  const itens = ordens.map((o) => { const i = res.get(o); i.necessaria = NECESSARIAS.has(i.categoria); return i; });
  const contagem = {}; for (const i of itens) contagem[i.categoria] = (contagem[i.categoria] || 0) + 1;
  const fila = itens.filter((i) => i.categoria === "pendente_valida");
  return { versao: VERSAO_CLASSIFICADOR, lido_em: iso(t), contagem, fila_real: fila.map((i) => i.codigo),
    pendentes_no_banco: ordens.filter((o) => o.estado === "pendente").length, itens,
    aviso: "classificação derivada, só leitura: nenhuma ordem foi alterada, cancelada ou reemitida; o histórico do banco é a fonte" };
}

/** antes de emitir: a ordem nova colidiria com alguma viva? (mesma chave; ignora vencidas, superadas e encerradas) */
export function conferirDuplicidade(painel, nova, agora = new Date()) {
  const c = classificarFila(painel, agora), k = chaveDe(nova);
  const vivas = c.itens.filter((i) => i.chave === k && ["pendente_valida", "em_andamento", "duplicada", "impedida"].includes(i.categoria));
  return { chave: k, duplicaria: vivas.length > 0, ordens: vivas.map((i) => ({ codigo: i.codigo, categoria: i.categoria, estado: i.estado })),
    recomendacao: vivas.length ? "NÃO EMITIR: " + vivas.map((i) => `${i.codigo} (${i.categoria})`).join(", ") + (vivas.some((i) => i.categoria === "impedida") ? "; ordem impedida se retoma com ordem_retomar" : "")
      : "pode emitir: nenhuma ordem viva com a mesma chave" };
}
