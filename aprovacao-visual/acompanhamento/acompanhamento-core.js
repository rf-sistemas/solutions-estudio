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
 * Uso: AcompanhamentoCore.montar(entrada) → { geradoEm, desenvolvedores[8], resumo, demandas[], fontes[] }
 */
(function (raiz, fabrica) {
  if (typeof module === "object" && module.exports) module.exports = fabrica();
  else raiz.AcompanhamentoCore = fabrica();
})(typeof self !== "undefined" ? self : this, function () {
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
  const PAPEL = { executor: "executor", auditor: "auditor", revisor: "revisor", infraestrutura: "infraestrutura" };

  const FINAIS = new Set(["concluida", "cancelada", "recusada"]);
  const TRABALHO = new Set(["recebida", "sessao_iniciada", "execucao"]);   // fases que só o próprio agente escreve
  const DE_FORA = new Set(["central", "joana", "renato", "operador"]);       // quem escreve emitida/acionamento/retomada/cancelada
  const proprio = (a) => !!(a && a.por && !DE_FORA.has(a.por));
  const ETAPAS = ["registrada", "em_desenvolvimento", "em_teste", "aguardando_validacao", "concluida"];
  const ROT_ETAPA = { registrada: "registrada", em_desenvolvimento: "em desenvolvimento", em_teste: "em teste", aguardando_validacao: "aguardando validação", concluida: "concluída" };
  const ROT_FASE = { emitida: "emitida", acionamento: "acionada", recebida: "recebida", sessao_iniciada: "sessão iniciada", execucao: "em execução",
    impedimento: "impedimento", conclusao: "concluída", retomada: "retomada", cancelada: "cancelada" };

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
    return { at, ult, proprias, inicio, imp };
  }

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

    const devs = EQUIPE.map((base) => {
      const cad = normalizarCadastro(registro.find((r) => r && (r.apelido === base.apelido || base.ids.includes(r.id))));
      const ids = cad && cad.id && !base.ids.includes(cad.id) ? [cad.id, ...base.ids] : base.ids;
      const ag = agentes.find((a) => ids.includes(a.id)) || null;
      const canal = canais.find((c) => ids.includes(c.agente)) || null;
      const minhas = ordens.filter((o) => ids.includes(o.para));
      const naCentral = !!(ag || canal || minhas.length);
      const fontes = [];
      if (naCentral) fontes.push("Central");
      if (cad) fontes.push("Registro de Agentes (D7)");
      const mae = maestro ? maestro.agentes.find((a) => a && (a.apelido === base.apelido || ids.includes(a.id))) || null : null;
      if (mae) fontes.push("Maestro (D1)");

      /* ---- ordens ---- */
      const cont = { pendentes: 0, emExecucao: 0, impedidas: 0, concluidas: 0, canceladas: 0 };
      const lidas = minhas.map((o) => ({ o, l: lerOrdem(o) }));
      for (const { o, l } of lidas) {
        if (o.estado === "concluida") cont.concluidas++;
        else if (o.estado === "cancelada" || o.estado === "recusada") cont.canceladas++;
        else if (o.estado === "impedida") cont.impedidas++;
        else if (o.estado === "em_execucao" || (l.ult && proprio(l.ult) && TRABALHO.has(l.ult.fase) && l.ult.fase !== "recebida")) cont.emExecucao++;
        else cont.pendentes++;
      }

      /* ---- impedimentos abertos (só ordens impedidas; motivo = último registro de impedimento) ---- */
      const todosImp = lidas.filter(({ o }) => o.estado === "impedida").map(({ o, l }) => {
        const al = alertas.find((a) => a.tipo === "ordem_impedida" && String(a.detalhe || "").includes(o.codigo));
        const bruto = (l.imp && l.imp.detalhe) || (al && al.detalhe) || "";
        return { codigo: o.codigo, tarefa: o.tarefa || null, em: (l.imp && l.imp.em) || o.atualizada_em || o.criada_em,
          por: l.imp ? (l.imp.por === "central" ? "Central" : base.apelido) : "Central",
          motivo: limpar(bruto || "motivo não registrado", 260).replace(/^central:\s*/i, ""), _bruto: String(bruto) };
      }).sort((a, b) => ms(b.em) - ms(a.em));
      /* Impedimento VENCIDO só com evidência registrada (o tempo passar, sozinho, não basta):
         V1 a tarefa está encerrada no registro do PTS; V2 outra ordem que cita este código foi concluída pelo próprio agente;
         V3 a condição era temporária da Central (validade, intervalo, teto 24 h) e o agente voltou a trabalhar depois da liberação. */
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
        i.aberto = duracao(agora - ms(i.em));
        if (ev) impedimentosVencidos.push({ ...i, evidencia: ev }); else impedimentos.push(i);
      }

      /* ---- ordens que não chegam: pendentes com canal desligado (o agente não tem como saber) ---- */
      const naoEntregues = canal && canal.ativo === false ? lidas.filter(({ o }) => o.estado === "pendente").length : 0;

      /* ---- atividade atual ---- */
      let atividade = null;
      const emCurso = lidas.filter(({ o, l }) => !FINAIS.has(o.estado) && o.estado !== "impedida" && l.ult && proprio(l.ult) && TRABALHO.has(l.ult.fase))
        .sort((a, b) => ms(b.l.ult.em) - ms(a.l.ult.em))[0];
      if (emCurso) {
        atividade = { tipo: "ordem", codigo: emCurso.o.codigo, tarefa: emCurso.o.tarefa || null, fase: ROT_FASE[emCurso.l.ult.fase] || emCurso.l.ult.fase,
          texto: limpar(emCurso.o.texto), desde: (emCurso.l.inicio || emCurso.l.ult).em, fonte: "Central" };
      } else if (impedimentos.length) {
        const o = minhas.find((x) => x.codigo === impedimentos[0].codigo);
        atividade = { tipo: "impedida", codigo: o.codigo, tarefa: o.tarefa || null, fase: "impedida", texto: limpar(o.texto), desde: impedimentos[0].em, fonte: "Central" };
      } else {
        const pend = lidas.filter(({ o }) => !FINAIS.has(o.estado)).sort((a, b) => ms(b.o.criada_em) - ms(a.o.criada_em))[0];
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
      let entregas = null;
      if (naCentral) {
        const tecnicas = new Set(decisoes.filter((d) => classes[d.id] === "teste_tecnico").map((d) => d.tarefa));
        const m = new Map();
        for (const t of tarefas) if (ids.includes(t.executor) && t.estado === "aguardando_aprovacao" && !tecnicas.has(t.id))
          m.set(t.id, { tarefa: t.id, titulo: limpar(t.titulo || t.id, 120), desde: t.atualizado_em || null, origem: "tarefa" });
        for (const d of decisoes) {
          const t = tarefaPorId[d.tarefa]; const exec = d.executor || (t && t.executor);
          if (!ids.includes(exec) || classes[d.id] === "teste_tecnico" || d.decisao) continue;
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
      else if (impedimentos.length) estado = { chave: "impedido", rotulo: impedimentos.length > 1 ? impedimentos.length + " impedimentos" : "impedido", explicacao: "Motivo: " + impedimentos[0].motivo };
      else if (naoEntregues) estado = { chave: "aguardando_entrega", rotulo: "ordens não entregues", explicacao: naoEntregues + " ordem(ns) pendente(s) e o canal está desligado: o desenvolvedor não foi avisado." };
      else if (cont.pendentes) estado = { chave: "pendente", rotulo: "ordens a receber", explicacao: "Há ordens emitidas ainda sem recebimento registrado." };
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
      if (ag && ag.ativo === false) motivosInd.push({ fonte: "Central", motivo: "agente desligado no registro do PTS" });
      if (ag && ag.ativo !== false && (ag.situacao === "indisponivel" || ag.situacao === "parado")) motivosInd.push({ fonte: "Central", motivo: "marcado " + ag.situacao + " pela detecção de batimento" });
      if (canal && canal.ativo === false) motivosInd.push({ fonte: "Central", motivo: "canal de acionamento desligado" });
      const disponibilidade = motivosInd.length ? { chave: aConfirmar && motivosInd.every((x) => x.fonte === FM) ? "a_confirmar" : "indisponivel", motivos: motivosInd }
        : motivosOk.length || (ag && ag.ativo !== false) || (cad && cad.situacao === "ativo") ? { chave: "disponivel", motivos: motivosOk.length ? motivosOk : [{ fonte: ag ? "Central" : "Registro (D7)", motivo: "ativo" }] }
        : { chave: "sem_dados", motivos: [] };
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

      /* ---- as cinco situações do quadro executivo (Joana, 21/12): separadas, cada uma com a sua prova ----
         principal (uma só): trabalhando agora > impedido > última atividade comprovada > sem informação atual;
         à parte: disponível para novas ordens (só quando uma fonte afirma; sem afirmação não se presume). */
      const recente = evidencia.chave === "comprovada";
      let principal;
      if (estado.chave === "em_atividade" && recente)
        principal = { chave: "trabalhando", rotulo: "Trabalhando agora", sub: (atividade.fase || "em execução") + " há " + duracao(agora - ms(atividade.desde)) };
      else if (impedimentos.length)
        principal = { chave: "impedido", rotulo: impedimentos.length > 1 ? impedimentos.length + " impedimentos" : "Impedido", sub: "aberto há " + impedimentos[0].aberto };
      else if (recente)
        principal = { chave: "comprovada", rotulo: "Última atividade comprovada", sub: "há " + duracao(agora - ms(evidencia.em)) + " · " + evidencia.fonte };
      else
        principal = { chave: "sem_info", rotulo: "Sem informação atual",
          sub: evidencia.chave === "antiga" ? "último registro há " + duracao(agora - ms(evidencia.em)) : "nenhum registro nas fontes lidas" };
      const quadro = { principal, disponivel: disponibilidade.chave === "disponivel", disponibilidade: disponibilidade.chave,
        dispRotulo: { disponivel: "Disponível para novas ordens", indisponivel: "Indisponível para novas ordens", a_confirmar: "Disponibilidade a confirmar", sem_dados: "Disponibilidade não informada" }[disponibilidade.chave] };

      return {
        apelido: base.apelido, nome: base.nome, ids,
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
      quadro: Object.fromEntries(["trabalhando", "comprovada", "impedido", "sem_info"].map((k) => [k, devs.filter((d) => d.quadro.principal.chave === k).map((d) => d.apelido)])),
      disponiveis: devs.filter((d) => d.quadro.disponivel).map((d) => d.apelido),
      impedimentosVencidos: devs.reduce((s, d) => s + d.impedimentosVencidos.length, 0),
      maestro: maestro ? { simulado: maestroSimulado, versao: maestro.versao || null, em: maestro.em || null, sugestoes: (maestro.sugestoes || []).length } : null,
    };
    const fontes = Array.isArray(E.fontes) ? E.fontes : [];
    return { geradoEm: new Date(agora).toISOString(), limiarH, desenvolvedores: devs, resumo: resumoGeral, demandas, fontes };
  }

  return { montar, limpar, duracao, quando, devDoRamo, demandaCitada, lerEntrega, normalizarCadastro, EQUIPE, ETAPAS };
});
