/*
 * Acompanhamento POR DEMANDA (D6, 21/12/2026), pedido da Joana (Coordenação Geral) via Renato.
 * Reaproveita o que já existe: o núcleo do painel D1–D8 (acompanhamento-core.js: EQUIPE, demandaCitada, devDoRamo, limpar,
 * lerEntrega, duracao) e as sessões manuais (SESSAO-MANUAL/1). Só LÊ. Nada aqui emite ordem nem grava.
 *
 * Fontes por demanda (todas com horário):
 *   public.demandas (status = etapa, criado_em, atualizado_em, prazo — se um dia existir) · public.demanda_eventos (quando, por, texto)
 *   Central: ordens cujo texto cita "Demanda nº N" (fases escritas pelo próprio agente, impedimentos, conclusão com ENTREGA)
 *   Sessões manuais com campo demanda · Repositório: commits cujo título cita "Demanda N" (dev pelo ramo claude/dN-*)
 *
 * Regras (Joana): NÃO inventar percentual nem disponibilidade. Cada campo diz de onde veio e quando.
 *   - Responsável atual: só quem tem ordem aberta ou sessão aberta citando a demanda. Sem isso, mostra "último registro" ou
 *     "indicado no registro da Joana", sempre rotulado — nunca como atual.
 *   - Esquecida: aberta e sem NENHUM registro (de nenhuma fonte) há mais que o limite (padrão 72 h). É para conferir, não diz abandono.
 *   - Atrasada: só com prazo de alguma fonte (prazo da demanda, prazo de execução do agente na Central, próximo sinal da sessão).
 *     Sem prazo na fonte → "atraso não calculável".
 *   - Sem responsável: aberta e sem ordem/sessão aberta, sem trabalho registrado e sem indicação.
 *   - Próxima ação: sugestão por regra, com quem e por quê. Nunca vira ordem.
 *
 * Uso: AcompanhamentoDemandas.montar(entrada, { esquecidaH }) → { formato, geradoEm, demandas[], contagem, regras }
 *      AcompanhamentoDemandas.resumoParaJoana(r) → { formato: "ACOMPANHAMENTO-DEMANDAS/1", texto, demandas[] }
 */
(function (raiz, fabrica) {
  if (typeof module === "object" && module.exports) module.exports = fabrica(require("../acompanhamento-core.js"), require("../sessoes/sessoes-manuais.js"));
  else raiz.AcompanhamentoDemandas = fabrica(raiz.AcompanhamentoCore, raiz.SessoesManuais);
})(typeof self !== "undefined" ? self : this, function (C, SM) {
  "use strict";
  const FORMATO = "ACOMPANHAMENTO-DEMANDAS/1";
  const ms = (t) => { if (t == null || t === "") return null; const n = Date.parse(t); return Number.isFinite(n) ? n : null; };
  const iso = (n) => (n == null ? null : new Date(n).toISOString());
  const ETAPAS = ["registrada", "em_desenvolvimento", "em_teste", "aguardando_validacao", "concluida"];
  const ROT_ETAPA = { registrada: "Registrada", em_desenvolvimento: "Em desenvolvimento", em_teste: "Em teste", aguardando_validacao: "Aguardando validação", concluida: "Concluída", cancelada: "Cancelada" };
  const ENCERRADA = new Set(["concluida", "cancelada", "arquivada"]);
  const FINAIS = new Set(["concluida", "cancelada", "recusada"]);
  const DE_FORA = new Set(["central", "joana", "renato", "operador"]);
  const TRABALHO = new Set(["recebida", "sessao_iniciada", "execucao"]);
  const AUDITORES = new Set(["D3", "D5"]);
  const ESQUECIDA_H = 72;
  const RE = {
    aprovou: /\b(aprovou|aprovad[oa]s?|autorizou|autoriza[çc][ãa]o registrada)\b/i,
    aguardaAprov: /(aguard\w* (a )?(aprova|valida|decis)|pendente de (aprova|valida)|para aprova[çc][ãa]o|p\/ aprova[çc][ãa]o|aguarda resultado)/i,
    bloqueio: /(bloquead|impedid|impedimento|depende d|aguardando (o |a |os |as )?(entrega|resposta|retorno|D\d)|fora do ar)/i,
    condicao: /(somente ap[óo]s|s[óo] ap[óo]s|n[ãa]o iniciar antes|antes de qualquer|depois que .{0,40}(validad|conclu))/i,
    auditoria: /(auditori|parecer|ressalva|\bAPT[OA]\b|N[ÃA]O APT)/i,
    correcao: /(corre[çc][ãa]o|corre[çc][õo]es|corrig|ressalva|contraprova)/i,
    naoApto: /N[ÃA]O[ -]APT[OA]/i,
    apto: /\bAPT[OA]\b/i,
  };
  const ids2ap = {};
  for (const e of C.EQUIPE) for (const id of e.ids) ids2ap[id] = e.apelido;
  const apDe = (x) => { if (!x) return null; if (/^D[1-8]$/.test(x)) return x; if (ids2ap[x]) return ids2ap[x]; const m = /^d([1-8])\b/i.exec(String(x)); return m ? "D" + m[1] : null; };
  const L = (t, n) => C.limpar(t, n || 160);
  const mais = (a, b) => (!a ? b : !b ? a : ms(b.em) > ms(a.em) ? b : a);
  const menos = (a, b) => (!a ? b : !b ? a : ms(b.em) < ms(a.em) ? b : a);

  function montar(entrada, opc) {
    const E = entrada || {};
    const o = opc || {};
    const agora = ms(E.agora) ?? Date.now();
    const esquecidaH = Number(o.esquecidaH) > 0 ? Number(o.esquecidaH) : Number(E.esquecidaH) > 0 ? Number(E.esquecidaH) : ESQUECIDA_H;
    const ordens = (E.central && Array.isArray(E.central.ordens) ? E.central.ordens : []).filter((x) => x && x.tipo !== "controle");
    const agentes = E.resumo && Array.isArray(E.resumo.agentes) ? E.resumo.agentes : [];
    const repo = Array.isArray(E.repositorio) ? E.repositorio : [];
    const agrup = SM && Array.isArray(E.sessoes) ? SM.agrupar(E.sessoes) : { porDev: {} };
    const sessoes = Object.values(agrup.porDev).flatMap((x) => x.sessoes || []);
    const prazoDe = (ag) => { const a = agentes.find((x) => apDe(x.id) === ag); return a && Number(a.prazo_execucao_min) > 0 ? Number(a.prazo_execucao_min) : null; };

    const demandas = (Array.isArray(E.demandas) ? E.demandas : []).filter((d) => d && d.id != null).map((d) => {
      const id = Number(d.id);
      const cita = (t) => C.demandaCitada(t) === id;
      const ev = (Array.isArray(d.eventos) ? d.eventos : []).filter((x) => ms(x.quando) != null)
        .map((x) => ({ em: iso(ms(x.quando)), por: String(x.por || ""), texto: L(x.texto, 220) })).sort((a, b) => ms(a.em) - ms(b.em));
      const encerrada = ENCERRADA.has(d.status);
      const trabalho = [];      // registros de trabalho (quem fez o quê, quando)
      const abertos = [];       // ordem/sessão aberta citando a demanda → responsável atual
      const deps = [];          // dependências e impedimentos
      const entregas = [];
      const auditorias = [], correcoes = [];
      const atrasos = [];
      let ultima = null;
      const toca = (em, fonte, texto) => { if (ms(em) != null) ultima = mais(ultima, { em: iso(ms(em)), fonte, texto }); };
      toca(d.atualizado_em, "demanda (registro)", "status " + (ROT_ETAPA[d.status] || d.status));
      toca(d.ultimo_evento, "histórico da demanda", null);
      for (const x of ev) toca(x.em, "histórico da demanda (" + x.por + ")", x.texto);

      /* ---- Central: ordens que citam a demanda ---- */
      for (const od of ordens.filter((x) => cita(x.texto))) {
        const ag = apDe(od.para);
        const at = (Array.isArray(od.atividade) ? od.atividade : []).filter((a) => ms(a.em) != null).sort((a, b) => ms(a.em) - ms(b.em));
        const prop = at.filter((a) => a.por && !DE_FORA.has(a.por));
        for (const a of at) toca(a.em, "Central · " + od.codigo + " (" + a.fase + ")", null);
        const ini = prop.find((a) => TRABALHO.has(a.fase));
        if (ini) trabalho.push({ em: iso(ms(ini.em)), dev: ag, fonte: "Central · " + od.codigo, texto: "começou (" + ini.fase + ")" });
        const tipoAud = od.tipo === "auditar" || AUDITORES.has(ag);
        const conc = [...prop].reverse().find((a) => a.fase === "conclusao");
        if (od.estado === "concluida" && conc) {
          const item = { em: iso(ms(conc.em)), dev: ag, fonte: "Central · " + od.codigo, texto: L(od.texto, 140), entrega: C.lerEntrega(conc.detalhe) };
          (tipoAud ? auditorias : entregas).push(tipoAud ? Object.assign(item, { resultado: RE.naoApto.test(conc.detalhe) ? "não apto" : RE.apto.test(conc.detalhe) ? "apto" : "parecer registrado" }) : item);
          trabalho.push({ em: item.em, dev: ag, fonte: item.fonte, texto: "concluiu" });
        }
        if (!FINAIS.has(od.estado)) {
          const desde = ini ? ms(ini.em) : null;
          abertos.push({ dev: ag, fonte: "Central · ordem " + od.codigo + " (" + od.estado + ")", desde: iso(desde ?? ms(od.criada_em)), comecou: !!ini, em: iso(ms((at[at.length - 1] || {}).em) ?? ms(od.atualizada_em)) });
          const imp = od.estado === "impedida" ? [...at].reverse().find((a) => a.fase === "impedimento") : null;
          if (imp) deps.push({ tipo: "impedimento", atual: true, em: iso(ms(imp.em)), fonte: "Central · " + od.codigo, quem: ag, texto: L(String(imp.detalhe || "impedida").replace(/^central:\s*/i, ""), 160) });
          const pz = prazoDe(ag);
          if (pz && desde != null && od.estado !== "impedida" && agora - desde > pz * 60000)
            atrasos.push({ fonte: "Central · " + od.codigo, texto: "em execução há " + C.duracao(agora - desde) + " (prazo de execução do " + ag + ": " + C.duracao(pz * 60000) + ")" });
        }
      }

      /* ---- sessões manuais com a demanda ---- */
      for (const s of sessoes.filter((x) => x.demanda != null && String(x.demanda) === String(id))) {
        const fonte = "sessão manual " + s.sessao_id;
        toca(s.ultima, fonte, s.texto);
        if (!s.semInicio && s.inicio) trabalho.push({ em: iso(ms(s.inicio)), dev: s.dev, fonte, texto: "começou: " + L(s.titulo || s.texto, 120) });
        if (s.estado === "concluida") {
          const item = { em: iso(ms(s.concluidaEm)), dev: s.dev, fonte, texto: L(s.texto || s.titulo, 140), entrega: s.entrega || null };
          if (AUDITORES.has(s.dev)) auditorias.push(Object.assign(item, { resultado: RE.naoApto.test(s.texto) ? "não apto" : RE.apto.test(s.texto) ? "apto" : "parecer registrado" }));
          else entregas.push(item);
          trabalho.push({ em: item.em, dev: s.dev, fonte, texto: "concluiu" });
        } else {
          abertos.push({ dev: s.dev, fonte: fonte + " (" + (s.estado === "em_andamento" ? "em andamento" : s.estado) + ")", desde: s.inicio ? iso(ms(s.inicio)) : null, comecou: !s.semInicio, em: iso(ms(s.ultima)) });
          if (s.estado === "impedida" || s.estado === "aguardando")
            deps.push({ tipo: s.estado === "impedida" ? "impedimento" : "dependencia", atual: true, em: iso(ms(s.ultima)), fonte, quem: s.dev, texto: L(s.motivo || s.texto, 160) });
          if (s.estado === "em_andamento" && Number(s.proximo_sinal_min) > 0 && agora - ms(s.ultima) > s.proximo_sinal_min * 60000)
            atrasos.push({ fonte, texto: "sinal combinado a cada " + C.duracao(s.proximo_sinal_min * 60000) + "; último há " + C.duracao(agora - ms(s.ultima)) });
        }
      }

      /* ---- repositório: commits que citam a demanda ---- */
      for (const r of repo.filter((x) => cita(x.titulo))) {
        const dev = C.devDoRamo(r.ramo);
        if (!dev || ms(r.em) == null) continue;
        const item = { em: iso(ms(r.em)), dev, fonte: "repositório · " + r.ramo, texto: L(r.titulo, 160), entrega: { repo: r.repo, ramo: r.ramo, commit: r.sha || null } };
        toca(r.em, "repositório · " + r.ramo + " (" + dev + ")", r.titulo);
        if (AUDITORES.has(dev)) auditorias.push(Object.assign(item, { resultado: RE.naoApto.test(r.titulo) ? "não apto" : RE.apto.test(r.titulo) ? "apto" : "auditoria registrada" }));
        else {
          entregas.push(Object.assign(item, { nota: "envio ao ramo (não é aprovação)" }));
          if (RE.correcao.test(r.titulo)) correcoes.push(item);
        }
        trabalho.push({ em: item.em, dev, fonte: item.fonte, texto: AUDITORES.has(dev) ? "auditou" : "enviou ao ramo" });
      }

      /* ---- histórico da demanda (registro da Joana/Estúdio): aprovações, pendências, dependências, auditoria ---- */
      let ultAprov = null, ultPedAprov = null;
      for (const x of ev) {
        if (RE.aguardaAprov.test(x.texto)) ultPedAprov = { em: x.em, fonte: "histórico da demanda (" + x.por + ")", texto: x.texto };
        else if (RE.aprovou.test(x.texto)) ultAprov = { em: x.em, fonte: "histórico da demanda (" + x.por + ")", texto: x.texto };
        if (RE.condicao.test(x.texto)) deps.push({ tipo: "condicao", atual: false, em: x.em, fonte: "histórico da demanda (" + x.por + ")", quem: null, texto: x.texto });
        else if (RE.bloqueio.test(x.texto)) deps.push({ tipo: "registro", atual: false, em: x.em, fonte: "histórico da demanda (" + x.por + ")", quem: null, texto: x.texto });
        if (RE.auditoria.test(x.texto) && !/^estudio/.test(x.por)) correcoes.push({ em: x.em, dev: null, fonte: "histórico da demanda (" + x.por + ")", texto: x.texto, registro: true });
      }
      // conversa do Estúdio com a Joana (por "estudio…" = solicitante pelo Estúdio; "joana…" = resposta da Joana)
      const ultPedido = [...ev].reverse().find((x) => /^estudio/.test(x.por)) || null;
      const ultJoana = [...ev].reverse().find((x) => /^joana/.test(x.por) && (!ultPedido || ms(x.em) >= ms(ev.find((y) => /^estudio/.test(y.por)).em))) || null;
      const semResposta = !!(ultPedido && (!ultJoana || ms(ultPedido.em) > ms(ultJoana.em)));
      const indicados = [...new Set(ev.filter((x) => /^joana/.test(x.por) && /(distribui|atribu|respons[áa]vel|encaminh|designad|fica com)/i.test(x.texto)).flatMap((x) => [...String(x.texto).matchAll(/\bD([1-8])\b/g)].map((m) => "D" + m[1])))].sort();

      /* ---- responsável ---- */
      const porDev = (lista) => [...new Set(lista.map((x) => x.dev).filter(Boolean))];
      abertos.sort((a, b) => ms(b.em) - ms(a.em));
      const trabOrd = [...trabalho].sort((a, b) => ms(b.em) - ms(a.em));
      const ultNaoAud = trabOrd.find((x) => x.dev && !AUDITORES.has(x.dev)) || trabOrd.find((x) => x.dev) || null;
      let responsavel;
      // auditor (D3/D5) com sessão ou ordem aberta é revisão: só vira responsável se ninguém mais estiver com a demanda
      const execAbertos = abertos.filter((x) => !AUDITORES.has(x.dev));
      const revisao = porDev(abertos.filter((x) => AUDITORES.has(x.dev)));
      const donos = execAbertos.length ? execAbertos : abertos;
      if (donos.length) responsavel = { tipo: "atual", devs: porDev(donos), texto: porDev(donos).join(", "), fonte: donos[0].fonte, em: donos[0].em,
        revisao: execAbertos.length ? revisao : [],
        nota: porDev(donos).length > 1 ? "mais de um desenvolvedor com a demanda aberta" : execAbertos.length && revisao.length ? "em revisão com " + revisao.join(", ") : null };
      else if (ultNaoAud) responsavel = { tipo: "ultimo", devs: [ultNaoAud.dev], texto: ultNaoAud.dev, fonte: ultNaoAud.fonte, em: ultNaoAud.em,
        nota: "último com registro de trabalho; nenhuma ordem ou sessão aberta confirma que continua com ele" };
      else if (d.status === "aguardando_validacao") responsavel = { tipo: "validacao", devs: [], texto: "validação (Renato / Joana)", fonte: "demanda (status)", em: ms(d.atualizado_em) != null ? iso(ms(d.atualizado_em)) : null,
        nota: "a etapa da fonte diz que está com a validação; nenhum desenvolvedor com trabalho aberto" };
      else if (ultPedido) responsavel = { tipo: "coordenacao", devs: [], texto: "Joana (coordenação)", fonte: "histórico da demanda (conversa no Estúdio)", em: (ultJoana && ms(ultJoana.em) > ms(ultPedido.em) ? ultJoana : ultPedido).em,
        nota: "conversa entre o solicitante e a Joana; nenhum desenvolvedor com trabalho registrado" };
      else if (indicados.length) responsavel = { tipo: "indicado", devs: indicados, texto: indicados.join(", "), fonte: "histórico da demanda (joana)", em: null,
        nota: "citado(s) no registro da Joana; sem registro de trabalho" };
      else responsavel = { tipo: "nenhum", devs: [], texto: null, fonte: null, em: null, nota: "nenhuma fonte indica quem está com a demanda" };

      /* ---- início, etapa, tempo ---- */
      const primeiro = trabalho.reduce((a, x) => menos(a, x), null);
      const inicio = { registro: ms(d.criado_em) != null ? iso(ms(d.criado_em)) : (ev[0] ? ev[0].em : null), trabalho: primeiro ? primeiro.em : null,
        fonteTrabalho: primeiro ? primeiro.fonte + (primeiro.dev ? " (" + primeiro.dev + ")" : "") : null };
      const i = ETAPAS.indexOf(d.status);
      const etapa = { status: d.status || null, rotulo: ROT_ETAPA[d.status] || (d.status ? String(d.status) : "sem etapa"), passo: i >= 0 ? i + 1 : null, de: ETAPAS.length,
        desde: ms(d.atualizado_em) != null ? iso(ms(d.atualizado_em)) : null, fonte: "demanda (status)" };
      if (primeiro && d.status === "registrada") etapa.nota = "a etapa da fonte continua \"registrada\", mas há trabalho registrado desde " + C.quando(primeiro.em) + " (atualizar o status na demanda)";
      const participantes = [...new Set(trabOrd.filter((x) => x.dev && !AUDITORES.has(x.dev)).map((x) => x.dev))];
      let tempo;
      if (encerrada) {
        const fim = ms(d.atualizado_em);
        tempo = primeiro && fim != null && fim >= ms(primeiro.em) ? { tipo: "encerrada", ms: fim - ms(primeiro.em), texto: "durou " + C.duracao(fim - ms(primeiro.em)) + " (do 1º registro de trabalho ao status " + etapa.rotulo.toLowerCase() + ")" }
          : { tipo: "encerrada", ms: null, texto: etapa.rotulo.toLowerCase() + (fim != null ? " em " + C.quando(iso(fim)) : "") };
      } else if (primeiro) tempo = { tipo: "em_execucao", ms: agora - ms(primeiro.em), texto: "em execução há " + C.duracao(agora - ms(primeiro.em)) + " (desde o 1º registro de trabalho)" };
      else tempo = { tipo: "sem_inicio", ms: inicio.registro ? agora - ms(inicio.registro) : null, texto: "sem registro de início de trabalho" + (inicio.registro ? "; registrada há " + C.duracao(agora - ms(inicio.registro)) : "") };

      /* ---- auditoria e correções ---- */
      auditorias.sort((a, b) => ms(b.em) - ms(a.em));
      correcoes.sort((a, b) => ms(b.em) - ms(a.em));
      const ultAud = auditorias[0] || null;
      const ultNaoApta = auditorias.find((x) => x.resultado === "não apto") || null;
      const corrigida = ultNaoApta ? correcoes.some((c) => !c.registro && ms(c.em) > ms(ultNaoApta.em)) || entregas.some((e) => ms(e.em) > ms(ultNaoApta.em) && RE.correcao.test(e.texto)) : false;
      const auditoria = { ultima: ultAud, pendenteCorrecao: !!(ultNaoApta && !corrigida && ultAud === ultNaoApta), naoApta: ultNaoApta, auditorias: auditorias.slice(0, 6), correcoes: correcoes.slice(0, 6) };

      /* ---- aprovação ---- */
      const envioAprov = entregas.filter((e) => RE.aguardaAprov.test(e.texto)).sort((a, b) => ms(b.em) - ms(a.em))[0] || null;
      const pedido = [ultPedAprov, envioAprov].reduce((a, x) => mais(a, x), null);
      let aprovacao;
      if (encerrada) aprovacao = { pendente: false, texto: "—", ultima: ultAprov };
      else if (d.status === "aguardando_validacao") aprovacao = { pendente: true, fonte: "demanda (status)", em: etapa.desde, texto: "aguardando validação" + (etapa.desde ? " desde " + C.quando(etapa.desde) : ""), ultima: ultAprov };
      else if (pedido && (!ultAprov || ms(pedido.em) > ms(ultAprov.em))) aprovacao = { pendente: true, fonte: pedido.fonte, em: pedido.em, texto: L(pedido.texto, 140), ultima: ultAprov };
      else aprovacao = { pendente: false, texto: ultAprov ? "última aprovação registrada em " + C.quando(ultAprov.em) : "nenhuma pendente registrada", ultima: ultAprov };

      /* ---- sinais ---- */
      const semRegistroMs = ultima ? agora - ms(ultima.em) : null;
      const prazoDem = ms(d.prazo);
      if (!encerrada && prazoDem != null && agora > prazoDem) atrasos.unshift({ fonte: "demanda (prazo)", texto: "prazo da demanda " + C.quando(iso(prazoDem)) + " vencido há " + C.duracao(agora - prazoDem) });
      const impAtual = deps.filter((x) => x.atual && x.tipo === "impedimento");
      const sinais = {
        esquecida: !encerrada && semRegistroMs != null && semRegistroMs > esquecidaH * 3600000,
        atrasada: !encerrada && atrasos.length > 0,
        semResponsavel: !encerrada && responsavel.tipo === "nenhum",
        impedida: !encerrada && impAtual.length > 0,
        aguardandoAprovacao: aprovacao.pendente,
        correcaoPendente: !encerrada && auditoria.pendenteCorrecao,
      };
      const atraso = sinais.atrasada ? { itens: atrasos } : { itens: [], texto: encerrada ? "—" : prazoDem == null ? "atraso não calculável: a fonte não informa prazo para esta demanda" : "dentro do prazo" };

      /* ---- próxima ação (sugestão por regra; nunca vira ordem) ---- */
      const dono = responsavel.devs.join(", ") || null;
      const condicao = [...deps].filter((x) => x.tipo === "condicao").sort((a, b) => ms(b.em) - ms(a.em))[0] || null;
      let proxima;
      if (encerrada) proxima = { quem: null, texto: "nenhuma: demanda " + etapa.rotulo.toLowerCase(), regra: "encerrada" };
      else if (impAtual.length) proxima = { quem: "Joana" + (impAtual[0].quem ? " com " + impAtual[0].quem : ""), texto: "resolver o impedimento: " + impAtual[0].texto, regra: "impedimento atual (" + impAtual[0].fonte + ")" };
      else if (sinais.correcaoPendente) proxima = { quem: dono || "Joana (designar)", texto: "corrigir os apontamentos da auditoria de " + ultNaoApta.dev + " (" + C.quando(ultNaoApta.em) + ")", regra: "auditoria não apta sem correção registrada depois" };
      else if (aprovacao.pendente) proxima = { quem: "Renato / Joana", texto: "validar: " + aprovacao.texto, regra: "aprovação pendente (" + aprovacao.fonte + ")" };
      else if (semResposta && responsavel.tipo === "coordenacao") proxima = { quem: "Joana", texto: "responder a mensagem de " + C.quando(ultPedido.em) + " (" + ultPedido.por.replace(/^estudio:?/, "") + ")", regra: "última mensagem do solicitante sem resposta registrada" };
      else if (sinais.semResponsavel && condicao) proxima = { quem: "Joana", texto: "confirmar se a condição para iniciar já foi atendida: " + condicao.texto, regra: "condição de início no histórico (" + C.quando(condicao.em) + "); sem responsável" };
      else if (sinais.semResponsavel) proxima = { quem: "Joana", texto: "designar um responsável", regra: "nenhuma ordem, sessão ou registro de trabalho" };
      else if (sinais.esquecida) proxima = { quem: "Joana" + (dono ? " com " + dono : ""), texto: "confirmar se a demanda continua: sem registro há " + C.duracao(semRegistroMs), regra: "sem registro há mais de " + esquecidaH + " h" };
      else if (sinais.atrasada) proxima = { quem: dono || "Joana", texto: "conferir: " + atrasos[0].texto, regra: "atraso pela fonte (" + atrasos[0].fonte + ")" };
      else if (responsavel.tipo === "indicado") proxima = { quem: dono, texto: "registrar o início do trabalho (ordem ou sessão manual)", regra: "indicado no registro, sem trabalho registrado" };
      else if (responsavel.tipo === "atual") proxima = { quem: dono, texto: "seguir com a entrega; próximo registro esperado de " + dono, regra: "trabalho aberto (" + responsavel.fonte + ")" };
      else if (responsavel.tipo === "coordenacao") proxima = { quem: "Joana", texto: "encerrar ou encaminhar o pedido" + (ultJoana ? " (última resposta em " + C.quando(ultJoana.em) + ")" : ""), regra: "pedido respondido; nenhuma ordem ou tarefa registrada" };
      else proxima = { quem: "Joana" + (dono ? " com " + dono : ""), texto: "definir o próximo passo: nenhuma ordem ou sessão aberta (último registro de " + (dono || "?") + " em " + C.quando(responsavel.em) + ")", regra: "sem trabalho aberto" };
      proxima.nota = "sugestão pela regra; o painel não emite ordem";

      deps.sort((a, b) => (b.atual - a.atual) || ms(b.em) - ms(a.em));
      entregas.sort((a, b) => ms(b.em) - ms(a.em));
      return {
        id, titulo: L(d.titulo, 120), projeto: d.projeto || null, prioridade: d.prioridade || null, origem: d.origem || null, encerrada,
        responsavel, inicio, etapa, tempo, ultima, semRegistroMs,
        dependencias: deps.slice(0, 6), entregas: entregas.slice(0, 8), auditoria, aprovacao, atraso, sinais, proxima,
        indicados, participantes, eventos: ev.length, semResposta: !encerrada && semResposta,
      };
    });

    const peso = (x) => (x.encerrada ? 100 : 0) - (x.sinais.impedida ? 6 : 0) - (x.sinais.semResponsavel ? 5 : 0) - (x.sinais.esquecida ? 4 : 0) - (x.sinais.atrasada ? 3 : 0) - (x.sinais.correcaoPendente ? 2 : 0) - (x.sinais.aguardandoAprovacao ? 1 : 0);
    demandas.sort((a, b) => peso(a) - peso(b) || (ms(b.ultima && b.ultima.em) || 0) - (ms(a.ultima && a.ultima.em) || 0) || b.id - a.id);
    const abertas = demandas.filter((x) => !x.encerrada);
    const conta = (k) => abertas.filter((x) => x.sinais[k]).map((x) => x.id);
    return {
      formato: FORMATO, geradoEm: iso(agora), esquecidaH, demandas,
      contagem: { total: demandas.length, abertas: abertas.length, encerradas: demandas.length - abertas.length,
        esquecidas: conta("esquecida"), atrasadas: conta("atrasada"), semResponsavel: conta("semResponsavel"), impedidas: conta("impedida"),
        aguardandoAprovacao: conta("aguardandoAprovacao"), correcaoPendente: conta("correcaoPendente") },
      regras: [
        "Sem percentual: a etapa é a da fonte (status da demanda), mostrada como passo X de 5.",
        "Responsável atual só com ordem ou sessão aberta citando a demanda; o resto é 'último registro' ou 'indicado', sempre rotulado.",
        "Esquecida: aberta e sem registro de nenhuma fonte há mais de " + esquecidaH + " h (para conferir; não indica abandono).",
        "Atrasada: só quando uma fonte dá prazo (demanda, prazo de execução do agente, sinal combinado da sessão).",
        "Próxima ação é sugestão por regra; nada aqui emite ordem.",
      ],
    };
  }

  function resumoParaJoana(r) {
    const t = [];
    const c = r.contagem;
    t.push("ACOMPANHAMENTO POR DEMANDA — lido em " + C.quando(r.geradoEm) + " (horário da Bahia)");
    t.push("Abertas " + c.abertas + " · encerradas " + c.encerradas + " · esquecidas " + c.esquecidas.length + " · atrasadas " + c.atrasadas.length + " · sem responsável " + c.semResponsavel.length +
      " · impedidas " + c.impedidas.length + " · aguardando aprovação " + c.aguardandoAprovacao.length + " · correção pendente " + c.correcaoPendente.length);
    const linhas = r.demandas.filter((d) => !d.encerrada).map((d) => {
      const s = Object.entries(d.sinais).filter(([, v]) => v).map(([k]) => SINAL[k]).join(", ");
      const l = ["", "Demanda " + d.id + " · " + d.titulo + (s ? " [" + s + "]" : ""),
        "   Responsável: " + (d.responsavel.texto ? d.responsavel.texto + (/^(atual|ultimo|indicado)$/.test(d.responsavel.tipo) ? " (" + ROT_RESP[d.responsavel.tipo] + ")" : "") : "sem responsável") +
          (d.participantes.length > 1 ? " · também registraram trabalho: " + d.participantes.filter((x) => !d.responsavel.devs.includes(x)).join(", ") : ""),
        "   Etapa: " + d.etapa.rotulo + (d.etapa.passo ? " (" + d.etapa.passo + " de " + d.etapa.de + ")" : "") + " · " + d.tempo.texto + (d.etapa.nota ? "\n   Atenção: " + d.etapa.nota : ""),
        "   Última atualização: " + (d.ultima ? C.quando(d.ultima.em) + " · " + d.ultima.fonte : "—")];
      if (d.dependencias.some((x) => x.atual)) l.push("   Impedimento/dependência: " + d.dependencias.filter((x) => x.atual).map((x) => x.texto).join("; "));
      if (d.entregas[0]) { const e = d.entregas[0]; l.push("   Última entrega: " + C.quando(e.em) + " · " + (e.dev && !String(e.texto).startsWith(e.dev) ? e.dev + " · " : "") + e.texto); }
      if (d.auditoria.ultima) l.push("   Auditoria: " + d.auditoria.ultima.resultado + " (" + d.auditoria.ultima.dev + ", " + C.quando(d.auditoria.ultima.em) + ")" + (d.auditoria.pendenteCorrecao ? " · correção pendente" : ""));
      if (d.aprovacao.pendente) l.push("   Aprovação pendente: " + d.aprovacao.texto);
      l.push("   Próxima ação: " + (d.proxima.quem ? d.proxima.quem + ": " : "") + d.proxima.texto);
      return l.join("\n");
    });
    t.push(...linhas);
    t.push("", "Regras: " + r.regras.join(" "));
    const demandas = r.demandas.map((d) => ({ id: d.id, titulo: d.titulo, encerrada: d.encerrada, etapa: d.etapa.rotulo, passo: d.etapa.passo, responsavel: d.responsavel.texto, tipo_responsavel: d.responsavel.tipo,
      inicio_trabalho: d.inicio.trabalho, tempo: d.tempo.texto, ultima: d.ultima, sinais: d.sinais, aprovacao_pendente: d.aprovacao.pendente ? d.aprovacao.texto : null,
      auditoria: d.auditoria.ultima ? { resultado: d.auditoria.ultima.resultado, dev: d.auditoria.ultima.dev, em: d.auditoria.ultima.em } : null, proxima: { quem: d.proxima.quem, texto: d.proxima.texto } }));
    return { formato: FORMATO, lido_em: r.geradoEm, contagem: r.contagem, texto: t.join("\n"), demandas, regras: r.regras };
  }
  const SINAL = { esquecida: "esquecida", atrasada: "atrasada", semResponsavel: "sem responsável", impedida: "impedida", aguardandoAprovacao: "aguardando aprovação", correcaoPendente: "correção pendente" };
  const ROT_RESP = { atual: "atual", ultimo: "último registro", validacao: "etapa de validação", coordenacao: "coordenação", indicado: "indicado no registro", nenhum: "nenhum" };
  return { FORMATO, montar, resumoParaJoana, SINAL, ROT_RESP, ESQUECIDA_H, ETAPAS };
});
