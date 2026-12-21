/* Comunicação da Joana · núcleo do monitoramento (D6, 21/12/2026). Funções puras: sem rede, sem tela, sem gravação.
 *
 * Entrada (analisar): só horários e tipos de registro. O TEXTO das mensagens não entra aqui (a ponte descarta antes).
 *   protocolos  [{ protocolo, projeto, eventos:[{ seq, tipo, autor, em, natureza? }] }]   rota do D4 (hora do servidor)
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
 * Sem medição neste aparelho, "tela" e "total" ficam vazios: nada é estimado, e a meta é conferida só pelo servidor.
 */
(function (raiz, fab) { if (typeof module === "object" && module.exports) module.exports = fab(); else raiz.ComunicacaoJoana = fab(); })(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const VERSAO = "1.0.0", META_MS = 15000, SEM_RESPOSTA_MS = 120000;   // 120 s = devolver_apos_s da função do D1
  const MINHAS = ["pedido", "mensagem_solicitante", "correcao_solicitada"];
  const FALHAS = ["impedimento", "motor_recusado", "vinculo_recusado"];
  const PROGRESSO = ["encaminhado", "andamento", "entrega", "revisao", "aprovado", "aprovacao_visual"];
  const SITUACOES = {
    no_prazo: { rotulo: "Dentro da meta", nivel: "ok" },
    aguardando: { rotulo: "Aguardando", nivel: "az" },
    atraso_em_curso: { rotulo: "Atrasada agora", nivel: "ag", alerta: true },
    atrasada: { rotulo: "Respondida com atraso", nivel: "ag" },
    sem_resposta: { rotulo: "Sem resposta", nivel: "no", alerta: true },
    superada: { rotulo: "Sem resposta própria", nivel: "" },
    falha: { rotulo: "Falha", nivel: "no", alerta: true },
    falha_superada: { rotulo: "Falha (conversa seguiu)", nivel: "" },
    nao_exibida: { rotulo: "Gravada, não exibida", nivel: "no", alerta: true },
    nao_enviada: { rotulo: "Não enviada", nivel: "no", alerta: true },
  };
  const ms = (t) => { const v = Date.parse(t); return Number.isFinite(v) ? v : null; };
  const num = (v) => (v !== null && v !== "" && v !== undefined && Number.isFinite(Number(v)) ? Number(v) : null);
  const minha = (e) => e.autor === "solicitante" && MINHAS.includes(e.tipo);
  // a mesma regra do D5/Central: recebimento, trecho, análise e resposta parcial não são resposta
  const definitiva = (e) => e.tipo === "resposta_joana" && e.autor === "joana" && e.parcial !== true && !["recebimento", "trecho", "analise"].includes(e.natureza || "");

  /** liga cada mensagem à sua resposta. Vínculo "exato" vem do servidor; senão, pela ordem da conversa. */
  function parear(eventos, exato) {
    const ev = (eventos || []).filter((e) => e && num(e.seq) !== null && ms(e.em) !== null).map((e) => ({ ...e, seq: Number(e.seq) })).sort((a, b) => a.seq - b.seq);
    const pares = new Map(), usadas = new Set(), msgs = ev.filter(minha), resp = ev.filter(definitiva);
    for (const m of msgs) { const s = exato && exato.get(m.seq); const r = s != null && resp.find((x) => x.seq === s && x.seq > m.seq); if (r) { pares.set(m.seq, { r, vinculo: "exato" }); usadas.add(r.seq); } }
    // blocos: mensagens seguidas, depois as respostas até a próxima mensagem
    let bloco = [], fila = [];
    const fechar = () => {
      const abertas = bloco.filter((m) => !pares.has(m.seq));
      if (abertas.length && fila.length) {
        const juntas = abertas.length > 1 && fila.length >= abertas.length && abertas.every((m, i) => !i || ms(m.em) - ms(abertas[i - 1].em) <= 60000);
        if (juntas) abertas.forEach((m, i) => pares.set(m.seq, { r: fila[i], vinculo: "ordem" }));                    // enviadas em sequência: uma resposta para cada
        else pares.set(abertas[abertas.length - 1].seq, { r: fila[0], vinculo: "ordem" });                            // a resposta é da última mensagem
      }
      bloco = []; fila = [];
    };
    for (const e of ev) {
      if (minha(e)) { if (fila.length) fechar(); bloco.push(e); }
      else if (definitiva(e) && !usadas.has(e.seq) && bloco.length) fila.push(e);
    }
    fechar();
    return { ev, msgs, pares };
  }

  /** a medição do aparelho que pertence a esta mensagem (1.1.0: pela sequência; 1.0.0: pelo toque mais próximo, até 60 s) */
  function medidaDe(medidas, prot, m, r, usadas) {
    const doProt = medidas.filter((x) => x && x.protocolo === prot && !usadas.has(x) && num(x.resposta_visivel_ms) !== null);
    let x = doProt.find((y) => num(y.seq_mensagem) === m.seq);
    if (!x && r) x = doProt.find((y) => num(y.seq_mensagem) === null && num(y.seq_resposta) === r.seq);
    if (!x) {
      const perto = doProt.filter((y) => num(y.seq_mensagem) === null && num(y.seq_resposta) === null && ms(y.toque_em) !== null)
        .map((y) => ({ y, d: Math.abs(ms(y.toque_em) + (num(y.registro_ms) || 0) / 2 - ms(m.em)) })).filter((z) => z.d <= 60000).sort((a, b) => a.d - b.d);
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

  function analisar(ent) {
    const cfg = ent.config || {}, meta = num(cfg.metaMs) || META_MS, limite = Math.max(meta, num(cfg.semRespostaMs) || SEM_RESPOSTA_MS);
    const agora = ms(ent.agora) ?? Date.now(), medidas = (ent.medidas || []).slice(), usadas = new Set();
    const srv = new Map(); for (const s of (ent.servidor && ent.servidor.mensagens) || []) srv.set(s.protocolo + "#" + s.seq, s);
    const naoEx = new Map((ent.naoExibidas || []).map((x) => [x.protocolo + "#" + x.seq, x]));
    const mensagens = [], comMedida = [];
    for (const p of ent.protocolos || []) {
      const exato = new Map(); for (const s of srv.values()) if (s.protocolo === p.protocolo && num(s.resposta_seq) !== null) exato.set(Number(s.seq), Number(s.resposta_seq));
      const { ev, msgs, pares } = parear(p.eventos, exato);
      msgs.forEach((m, i) => {
        const par = pares.get(m.seq), r = par ? par.r : null, prox = msgs[i + 1] || null, s = srv.get(p.protocolo + "#" + m.seq) || null;
        const x = { id: p.protocolo + "#" + m.seq, protocolo: p.protocolo, projeto: p.projeto || "", seq: m.seq, em: m.em, resposta_seq: r ? r.seq : null, resposta_em: r ? r.em : null,
          vinculo: par ? par.vinculo : null, servidor_ms: r ? Math.max(0, ms(r.em) - ms(m.em)) : null, tela_ms: null, total_ms: null, registro_ms: null, primeiro_ms: null, fora_ms: 0,
          espera_ms: s ? num(s.espera_ms) : null, modelo_ms: s ? num(s.modelo_ms) : null, tentativas: s ? num(s.tentativas) : null, situacao: null, causa: null, motivo: "", nota: "", base: null, aberta_ms: null };
        if (r) {
          const md = medidaDe(medidas, p.protocolo, m, r, usadas);
          if (md) {
            const total = num(md.resposta_visivel_ms); comMedida.push({ medida: md, em: ms(m.em) });
            x.registro_ms = num(md.registro_ms); x.primeiro_ms = num(md.primeiro_trecho_ms); x.fora_ms = num(md.fora_ms) || 0; x.via = md.via || null;
            if (total - x.servidor_ms >= -250) { x.total_ms = total; x.tela_ms = Math.max(0, total - x.servidor_ms); }
            else x.nota = "A medição deste aparelho não combina com os registros do servidor; foi descartada.";
          }
          Object.assign(x, vereditoDaResposta(x, meta));
          if (s && s.falha) x.nota = "Houve falha antes da resposta: " + s.falha + ".";
          if (x.fora_ms > 1000) x.nota = "Você saiu da conversa durante a espera; por isso só o tempo de servidor conta para a meta.";
          if (naoEx.has(p.protocolo + "#" + r.seq)) { x.situacao = "nao_exibida"; x.causa = "tela"; x.nao_exibida_desde = naoEx.get(p.protocolo + "#" + r.seq).desde || null; }
        } else {
          const janela = ev.filter((e) => e.seq > m.seq && (!prox || e.seq < prox.seq) && (FALHAS.includes(e.tipo) || PROGRESSO.includes(e.tipo))), ult = janela[janela.length - 1];
          const erro = s && s.falha ? String(s.falha) : ult && FALHAS.includes(ult.tipo) ? { impedimento: "impedimento registrado", motor_recusado: "Motor recusado", vinculo_recusado: "vínculo recusado" }[ult.tipo] : null;
          if (prox) { x.situacao = erro ? "falha_superada" : "superada"; x.motivo = erro || ""; }
          else { x.situacao = erro ? "falha" : null; x.motivo = erro || ""; x._aberta = true; if (erro) x.causa = "servidor"; }
        }
        mensagens.push(x);
      });
    }
    const srvAgora = ent.servidor ? ms(ent.servidor.agora) : null, lidoEm = ent.servidor ? ms(ent.servidor.lido_em) : null;
    const dif = srvAgora !== null && lidoEm !== null ? lidoEm - srvAgora : difRelogio(comMedida);
    for (const x of mensagens) if (x._aberta) {
      delete x._aberta; x.aberta_ms = Math.max(0, agora - dif - ms(x.em));
      if (!x.situacao) x.situacao = x.aberta_ms <= meta ? "aguardando" : x.aberta_ms <= limite ? "atraso_em_curso" : "sem_resposta";
      if (x.situacao !== "falha") x.causa = x.situacao === "aguardando" ? null : "servidor";
    }
    for (const [i, q] of (ent.pendentes || []).entries()) mensagens.push({ id: "aparelho#" + i + "#" + q.em, protocolo: "", projeto: q.projeto || "", seq: null, em: q.em, resposta_seq: null, resposta_em: null, servidor_ms: null, tela_ms: null, total_ms: null,
      situacao: "nao_enviada", causa: "tela", motivo: "guardada no aparelho, sem protocolo", nota: "", fora_ms: 0, aberta_ms: Math.max(0, agora - (ms(q.em) ?? agora)) });
    mensagens.sort((a, b) => (ms(b.em) || 0) - (ms(a.em) || 0) || (b.seq || 0) - (a.seq || 0));
    const quedas = ((ent.rota && ent.rota.quedas) || []).slice();
    return { versao: VERSAO, agora: new Date(agora).toISOString(), metaMs: meta, semRespostaMs: limite, relogio_ms: Math.abs(dif) > 1000 ? Math.round(dif) : 0, mensagens, quedas,
      alertas: mensagens.filter((x) => SITUACOES[x.situacao].alerta).length + quedas.filter((q) => !q.ate).length };
  }

  /** recorte por período (ms; 0 = tudo). Mensagem que ainda pede atenção aparece sempre, mesmo fora do período. */
  function recortar(a, periodoMs) {
    const corte = periodoMs ? ms(a.agora) - periodoMs : -Infinity;
    return a.mensagens.filter((x) => (ms(x.em) || 0) >= corte || SITUACOES[x.situacao].alerta);
  }
  function resumir(lista, metaMs = META_MS) {
    const resp = lista.filter((x) => x.servidor_ms !== null), med = resp.filter((x) => x.tela_ms !== null), telaOk = med.filter((x) => (x.fora_ms || 0) <= 1000);
    const max = (l) => (l.length ? Math.max(...l) : null), n = (...s) => lista.filter((x) => s.includes(x.situacao)).length;
    return { mensagens: lista.length, respondidas: resp.length, no_prazo: resp.filter((x) => x.situacao === "no_prazo").length, atrasadas: n("atrasada", "atraso_em_curso"), falhas: n("falha", "falha_superada", "nao_enviada", "nao_exibida"),
      sem_resposta: n("sem_resposta"), superadas: n("superada"), aguardando: n("aguardando"),
      servidor: { n: resp.length, mediana: mediana(resp.map((x) => x.servidor_ms)), pior: max(resp.map((x) => x.servidor_ms)), acima: resp.filter((x) => x.servidor_ms > metaMs).length },
      tela: { n: telaOk.length, mediana: mediana(telaOk.map((x) => x.tela_ms)), pior: max(telaOk.map((x) => x.tela_ms)) },
      total: { n: telaOk.length, mediana: mediana(telaOk.map((x) => x.total_ms)), pior: max(telaOk.map((x) => x.total_ms)) } };
  }
  const GRUPOS = { todas: null, atencao: Object.keys(SITUACOES).filter((k) => SITUACOES[k].alerta), atrasadas: ["atrasada", "atraso_em_curso"], falhas: ["falha", "falha_superada", "nao_enviada", "nao_exibida"], sem_resposta: ["sem_resposta", "superada"] };
  const filtrar = (lista, g) => (GRUPOS[g] ? lista.filter((x) => GRUPOS[g].includes(x.situacao)) : lista);

  /** "1,4 s" · "45 s" · "2 min 16 s" · "1 h 5 min" · "3 dias" */
  function duracao(v) {
    if (v === null || v === undefined || !Number.isFinite(v)) return "—";
    if (v < 9950) return (v / 1000).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + " s";
    const s = Math.round(v / 1000); if (s < 60) return s + " s";
    const m = Math.floor(s / 60); if (m < 60) return m + " min" + (s % 60 ? " " + (s % 60) + " s" : "");
    const h = Math.floor(m / 60); if (h < 48) return h + " h" + (m % 60 ? " " + (m % 60) + " min" : "");
    return Math.floor(h / 24) + " dias";
  }
  return { VERSAO, META_MS, SEM_RESPOSTA_MS, SITUACOES, GRUPOS, analisar, parear, recortar, resumir, filtrar, mediana, duracao };
});
