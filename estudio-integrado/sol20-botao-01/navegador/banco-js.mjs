// D8 · RÉPLICA EM JAVASCRIPT das regras do banco da Central do D4 @f977c0e usadas pela tela de assinatura.
// Por que existe: a página privada do Claude bloqueia downloads de outros sites (fetch), e o Postgres em WebAssembly (PGlite)
// só carrega assim. O código do SERVIDOR do D4 continua o real (central-d4.js); só o que o SQL do D4 faz atrás de
// public.pts_api / public.pts_decisao_d4 / public.pts_custodia é refeito aqui, função por função, com os mesmos nomes,
// as mesmas mensagens e o mesmo formato de resposta. Cada chamada é uma transação: se der erro, o estado volta ao de antes.
// O estado inicial vem de estado.json (extrair-estado.mjs lê o retrato com o próprio SQL do D4).
// A réplica é conferida contra o SQL real por teste/compara-bancos (mesmo roteiro nos dois bancos, respostas comparadas).
// Fora do roteiro da assinatura (ordens, janelas, caixa dos agentes, motor) a réplica recusa com "operação fora da réplica".

const te = new TextEncoder();
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const sha = async (t) => hex(await crypto.subtle.digest("SHA-256", te.encode(t)));
const tsz = (d) => d.toISOString().replace(/\.?0*Z$/, "+00:00");   // como o to_jsonb(timestamptz) do Postgres em UTC (sem zeros finais)
const ms = (s) => (s == null ? NaN : Date.parse(s));
const HEX64 = /^[0-9a-f]{64}$/, HEX40 = /^[0-9a-f]{40}$/;
const aleatorio = (n) => hex(crypto.getRandomValues(new Uint8Array(n)));

/** jsonb::text do Postgres: chaves por tamanho e depois por bytes, ", " e ": " como separadores */
export function jsonbTexto(v) {
  if (v === null || v === undefined) return "null";
  if (Array.isArray(v)) return "[" + v.map(jsonbTexto).join(", ") + "]";
  if (typeof v === "object") {
    const ks = Object.keys(v).filter((k) => v[k] !== undefined).sort((a, b) => {
      const x = te.encode(a), y = te.encode(b);
      if (x.length !== y.length) return x.length - y.length;
      for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] - y[i];
      return 0;
    });
    return "{" + ks.map((k) => JSON.stringify(k) + ": " + jsonbTexto(v[k])).join(", ") + "}";
  }
  return JSON.stringify(v);
}
const jsonb = (v) => JSON.parse(jsonbTexto(v));   // normaliza como o banco devolveria (sem undefined)

class ErroBanco extends Error { constructor(code, message) { super(message); this.code = code; } }
const raise = (code, msg) => { throw new ErroBanco(code, msg); };
const FORA = (n, op) => raise("22023", `${n}: operação fora da réplica do navegador (${op})`);

export function criarBancoJs(estadoInicial, { relogio = () => new Date(), sorteio = aleatorio } = {}) {
  let S = structuredClone(estadoInicial);
  S.api_log ??= []; S.custodia ??= []; S.invalidacoes ??= []; S.publicacoes ??= []; S.taxa = typeof S.taxa === "object" && S.taxa ? S.taxa : {};
  let proxDecisao = Math.max(0, ...S.decisoes.map((d) => d.id)) + 1;

  // ---------- leitura ----------
  const cfg = (k) => S.cfg[k];
  const eHumano = (p) => (cfg("humanos") ?? []).includes(p);
  const tarefa = (id) => S.tarefas.find((t) => t.id === id) ?? null;
  const eventosDe = (id) => S.eventos.filter((e) => e.tarefa === id).sort((a, b) => a.seq - b.seq);
  const decisao = (id) => S.decisoes.find((d) => d.id === Number(id)) ?? null;
  const emissor = (id) => S.emissores.find((e) => e.id === id) ?? null;
  const conteudoCentral = (t) => structuredClone(S.central[t] ?? { erro: "tarefa inexistente" });
  const h = (t) => sha(t);

  // ---------- pts_hml.* (mesma lógica, mesmas mensagens) ----------
  const transicaoOk = (de, para) => {
    if (["publicada", "rejeitada", "cancelada"].includes(de)) return false;
    if (para === "cancelada") return true;
    if (para === "erro") return ["em_execucao", "executada", "em_teste", "aprovada", "publicacao_autorizada"].includes(de);
    const m = { criada: ["atribuida"], atribuida: ["em_execucao"], em_execucao: ["executada"], executada: ["em_teste"], em_teste: ["aguardando_aprovacao"],
      aguardando_aprovacao: ["aprovada", "rejeitada"], aprovada: ["publicacao_autorizada", "publicada"], publicacao_autorizada: ["publicada"], erro: ["atribuida"] };
    return (m[de] ?? []).includes(para);
  };
  const hashEvento = (ant, t, seq, tipo, dados, por, em) => h((ant ?? "") + "|" + t + "|" + seq + "|" + tipo + "|" + jsonbTexto(dados) + "|" + por + "|" + em);
  const ultimaAprovacao = (t) => [...S.decisoes].filter((d) => d.tarefa === t && d.motivo === "aprovacao" && d.decisao === "aprovada").sort((a, b) => b.id - a.id)[0] ?? null;
  const diferenca = (c, central) => {
    if (central && "erro" in central) return central.erro;
    const ks = ["tarefa", "projeto", "ordem", "repositorio", "ramo", "commit"];
    if (ks.some((k) => (c?.[k] ?? null) !== (central?.[k] ?? null))) return "o código mudou: a entrega atual é " + central.ordem + " (" + String(central.commit).slice(0, 7) + ")";
    if (jsonbTexto(c?.parecer ?? null) !== jsonbTexto(central?.parecer ?? null)) return "o parecer mudou: o atual é " + central?.parecer?.ordem;
    return null;
  };
  const diferencaLida = (c, o) => {
    const t = relogio().getTime(), em = ms(o?.em);
    if (!o || typeof o !== "object" || Array.isArray(o) || !(em >= t - 120000 && em <= t + 60000)) return "sem leitura recente do servidor";
    const n = (x) => x ?? null;
    if (n(o.ponta) !== n(c.commit)) return "o código mudou: o ramo está em " + (o.ponta == null ? "lugar nenhum" : String(o.ponta).slice(0, 7));
    if ("relatorio" in c && (n(o.relatorio_sha256) !== n(c.relatorio?.sha256) || n(o.apresentado_sha256) !== n(c.relatorio?.apresentado_sha256) || n(o.arquivos_sha256) !== n(c.relatorio?.arquivos_sha256))) return "o relatório técnico ou os arquivos alterados mudaram";
    if (!("relatorio" in c) && (n(o.sha256) !== n(c.previa?.sha256) || n(o.anterior_sha256) !== n(c.previa?.anterior_sha256))) return "a prévia mudou";
    if (n(o.parecer_sha256) !== n(c.parecer?.sha256)) return "o arquivo do parecer mudou";
    return null;
  };
  const mesmoConteudo = (ap, c) => {
    const a = JSON.parse(ap.conteudo);
    if (jsonbTexto(a.previa ?? null) !== jsonbTexto(c.previa ?? null) || (ap.demanda ?? null) !== (c.demanda ?? null)) return "a prévia não é a aprovada";
    if (jsonbTexto(a.relatorio ?? null) !== jsonbTexto(c.relatorio ?? null)) return "o relatório técnico não é o aprovado";
    return null;
  };
  const vigencia = (id) => {
    const d = decisao(id);
    if (!d || d.motivo !== "aprovacao" || d.decisao !== "aprovada") return "não há aprovação do Renato";
    const inv = S.invalidacoes.find((x) => x.decisao === d.id); if (inv) return inv.motivo;
    if (d.conteudo == null) return "aprovação antiga, sem conteúdo registrado";
    const evs = eventosDe(d.tarefa), seqDec = Math.max(...evs.filter((x) => String(x.dados?.decisao) === String(d.id)).map((x) => x.seq));
    if (evs.some((v) => v.tipo === "teste" && ["reprovado", "parcial"].includes(v.dados?.resultado) && v.seq > seqDec)) return "houve teste reprovado depois da aprovação";
    return diferenca(JSON.parse(d.conteudo), conteudoCentral(d.tarefa));
  };
  const ajustePedido = (t, commit) => S.apresentacoes.some((a) => a.tarefa === t && a.uso === "ajuste" && JSON.parse(a.conteudo).commit === commit) ? "você pediu ajuste nesta versão: aguarde a nova entrega" : null;
  const publicacao = (t) => {
    const tt = tarefa(t); if (!tt) return null;
    const ap = ultimaAprovacao(t), m = vigencia(ap?.id);
    const au = [...S.decisoes].filter((d) => d.tarefa === t && d.motivo === "publicacao" && d.decisao === "publicacao_autorizada" && d.id > (ap?.id ?? Infinity)).sort((a, b) => b.id - a.id)[0];
    const pb = S.publicacoes.find((p) => p.tarefa === t);
    const ok = ["aprovada", "publicacao_autorizada"].includes(tt.estado);
    return { estado: tt.estado === "publicada" ? (pb ? "publicada" : "autorizada_antes_da_separacao") : ok && m == null ? tt.estado : ok ? "invalidada" : "nao_aprovada",
      aprovada_em: ["aprovada", "publicacao_autorizada", "publicada"].includes(tt.estado) ? ap?.decidido_em ?? null : null,
      autorizada_em: ["publicacao_autorizada", "publicada"].includes(tt.estado) ? au?.decidido_em ?? null : null,
      publicada_em: pb?.em ?? null, main: pb?.main ?? null, motivo_invalida: ok ? m : null };
  };

  // gravação de evento: a cadeia de hash e os gatilhos do banco (d4_decisao_exige_conteudo, evento_coerente, tarefa_protegida)
  async function gravar(t, tipo, dados, por, em) {
    const tt = tarefa(t), evs = eventosDe(t), ant = evs.at(-1)?.sha256 ?? null, seq = tt.seq + 1;
    const ev = { tarefa: t, seq, tipo, dados: jsonb(dados), por, emissor: em, gravado_em: tsz(relogio()), sha256_anterior: ant, sha256: await hashEvento(ant, t, seq, tipo, dados, por, em) };
    await gatilhoD4(ev); await gatilhoCoerente(ev);
    S.eventos.push(ev); tt.seq = seq;
    return seq;
  }
  async function gatilhoD4(ev) {   // pts_hml.d4_decisao_exige_conteudo
    if (ev.tipo !== "estado") return;
    const para = ev.dados.estado, de = tarefa(ev.tarefa).estado;
    if (para === "erro" && ["aprovada", "publicacao_autorizada"].includes(de)) {
      const ap = ultimaAprovacao(ev.tarefa);
      if (ev.por !== "orquestrador" || !S.invalidacoes.some((x) => x.decisao === ap?.id)) raise("42501", "D4 (CA-1): tarefa aprovada só volta ao ciclo por aprovação invalidada");
      return;
    }
    if (para === "publicada") {
      if (ev.por !== "orquestrador" || de !== "publicacao_autorizada" || "decisao" in ev.dados || !S.publicacoes.some((p) => p.tarefa === ev.tarefa && jsonbTexto(p.prova) === jsonbTexto(ev.dados.publicacao)))
        raise("42501", 'D4: "publicada" só por publicação comprovada pelo servidor, depois de autorizada');
      return;
    }
    if (!["aprovada", "publicacao_autorizada"].includes(para)) return;
    const did = Number(ev.dados.decisao);
    if (!S.decisoes.some((d) => d.id === did && d.tarefa === ev.tarefa && d.motivo === (para === "aprovada" ? "aprovacao" : "publicacao"))) raise("42501", `D4: a decisão não autoriza "${para}"`);
    const a = S.apresentacoes.find((x) => x.conteudo === ev.dados.ancora?.conteudo && x.decisao === did && x.tarefa === ev.tarefa && x.humano === ev.por && x.uso == null && ms(x.vence_em) > relogio().getTime());
    if (!a) raise("P0001", "D4 (CA-3): decisão sem conteúdo apresentado e conferido; use a tela de decisão do Maestro");
    if (String(ev.dados.motivo ?? "").slice(-82) !== "[conteudo sha256=" + a.sha256 + "]" || (await h(a.conteudo)) !== a.sha256) raise("P0001", "D4 (CA-3): a assinatura não cobre o conteúdo apresentado");
    const c = JSON.parse(a.conteudo);
    let m = diferenca(c, conteudoCentral(ev.tarefa));
    if (m == null && para === "publicacao_autorizada") { const ap = ultimaAprovacao(ev.tarefa); m = vigencia(ap?.id) ?? mesmoConteudo(ap, c); }
    if (m != null) raise("P0001", "D4 (CA-1): " + m);
  }
  async function gatilhoCoerente(ev) {   // pts_hml.evento_coerente (cadeia já montada por gravar)
    const tt = tarefa(ev.tarefa), humano = eHumano(ev.por);
    if (ev.tipo === "estado") {
      const para = ev.dados.estado, prev = eventosDe(ev.tarefa).filter((x) => x.tipo === "estado").at(-1)?.dados.estado ?? null;
      if ((prev == null && para !== "criada") || (prev != null && !transicaoOk(prev, para) && !(prev === "aguardando_aprovacao" && para === "erro" && ev.por === "orquestrador")))
        raise("42501", `PTS (E-N10): transição ${prev ?? "—"} → ${para ?? "?"} não existe`);
      if (["em_execucao", "executada"].includes(para) && ev.por !== tt.executor) raise("42501", `PTS (E-N10): ${para} só pelo executor`);
      if (["em_teste", "aguardando_aprovacao"].includes(para) && ev.por !== tt.revisor) raise("42501", `PTS (E-N10): ${para} só pelo revisor independente`);
      if (["aprovada", "rejeitada", "publicacao_autorizada", "cancelada"].includes(para) && !humano) raise("42501", `PTS (E-N10): ${para} só por humano`);
    }
    const para = ev.dados.estado;
    if (humano && ((ev.tipo === "estado" && ["aprovada", "rejeitada", "publicada", "publicacao_autorizada", "cancelada"].includes(para)) || "decisao" in ev.dados)) {
      if (ev.emissor !== "solutions-estudio-operador" || !HEX64.test(ev.dados.ancora?.assinatura ?? "")) raise("42501", "PTS (E-N10): evento de humano sem decisão aberta ou sem âncora");
      const d = S.decisoes.find((x) => x.id === Number(ev.dados.decisao) && x.tarefa === ev.tarefa && x.decidido_em == null);
      if (!d) raise("42501", "PTS (E-N10): evento de humano sem decisão aberta ou sem âncora");
      if ((ev.tipo === "estado" && ["aprovada", "rejeitada"].includes(para) && d.motivo !== "aprovacao") || (ev.tipo === "estado" && para === "publicada" && d.motivo !== "publicacao") || (ev.tipo !== "estado" && ["aprovacao", "publicacao"].includes(d.motivo)))
        raise("42501", `PTS (OD 013): a decisão ${d.id} (${d.motivo}) não autoriza este evento`);
      if (ev.tipo === "estado" && para === "publicada" && !S.decisoes.some((a) => a.tarefa === ev.tarefa && a.motivo === "aprovacao" && a.decisao === "aprovada" && a.decidido_em != null))
        raise("42501", "PTS (OD 013): publicação sem aprovação humana encerrada");
      await consumirProva(ev.dados.ancora?.prova, ev.tarefa, ev.seq, d.id, para ?? "nota");
    }
  }
  async function consumirProva(prova, t, seq, dec, uso) {   // pts_hml._consumir_prova
    const a = S.ancora; if (!a) raise("42501", "PTS (OD 013): cadeia de provas não instalada");
    if (!HEX64.test(prova ?? "") || (await h(prova)) !== a.cabeca) raise("42501", "PTS (OD 013): prova de decisão inválida ou já usada");
    S.ancora_usos.push({ epoca: a.epoca, prova, cabeca_anterior: a.cabeca, tarefa: t, seq, decisao: dec, uso });
    a.cabeca = prova; a.usos += 1;
  }
  async function fecharDecisao(d, decisaoTxt, por) {   // update + gatilho d4_decisao_conteudo
    const tx = eventosDe(d.tarefa).filter((e) => String(e.dados?.decisao) === String(d.id) && e.dados?.resultado === decisaoTxt).at(-1)?.dados?.ancora?.conteudo ?? null;
    if (decisaoTxt === "publicada") raise("P0001", "D4: decisão não publica; o resultado é publicacao_autorizada");
    if (tx == null && ["aprovada", "publicacao_autorizada"].includes(decisaoTxt)) raise("P0001", "D4 (CA-2): decisão sem conteúdo");
    const c = tx == null ? null : JSON.parse(tx);
    Object.assign(d, { decidido_em: tsz(relogio()), decisao: decisaoTxt, por, projeto: c?.projeto ?? null, demanda: c?.demanda ?? null, ordem: c?.ordem ?? null,
      repositorio: c?.repositorio ?? null, ramo: c?.ramo ?? null, commit: c?.commit ?? null, previa: c?.previa?.id ?? null, previa_sha256: c?.previa?.sha256 ?? null,
      parecer_ordem: c?.parecer?.ordem ?? null, parecer: c?.parecer?.arquivo ?? null, parecer_sha256: c?.parecer?.sha256 ?? null, conteudo: tx, conteudo_sha256: tx == null ? null : await h(tx),
      relatorio: c?.relatorio?.id ?? null, relatorio_sha256: c?.relatorio?.sha256 ?? null });
    return d;
  }
  const novaDecisao = (t, motivo, detalhe) => { const d = { id: proxDecisao++, tarefa: t, motivo, detalhe, criado_em: tsz(relogio()), decidido_em: null, decisao: null, por: null,
    projeto: null, demanda: null, ordem: null, repositorio: null, ramo: null, commit: null, previa: null, previa_sha256: null, parecer_ordem: null, parecer: null,
    parecer_sha256: null, conteudo_sha256: null, conteudo: null, relatorio: null, relatorio_sha256: null }; S.decisoes.push(d); return d; };

  async function registrarEventoHumano(t, seq, por, ev) {   // pts_hml.registrar_evento, caminho do operador humano
    const e = emissor("solutions-estudio-operador");
    if (!e?.ativo) return { status: 403, erro: "emissor inativo" };
    const tt = tarefa(t);
    if (!tt || !e.projetos.includes(tt.projeto)) return { status: 404, erro: "tarefa não encontrada" };
    if (!eHumano(por)) return { status: 403, erro: "E-N6: " + por + " não está na lista de humanos que decidem" };
    if (ev.ancora == null) return { status: 403, erro: "E-N10: decisão humana só pela rota de decisão do pts-hml (login do Renato + selo externo)" };
    const para = ev.estado;
    if (para == null || !transicaoOk(tt.estado, para)) return { status: 422, erro: tt.estado + " → " + (para ?? "?") + " não existe" };
    if (tt.bloqueio != null && para !== "cancelada") return { status: 423, erro: "tarefa travada: " + tt.bloqueio + " — aguarda a decisão do Renato" };
    if (seq !== tt.seq + 1) return { status: 409, seq: tt.seq, erro: "fora de ordem: o próximo seq é " + (tt.seq + 1) };
    const s = await gravar(t, "estado", { estado: para, obs: ev.obs ?? null, decisao: ev.decisao ?? null, resultado: para, motivo: ev.motivo ?? null, ancora: ev.ancora ?? null }, por, "solutions-estudio-operador");
    tt.estado = para;
    return { status: 201, seq: s, seq_atual: tt.seq, estado: tt.estado };
  }
  async function decidirHml(id, resultado, por, motivo, ancora) {   // pts_hml.decidir(…, p_ancora)
    if (!eHumano(por)) return { status: 403, erro: "E-N6: " + (por ?? "?") + " não está na lista de humanos que decidem" };
    if (!HEX64.test(ancora?.assinatura ?? "")) return { status: 403, erro: "E-N10: decisão sem âncora — só pela rota de decisão do pts-hml com o login do Renato" };
    if (!S.ancora || !HEX64.test(ancora?.prova ?? "") || (await h(ancora.prova)) !== S.ancora.cabeca) return { status: 403, erro: "OD 013: decisão sem prova válida — só a rota de decisão do pts-hml, com o login do Renato, produz a prova" };
    const d = decisao(id);
    if (!d || d.decidido_em != null) return { status: 409, erro: "decisão inexistente ou já tomada" };
    const tt = tarefa(d.tarefa);
    let r;
    if (resultado === "cancelada" || (d.motivo === "aprovacao" && ["aprovada", "rejeitada"].includes(resultado)) || (d.motivo === "publicacao" && resultado === "publicacao_autorizada"))
      r = await registrarEventoHumano(d.tarefa, tt.seq + 1, por, { estado: resultado, obs: motivo, decisao: d.id, motivo, ancora });
    else if (resultado === "liberar_nova_tentativa") FORA("pts_hml.decidir", "liberar_nova_tentativa");
    else return { status: 422, erro: "decisão não cabe neste caso" };
    if (r.status !== 201) raise("P0001", "decisão não aplicada: " + jsonbTexto(r));
    await fecharDecisao(d, resultado, por);
    if (resultado === "aprovada") novaDecisao(d.tarefa, "publicacao", "Aprovada por " + por + " (decisão " + d.id + "). Registrar a publicação ou cancelar.");
    if (["rejeitada", "publicacao_autorizada", "cancelada"].includes(resultado))
      for (const x of S.decisoes) if (x.tarefa === d.tarefa && x.decidido_em == null && x.id !== d.id) await fecharDecisao(x, "cancelada", por);
    return r;
  }
  async function mensagemHumana(t, por, para, texto, assinatura) {   // pts_hml.mensagem_humana
    if (!eHumano(por)) return { status: 403, erro: "só humano que decide envia mensagem pelo painel" };
    if (!HEX64.test(assinatura?.assinatura ?? "")) return { status: 403, erro: "mensagem sem assinatura do pts-hml" };
    if (!String(texto ?? "").trim() || texto.length > 4000) return { status: 422, erro: "texto vazio ou maior que 4000" };
    const tt = tarefa(t);
    if (!tt) return { status: 404, erro: "tarefa não encontrada" };
    if (["publicada", "rejeitada", "cancelada"].includes(tt.estado)) return { status: 409, erro: "tarefa encerrada" };
    if (para == null || ![tt.executor, tt.revisor ?? ""].includes(para)) return { status: 422, erro: "destinatário tem de ser o executor ou o revisor da tarefa" };
    const s = await gravar(t, "nota", { texto, para, canal: "painel", assinatura }, por, "solutions-estudio-operador");
    return { status: 201, seq: s };
  }
  async function invalidar(id, motivo, observado, por) {   // pts_hml.d4_invalidar
    const d = decisao(id), tt = tarefa(d.tarefa);
    if (!["aprovada", "publicacao_autorizada"].includes(tt.estado)) return;
    if (!S.invalidacoes.some((x) => x.decisao === d.id)) S.invalidacoes.push({ decisao: d.id, tarefa: d.tarefa, motivo, observado: observado ?? null, por, em: tsz(relogio()) });
    for (const x of S.decisoes) if (x.tarefa === d.tarefa && x.motivo === "publicacao" && x.decidido_em == null) await fecharDecisao(x, "devolvida_auditoria", "orquestrador");
    await gravar(d.tarefa, "estado", { estado: "erro", obs: "aprovação " + d.id + " invalidada: " + motivo }, "orquestrador", "solutions-estudio"); tt.estado = "erro";
    if (tt.bloqueio == null) { await gravar(d.tarefa, "estado", { estado: "atribuida", obs: "nova versão precisa de teste, parecer e decisão" }, "orquestrador", "solutions-estudio"); tt.estado = "atribuida"; }
  }
  async function cadeia(t) {   // pts_hml.conferir_cadeia
    const tt = tarefa(t); if (!tt) return null;
    const evs = eventosDe(t);
    let ok = true;
    for (let i = 0; i < evs.length; i++) {
      const e = evs[i], ant = i ? evs[i - 1].sha256 : null;
      if ((e.sha256_anterior ?? null) !== ant || e.sha256 !== (await hashEvento(e.sha256_anterior, e.tarefa, e.seq, e.tipo, e.dados, e.por, e.emissor))) ok = false;
    }
    const est = evs.filter((e) => e.tipo === "estado"), mx = evs.length ? Math.max(...evs.map((e) => e.seq)) : 0;
    const hd = evs.filter((e) => eHumano(e.por) && ("decisao" in e.dados || (e.tipo === "estado" && ["aprovada", "rejeitada", "publicada", "cancelada"].includes(e.dados.estado))));
    let trans = true;
    est.forEach((e, i) => { const de = i ? est[i - 1].dados.estado : null, para = e.dados.estado;
      if (!(de == null ? para === "criada" : transicaoOk(de, para) || (de === "aguardando_aprovacao" && para === "erro" && e.por === "orquestrador"))) trans = false; });
    const desde = ms(cfg("ancora_desde")), v5 = ms(cfg("ancora_v5_desde"));
    return { eventos: evs.length, cadeia_ok: ok, seq_continua: mx === evs.length,
      materializado_ok: tt.seq === mx && tt.estado === (est.at(-1)?.dados.estado ?? "criada") && tt.evidencias === evs.filter((e) => e.tipo === "evidencia").length
        && Number(tt.custo_usd) === evs.filter((e) => e.tipo === "custo").reduce((a, e) => a + (Number.isFinite(Number(e.dados?.usd)) && e.dados?.usd !== null && e.dados?.usd !== "" ? Number(e.dados.usd) : 0), 0),
      transicoes_ok: trans,
      humanos_sem_ancora: hd.filter((e) => ms(e.gravado_em) >= desde && !HEX64.test(e.dados?.ancora?.assinatura ?? "")).length,
      decisoes_sem_prova: hd.filter((e) => ms(e.gravado_em) >= v5 && !S.ancora_usos.some((u) => u.tarefa === e.tarefa && u.seq === e.seq && u.prova === e.dados?.ancora?.prova)).length,
      publicada_sem_aprovacao: est.some((e) => e.dados.estado === "publicada") && !S.decisoes.some((a) => a.tarefa === t && a.motivo === "aprovacao" && a.decisao === "aprovada") };
  }

  // ---------- public.pts_api ----------
  const api = {
    inicio: (p) => {   // no navegador não há token de serviço: só o login do Renato (chave anônima por IP, contada por minuto)
      const lim = cfg("taxa_min_anonimo") ?? 60, k = "anon:" + (p.ip ?? "?") + "@" + new Date().toISOString().slice(0, 16);
      const n = (S.taxa[k] = (S.taxa[k] ?? 0) + 1);
      return { emissor: null, n: n > lim ? -n : n, limite: lim };
    },
    chave: () => null,
    log: (p) => { S.api_log.push({ ...p, em: tsz(relogio()) }); return null; },
    humano_por_email: (p) => {
      const e = String(p.email ?? "").toLowerCase();
      const k = Object.entries(cfg("humanos_email") ?? {}).find(([k, v]) => String(v).toLowerCase() === e && eHumano(k));
      return k && S.operadores.some((o) => o.ativo && o.email === e) ? k[0] : null;
    },
    decisao: (p) => { const d = decisao(p.id); return d ? { id: d.id, tarefa: d.tarefa, motivo: d.motivo, aberta: d.decidido_em == null } : null; },
    cadeia: (p) => cadeia(p.tarefa),
    ancora_estado: () => ({ v5_desde: cfg("ancora_v5_desde"), estado: S.ancora ? { epoca: S.ancora.epoca, cabeca: S.ancora.cabeca, n: S.ancora.n, usos: S.ancora.usos, chave: S.ancora.chave } : null }),
    eventos_humanos: (p) => eventosDe(p.tarefa).filter((e) => eHumano(e.por)).map((e) => ({ seq: e.seq, tipo: e.tipo, por: e.por, dados: e.dados, gravado_em: e.gravado_em })),
  };

  // ---------- public.pts_custodia ----------
  const custodia = {
    gravar: (p) => {
      const d = decisao(p.decisao);
      if (!d || d.decidido_em == null) return { status: 409, erro: "decisão não tomada" };
      if ((d.decisao !== p.resultado && !(d.decisao === "publicacao_autorizada" && p.resultado === "publicada")) || d.por !== p.por) return { status: 409, erro: "a assinatura não corresponde à decisão gravada" };
      if (!S.custodia.some((c) => c.decisao === d.id)) S.custodia.push({ decisao: d.id, tarefa: d.tarefa, resultado: p.resultado, por: d.por, motivo: p.motivo ?? "", em: p.em, impressao: p.impressao ?? null, passkey: p.passkey ?? null });
      return { status: 201 };
    },
    cadastro_ultimo: () => ({}),
  };

  // ---------- public.pts_custodia_chave ----------
  const custodiaChave = {
    ler: () => { const u = S.custodia_aceites.at(-1); return u ? { impressao: u.impressao, em: u.em } : {}; },
    aceitar: (p) => {
      const u = S.custodia_aceites.at(-1);
      if (!/^[0-9a-f]{32}$/.test(p.impressao ?? "")) return { status: 422, erro: "impressão inválida" };
      if (u?.impressao === p.impressao) return { status: 200 };
      if (u && (p.anterior ?? "") !== u.impressao) return { status: 409, erro: "a chave nova não aponta para a última chave aceita" };
      S.custodia_aceites.push({ impressao: p.impressao, anterior: u?.impressao ?? null, chave: p.chave ?? {}, em: tsz(relogio()) });
      return { status: 201 };
    },
    historico: () => S.custodia_aceites.map((u) => ({ impressao: u.impressao, anterior: u.anterior, em: u.em })),
  };

  // ---------- public.pts_decisao_d4 ----------
  const d4 = {
    atual: (p) => {
      const d = [...S.decisoes].filter((x) => x.tarefa === p.tarefa && ["aprovacao", "publicacao"].includes(x.motivo) && x.decidido_em == null).sort((a, b) => b.id - a.id)[0];
      const ap = ultimaAprovacao(p.tarefa);
      return { central: conteudoCentral(p.tarefa), decisao: d?.id ?? null, finalidade: d?.motivo ?? null, estado: tarefa(p.tarefa)?.estado ?? null,
        aprovacao: ap ? { decisao: ap.id, conteudo: ap.conteudo == null ? null : JSON.parse(ap.conteudo), motivo_invalida: vigencia(ap.id) } : null };
    },
    apresentar: async (p) => {
      const t = tarefa(p.tarefa), o = p.observado;
      if (!t) return { status: 404, erro: "tarefa inexistente" };
      if (!eHumano(p.humano)) return { status: 403, erro: "só o Renato decide" };
      if (!/^[A-Za-z0-9][A-Za-z0-9._-]{2,79}$/.test(p.demanda ?? "")) return { status: 422, erro: "demanda inválida" };
      let c = conteudoCentral(t.id);
      if ("erro" in c) return { status: 409, erro: c.erro };
      const d = [...S.decisoes].filter((x) => x.tarefa === t.id && ["aprovacao", "publicacao"].includes(x.motivo) && x.decidido_em == null).sort((a, b) => b.id - a.id)[0];
      if (!d) return { status: 409, erro: "não há decisão aberta para esta tarefa (" + t.estado + ")" };
      if (S.decisoes.some((x) => x.conteudo != null && ((x.demanda === p.demanda && x.tarefa !== t.id) || (x.tarefa === t.id && x.demanda !== p.demanda)))) return { status: 409, erro: "a demanda " + p.demanda + " não é a desta tarefa" };
      let pv;
      if (o && "relatorio" in o) {
        pv = { arquivo: o.relatorio ?? null, sha256: o.relatorio_sha256 ?? null, base: o.base ?? null, apresentado_sha256: o.apresentado_sha256 ?? null, arquivos: o.arquivos == null ? null : parseInt(o.arquivos, 10), arquivos_sha256: o.arquivos_sha256 ?? null };
        if ("tela" in o || !HEX64.test(pv.sha256 ?? "") || !HEX64.test(pv.apresentado_sha256 ?? "") || !HEX64.test(pv.arquivos_sha256 ?? "") || !HEX40.test(pv.base ?? "") || !pv.arquivo || !(pv.arquivos >= 1))
          return { status: 422, erro: "relatório técnico incompleto" };
        pv.id = "REL-" + (await h(c.repositorio + " " + c.commit + " " + jsonbTexto(pv))).slice(0, 32);
        c = { ...c, formato: "DECISAO-CONTEUDO-TECNICO/1", relatorio: pv };
      } else {
        pv = { tela: o?.tela ?? null, largura: o?.largura == null ? null : parseInt(o.largura, 10), base: o?.base ?? null, sha256: o?.sha256 ?? null, anterior_sha256: o?.anterior_sha256 ?? null };
        if (!HEX64.test(pv.sha256 ?? "") || !HEX40.test(pv.base ?? "") || !pv.tela || pv.largura == null) return { status: 422, erro: "prévia incompleta" };
        pv.id = "PRV-" + (await h(c.repositorio + " " + c.commit + " " + jsonbTexto(pv))).slice(0, 32);
        c = { ...c, formato: "DECISAO-CONTEUDO/1", previa: pv };
      }
      c = { ...c, finalidade: d.motivo, decisao: d.id, demanda: p.demanda, humano: p.humano };
      let m = diferencaLida(c, o); if (m) return { status: 409, erro: m };
      m = d.motivo === "aprovacao" ? ajustePedido(t.id, c.commit) : null; if (m) return { status: 409, erro: m };
      if (d.motivo === "publicacao") { const ap = ultimaAprovacao(t.id); m = vigencia(ap?.id) ?? mesmoConteudo(ap, c); if (m) return { status: 409, erro: m }; }
      const id = "APR-" + sorteio(16), em = relogio(), vence = new Date(em.getTime() + 600000);
      const tx = jsonbTexto({ ...c, apresentacao: id, emitida_em: tsz(em), vence_em: tsz(vence) }), sh = await h(tx);
      S.apresentacoes.push({ id, decisao: d.id, tarefa: t.id, humano: p.humano, conteudo: tx, sha256: sh, emitida_em: tsz(em), vence_em: tsz(vence), uso: null, uso_em: null, uso_chave: null, uso_texto: null, uso_passkey: null });
      return { status: 201, apresentacao: id, decisao: d.id, finalidade: d.motivo, conteudo: JSON.parse(tx), conteudo_sha256: sh, vence_em: tsz(vence) };
    },
    apresentacao: (p) => {
      const a = S.apresentacoes.find((x) => x.id === p.id);
      if (!a) return { status: 404, erro: "apresentação inexistente" };
      if (a.humano !== (p.humano ?? null)) return { status: 403, erro: "a apresentação é de outra pessoa" };
      if (a.uso != null) {
        if (a.uso_chave === p.chave && a.uso === p.resultado && a.uso_texto === p.texto) return { status: 200, repetida: true, decisao: a.decisao, resultado: a.uso, em: a.uso_em };
        return { status: 409, erro: "esta apresentação já foi usada (" + a.uso + ")" };
      }
      if (ms(a.vence_em) <= relogio().getTime()) return { status: 409, erro: "a apresentação venceu (vale 10 minutos): abra a prévia de novo" };
      return { status: 200, decisao: a.decisao, tarefa: a.tarefa, conteudo: JSON.parse(a.conteudo), conteudo_sha256: a.sha256, executor: tarefa(a.tarefa)?.executor ?? null };
    },
    decidir: async (p) => {
      const res = p.resultado === "publicada" ? "publicacao_autorizada" : p.resultado;
      const r0 = d4.apresentacao({ id: p.apresentacao, humano: p.por, chave: p.chave, resultado: p.resultado, texto: p.texto });
      if (r0.status !== 200 || r0.repetida) return r0;
      const a = S.apresentacoes.find((x) => x.id === p.apresentacao), c = JSON.parse(a.conteudo), t = tarefa(a.tarefa);
      if (!p.chave || !p.passkey || typeof p.passkey !== "object" || Array.isArray(p.passkey)) return { status: 428, erro: "falta a chave do envio ou a assinatura da passkey" };
      if (S.apresentacoes.some((x) => x.uso_chave === p.chave)) return { status: 409, erro: "a chave deste envio já foi usada em outra decisão" };
      const serve = (c.finalidade === "aprovacao" && ["aprovada", "rejeitada", "ajuste"].includes(p.resultado)) || (c.finalidade === "publicacao" && p.resultado === ("relatorio" in c ? "publicacao_autorizada" : "publicada"));
      if (!serve) return { status: 422, erro: 'esta apresentação não serve para "' + (p.resultado ?? "?") + '"' };
      let m = diferencaLida(c, p.observado) ?? diferenca(c, conteudoCentral(a.tarefa));
      if (m == null && p.resultado === "aprovada") m = ajustePedido(a.tarefa, c.commit);
      if (m != null) return { status: 409, erro: m };
      if ((p.motivo ?? null) !== ((p.texto ?? "") + " [conteudo sha256=" + a.sha256 + "]").trimStart()) return { status: 422, erro: "o motivo assinado não traz o conteúdo" };
      let r;
      if (p.resultado === "ajuste") {
        if (!S.decisoes.some((x) => x.id === a.decisao && x.decidido_em == null)) return { status: 409, erro: "decisão já tomada" };
        r = await mensagemHumana(a.tarefa, p.por, t.executor, p.mensagem, p.mensagem_assinatura);
      } else r = await decidirHml(a.decisao, res, p.por, p.motivo, { ...(p.ancora ?? {}), conteudo: a.conteudo, assinado: p.resultado });
      if (r.status !== 201) return r;
      Object.assign(a, { uso: p.resultado, uso_em: tsz(relogio()), uso_chave: p.chave, uso_texto: p.texto ?? "", uso_passkey: p.passkey });
      if (p.resultado !== "ajuste" && custodia.gravar({ decisao: a.decisao, resultado: p.resultado, por: p.por, motivo: p.motivo, em: p.passkey_em, impressao: p.impressao, passkey: p.passkey }).status !== 201)
        raise("P0001", "custódia não gravada");
      return { ...r, decisao: a.decisao, resultado: p.resultado, conteudo_sha256: a.sha256 };
    },
    conferir: async (p) => {
      const t = tarefa(p.tarefa), ap = ultimaAprovacao(t?.id);
      if (!ap) return { status: 404, erro: "não há aprovação nesta tarefa" };
      let m = vigencia(ap.id);
      if (m == null) { m = diferencaLida(JSON.parse(ap.conteudo), p.observado); if (m === "sem leitura recente do servidor") return { status: 503, erro: m }; }
      if (m != null) await invalidar(ap.id, m, p.observado, p.por ?? "central");
      return { status: 200, decisao: ap.id, vigente: m == null, motivo: m, estado: tarefa(t.id).estado, publicacao: publicacao(t.id) };
    },
    publicada: async (p) => {
      const t = tarefa(p.tarefa), o = p.observado;
      if (!t) return { status: 404, erro: "tarefa inexistente" };
      if (S.publicacoes.some((x) => x.tarefa === t.id)) return { status: 200, repetida: true, estado: t.estado, publicacao: publicacao(t.id) };
      if (t.estado !== "publicacao_autorizada") return { status: 409, erro: t.estado === "aprovada" ? "a publicação ainda não foi autorizada" : t.estado === "publicada" ? "registro anterior à separação dos estados" : "não há publicação autorizada (" + t.estado + ")" };
      const ap = ultimaAprovacao(t.id), m = vigencia(ap?.id), c = JSON.parse(ap.conteudo);
      if (m != null) return { status: 409, erro: m };
      const em = ms(o?.em);
      if (!(em >= relogio().getTime() - 120000 && em <= relogio().getTime() + 60000)) return { status: 503, erro: "sem leitura recente do servidor" };
      if (o.no_main !== true || o.commit !== c.commit || o.repositorio !== c.repositorio || !HEX40.test(o.main ?? "")) return { status: 409, erro: "o commit autorizado (" + String(c.commit).slice(0, 7) + ") não está no main: nada foi publicado" };
      if (o.conteudo_igual !== true) return { status: 409, erro: "o main não tem mais o conteúdo aprovado" };
      const d = [...S.decisoes].filter((x) => x.tarefa === t.id && x.motivo === "publicacao" && x.decisao === "publicacao_autorizada").sort((a, b) => b.id - a.id)[0];
      const pv = { repositorio: c.repositorio, commit: c.commit, main: o.main, autorizacao: d?.id ?? null, lido_em: o.em };
      S.publicacoes.push({ tarefa: t.id, decisao: d?.id ?? null, repositorio: c.repositorio, commit: c.commit, main: o.main, prova: jsonb(pv), por: p.por ?? "central", em: tsz(relogio()) });
      await gravar(t.id, "estado", { estado: "publicada", obs: "commit autorizado encontrado no main", publicacao: pv }, "orquestrador", "solutions-estudio");
      t.estado = "publicada";
      return { status: 201, estado: "publicada", publicacao: publicacao(t.id) };
    },
    situacao: (p) => ({
      status: 200, tarefa: p.tarefa ?? null, estado: tarefa(p.tarefa)?.estado ?? null, publicacao: publicacao(p.tarefa),
      decisoes: S.decisoes.filter((x) => x.tarefa === p.tarefa && ["aprovacao", "publicacao"].includes(x.motivo)).sort((a, b) => a.id - b.id).map((x) => {
        const vale = x.motivo === "aprovacao" && x.decisao === "aprovada", v = vale ? vigencia(x.id) : null;
        return { id: x.id, motivo: x.motivo, tipo: x.relatorio != null ? "tecnica" : x.previa != null ? "visual" : null,
          resultado: x.decisao === "publicacao_autorizada" && x.previa != null ? "publicada" : x.decisao, estado: x.decisao, por: x.por, em: x.decidido_em,
          projeto: x.projeto, demanda: x.demanda, ordem: x.ordem, repositorio: x.repositorio, commit: x.commit, previa: x.previa, previa_sha256: x.previa_sha256,
          relatorio: x.relatorio, relatorio_sha256: x.relatorio_sha256, parecer_ordem: x.parecer_ordem, parecer: x.parecer, parecer_sha256: x.parecer_sha256,
          conteudo_sha256: x.conteudo_sha256, vigente: vale ? v == null : null, motivo_invalida: vale ? v : null };
      }),
      ajustes: S.apresentacoes.filter((x) => x.tarefa === p.tarefa && x.uso === "ajuste").sort((a, b) => ms(a.uso_em) - ms(b.uso_em))
        .map((x) => ({ commit: JSON.parse(x.conteudo).commit, texto: x.uso_texto, por: x.humano, em: x.uso_em })),
    }),
  };

  const FUNCOES = { pts_api: api, pts_custodia: custodia, pts_custodia_chave: custodiaChave, pts_decisao_d4: d4 };
  let fila = Promise.resolve();
  /** a mesma assinatura do LAB.rpc do PGlite: (função, op, p) → resultado jsonb; uma chamada por vez, cada uma é uma transação */
  async function rpc(n, op, p) {
    const vez = fila.then(async () => {
      const f = FUNCOES[n]?.[op]; if (!f) FORA(n, op);
      const antes = structuredClone(S), proxAntes = proxDecisao;
      try { return jsonb(await f(p ?? {})); }
      catch (e) { S = antes; proxDecisao = proxAntes; throw e; }
    });
    fila = vez.catch(() => {});
    return vez;
  }
  return { rpc, estado: () => S, conferirSerializacao: () => S.eventos.filter((e) => e.dados_txt != null && jsonbTexto(e.dados) !== e.dados_txt).map((e) => e.tarefa + "#" + e.seq) };
}
