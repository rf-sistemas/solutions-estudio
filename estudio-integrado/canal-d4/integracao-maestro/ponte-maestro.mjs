// D8 · Integração ponta a ponta: PONTE entre o canal da Joana no Estúdio (D4, estudio.joana/2) e o Maestro (D1 @82592d5).
// É só a COLA que faltava entre componentes que já existem; nada aqui decide no lugar deles:
//   - quem está disponível            → estadoDosAgentes do D1 (regra-mãe: só com prova positiva de todas as fontes)
//   - quem recebe a atividade         → distribuir do D1 (especialidade, papel, segregação, duplicidade, dependências, estado DS-A5)
//   - o que é entrega e o que é parecer → lerEntrega / lerParecerVinculado do D4 e conferirConclusao do D1 (injetados, sem 2º leitor)
//   - o que a pessoa vê na conversa   → o próprio banco do D4 (_sincronizar: encaminhado, andamento, entrega, revisão, aprovado)
// O que a ponte faz (e só isso):
//   1. lê a caixa da Joana (estudio_caixa) e transforma cada pedido novo numa DEMANDA do Maestro (identificação: área + título);
//   2. lê as 4 fontes só de leitura que o D1 já usa (painel, janela, tarefas, decisões) + Registro do D7 e pergunta ao D1 quem está disponível;
//   3. leva a sugestão do Maestro à Joana: estudio_encaminhar (tarefa PTS ligada ao pedido) + a ordem PROPOSTA pelo Maestro, sem mudar o texto;
//   4. devolve ao Maestro as conclusões da Central (ENTREGA / PARECER) da tarefa ligada ao pedido, para ele abrir a auditoria e fechar o ciclo;
//   5. avisa o solicitante pela conversa (estudio_responder) nos marcos que o D4 não cobre: identificado, sem disponibilidade, pronto para aprovação, encerrado;
//   6. leva ao Maestro a decisão do Renato COM PROVA (FS-9 do D1 @040253f): a linha da PTS (pts_hml.decisoes, motivo aprovacao, por renato.couto,
//      decidida depois da aprovação independente) da tarefa ligada ao pedido; ordem e commit vêm da aprovação registrada no estado (F-2/F-3).
//      "APROVO" escrito na conversa NÃO encerra (v2): a ponte só explica onde aprovar.
// v2 (21/12, D1 @040253f): ENTREGA no ramo da própria ordem e ponta do ramo (FS-5, evidência do git quando houver), passo do D4 conferido
//   (FS-6), estado salvo a cada ordem (retomada após interrupção), conferência da Central antes de emitir e uma ponte por vez (trava).
// Nada é emitido sem a sugestão do Maestro; nada é encerrado sem a decisão do Renato; a ponte não aciona agente, não chama o Motor e não publica.
export const VERSAO = "D8-PONTE-MAESTRO/2";
export const VERSAO_ARQUIVO = "D8-PONTE-ARQUIVO/1";
// revisor da tarefa PTS no encaminhamento: o PTS (R-PTS-09) não deixa o auditor independente (D3) ser revisor, e o D4 (V-1) aceita PARECER
// do desenvolvedor-3 ou do revisor da tarefa. Com "revisor-auto", a auditoria do Maestro vale na conversa quando o auditor escolhido é o D3.
const REVISOR_PADRAO = "revisor-auto";
const quando = (iso) => { const d = new Date(iso); return Number.isFinite(d.getTime()) ? d.toISOString().slice(0, 16).replace("T", " ") + " UTC" : String(iso); };

/** identificação da demanda (passo 2): área pela regra abaixo, só entre áreas que existem nas especialidades do D1; a Joana pode corrigir */
export const REGRAS_AREA = [
  [/\b(tela|bot[aã]o|layout|visual|cores?|fontes?|menu|p[aá]gina|celular|tablet)\b/i, "frontend"],
  [/\b(sql|banco|relat[oó]rios?|tabelas?|consultas?|planilhas?|totais|indicadores?)\b/i, "sql"],
  [/\b(mcp|ferramentas? da joana|conector)\b/i, "mcp"],
  [/\b(fun[cç][aã]o|edge|rota)\b/i, "funcoes"],
  [/\b(ia|intelig[eê]ncia artificial|modelo)\b/i, "ia"],
];
export function identificar(item, especialidades, correcao = {}) {
  const texto = String(item.texto || "").replace(/\s+/g, " ").trim();
  const existentes = new Set(Object.values(especialidades || {}).flatMap((e) => e.areas || []));
  let area = correcao.area, regra = correcao.area ? "indicada pela Joana" : null;
  if (!area) for (const [re, a] of REGRAS_AREA) if (re.test(texto) && existentes.has(a)) { area = a; regra = `palavra-chave "${texto.match(re)[0]}"`; break; }
  if (!area) { area = "backend"; regra = "sem palavra-chave: área padrão (backend)"; }
  const titulo = correcao.titulo || (texto.length > 80 ? texto.slice(0, 77) + "…" : texto) || item.protocolo;
  return {
    demanda: { id: `DM-${item.protocolo}`, titulo, area, tipo: "executar", prioridade: correcao.prioridade ?? 3, criada_em: item.em,
      tarefa: item.protocolo /* provisória e única até o encaminhamento criar a tarefa PTS */, finalidade: "execucao", protocolo: item.protocolo },
    identificacao: { area, regra, titulo },
  };
}

/** conclusões da Central (painel do D4) no formato que o distribuir do D1 espera: { ordem, para, tarefa, finalidade, detalhe, em } */
export function conclusoesDoPainel(painel, tarefas, finalidadeDe) {
  const out = [];
  for (const o of painel?.ordens || []) {
    if (o.estado !== "concluida" || !tarefas.has(o.tarefa)) continue;
    const c = (o.atividade || []).filter((a) => a.fase === "conclusao").pop();
    if (!c) continue;
    out.push({ ordem: o.ordem_id || o.codigo, para: o.para, tarefa: o.tarefa, finalidade: finalidadeDe(o), detalhe: c.detalhe || "", em: c.em });
  }
  return out;
}

/** "APROVO <versão>" escrito na conversa: v2 NÃO vale como decisão (FS-9); só é reconhecido para a ponte explicar onde aprovar */
export const RE_DECISAO = /^\s*APROVO\s+([0-9a-f]{7,40})\s*\.?\s*$/i;

/** autorizações SIMULADAS (só no laboratório): Registro ativo, canal ligado e janela aberta para os agentes indicados.
 *  Tudo marcado _simulado; sem isso a ponte usa as fontes como estão (no laboratório, a mesma política do HML: ninguém disponível). */
export function autorizacoesSimuladas(M, agentes, agora = () => new Date()) {
  return (f) => {
    const g = JSON.parse(JSON.stringify(f)), fim = new Date(agora().getTime() + 6 * 3600e3).toISOString();
    for (const [id, papel, tipos] of agentes) {
      const ap = M.DESENVOLVEDORES.find((d) => d.id === id)?.apelido || id;
      g.registro = (g.registro || []).filter((a) => a.id !== id).concat([M.simulado(id, ap, papel, tipos)]);
      const c = (g.painel?.canais || []).find((x) => x.agente === id);
      if (c) Object.assign(c, { ativo: true, _simulado: true }); else g.painel?.canais?.push({ agente: id, tipo: "claude_code_api", ativo: true, limite_dia: 12, acionamentos_24h: 0, _simulado: true });
      g.janela.saldos = g.janela.saldos || {};
      g.janela.saldos[id] = { ...(g.janela.saldos[id] || {}), agente: id, pode: true, bloqueado: false, motivo: null, motivo_bloqueio: null, _simulado: true };
    }
    g.janela.aberta = { janela: "JANELA-SIMULADA-D8", _simulado: true, fim, agentes: Object.fromEntries(agentes.map(([id]) => [id, 6])), escopo: [] };
    return g;
  };
}

/**
 * @param M       Maestro carregado (maestro-alheio.mjs): distribuir, estadoDosAgentes, salvarEstado, carregarEstado, dep, escopo, registroReal…
 * @param joana   ferramentas da Joana (D4): caixa(desde), pedido(prot), responder(prot, texto), encaminhar(prot, titulo, desc, executor, revisor), emitirOrdem(tarefa, para, tipo, texto)
 * @param ler     as 4 leituras do D1: painel(), janela(), tarefas(), decisoes()
 * @param ler.decisoesPTS(tarefas) → linhas de pts_hml.decisoes das tarefas (id, tarefa, motivo, decisao, por, decidido_em) — prova do FS-9
 * @param ler.historico(tarefa) (opcional) → painel só da tarefa com historico.completo (FS-6; no real pts_central_d4('historico_tarefa'))
 * @param ler.pontas() (opcional) → { "<repo>": { "<ramo>": "<sha>" } } evidência do git para E-7; sem ela o E-7 fica com a V-6 do D4
 * @param guardar.trava(fn) (opcional) → executa fn com exclusão entre pontes que dividem o mesmo arquivo (no real: pg_advisory_lock)
 * @param guardar { ler(): texto|null, gravar(texto) } — arquivo da ponte (estado do Maestro com sha256 do D1 + marcas da ponte)
 * @param ajustarFontes (opcional) autorizacoesSimuladas(...) no laboratório
 */
export function criarPonteMaestro({ M, joana, ler, guardar, ajustarFontes = (f) => f, relogio = () => new Date(), registrar = () => {} }) {
  let memoria = null, fila = Promise.resolve();
  const arquivo = guardar || { ler: () => memoria, gravar: (t) => { memoria = t; } };
  const abrir = () => {
    const t = arquivo.ler();
    if (!t) return { versao: VERSAO_ARQUIVO, maestro: null, d8: { cursor: 0, avisos: {}, decisoes: [], aguardando: {}, emitidas: [] } };
    const o = JSON.parse(t);
    if (o.versao !== VERSAO_ARQUIVO) throw new Error("arquivo da ponte de outra versão");
    return o;
  };
  const fechar = (o) => arquivo.gravar(JSON.stringify(o));
  const avisar = async (d8, prot, chave, texto) => {
    const k = `${prot}|${chave}`;
    if (d8.avisos[k]) return false;
    await joana.responder(prot, texto);
    d8.avisos[k] = relogio().toISOString(); registrar({ tipo: "aviso", protocolo: prot, chave, texto }); return true;
  };
  const apelido = (id) => M.DESENVOLVEDORES.find((d) => d.id === id)?.apelido || id;

  async function lerFontes(agora) {
    const lidas = await Promise.allSettled([ler.painel(), ler.janela(), ler.tarefas(), ler.decisoes()]);
    const v = (i) => (lidas[i].status === "fulfilled" ? lidas[i].value : null), em = agora.toISOString();
    return ajustarFontes({ painel: v(0), janela: v(1), tarefas: v(2), decisoes: v(3), registro: M.registroReal,
      lido_em: { painel: em, janela: em, tarefas: em, decisoes: em }, desenvolvedores: M.DESENVOLVEDORES, especialidades: M.ESPECIALIDADES,
      fontes_nao_lidas: ["painel", "janela", "tarefas", "decisoes"].filter((_, i) => lidas[i].status === "rejected") });
  }

  /** passos 1–2: pedidos novos da caixa da Joana → demandas identificadas */
  async function receber(arq, correcoes = {}) {
    const cx = await joana.caixa(arq.d8.cursor || 0), novas = [];
    const conhecidas = new Set((arq.maestro ? M.carregarEstado(arq.maestro).demandas : []).map((d) => d.id));
    for (const it of cx.itens || []) {
      if (it.tipo !== "pedido" || conhecidas.has(`DM-${it.protocolo}`) || novas.some((n) => n.demanda.id === `DM-${it.protocolo}`) || arq.d8.avisos[`${it.protocolo}|decisao-fora`]) continue;
      // "APROVO <versão>" que chegou como pedido NOVO (outro aparelho: a conversa aberta fica no aparelho) não é demanda nem decisão
      if (RE_DECISAO.test(it.texto || "")) { await avisar(arq.d8, it.protocolo, "decisao-fora",
        "Esta mensagem abriu um pedido novo e não é uma aprovação. O encerramento exige a sua aprovação da tarefa na Central (PTS), com o seu login."); continue; }
      novas.push({ ...identificar(it, M.ESPECIALIDADES, correcoes[it.protocolo]), item: it });
    }
    arq.d8.cursor = cx.agora ?? arq.d8.cursor;
    return novas;
  }

  /** passo 8 (lado Renato): decisões TOMADAS na PTS para as tarefas que aguardam o Renato → decisões do Maestro com a prova (FS-9).
   *  "por" vai como "renato" para o Maestro considerar; quem confere se foi mesmo o Renato, a tarefa, o motivo e a hora é o verificador do D1. */
  async function decisoesComProva(demandas) {
    const alvo = demandas.filter((d) => d.protocolo && d.situacao === "aprovada_pelo_auditor" && d.aprovacao);
    if (!alvo.length) return { decisoes: [], linhas: [] };
    const linhas = (await ler.decisoesPTS(alvo.map((d) => d.tarefa))) || [];
    const decisoes = [];
    for (const dm of alvo) for (const l of linhas.filter((x) => x.tarefa === dm.tarefa && x.motivo === "aprovacao" && x.decidido_em && ["aprovada", "rejeitada"].includes(x.decisao)))
      decisoes.push({ demanda: dm.id, referencia: dm.aprovacao.ordem, commit: dm.aprovacao.commit, resultado: l.decisao === "aprovada" ? "aprovar" : "rejeitar",
        por: "renato", em: l.decidido_em, prova: { tipo: "pts_decisao", id: l.id } });
    return { decisoes, linhas };
  }

  /** "APROVO" escrito na conversa depois do aviso: não decide nada (FS-9); a ponte explica uma vez onde aprovar */
  async function explicarAprovoNaConversa(d8, demandas) {
    for (const dm of demandas.filter((d) => d.protocolo && d.situacao === "aprovada_pelo_auditor" && d.aprovacao)) {
      const ag = d8.aguardando[dm.protocolo]; if (!ag) continue;
      const p = await joana.pedido(dm.protocolo);
      if ((p.eventos || []).some((e) => e.seq > ag.seq && e.autor === "solicitante" && e.tipo === "mensagem_solicitante" && RE_DECISAO.test(e.texto || "")))
        await avisar(d8, dm.protocolo, "aprovo-na-conversa", `A mensagem "APROVO" na conversa não encerra a demanda: o encerramento exige a sua aprovação registrada na Central (PTS), tarefa ${dm.tarefa}, com o seu login. A entrega aprovada pela auditoria é a versão ${dm.aprovacao.commit.slice(0, 7)} (${dm.aprovacao.ordem}).`);
    }
  }

  /** um ciclo completo da ponte: receber → disponibilidade → Maestro → encaminhar/emitir → avisos. Idempotente: repetir não duplica nada. */
  /** uma ponte por vez: em processo (fila) e, se o arquivo é dividido, pela trava do guardar */
  function ciclo(opc) {
    const vez = fila.then(() => (arquivo.trava ? arquivo.trava(() => cicloUmaVez(opc)) : cicloUmaVez(opc)));
    fila = vez.catch(() => {});
    return vez;
  }
  async function cicloUmaVez({ correcoes = {} } = {}) {
    const agora = relogio(), arq = abrir(), d8 = arq.d8;
    const novas = await receber(arq, correcoes);
    for (const n of novas) await avisar(d8, n.item.protocolo, "recebido",
      `Recebi o seu pedido ${n.item.protocolo} e identifiquei como demanda de ${n.identificacao.area}: "${n.identificacao.titulo}". Estou consultando a disponibilidade dos desenvolvedores no Maestro.`);
    const estado = arq.maestro ? M.carregarEstado(arq.maestro) : null;
    const fontes = await lerFontes(agora);
    // RETOMADA: demanda salva ainda sem tarefa, mas o D4 já tem o encaminhamento (o processo caiu entre encaminhar e salvar) → liga à tarefa
    // existente; se a Central já tem a ordem dessa tarefa, ela conta como emitida (nada é encaminhado ou emitido de novo)
    const religadas = [];
    for (const d of (estado?.demandas || []).filter((x) => x.situacao === "pendente" && !d8.emitidas.some((e) => e.demanda === x.id))) {
      const raiz = d.origem ? estado.demandas.find((x) => x.id === d.origem) : d;
      if (!raiz?.protocolo) continue;
      const antes = d.tarefa; let t = antes;
      if (t === raiz.protocolo) {
            t = ((await joana.pedido(raiz.protocolo)).tarefas || []).map((x) => (typeof x === "string" ? x : x.tarefa || x.id)).filter(Boolean).pop();
        if (!t) continue;
        for (const x of estado.demandas) if (x.tarefa === raiz.protocolo) x.tarefa = t;
      }
      const o = (fontes.painel?.ordens || []).find((y) => y.tarefa === t && M.finalidadeDe(y) === d.finalidade);
      if (!o && t === antes) continue;   // nada a religar
      if (o) d8.emitidas.push({ demanda: d.id, protocolo: raiz.protocolo, agente: o.para, ordem: o.codigo, tarefa: t, retomada: true, em: agora.toISOString() });
      religadas.push({ demanda: d.id, protocolo: raiz.protocolo, tarefa: t, ordem: o?.codigo ?? null }); registrar({ tipo: "retomada", demanda: d.id, tarefa: t, ordem: o?.codigo ?? null });
    }
    const agentes = M.estadoDosAgentes(fontes, M.dep, agora);
    const disp = Object.fromEntries(agentes.map((a) => [a.id, a.estado === "disponivel"]));
    const tarefas = new Set([...(estado?.demandas || []).map((d) => d.tarefa)]);
    const conclusoes = conclusoesDoPainel(fontes.painel, tarefas, M.finalidadeDe);
    const { decisoes: novasDecisoes, linhas: linhasPTS } = estado ? await decisoesComProva(estado.demandas) : { decisoes: [], linhas: [] };
    const pontas = ler.pontas ? await ler.pontas() : undefined;
    const dep = { ...M.dep, verificarDecisao: M.verificarDecisaoPTS(linhasPTS) };
    const r = M.distribuir({ desenvolvedores: fontes.desenvolvedores, especialidades: fontes.especialidades, registro: fontes.registro || [],
      painel: fontes.painel || { ordens: [], canais: [] }, janela: disp, demandas: novas.map((n) => n.demanda), conclusoes, decisoes: novasDecisoes,
      janelaCentral: fontes.janela?.aberta ?? null, lido_em: fontes.lido_em.painel, estado, escopo: M.escopo, pontas }, dep, agora);
    const demandas = r.estado.demandas, emitidas = [], recusas = [], retomadas = [...religadas];
    const salvar = () => { arq.maestro = M.salvarEstado(r.estado); fechar(arq); };   // checkpoint: depois de cada ordem (retomada após interrupção)
    salvar();
    // passo 5: a sugestão do Maestro (só a quem está disponível — mesma trava dupla do maestro_sugestoes) vira encaminhamento + ordem
    for (const s of r.sugestoes.filter((x) => disp[x.agente])) {
      const dm = demandas.find((d) => d.id === s.demanda), raiz = dm.origem ? demandas.find((d) => d.id === dm.origem) : dm;
      if (!raiz?.protocolo) continue;   // demanda que não veio do Estúdio: não é desta ponte
      if (raiz.tarefa === raiz.protocolo) {   // ainda sem tarefa PTS: a Joana encaminha ao Maestro com o executor sugerido
        let enc;
        try { enc = await joana.encaminhar(raiz.protocolo, raiz.titulo, `Pedido do Estúdio ${raiz.protocolo} (${raiz.area}). Sugestão do Maestro: ${s.apelido} — ${s.motivo.join("; ")}.`, s.agente, REVISOR_PADRAO); }
        catch (e) {   // ex.: o PTS só aceita alguns executores — a demanda continua pendente, sem ordem; a Joana decide
          if (!/não devolveu a tarefa|"status":\s*4\d\d/.test(String(e.message || e))) throw e;   // falha que não é recusa (queda, rede): o ciclo para e a próxima retoma
          const motivo = String(e.message || e).slice(0, 300);
          recusas.push({ demanda: s.demanda, protocolo: raiz.protocolo, agente: s.agente, motivo }); registrar({ tipo: "encaminhamento_recusado", protocolo: raiz.protocolo, agente: s.agente, motivo });
          await avisar(d8, raiz.protocolo, `recusa:${s.agente}`, `A Joana vai avaliar e falar com você: o Maestro indicou ${s.apelido}, mas o encaminhamento foi recusado (${motivo}). Nenhuma ordem foi emitida.`);
          continue;
        }
        // o D4 devolve {tarefa} no 1º encaminhamento e {ja_encaminhado, tarefas[]} quando outra ponte (ou uma execução que caiu) já encaminhou
        const tarefaEnc = enc?.tarefa ?? [].concat(enc?.tarefas || []).map((x) => (typeof x === "string" ? x : x.tarefa || x.id)).filter(Boolean).pop();
        if (!tarefaEnc) throw new Error(`encaminhamento de ${raiz.protocolo} sem tarefa na resposta: ${JSON.stringify(enc).slice(0, 200)}`);
        for (const d of demandas) if (d.tarefa === raiz.protocolo) d.tarefa = tarefaEnc;
        salvar();   // checkpoint: a tarefa já existe
      }
      // retomada: se uma execução anterior caiu depois de emitir e antes de salvar, a Central já tem a ordem — não emitir de novo
      const proposta = { ...s.ordem_proposta, tarefa: raiz.tarefa };
      const painelAgora = await ler.painel();
      const dup = M.dep.conferirDuplicidade(painelAgora, proposta, relogio());
      if (dup.duplicaria) { retomadas.push({ demanda: s.demanda, protocolo: raiz.protocolo, agente: s.agente, motivo: dup.recomendacao }); registrar({ tipo: "retomada", demanda: s.demanda, motivo: dup.recomendacao }); salvar(); continue; }
      const codigo = await joana.emitirOrdem(raiz.tarefa, s.agente, s.tipo, s.ordem_proposta.texto);
      const e = { demanda: s.demanda, protocolo: raiz.protocolo, agente: s.agente, apelido: s.apelido, tipo: s.tipo, ordem: codigo, tarefa: raiz.tarefa, motivo: s.motivo };
      emitidas.push(e); d8.emitidas.push({ ...e, em: agora.toISOString() }); salvar(); registrar({ ...e, tipo_ordem: e.tipo, tipo: "ordem" });
      if (dm === raiz) await avisar(d8, raiz.protocolo, "encaminhado",
        `O Maestro encaminhou o seu pedido a ${s.apelido} (${s.motivo.slice(0, 2).join("; ")}). Você acompanha aqui o início, a entrega e a auditoria.`);
    }
    // avisos dos marcos que o banco do D4 não diz sozinho
    for (const dm of demandas.filter((d) => d.protocolo)) {
      const imp = r.impedimentos.filter((i) => i.demanda === dm.id && ["especialista_indisponivel", "sem_especialista"].includes(i.tipo));
      if (dm.situacao === "pendente" && imp.length) {
        // quem tem a especialidade e por que não pode (estado e motivo calculados pelo D1; aqui só se mostra)
        const com = agentes.filter((x) => (M.ESPECIALIDADES[x.id]?.areas || []).includes(dm.area)).map((x) => `${x.dev} (${x.rotulo.toLowerCase()}: ${String(x.motivo).slice(0, 120)})`);
        await avisar(d8, dm.protocolo, "sem-disponivel",
          `Ainda não há desenvolvedor habilitado e disponível para ${dm.area}. O pedido fica guardado e nenhuma ordem foi emitida. Motivo: ${imp.map((i) => i.motivo).join(" | ").slice(0, 400)}.${com.length ? " Com essa especialidade: " + com.join("; ") + "." : ""}`);
      }
      const fila = r.aguardando.find((x) => x.demanda === dm.id), emitida = d8.emitidas.some((e) => e.demanda === dm.id);
      if (dm.situacao === "pendente" && fila && !imp.length && !emitida) await avisar(d8, dm.protocolo, "na-fila", `Na fila do Maestro: ${String(fila.motivo).slice(0, 400)}. Nenhuma ordem nova foi emitida.`);
      if (dm.situacao === "aprovada_pelo_auditor" && dm.aprovacao) {
        const c7 = dm.aprovacao.commit.slice(0, 7);
        if (await avisar(d8, dm.protocolo, `aprovacao:${dm.aprovacao.commit}`,
          `Pronto para a sua aprovação: a entrega (versão ${c7}) foi aprovada pela auditoria independente de ${apelido(dm.aprovacao.por)} (${dm.aprovacao.ordem}). Para encerrar, aprove a tarefa ${dm.tarefa} na Central (PTS) com o seu login: é essa aprovação que fica como prova. Para pedir ajuste, use "Pedir correção".`)) {
          const p = await joana.pedido(dm.protocolo);
          d8.aguardando[dm.protocolo] = { seq: Math.max(0, ...(p.eventos || []).map((e) => e.seq)), commit: dm.aprovacao.commit, ordem: dm.aprovacao.ordem };
        }
      }
      const semProva = r.andamento.find((x) => x.demanda === dm.id && /sem prova válida/.test(x.motivo || ""));
      if (semProva) registrar({ tipo: "decisao_recusada", protocolo: dm.protocolo, motivo: semProva.motivo });
      if (dm.situacao === "encerrada") await avisar(d8, dm.protocolo, "encerrada",
        `Encerrado: aprovado pela auditoria (${dm.aprovacao?.ordem}) e por você na Central em ${quando(dm.encerrada_em)}. Versão ${dm.aprovacao?.commit.slice(0, 7)}.`);
      if (dm.situacao === "em_decisao") await avisar(d8, dm.protocolo, `decisao:${dm.motivo}`, `A Joana vai avaliar e falar com você: ${String(dm.motivo).slice(0, 400)}`);
    }
    await explicarAprovoNaConversa(d8, demandas);
    // FS-6: o passo do D4 conferido pelo padrão ENTREGA (D1 proximoPassoConferido) para cada tarefa do Estúdio com entrega
    const passos = {};
    for (const dm of demandas.filter((d) => d.protocolo && d.tarefa !== d.protocolo && (d.entregas || []).length + (d.situacao === "em_decisao" ? 1 : 0)))
      try {
        if (!ler.historico) { passos[dm.protocolo] = { etapa: "sem-historico", motivo: "sem leitura do histórico da tarefa (no real: pts_central_d4('historico_tarefa'))" }; continue; }
        const h = await ler.historico(dm.tarefa);
        const p = M.proximoPassoConferido(h, dm.tarefa, agora, { escopo: M.escopo, pontas, autoria: {}, autenticidade: {} }, M.dep);
        passos[dm.protocolo] = { etapa: p.etapa, acao: p.acao, passo_do_d4: p.passo_do_d4 ?? p.etapa };
      }
      catch (e) { passos[dm.protocolo] = { etapa: "erro", motivo: String(e.message || e) }; }
    salvar();
    return { passos, retomadas, em: agora.toISOString(), novas: novas.map((n) => ({ protocolo: n.item.protocolo, ...n.identificacao })), agentes, disponiveis: Object.keys(disp).filter((k) => disp[k]),
      sugestoes: r.sugestoes, emitidas, recusas, andamento: r.andamento, aguardando: r.aguardando, impedimentos: r.impedimentos, decisoes: novasDecisoes, demandas,
      fontes_nao_lidas: fontes.fontes_nao_lidas, simulado: !!fontes.janela?.aberta?._simulado };
  }
  return { ciclo, estado: () => { const a = abrir(); return a.maestro ? M.carregarEstado(a.maestro) : null; }, arquivo: () => abrir() };
}
