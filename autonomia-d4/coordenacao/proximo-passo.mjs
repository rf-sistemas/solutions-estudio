// D4 · DEV102 (segunda missão) · Entregas 2 e 3 — o "próximo passo" da Joana numa tarefa, derivado SÓ do histórico de ordens.
// Por que: a Joana (ChatGPT) perde o contexto entre conversas; se o passo seguinte é calculado do banco a cada vez, uma Joana nova
// retoma exatamente de onde a anterior parou (continuidade), e repetir o cálculo nunca gera ordem duplicada (idempotência).
// Não emite nada: devolve a ação sugerida com os campos da ordem; quem assina e emite continua sendo ordem_emitir.
//
// Ciclo (uma tarefa, rodadas 1..N):
//   1 Joana → D1  executar                  [finalidade: execucao]
//   2 D1 conclui (fase conclusao)           → 3 Joana → D3 auditar   [finalidade: auditoria-N]
//   4 D3 conclui com o parecer no detalhe:  "PARECER: APROVADO …" → fim (levar ao Renato)
//                                           "PARECER: CORRIGIR …" → 5 Joana → D1 executar [finalidade: correcao-N]
//   6 D1 conclui a correção                 → volta ao 3 com a rodada N+1 (nova revisão)
// Ordem viva da etapa → aguardar (ou, se vencida/impedida/superada, o que fazer). Sem parecer reconhecível → pedir decisão.
//
// 4ª missão (parecer D3 0316ba8):
//   H-2 o histórico vem de pts_central_d4('historico_tarefa') (a tarefa inteira, sem corte de dias); sem a marca historico.completo
//       da MESMA tarefa, falha FECHADO (pedir_decisao) — nunca manda reexecutar por ter perdido o começo do ciclo;
//   V-1 conclusão do D1 traz a linha  ENTREGA: repo=<dono/nome> ramo=<ramo> commit=<sha40>
//   V-2 a ordem auditar copia essa linha e cita a execução:  AUDITAR ENTREGA: repo=… ramo=… commit=… execucao=<ORD do D1>
//   V-3 o parecer começa com  PARECER: APROVADO|CORRIGIR ordem=<ORD do auditar> commit=<sha40> parecer=<dono/nome>@<sha40>/<caminho> sha256=<64 hex>
//   V-4 só vale se ordem = a própria ordem, commit = o da V-2 e esse commit = a ENTREGA mais recente do D1 na tarefa; senão decisão
//   V-5 só vale se a conclusão chegou por registro válido do canal direto Ed25519 (opc.autenticidade; até o T3 o Renato pode ligar
//       opc.aceitarSemEd25519, e mesmo assim APROVADO só leva ao Renato — H-6)
//   V-6 antes de encaminhar ao D3: a entrega não pode ter commit de autoria do D3 (opc.autoria); conflito ou dúvida → decisão
// S20-1 (parecer D3 98d7424): o repositório da entrega tem de ser do PROJETO da tarefa. Projeto e repositórios vêm do banco
//       (historico_tarefa → historico.projeto / historico.repositorios); sem eles, ou com outro repositório, falha FECHADO (decisão).
// Conferências que dependem de fora (autoria no git, autenticidade no canal direto) voltam como acao "conferir": quem chama (o laço)
// consulta a porta e recalcula; sem a porta, vira decisão humana.
// deno-lint-ignore-file no-explicit-any
import { classificarFila, finalidadeDe } from "../fila/classificar.mjs";

export const D1 = "dev1-claude", D3 = "desenvolvedor-3", MAX_RODADAS = 3;
const RE_PARECER = /^\s*PARECER:\s*(APROVADO|CORRIGIR)\b/i;
export function lerParecer(detalhe) {
  const m = typeof detalhe === "string" ? detalhe.match(RE_PARECER) : null;
  return m ? m[1].toUpperCase() : null;
}
const RE_ENTREGA = /^\s*ENTREGA:\s*repo=([\w.-]+\/[\w.-]+)\s+ramo=(\S+)\s+commit=([0-9a-f]{40})\s*$/gm;
/** V-1: a ÚLTIMA linha "ENTREGA: repo=… ramo=… commit=<sha40>" do texto (ou null) */
export function lerEntrega(texto) {
  if (typeof texto !== "string") return null;
  const m = [...texto.matchAll(RE_ENTREGA)].pop();
  return m ? { repo: m[1], ramo: m[2], commit: m[3] } : null;
}
const RE_AUDITAR = /AUDITAR ENTREGA:\s*repo=([\w.-]+\/[\w.-]+)\s+ramo=(\S+)\s+commit=([0-9a-f]{40})\s+execucao=(ORD-\d{8}-[0-9A-Z]{8}|ORD-\d+)/;
/** V-2: o vínculo copiado no texto da ordem auditar */
export function lerAuditar(texto) {
  const m = typeof texto === "string" ? texto.match(RE_AUDITAR) : null;
  return m ? { repo: m[1], ramo: m[2], commit: m[3], execucao: m[4] } : null;
}
const RE_PARECER3 = /^\s*PARECER:\s*(APROVADO|CORRIGIR)\s+ordem=(ORD-\d{8}-[0-9A-Z]{8}|ORD-\d+)\s+commit=([0-9a-f]{40})\s+parecer=([\w.-]+\/[\w.-]+)@([0-9a-f]{40})\/(\S+)\s+sha256=([0-9a-f]{64})(?:\s|$)/;
/** V-3: o cabeçalho vinculado do parecer (ou null) */
export function lerParecerVinculado(detalhe) {
  const m = typeof detalhe === "string" ? detalhe.match(RE_PARECER3) : null;
  return m ? { veredito: m[1], ordem: m[2], commit: m[3], repo: m[4], commit_parecer: m[5], caminho: m[6], sha256: m[7] } : null;
}
/** S20-1: null = o repositório é do projeto da tarefa; senão o motivo. `hist` = campo "historico" de historico_tarefa */
export function foraDoProjeto(repo, hist) {
  if (typeof hist?.projeto !== "string" || !Array.isArray(hist.repositorios)) return "o histórico não traz o projeto da tarefa nem os repositórios dele (d4_central_seguro.sql com S20-1)";
  if (!hist.repositorios.length) return `o projeto ${hist.projeto} não tem repositório de entrega declarado`;
  return hist.repositorios.includes(repo) ? null : `o repositório ${repo} não é do projeto ${hist.projeto} (aceito: ${hist.repositorios.join(", ")})`;
}
const conclusao = (o) => (Array.isArray(o.atividade) ? o.atividade : []).filter((a) => a?.fase === "conclusao").pop() || null;

/**
 * @param {any} painel retorno de pts_central('painel')
 * @param {string} tarefa TSK-…
 * @param {Date} agora
 * @returns {{ etapa: string, rodada: number, acao: string, ordem?: any, referencia?: string|null, motivo: string, historico: any[] }}
 */
export function proximoPasso(painel, tarefa, agora = new Date(), opc = {}) {
  const max = opc.maxRodadas ?? MAX_RODADAS;
  const hist = painel?.historico;
  if (opc.exigirHistorico !== false && !(hist && hist.tarefa === tarefa && hist.completo === true))   // H-2: falha fechado
    return { tarefa, etapa: "historico-incompleto", rodada: 0, acao: "pedir_decisao", historico: [],
      motivo: hist?.tarefa === tarefa ? `o histórico da tarefa veio truncado (${hist.total} ordens): não decido sobre ciclo parcial` : "sem o histórico completo da tarefa (pts_central_d4 historico_tarefa): não decido sobre ciclo parcial" };
  const fila = classificarFila(painel, agora, opc);
  const cat = new Map(fila.itens.map((i) => [i.codigo, i]));
  const ordens = (Array.isArray(painel?.ordens) ? painel.ordens : []).filter((o) => o?.tarefa === tarefa && o.tipo !== "controle")
    .sort((a, b) => (a.id ?? 0) - (b.id ?? 0));
  // etapas do ciclo, na ordem: só contam ordens da Joana para D1 (executar) e D3 (auditar) desta tarefa
  const passos = ordens.filter((o) => (o.para === D1 && o.tipo === "executar") || (o.para === D3 && o.tipo === "auditar"))
    .map((o) => ({ o, c: cat.get(o.codigo), fin: finalidadeDe(o) }));
  const historico = passos.map(({ o, c, fin }) => ({ codigo: o.codigo, para: o.para, finalidade: fin, estado: o.estado, categoria: c?.categoria,
    parecer: o.para === D3 && o.estado === "concluida" ? lerParecer(conclusao(o)?.detalhe) : undefined,
    entrega: o.para === D1 && o.estado === "concluida" ? lerEntrega(conclusao(o)?.detalhe) : undefined }));
  const res = (etapa, rodada, acao, motivo, extra = {}) => ({ tarefa, etapa, rodada, acao, motivo, historico, ...extra });
  const emitir = (para, tipo, fin, rodada, etapa, motivo, ref = null) => res(etapa, rodada, "emitir", motivo,
    { ordem: { para, tipo, tarefa, texto: `[finalidade: ${fin}] ` }, referencia: ref });

  // a etapa atual é a da última ordem do ciclo que NÃO está vencida, superada ou duplicada (essas não andam o ciclo)
  const validos = passos.filter(({ c }) => !["vencida", "superada", "duplicada"].includes(c?.categoria));
  const ultimo = validos[validos.length - 1];
  const rodada = Math.max(1, passos.filter(({ o, fin }) => o.para === D3 && /^auditoria-\d+$/.test(fin) && o.estado === "concluida").length + (ultimo?.o.para === D3 && ultimo.o.estado !== "concluida" ? 1 : 0));
  if (!ultimo) {
    const venc = passos.filter(({ c }) => c?.categoria === "vencida").pop();
    return emitir(D1, "executar", "execucao", 1, "1-emitir-d1", venc ? `a ordem ${venc.o.codigo} venceu sem ser acionada: nova ordem` : "tarefa sem ordem de execução");
  }
  const { o, c } = ultimo;
  if (c?.categoria === "impedida") return res("bloqueada", rodada, "resolver_impedimento", `ordem ${o.codigo} impedida: ${c.motivo}`, { referencia: o.codigo,
    opcoes: ["ordem_retomar (se o impedimento foi resolvido)", "pts_pedir_decisao (se depende do Renato)"] });
  if (o.estado !== "concluida") {
    const quem = o.para === D1 ? "D1" : "D3";
    // recuperação (3ª missão): pendente válida que a Central pode acionar agora (emitida antes da janela, adiada, ou o coordenador caiu
    // entre emitir e acionar) → retomar a MESMA ordem, nunca emitir outra
    const ret = Array.isArray(opc.retomaveis) ? opc.retomaveis.find((x) => x.codigo === o.codigo) : null;
    if (c?.categoria === "pendente_valida" && ret?.pode_retomar) return res(o.para === D1 ? "2-aguardar-d1" : "4-aguardar-d3", rodada, "retomar", `a ordem ${o.codigo} está pendente e pode ser acionada agora: retomar (não emitir outra)`, { referencia: o.codigo, id: ret.id });
    if (c?.parada) return res("sessao-parada", rodada, "pedir_decisao", `${quem} recebeu ${o.codigo} e não registra fase desde ${c.sem_fase_desde}: sessão possivelmente perdida (cancelar e reemitir é decisão humana)`, { referencia: o.codigo });
    return res(o.para === D1 ? "2-aguardar-d1" : "4-aguardar-d3", rodada, "aguardar", `${quem} com a ordem ${o.codigo} (${c?.categoria}${c?.aguarda?.length ? ": aguarda " + c.aguarda.join(", ") : ""})`, { referencia: o.codigo });
  }
  if (o.para === D1) {   // D1 concluiu (execução ou correção) → nova auditoria
    const n = passos.filter(({ o: x, fin }) => x.para === D3 && /^auditoria-\d+$/.test(fin) && x.estado === "concluida").length + 1;
    if (n > max) return res("limite", n, "pedir_decisao", `já foram ${max} rodadas de auditoria: levar ao Renato`, { referencia: o.codigo });
    const ent = lerEntrega(conclusao(o)?.detalhe);   // V-1
    if (!ent) return res("entrega-sem-vinculo", n, "pedir_decisao", `a conclusão de ${o.codigo} não traz a linha "ENTREGA: repo=<dono/nome> ramo=<ramo> commit=<sha40>" (V-1): não há o que auditar com vínculo`, { referencia: o.codigo });
    // V-1b (proposta D1, FS-6 do parecer D3 sobre 63a50e3): com opc.conferirConclusao (protocolo/maestro/ciclo/entrega.mjs) a linha
    // também passa por E-2..E-7 (uma só entrega, repositório de execução do escopo, ramo da própria ordem, ponta do ramo). Sem a opção,
    // o comportamento é o de hoje.
    if (opc.conferirConclusao) {
      const cf = opc.conferirConclusao(conclusao(o)?.detalhe, { lerEntrega }, { escopo: opc.escopo, ordem: o.codigo, pontas: opc.pontas });
      if (!cf.ok) return res("entrega-fora-do-padrao", n, "pedir_decisao", `a entrega de ${o.codigo} não passa no padrão ENTREGA (${cf.erros.join("; ")}) (V-1b)`, { referencia: o.codigo });
    }
    const fp = foraDoProjeto(ent.repo, hist);        // S20-1: vale sempre, com ou sem o padrão ENTREGA injetado
    if (fp) return res("entrega-fora-do-projeto", n, "pedir_decisao", `a entrega de ${o.codigo} não segue para auditoria: ${fp} (S20-1)`, { referencia: o.codigo });
    const au = opc.autoria?.[ent.commit];             // V-6
    if (!au) return res("conferir-autoria", n, "conferir", `conferir a autoria dos commits de ${ent.repo}@${ent.commit.slice(0, 7)} antes de encaminhar ao D3 (V-6)`, { referencia: o.codigo, conferir: { tipo: "autoria", entrega: ent } });
    if (!au.verificado) return res("autoria-nao-verificada", n, "pedir_decisao", `não foi possível verificar a autoria de ${ent.commit.slice(0, 7)}: ${au.motivo || "sem detalhe"} (V-6)`, { referencia: o.codigo });
    if (au.d3) return res("conflito-de-interesse", n, "pedir_decisao", `a entrega ${ent.commit.slice(0, 7)} contém commit de autoria do D3 (${(au.commits || []).join(", ")}): o D3 não audita código próprio; decide o Renato (V-6)`, { referencia: o.codigo });
    const p = emitir(D3, "auditar", `auditoria-${n}`, n, "3-encaminhar-d3", `D1 concluiu ${o.codigo}: encaminhar ao D3 (rodada ${n})`, o.codigo);
    p.ordem.texto += `AUDITAR ENTREGA: repo=${ent.repo} ramo=${ent.ramo} commit=${ent.commit} execucao=${o.codigo} — `;   // V-2
    p.entrega = ent;
    return p;
  }
  const det = conclusao(o)?.detalhe; let parecer = lerParecer(det);   // D3 concluiu
  const auditada = lerAuditar(o.texto), fpa = auditada && foraDoProjeto(auditada.repo, hist);   // S20-1: nem o APROVADO leva ao Renato entrega de outro projeto
  if (fpa) return res("entrega-fora-do-projeto", rodada, "pedir_decisao", `a auditoria ${o.codigo} é de entrega fora do projeto: ${fpa} (S20-1)`, { referencia: o.codigo });
  if (parecer && opc.exigirVinculo !== false) {
    const pv = lerParecerVinculado(det), alvo = lerAuditar(o.texto);   // V-3, V-2
    const ultimaEntrega = passos.filter(({ o: x }) => x.para === D1 && x.estado === "concluida" && x.id < o.id).map(({ o: x }) => lerEntrega(conclusao(x)?.detalhe)).pop();
    const div = !pv ? `o parecer de ${o.codigo} não traz o vínculo "ordem=… commit=… parecer=…@…/… sha256=…" (V-3)`
      : pv.ordem !== o.codigo ? `o parecer cita a ordem ${pv.ordem}, mas foi registrado em ${o.codigo} (V-4)`
      : !alvo ? `a ordem auditar ${o.codigo} não leva a linha AUDITAR ENTREGA (V-2): não se sabe o que foi auditado`
      : pv.commit !== alvo.commit ? `o parecer é sobre o commit ${pv.commit.slice(0, 7)}, mas a ordem mandou auditar ${alvo.commit.slice(0, 7)} (V-4)`
      : !ultimaEntrega || ultimaEntrega.commit !== alvo.commit ? `o commit auditado ${alvo.commit.slice(0, 7)} não é a entrega mais recente do D1 (${ultimaEntrega?.commit?.slice(0, 7) ?? "nenhuma"}) (V-4)`
      : null;
    if (div) return res("parecer-divergente", rodada, "pedir_decisao", div + ": nenhum parecer aprova entrega diferente da auditada", { referencia: o.codigo });
    if (pv.veredito !== parecer) parecer = pv.veredito;
    const at = opc.autenticidade?.[o.codigo];   // V-5
    if (!at && !opc.aceitarSemEd25519) return res("conferir-autenticidade", rodada, "conferir", `conferir se a conclusão de ${o.codigo} chegou pelo canal direto Ed25519 (V-5)`, { referencia: o.codigo, conferir: { tipo: "autenticidade", codigo: o.codigo } });
    if (at && !at.autenticado && !opc.aceitarSemEd25519) return res("parecer-nao-autenticado", rodada, "pedir_decisao", `o parecer de ${o.codigo} não chegou por registro válido do canal direto Ed25519 (${at.motivo || "sem registro"}) (V-5)`, { referencia: o.codigo });
  }
  if (parecer === "APROVADO") return res("fim-aprovado", rodada, "levar_ao_renato", `D3 aprovou em ${o.codigo}: a decisão final é do Renato`, { referencia: o.codigo, consequencia_automatica: false,
    autenticado: opc.autenticidade?.[o.codigo]?.autenticado ?? false });   // H-6: APROVADO só leva ao Renato
  if (parecer === "CORRIGIR") {
    if (rodada >= max) return res("limite", rodada, "pedir_decisao", `D3 pediu correção na rodada ${rodada} (máximo ${max}): levar ao Renato`, { referencia: o.codigo });
    return emitir(D1, "executar", `correcao-${rodada}`, rodada, "5-devolver-d1", `D3 pediu correção em ${o.codigo}: devolver ao D1`, o.codigo);
  }
  return res("parecer-ilegivel", rodada, "pedir_decisao", `a conclusão de ${o.codigo} não começa com "PARECER: APROVADO" nem "PARECER: CORRIGIR"`, { referencia: o.codigo });
}

/** texto completo da ordem sugerida (a Joana pode acrescentar; a marca de finalidade fica no início para a trava de duplicidade) */
export function textoDaOrdem(passo, corpo) {
  return passo.ordem.texto + corpo + (passo.referencia ? ` (referência: ${passo.referencia})` : "");
}
