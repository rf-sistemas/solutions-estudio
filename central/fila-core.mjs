// Central do Estúdio · núcleo da FILA POR AGENTE (proposta da ordem ORD-20261214-SEW4K2EM; correções da ORD-20261215-Z22CPK2T,
// parecer D3 nota 108: A1, A2, A3, A4, A5, A8 e modo de token do agente — A9). Homologação.
// Puro (sem rede, sem banco, sem segredo): recebe o relógio por injeção e guarda o estado em memória.
// Serve de referência executável e testável para a versão SQL da central (pts_hml.central_*), que NÃO é alterada aqui.
//
// Regras (o que este núcleo garante):
//  F1 exclusão mútua: no máximo UMA ordem com trava por agente (acionada / recebida / em execução).
//  F2 liberação: a trava sai na conclusão, no impedimento, no cancelamento ou quando o prazo vence — e só por quem tem o token.
//  F3 retry limitado: falha do acionamento reabre com espera crescente (1, 2, 4… min) até `maxTentativas`; depois, impedimento.
//  F4 idempotência: enfileirar com a mesma chave e o mesmo conteúdo devolve a mesma entrada; mesma chave com conteúdo diferente é recusado.
//     Fase repetida (mesmo token, mesma fase) não duplica evento.
//  F5 limites preservados (central v5.7–v5.10): janela aberta obrigatória (máx. 12 h, agentes listados), teto de acionamentos por agente
//     contado desde o início da janela, intervalo mínimo (a retomada automática é isenta, mas conta no teto), validade mínima de 25 min,
//     retomada automática 1x por ordem e teto financeiro (padrão US$ 0: qualquer custo trava novos acionamentos).
//  F6 nada silencioso: toda recusa que impede a ordem vira evento `impedimento` com motivo; espera por intervalo vira evento `aguardando`.
//  F7 eventos append-only com cadeia de hash (sha256) para o painel conferir; a cadeia nasce de uma ÂNCORA externa (A5):
//     `ancora` (ex.: sha256 da ordem assinada ou o último hash publicado no PTS) em vez de zeros.
//
// Correções da ORD-20261215-Z22CPK2T (parecer D3 nota 108):
//  A1 teto financeiro inválido (NaN, texto, negativo) é RECUSADO (422) e a comparação de custo falha fechada.
//  A2 intervalo da janela só pode APERTAR: inteiro ≥ intervalo padrão (10 min) e ≤ 720; 0, negativo, NaN → 422.
//  A3 falha do canal (o /fire não foi aceito) não consome teto nem intervalo: só acionamento aceito conta. O retry 1-2-4 min
//     fica limitado por `maxTentativas` por ordem, então falha repetida não vira laço.
//  A4 fase repetida em ordem encerrada só devolve 200 com o token que a encerrou; sem ele, 409.
//  A9 modo `token: "agente"` (o da SQL v5.11): o token NÃO nasce na central nem vai no /fire; a sessão do agente gera o token,
//     reivindica a trava na 1ª fase (recebida/sessao_iniciada) por pedido autenticado e a central guarda só o sha256.
//     Modo `token: "central"` (padrão, legado da SEW4K2EM) mantido para a regressão.
import { createHash, randomBytes } from "node:crypto";

export const PRIORIDADE = { maxima: 0, alta: 1, normal: 2, baixa: 3 };
export const PADRAO = {
  maxTentativas: 3,            // falhas de acionamento (F3)
  esperaBaseMs: 60_000,        // 1, 2, 4… min
  prazoSessaoMs: 20 * 60_000,  // acionada sem sessão_iniciada → retomada 1x / impedimento
  prazoExecucaoMs: 90 * 60_000,// sem sinal do agente durante a execução → impedimento (libera a fila)
  validadeMinMs: 25 * 60_000,  // C3 da v5.10
  intervaloMinMs: 10 * 60_000, // por agente
  janelaMaxMs: 12 * 3600_000,
  retomadasMax: 1,
  tetoUsd: 0,                  // sem despesa
  token: "central",            // "central" (legado) | "agente" (A9, igual à SQL v5.11)
  ancora: "0".repeat(64),      // A5: início da cadeia de eventos
};
const ATIVOS = new Set(["acionada", "recebida", "em_execucao"]);
const FINAIS = new Set(["concluida", "impedida", "cancelada"]);
const sha = (s) => createHash("sha256").update(s).digest("hex");
const canon = (v) => v === null || typeof v !== "object" ? JSON.stringify(v)
  : Array.isArray(v) ? "[" + v.map(canon).join(",") + "]"
  : "{" + Object.keys(v).sort().filter((k) => v[k] !== undefined).map((k) => JSON.stringify(k) + ":" + canon(v[k])).join(",") + "}";

const numeroOk = (v) => typeof v === "number" ? Number.isFinite(v) : typeof v === "string" && /^\s*\d+(\.\d+)?\s*$/.test(v);
export function criarFila(opcoes = {}, relogio = () => Date.now()) {
  const cfg = { ...PADRAO, ...opcoes };
  if (!numeroOk(cfg.tetoUsd) || Number(cfg.tetoUsd) < 0) throw new Error("tetoUsd inválido (A1)");
  if (!Number.isInteger(cfg.intervaloMinMs) || cfg.intervaloMinMs < 60_000) throw new Error("intervaloMinMs inválido (A2)");
  if (!["central", "agente"].includes(cfg.token)) throw new Error("modo de token inválido");
  if (!/^[0-9a-f]{64}$/.test(String(cfg.ancora))) throw new Error("âncora inválida (A5)");
  cfg.tetoUsd = Number(cfg.tetoUsd);
  const ordens = new Map();         // codigo → entrada
  const idem = new Map();           // chave de idempotência → { codigo, impressao }
  const travas = new Map();         // agente → { codigo, token, desde }
  const usados = new Set();         // A9: sha256 dos tokens já reivindicados (um token = uma trava)
  const eventos = [];
  let janela = null;                // { id, inicio, fim, agentes: { a: { teto, intervaloMs } }, acionamentos: { a: [ms] }, custoUsd, encerrada }

  function evento(tipo, dados) {
    const anterior = eventos.length ? eventos[eventos.length - 1].hash : cfg.ancora;
    const e = { seq: eventos.length + 1, em: new Date(relogio()).toISOString(), tipo, ...dados };
    e.hash = sha(anterior + canon({ ...e, hash: undefined }));
    eventos.push(e); return e;
  }
  const r = (ok, extra) => ({ ok, ...extra });

  // ------------------------------------------------------------------ janela (F5)
  function abrirJanela({ id, fim, agentes, tetoUsd }) {
    const agora = relogio();
    if (janela && !janela.encerrada) return r(false, { status: 409, motivo: "já há uma janela aberta" });
    const f = Date.parse(fim);
    if (!Number.isFinite(f) || f <= agora) return r(false, { status: 422, motivo: "fim da janela inválido" });
    if (f - agora > cfg.janelaMaxMs) return r(false, { status: 422, motivo: "janela maior que 12 h" });
    if (!agentes || !Object.keys(agentes).length) return r(false, { status: 422, motivo: "janela sem agentes" });
    // A1: teto financeiro ausente = padrão; presente tem de ser número ≥ 0 (NaN/texto/negativo → 422, nunca desliga o limite)
    if (tetoUsd !== undefined && tetoUsd !== null && (!numeroOk(tetoUsd) || Number(tetoUsd) < 0))
      return r(false, { status: 422, motivo: "teto financeiro inválido" });
    const ag = {}, minPadrao = cfg.intervaloMinMs / 60_000;
    for (const [a, v] of Object.entries(agentes)) {
      const teto = Number(v?.teto);
      if (!Number.isInteger(teto) || teto < 1 || teto > 12) return r(false, { status: 422, motivo: `teto inválido para ${a}` });
      // A2: o intervalo só pode APERTAR (inteiro, ≥ padrão, ≤ 12 h); 0, negativo, NaN ou texto → 422
      const im = v?.intervaloMin === undefined || v?.intervaloMin === null ? minPadrao : v.intervaloMin;
      if (typeof im !== "number" || !Number.isInteger(im) || im < minPadrao || im > 720)
        return r(false, { status: 422, motivo: `intervalo inválido para ${a} (inteiro entre ${minPadrao} e 720 min)` });
      ag[a] = { teto, intervaloMs: im * 60_000 };
    }
    janela = { id: String(id || "janela"), inicio: agora, fim: f, agentes: ag, acionamentos: {}, falhas: {}, custoUsd: 0, encerrada: false,
      tetoUsd: Math.min(tetoUsd === undefined || tetoUsd === null ? cfg.tetoUsd : Number(tetoUsd), cfg.tetoUsd) };   // a janela só pode APERTAR o teto financeiro
    evento("janela_aberta", { janela: janela.id, fim: new Date(f).toISOString(), agentes: ag });
    return r(true, { janela: janela.id });
  }
  function fecharJanela(motivo) {
    if (!janela || janela.encerrada) return r(false, { status: 404, motivo: "sem janela aberta" });
    janela.encerrada = true; evento("janela_fechada", { janela: janela.id, motivo: String(motivo || "") });
    return r(true);
  }
  const janelaAberta = () => janela && !janela.encerrada && relogio() < janela.fim;

  // ------------------------------------------------------------------ entrada (F4)
  /** ordem: { codigo, para, tipo, prioridade, expira_em, tarefa, pode_executar } (o que a ponte devolve depois de conferir) */
  function enfileirar(ordem, chave) {
    if (!ordem || !/^ORD-[0-9A-Z-]{6,30}$/.test(String(ordem.codigo || ""))) return r(false, { status: 422, motivo: "código inválido" });
    if (ordem.pode_executar !== true) return r(false, { status: 403, motivo: "ordem não conferida (pode_executar ≠ true)" });
    const k = String(chave || ordem.codigo);
    const impressao = sha(canon({ codigo: ordem.codigo, para: ordem.para, tipo: ordem.tipo, prioridade: ordem.prioridade, expira_em: ordem.expira_em, tarefa: ordem.tarefa }));
    const ja = idem.get(k);
    if (ja) return ja.impressao === impressao ? r(true, { status: 200, codigo: ja.codigo, repetida: true })
      : r(false, { status: 422, motivo: "chave de idempotência já usada com outro conteúdo" });
    if (ordens.has(ordem.codigo)) return r(false, { status: 409, motivo: "ordem já está na fila com outra chave" });
    const expira = Date.parse(ordem.expira_em);
    if (!Number.isFinite(expira)) return r(false, { status: 422, motivo: "validade ausente" });
    const e = { codigo: ordem.codigo, para: String(ordem.para), tipo: ordem.tipo, tarefa: ordem.tarefa ?? null,
      prioridade: PRIORIDADE[ordem.prioridade] ?? PRIORIDADE.normal, expira, chegada: relogio(), ordemChegada: ordens.size,
      estado: "pendente", tentativas: 0, retomadas: 0, proximaEm: 0, token: null, fases: new Set(), custoUsd: 0 };
    ordens.set(e.codigo, e); idem.set(k, { codigo: e.codigo, impressao });
    evento("enfileirada", { ordem: e.codigo, agente: e.para, chave: k });
    return r(true, { status: 201, codigo: e.codigo });
  }

  function impedir(e, motivo) {
    if (FINAIS.has(e.estado)) return;
    soltar(e); e.estado = "impedida";
    evento("impedimento", { ordem: e.codigo, agente: e.para, motivo });
  }
  function soltar(e) {
    const t = travas.get(e.para);
    if (t && t.codigo === e.codigo) { travas.delete(e.para); evento("trava_liberada", { ordem: e.codigo, agente: e.para }); }
    if (e.token) e.tokenFinal = sha(e.token);   // A4: só quem encerrou pode repetir a fase final
    e.token = null;
  }

  // ------------------------------------------------------------------ decisão de acionar (F1, F5, F6)
  /** devolve a próxima ordem do agente a acionar, já com a trava; ou o motivo de não acionar */
  function proximo(agente, { retomada = false } = {}) {
    const agora = relogio();
    if (travas.has(agente)) return r(false, { motivo: "agente ocupado", ordem: travas.get(agente).codigo });
    const fila = [...ordens.values()].filter((e) => e.para === agente && e.estado === "pendente" && e.proximaEm <= agora)
      .sort((a, b) => a.prioridade - b.prioridade || a.ordemChegada - b.ordemChegada);
    if (!fila.length) return r(false, { motivo: "fila vazia" });
    const e = fila[0];
    const isenta = retomada || e.retomadaPendente;
    if (!janelaAberta()) { impedir(e, "sem janela aberta"); return r(false, { motivo: "sem janela aberta", impedida: e.codigo }); }
    const ja = janela.agentes[agente];
    if (!ja) { impedir(e, "agente fora da janela"); return r(false, { motivo: "agente fora da janela", impedida: e.codigo }); }
    if (!(janela.custoUsd <= janela.tetoUsd)) { impedir(e, `limite de custo (US$ ${janela.custoUsd} > US$ ${janela.tetoUsd})`); return r(false, { motivo: "limite de custo", impedida: e.codigo }); }
    if (e.expira - agora < cfg.validadeMinMs) { impedir(e, "validade insuficiente (< 25 min)"); return r(false, { motivo: "validade insuficiente", impedida: e.codigo }); }
    const feitos = janela.acionamentos[agente] || [];
    if (feitos.length >= ja.teto) { impedir(e, `teto da janela atingido (${ja.teto})`); return r(false, { motivo: "teto", impedida: e.codigo }); }
    const ult = feitos.length ? feitos[feitos.length - 1] : null;
    if (!isenta && ult !== null && !(agora - ult >= ja.intervaloMs)) {   // falha fechada (A2)
      const libera = ult + ja.intervaloMs;
      if (e.expira - libera < cfg.validadeMinMs) { impedir(e, "intervalo mínimo deixaria a ordem sem validade"); return r(false, { motivo: "intervalo", impedida: e.codigo }); }
      if (e.avisoIntervalo !== libera) { e.avisoIntervalo = libera; evento("aguardando", { ordem: e.codigo, agente, ate: new Date(libera).toISOString(), motivo: "intervalo mínimo" }); }
      return r(false, { motivo: "intervalo mínimo", ate: libera });
    }
    // aciona: trava + conta no teto (a retomada também conta)
    // A9: no modo "agente" a central não cria token (a trava nasce vazia e a sessão do agente a reivindica na 1ª fase)
    const token = cfg.token === "central" ? randomBytes(16).toString("hex") : null;
    travas.set(agente, { codigo: e.codigo, token, desde: agora });
    feitos.push(agora); janela.acionamentos[agente] = feitos;
    e.estado = "acionada"; e.token = token; e.acionadaEm = agora; e.ultimoSinal = agora; e.tentativas += 1; e.retomadaPendente = false;
    evento("acionamento", { ordem: e.codigo, agente, tentativa: e.tentativas, retomada: !!isenta, idempotency_key: `${e.codigo}-t${e.tentativas}` });
    const saida = { codigo: e.codigo, tentativa: e.tentativas, idempotencyKey: `${e.codigo}-t${e.tentativas}` };
    if (token) saida.token = token;
    return r(true, saida);
  }

  /** resposta do canal (/fire): ok → segue esperando a sessão; falha → retry limitado (F3) */
  /** a central chama com o número da tentativa (idempotencyKey/tentativa) — no modo "agente" ela não tem token */
  function resultadoAcionamento(codigo, tokenOuTentativa, { ok, status } = {}) {
    const e = ordens.get(codigo);
    const confere = cfg.token === "central" ? e?.token === tokenOuTentativa : e?.tentativas === tokenOuTentativa;
    if (!e || !confere || e.estado !== "acionada") return r(false, { status: 409, motivo: "token ou estado não confere" });
    if (ok) { evento("acionamento_ok", { ordem: codigo, status: status ?? 200 }); return r(true); }
    // A3: o /fire não foi aceito → nenhuma sessão nasceu: o acionamento sai da conta do teto e do intervalo
    if (janela?.acionamentos?.[e.para]) {
      const l = janela.acionamentos[e.para], i = l.lastIndexOf(e.acionadaEm);
      if (i >= 0) l.splice(i, 1);
      janela.falhas[e.para] = (janela.falhas[e.para] || 0) + 1;
    }
    evento("acionamento_falhou", { ordem: codigo, status: status ?? null, tentativa: e.tentativas });
    if (e.tentativas >= cfg.maxTentativas) { impedir(e, `canal falhou ${e.tentativas} vezes`); return r(true, { impedida: true }); }
    soltar(e); e.estado = "pendente"; e.proximaEm = relogio() + cfg.esperaBaseMs * 2 ** (e.tentativas - 1);
    return r(true, { novaTentativaEm: e.proximaEm });
  }

  // ------------------------------------------------------------------ fases do agente (F2, F4)
  const SEGUINTE = { recebida: ["acionada"], sessao_iniciada: ["acionada", "recebida"], execucao: ["recebida"],
    conclusao: ["em_execucao"], impedimento: ["acionada", "recebida", "em_execucao"] };
  function fase(codigo, token, nome, detalhe = "") {
    const e = ordens.get(codigo);
    if (!e) return r(false, { status: 404, motivo: "ordem desconhecida" });
    if (FINAIS.has(e.estado)) {   // A4: encerrada — só o token que encerrou repete (200); qualquer outro → 409
      return e.fases.has(nome) && token && e.tokenFinal === sha(String(token)) ? r(true, { status: 200, repetida: true })
        : r(false, { status: 409, motivo: `ordem já encerrada (${e.estado})` });
    }
    // A9: 1ª fase da sessão reivindica a trava vazia (modo "agente"); o token tem de ter entropia (≥ 32 hex)
    const t = travas.get(e.para);
    if (cfg.token === "agente" && t && t.codigo === codigo && t.token === null && ["recebida", "sessao_iniciada"].includes(nome)) {
      if (!/^[0-9a-f]{32,128}$/.test(String(token || ""))) return r(false, { status: 422, motivo: "token da sessão inválido (32 a 128 hex)" });
      if (usados.has(sha(String(token)))) return r(false, { status: 403, motivo: "token já usado em outra trava (sessão antiga não assume acionamento novo)" });
      usados.add(sha(String(token)));
      t.token = String(token); e.token = String(token); evento("trava_reivindicada", { ordem: codigo, agente: e.para, token_sha256: sha(t.token) });
    }
    if (e.fases.has(nome) && token && e.token === token) return r(true, { status: 200, repetida: true });
    if (!token || e.token !== token) return r(false, { status: 403, motivo: "token da trava não confere (outra sessão ou trava já liberada)" });
    if (!SEGUINTE[nome]) return r(false, { status: 422, motivo: "fase desconhecida" });
    if (!SEGUINTE[nome].includes(e.estado)) return r(false, { status: 409, motivo: `fase ${nome} fora de ordem (estado ${e.estado})` });
    e.fases.add(nome); e.ultimoSinal = relogio();
    evento("fase", { ordem: codigo, agente: e.para, fase: nome, detalhe: String(detalhe).slice(0, 2000) });
    if (nome === "recebida" || nome === "sessao_iniciada") e.estado = "recebida";
    else if (nome === "execucao") e.estado = "em_execucao";
    else if (nome === "conclusao") { soltar(e); e.estado = "concluida"; }
    else if (nome === "impedimento") { soltar(e); e.estado = "impedida"; }
    return r(true, { status: 201, estado: e.estado });
  }
  /** sinal de vida durante a execução (nota/progresso) — renova o prazo sem mudar a fase */
  function sinal(codigo, token) {
    const e = ordens.get(codigo);
    if (!e || e.token !== token || !ATIVOS.has(e.estado)) return r(false, { status: 403 });
    e.ultimoSinal = relogio(); return r(true);
  }
  function cancelar(codigo, por) {
    const e = ordens.get(codigo);
    if (!e || FINAIS.has(e.estado)) return r(false, { status: 409 });
    soltar(e); e.estado = "cancelada"; evento("cancelada", { ordem: codigo, por: String(por || "") });
    return r(true);
  }
  /** custo reportado (F5): acumula na janela; acima do teto, nenhuma ordem nova é acionada */
  function registrarCusto(codigo, usd) {
    const v = Number(usd);
    if (!Number.isFinite(v) || v < 0) return r(false, { status: 422 });
    const e = ordens.get(codigo); if (!e) return r(false, { status: 404 });
    e.custoUsd += v; if (janela) janela.custoUsd += v;
    evento("custo", { ordem: codigo, usd: v, total_janela: janela ? janela.custoUsd : null });
    if (janela && janela.custoUsd > janela.tetoUsd) evento("limite_custo", { janela: janela.id, total: janela.custoUsd, teto: janela.tetoUsd });
    return r(true);
  }

  // ------------------------------------------------------------------ ciclo (prazos, validade, fim da janela)
  function ciclo() {
    const agora = relogio(); const feitos = [];
    for (const e of ordens.values()) {
      if (e.estado === "pendente" && e.expira <= agora) { impedir(e, "ordem vencida na fila"); feitos.push(e.codigo); continue; }
      if (e.estado === "acionada" && agora - e.acionadaEm > cfg.prazoSessaoMs) {
        if (e.retomadas < cfg.retomadasMax) {
          soltar(e); e.estado = "pendente"; e.retomadas += 1; e.retomadaPendente = true; e.proximaEm = 0;
          evento("retomada", { ordem: e.codigo, agente: e.para, motivo: "sem sessão no prazo", de: cfg.retomadasMax });
        } else impedir(e, "sem sessão depois da retomada automática");
        feitos.push(e.codigo); continue;
      }
      if ((e.estado === "recebida" || e.estado === "em_execucao") && agora - e.ultimoSinal > cfg.prazoExecucaoMs) { impedir(e, "agente sem sinal no prazo de execução"); feitos.push(e.codigo); }
    }
    if (janela && !janela.encerrada && agora >= janela.fim) {
      const andando = [...ordens.values()].some((e) => ATIVOS.has(e.estado));
      if (!andando) fecharJanela("fim da janela");
      else if (!janela.avisouFim) { janela.avisouFim = true; evento("janela_aguarda", { janela: janela.id, motivo: "fim atingido com ordem em andamento; não aciona mais nada" }); }
    }
    return feitos;
  }

  return {
    abrirJanela, fecharJanela, enfileirar, proximo, resultadoAcionamento, fase, sinal, cancelar, registrarCusto, ciclo,
    estado: (codigo) => { const e = ordens.get(codigo); return e ? { ...e, fases: [...e.fases] } : null; },
    trava: (agente) => (travas.has(agente) ? { ...travas.get(agente) } : null),
    eventos: () => eventos.map((e) => ({ ...e })),
    janela: () => (janela ? { ...janela } : null),
  };
}

/** confere a cadeia de hash dos eventos (o painel usa a mesma regra) */
export function conferirCadeia(lista, ancora = "0".repeat(64)) {
  let anterior = ancora;   // A5: quem confere informa a âncora publicada fora da cadeia (PTS / ordem assinada)
  for (const [i, e] of lista.entries()) {
    if (e.seq !== i + 1) return { ok: false, em: e.seq, motivo: "sequência quebrada" };
    if (sha(anterior + canon({ ...e, hash: undefined })) !== e.hash) return { ok: false, em: e.seq, motivo: "hash não confere" };
    anterior = e.hash;
  }
  return { ok: true, total: lista.length };
}
export { canon };
