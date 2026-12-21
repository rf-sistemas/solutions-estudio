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

export const VERSAO = "MAESTRO-DISTRIBUICAO/1";
const PAPEL_DO_TIPO = { executar: ["executor", "infraestrutura"], revisar: ["revisor", "auditor"], auditar: ["auditor", "revisor"] };
const ms = (x) => { const t = Date.parse(x ?? ""); return Number.isFinite(t) ? t : NaN; };

/** situação de cada desenvolvedor no retrato */
export function avaliarAgentes(rt, dep, agora) {
  const t = agora.getTime(), fila = dep.classificarFila(rt.painel, agora, { janela: rt.janelaCentral });
  const porId = new Map((rt.registro || []).map((a) => [a.id, a]));
  return (rt.desenvolvedores || []).map((d) => {
    const a = porId.get(d.id), motivos = [], esp = rt.especialidades?.[d.id] || { areas: [] };
    const vivas = fila.itens.filter((i) => i.para === d.id && ["pendente_valida", "em_andamento"].includes(i.categoria));
    const impedidas = fila.itens.filter((i) => i.para === d.id && i.categoria === "impedida");
    const em24 = (Array.isArray(rt.painel?.ordens) ? rt.painel.ordens : []).filter((o) => o.para === d.id && t - ms(o.criada_em) < 864e5).length;
    const base = { id: d.id, apelido: d.apelido, areas: esp.areas, carga24h: em24, vivas: vivas.map((i) => ({ codigo: i.codigo, tarefa: i.tarefa, finalidade: i.finalidade, categoria: i.categoria })),
      impedidas: impedidas.map((i) => ({ codigo: i.codigo, tarefa: i.tarefa, motivo: i.motivo })) };
    if (!a) return { ...base, estado: "fora_do_registro", motivos: ["não está no Registro de Agentes: sem identidade, alcance e tipos de ordem cadastrados"] };
    base.papel = a.papel; base.tipos = a.ordens?.tipos || [];
    if (a.situacao !== "ativo") return { ...base, estado: "indisponivel", motivos: [`Registro: situação ${a.situacao}`] };
    const ac = dep.avaliarAcionamento(a, { valor: rt.janela?.[d.id] ?? "desconhecido" });
    if (ac.acionavel !== true) {
      const m = [...new Set(ac.canais?.flatMap((c) => c.motivos) || ac.motivos || [])];
      return { ...base, estado: ac.acionavel === false ? "indisponivel" : "a_confirmar", motivos: m.length ? m : ["não acionável"] };
    }
    const teto = Number(a.limites?.teto_24h ?? 0);
    if (teto > 0 && em24 >= teto) return { ...base, estado: "indisponivel", motivos: [`teto de ${teto} acionamentos em 24 h atingido (${em24})`] };
    if (vivas.length) return { ...base, estado: "ocupado", motivos: vivas.map((v) => `trabalhando em ${v.tarefa} (${v.finalidade}, ${v.categoria === "em_andamento" ? "em andamento" : "ordem pendente válida"})`) };
    motivos.push(`acionável pelo canal ${ac.canais.find((c) => c.aciona)?.canal}`, `carga 24 h: ${em24}${teto ? "/" + teto : ""}`);
    return { ...base, estado: "livre", motivos };
  });
}

/** uma rodada do Maestro: entregas → andamento → elegíveis → sugestões → impedimentos */
export function distribuir(rt, dep, agora = new Date()) {
  const agentes = avaliarAgentes(rt, dep, agora), porId = new Map(agentes.map((a) => [a.id, a]));
  const demandas = (rt.demandas || []).map((x) => ({ ...x })), andamento = [], impedimentos = [];
  // 2. entregas recebidas
  for (const c of rt.conclusoes || []) {
    const dm = demandas.find((x) => x.tarefa === c.tarefa && x.finalidade === c.finalidade);
    if (!dm) continue;
    // fase 3: com dep.conferirConclusao (protocolo/maestro/ciclo/entrega.mjs) a linha também é conferida (uma só, escopo, ramo isolado);
    // conclusão de auditoria não leva ENTREGA (o parecer segue o ciclo do D4)
    const conf = dm.tipo !== "executar" ? { ok: true, entrega: null, erros: [] }
      : dep.conferirConclusao ? dep.conferirConclusao(c.detalhe, dep, { escopo: rt.escopo })
      : ((e) => ({ ok: !!e, entrega: e, erros: e ? [] : ["sem a linha ENTREGA"] }))(dep.lerEntrega(c.detalhe));
    const ent = conf.entrega;
    if (!conf.ok) {   // não reatribui por conta própria: a demanda espera a decisão da Joana (aceitar, pedir a linha ENTREGA ou reabrir)
      dm.situacao = "em_decisao"; andamento.push({ demanda: dm.id, situacao: "em_decisao", por: c.para, motivo: "conclusão fora do padrão ENTREGA: " + conf.erros.join("; ") });
      impedimentos.push({ tipo: "conclusao_sem_entrega", quem: c.para, demanda: dm.id, motivo: `conclusão de ${c.para} sem a linha ENTREGA válida (${conf.erros.join("; ")}) — a demanda fica em decisão (não é reatribuída)`, para: "joana" }); continue; }
    if (dm.tipo === "executar") {
      dm.situacao = "entregue"; dm.entrega = ent;
      andamento.push({ demanda: dm.id, situacao: "entregue", por: c.para, entrega: `${ent.repo}@${ent.commit.slice(0, 7)} (${ent.ramo})` });
      const id = dm.id + "-AUD";
      if (dm.auditar !== false && !demandas.some((x) => x.id === id)) {
        demandas.push({ id, titulo: "Auditoria de " + dm.titulo, area: "auditoria", tipo: "auditar", prioridade: dm.prioridade, criada_em: agora.toISOString(),
          tarefa: dm.tarefa, finalidade: "auditoria-1", autor_entrega: c.para, origem: dm.id, situacao: "pendente" });
        andamento.push({ demanda: id, situacao: "aberta", motivo: `entrega de ${porId.get(c.para)?.apelido || c.para} precisa de auditoria independente` });
      }
    } else { dm.situacao = "concluida"; andamento.push({ demanda: dm.id, situacao: "concluida", por: c.para }); }
  }
  // 3. elegíveis
  const fila = dep.classificarFila(rt.painel, agora, { janela: rt.janelaCentral }), feitas = new Set(demandas.filter((x) => ["concluida", "entregue"].includes(x.situacao)).map((x) => x.id));
  const elegiveis = [], aguardando = [], chaves = new Map();
  for (const dm of demandas) if (["entregue", "concluida", "em_decisao"].includes(dm.situacao)) chaves.set(`${dm.tarefa}|${dm.finalidade}`, dm.id);
  for (const dm of demandas.filter((x) => (x.situacao ?? "pendente") === "pendente")) {
    // duplicidade entre DEMANDAS: mesma tarefa + finalidade de outra já entregue, em decisão ou já escolhida nesta rodada
    const k = `${dm.tarefa}|${dm.finalidade}`;
    if (chaves.has(k)) { aguardando.push({ demanda: dm.id, motivo: `duplicada de ${chaves.get(k)} (mesma tarefa e finalidade): não gerar outra ordem` }); continue; }
    const faltam = (dm.depende_de || []).filter((d) => !feitas.has(d));
    if (faltam.length) { aguardando.push({ demanda: dm.id, motivo: "depende de " + faltam.join(", ") }); continue; }
    const vivo = fila.itens.find((i) => i.tarefa === dm.tarefa && i.finalidade === dm.finalidade && ["pendente_valida", "em_andamento", "impedida", "duplicada"].includes(i.categoria));
    if (vivo) { aguardando.push({ demanda: dm.id, motivo: `já há ordem viva ${vivo.codigo} (${vivo.categoria}) para ${vivo.para}: não duplicar` }); continue; }
    chaves.set(k, dm.id); elegiveis.push(dm);
  }
  elegiveis.sort((a, b) => (b.prioridade ?? 0) - (a.prioridade ?? 0) || ms(a.criada_em) - ms(b.criada_em) || String(a.id).localeCompare(String(b.id)));
  // 4. escolha
  const usados = new Set(), sugestoes = [], semCandidato = [];
  for (const dm of elegiveis) {
    const avaliados = agentes.map((a) => {
      const falta = [];
      if (!(a.areas || []).includes(dm.area)) falta.push("sem a especialidade " + dm.area);
      if (a.tipos && !a.tipos.includes(dm.tipo)) falta.push(`tipo ${dm.tipo} fora do Registro`);
      if (a.papel && !(PAPEL_DO_TIPO[dm.tipo] || []).includes(a.papel)) falta.push(`papel ${a.papel} não ${dm.tipo === "executar" ? "executa" : "audita"}`);
      if (dm.autor_entrega && dm.autor_entrega === a.id) falta.push("é o autor da entrega (segregação)");
      return { a, falta };
    });
    const aptos = avaliados.filter((x) => !x.falta.length);
    const livres = aptos.filter((x) => x.a.estado === "livre" && !usados.has(x.a.id))
      .sort((p, q) => (q.a.areas[0] === dm.area) - (p.a.areas[0] === dm.area) || p.a.carga24h - q.a.carga24h || String(p.a.apelido).localeCompare(String(q.a.apelido)));
    if (livres.length) {
      const e = livres[0].a, nova = { para: e.id, tarefa: dm.tarefa, tipo: dm.tipo, texto: `[finalidade: ${dm.finalidade}] ${dm.titulo}` };   // mesma chave da Central (finalidade no texto)
      const dup = dep.conferirDuplicidade(rt.painel, nova, agora);
      if (dup.duplicaria) { aguardando.push({ demanda: dm.id, motivo: dup.recomendacao }); continue; }
      usados.add(e.id);
      const porque = [`prioridade ${dm.prioridade}`, e.areas[0] === dm.area ? `especialidade principal (${dm.area})` : `especialidade secundária (${dm.area})`,
        `livre (${e.motivos.join("; ")})`, `tipo "${dm.tipo}" permitido no Registro (papel ${e.papel})`];
      if (dm.autor_entrega) porque.push(`não é o autor da entrega (${porId.get(dm.autor_entrega)?.apelido || dm.autor_entrega})`);
      const outros = livres.slice(1).map((x) => `${x.a.apelido}: ${x.a.areas[0] === dm.area ? "também principal, " : ""}carga ${x.a.carga24h}`);
      if (outros.length) porque.push("preferido a " + outros.join("; "));
      sugestoes.push({ agente: e.id, apelido: e.apelido, demanda: dm.id, titulo: dm.titulo, tipo: dm.tipo, motivo: porque, ordem_proposta: nova, duplicidade: dup.recomendacao });
      continue;
    }
    const ocupados = aptos.filter((x) => x.a.estado === "ocupado" || usados.has(x.a.id)), fora = aptos.filter((x) => ["indisponivel", "a_confirmar", "fora_do_registro"].includes(x.a.estado));
    if (ocupados.length) { aguardando.push({ demanda: dm.id, motivo: "especialista ocupado: " + ocupados.map((x) => x.a.apelido).join(", ") + " (respeitar o trabalho em andamento)" }); continue; }
    if (fora.length) impedimentos.push({ tipo: "especialista_indisponivel", demanda: dm.id, quem: fora.map((x) => x.a.apelido).join(", "),
      motivo: fora.map((x) => `${x.a.apelido}: ${x.a.motivos.join("; ")}`).join(" | "), para: "joana" });
    else impedimentos.push({ tipo: "sem_especialista", demanda: dm.id, motivo: `nenhum desenvolvedor com ${dm.area} e tipo ${dm.tipo} no Registro`, para: "joana" });
    semCandidato.push(dm.id);
  }
  // 5. impedimentos dos agentes
  for (const a of agentes) {
    if (a.estado === "fora_do_registro") impedimentos.push({ tipo: "fora_do_registro", quem: a.apelido, motivo: a.motivos[0] + " — cadastrar (D7) e autorizar (Renato) antes de receber ordens", para: "joana" });
    if (a.estado === "a_confirmar") impedimentos.push({ tipo: "acionamento_desconhecido", quem: a.apelido, motivo: a.motivos.join("; "), para: "joana" });
    for (const i of a.impedidas) impedimentos.push({ tipo: "ordem_impedida", quem: a.apelido, ordem: i.codigo, demanda: i.tarefa, motivo: (i.motivo || "impedida") + " — retomada assinada, nova ordem ou decisão", para: "joana" });
  }
  const livresSem = agentes.filter((a) => a.estado === "livre" && !usados.has(a.id)).map((a) => ({ agente: a.id, apelido: a.apelido,
    motivo: "livre, sem demanda elegível nas especialidades " + (a.areas || []).join(", ") }));
  return { versao: VERSAO, em: agora.toISOString(), agentes, andamento, sugestoes, aguardando, impedimentos, livres_sem_atividade: livresSem,
    demandas };   // estado atualizado (entregues, em decisão, auditorias abertas): a próxima rodada parte daqui
}
