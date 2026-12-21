/* Comunicação da Joana · núcleo do monitoramento (D6, 21/12/2026). Funções puras: sem rede, sem tela, sem gravação.
 *
 * Entrada (analisar): só horários e tipos de registro. O TEXTO das mensagens não entra aqui (a ponte descarta antes).
 *   protocolos  [{ protocolo, projeto, eventos:[{ seq, tipo, autor, em, natureza?, definitiva?, responde_a?, acompanhamento?, anexos? }] }]   rota do D4 (hora do servidor)
 *               responde_a (na resposta) = seq da mensagem respondida · acompanhamento (na mensagem) = { estado, resposta, recebida_tecnicamente_em } do D4 v5.4 · anexos = só a quantidade
 *   medidas     [{ protocolo, toque_em, registro_ms, primeiro_trecho_ms, resposta_visivel_ms, resposta_em, seq_mensagem?, seq_resposta?, fora_ms? }]
 *               medição do D7 (estudio-joana-rapida.js 1.0.0 ou 1.1.0), relógio DESTE aparelho
 *   servidor    COMUNICACAO-SERVIDOR/1 (função proposta ao D1; opcional) { agora, mensagens:[{ protocolo, seq, resposta_seq?, espera_ms?, modelo_ms?, primeiro_ms?, tentativas?, falha? }] }
 *   pendentes   [{ em, projeto }]            envios guardados no aparelho, ainda sem protocolo
 *   naoExibidas [{ protocolo, seq, desde }]  resposta gravada que não apareceu na conversa aberta (ponte)
 *   rota        { quedas:[{ de, ate|null, erro }] }
 *
 * Como os dois tempos são separados, sem comparar relógios diferentes:
 *   total    = toque em Enviar → resposta inteira visível        (só o relógio do aparelho)
 *   servidor = mensagem gravada → resposta definitiva gravada    (só o relógio do servidor)
 *   tela     = total − servidor                                  (ida da mensagem + entrega + desenho)
 * A demora do servidor só é dividida em "servidor" (espera, preparo e gravação) e "processamento" (modelo) quando a função informa o tempo do modelo de uma tentativa única.
 *
 * De qual mensagem é cada resposta (parear), da prova mais forte à mais fraca:
 *   responde_a      a própria resposta diz qual mensagem ela responde                                   comprovado
 *   funcao          a função do D1 informa a resposta que gravou para a mensagem (resposta_seq)         comprovado
 *   acompanhamento  o servidor ligou a resposta a esta mensagem, e só a ela                             comprovado
 *   ordem           há só uma mensagem possível para a resposta                                         NÃO comprovado; vira ESTIMATIVA à parte
 *   incerto         duas ou mais mensagens possíveis: nenhuma recebe a resposta nem tempo próprio       NÃO comprovado
 * Só o comprovado entra na meta oficial, nos tempos e na conta de respondidas. Cada mensagem cai em um só grupo (classe):
 *   comprovada · estimada (ordem) · indeterminada (incerto) · sem_confirmada (nenhuma resposta ligada a ela)
 * acompanhamento.resposta sozinho não basta quando várias mensagens apontam a mesma resposta: até a correção C-3b do D8, o servidor fecha
 * com uma resposta também as mensagens que chegaram depois da respondida.
 * Sem medição neste aparelho, "tela" e "total" ficam vazios: nada é estimado, e a meta é conferida só pelo servidor.
 */
(function (raiz, fab) { if (typeof module === "object" && module.exports) module.exports = fab(); else raiz.ComunicacaoJoana = fab(); })(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const VERSAO = "1.2.0", META_MS = 15000, SEM_RESPOSTA_MS = 120000;   // 120 s = devolver_apos_s da função do D1
  const MINHAS = ["pedido", "mensagem_solicitante", "correcao_solicitada"];
  const FALHAS = ["impedimento", "motor_recusado", "vinculo_recusado"];
  const PROGRESSO = ["encaminhado", "andamento", "entrega", "revisao", "aprovado", "aprovacao_visual"];
  const SITUACOES = {
    no_prazo: { rotulo: "Dentro da meta", nivel: "ok" },
    aguardando: { rotulo: "Aguardando", nivel: "az" },
    atraso_em_curso: { rotulo: "Atrasada agora", nivel: "ag", alerta: true },
    atrasada: { rotulo: "Respondida com atraso", nivel: "ag" },
    sem_resposta: { rotulo: "Sem resposta", nivel: "no", alerta: true },
    sem_propria: { rotulo: "Fechada sem resposta própria", nivel: "no", alerta: true },
    superada: { rotulo: "Sem resposta própria", nivel: "" },
    estimada: { rotulo: "Vínculo não comprovado", nivel: "", detalhe: "estimada por ordem" },
    incerta: { rotulo: "Vínculo não comprovado", nivel: "", detalhe: "indeterminada" },
    incerta_falta: { rotulo: "Vínculo não comprovado", nivel: "ag", detalhe: "indeterminada; falta resposta" },   // o alerta é um só, do conjunto
    tratada: { rotulo: "Tratada sem resposta", nivel: "" },
    falha: { rotulo: "Falha", nivel: "no", alerta: true },
    falha_superada: { rotulo: "Falha (conversa seguiu)", nivel: "" },
    nao_exibida: { rotulo: "Gravada, não exibida", nivel: "no", alerta: true },
    nao_enviada: { rotulo: "Não enviada", nivel: "no", alerta: true },
  };
  const ms = (t) => { const v = Date.parse(t); return Number.isFinite(v) ? v : null; };
  const num = (v) => (v !== null && v !== "" && v !== undefined && Number.isFinite(Number(v)) ? Number(v) : null);
  const minha = (e) => e.autor === "solicitante" && MINHAS.includes(e.tipo);
  // a mesma regra do D5/Central: recebimento, trecho, análise e resposta parcial não são resposta
  const definitiva = (e) => e.tipo === "resposta_joana" && e.autor === "joana" && e.parcial !== true && e.definitiva !== false && !["recebimento", "trecho", "analise"].includes(e.natureza || "");

  const PROVAS = ["responde_a", "funcao", "acompanhamento"];
  const acomp = (m) => m.acompanhamento || {};

  /** liga cada mensagem à sua resposta (regras no topo). `daFuncao` = Map seq da mensagem → seq da resposta, informado pela função do D1. */
  function parear(eventos, daFuncao) {
    const unicos = new Map(); for (const e of eventos || []) if (e && num(e.seq) !== null && ms(e.em) !== null) unicos.set(Number(e.seq), { ...e, seq: Number(e.seq) });   // o mesmo registro lido duas vezes é um só
    const ev = [...unicos.values()].sort((a, b) => a.seq - b.seq), msgs = ev.filter(minha), resp = ev.filter(definitiva);
    const pares = new Map(), dona = new Map(), fechadas = new Map(), conflitos = new Map(), conjuntos = [];   // dona: seq da resposta → seq da mensagem comprovada (null = aponta mensagem que não está aqui)
    const ligar = (m, r, vinculo) => { pares.set(m.seq, { r, vinculo, extras: [] }); dona.set(r.seq, m.seq); };
    const respDe = (m, seq) => (num(seq) === null ? null : resp.find((x) => x.seq === Number(seq) && x.seq > m.seq) || null);
    for (const r of resp) {
      if (num(r.responde_a) === null) continue;
      const m = msgs.find((x) => x.seq === Number(r.responde_a) && x.seq < r.seq);
      if (!m) dona.set(r.seq, null); else if (pares.has(m.seq)) { pares.get(m.seq).extras.push(r.seq); dona.set(r.seq, m.seq); } else ligar(m, r, "responde_a");
    }
    for (const m of msgs) {
      const r = respDe(m, daFuncao && daFuncao.get(m.seq)); if (!r) continue;
      const par = pares.get(m.seq);
      if (par ? par.r.seq !== r.seq && dona.get(r.seq) !== m.seq : dona.has(r.seq)) conflitos.set(m.seq, r.seq); else if (!par) ligar(m, r, "funcao");
    }
    const apontam = new Map(); for (const m of msgs) { const r = respDe(m, acomp(m).resposta); if (r && !pares.has(m.seq)) apontam.set(r.seq, [...(apontam.get(r.seq) || []), { m, r }]); }
    for (const l of apontam.values()) for (const { m, r } of l) if (dona.has(r.seq)) fechadas.set(m.seq, { r, dona: dona.get(r.seq) });
    for (const l of apontam.values()) if (l.length === 1 && !dona.has(l[0].r.seq)) ligar(l[0].m, l[0].r, "acompanhamento");
    // o que sobrou, por blocos: mensagens seguidas, depois as respostas até a próxima mensagem
    let bloco = [], fila = [];
    const fechar = () => {
      if (bloco.length === 1) pares.set(bloco[0].seq, { r: fila[0], vinculo: "ordem", extras: fila.slice(1).map((x) => x.seq) });
      else if (bloco.length) conjuntos.push({ mensagens: bloco.map((m) => m.seq), respostas: fila.map((x) => x.seq), faltam: Math.max(0, bloco.length - fila.length) });
      bloco = []; fila = [];
    };
    for (const e of ev) {
      if (minha(e)) { if (fila.length) fechar(); if (!pares.has(e.seq) && !(fechadas.has(e.seq) && fechadas.get(e.seq).dona > e.seq) && !["enviada", "recebida_tecnicamente", "tratada"].includes(acomp(e).estado)) bloco.push(e); }
      else if (definitiva(e) && !dona.has(e.seq) && bloco.length) fila.push(e);
    }
    if (fila.length) fechar();
    return { ev, msgs, pares, fechadas, conflitos, conjuntos };
  }

  /** a medição do aparelho que pertence a esta mensagem (1.1.0: pela sequência; 1.0.0: pelo toque mais próximo, até 60 s) */
  function medidaDe(medidas, prot, m, r, usadas, sozinha) {
    // sem a sequência da resposta, a medição só prova algo se esta era a única mensagem à espera
    const doProt = medidas.filter((x) => x && x.protocolo === prot && (sozinha || num(x.seq_resposta) !== null) && !usadas.has(x) && num(x.resposta_visivel_ms) !== null);
    const dist = (y) => Math.abs((ms(y.toque_em) ?? 0) + (num(y.registro_ms) || 0) / 2 - ms(m.em));
    // C-5: com duas mensagens pendentes no protocolo, a tela pode medir a resposta de outra. Só vale a medição desta resposta.
    let x = doProt.filter((y) => num(y.seq_mensagem) === m.seq && (num(y.seq_resposta) === null || num(y.seq_resposta) === r.seq)).sort((a, b) => dist(a) - dist(b))[0];
    if (!x) x = doProt.find((y) => num(y.seq_mensagem) === null && num(y.seq_resposta) === r.seq);
    if (!x) {
      const perto = doProt.filter((y) => num(y.seq_mensagem) === null && num(y.seq_resposta) === null && ms(y.toque_em) !== null)
        .map((y) => ({ y, d: dist(y) })).filter((z) => z.d <= 60000).sort((a, b) => a.d - b.d);
      x = perto.length ? perto[0].y : null;
    }
    if (x) usadas.add(x);
    return x || null;
  }

  function vereditoDaResposta(x, meta) {
    const fora = (x.fora_ms || 0) > 1000;                     // a pessoa saiu da conversa: a espera na tela não é defeito
    const ref = x.total_ms !== null && !fora ? x.total_ms : x.servidor_ms;
    x.base = x.total_ms !== null && !fora ? "total" : "servidor";
    if (ref <= meta) return { situacao: "no_prazo", causa: null };
    let causa = "servidor";
    if (x.base === "total" && x.tela_ms !== null) causa = x.servidor_ms > meta && x.tela_ms > meta ? "servidor e tela" : x.tela_ms > x.servidor_ms ? "tela" : "servidor";
    if (causa === "servidor" && x.processamento_ms !== null && x.processamento_ms > x.servidor_ms - x.processamento_ms) causa = "processamento";
    return { situacao: "atrasada", causa };
  }

  /** diferença entre os relógios (aparelho − servidor). Só é usada quando passa da incerteza do próprio envio. */
  function difRelogio(lista) {
    const ds = [];
    for (const { medida, em } of lista) {
      const t0 = ms(medida.toque_em), reg = num(medida.registro_ms); if (t0 === null || reg === null) continue;
      if (em < t0) ds.push(t0 - em); else if (em > t0 + reg) ds.push(t0 + reg - em); else ds.push(0);
    }
    return ds.length ? mediana(ds) : 0;
  }
  function mediana(l) { const v = l.filter((x) => x !== null && Number.isFinite(x)).sort((a, b) => a - b); if (!v.length) return null; const i = v.length >> 1; return v.length % 2 ? v[i] : (v[i - 1] + v[i]) / 2; }

  /** divide servidor × processamento × exibição. Cada parte só é preenchida com evidência; senão fica null e a tela diz por quê. */
  function separar(x, s) {
    if (s && num(s.modelo_ms) !== null && x.tentativas === 1 && x.modelo_ms <= x.servidor_ms) { x.processamento_ms = x.modelo_ms; x.so_servidor_ms = x.servidor_ms - x.modelo_ms; }
    // o registro no servidor aconteceu em algum ponto do envio (registro_ms); por isso a exibição sai como faixa, sem comparar relógios
    if (x.tela_ms !== null) { x.exibicao_max_ms = x.tela_ms; x.exibicao_min_ms = x.registro_ms === null ? null : Math.max(0, x.tela_ms - x.registro_ms); }
  }

  function analisar(ent) {
    const cfg = ent.config || {}, meta = num(cfg.metaMs) || META_MS, limite = Math.max(meta, num(cfg.semRespostaMs) || SEM_RESPOSTA_MS);
    const agora = ms(ent.agora) ?? Date.now(), medidas = (ent.medidas || []).slice(), usadas = new Set();
    const srv = new Map(); for (const s of (ent.servidor && ent.servidor.mensagens) || []) srv.set(s.protocolo + "#" + s.seq, s);
    const naoEx = new Map((ent.naoExibidas || []).map((x) => [x.protocolo + "#" + x.seq, x]));
    const mensagens = [], conjuntos = [], comMedida = [];
    for (const p of ent.protocolos || []) {
      const daFuncao = new Map(); for (const s of srv.values()) if (s.protocolo === p.protocolo && num(s.resposta_seq) !== null) daFuncao.set(Number(s.seq), Number(s.resposta_seq));
      const { ev, msgs, pares, fechadas, conflitos, conjuntos: cjs } = parear(p.eventos, daFuncao), porSeq = new Map(ev.map((e) => [e.seq, e]));
      const doConjunto = new Map(); for (const c of cjs) { const g = { protocolo: p.protocolo, projeto: p.projeto || "", ...c, em: porSeq.get(c.mensagens[c.mensagens.length - 1]).em, seguiu: msgs.some((m) => m.seq > c.respostas[c.respostas.length - 1]) }; conjuntos.push(g); for (const q of c.mensagens) doConjunto.set(q, g); }
      const comProva = (m) => pares.has(m.seq) && PROVAS.includes(pares.get(m.seq).vinculo), respondida = (m) => pares.has(m.seq) || doConjunto.has(m.seq);
      msgs.forEach((m, i) => {
        const par = pares.get(m.seq), provado = !!par && comProva(m), r = provado ? par.r : null, est = par && !provado ? par.r : null, prox = msgs[i + 1] || null, s = srv.get(p.protocolo + "#" + m.seq) || null, ac = acomp(m), rec = ms(ac.recebida_tecnicamente_em);
        const x = { id: p.protocolo + "#" + m.seq, protocolo: p.protocolo, projeto: p.projeto || "", seq: m.seq, em: m.em, anexos: num(m.anexos) || 0, resposta_seq: r ? r.seq : null, resposta_em: r ? r.em : null,
          vinculo: par ? par.vinculo : null, comprovado: provado, classe: provado ? "comprovada" : est ? "estimada" : doConjunto.has(m.seq) ? "indeterminada" : "sem_confirmada", estimativa: null, respostas_extra: par ? par.extras : [], candidatas: [], faixa_ms: null, conflito: conflitos.get(m.seq) ?? null,
          servidor_ms: r ? Math.max(0, ms(r.em) - ms(m.em)) : null, so_servidor_ms: null, processamento_ms: null, tela_ms: null, exibicao_min_ms: null, exibicao_max_ms: null, total_ms: null, registro_ms: null, primeiro_ms: null, fora_ms: 0,
          recebimento_ms: rec !== null ? Math.max(0, rec - ms(m.em)) : null, espera_ms: s ? num(s.espera_ms) : null, modelo_ms: s ? num(s.modelo_ms) : null, tentativas: s ? num(s.tentativas) : null, situacao: null, causa: null, motivo: "", nota: "", base: null, aberta_ms: null };
        const g = doConjunto.get(m.seq), fechada = fechadas.get(m.seq);
        if (r) {
          const md = medidaDe(medidas, p.protocolo, m, r, usadas, !msgs.some((y) => { const q = pares.get(y.seq); return y.seq !== m.seq && y.seq < r.seq && (q ? q.r.seq > m.seq : y.seq > m.seq || ms(m.em) - ms(y.em) <= limite); }));
          if (md) {
            const total = num(md.resposta_visivel_ms); comMedida.push({ medida: md, em: ms(m.em) });
            x.registro_ms = num(md.registro_ms); x.primeiro_ms = num(md.primeiro_trecho_ms); x.fora_ms = num(md.fora_ms) || 0; x.via = md.via || null;
            if (total - x.servidor_ms >= -250) { x.total_ms = total; x.tela_ms = Math.max(0, total - x.servidor_ms); }
            else x.nota = "A medição deste aparelho não combina com os registros do servidor; foi descartada.";
          } else if (medidas.some((y) => y && y.protocolo === p.protocolo && num(y.seq_mensagem) === m.seq && num(y.seq_resposta) !== null && num(y.seq_resposta) !== r.seq)) x.nota = "A tela mediu a resposta de outra mensagem; essa medição não foi usada aqui.";
          separar(x, s);
          Object.assign(x, vereditoDaResposta(x, meta));
          if (s && s.falha) x.nota = "Houve falha antes da resposta: " + s.falha + ".";
          if (x.fora_ms > 1000) x.nota = "Você saiu da conversa durante a espera; por isso só o tempo de servidor conta para a meta.";
          if (naoEx.has(p.protocolo + "#" + r.seq)) naoExibida(x, r);
        } else if (est) {
          // por ordem: a associação é só uma estimativa. Nenhum campo oficial (resposta, servidor, tela, total, meta) é preenchido.
          const e = { resposta_seq: est.seq, resposta_em: est.em, servidor_ms: Math.max(0, ms(est.em) - ms(m.em)), total_ms: null }, md = medidaDe(medidas, p.protocolo, m, est, usadas, true);
          if (md) { comMedida.push({ medida: md, em: ms(m.em) }); const t = num(md.resposta_visivel_ms); if (t - e.servidor_ms >= -250 && !((num(md.fora_ms) || 0) > 1000)) e.total_ms = t; }
          x.estimativa = e; x.candidatas = [est.seq]; x.situacao = "estimada";
          if (s && s.falha) { const seguiu = msgs.some((y) => y.seq > m.seq && comProva(y)); x.situacao = seguiu ? "falha_superada" : "falha"; x.motivo = String(s.falha); if (!seguiu) x.causa = "servidor"; }   // estimativa não encerra a falha
          if (naoEx.has(p.protocolo + "#" + est.seq)) naoExibida(x, est);
        } else if (g) {
          x.vinculo = "incerto"; x.candidatas = g.respostas; const v = g.respostas.map((q) => ms(porSeq.get(q).em) - ms(m.em)); x.faixa_ms = [Math.min(...v), Math.max(...v)];
          x.situacao = g.faltam ? "incerta_falta" : "incerta";
          if (m.seq === g.mensagens[g.mensagens.length - 1]) { const q = g.respostas.find((y) => naoEx.has(p.protocolo + "#" + y)); if (q) naoExibida(x, porSeq.get(q)); }
        } else if (fechada) {
          // a resposta que fechou esta mensagem é de outra: de uma ANTERIOR, esta se perdeu (C-3/C-3b); de uma posterior, a conversa seguiu
          const perdida = !msgs.some((y) => y.seq > m.seq && respondida(y));
          x.fechada_por = fechada.r.seq; x.fechada_dona = fechada.dona; x.situacao = perdida ? "sem_propria" : "superada"; if (perdida) x.causa = "servidor";
        } else if (ac.estado === "tratada") x.situacao = "tratada";
        else {
          const janela = ev.filter((e) => e.seq > m.seq && (!prox || e.seq < prox.seq) && (FALHAS.includes(e.tipo) || PROGRESSO.includes(e.tipo))), ult = janela[janela.length - 1];
          const erro = s && s.falha ? String(s.falha) : ult && FALHAS.includes(ult.tipo) ? { impedimento: "impedimento registrado", motor_recusado: "Motor recusado", vinculo_recusado: "vínculo recusado" }[ult.tipo] : null;
          const seguiu = msgs.some((y) => y.seq > m.seq && comProva(y));   // estimativa não prova que a conversa seguiu
          x.motivo = erro || ""; if (erro) { x.situacao = seguiu ? "falha_superada" : "falha"; x.causa = seguiu ? null : "servidor"; }
          x._aberta = seguiu ? "seguiu" : "sim";
        }
        mensagens.push(x);
      });
    }
    function naoExibida(x, r) { x.situacao = "nao_exibida"; x.causa = "tela"; x.nao_exibida_em = r.em; x.nao_exibida_desde = naoEx.get(x.protocolo + "#" + r.seq).desde || null; }
    const srvAgora = ent.servidor ? ms(ent.servidor.agora) : null, lidoEm = ent.servidor ? ms(ent.servidor.lido_em) : null;
    const dif = srvAgora !== null && lidoEm !== null ? lidoEm - srvAgora : difRelogio(comMedida), idade = (em) => Math.max(0, agora - dif - ms(em));
    for (const x of mensagens) if (x._aberta) {
      const seguiu = x._aberta === "seguiu", v = idade(x.em); delete x._aberta;
      if (seguiu && (x.situacao || v > meta)) { x.situacao = x.situacao || "superada"; continue; }   // resposta fora de ordem: até a meta, a desta mensagem ainda pode chegar
      x.aberta_ms = v;
      if (!x.situacao) x.situacao = v <= meta ? "aguardando" : v <= limite ? "atraso_em_curso" : "sem_resposta";
      if (x.situacao !== "falha") x.causa = x.situacao === "aguardando" ? null : "servidor";
    }
    for (const g of conjuntos) {
      g.aberta_ms = idade(g.em); g.situacao = !g.faltam ? "completo" : g.seguiu ? "seguiu" : g.aberta_ms <= limite ? "aguardando" : "falta"; g.alerta = g.situacao === "falta";
      if (g.alerta) for (const x of mensagens) if (x.protocolo === g.protocolo && g.mensagens.includes(x.seq)) x.no_alerta = true;
      if (g.situacao === "aguardando") for (const x of mensagens) if (x.protocolo === g.protocolo && x.situacao === "incerta_falta" && g.mensagens.includes(x.seq)) x.situacao = "incerta";
    }
    for (const [i, q] of (ent.pendentes || []).entries()) mensagens.push({ id: "aparelho#" + i + "#" + q.em, protocolo: "", projeto: q.projeto || "", seq: null, em: q.em, anexos: 0, resposta_seq: null, resposta_em: null, vinculo: null, comprovado: false, classe: "sem_confirmada", estimativa: null, respostas_extra: [], candidatas: [], servidor_ms: null, tela_ms: null, total_ms: null,
      situacao: "nao_enviada", causa: "tela", motivo: "guardada no aparelho, sem protocolo", nota: "", fora_ms: 0, aberta_ms: Math.max(0, agora - (ms(q.em) ?? agora)) });
    mensagens.sort((a, b) => (ms(b.em) || 0) - (ms(a.em) || 0) || (b.seq || 0) - (a.seq || 0));
    const quedas = ((ent.rota && ent.rota.quedas) || []).slice();
    return { versao: VERSAO, agora: new Date(agora).toISOString(), metaMs: meta, semRespostaMs: limite, relogio_ms: Math.abs(dif) > 1000 ? Math.round(dif) : 0, mensagens, conjuntos, quedas,
      alertas: mensagens.filter((x) => SITUACOES[x.situacao].alerta).length + conjuntos.filter((g) => g.alerta).length + quedas.filter((q) => !q.ate).length };
  }

  /** recorte por período (ms; 0 = tudo). Mensagem que ainda pede atenção aparece sempre, mesmo fora do período. */
  function recortar(a, periodoMs) {
    const corte = periodoMs ? ms(a.agora) - periodoMs : -Infinity;
    return a.mensagens.filter((x) => (ms(x.em) || 0) >= corte || SITUACOES[x.situacao].alerta || x.no_alerta);
  }
  function resumir(lista, metaMs = META_MS) {
    const resp = lista.filter((x) => x.comprovado), med = resp.filter((x) => x.tela_ms !== null), telaOk = med.filter((x) => (x.fora_ms || 0) <= 1000);
    const classe = (c) => lista.filter((x) => x.classe === c), parte = (l, k) => ({ n: l.length, mediana: mediana(l.map((x) => x[k])), pior: max(l.map((x) => x[k])) }), max = (l) => (l.length ? Math.max(...l) : null), n = (...s) => lista.filter((x) => s.includes(x.situacao)).length;
    return { mensagens: lista.length, respondidas: resp.length, no_prazo: resp.filter((x) => x.situacao === "no_prazo").length, atrasadas: n("atrasada", "atraso_em_curso"), falhas: n("falha", "falha_superada", "nao_enviada", "nao_exibida"),
      sem_resposta: n("sem_resposta"), superadas: n("superada", "sem_propria"), vinculos: { comprovadas: classe("comprovada").length, estimadas: classe("estimada").length, indeterminadas: classe("indeterminada").length, sem_confirmada: classe("sem_confirmada").length },
      estimativa: { ...parte(classe("estimada").map((x) => x.estimativa), "servidor_ms"), ate_meta: classe("estimada").filter((x) => (x.estimativa.total_ms ?? x.estimativa.servidor_ms) <= metaMs).length }, com_anexo: lista.filter((x) => x.anexos > 0).length, aguardando: n("aguardando"),
      servidor: { n: resp.length, mediana: mediana(resp.map((x) => x.servidor_ms)), pior: max(resp.map((x) => x.servidor_ms)), acima: resp.filter((x) => x.servidor_ms > metaMs).length },
      processamento: parte(resp.filter((x) => x.processamento_ms != null), "processamento_ms"), so_servidor: parte(resp.filter((x) => x.processamento_ms != null), "so_servidor_ms"),
      tela: { n: telaOk.length, mediana: mediana(telaOk.map((x) => x.tela_ms)), pior: max(telaOk.map((x) => x.tela_ms)) },
      total: { n: telaOk.length, mediana: mediana(telaOk.map((x) => x.total_ms)), pior: max(telaOk.map((x) => x.total_ms)) } };
  }
  const GRUPOS = { todas: null, atencao: Object.keys(SITUACOES).filter((k) => SITUACOES[k].alerta), atrasadas: ["atrasada", "atraso_em_curso"], falhas: ["falha", "falha_superada", "nao_enviada", "nao_exibida"], sem_resposta: ["sem_resposta", "sem_propria", "superada", "incerta_falta"], sem_prova: null };
  const CLASSES = ["comprovada", "estimada", "indeterminada", "sem_confirmada"];
  const filtrar = (lista, g) => (g === "atencao" ? lista.filter((x) => SITUACOES[x.situacao].alerta || x.no_alerta) : g === "sem_prova" ? lista.filter((x) => x.classe === "estimada" || x.classe === "indeterminada") : CLASSES.includes(g) ? lista.filter((x) => x.classe === g) : GRUPOS[g] ? lista.filter((x) => GRUPOS[g].includes(x.situacao)) : lista);

  /** "1,4 s" · "45 s" · "2 min 16 s" · "1 h 5 min" · "3 dias" */
  function duracao(v) {
    if (v === null || v === undefined || !Number.isFinite(v)) return "—";
    if (v < 9950) return (v / 1000).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + " s";
    const s = Math.round(v / 1000); if (s < 60) return s + " s";
    const m = Math.floor(s / 60); if (m < 60) return m + " min" + (s % 60 ? " " + (s % 60) + " s" : "");
    const h = Math.floor(m / 60); if (h < 48) return h + " h" + (m % 60 ? " " + (m % 60) + " min" : "");
    return Math.floor(h / 24) + " dias";
  }
  return { VERSAO, META_MS, SEM_RESPOSTA_MS, SITUACOES, GRUPOS, CLASSES, analisar, parear, recortar, resumir, filtrar, mediana, duracao };
});
