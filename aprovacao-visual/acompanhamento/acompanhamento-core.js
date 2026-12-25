/*
 * Acompanhamento dos desenvolvedores D1–D8 (D6, 21/12/2026) — núcleo sem dependências.
 *
 * Junta, sem inventar nada, o que já existe:
 *   - Central de Acionamento (GET /pts/v1/painel/central): ordens, fases (ordem_atividade), alertas e canais.
 *   - Registro do PTS (GET /pts/v1/painel/resumo): agentes (situação, batimento, prazo), tarefas e decisões.
 *   - Classificação das decisões (public.aprovacoes_classe): "teste_tecnico" não é entrega aguardando o Renato.
 *   - Demandas da Joana (public.demandas): etapa de cada demanda.
 *   - Registro de Agentes do D7 (registro-agentes/agentes/*.json), quando houver: apelido, papel e situação.
 *   - Sinal do repositório (pushes em ramos claude/dN-*): só para quem não tem canal na Central (hoje D4–D8).
 *
 * Regra principal (pedido do Renato): ausência de atualização NUNCA vira "parado". O painel diz há quanto
 * tempo não há registro e de onde veio o último sinal; "parado" só aparece se a própria Central marcou o
 * agente assim (detecção por batimento) e, mesmo assim, citando a fonte.
 *
 * Três situações que o painel nunca mistura (pedido do Renato, 21/12):
 *   - atividade COMPROVADA: há registro datado do próprio desenvolvedor (fase na Central ou envio ao ramo dele);
 *   - AUSÊNCIA DE DADOS: nenhuma fonte lida tem registro dele (não quer dizer nada sobre o trabalho);
 *   - INDISPONIBILIDADE: uma fonte AFIRMA que ele não pode receber ordens (Maestro do D1, Registro do D7 ou Central), com o motivo.
 *
 * Entradas opcionais de integração: `registro` (cadastros REGISTRO-AGENTES/2 do D7, inteiros ou resumidos) e
 * `maestro` (saída de distribuir() do Maestro do D1, MAESTRO-DISTRIBUICAO/1: agentes, sugestões, impedimentos).
 *
 * Monitoramento (Joana, 21/12, prioridade máxima): uma situação por desenvolvedor, cada uma com a sua prova —
 *   🟢 trabalhando agora (ordem em curso na Central ou sessão manual aberta, com registro recente);
 *   🔴 impedido (impedimento atual na Central ou sessão manual impedida, com o motivo);
 *   🟡 aguardando aprovação ou dependência (entrega aguardando aprovação, sessão "aguardando", ordens sem canal);
 *   🔵 disponível para nova atividade (SÓ quando uma fonte AFIRMA: conclusão de sessão com disponivel=true,
 *      Maestro real "livre" ou Central ativa+canal ligado logo após uma conclusão própria);
 *   ⚪ sem informação atual (todo o resto). A falta de commits nunca leva a "parado" nem a "disponível".
 * Entrada opcional `sessoes`: eventos SESSAO-MANUAL/1 (sessoes/sessoes-manuais.js), gravados pelo D1 (Central/MCP) e pelo D4 (canal).
 *
 * Entrada opcional `operacional` (25/12): o documento JOANA-OPERACIONAL/2 do estado_operacional (D1, e8b99c1), como a Central o devolve.
 * Vale por 15 min. Enquanto vale, é a conta da própria Central que diz se o desenvolvedor pode receber ordem (pode_emitir_agora + motivo),
 * no lugar das deduções por canal, batimento e registro. Sem o documento, nada muda no painel.
 *
 * Uso: AcompanhamentoCore.montar(entrada) → { geradoEm, desenvolvedores[8], resumo, demandas[], fontes[], atribuicoes, conflitos }
 *      AcompanhamentoCore.resumoParaJoana(painel) → { formato: "ACOMPANHAMENTO-RESUMO/1", …, texto }
 */
(function (raiz, fabrica) {
  if (typeof module === "object" && module.exports) module.exports = fabrica(require("./sessoes/sessoes-manuais.js"));
  else raiz.AcompanhamentoCore = fabrica(raiz.SessoesManuais || null);
})(typeof self !== "undefined" ? self : this, function (SM) {
  "use strict";

  /* Quem é quem. ids = como aparecem na Central/PTS. A especialidade vem do cadastro do D7 quando ele existir;
     aqui fica o texto de apoio, tirado dos ramos e das entregas de cada um (conferido em 21/12). */
  const EQUIPE = [
    { apelido: "D1", nome: "Desenvolvedor 1", ids: ["dev1-claude"], especialidade: "Programação pelo PTS: Central, MCP da Joana e disparador", curta: "Programação PTS: Central e MCP" },
    { apelido: "D2", nome: "Desenvolvedor 2", ids: ["desenvolvedor-2"], especialidade: "IA própria Solutions (IAP) e Maestro", curta: "IA própria (IAP) e Maestro" },
    { apelido: "D3", nome: "Desenvolvedor 3", ids: ["desenvolvedor-3"], especialidade: "Auditoria independente" },
    { apelido: "D4", nome: "Desenvolvedor 4", ids: ["desenvolvedor-4"], especialidade: "Comunicação e integração", ref: true },
    { apelido: "D5", nome: "Desenvolvedor 5", ids: ["desenvolvedor-5"], especialidade: "Revisão e validação independente (testes)", curta: "Revisão e validação (testes)" },
    { apelido: "D6", nome: "Desenvolvedor 6", ids: ["desenvolvedor-6"], especialidade: "Aprovação visual e painéis", ref: true },
    { apelido: "D7", nome: "Desenvolvedor 7", ids: ["desenvolvedor-7"], especialidade: "Infraestrutura e integração da SOL" },
    { apelido: "D8", nome: "Desenvolvedor 8", ids: ["desenvolvedor-8"], especialidade: "Integração e validação ponta a ponta", ref: true },
  ];
  /* Regras do PAINEL, em minutos: avisar sem recebimento (pedido da Joana em 25/12) e apontar ordem que pode ter ficado esquecida.
     Prazo de retomada, número de retomadas, validade mínima e ciclo são da CENTRAL: vêm em `limites` (CONTRATO-LIMITES.md) e não têm valor de reserva aqui. */
  const SEM_RECEBIDA = 5, ESQUECIDA = 10, FORMATO_LIMITES = "CENTRAL-LIMITES/1";
  const PAPEL = { executor: "executor", auditor: "auditor", revisor: "revisor", infraestrutura: "infraestrutura" };

  const FINAIS = new Set(["concluida", "cancelada", "recusada"]);
  const TRABALHO = new Set(["recebida", "sessao_iniciada", "execucao"]);   // fases que só o próprio agente escreve
  const DE_FORA = new Set(["central", "joana", "renato", "operador"]);       // quem escreve emitida/acionamento/retomada/cancelada
  const proprio = (a) => !!(a && a.por && !DE_FORA.has(a.por));
  const ETAPAS = ["registrada", "em_desenvolvimento", "em_teste", "aguardando_validacao", "concluida"];
  const ROT_ETAPA = { registrada: "registrada", em_desenvolvimento: "em desenvolvimento", em_teste: "em teste", aguardando_validacao: "aguardando validação", concluida: "concluída" };
  const ROT_FASE = { emitida: "emitida", acionamento: "acionada", recebida: "recebida", sessao_iniciada: "sessão iniciada", execucao: "em execução",
    impedimento: "impedimento", conclusao: "concluída", acionamento_falhou: "acionamento falhou", retomada: "retomada", cancelada: "cancelada" };

  const ROT_EVENTO = { inicio: "início", andamento: "andamento", conclusao: "conclusão", impedimento: "impedimento", aguardando: "aguardando" };
  /* as cinco situações do monitoramento (Joana, 21/12): ordem de precedência e rótulos */
  const SITUACOES = [
    { chave: "trabalhando", emoji: "🟢", rotulo: "Trabalhando agora", curto: "Trabalhando" },
    { chave: "impedido", emoji: "🔴", rotulo: "Impedido", curto: "Impedido" },
    { chave: "aguardando", emoji: "🟡", rotulo: "Aguardando aprovação ou dependência", curto: "Aguardando" },
    { chave: "disponivel", emoji: "🔵", rotulo: "Disponível para nova atividade", curto: "Disponível" },
    { chave: "sem_info", emoji: "⚪", rotulo: "Sem informação atual", curto: "Sem informação" },
  ];
  const SIT = Object.fromEntries(SITUACOES.map((x) => [x.chave, x]));
  const ms = (t) => { const n = Date.parse(t); return Number.isFinite(n) ? n : null; };
  const maisNovo = (a, b) => (!a ? b : !b ? a : (ms(b.em) > ms(a.em) ? b : a));

  /** texto vindo do banco → seguro para exibir: sem cifra, sem tokens longos, sem o cabeçalho "DESTINATÁRIO…", curto */
  function limpar(t, max = 180) {
    let s = String(t == null ? "" : t);
    s = s.replace(/\{[\s\S]*$/, "[cifra guardada]");                         // igual à Central (atividade.html)
    s = s.replace(/\b[0-9a-f]{32,}\b/gi, "[…]").replace(/[A-Za-z0-9+/_-]{48,}={0,2}/g, "[…]");
    s = s.replace(/^\s*\[nota convertida\]\s*/i, "");
    s = s.replace(/^\s*DESTINAT[ÁA]RIO\s*[:—-]?\s*[^—|.\n]{0,60}?(?:\s[—|-]\s|[|.]\s|\n)/i, "");
    s = s.replace(/\s+/g, " ").trim();
    return s.length > max ? s.slice(0, max - 1).trimEnd() + "…" : s;
  }

  /** "há 3 h 20 min" — sem juízo de valor */
  function duracao(d) {
    if (d == null || !Number.isFinite(d)) return "—";
    const m = Math.max(0, Math.floor(d / 60000));
    if (m < 1) return "menos de 1 min";
    if (m < 60) return m + " min";
    const h = Math.floor(m / 60), r = m % 60;
    if (h < 24) return h + " h" + (r ? " " + r + " min" : "");
    const dd = Math.floor(h / 24), rh = h % 24;
    return dd + (dd === 1 ? " dia" : " dias") + (rh ? " " + rh + " h" : "");
  }

  function quando(t, fuso = "America/Bahia") {
    const n = ms(t); if (n == null) return "—";
    try {
      return new Intl.DateTimeFormat("pt-BR", { timeZone: fuso, day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).format(new Date(n)).replace(",", "");
    } catch (_) { return new Date(n).toISOString().slice(0, 16).replace("T", " "); }
  }

  function devDoRamo(ramo) { const m = /^claude\/d([1-8])-/.exec(String(ramo || "")); return m ? "D" + m[1] : null; }
  function demandaCitada(t) { const m = /Demanda\s*(?:n[º°o.]\s*)?(\d{1,4})/i.exec(String(t || "")); return m ? Number(m[1]) : null; }

  /** linha de entrega do protocolo do D4 (lerEntrega): "ENTREGA: repo=<r> ramo=<b> commit=<sha>" */
  function lerEntrega(t) {
    const m = /ENTREGA:\s*repo=(\S+)\s+ramo=(\S+)\s+commit=([0-9a-f]{7,40})/i.exec(String(t || ""));
    return m ? { repo: m[1], ramo: m[2], commit: m[3] } : null;
  }

  /** cadastro do Registro de Agentes (D7): aceita o REGISTRO-AGENTES/2 inteiro ou o resumo {id, apelido, papel, situacao} */
  function normalizarCadastro(c) {
    if (!c || typeof c !== "object") return null;
    const canais = Array.isArray(c.canais) ? c.canais.map((k) => ({ id: k.id, configurado: k.configurado !== false,
      habilitado: k.habilitado && typeof k.habilitado === "object" ? k.habilitado.valor : k.habilitado })) : null;
    const areas = Array.isArray(c.especialidades) ? c.especialidades : Array.isArray(c.areas) ? c.areas : null;   // campo proposto pelo D1 ao D7
    return { id: c.id, apelido: c.apelido, papel: c.papel || null, situacao: c.situacao || null, areas,
      tipos: c.ordens && Array.isArray(c.ordens.tipos) ? c.ordens.tipos : null, bloqueado: !!(c.limites && c.limites.bloqueado), canais };
  }

  const TAREFA_ENCERRADA = new Set(["concluida", "cancelada", "encerrada", "arquivada", "aprovada"]);
  const TEMPORARIA = /validade insuficiente|intervalo m[ií]nimo|teto das [uú]ltimas 24/i;
  /** instante a partir do qual a condição temporária deixou de valer: "libera às 20/12 00:32 (Bahia)"; sem horário, o próprio impedimento */
  function liberacao(txt, em) {
    const m = /libera (?:às|as) (\d{2})\/(\d{2}) (\d{2}):(\d{2})/i.exec(String(txt || ""));
    if (!m) return ms(em);
    const base = new Date(ms(em)); let ano = base.getUTCFullYear();
    let t = Date.parse(`${ano}-${m[2]}-${m[1]}T${m[3]}:${m[4]}:00-03:00`);
    if (t < ms(em) - 864e5) t = Date.parse(`${ano + 1}-${m[2]}-${m[1]}T${m[3]}:${m[4]}:00-03:00`);
    return t;
  }

  const SIT_INDISPONIVEL = new Set(["suspenso", "bloqueado", "encerrado", "inativo", "revogado", "desligado"]);
  const ROT_MAESTRO = { livre: "livre para ordem", ocupado: "ocupado com ordem", indisponivel: "indisponível", a_confirmar: "acionamento a confirmar", fora_do_registro: "fora do Registro" };

  function ultimasClasses(cls) {
    if (!cls) return {};
    if (!Array.isArray(cls)) return cls;
    const u = {}; [...cls].sort((a, b) => (b.id || 0) - (a.id || 0)).forEach((c) => { if (!(c.decisao in u)) u[c.decisao] = c.classe; });
    return u;
  }

  /** estado do agente pela ordem: o que está aberto e em que fase */
  function lerOrdem(o) {
    const at = Array.isArray(o.atividade) ? [...o.atividade].sort((a, b) => ms(a.em) - ms(b.em)) : [];
    const ult = at[at.length - 1] || null;
    const proprias = at.filter((a) => proprio(a) && (TRABALHO.has(a.fase) || a.fase === "impedimento" || a.fase === "conclusao"));
    let inicio = null;
    for (let i = at.length - 1; i >= 0; i--) { if (TRABALHO.has(at[i].fase) && proprio(at[i])) inicio = at[i]; else if (inicio) break; }
    const imp = [...at].reverse().find((a) => a.fase === "impedimento") || null;
    return { at, ult, proprias, inicio, imp, rod: lerRodada(at) };
  }

  /** rodada atual da ordem: começa na emissão ou na última reabertura assinada; a retomada automática da Central é a segunda tentativa da MESMA rodada */
  function lerRodada(at) {
    let ini = 0; at.forEach((a, i) => { if (a.fase === "retomada" && a.por !== "central") ini = i; });
    const r = at.slice(ini), ultimoDe = (f) => r.map((a) => a.fase).lastIndexOf(f), iD = ultimoDe("acionamento"), iF = ultimoDe("acionamento_falhou");
    const minhas = r.filter((a) => proprio(a) && TRABALHO.has(a.fase)), auto = r.find((a) => a.fase === "retomada" && a.por === "central") || null;
    return { r, minhas, auto, autos: r.filter((a) => a.fase === "retomada" && a.por === "central").length, ult: r[r.length - 1] || null, disparo: iD >= 0 ? r[iD] : null, primeiro: r.find((a) => a.fase === "acionamento") || null, falha: iF > iD ? r[iF] : null, iD };
  }

  /** limites da Central (CENTRAL-LIMITES/1) para um desenvolvedor. Vale o documento lido por último, dentro da validade da leitura, sem misturar dois.
      Campo ausente, fora do formato ou leitura velha = null: o painel diz que não sabe, nunca supõe um número. */
  function lerLimites(docs, agora, validadeMin) {
    const lidos = docs.filter((d) => d && d.v === FORMATO_LIMITES && ms(d.lido_em) != null).sort((a, b) => ms(b.lido_em) - ms(a.lido_em));
    const doc = lidos.find((d) => Math.abs(agora - ms(d.lido_em)) <= validadeMin * 60000) || {};
    // só há limites desatualizados: guarda a hora da última leitura deles, para dizer desde quando (L-1 do D5)
    const antigos = !doc.v && lidos.length && ms(lidos[0].lido_em) < agora ? { lidoEm: lidos[0].lido_em, validadeMin } : null;
    const int = (v, min, max) => (Number.isInteger(v) && v >= min && v <= max ? v : null), ciclo = doc.ciclo || {};
    return (ids) => {
      const a = (Array.isArray(doc.agentes) ? doc.agentes : []).find((x) => x && ids.includes(x.agente)) || {};
      return { antigos, sessaoMin: int(a.prazo_sessao_min, 1, 1440), retomadas: int(a.retomadas_max, 0, 9), validadeMin: int(a.validade_min_min, 0, 1440),
        periodoS: int(ciclo.periodo_s, 1, 86400), aposS: int(ciclo.acionamento_apos_s, 0, 86400) };
    };
  }

  /** acionada ≠ recebida. Ordem que a Central ainda trata sozinha: acionada sem recebimento, acionamento que falhou, ou última fase "retomada".
      O tempo conta do PRIMEIRO acionamento da rodada e não zera no redisparo; a previsão conta do último.
      Vencer não encerra a espera: só `sinalDepois` (o desenvolvedor registrou algo depois) tira da frente uma ordem vencida que ninguém recebeu. */
  function lerEspera(o, l, agora, lim, expira, acionamentos, sinalDepois) {
    const g = l.rod;
    if ((o.estado !== "acionada" && o.estado !== "pendente") || g.minhas.length) return null;
    const retomando = o.estado === "pendente" && !!g.ult && g.ult.fase === "retomada", assinada = retomando && g.ult.por !== "central";
    if (o.estado === "pendente" && !retomando) return null;
    const ultimoEm = retomando ? g.ult.em : (g.disparo && g.disparo.em) || o.atualizada_em || o.criada_em;
    const primeiro = assinada ? g.ult.em : (g.primeiro && g.primeiro.em) || (retomando ? o.criada_em : ultimoEm);
    const venceu = expira != null && ms(expira) <= agora;
    if (sinalDepois(ms(ultimoEm)) && (venceu || expira == null)) return null;
    const ac = acionamentos || {}, falhouOp = ac.ultimo_resultado === "falhou" && ms(ac.ultimo_em) >= ms(ultimoEm) - 60000;
    const feitas = Math.max(g.autos, /, retomada\)/.test(String((g.disparo && g.disparo.detalhe) || "")) ? 1 : 0), tentativa = retomando && !assinada ? feitas : feitas + 1;
    const total = lim.retomadas == null ? null : Math.max(lim.retomadas + 1, tentativa);
    const espera = agora - ms(primeiro), min = Math.floor(espera / 60000), minUlt = Math.floor((agora - ms(ultimoEm)) / 60000);
    const prev = retomando || lim.sessaoMin == null ? null : ms(ultimoEm) + lim.sessaoMin * 60000, hora = prev ? quando(new Date(prev).toISOString()).slice(-5) : null;
    const esquecida = retomando ? minUlt >= ESQUECIDA : prev != null && prev + ESQUECIDA * 60000 <= agora;   // passou da hora de a Central agir e ela não registrou nada
    const chave = esquecida ? "esquecida" : retomando ? "retomando" : g.falha || falhouOp ? "falhou" : "acionada";
    // haverá outro acionamento? Retomada já registrada: sim. Senão, só se a Central ainda tem retomada para gastar (null = ela não informou o limite)
    const outro = retomando ? true : total == null ? null : tentativa < total;
    const acionaria = assinada ? agora : lim.aposS == null ? null : retomando ? Math.max(ms(ultimoEm) + lim.aposS * 1000, agora)
      : prev == null || lim.periodoS == null ? null : (Math.ceil(prev / (lim.periodoS * 1000)) * lim.periodoS + lim.aposS) * 1000;
    // OBS-1 do D5: sem a validade mínima na hora prevista, não há novo acionamento a anunciar. Depois da última tentativa nada muda: já vem o impedimento
    const curta = !venceu && outro === true && expira != null && acionaria != null && lim.validadeMin != null && ms(expira) < acionaria + lim.validadeMin * 60000, semNova = venceu || curta;
    // falta algum dado da conta, da Central ou da própria ordem (sem data de validade): não anuncia nem o acionamento nem o impedimento
    const falta = venceu || curta || outro === false ? [] : lim.antigos ? ["limites atuais"] : [total == null && "o limite de retomadas", lim.sessaoMin == null && !retomando && "o prazo de retomada", lim.validadeMin == null && "a validade mínima",
      (lim.aposS == null && !assinada || lim.periodoS == null && !retomando) && "o ciclo de acionamento", expira == null && "a validade da ordem"].filter(Boolean);
    const incerta = falta.length > 0, naoSei = "novo acionamento não confirmado: a Central não informou " + (falta.length > 1 ? falta.slice(0, -1).join(", ") + " e " : "") + falta[falta.length - 1]
      + (lim.antigos ? " (desatualizados há mais de " + lim.antigos.validadeMin + " min, última leitura " + quando(lim.antigos.lidoEm) + ")" : "");
    const cod = /respondeu (\w+)/i.exec(String((g.falha && g.falha.detalhe) || ""));
    const canal = cod && /^[1-9]\d\d$/.test(cod[1]) ? "o canal respondeu " + cod[1] : g.falha && /sem resultado/i.test(g.falha.detalhe || "") ? "o canal não confirmou o resultado" : cod ? "falha de rede no canal" : "o canal não aceitou";
    // vencida, a Central não aciona mais: na próxima passagem ela recusa pela validade e registra o impedimento (V-1 do D5)
    const oque = chave === "falhou" ? "acionamento da ordem " + o.codigo + " falhou (" + canal + "), sem sessão confirmada"
      : retomando && venceu ? "ordem " + o.codigo + " vencida sem recebimento"
      : retomando && curta ? "ordem " + o.codigo + (assinada ? " reaberta, sem recebimento" : " sem recebimento")
      : retomando && incerta && !assinada ? "ordem " + o.codigo + " sem recebimento, com retomada registrada"
      : assinada ? "ordem " + o.codigo + " reaberta, ainda sem novo acionamento"
      : retomando ? "ordem " + o.codigo + " sem recebimento, em retomada automática" : "ordem " + o.codigo + " acionada, ainda sem recebimento registrado";
    const seNada = hora ? "se nada chegar até " + hora : "se nada chegar no prazo da Central";
    const depois = semNova ? (esquecida ? "a Central já deveria ter registrado o impedimento e não registrou: conferir" : retomando || (prev != null && prev <= agora) ? "a Central registrará o impedimento" : seNada + ", a Central registrará o impedimento") + (curta ? "; a validade que resta não chega aos " + lim.validadeMin + " min exigidos para acionar de novo" : "")
      : esquecida ? "a Central já deveria ter agido e não registrou nada: conferir, a ordem pode ter ficado esquecida"
      : incerta ? (hora ? seNada + ", a Central revê a ordem; " : "") + naoSei
      : assinada ? "aguardando a Central acionar"
      : retomando ? "a Central vai acionar a mesma ordem de novo (tentativa " + (tentativa + 1) + " de " + total + ")"
      : outro ? seNada + ", a Central aciona a mesma ordem de novo" : seNada + ", a Central registra impedimento";
    return { codigo: o.codigo, chave, desde: primeiro, ultimoEm, minutos: min, tentativa, tentativas: semNova ? tentativa : incerta ? null : total, limiteMin: SEM_RECEBIDA, previsao: prev && !esquecida ? new Date(prev).toISOString() : null, vencida: venceu, ...(curta ? { semValidadeMinima: true } : {}), ...(incerta ? { semPrevisao: falta } : {}),
      ...(lim.antigos ? { limitesAntigos: { lidoEm: lim.antigos.lidoEm, texto: "indisponíveis, desatualizados há mais de " + lim.antigos.validadeMin + " min (última leitura " + quando(lim.antigos.lidoEm) + ")" + (incerta ? "; novo acionamento não confirmado" : "") } } : {}),
      atencao: esquecida || chave === "falhou" || min >= SEM_RECEBIDA, resumo: oque, depois,
      texto: "há " + duracao(espera) + " · tentativa " + tentativa + (semNova || incerta ? "" : " de " + total) + " · " + oque + "; " + depois + (venceu ? "; a validade venceu, e isso não libera o desenvolvedor" : "") };
  }

  /** a Central desistiu: segunda tentativa sem sessão, ou sessão que recebeu e parou. É falta de resposta do desenvolvedor, não impedimento da finalidade */
  function desistiu(o, l) {
    if (o.estado !== "impedida" || !l.imp || l.imp.por !== "central") return false;
    const d = String(l.imp.detalhe || "");
    if (d) return /sem sess[ãa]o depois do reacionamento|parada em .{1,20} h[áa] mais de/i.test(d);
    return !!l.rod.auto && !l.rod.minhas.length;   // o detalhe pode não vir no estado_operacional: a sequência de fases diz o mesmo
  }

  /** mais de uma sessão na mesma rodada. A ponte do D1 grava em `sessao` o número da execução do GitHub, que muda a cada fase: isso sozinho não prova nada */
  function lerSessoes(o, l) {
    const g = l.rod, id = (a) => { const s = String(a.sessao || ""), m = /^(?:session_|cse_)(\w{10,})$/.exec(s); return m ? m[1] : /^d\d-rotina-\d+$/.test(s) || /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(s) ? s : null; };
    const minhas = g.r.filter(proprio), fixas = new Set(minhas.map(id).filter(Boolean)), rec = minhas.filter((a) => a.fase === "recebida");
    if (fixas.size > 1) return { codigo: o.codigo, chave: "comprovada", texto: fixas.size + " sessões diferentes registraram a mesma ordem " + o.codigo };
    const iguais = rec.every((a) => a.sessao) && new Set(rec.map((a) => id(a) || a.sessao)).size === 1;
    if (rec.length > 1 && !iguais) return { codigo: o.codigo, chave: "possivel", texto: "a ordem " + o.codigo + " foi recebida " + rec.length + " vezes: podem ser duas sessões na mesma ordem" };
    if (g.disparo && g.minhas.some((a) => g.r.indexOf(a) < g.iD)) return { codigo: o.codigo, chave: "possivel", texto: "a ordem " + o.codigo + " foi acionada de novo depois de recebida: podem ser duas sessões na mesma ordem" };
    return null;
  }

  /** três respostas independentes sobre uma ordem impedida; nenhuma é deduzida da outra, e o que a Central não diz fica "não informado" */
  function tresFatos(aberta, ev, pode, ocupa) {
    const venc = aberta ? aberta.vencida : null, em = aberta && aberta.expira_em ? quando(aberta.expira_em) : null;
    const validade = venc === true ? { chave: "vencida", texto: "vencida" + (em ? " em " + em : "") }
      : venc === false ? { chave: "no_prazo", texto: "no prazo" + (em ? " até " + em : "") } : { chave: "nao_informada", texto: "não informada" };
    const impedimento = ev ? { chave: "causa_encerrada", texto: "causa encerrada com evidência (" + ev.regra + "), sem baixa na Central" } : { chave: "aberto", texto: "em aberto, sem registro de solução" };
    const agora = pode === true ? "outra finalidade pode agora" : pode === false ? "outra finalidade também não agora" : "outra finalidade: não informado";
    return { validade, impedimento, acionamento: { chave: ocupa === true ? "ocupada" : ocupa === false ? "livre" : "a_conferir", outraFinalidade: typeof pode === "boolean" ? pode : null,
      texto: (ocupa === true ? "mesma finalidade só depois da baixa desta ordem" : ocupa === false ? "esta ordem já não ocupa a finalidade" : "mesma finalidade: conferir na Central") + "; " + agora } };
  }

  const limitesDaEntrada = (E, agora) => lerLimites([E.operacional && E.operacional.v === "JOANA-OPERACIONAL/2" && Array.isArray(E.operacional.agentes) && E.operacional.limites, (E.central || {}).limites], agora,
    Number(E.operacionalValidadeMin) > 0 ? Number(E.operacionalValidadeMin) : 15);
  const validadeOp = (E) => (Number(E.operacionalValidadeMin) > 0 ? Number(E.operacionalValidadeMin) : 15) * 60000;
  /** o que já passou da validade nesta leitura, pelo relógio da tela (limites, estado_operacional e a leitura atual). Muda quando algo vence ou volta; "" = nada vencido */
  const leiturasVencidas = (entrada, agora) => {
    const E = entrada || {}, lim = limitesDaEntrada(E, agora)([]).antigos, lido = E.operacional && ms(E.operacional.lido_em), atual = ms(E.agora);
    return [atual != null && agora - atual > validadeOp(E) && "leitura " + E.agora, lim && "limites " + lim.lidoEm, lido != null && agora - lido > validadeOp(E) && "operacional " + E.operacional.lido_em].filter(Boolean).join(" · ");
  };

  function montar(entrada) {
    const E = entrada || {};
    const agora = ms(E.agora) ?? Date.now();
    const limiarH = Number(E.limiarSemAtualizacaoH) > 0 ? Number(E.limiarSemAtualizacaoH) : 12;
    const central = E.central || null, resumo = E.resumo || null;
    const ordens = (central && Array.isArray(central.ordens) ? central.ordens : []).filter((o) => o && o.tipo !== "controle");
    const alertas = central && Array.isArray(central.alertas) ? central.alertas : [];
    const canais = central && Array.isArray(central.canais) ? central.canais : [];
    const agentes = resumo && Array.isArray(resumo.agentes) ? resumo.agentes : [];
    const tarefas = resumo && Array.isArray(resumo.tarefas) ? resumo.tarefas : [];
    const decisoes = resumo && Array.isArray(resumo.decisoes) ? resumo.decisoes : [];
    const classes = ultimasClasses(E.classes);
    const registro = Array.isArray(E.registro) ? E.registro : [];
    const repo = Array.isArray(E.repositorio) ? E.repositorio : [];
    const tarefaPorId = Object.fromEntries(tarefas.map((t) => [t.id, t]));
    const maestro = E.maestro && Array.isArray(E.maestro.agentes) ? E.maestro : null;
    const maestroSimulado = !!(maestro && (maestro.simulado || maestro._simulado));
    const alertaMin = Number(E.alertaSemAtualizacaoMin) > 0 ? Number(E.alertaSemAtualizacaoMin) : 60;
    const agrup = SM && Array.isArray(E.sessoes) ? SM.agrupar(E.sessoes) : { porDev: {}, invalidos: [], ignorados: [] };
    const sessoesPorDev = agrup.porDev;

    /* ---- estado_operacional (D1): só o formato conhecido, e só enquanto a leitura é recente ---- */
    const op = E.operacional && E.operacional.v === "JOANA-OPERACIONAL/2" && Array.isArray(E.operacional.agentes) ? E.operacional : null;
    const opIdade = op && ms(op.lido_em) != null ? agora - ms(op.lido_em) : null;
    const opFresco = opIdade != null && opIdade <= validadeOp(E);
    /* limitesAgora = relógio da tela: a página pode ficar aberta sem leitura nova. Ele só decide o que é promessa (limites e "pode agora"); o resto continua
       na hora da leitura. Uma permissão lida há mais de 15 min deixa de ser confirmação; uma recusa continua valendo. */
    const relogio = ms(E.limitesAgora) ?? agora, opVelho = opFresco && relogio - ms(op.lido_em) > validadeOp(E);
    // sem o estado_operacional valendo (modo desligado, rota fora do ar), o mesmo limite vale para a leitura atual inteira (R-1 do D5)
    const atualVelha = !opFresco && relogio - agora > validadeOp(E);
    const naoConfirmada = opVelho || atualVelha ? "última leitura da Central " + quando(opVelho ? op.lido_em : new Date(agora).toISOString()) + ", há mais de " + validadeOp(E) / 60000 + " min" : null;
    const opAbertas = Object.fromEntries((opFresco && Array.isArray(op.ordens_abertas) ? op.ordens_abertas : []).map((x) => [x.codigo, x]));
    // as abertas vêm em páginas, primeiro as no prazo: se a página já chegou às vencidas, toda aberta que ficou de fora dela está vencida
    const opLista = Object.values(opAbertas), opResto = !!(opFresco && op.ordens_abertas_resumo && op.ordens_abertas_resumo.ha_mais && opLista.length && opLista[opLista.length - 1].vencida === true);
    const validadeDe = (o) => opAbertas[o.codigo] || (opResto && !FINAIS.has(o.estado) && ms(o.criada_em) < ms(op.lido_em) ? { vencida: true, expira_em: null } : null);
    const vencida = (o) => { const v = validadeDe(o); return !!v && v.vencida === true; };
    // finalidades ocupadas, pela conta da própria Central (só das tarefas pedidas na leitura): tarefa → códigos
    const opChaves = Object.fromEntries((opFresco && Array.isArray(op.tarefas) ? op.tarefas : []).filter((t) => t && Array.isArray(t.chaves_ocupadas)).map((t) => [t.id, t.chaves_ocupadas.map((x) => x.codigo)]));
    /* Vencer só tira da espera a ordem que ninguém recebeu. Impedida, recebida ou em execução continua aberta e ocupando a finalidade,
       mesmo vencida (é a trava da Central contra ordem repetida): vencer não libera o desenvolvedor. */
    const venceuSemReceber = (o, l) => vencida(o) && (o.estado === "pendente" || o.estado === "acionada") && !l.proprias.length && !l.espera;
    const FO = "Central (estado_operacional)";
    const limitesDe = limitesDaEntrada(E, relogio);

    const devs = EQUIPE.map((base) => {
      const cad = normalizarCadastro(registro.find((r) => r && (r.apelido === base.apelido || base.ids.includes(r.id))));
      const ids = cad && cad.id && !base.ids.includes(cad.id) ? [cad.id, ...base.ids] : base.ids;
      const ag = agentes.find((a) => ids.includes(a.id)) || null;
      const canal = canais.find((c) => ids.includes(c.agente)) || null;
      const minhas = ordens.filter((o) => ids.includes(o.para));
      const opAg = opFresco ? op.agentes.find((a) => a && ids.includes(a.agente)) || null : null;
      const naCentral = !!(ag || canal || minhas.length || opAg);
      const fontes = [];
      if (naCentral) fontes.push("Central");
      if (opAg) fontes.push("estado_operacional");
      if (cad) fontes.push("Registro de Agentes (D7)");
      const mae = maestro ? maestro.agentes.find((a) => a && (a.apelido === base.apelido || ids.includes(a.id))) || null : null;
      if (mae) fontes.push("Maestro (D1)");

      /* ---- ordens ---- */
      const cont = { pendentes: 0, emExecucao: 0, impedidas: 0, concluidas: 0, canceladas: 0 };
      if (opAg) cont.vencidas = 0;   // emitidas que venceram sem recebimento nem baixa: não são trabalho à espera
      const limites = limitesDe(ids), ses = sessoesPorDev[base.apelido] || null;
      const lidas = minhas.map((o) => ({ o, l: lerOrdem(o) }));
      const deuSinal = (t) => lidas.some(({ l }) => l.proprias.some((a) => ms(a.em) > t)) || !!(ses && ses.sessoes.some((s) => s.eventos.some((e) => ms(e.em) > t)));
      for (const { o, l } of lidas) l.espera = lerEspera(o, l, agora, limites, (validadeDe(o) || {}).expira_em || o.expira_em || (vencida(o) ? o.criada_em : null), opAg && opAg.acionamentos, deuSinal);
      /* ---- recuperação automática e falta de resposta: valem nas duas leituras (com e sem o estado_operacional) ---- */
      const ultImp = Math.max(0, ...lidas.filter(({ o, l }) => o.estado === "impedida" && l.imp).map(({ l }) => ms(l.imp.em)));
      const esperas = lidas.map(({ l }) => l.espera).filter(Boolean).sort((a, b) => ms(b.ultimoEm) - ms(a.ultimoEm)), espera = esperas[0] || null;
      const semResposta = lidas.filter(({ o, l }) => desistiu(o, l) && !deuSinal(ms(l.imp.em)) && !(tarefaPorId[o.tarefa] && TAREFA_ENCERRADA.has(tarefaPorId[o.tarefa].estado)))
        .sort((a, b) => ms(b.l.imp.em) - ms(a.l.imp.em)).map(({ o, l }) => ({ codigo: o.codigo, em: l.imp.em, recebeu: l.rod.minhas.length > 0, tentativas: Math.max(2, l.rod.autos + 1) }))[0] || null;
      const esperaAtual = espera && ms(espera.ultimoEm) >= ultImp ? espera : null;   // acionamento posterior a um impedimento é o fato mais novo
      const mudo = semResposta && !esperaAtual ? semResposta : null;
      const textoMudo = mudo ? "precisa da decisão do Renato: a ordem " + mudo.codigo + (mudo.recebeu ? " foi recebida e parou" : " não foi recebida em " + mudo.tentativas + " tentativas") + "; reabrir ou cancelar" : null;
      // o que segura uma nova ordem, mesmo que a Central ainda responda que pode
      const segura = espera ? "a ordem " + espera.codigo + (espera.vencida ? " venceu sem recebimento e espera o impedimento da Central" : espera.semValidadeMinima ? " ainda espera recebimento, sem validade para outro acionamento" : espera.semPrevisao ? " ainda espera recebimento, sem confirmação de novo acionamento" : " ainda espera recebimento, com recuperação automática") + ": não emitir nem acionar outra até " + (espera.vencida ? "o registro" : "ela ser recebida ou impedida") : mudo ? textoMudo : null;
      const permite = opAg && typeof opAg.pode_emitir_agora === "boolean" ? opAg.pode_emitir_agora && !segura : null;
      const semConfirmar = opVelho && permite === true, pode = semConfirmar ? null : permite;
      for (const { o, l } of lidas) {
        if (o.estado === "concluida") cont.concluidas++;
        else if (o.estado === "cancelada" || o.estado === "recusada") cont.canceladas++;
        else if (o.estado === "impedida") cont.impedidas++;
        else if (o.estado === "em_execucao" || (l.ult && proprio(l.ult) && TRABALHO.has(l.ult.fase) && l.ult.fase !== "recebida")) cont.emExecucao++;
        else if (opAg && venceuSemReceber(o, l)) cont.vencidas++;
        else cont.pendentes++;
      }

      /* ---- impedimentos abertos (só ordens impedidas; motivo = último registro de impedimento) ---- */
      const todosImp = lidas.filter(({ o }) => o.estado === "impedida").map(({ o, l }) => {
        const al = alertas.find((a) => a.tipo === "ordem_impedida" && String(a.detalhe || "").includes(o.codigo));
        const bruto = (l.imp && l.imp.detalhe) || (al && al.detalhe) || "";
        return { codigo: o.codigo, tarefa: o.tarefa || null, criada: o.criada_em, em: (l.imp && l.imp.em) || o.atualizada_em || o.criada_em,
          por: l.imp ? (l.imp.por === "central" ? "Central" : base.apelido) : "Central",
          motivo: limpar(bruto || "motivo não registrado", 260).replace(/^central:\s*/i, ""), _bruto: String(bruto) };
      }).sort((a, b) => ms(b.em) - ms(a.em));
      /* Impedimento VENCIDO só com evidência registrada (o tempo passar, sozinho, não basta):
         V1 a tarefa está encerrada no registro do PTS; V2 outra ordem que cita este código foi concluída pelo próprio agente;
         V3 a condição era temporária da Central (validade, intervalo, teto 24 h) e o agente voltou a trabalhar depois da liberação.
         A validade da ordem ter vencido NÃO é evidência: o impedimento continua, e vai informado à parte em `fatos`. */
      const minhasFases = [];
      for (const { o, l } of lidas) for (const a of l.proprias) if (a.fase !== "impedimento") minhasFases.push({ codigo: o.codigo, fase: a.fase, em: a.em });
      const impedimentos = [], impedimentosVencidos = [];
      for (const i of todosImp) {
        let ev = null;
        const t = i.tarefa ? tarefaPorId[i.tarefa] : null;
        if (t && TAREFA_ENCERRADA.has(t.estado)) ev = { regra: "V1", texto: "a tarefa " + i.tarefa + " está " + String(t.estado).replace(/_/g, " ") + " no registro do PTS" };
        if (!ev) {
          const cita = lidas.find(({ o, l }) => o.codigo !== i.codigo && o.estado === "concluida" &&
            (String(o.texto || "").includes(i.codigo) || l.at.some((a) => String(a.detalhe || "").includes(i.codigo))) &&
            l.at.some((a) => a.fase === "conclusao" && proprio(a) && ms(a.em) > ms(i.em)));
          if (cita) ev = { regra: "V2", texto: "a ordem " + cita.o.codigo + " cita este impedimento e foi concluída pelo próprio agente" };
        }
        if (!ev && i.por === "Central" && TEMPORARIA.test(i._bruto)) {
          const lib = liberacao(i._bruto, i.em);
          const volta = minhasFases.filter((f) => f.codigo !== i.codigo && ms(f.em) > lib).sort((a, b) => ms(a.em) - ms(b.em))[0];
          if (volta) ev = { regra: "V3", texto: "condição temporária da Central; o agente voltou a trabalhar em " + quando(volta.em) + " (" + (ROT_FASE[volta.fase] || volta.fase) + " · " + volta.codigo + ")" };
          else i.nota = lib <= agora ? "a liberação prevista já passou, mas não há registro de retomada: continua como impedimento atual" : null;
        }
        delete i._bruto;
        if (opAg) {
          i.fatos = tresFatos(validadeDe({ codigo: i.codigo, estado: "impedida", criada_em: i.criada }), ev, pode, opChaves[i.tarefa] ? opChaves[i.tarefa].includes(i.codigo) : null);
          i.nota = [i.nota, "Validade: " + i.fatos.validade.texto + ". Impedimento: " + i.fatos.impedimento.texto + ". Novo acionamento: " + i.fatos.acionamento.texto + "."].filter(Boolean).join(" · ");
        }
        delete i.criada;
        i.aberto = duracao(agora - ms(i.em));
        if (ev) impedimentosVencidos.push({ ...i, evidencia: ev }); else impedimentos.push(i);
      }

      /* ---- ordens que não chegam: pendentes com canal desligado (o agente não tem como saber) ---- */
      const naoEntregues = canal && canal.ativo === false ? lidas.filter(({ o, l }) => o.estado === "pendente" && !venceuSemReceber(o, l)).length : 0;

      /* ---- atividade atual ---- */
      let atividade = null;
      const emCurso = lidas.filter(({ o, l }) => !FINAIS.has(o.estado) && o.estado !== "impedida" && l.ult && proprio(l.ult) && TRABALHO.has(l.ult.fase))
        .sort((a, b) => ms(b.l.ult.em) - ms(a.l.ult.em))[0];
      if (emCurso) {
        atividade = { tipo: "ordem", codigo: emCurso.o.codigo, tarefa: emCurso.o.tarefa || null, fase: ROT_FASE[emCurso.l.ult.fase] || emCurso.l.ult.fase,
          texto: limpar(emCurso.o.texto), desde: (emCurso.l.inicio || emCurso.l.ult).em, ultima: emCurso.l.ult.em, fonte: "Central" };
      } else if (esperaAtual) {
        const o = minhas.find((x) => x.codigo === esperaAtual.codigo);
        atividade = { tipo: "pendente", codigo: o.codigo, tarefa: o.tarefa || null, fase: { falhou: "acionamento falhou", retomando: esperaAtual.vencida ? "vencida sem recebimento" : esperaAtual.semValidadeMinima || esperaAtual.semPrevisao ? "sem recebimento" : "em retomada", esquecida: "sem recebimento, a conferir", acionada: "aguardando recebimento" }[esperaAtual.chave], texto: limpar(o.texto), desde: esperaAtual.desde, fonte: "Central" };
      } else if (impedimentos.length && !(opAg && !(opAg.saldo && opAg.saldo.bloqueado === true))) {   // com a Central em mãos, a ordem impedida não é "a atividade" do desenvolvedor
        const o = minhas.find((x) => x.codigo === impedimentos[0].codigo);
        atividade = { tipo: "impedida", codigo: o.codigo, tarefa: o.tarefa || null, fase: "impedida", texto: limpar(o.texto), desde: impedimentos[0].em, fonte: "Central" };
      } else {
        const pend = lidas.filter(({ o, l }) => !FINAIS.has(o.estado) && !(opAg && o.estado === "impedida") && !venceuSemReceber(o, l)).sort((a, b) => ms(b.o.criada_em) - ms(a.o.criada_em))[0];
        if (pend) atividade = { tipo: "pendente", codigo: pend.o.codigo, tarefa: pend.o.tarefa || null, fase: "aguardando " + (naoEntregues ? "entrega (canal desligado)" : "recebimento"),
          texto: limpar(pend.o.texto), desde: pend.o.criada_em, fonte: "Central" };
      }

      /* ---- sinais: o que o próprio desenvolvedor registrou (fases) + pushes nos ramos dele ---- */
      let ultimo = null;
      for (const { o, l } of lidas) for (const a of l.proprias) ultimo = maisNovo(ultimo, { em: a.em, fonte: "Central", detalhe: (ROT_FASE[a.fase] || a.fase) + " · " + o.codigo });
      const ramos = repo.filter((r) => devDoRamo(r.ramo) === base.apelido).sort((a, b) => ms(b.em) - ms(a.em));
      if (ramos.length) {
        fontes.push("repositório");
        ultimo = maisNovo(ultimo, { em: ramos[0].em, fonte: "repositório", detalhe: ramos[0].ramo + (ramos[0].sha ? " @" + String(ramos[0].sha).slice(0, 7) : "") });
        if (!atividade) atividade = { tipo: "repositorio", codigo: null, tarefa: null, fase: "último envio ao repositório", texto: limpar(ramos[0].titulo || ramos[0].ramo),
          ramo: ramos[0].ramo, repo: ramos[0].repo, desde: ramos[0].em, fonte: "repositório", demanda: demandaCitada(ramos[0].titulo) };
      }
      /* ---- sessões manuais (fora do Maestro): cada evento é registro do próprio trabalho ---- */
      if (ses && ses.sessoes.length) {
        fontes.push("sessão manual");
        for (const s of ses.sessoes) for (const ev of s.eventos) ultimo = maisNovo(ultimo, { em: ev.em, fonte: "sessão manual", detalhe: ROT_EVENTO[ev.tipo] + " · " + s.sessao_id });
      }
      const batimento = ag && ag.ultimo_batimento ? { em: ag.ultimo_batimento, automatico: true } : null;

      /* ---- tempo ---- */
      let tempo;
      if (atividade && atividade.tipo === "ordem") tempo = { tipo: "em_atividade", ms: agora - ms(atividade.desde), texto: "em atividade há " + duracao(agora - ms(atividade.desde)) };
      else if (ultimo) {
        const d = agora - ms(ultimo.em);
        tempo = { tipo: d > limiarH * 3600000 ? "sem_atualizacao" : "atualizado", ms: d, texto: (d > limiarH * 3600000 ? "sem atualização registrada há " : "última atualização há ") + duracao(d) };
      } else tempo = { tipo: "sem_registro", ms: null, texto: "sem atualização registrada nas fontes lidas" };
      const prazoMin = ag && Number(ag.prazo_execucao_min) > 0 ? Number(ag.prazo_execucao_min) : null;
      const acimaDoPrazo = !!(tempo.tipo === "em_atividade" && prazoMin && tempo.ms > prazoMin * 60000);

      /* ---- entregas aguardando aprovação (tarefas do PTS; decisões de teste técnico ficam fora) ---- */
      let entregas = null, decisoesParado = 0;
      if (naCentral) {
        const tecnicas = new Set(decisoes.filter((d) => classes[d.id] === "teste_tecnico").map((d) => d.tarefa));
        const m = new Map();
        for (const t of tarefas) if (ids.includes(t.executor) && t.estado === "aguardando_aprovacao" && !tecnicas.has(t.id))
          m.set(t.id, { tarefa: t.id, titulo: limpar(t.titulo || t.id, 120), desde: t.atualizado_em || null, origem: "tarefa" });
        for (const d of decisoes) {
          const t = tarefaPorId[d.tarefa]; const exec = d.executor || (t && t.executor);
          if (!ids.includes(exec) || classes[d.id] === "teste_tecnico" || d.decisao) continue;
          if (d.motivo === "agente_parado") { decisoesParado++; continue; }   // é pedido de decisão por falta de resposta, não entrega pronta
          const x = m.get(d.tarefa) || { tarefa: d.tarefa, titulo: limpar(d.titulo || (t && t.titulo) || d.tarefa, 120), desde: d.criado_em || null, origem: "decisão" };
          x.decisao = d.id; x.motivo = d.motivo || null; m.set(d.tarefa, x);
        }
        entregas = [...m.values()].sort((a, b) => (ms(b.desde) || 0) - (ms(a.desde) || 0));
      }

      /* ---- progresso por demanda (tarefa do PTS): concluídas ÷ (total − canceladas) ---- */
      const porTarefa = new Map();
      for (const { o } of lidas) {
        const k = o.tarefa || "sem tarefa";
        const x = porTarefa.get(k) || { tarefa: k, total: 0, concluidas: 0, canceladas: 0, impedidas: 0, abertas: 0, ultima: null };
        x.total++;
        if (o.estado === "concluida") x.concluidas++; else if (o.estado === "cancelada" || o.estado === "recusada") x.canceladas++;
        else if (o.estado === "impedida") x.impedidas++; else x.abertas++;
        const u = o.atualizada_em || o.criada_em; if (!x.ultima || ms(u) > ms(x.ultima)) x.ultima = u;
        porTarefa.set(k, x);
      }
      const demandas = [...porTarefa.values()].map((x) => {
        const base_ = x.total - x.canceladas;
        return { ...x, titulo: tarefaPorId[x.tarefa] ? limpar(tarefaPorId[x.tarefa].titulo || "", 90) : "", pct: base_ > 0 ? Math.round((100 * x.concluidas) / base_) : null };
      }).sort((a, b) => ms(b.ultima) - ms(a.ultima));

      /* ---- situação (rótulo neutro; nunca "parado" por falta de registro) ---- */
      let estado;
      const centralMarcouParado = !!(ag && ag.ativo !== false && ag.situacao === "parado");
      if (!naCentral) estado = { chave: "fora_central", rotulo: ramos.length ? "fora da Central · ativo no repositório" : "fora da Central",
        explicacao: "Não tem canal nem ordens na Central. " + (ramos.length ? "O acompanhamento vem dos envios aos ramos claude/" + base.apelido.toLowerCase() + "-*." : "Nenhum sinal nas fontes lidas; isso não quer dizer que esteja parado.") };
      else if (atividade && atividade.tipo === "ordem") estado = { chave: "em_atividade", rotulo: acimaDoPrazo ? "em atividade · além do prazo previsto" : "em atividade",
        explicacao: acimaDoPrazo ? "A execução passou do prazo do registro (" + duracao(prazoMin * 60000) + "). Isso pede conferência, não indica parada." : "Há ordem em curso registrada pelo próprio desenvolvedor." };
      else if (esperaAtual) estado = { chave: "pendente", rotulo: esperaAtual.chave === "falhou" ? "acionamento falhou" : "aguardando recebimento", explicacao: esperaAtual.texto + "." };
      else if (mudo) estado = { chave: "impedido", rotulo: "sem resposta", explicacao: textoMudo + "." };
      else if (opAg && impedimentos.length && !(opAg.saldo && opAg.saldo.bloqueado === true)) estado = { chave: "impedido", rotulo: impedimentos.length + (impedimentos.length > 1 ? " ordens impedidas" : " ordem impedida"),
        explicacao: "Vale para a finalidade de cada ordem, não para o desenvolvedor. Mais recente: " + impedimentos[0].motivo };
      else if (impedimentos.length) estado = { chave: "impedido", rotulo: impedimentos.length > 1 ? impedimentos.length + " impedimentos" : "impedido", explicacao: "Motivo: " + impedimentos[0].motivo };
      else if (naoEntregues) estado = { chave: "aguardando_entrega", rotulo: "ordens não entregues", explicacao: naoEntregues + " ordem(ns) pendente(s) e o canal está desligado: o desenvolvedor não foi avisado." };
      else if (cont.pendentes) estado = { chave: "pendente", rotulo: "ordens a receber", explicacao: "Há ordens emitidas ainda sem recebimento registrado." };
      else if (opAg && (todosImp.length || cont.vencidas)) estado = { chave: "sem_ordem", rotulo: "sem ordem em curso",
        explicacao: "Sem baixa na Central: " + [todosImp.length ? todosImp.length + " ordem(ns) impedida(s)" : "", cont.vencidas ? cont.vencidas + " vencida(s) sem recebimento" : ""].filter(Boolean).join(" e ") + "." };
      else estado = { chave: "sem_ordem", rotulo: "sem ordem aberta", explicacao: "Nenhuma ordem aberta na Central. Pode estar trabalhando fora dela." };
      if (tempo.tipo === "sem_atualizacao" || tempo.tipo === "sem_registro")
        estado.explicacao += " A ausência de atualização não indica que esteja parado: o trabalho pode estar acontecendo fora das fontes lidas.";
      if (centralMarcouParado) estado.centralParado = "A Central marcou este agente como \"parado\" pela detecção de batimento (fonte: registro do PTS).";

      /* ---- disponibilidade para ordens: só o que uma fonte AFIRMA (Maestro, Registro, Central) ---- */
      const motivosInd = [], motivosOk = [];
      const FM = maestroSimulado ? "Maestro (D1 · simulação)" : "Maestro (D1)";   // a simulação nunca se passa por leitura real
      let aConfirmar = false;
      if (mae) {
        const m = (mae.motivos || []).map((x) => limpar(x, 160));
        if (mae.estado === "indisponivel" || mae.estado === "fora_do_registro") motivosInd.push(...m.map((x) => ({ fonte: FM, motivo: x })));
        else if (mae.estado === "a_confirmar") { aConfirmar = true; motivosInd.push(...m.map((x) => ({ fonte: FM, motivo: x }))); }
        else motivosOk.push({ fonte: FM, motivo: ROT_MAESTRO[mae.estado] || mae.estado });
      }
      if (cad && cad.situacao && cad.situacao !== "ativo" && !(mae && mae.estado === "indisponivel" && (mae.motivos || []).some((x) => /situação/.test(x))))
        motivosInd.push({ fonte: "Registro (D7)", motivo: cad.situacao === "proposto" ? "cadastro proposto: ainda não recebe ordens" : "situação " + cad.situacao });
      if (cad && cad.bloqueado) motivosInd.push({ fonte: "Registro (D7)", motivo: "bloqueado nos limites" });
      if (segura) motivosInd.push({ fonte: "Central", motivo: segura });
      if (opAg && !(segura && opAg.pode_emitir_agora === true)) (opAg.pode_emitir_agora === true ? motivosOk : motivosInd).push({ fonte: FO, motivo: limpar(opAg.motivo || "sem motivo informado", 200) });
      // com a conta da Central em mãos, o registro (rotina/batimento) e o canal não decidem mais: ela já os considera
      if (!opAg && ag && ag.ativo === false) motivosInd.push({ fonte: "Central", motivo: "agente desligado no registro do PTS" });
      if (!opAg && ag && ag.ativo !== false && (ag.situacao === "indisponivel" || ag.situacao === "parado")) motivosInd.push({ fonte: "Central", motivo: "marcado " + ag.situacao + " pela detecção de batimento" });
      if (!opAg && canal && canal.ativo === false) motivosInd.push({ fonte: "Central", motivo: "canal de acionamento desligado" });
      const disponibilidade = semConfirmar && !motivosInd.length ? { chave: "a_confirmar", motivos: [{ fonte: FO, motivo: "disponibilidade não confirmada: " + naoConfirmada }] }
        : motivosInd.length ? { chave: aConfirmar && motivosInd.every((x) => x.fonte === FM) ? "a_confirmar" : "indisponivel", motivos: motivosInd }
        : motivosOk.length || (ag && ag.ativo !== false) || (cad && cad.situacao === "ativo") ? { chave: "disponivel", motivos: motivosOk.length ? motivosOk : [{ fonte: ag ? "Central" : "Registro (D7)", motivo: "ativo" }] }
        : { chave: "sem_dados", motivos: [] };
      if (atualVelha && disponibilidade.chave === "disponivel") { disponibilidade.chave = "a_confirmar"; disponibilidade.motivos = [{ fonte: "Leitura atual", motivo: "disponibilidade não confirmada: " + naoConfirmada }]; }
      disponibilidade.rotulo = { indisponivel: "indisponível para ordens", a_confirmar: "disponibilidade a confirmar", disponivel: "disponível para ordens", sem_dados: "sem dados de disponibilidade" }[disponibilidade.chave];

      /* ---- evidência de trabalho: comprovada (recente), comprovada há mais tempo, ou ausência de dados ---- */
      const evidencia = !ultimo ? { chave: "sem_dados", rotulo: "sem dados", texto: "nenhum registro nas fontes lidas" }
        : (agora - ms(ultimo.em)) <= limiarH * 3600000 ? { chave: "comprovada", rotulo: "atividade comprovada", em: ultimo.em, fonte: ultimo.fonte, detalhe: ultimo.detalhe, texto: "comprovada há " + duracao(agora - ms(ultimo.em)) + " · " + ultimo.fonte }
        : { chave: "antiga", rotulo: "última comprovação antiga", em: ultimo.em, fonte: ultimo.fonte, detalhe: ultimo.detalhe, texto: "última comprovação há " + duracao(agora - ms(ultimo.em)) + " · " + ultimo.fonte };

      /* ---- progresso comprovado: só conclusões escritas pelo próprio agente (e entregas com a linha ENTREGA) ---- */
      let concl = 0, base_ = 0; const entregasFeitas = [];
      for (const { o, l } of lidas) {
        if (o.estado === "cancelada" || o.estado === "recusada") continue;
        base_++;
        const c = [...l.at].reverse().find((a) => a.fase === "conclusao" && proprio(a));
        if (o.estado === "concluida" && c) { concl++; const en = lerEntrega(c.detalhe); if (en) entregasFeitas.push({ codigo: o.codigo, ...en, em: c.em }); }
      }
      const semana = ramos.filter((r) => agora - ms(r.em) <= 7 * 864e5);
      const progressoComprovado = naCentral && base_ ? { tipo: "central", concluidas: concl, total: base_, pct: Math.round((100 * concl) / base_), entregas: entregasFeitas,
          texto: concl + " de " + base_ + " ordens concluídas com registro do próprio agente" }
        : semana.length ? { tipo: "repositorio", envios7d: semana.length, ramos7d: [...new Set(semana.map((r) => r.ramo))].length, pct: null, entregas: [],
          texto: semana.length + " envio(s) a " + [...new Set(semana.map((r) => r.ramo))].length + " ramo(s) em 7 dias" }
        : { tipo: "sem_dados", pct: null, entregas: [], texto: "sem progresso registrado nas fontes lidas" };

      /* ---- Maestro (D1): sugestão e avisos para este desenvolvedor ---- */
      const maestroDev = maestro ? {
        simulado: maestroSimulado, estado: mae ? mae.estado : null, rotulo: mae ? ROT_MAESTRO[mae.estado] || mae.estado : "não avaliado",
        areas: mae && Array.isArray(mae.areas) ? mae.areas : [],
        sugestoes: (maestro.sugestoes || []).filter((x) => x.apelido === base.apelido || ids.includes(x.agente)).map((x) => ({ demanda: x.demanda, titulo: limpar(x.titulo, 120), tipo: x.tipo, motivos: (x.motivo || []).map((m) => limpar(m, 160)) })),
        avisos: (maestro.impedimentos || []).filter((x) => String(x.quem || "").split(/\s*,\s*/).some((q) => q === base.apelido || ids.includes(q))).map((x) => ({ tipo: x.tipo, demanda: x.demanda || null, motivo: limpar(x.motivo, 200) })),
      } : null;

      /* ---- estado operacional (um rótulo, com a classe que separa comprovada × sem dados × indisponível) ---- */
      let operacional;
      if (estado.chave === "em_atividade") operacional = { chave: "em_atividade", classe: "comprovada", rotulo: estado.rotulo === "em atividade" ? "Em atividade" : "Em atividade · além do prazo" };
      else if (impedimentos.length) operacional = { chave: "impedido", classe: "impedido", rotulo: impedimentos.length > 1 ? impedimentos.length + " impedimentos" : "Impedido" };
      else if (evidencia.chave === "comprovada") operacional = { chave: "comprovada", classe: "comprovada", rotulo: "Atividade comprovada" };
      else if (disponibilidade.chave === "indisponivel") operacional = { chave: "indisponivel", classe: "indisponivel", rotulo: "Indisponível" };
      else if (evidencia.chave === "antiga") operacional = { chave: "antiga", classe: "antiga", rotulo: "Sem atualização recente" };
      else operacional = { chave: "sem_dados", classe: "sem_dados", rotulo: "Sem dados" };

      /* ---- quadro: a situação principal é a do monitoramento (abaixo); aqui fica a disponibilidade para ORDENS (Maestro, Registro, Central) ---- */
      const quadro = { principal: null, disponibilidade: disponibilidade.chave,
        dispRotulo: { disponivel: "Disponível para novas ordens", indisponivel: "Indisponível para novas ordens", a_confirmar: "Disponibilidade a confirmar", sem_dados: "Disponibilidade não informada" }[disponibilidade.chave] };

      /* ======== MONITORAMENTO (Joana, 21/12): atividade, início, última atualização, tempo, entrega, motivo, alerta, atribuição ======== */
      const ab = ses ? ses.aberta : null;
      const H = (t) => (t == null ? null : agora - ms(t));
      // atividade atual: a ordem em curso na Central ou a sessão manual aberta (a de registro mais recente)
      const candidatas = [];
      if (atividade && atividade.tipo === "ordem") candidatas.push({ fonte: "Central", texto: atividade.texto, ordem: atividade.codigo, tarefa: atividade.tarefa,
        demanda: demandaCitada(atividade.texto), fase: atividade.fase, inicio: atividade.desde, ultima: atividade.ultima || atividade.desde, sinalMin: null });
      if (ab && ab.estado === "em_andamento") candidatas.push({ fonte: "sessão manual", texto: limpar(ab.titulo || ab.texto || "sessão manual sem descrição", 180), andamento: ab.texto && ab.texto !== ab.titulo ? limpar(ab.texto, 180) : null,
        ordem: ab.ordem, tarefa: null, demanda: ab.demanda, fase: ab.semInicio ? "em andamento (início não registrado)" : "em andamento", inicio: ab.inicio, ultima: ab.ultima, sinalMin: ab.proximo_sinal_min, sessao: ab.sessao_id });
      const atual = candidatas.sort((a, b) => ms(b.ultima) - ms(a.ultima))[0] || null;
      if (atual && candidatas.length > 1) atual.outra = candidatas[1].fonte === "Central" ? "também há ordem em curso na Central (" + candidatas[1].ordem + ")" : "também há sessão manual aberta (" + candidatas[1].sessao + ")";
      const limiteMin = atual && atual.sinalMin ? atual.sinalMin : alertaMin;
      const semAtu = atual ? H(atual.ultima) : null;
      const alertaParado = atual && semAtu > limiteMin * 60000
        ? { chave: "sem_atualizacao", minutos: Math.floor(semAtu / 60000), limiteMin, texto: "atividade sem atualização há " + duracao(semAtu) + " (esperado a cada " + duracao(limiteMin * 60000) + ")",
            nota: "Alerta para conferir com o desenvolvedor; não indica que esteja parado." }
        : ab && ab.estado !== "em_andamento" && H(ab.ultima) > limiarH * 3600000
          ? { chave: "sem_atualizacao", minutos: Math.floor(H(ab.ultima) / 60000), limiteMin: limiarH * 60, texto: "sessão " + (ab.estado === "impedida" ? "impedida" : "aguardando") + " sem atualização há " + duracao(H(ab.ultima)),
              nota: "Alerta para conferir com o desenvolvedor; não indica que esteja parado." }
          : null;
      // duas sessões na mesma ordem (aberta, ou encerrada há pouco: a outra sessão pode seguir escrevendo) e acionamento sem recebimento vêm antes
      const dupla = lidas.filter(({ o, l }) => l.ult && (!FINAIS.has(o.estado) || H(l.ult.em) <= alertaMin * 60000)).map(({ o, l }) => lerSessoes(o, l)).filter(Boolean).sort((a, b) => (b.chave === "comprovada") - (a.chave === "comprovada"))[0] || null;
      // mais de uma ordem acionada ao mesmo tempo: a trava é da Central (D1); aqui só se avisa
      const vivas = [...esperas.map((x) => x.codigo), ...lidas.filter(({ o, l }) => ["acionada", "recebida", "em_execucao"].includes(o.estado) && l.rod.minhas.length && H(l.ult.em) <= limiarH * 3600000).map(({ o }) => o.codigo)];
      const alertasDev = [
        dupla && { chave: "duas_sessoes", minutos: null, curto: dupla.chave === "comprovada" ? "duas sessões" : "possíveis 2 sessões", texto: dupla.texto, nota: "Conferir qual sessão vale antes de aceitar a entrega; não acionar de novo." },
        vivas.length > 1 && { chave: "simultaneas", minutos: null, curto: vivas.length + " ordens juntas", texto: vivas.length + " ordens acionadas ao mesmo tempo: " + vivas.join(", "), nota: "Conferir na Central antes de qualquer novo acionamento." },
        espera && espera.atencao && { chave: espera.chave === "falhou" ? "acionamento_falhou" : "sem_recebimento", minutos: espera.minutos, limiteMin: espera.limiteMin, curto: espera.chave === "falhou" ? "acionamento falhou" : espera.chave === "esquecida" ? "esquecida?" : "sem recebimento", breve: duracao(espera.minutos * 60000) + (espera.chave === "falhou" ? " · falhou" : espera.chave === "esquecida" ? " · conferir" : " sem receber"),
          texto: espera.texto, nota: espera.vencida ? "Não acionar nem emitir outra ordem até a Central registrar o impedimento." : espera.semValidadeMinima || espera.semPrevisao ? "Não acionar nem emitir outra ordem até ela ser recebida ou a Central registrar o impedimento." : "Não acionar nem emitir outra ordem enquanto a recuperação automática puder acontecer." },
        espera && !espera.atencao && espera.limitesAntigos && { chave: "limites_antigos", minutos: null, curto: "limites desatualizados", texto: "limites da Central " + espera.limitesAntigos.texto, nota: "Não acionar nem emitir outra ordem até haver leitura nova da Central." },
        alertaParado].filter(Boolean);
      const alerta = alertasDev.length > 1 ? { ...alertasDev[0], texto: alertasDev.map((x) => x.texto).join("; também: ") } : alertasDev[0] || null;
      // última entrega realizada: conclusão do próprio agente (Central) ou conclusão de sessão; envio ao repositório só na falta delas
      const entregasReg = [];
      for (const { o, l } of lidas) {
        const c = [...l.at].reverse().find((a) => a.fase === "conclusao" && proprio(a));
        if (o.estado === "concluida" && c) entregasReg.push({ em: c.em, fonte: "Central", tipo: "conclusao", ordem: o.codigo, texto: limpar(o.texto, 160), entrega: lerEntrega(c.detalhe) });
      }
      for (const s of ses ? ses.sessoes : []) if (s.estado === "concluida")
        entregasReg.push({ em: s.concluidaEm, fonte: "sessão manual", tipo: "conclusao", ordem: s.ordem, demanda: s.demanda, texto: limpar(s.texto || s.titulo || "sessão concluída", 160), entrega: s.entrega, sessao: s.sessao_id });
      entregasReg.sort((a, b) => ms(b.em) - ms(a.em));
      const ultimaEntrega = entregasReg[0] || (ramos.length ? { em: ramos[0].em, fonte: "repositório", tipo: "envio", texto: limpar(ramos[0].titulo || ramos[0].ramo, 160),
        entrega: { repo: ramos[0].repo, ramo: ramos[0].ramo, commit: ramos[0].sha || null }, nota: "envio ao ramo; não é conclusão registrada" } : null);
      // demandas atribuídas (abertas): ordens não finalizadas, tarefas atribuídas no PTS e a sessão manual aberta
      const atrib = new Map();
      const atribuir = (chave, rotulo, origem) => { if (!atrib.has(chave)) atrib.set(chave, { chave, rotulo, origens: [] }); const x = atrib.get(chave); if (!x.origens.includes(origem)) x.origens.push(origem); };
      for (const { o, l } of lidas) if (!FINAIS.has(o.estado)) {
        if (venceuSemReceber(o, l)) continue;   // venceu sem ninguém receber: não é atribuição aberta
        const n = demandaCitada(o.texto);
        if (n) atribuir("demanda:" + n, "Demanda nº " + n, "ordem " + o.codigo); else if (o.tarefa) atribuir("tarefa:" + o.tarefa, "tarefa " + o.tarefa, "ordem " + o.codigo);
      }
      for (const t of tarefas) if (ids.includes(t.executor) && (t.estado === "atribuida" || t.estado === "em_execucao")) atribuir("tarefa:" + t.id, "tarefa " + t.id, "registro do PTS");
      for (const s of ses ? ses.sessoes : []) if (s.estado !== "concluida") {
        if (s.demanda != null) atribuir(/^\d+$/.test(String(s.demanda)) ? "demanda:" + s.demanda : "demanda:" + String(s.demanda).toLowerCase(), /^\d+$/.test(String(s.demanda)) ? "Demanda nº " + s.demanda : "demanda " + s.demanda, "sessão " + s.sessao_id);
        if (s.ordem) atribuir("ordem:" + s.ordem, "ordem " + s.ordem, "sessão " + s.sessao_id);
      }
      const demandasAtribuidas = [...atrib.values()];

      // nova ordem: o que a Central responde AGORA para este desenvolvedor (null quando não há estado_operacional nesta leitura)
      const sal = (opAg && opAg.saldo) || {}, aci = (opAg && opAg.acionamentos) || {};
      const ocupadas = opAg ? [...impedimentos, ...impedimentosVencidos].filter((i) => i.fatos.acionamento.chave !== "livre").map((i) => i.codigo) : [];   // não prometer a finalidade delas
      const ressalva = ocupadas.length ? "; só para outra finalidade: " + ocupadas[0] + (ocupadas.length > 1 ? " e mais " + (ocupadas.length - 1) : "") + " ainda impedida" + (ocupadas.length > 1 ? "s" : "") : "";
      const novaOrdem = !op ? null
        : !opFresco ? { chave: "antiga", texto: "leitura do estado_operacional vencida" + (opIdade == null ? "" : " (há " + duracao(opIdade) + ")") + ": não usada" }
        : !opAg ? { chave: "fora", texto: "sem canal na Central: o estado_operacional não cobre o " + base.apelido }
        : { chave: semConfirmar ? "nao_confirmada" : pode === true ? "pode" : "nao", texto: semConfirmar ? naoConfirmada + ressalva : segura && sal.bloqueado !== true ? segura : limpar(opAg.motivo || "sem motivo informado", 200) + (pode === true ? ressalva : ""), ...(segura && opAg.pode_emitir_agora === true ? { centralDizPode: true } : {}), lidoEm: op.lido_em, ocupadas, emCurso: opAg.em_curso || [],
            bloqueado: sal.bloqueado === true, janela: sal.quantidade_janela != null ? { usados: sal.usados_janela, quantidade: sal.quantidade_janela } : null,
            dia: sal.teto_24h != null ? { usados: sal.usados_24h, teto: sal.teto_24h } : null, ultimoAcionamento: aci.ultimo_em || null, livreEm: aci.intervalo_livre_em || null,
            vencidas: cont.vencidas || 0 };
      const bloqueado = !!(novaOrdem && novaOrdem.bloqueado);
      const semReceber = opAg ? lidas.filter(({ o, l }) => (opAg.em_curso || []).includes(o.codigo) && !l.rod.minhas.length).map(({ o }) => o.codigo) : [];
      // sem o estado_operacional, a validade vem da própria leitura completa: ordem na fila, dentro do prazo, também é espera
      const naFila = opAg ? 0 : lidas.filter(({ o, l }) => o.estado === "pendente" && !l.espera && ms(o.expira_em) > agora).length;
      const esperaCentral = !!(naFila || opAg && (cont.pendentes || semReceber.length || (opAg.pode_emitir_agora !== true && !(opAg.em_curso || []).length)));

      // a situação: uma só, com a prova
      const recenteAtual = atual && H(atual.ultima) <= limiarH * 3600000;
      const fMae = maestroSimulado ? null : mae;   // simulação nunca decide
      let sit, motivo = null, provas = [], provaEm = null, perdeuConfirmacao = false;
      const soNaFinalidade = () => ({ tipo: "impedimento", texto: "só na finalidade da ordem " + impedimentos[0].codigo + ": " + impedimentos[0].motivo, fonte: impedimentos[0].por === "Central" ? "Central" : "Central (registrado pelo agente)", em: impedimentos[0].em, total: impedimentos.length });
      /* A ordem impedida trava a finalidade dela, não o desenvolvedor. Com a resposta da Central em mãos, geral é só o bloqueio da política;
         "pode emitir agora", sem ordem à espera nem sessão manual aberta, confirma a disponibilidade para outras atividades. */
      const confirmado = !!(novaOrdem && novaOrdem.chave === "pode") && !ab && !cont.pendentes && !cont.emExecucao && !semReceber.length && disponibilidade.chave === "disponivel";
      if (recenteAtual) {
        sit = "trabalhando"; provas.push(atual.fonte + ": " + atual.fase + (atual.ordem ? " · " + atual.ordem : "") + " · último registro há " + duracao(H(atual.ultima)));
      } else if (bloqueado) {
        sit = "impedido";
        const i = [...impedimentos, ...impedimentosVencidos].find((x) => /bloquead/i.test(x.motivo));
        motivo = { tipo: "impedimento", texto: novaOrdem.texto, fonte: FO, em: i ? i.em : null, total: impedimentos.length || 1 };
        provas.push(FO + ": bloqueado pela política, lido há " + duracao(opIdade));
      } else if (mudo && !(ab && ab.estado !== "impedida")) {
        sit = "impedido"; motivo = { tipo: "impedimento", texto: textoMudo, fonte: "Central", em: mudo.em, total: impedimentos.length || 1 };
        provas.push("Central: desistiu da ordem " + mudo.codigo + " há " + duracao(H(mudo.em)));
      } else if (esperaAtual && !ab) {
        sit = "aguardando"; motivo = { tipo: "dependencia", texto: esperaAtual.texto, fonte: opAg ? FO : "Central", em: esperaAtual.desde };
        provas.push(motivo.fonte + ": " + motivo.texto);
      } else if (confirmado) {
        sit = "disponivel"; provaEm = (entregasReg.find((x) => x.fonte === "Central") || {}).em || aci.ultimo_em || op.lido_em;
        provas.push(FO + ": pode receber ordem agora (" + novaOrdem.texto + ")");
        // o que segue pendente continua à vista, sem esconder a disponibilidade
        if (entregas && entregas.length) motivo = { tipo: "aprovacao", texto: entregas.length + (entregas.length > 1 ? " entregas aguardando aprovação" : " entrega aguardando aprovação") + ": " + entregas[0].titulo, fonte: "registro do PTS", em: entregas[0].desde };
        else if (impedimentos.length) motivo = soNaFinalidade();
      } else if ((impedimentos.length && !opAg) || (ab && ab.estado === "impedida")) {
        sit = "impedido";
        const sImp = ab && ab.estado === "impedida" ? { motivo: limpar(ab.motivo, 260), em: ab.ultima, fonte: "sessão manual" } : null;
        const cImp = impedimentos.length ? { motivo: impedimentos[0].motivo, em: impedimentos[0].em, fonte: impedimentos[0].por === "Central" ? "Central" : "Central (registrado pelo agente)" } : null;
        const m = [sImp, cImp].filter(Boolean).sort((a, b) => ms(b.em) - ms(a.em))[0];
        motivo = { tipo: "impedimento", texto: m.motivo, fonte: m.fonte, em: m.em, total: impedimentos.length + (sImp ? 1 : 0) };
        provas.push(m.fonte + ": impedimento registrado há " + duracao(H(m.em)));
      } else if ((ab && ab.estado === "aguardando") || (entregas && entregas.length) || naoEntregues || esperaCentral) {
        sit = "aguardando";
        if (ab && ab.estado === "aguardando") motivo = { tipo: "dependencia", texto: limpar(ab.motivo, 260), fonte: "sessão manual", em: ab.ultima };
        else if (entregas && entregas.length) motivo = { tipo: "aprovacao", texto: entregas.length + (entregas.length > 1 ? " entregas aguardando aprovação" : " entrega aguardando aprovação") + ": " + entregas[0].titulo, fonte: "registro do PTS", em: entregas[0].desde };
        else if (!naoEntregues && semReceber.length) motivo = { tipo: "dependencia", texto: "ordem " + semReceber.join(", ") + " acionada, ainda sem recebimento registrado", fonte: FO, em: aci.ultimo_em || null };
        else if (!naoEntregues && naFila) motivo = { tipo: "dependencia", texto: naFila + " ordem(ns) dentro do prazo aguardando recebimento", fonte: "Central", em: null };
        else if (!naoEntregues && cont.pendentes) {
          const rec = lidas.filter(({ o, l }) => vencida(o) && o.estado !== "impedida" && !venceuSemReceber(o, l)).length, prazo = cont.pendentes - rec;
          motivo = { tipo: "dependencia", texto: prazo > 0 ? prazo + " ordem(ns) dentro do prazo aguardando recebimento" : rec + " ordem(ns) recebida(s) e vencida(s), sem encerramento na Central", fonte: FO, em: null };
        }
        else if (!naoEntregues) motivo = { tipo: "dependencia", texto: novaOrdem.texto, fonte: FO, em: null };
        else motivo = { tipo: "dependencia", texto: naoEntregues + " ordem(ns) emitida(s) sem entrega: canal de acionamento desligado", fonte: "Central", em: null };
        provas.push(motivo.fonte + ": " + motivo.texto);
      } else {
        // 🔵 só por afirmação de fonte, nunca pela falta de registro ou de commits
        const semAberto = !ab && !(cont.pendentes || cont.emExecucao || cont.impedidas) && disponibilidade.chave !== "indisponivel";
        const ultS = ses && ses.ultimaConcluida;
        const concluiuRecente = entregasReg.find((x) => x.fonte === "Central" && H(x.em) <= limiarH * 3600000);
        if (semAberto && ultS && ultS.disponivel === true && H(ultS.concluidaEm) <= limiarH * 3600000 && (!ab) && (provaEm = ultS.concluidaEm))
          provas.push("sessão manual " + ultS.sessao_id + " concluída há " + duracao(H(ultS.concluidaEm)) + " com \"disponível\" declarado");
        else if (semAberto && fMae && fMae.estado === "livre" && H(maestro.em) != null && H(maestro.em) <= limiarH * 3600000 && (provaEm = maestro.em))
          provas.push("Maestro (D1): livre para ordem (" + limpar((fMae.motivos || []).join("; "), 140) + ")");
        else if (!semConfirmar && semAberto && ag && ag.ativo !== false && ag.situacao === "disponivel" && canal && canal.ativo === true && concluiuRecente && (provaEm = concluiuRecente.em))
          provas.push("Central: agente ativo e disponível, canal ligado, última conclusão própria há " + duracao(H(concluiuRecente.em)) + " e nenhuma ordem aberta");
        sit = provas.length ? "disponivel" : "sem_info";
        // qualquer que seja a fonte (Central, sessão manual, Maestro), "nenhuma ordem aberta" foi visto há mais de 15 min: deixa de ser afirmação de agora
        if (sit === "disponivel" && atualVelha) { sit = "sem_info"; provaEm = null; provas = []; perdeuConfirmacao = true; }
        if (semConfirmar && impedimentos.length) motivo = soNaFinalidade();
        if (perdeuConfirmacao) provas.push("Leitura atual: disponibilidade não confirmada, " + naoConfirmada);
        else if (sit === "sem_info" && semConfirmar) provas.push(FO + ": disponibilidade não confirmada, " + naoConfirmada);
        else if (sit === "sem_info") provas.push(evidencia.chave === "sem_dados" ? "nenhum registro nas fontes lidas" : "último registro há " + duracao(H(evidencia.em)) + " · " + evidencia.fonte + "; nenhuma fonte afirma disponibilidade");
      }
      const situacao = { ...SIT[sit], provas, motivo, alerta: !!alerta, provaEm };
      situacao.sub = sit === "trabalhando" ? (atual.fase || "em execução") + " há " + duracao(H(atual.inicio))
        : sit === "impedido" ? (motivo.em ? "aberto há " + duracao(H(motivo.em)) : "conferido há " + duracao(opIdade))
        : sit === "aguardando" ? (motivo.em ? "há " + duracao(H(motivo.em)) : motivo.fonte)
        : sit === "disponivel" ? (confirmado && ocupadas.length ? "para outras finalidades" : provas[0].split(":")[0])
        : evidencia.chave === "sem_dados" ? "nenhum registro nas fontes lidas" : "último registro há " + duracao(H(evidencia.em));
      const dicas = [];
      if (maestroSimulado && mae && mae.estado === "livre") dicas.push("Maestro (simulação) indica \"livre\": não conta como disponibilidade real.");
      if (sit === "sem_info" && ramos.length) dicas.push("Há envios recentes ao repositório: isso comprova trabalho, mas não diz se está trabalhando agora nem se está disponível.");
      if (sit === "aguardando" && novaOrdem && novaOrdem.chave === "pode") dicas.push("Mesmo aguardando, a Central aceita uma nova ordem para este desenvolvedor agora.");
      if (cont.vencidas) dicas.push(cont.vencidas + " ordem(ns) emitida(s) passaram do prazo assinado sem baixa na Central; não contam como trabalho à espera. Vencer, sozinho, não quer dizer que o desenvolvedor esteja liberado.");
      if (espera) dicas.push("Acionada não é recebida: " + espera.texto + ". Não acionar nem emitir outra ordem até lá.");
      if (novaOrdem && novaOrdem.centralDizPode) dicas.push("A Central ainda responde que pode receber ordem; o painel não repassa isso enquanto " + (espera ? (espera.vencida ? "o impedimento não for registrado." : espera.semValidadeMinima || espera.semPrevisao ? "a ordem não for recebida ou impedida." : "a recuperação automática estiver em curso.") : "a falta de resposta não for decidida."));
      if (decisoesParado) dicas.push(decisoesParado + " pedido(s) de decisão por agente parado no registro do PTS; não conta(m) como entrega.");
      const monitor = {
        ...(espera ? { espera } : {}), ...(mudo ? { semResposta: mudo } : {}), ...(dupla ? { sessoesNaOrdem: dupla } : {}),
        ...(perdeuConfirmacao ? { disponibilidadeNaoConfirmada: naoConfirmada } : {}),
        situacao, novaOrdem, atual, inicio: atual ? atual.inicio : null, ultimaAtualizacao: ultimo ? { em: ultimo.em, fonte: ultimo.fonte, detalhe: ultimo.detalhe } : null,
        tempoExecucao: atual ? { ms: H(atual.inicio), texto: duracao(H(atual.inicio)) } : null,
        ultimaEntrega, motivo, alerta, demandasAtribuidas, sessaoAberta: ab ? { sessao_id: ab.sessao_id, estado: ab.estado, rotulo: ab.rotulo, inicio: ab.inicio, ultima: ab.ultima, demanda: ab.demanda, ordem: ab.ordem } : null,
        sessoes: ses ? ses.sessoes.slice(0, 5).map((s) => ({ sessao_id: s.sessao_id, estado: s.estado, rotulo: s.rotulo, inicio: s.inicio, ultima: s.ultima, titulo: s.titulo && limpar(s.titulo, 140), demanda: s.demanda, eventos: s.eventos.length })) : [],
        dicas,
        conclusoes: entregasReg.slice(0, 20).map((x) => ({ em: x.em, fonte: x.fonte, ordem: x.ordem || null, sessao: x.sessao || null, demanda: x.demanda ?? null, texto: x.texto, entrega: x.entrega || null })),
      };
      quadro.principal = { chave: sit, rotulo: SIT[sit].rotulo, sub: situacao.sub, emoji: SIT[sit].emoji };

      return {
        apelido: base.apelido, nome: base.nome, ids, monitor,
        especialidade: base.especialidade, especialidadeCurta: base.curta || base.especialidade, especialidadeRef: !!base.ref, areas: (cad && cad.areas) || (maestroDev && maestroDev.areas.length ? maestroDev.areas : null),
        disponibilidade, evidencia, progressoComprovado, maestro: maestroDev, operacional, quadro,
        papel: cad && cad.papel ? (PAPEL[cad.papel] || cad.papel) : null,
        situacaoRegistro: cad && cad.situacao ? cad.situacao : null,
        naCentral, fontes, canal: canal ? { ativo: !!canal.ativo, tipo: canal.tipo } : null,
        atividade, ultimaAtualizacao: ultimo, batimento, tempo, acimaDoPrazo, prazoMin,
        ordens: naCentral ? cont : null, naoEntregues, impedimentos, impedimentosVencidos, entregas, demandas, ramos: ramos.slice(0, 6), estado,
      };
    });

    /* ---- demandas da Joana: etapa X de 5 (+ quem cita a demanda nos commits) ---- */
    const citam = {};
    for (const r of repo) { const n = demandaCitada(r.titulo), d = devDoRamo(r.ramo); if (n && d) (citam[n] = citam[n] || new Set()).add(d); }
    const demandas = (Array.isArray(E.demandas) ? E.demandas : []).map((d) => {
      const i = ETAPAS.indexOf(d.status);
      return { id: d.id, titulo: limpar(d.titulo, 120), projeto: d.projeto || null, tipo: d.tipo, prioridade: d.prioridade, status: d.status,
        etapa: ROT_ETAPA[d.status] || d.status, passo: i >= 0 ? i + 1 : null, de: ETAPAS.length, pct: i >= 0 ? Math.round(((i + 1) / ETAPAS.length) * 100) : null,
        atualizado_em: d.ultimo_evento || d.atualizado_em, desenvolvedores: citam[d.id] ? [...citam[d.id]].sort() : [] };
    }).sort((a, b) => (a.status === "concluida") - (b.status === "concluida") || ms(b.atualizado_em) - ms(a.atualizado_em));

    const resumoGeral = {
      emAtividade: devs.filter((d) => d.estado.chave === "em_atividade").length,
      comImpedimento: devs.filter((d) => d.impedimentos.length).length,
      impedimentos: devs.reduce((s, d) => s + d.impedimentos.length, 0),
      entregasAguardando: devs.reduce((s, d) => s + (d.entregas ? d.entregas.length : 0), 0),
      ordensPendentes: devs.reduce((s, d) => s + (d.ordens ? d.ordens.pendentes : 0), 0),
      ordensConcluidas: devs.reduce((s, d) => s + (d.ordens ? d.ordens.concluidas : 0), 0),
      foraDaCentral: devs.filter((d) => !d.naCentral).map((d) => d.apelido),
      comprovados: devs.filter((d) => d.evidencia.chave === "comprovada").map((d) => d.apelido),
      semDados: devs.filter((d) => d.evidencia.chave === "sem_dados").map((d) => d.apelido),
      indisponiveis: devs.filter((d) => d.disponibilidade.chave === "indisponivel").map((d) => d.apelido),
      quadro: Object.fromEntries(SITUACOES.map((x) => [x.chave, devs.filter((d) => d.quadro.principal.chave === x.chave).map((d) => d.apelido)])),
      impedimentosVencidos: devs.reduce((s, d) => s + d.impedimentosVencidos.length, 0),
      maestro: maestro ? { simulado: maestroSimulado, versao: maestro.versao || null, em: maestro.em || null, sugestoes: (maestro.sugestoes || []).length } : null,
    };
    /* ---- demanda já atribuída: quem está com cada demanda/tarefa aberta; conflito = duas pessoas ou mais ---- */
    const atribuicoes = {};
    for (const d of devs) for (const a of d.monitor.demandasAtribuidas) {
      const x = (atribuicoes[a.chave] = atribuicoes[a.chave] || { chave: a.chave, rotulo: a.rotulo, desenvolvedores: [] });
      if (!x.desenvolvedores.includes(d.apelido)) x.desenvolvedores.push(d.apelido);
    }
    const conflitos = Object.values(atribuicoes).filter((x) => x.desenvolvedores.length > 1);
    for (const d of devs) for (const a of d.monitor.demandasAtribuidas) a.tambemCom = atribuicoes[a.chave].desenvolvedores.filter((x) => x !== d.apelido);
    resumoGeral.situacoes = resumoGeral.quadro;
    resumoGeral.operacional = op ? { lidoEm: op.lido_em || null, usado: opFresco, ritmo: op.ritmo_pos_piloto || null, janela: op.janela ? { fim: op.janela.fim, minutosRestantes: op.janela.minutos_restantes } : null,
      podem: devs.filter((d) => d.monitor.novaOrdem.chave === "pode").map((d) => d.apelido), fora: devs.filter((d) => d.monitor.novaOrdem.chave === "fora").map((d) => d.apelido) } : null;
    resumoGeral.alertas = devs.filter((d) => d.monitor.alerta).map((d) => d.apelido);
    resumoGeral.conflitos = conflitos.length;
    resumoGeral.sessoes = { abertas: devs.filter((d) => d.monitor.sessaoAberta).map((d) => d.apelido), invalidas: agrup.invalidos.length, ignoradas: agrup.ignorados.length };
    const fontes = Array.isArray(E.fontes) ? E.fontes : [];
    return { geradoEm: new Date(agora).toISOString(), limiarH, alertaMin, desenvolvedores: devs, resumo: resumoGeral, demandas, fontes, atribuicoes, conflitos,
      sessoesRejeitadas: [...agrup.invalidos.map((x) => ({ motivo: x.erros.join("; ") })), ...agrup.ignorados.map((x) => ({ motivo: x.motivo }))] };
  }

  /** procura quem já está com uma demanda/tarefa/ordem: "20", "Demanda nº 20", "TSK-…", "ORD-…" → [apelidos] */
  function jaAtribuida(painel, ref) {
    const r = String(ref == null ? "" : ref).trim(); if (!r || !painel || !painel.atribuicoes) return [];
    const n = demandaCitada(r);   // "Demanda nº 20" → 20; "20" sozinho cai em "demanda:20" logo abaixo
    const chaves = n ? ["demanda:" + n] : ["tarefa:" + r, "ordem:" + r, "demanda:" + r.toLowerCase()];
    return [...new Set(chaves.flatMap((k) => (painel.atribuicoes[k] ? painel.atribuicoes[k].desenvolvedores : [])))];
  }

  /** resumo estruturado para a Joana: JSON estável (ACOMPANHAMENTO-RESUMO/1) + texto pronto para colar */
  function resumoParaJoana(painel) {
    const p = painel || {}; const devs = p.desenvolvedores || [];
    const agora = ms(p.geradoEm) ?? Date.now();
    const hh = (t) => (t ? quando(t) : null);
    const lin = devs.map((d) => {
      const m = d.monitor, s = m.situacao;
      return { dev: d.apelido, especialidade: d.especialidadeCurta, situacao: s.chave, rotulo: s.rotulo, emoji: s.emoji, prova: s.provas[0] || null,
        atividade: m.atual ? m.atual.texto : null, fonte: m.atual ? m.atual.fonte : null, demanda: m.atual && m.atual.demanda != null ? m.atual.demanda : null, ordem: m.atual ? m.atual.ordem || null : null,
        inicio: m.inicio, ultimaAtualizacao: m.ultimaAtualizacao ? m.ultimaAtualizacao.em : null, fonteUltimaAtualizacao: m.ultimaAtualizacao ? m.ultimaAtualizacao.fonte : null,
        tempoExecucaoMin: m.tempoExecucao ? Math.floor(m.tempoExecucao.ms / 60000) : null,
        ultimaEntrega: m.ultimaEntrega ? { em: m.ultimaEntrega.em, fonte: m.ultimaEntrega.fonte, tipo: m.ultimaEntrega.tipo, texto: m.ultimaEntrega.texto, entrega: m.ultimaEntrega.entrega || null } : null,
        motivo: m.motivo ? { tipo: m.motivo.tipo, texto: m.motivo.texto, fonte: m.motivo.fonte } : null,
        alerta: m.alerta ? m.alerta.texto : null,
        ...(m.espera ? { espera: { ordem: m.espera.codigo, estado: m.espera.chave, desde: m.espera.desde, minutos: m.espera.minutos, tentativa: m.espera.tentativa, previsao: m.espera.previsao, ...(m.espera.limitesAntigos ? { limitesDesatualizados: m.espera.limitesAntigos } : {}) } } : {}),
        demandasAtribuidas: m.demandasAtribuidas.map((a) => ({ rotulo: a.rotulo, tambemCom: a.tambemCom || [] })),
        ...(m.disponibilidadeNaoConfirmada ? { disponibilidadeNaoConfirmada: m.disponibilidadeNaoConfirmada } : {}),
        ...(m.novaOrdem ? { novaOrdem: { chave: m.novaOrdem.chave, texto: m.novaOrdem.texto } } : {}),
        ...(m.novaOrdem && m.novaOrdem.ocupadas ? { impedimentos: [...d.impedimentos, ...d.impedimentosVencidos].map((i) => ({ ordem: i.codigo, motivo: i.motivo, ...i.fatos })) } : {}) };   // só com estado_operacional na leitura
    });
    const cont = Object.fromEntries(SITUACOES.map((x) => [x.chave, lin.filter((l) => l.situacao === x.chave).map((l) => l.dev)]));
    const out = { formato: "ACOMPANHAMENTO-RESUMO/1", geradoEm: p.geradoEm, situacoes: cont, alertas: lin.filter((l) => l.alerta).map((l) => ({ dev: l.dev, texto: l.alerta })),
      conflitos: (p.conflitos || []).map((c) => ({ rotulo: c.rotulo, desenvolvedores: c.desenvolvedores })), desenvolvedores: lin,
      regra: "Ausência de commits ou de atualização nunca indica parado nem disponível; disponível só quando uma fonte afirma." };
    const t = [];
    t.push("ACOMPANHAMENTO D1–D8 — " + hh(p.geradoEm) + " (horário da Bahia)");
    t.push(SITUACOES.map((x) => x.emoji + " " + x.curto + ": " + (cont[x.chave].length ? cont[x.chave].join(", ") : "—")).join(" · "));
    for (const l of lin) {
      t.push("");
      t.push(l.emoji + " " + l.dev + " — " + l.rotulo + (l.alerta ? " ⚠" : ""));
      if (l.atividade) t.push("   Atividade: " + l.atividade + (l.demanda != null ? " (Demanda " + l.demanda + ")" : "") + " · " + l.fonte);
      if (l.inicio) t.push("   Início: " + hh(l.inicio) + " · em execução há " + duracao(l.tempoExecucaoMin * 60000));
      t.push("   Última atualização: " + (l.ultimaAtualizacao ? hh(l.ultimaAtualizacao) + " · " + l.fonteUltimaAtualizacao + " (há " + duracao(agora - ms(l.ultimaAtualizacao)) + ")" : "sem registro nas fontes lidas"));
      if (l.motivo) t.push("   Motivo: " + l.motivo.texto + " · " + l.motivo.fonte);
      if (l.espera && l.espera.limitesDesatualizados) t.push("   Limites da Central: " + l.espera.limitesDesatualizados.texto);
      t.push("   Última entrega: " + (l.ultimaEntrega ? hh(l.ultimaEntrega.em) + " · " + l.ultimaEntrega.texto + " · " + l.ultimaEntrega.fonte + (l.ultimaEntrega.tipo === "envio" ? " (envio, não conclusão)" : "") : "nenhuma registrada"));
      if (l.demandasAtribuidas.length) t.push("   Atribuídas: " + l.demandasAtribuidas.map((a) => a.rotulo + (a.tambemCom.length ? " (também com " + a.tambemCom.join(", ") + ")" : "")).join("; "));
      if (l.alerta) t.push("   ⚠ " + l.alerta + " — conferir; não indica parado.");
      if (l.disponibilidadeNaoConfirmada) t.push("   Disponibilidade não confirmada: " + l.disponibilidadeNaoConfirmada);
      else if (l.novaOrdem && (l.novaOrdem.chave === "nao_confirmada" || l.novaOrdem.chave === "antiga")) t.push("   Disponibilidade não confirmada: " + l.novaOrdem.texto);
      else if (l.novaOrdem) t.push("   Nova ordem: " + (l.novaOrdem.chave === "pode" ? "pode agora · " : l.novaOrdem.chave === "nao" ? "não agora · " : "") + l.novaOrdem.texto);
      const imp = l.impedimentos || [];
      for (const i of imp.slice(0, 3)) t.push("   Ordem impedida " + i.ordem + ": validade " + i.validade.texto + " · impedimento " + i.impedimento.texto + " · novo acionamento: " + i.acionamento.texto);
      if (imp.length > 3) t.push("   E mais " + (imp.length - 3) + " ordem(ns) impedida(s) na Central (ver o detalhe do " + l.dev + ").");
      if (l.prova) t.push("   Base: " + l.prova);
    }
    if (out.conflitos.length) { t.push(""); t.push("Demandas com mais de um desenvolvedor: " + out.conflitos.map((c) => c.rotulo + " (" + c.desenvolvedores.join(", ") + ")").join("; ")); }
    t.push(""); t.push(out.regra);
    out.texto = t.join("\n");
    return out;
  }

  return { montar, leiturasVencidas, resumoParaJoana, jaAtribuida, limpar, duracao, quando, devDoRamo, demandaCitada, lerEntrega, normalizarCadastro, EQUIPE, ETAPAS, SITUACOES };
});
