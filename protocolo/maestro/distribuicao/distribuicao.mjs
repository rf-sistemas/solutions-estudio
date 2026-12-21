// Maestro · distribuição automática de atividades entre os desenvolvedores (D1, 21/12/2026). PROPOSTA, SÓ CÁLCULO.
// Não emite ordem, não aciona ninguém, não lê nem grava banco: recebe um retrato (Registro de Agentes, painel da Central, demandas,
// conclusões) e devolve SUGESTÕES com o motivo de cada escolha. Quem emite continua sendo a Joana (ordem_emitir), dentro da JANELA/2.
// Reaproveita, sem copiar (injetadas em `dep`):
//   avaliarAcionamento  — Registro de Agentes do D7 (registro-agentes/registro-core.mjs): situação, canal, janela, bloqueio
//   classificarFila / conferirDuplicidade — fila da Central do D4 (autonomia-d4/fila/classificar.mjs): em andamento, impedida, duplicidade
//   lerEntrega          — coordenação do D4 (autonomia-d4/coordenacao/proximo-passo.mjs): linha "ENTREGA: repo= ramo= commit="
// Regras (na ordem):
//   1 disponível = no Registro E situação ativa E acionável (canal + janela + não bloqueado) E abaixo do teto de 24 h E sem ordem viva
//     (pendente válida ou em andamento). "Desconhecido" conta como NÃO disponível (falha fechada) e vira aviso à Joana.
//   2 entregas: conclusão com ENTREGA marca a demanda como entregue e abre a auditoria (nunca para quem entregou).
//   3 demandas elegíveis: pendentes, com dependências concluídas e SEM ordem viva para a mesma tarefa+finalidade em ninguém.
//   4 escolha: maior prioridade e mais antiga primeiro; candidato precisa do tipo de ordem no Registro, do papel compatível e da
//     especialidade. Desempate: especialidade principal > menor carga nas últimas 24 h > ordem do apelido. 1 sugestão por agente.
//   5 impedimentos à Joana: agente fora do Registro ou desconhecido, ordem impedida, demanda sem especialista, especialista indisponível.
// Mesma entrada → mesma saída (sem relógio nem aleatoriedade fora de `agora`).

// MAESTRO-DISTRIBUICAO/2 (fase 3, 21/12 tarde) — correções do parecer D3 sobre 31e9626:
//   DS-A1 a conclusão de auditoria é lida (PARECER vinculado do D4, V-3): APROVADO → aprovada pelo auditor; CORRIGIR → correção
//   DS-A2 cada reentrega abre uma NOVA auditoria (<id>-AUD<n>, finalidade auditoria-<n>), nunca reaproveita a anterior
//   DS-A3 independência na cadeia toda: auditor ∉ autores de qualquer rodada; executor da correção ∉ auditores
//   DS-A4 dependência só é liberada por demanda ENCERRADA (decisão do Renato) — ou aprovada pelo auditor, se rt.liberarApos pedir
//   DS-A5 estado entre ciclos: rt.estado → estado (versionado, JSON, conclusões processadas uma vez só — ver estado.mjs)
//   DS-A6 disponibilidade vigente: retrato sem data ou com mais de 10 min, ou janela vencida → ninguém fica livre
//   DS-B1 sessão parada (silêncio do D4) vira impedimento à Joana, sem reatribuir (a reserva continua)
//   DS-B2 dependência inexistente, de si mesma ou circular vira impedimento e trava as demandas envolvidas
//   DS-B3 sem papel no Registro, ou tipo de ordem sem papel definido → não executa nem audita
//   DS-B4 ordem impedida ≠ execução ativa: o agente fica livre para outra demanda, a demanda continua reservada
export const VERSAO = "MAESTRO-DISTRIBUICAO/2";
export const IDADE_MAX_MIN = 10, MAX_RODADAS = 3;   // MAX_RODADAS igual ao do D4 (proximo-passo.mjs)
const PAPEL_DO_TIPO = { executar: ["executor", "infraestrutura"], revisar: ["revisor", "auditor"], auditar: ["auditor", "revisor"] };
const lista = (x) => (Array.isArray(x) ? x : x == null ? [] : [x]);
const ms = (x) => { const t = Date.parse(x ?? ""); return Number.isFinite(t) ? t : NaN; };

/** situação de cada desenvolvedor no retrato */
export function avaliarAgentes(rt, dep, agora) {
  const t = agora.getTime(), fila = dep.classificarFila(rt.painel, agora, { janela: rt.janelaCentral });
  const porId = new Map((rt.registro || []).map((a) => [a.id, a]));
  // DS-A6: só vale retrato com data e recente; janela da Central informada e vencida não deixa ninguém acionável
  const idade = (t - ms(rt.lido_em)) / 60000;
  const vigente = Number.isFinite(idade) && idade >= 0 && idade <= IDADE_MAX_MIN, janelaVencida = !!rt.janelaCentral && !(ms(rt.janelaCentral.fim) > t);
  return (rt.desenvolvedores || []).map((d) => {
    const a = porId.get(d.id), motivos = [], esp = rt.especialidades?.[d.id] || { areas: [] };
    const vivas = fila.itens.filter((i) => i.para === d.id && ["pendente_valida", "em_andamento"].includes(i.categoria));
    const paradas = vivas.filter((i) => i.parada);   // DS-B1
    const impedidas = fila.itens.filter((i) => i.para === d.id && i.categoria === "impedida");
    const em24 = (Array.isArray(rt.painel?.ordens) ? rt.painel.ordens : []).filter((o) => o.para === d.id && t - ms(o.criada_em) < 864e5).length;
    const base = { id: d.id, apelido: d.apelido, areas: esp.areas, carga24h: em24, vivas: vivas.map((i) => ({ codigo: i.codigo, tarefa: i.tarefa, finalidade: i.finalidade, categoria: i.categoria })),
      impedidas: impedidas.map((i) => ({ codigo: i.codigo, tarefa: i.tarefa, motivo: i.motivo })),
      paradas: paradas.map((i) => ({ codigo: i.codigo, tarefa: i.tarefa, sem_fase_desde: i.sem_fase_desde, aviso: i.aviso_parada })) };
    if (!a) return { ...base, estado: "fora_do_registro", motivos: ["não está no Registro de Agentes: sem identidade, alcance e tipos de ordem cadastrados"] };
    base.papel = a.papel; base.tipos = a.ordens?.tipos || [];
    if (a.situacao !== "ativo") return { ...base, estado: "indisponivel", motivos: [`Registro: situação ${a.situacao}`] };
    if (!a.papel) return { ...base, estado: "indisponivel", motivos: ["sem papel definido no Registro: não executa nem audita (DS-B3)"] };
    if (vivas.length) return { ...base, estado: "ocupado", motivos: vivas.map((v) => `trabalhando em ${v.tarefa} (${v.finalidade}, ${v.categoria === "em_andamento" ? "em andamento" : "ordem pendente válida"}${v.parada ? ", SESSÃO PARADA" : ""})`) };
    if (!vigente) return { ...base, estado: "a_confirmar", motivos: [Number.isFinite(idade) ? `retrato lido há ${Math.round(idade)} min (máximo ${IDADE_MAX_MIN}): disponibilidade não vigente` : "retrato sem data de leitura: disponibilidade não vigente"] };
    const ac = dep.avaliarAcionamento(a, { valor: janelaVencida ? false : (rt.janela?.[d.id] ?? "desconhecido") });
    if (ac.acionavel !== true) {
      const m = [...new Set(ac.canais?.flatMap((c) => c.motivos) || ac.motivos || [])];
      return { ...base, estado: ac.acionavel === false ? "indisponivel" : "a_confirmar", motivos: m.length ? m : ["não acionável"] };
    }
    const teto = Number(a.limites?.teto_24h ?? 0);
    if (teto > 0 && em24 >= teto) return { ...base, estado: "indisponivel", motivos: [`teto de ${teto} acionamentos em 24 h atingido (${em24})`] };
    motivos.push(`acionável pelo canal ${ac.canais.find((c) => c.aciona)?.canal}`, `carga 24 h: ${em24}${teto ? "/" + teto : ""}`);
    return { ...base, estado: "livre", motivos };
  });
}

/** chave de uma conclusão já processada (DS-A5: a mesma conclusão nunca é aplicada duas vezes) */
export const chaveConclusao = (c) => c.ordem ? `ordem:${c.ordem}` : `sem-ordem:${c.para}|${c.tarefa}|${c.finalidade}|${String(c.detalhe ?? "").length}|${String(c.detalhe ?? "").slice(0, 200)}`;

/** DS-B2: dependências inexistentes, de si mesma ou circulares (DFS) */
export function validarDependencias(demandas) {
  const ids = new Set(demandas.map((d) => d.id)), dep = new Map(demandas.map((d) => [d.id, lista(d.depende_de)]));
  const invalidas = new Map(), ciclo = new Set(), cor = new Map();
  for (const d of demandas) for (const x of lista(d.depende_de)) {
    if (x === d.id) invalidas.set(d.id, [...(invalidas.get(d.id) || []), `${x} (depende de si mesma)`]);
    else if (!ids.has(x)) invalidas.set(d.id, [...(invalidas.get(d.id) || []), `${x} (não existe)`]);
  }
  const visita = (v, pilha) => {
    cor.set(v, 1); pilha.push(v);
    for (const w of dep.get(v) || []) {
      if (!ids.has(w) || w === v) continue;
      if (cor.get(w) === 1) pilha.slice(pilha.indexOf(w)).forEach((x) => ciclo.add(x));
      else if (!cor.get(w)) visita(w, pilha);
    }
    pilha.pop(); cor.set(v, 2);
  };
  for (const d of demandas) if (!cor.get(d.id)) visita(d.id, []);
  // quem depende (direta ou indiretamente) de demanda inválida ou circular também trava
  const travadas = new Set([...invalidas.keys(), ...ciclo]);
  let mudou = true; while (mudou) { mudou = false; for (const d of demandas) if (!travadas.has(d.id) && lista(d.depende_de).some((x) => travadas.has(x))) { travadas.add(d.id); mudou = true; } }
  return { invalidas, ciclo, travadas };
}

/**
 * uma rodada do Maestro: conclusões → decisões do Renato → elegíveis → sugestões → impedimentos.
 * rt.estado (opcional, DS-A5) é o estado salvo da rodada anterior; rt.demandas traz só demandas NOVAS (ids já no estado são ignorados).
 * rt.conclusoes: [{ ordem, para, tarefa, finalidade, detalhe }] — "ordem" (código) amarra o parecer à ordem (V-3) e evita reprocessar.
 * rt.decisoes:   [{ demanda, referencia, commit, resultado: "aprovar"|"rejeitar", por, em }] — só as do Renato contam.
 */
export function distribuir(rt, dep, agora = new Date()) {
  const agentes = avaliarAgentes(rt, dep, agora), porId = new Map(agentes.map((a) => [a.id, a]));
  const anterior = rt.estado ?? null;
  const demandas = (anterior?.demandas || []).map((x) => JSON.parse(JSON.stringify(x)));
  for (const x of rt.demandas || []) if (!demandas.some((d) => d.id === x.id)) demandas.push({ ...JSON.parse(JSON.stringify(x)), situacao: x.situacao ?? "pendente" });
  const processadas = { ...(anterior?.processadas || {}) }, rodada = (anterior?.rodada ?? 0) + 1;
  const andamento = [], impedimentos = [], apelido = (id) => porId.get(id)?.apelido || id;
  const emDecisao = (dm, motivo, tipo, quem) => { dm.situacao = "em_decisao"; dm.motivo = motivo; andamento.push({ demanda: dm.id, situacao: "em_decisao", por: quem, motivo });
    impedimentos.push({ tipo, quem: quem ? apelido(quem) : "-", demanda: dm.id, motivo: motivo + " — a demanda fica em decisão (não é reatribuída)", para: "joana" }); };
  const abrirAuditoria = (dm, n, ent) => {
    const id = `${dm.id}-AUD${n}`;   // DS-A2: uma auditoria NOVA por entrega/reentrega
    if (demandas.some((x) => x.id === id)) return;
    demandas.push({ id, titulo: `Auditoria ${n} de ${dm.titulo}`, area: "auditoria", tipo: "auditar", prioridade: dm.prioridade, criada_em: agora.toISOString(),
      tarefa: dm.tarefa, finalidade: `auditoria-${n}`, origem: dm.id, rodada: n, commit_auditado: ent.commit, entrega: ent,
      autor_entrega: lista(dm.autores), situacao: "pendente" });
    andamento.push({ demanda: id, situacao: "aberta", motivo: `entrega ${ent.commit.slice(0, 7)} de ${lista(dm.autores).map(apelido).join(", ")} precisa de auditoria independente (rodada ${n})` });
  };
  // 2. conclusões recebidas (cada uma uma vez só)
  for (const c of rt.conclusoes || []) {
    const k = chaveConclusao(c);
    if (processadas[k]) { andamento.push({ conclusao: k, situacao: "ignorada", motivo: `já processada na rodada ${processadas[k]}` }); continue; }
    const dm = demandas.find((x) => x.tarefa === c.tarefa && x.finalidade === c.finalidade && !["encerrada", "concluida"].includes(x.situacao));
    if (!dm) continue;
    processadas[k] = rodada;
    if (dm.tipo === "executar") {
      const conf = dep.conferirConclusao ? dep.conferirConclusao(c.detalhe, dep, { escopo: rt.escopo, ordem: c.ordem, pontas: rt.pontas })
        : ((e) => ({ ok: !!e, entrega: e, erros: e ? [] : ["sem a linha ENTREGA"] }))(dep.lerEntrega(c.detalhe));
      if (!conf.ok) { emDecisao(dm, `conclusão de ${apelido(c.para)} fora do padrão ENTREGA (${conf.erros.join("; ")})`, "conclusao_sem_entrega", c.para); continue; }
      const ent = conf.entrega, origem = dm.origem ? demandas.find((x) => x.id === dm.origem) : dm;
      if (lista(origem.auditores).includes(c.para)) { emDecisao(dm, `${apelido(c.para)} já auditou esta demanda e não pode executar a correção (DS-A3)`, "independencia", c.para); continue; }
      if (dm.origem) { dm.situacao = "concluida"; andamento.push({ demanda: dm.id, situacao: "concluida", por: c.para }); }
      origem.autores = [...new Set([...lista(origem.autores), c.para])];
      origem.entregas = [...lista(origem.entregas), { rodada: lista(origem.entregas).length + 1, ...ent, por: c.para, ordem: c.ordem ?? null }];
      origem.situacao = origem.auditar === false ? "encerrada" : "entregue";
      andamento.push({ demanda: origem.id, situacao: origem.situacao, por: c.para, entrega: `${ent.repo}@${ent.commit.slice(0, 7)} (${ent.ramo})` });
      if (origem.auditar !== false) abrirAuditoria(origem, origem.entregas.length, ent);
      continue;
    }
    if (dm.tipo === "auditar") {   // DS-A1: lê o parecer vinculado do D4 (V-3)
      const p = dep.lerParecerVinculado ? dep.lerParecerVinculado(c.detalhe) : null, origem = dm.origem ? demandas.find((x) => x.id === dm.origem) : null;
      if (lista(dm.autor_entrega).includes(c.para)) { emDecisao(dm, `${apelido(c.para)} auditou a própria entrega (DS-A3)`, "independencia", c.para); continue; }
      if (!p) { emDecisao(dm, "conclusão de auditoria sem PARECER vinculado (PARECER: APROVADO|CORRIGIR ordem= commit= parecer= sha256=)", "parecer_invalido", c.para); continue; }
      if (!c.ordem || p.ordem !== c.ordem) { emDecisao(dm, `parecer cita ${p.ordem}, mas a conclusão é da ordem ${c.ordem ?? "(sem código)"}`, "parecer_sem_vinculo", c.para); continue; }
      if (dm.commit_auditado && p.commit !== dm.commit_auditado) { emDecisao(dm, `parecer sobre ${p.commit.slice(0, 7)}, mas a entrega em auditoria é ${dm.commit_auditado.slice(0, 7)}`, "parecer_divergente", c.para); continue; }
      dm.situacao = "concluida"; dm.parecer = { veredito: p.veredito, ordem: p.ordem, commit: p.commit, por: c.para };
      andamento.push({ demanda: dm.id, situacao: "concluida", por: c.para, parecer: p.veredito });
      if (!origem) { dm.situacao = p.veredito === "APROVADO" ? "encerrada" : "em_decisao"; continue; }   // auditoria avulsa
      origem.auditores = [...new Set([...lista(origem.auditores), c.para])];
      if (p.veredito === "APROVADO") {
        origem.situacao = "aprovada_pelo_auditor"; origem.aprovacao = { ordem: p.ordem, commit: p.commit, por: c.para, auditoria: dm.id, em: c.em ?? agora.toISOString() };
        andamento.push({ demanda: origem.id, situacao: "aprovada_pelo_auditor", motivo: `aprovada por ${apelido(c.para)} em ${p.ordem}; falta a decisão do Renato` });
      } else {
        const n = dm.rodada ?? lista(origem.entregas).length;
        if (n >= MAX_RODADAS) { emDecisao(origem, `limite de ${MAX_RODADAS} rodadas de correção atingido`, "limite_rodadas", c.para); continue; }
        const id = `${origem.id}-COR${n}`;
        if (!demandas.some((x) => x.id === id)) demandas.push({ id, titulo: `Correção ${n} de ${origem.titulo}`, area: origem.area, tipo: "executar", prioridade: origem.prioridade,
          criada_em: agora.toISOString(), tarefa: origem.tarefa, finalidade: `correcao-${n}`, origem: origem.id, autor_preferido: lista(origem.autores).at(-1), situacao: "pendente" });
        origem.situacao = "em_correcao";
        andamento.push({ demanda: origem.id, situacao: "em_correcao", motivo: `${apelido(c.para)} pediu correção em ${p.ordem} (rodada ${n})` }, { demanda: id, situacao: "aberta" });
      }
      continue;
    }
    dm.situacao = "concluida"; andamento.push({ demanda: dm.id, situacao: "concluida", por: c.para });
  }
  // 2b. decisão do Renato sobre a aprovação independente (F-1..F-3 do ciclo)
  for (const d of rt.decisoes || []) {
    const dm = demandas.find((x) => x.id === d.demanda);
    if (!dm || dm.situacao !== "aprovada_pelo_auditor" || d.por !== "renato") continue;
    if (d.referencia !== dm.aprovacao.ordem || d.commit !== dm.aprovacao.commit) { emDecisao(dm, `decisão do Renato não corresponde à aprovação (${dm.aprovacao.ordem} @ ${dm.aprovacao.commit.slice(0, 7)})`, "decisao_divergente", null); continue; }
    const v = dep.verificarDecisao ? dep.verificarDecisao(d, { tarefa: dm.tarefa, referencia: dm.aprovacao.ordem, commit: dm.aprovacao.commit, aprovado_em: dm.aprovacao.em })
      : { ok: false, motivo: "sem verificador de prova da decisão" };   // FS-9 (parecer D3 sobre 63a50e3)
    if (!v.ok) { andamento.push({ demanda: dm.id, situacao: "aprovada_pelo_auditor", motivo: "decisão do Renato sem prova válida: " + v.motivo }); continue; }
    if (d.resultado === "aprovar") { dm.situacao = "encerrada"; dm.encerrada_em = d.em; andamento.push({ demanda: dm.id, situacao: "encerrada", motivo: `aprovada pelo auditor e pelo Renato (${d.em})` }); }
    else emDecisao(dm, `Renato ${d.resultado} em ${d.em}`, "decisao_renato", null);
  }
  // 3. elegíveis
  const fila = dep.classificarFila(rt.painel, agora, { janela: rt.janelaCentral });
  const liberadas = new Set(["encerrada", "concluida", ...(rt.liberarApos === "aprovacao_independente" ? ["aprovada_pelo_auditor"] : [])]);   // DS-A4
  const feitas = new Set(demandas.filter((x) => liberadas.has(x.situacao) && (x.tipo !== "executar" || x.situacao !== "concluida" || x.origem)).map((x) => x.id));
  const dv = validarDependencias(demandas);   // DS-B2
  for (const [id, m] of dv.invalidas) impedimentos.push({ tipo: "dependencia_invalida", demanda: id, motivo: "depende de " + m.join(", "), para: "joana" });
  if (dv.ciclo.size) impedimentos.push({ tipo: "dependencia_circular", demanda: [...dv.ciclo].sort().join(", "), motivo: "dependência circular entre " + [...dv.ciclo].sort().join(" → "), para: "joana" });
  const elegiveis = [], aguardando = [], chaves = new Map();
  for (const dm of demandas) if (!["pendente"].includes(dm.situacao) && !["encerrada"].includes(dm.situacao)) chaves.set(`${dm.tarefa}|${dm.finalidade}`, dm.id);
  for (const dm of demandas.filter((x) => (x.situacao ?? "pendente") === "pendente")) {
    const k = `${dm.tarefa}|${dm.finalidade}`;
    if (chaves.has(k) && chaves.get(k) !== dm.id) { aguardando.push({ demanda: dm.id, motivo: `duplicada de ${chaves.get(k)} (mesma tarefa e finalidade): não gerar outra ordem` }); continue; }
    if (dv.travadas.has(dm.id)) { aguardando.push({ demanda: dm.id, motivo: "dependência inválida ou circular: decisão da Joana" }); continue; }
    const faltam = lista(dm.depende_de).filter((d) => !feitas.has(d));
    if (faltam.length) { aguardando.push({ demanda: dm.id, motivo: "depende de " + faltam.map((x) => `${x} (${demandas.find((d) => d.id === x)?.situacao})`).join(", ") + ": liberação só após aprovação" }); continue; }
    if (!PAPEL_DO_TIPO[dm.tipo]) { impedimentos.push({ tipo: "sem_papel", demanda: dm.id, motivo: `tipo de ordem "${dm.tipo}" sem papel definido: não há quem possa executar (DS-B3)`, para: "joana" }); continue; }
    const vivo = fila.itens.find((i) => i.tarefa === dm.tarefa && i.finalidade === dm.finalidade && ["pendente_valida", "em_andamento", "impedida", "duplicada"].includes(i.categoria));
    if (vivo) { aguardando.push({ demanda: dm.id, motivo: vivo.categoria === "impedida" ? `reservada pela ordem impedida ${vivo.codigo} de ${apelido(vivo.para)}: retomar, cancelar ou decidir (não duplicar)` : `já há ordem viva ${vivo.codigo} (${vivo.categoria}) para ${apelido(vivo.para)}: não duplicar` }); continue; }
    chaves.set(k, dm.id); elegiveis.push(dm);
  }
  elegiveis.sort((a, b) => (b.prioridade ?? 0) - (a.prioridade ?? 0) || ms(a.criada_em) - ms(b.criada_em) || String(a.id).localeCompare(String(b.id)));
  // 4. escolha
  const usados = new Set(), sugestoes = [];
  for (const dm of elegiveis) {
    const origem = dm.origem ? demandas.find((x) => x.id === dm.origem) : null;
    const autores = lista(dm.autor_entrega), auditores = lista(origem?.auditores);
    const avaliados = agentes.map((a) => {
      const falta = [];
      if (!(a.areas || []).includes(dm.area)) falta.push("sem a especialidade " + dm.area);
      if (!a.tipos || !a.tipos.includes(dm.tipo)) falta.push(`tipo ${dm.tipo} fora do Registro`);
      if (!a.papel) falta.push("sem papel definido no Registro");   // DS-B3
      else if (!PAPEL_DO_TIPO[dm.tipo].includes(a.papel)) falta.push(`papel ${a.papel} não ${dm.tipo === "executar" ? "executa" : "audita"}`);
      if (autores.includes(a.id)) falta.push("é autor de entrega desta demanda (segregação)");   // DS-A3
      if (dm.tipo === "executar" && auditores.includes(a.id)) falta.push("já auditou esta demanda (segregação)");
      return { a, falta };
    });
    const aptos = avaliados.filter((x) => !x.falta.length);
    const livres = aptos.filter((x) => x.a.estado === "livre" && !usados.has(x.a.id))
      .sort((p, q) => (q.a.id === dm.autor_preferido) - (p.a.id === dm.autor_preferido) || (q.a.areas[0] === dm.area) - (p.a.areas[0] === dm.area) || p.a.carga24h - q.a.carga24h || String(p.a.apelido).localeCompare(String(q.a.apelido)));
    if (livres.length) {
      const e = livres[0].a, nova = { para: e.id, tarefa: dm.tarefa, tipo: dm.tipo, texto: `[finalidade: ${dm.finalidade}] ${dm.titulo}` };   // mesma chave da Central (finalidade no texto)
      const dup = dep.conferirDuplicidade(rt.painel, nova, agora);
      if (dup.duplicaria) { aguardando.push({ demanda: dm.id, motivo: dup.recomendacao }); continue; }
      usados.add(e.id);
      const porque = [`prioridade ${dm.prioridade}`, e.areas[0] === dm.area ? `especialidade principal (${dm.area})` : `especialidade secundária (${dm.area})`,
        `livre (${e.motivos.join("; ")})`, `tipo "${dm.tipo}" permitido no Registro (papel ${e.papel})`];
      if (autores.length) porque.push(`não é autor de entrega desta demanda (${autores.map(apelido).join(", ")})`);
      if (dm.autor_preferido === e.id) porque.push("autor da entrega devolvida (corrige o próprio trabalho)");
      if (dm.commit_auditado) porque.push(`audita a entrega ${dm.commit_auditado.slice(0, 7)} (rodada ${dm.rodada})`);
      const outros = livres.slice(1).map((x) => `${x.a.apelido}: ${x.a.areas[0] === dm.area ? "também principal, " : ""}carga ${x.a.carga24h}`);
      if (outros.length) porque.push("preferido a " + outros.join("; "));
      sugestoes.push({ agente: e.id, apelido: e.apelido, demanda: dm.id, titulo: dm.titulo, tipo: dm.tipo, motivo: porque, ordem_proposta: nova, duplicidade: dup.recomendacao });
      continue;
    }
    const ocupados = aptos.filter((x) => x.a.estado === "ocupado" || usados.has(x.a.id)), fora = aptos.filter((x) => ["indisponivel", "a_confirmar", "fora_do_registro"].includes(x.a.estado));
    if (ocupados.length) { aguardando.push({ demanda: dm.id, motivo: "especialista ocupado: " + ocupados.map((x) => x.a.apelido).join(", ") + " (respeitar o trabalho em andamento)" }); continue; }
    if (fora.length) impedimentos.push({ tipo: "especialista_indisponivel", demanda: dm.id, quem: fora.map((x) => x.a.apelido).join(", "),
      motivo: fora.map((x) => `${x.a.apelido}: ${x.a.motivos.join("; ")}`).join(" | "), para: "joana" });
    else impedimentos.push({ tipo: "sem_especialista", demanda: dm.id, motivo: `nenhum desenvolvedor independente com ${dm.area}, tipo ${dm.tipo} e papel definido no Registro`, para: "joana" });
  }
  // 5. impedimentos dos agentes
  for (const a of agentes) {
    if (a.estado === "fora_do_registro") impedimentos.push({ tipo: "fora_do_registro", quem: a.apelido, motivo: a.motivos[0] + " — cadastrar (D7) e autorizar (Renato) antes de receber ordens", para: "joana" });
    if (a.estado === "a_confirmar") impedimentos.push({ tipo: "acionamento_desconhecido", quem: a.apelido, motivo: a.motivos.join("; "), para: "joana" });
    for (const i of a.impedidas) impedimentos.push({ tipo: "ordem_impedida", quem: a.apelido, ordem: i.codigo, tarefa: i.tarefa, motivo: (i.motivo || "impedida") + " — retomada assinada, nova ordem ou decisão; a demanda continua reservada", para: "joana" });
    for (const p of a.paradas || []) impedimentos.push({ tipo: "sessao_parada", quem: a.apelido, ordem: p.codigo, tarefa: p.tarefa, motivo: `${p.aviso} (sem fase desde ${p.sem_fase_desde}) — conferir a sessão; a ordem continua reservada, sem reatribuir`, para: "joana" });   // DS-B1
  }
  const livresSem = agentes.filter((a) => a.estado === "livre" && !usados.has(a.id)).map((a) => ({ agente: a.id, apelido: a.apelido,
    motivo: "livre, sem demanda elegível nas especialidades " + (a.areas || []).join(", ") }));
  const estado = { versao: "MAESTRO-ESTADO/1", rodada, em: agora.toISOString(), demandas, processadas };
  return { versao: VERSAO, em: agora.toISOString(), rodada, agentes, andamento, sugestoes, aguardando, impedimentos, livres_sem_atividade: livresSem,
    demandas, estado };   // DS-A5: "estado" é o que a próxima rodada recebe em rt.estado (serializável; ver protocolo/maestro/ciclo/estado.mjs)
}
