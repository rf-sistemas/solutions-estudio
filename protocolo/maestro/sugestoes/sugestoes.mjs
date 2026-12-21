// Maestro · maestro_sugestoes, fase 2 (D1, 21/12/2026). SÓ LEITURA: lê o retrato real da Central e devolve, por desenvolvedor,
// o estado, o porquê de cada fato (com a fonte), os impedimentos e as próximas ações. Não emite, não aciona, não grava.
// Reaproveita, injetadas em `dep` (sem cópia):
//   avaliarAcionamento                 Registro de Agentes do D7 (registro-agentes/registro-core.mjs @ da249c4)
//   classificarFila, conferirDuplicidade  fila da Central do D4 (autonomia-d4/fila/classificar.mjs)
//   lerEntrega                         coordenação do D4 (autonomia-d4/coordenacao/proximo-passo.mjs)
//   distribuir                         fase 1 (protocolo/maestro/distribuicao/distribuicao.mjs @ 31e9626)
//
// Seis estados, nesta precedência (o primeiro que vale ganha; os demais fatos continuam em `sinais`):
//   sem_cadastro        não está no Registro de Agentes NEM tem canal na Central (as duas fontes lidas)
//   trabalhando         tem ordem em andamento na fila do D4 (acionada, recebida ou em execução)
//   aguardando_decisao  tem ordem impedida (principal da chave) ou decisão pendente do Renato numa tarefa que executa
//   canal_inativo       canal da Central desligado ou ausente, agente bloqueado ou fora de "ativo" no Registro,
//                       Registro diz que não aciona, ou a Central diz que não pode acionar agora (sem janela, teto, intervalo)
//   situacao_desconhecida  falta fonte, fonte velha, Registro "desconhecido" ou cadastro só numa das duas fontes
//   disponivel          SÓ com prova positiva de todas as fontes: Registro ativo e acionável, canal da Central ligado,
//                       saldo da Central "pode" (janela aberta que lista o agente), fontes lidas há pouco, e nada vivo na fila.
// Regra-mãe: ausência de atividade registrada NUNCA torna um agente disponível. Sem prova positiva, o estado é outro.

export const VERSAO = "MAESTRO-SUGESTOES/1";
export const ESTADOS = {
  disponivel: "Disponível para acionamento", trabalhando: "Trabalhando", aguardando_decisao: "Aguardando decisão",
  canal_inativo: "Canal inativo", sem_cadastro: "Sem cadastro", situacao_desconhecida: "Situação desconhecida",
};
export const IDADE_MAX_MIN = 10;   // fonte lida há mais de 10 min não prova disponibilidade
const ABERTAS_PTS = new Set(["atribuida", "em_execucao", "executada", "em_teste", "aguardando_aprovacao", "erro"]);
const ms = (x) => { const t = Date.parse(x ?? ""); return Number.isFinite(t) ? t : NaN; };
const lista = (v) => (Array.isArray(v) ? v : null);

/**
 * @param fontes { painel, janela, tarefas, decisoes, registro, lido_em:{painel,janela,tarefas,decisoes}, demandas?, especialidades, desenvolvedores }
 *        Qualquer fonte null = não foi possível ler (falha fechada: nada que dependa dela vira "disponível").
 */
export function estadoDosAgentes(fontes, dep, agora, opc = {}) {
  const t = agora.getTime(), F = fontes;
  // texto livre do banco (detalhe de impedimento, motivo de bloqueio) só sai com opc.textoLivre; a ferramenta MCP usa projeção fechada (M-1)
  const livre = (x, alt) => (opc.textoLivre ? x : alt);
  const n = (k, um, varios) => `${k} ${k === 1 ? um : varios}`;
  const ok = { painel: !!(F.painel && lista(F.painel.ordens) && lista(F.painel.canais)), janela: !!(F.janela && F.janela.saldos && typeof F.janela.saldos === "object"),
    tarefas: !!lista(F.tarefas), decisoes: !!lista(F.decisoes), registro: !!lista(F.registro) };
  const idade = (k) => { const l = ms(F.lido_em?.[k]); return Number.isFinite(l) ? (t - l) / 60000 : Infinity; };
  const frescas = ["painel", "janela"].every((k) => ok[k] && idade(k) <= IDADE_MAX_MIN);
  const aberta = ok.janela && F.janela.aberta && ms(F.janela.aberta.fim) > t ? F.janela.aberta : null;
  const fila = ok.painel ? dep.classificarFila(F.painel, agora, { janela: aberta, saldos: ok.janela ? F.janela.saldos : undefined }) : null;
  const porId = new Map((ok.registro ? F.registro : []).map((a) => [a.id, a]));
  const tarefaDe = new Map((ok.tarefas ? F.tarefas : []).map((x) => [x.id, x]));

  return (F.desenvolvedores || []).map((d) => {
    const s = [], acoes = [], add = (fonte, fato) => s.push({ fonte, fato }), faz = (quem, acao, porque) => acoes.push({ quem, acao, porque });
    const reg = porId.get(d.id), canal = ok.painel ? F.painel.canais.find((c) => c.agente === d.id) : undefined, saldo = ok.janela ? F.janela.saldos[d.id] : undefined;
    const minhas = fila ? fila.itens.filter((i) => i.para === d.id) : [];
    const cat = (c) => minhas.filter((i) => i.categoria === c);
    const andamento = cat("em_andamento"), impedidas = cat("impedida"), validas = cat("pendente_valida");
    const mortas = minhas.filter((i) => ["vencida", "superada", "duplicada", "sem_validade_legado"].includes(i.categoria));
    const tarefas = ok.tarefas ? F.tarefas.filter((x) => (x.executor === d.id || x.revisor === d.id) && ABERTAS_PTS.has(x.estado)) : [];
    const decisoes = ok.decisoes ? F.decisoes.filter((x) => tarefaDe.get(x.tarefa)?.executor === d.id) : [];
    const desconhecidos = [];
    for (const k of ["painel", "janela", "tarefas", "decisoes", "registro"]) if (!ok[k]) desconhecidos.push(`fonte ${k} não lida`);
    if (ok.painel && ok.janela && !frescas) desconhecidos.push(`leitura da Central com mais de ${IDADE_MAX_MIN} min`);

    // ---- fatos, cada um com a fonte ----
    if (ok.registro) add("registro", reg ? `cadastrado no Registro (situação ${reg.situacao}, papel ${reg.papel})` : "não está no Registro de Agentes");
    let ac = null;
    if (reg) {
      const jv = !ok.janela ? "desconhecido" : !!(aberta && aberta.agentes && d.id in aberta.agentes);
      ac = dep.avaliarAcionamento(reg, { valor: jv });
      const m = [...new Set((ac.canais || []).flatMap((c) => c.motivos || []).concat(ac.motivos || []))];
      add("registro", `acionável pelo Registro: ${ac.acionavel === true ? "sim" : ac.acionavel === false ? "não" : "desconhecido"}${m.length ? " (" + m.join("; ") + ")" : ""}`);
    }
    if (ok.painel) add("central", canal ? `canal ${canal.tipo} ${canal.ativo ? "LIGADO" : "desligado"} na Central; ${canal.acionamentos_24h}/${canal.limite_dia} acionamentos em 24 h` : "sem canal na Central");
    if (saldo) add("central", saldo.pode ? "a Central pode acionar agora" : `a Central não aciona agora: ${saldo.motivo}${saldo.detalhe ? livre(" — " + saldo.detalhe, "") : ""}`);
    if (fila) add("fila", `ordens: ${andamento.length} em andamento, ${n(impedidas.length, "impedida", "impedidas")}, ${n(validas.length, "pendente válida", "pendentes válidas")}, ${mortas.length} sem efeito (vencidas, superadas, duplicadas ou sem validade)`);
    for (const i of andamento) if (i.parada) add("fila", `${i.codigo}: ${i.aviso_parada}`);
    if (ok.tarefas) add("pts", `${n(tarefas.length, "tarefa PTS aberta", "tarefas PTS abertas")} como executor ou revisor`);
    if (ok.decisoes && decisoes.length) add("pts", `${n(decisoes.length, "decisão pendente", "decisões pendentes")} do Renato em tarefas que executa (${[...new Set(decisoes.map((x) => x.motivo))].join(", ")})`);

    // ---- estado (precedência) ----
    const semCadastro = ok.registro && ok.painel && !reg && !canal;
    const soNumaFonte = (ok.registro && ok.painel) && ((!reg && canal) || false);
    const inativo = [];
    if (reg && reg.situacao !== "ativo") inativo.push(`Registro: situação ${reg.situacao}`);
    if (reg && reg.limites?.bloqueado === true && reg.situacao === "ativo") inativo.push("Registro: bloqueado" + (reg.limites.motivo ? " — " + reg.limites.motivo : ""));
    if (ac && ac.acionavel === false) inativo.push("Registro: não acionável");
    if (ok.painel && reg && !canal) inativo.push("sem canal na Central");
    if (canal && canal.ativo === false) inativo.push("canal da Central desligado");
    if (saldo && saldo.bloqueado === true && !(reg?.limites?.bloqueado === true && reg.limites.motivo === saldo.motivo_bloqueio)) inativo.push("Central: bloqueado" + livre(" — " + (saldo.motivo_bloqueio || ""), ""));
    if (saldo && saldo.pode === false && saldo.bloqueado !== true) inativo.push("Central: " + livre(saldo.detalhe || saldo.motivo, saldo.motivo));
    let estado, motivo;
    if (semCadastro) { estado = "sem_cadastro"; motivo = "não está no Registro de Agentes nem tem canal na Central"; }
    else if (andamento.length) { estado = "trabalhando"; motivo = andamento.map((i) => `${i.codigo} (${i.tarefa}, ${i.finalidade}, ${i.estado})`).join("; "); }
    else if (impedidas.length || decisoes.length) {
      estado = "aguardando_decisao";
      motivo = [impedidas.length ? n(impedidas.length, "ordem impedida", "ordens impedidas") : null, decisoes.length ? n(decisoes.length, "decisão pendente", "decisões pendentes") : null].filter(Boolean).join(" e ");
    } else if (inativo.length) { estado = "canal_inativo"; motivo = [...new Set(inativo)].join("; "); }
    else if (soNumaFonte || desconhecidos.length || !reg || ac?.acionavel !== true || !canal || !saldo) {
      estado = "situacao_desconhecida";
      motivo = [...(soNumaFonte ? ["tem canal na Central mas não está no Registro"] : []), ...desconhecidos,
        ...(ac && ac.acionavel !== true ? ["Registro sem confirmação de acionamento"] : []), ...(!saldo && ok.janela ? ["Central sem saldo para o agente"] : [])].join("; ") || "sem prova positiva de disponibilidade";
    } else if (validas.length) { estado = "trabalhando"; motivo = "ordem já destinada a ele, pendente válida, a ser acionada pela Central: " + validas.map((i) => i.codigo).join(", "); }
    else { estado = "disponivel"; motivo = "Registro acionável, canal ligado, Central pode acionar, leitura recente e nada vivo na fila"; }
    // trava final: nunca disponível sem prova positiva de TODAS as fontes (regra-mãe)
    if (estado === "disponivel" && !(reg?.situacao === "ativo" && ac?.acionavel === true && canal?.ativo === true && saldo?.pode === true && frescas && ok.registro && ok.tarefas && ok.decisoes))
      { estado = "situacao_desconhecida"; motivo = "sem prova positiva de disponibilidade"; }

    // ---- próximas ações (quem decide e por quê) ----
    if (estado === "sem_cadastro") {
      faz("d7", "cadastrar no Registro de Agentes (identidade, alcance, papel, tipos de ordem, especialidades)", "sem cadastro o Maestro não sabe o que o agente pode receber");
      faz("renato", "autorizar o cadastro e o canal (passkey)", "ampliação de poder exige autorização verificável");
    }
    for (const i of impedidas.slice(0, 5)) faz("joana", `decidir ${i.codigo}: retomar (ordem reabrir), cancelar ou nova ordem`, livre(i.motivo, "impedimento registrado na ordem (ver central_atividade)"));
    if (impedidas.length > 5) faz("joana", `mais ${impedidas.length - 5} ordens impedidas na fila deste agente`, "ver central_atividade");
    for (const x of decisoes.slice(0, 5)) faz("renato", `decisão #${x.id} (${x.motivo}) na tarefa ${x.tarefa}`, "a Joana só consulta; quem decide é o Renato");
    if (decisoes.length > 5) faz("renato", `mais ${decisoes.length - 5} decisões pendentes nas tarefas deste agente`, "ver pts_decisoes_pendentes");
    if (reg && reg.situacao !== "ativo") faz("renato", `decidir a situação do agente (hoje ${reg.situacao}) com o D7`, "fora de 'ativo' o Registro não deixa acionar");
    if (canal && canal.ativo === false && saldo?.bloqueado !== true && reg?.situacao === "ativo") faz("renato", "decidir se liga o canal na Central para acionamento automático", "canal desligado: a Central não aciona");
    if (ok.painel && reg && !canal) faz("d7", "propor o canal do agente na Central (configuração), para autorização do Renato", "registrado mas sem canal: não há como acionar");
    if (saldo?.bloqueado === true) faz("renato", "manter ou rever o bloqueio da política" + livre(": " + (saldo.motivo_bloqueio || ""), ""), "agente bloqueado na Central: não ligar o canal antes dessa decisão");
    else if (saldo && saldo.pode === false && saldo.motivo === "sem_janela" && (validas.length || estado === "canal_inativo"))
      faz("renato", "abrir janela assinada que liste o agente, quando houver trabalho a acionar", "sem janela a Central não aciona");
    for (const i of validas) faz("joana", `${i.codigo} espera acionamento (${(i.aguarda || []).join("; ") || "acionamento"})`, `vale até ${i.vence_em}`);
    if (mortas.length) faz("joana", `${mortas.length} ordens sem efeito na fila (vencidas, superadas, duplicadas ou sem validade): cancelar ou deixar no histórico`, "não contam como trabalho; só poluem o painel");
    for (const i of andamento.filter((x) => x.parada)) faz("joana", `conferir a sessão de ${i.codigo}`, i.aviso_parada);
    if (estado === "situacao_desconhecida") faz("joana", "não acionar; ler de novo a Central e o Registro", motivo);

    return { dev: d.apelido, id: d.id, estado, rotulo: ESTADOS[estado], motivo, sinais: s, proximas_acoes: acoes,
      pendencias: { em_andamento: andamento.map((i) => i.codigo), impedidas: impedidas.map((i) => i.codigo), pendentes_validas: validas.map((i) => i.codigo),
        sem_efeito: mortas.length, tarefas_abertas: tarefas.map((x) => x.id), decisoes: decisoes.map((x) => x.id) } };
  });
}

/** maestro_sugestoes: estados + sugestões da fase 1 restritas aos DISPONÍVEIS + impedimentos à Joana. Só leitura. */
export function maestroSugestoes(fontes, dep, agora = new Date(), opc = {}) {
  const agentes = estadoDosAgentes(fontes, dep, agora, opc);
  const disp = Object.fromEntries(agentes.map((a) => [a.id, a.estado === "disponivel"]));
  const r = dep.distribuir({ desenvolvedores: fontes.desenvolvedores, especialidades: fontes.especialidades, registro: fontes.registro || [],
    painel: fontes.painel || { ordens: [], canais: [] }, janela: disp, demandas: fontes.demandas || [], conclusoes: fontes.conclusoes || [],
    janelaCentral: fontes.janela?.aberta ?? null, lido_em: fontes.lido_em?.painel, estado: fontes.estado, escopo: fontes.escopo }, dep, agora);   // fase 3: vigência (DS-A6) e estado (DS-A5)
  // só disponível recebe sugestão (dupla trava: a fase 1 já recebeu janela=false para os demais)
  const sugestoes = r.sugestoes.filter((x) => disp[x.agente]);
  const impedimentos = [];
  for (const a of agentes) if (a.estado !== "disponivel" && a.estado !== "trabalhando")
    impedimentos.push({ quem: a.dev, estado: a.estado, motivo: a.motivo, para: a.proximas_acoes.some((x) => x.quem === "renato") ? "joana → renato" : "joana" });
  for (const i of r.impedimentos.filter((x) => ["sem_especialista", "especialista_indisponivel", "conclusao_sem_entrega"].includes(x.tipo))) impedimentos.push({ quem: i.quem ?? "-", tipo: i.tipo, demanda: i.demanda, motivo: i.motivo, para: "joana" });
  const observacoes = [];
  if (fontes.painel && lista(fontes.painel.ordens)) {
    const exec = fontes.painel.ordens.filter((o) => o.estado === "concluida" && o.tipo === "executar");
    const sem = exec.filter((o) => !dep.lerEntrega((o.atividade || []).filter((a) => a.fase === "conclusao").map((a) => a.detalhe || "").join("\n")));
    if (exec.length) observacoes.push(`${sem.length} de ${exec.length} conclusões de "executar" no período sem a linha "ENTREGA: repo= ramo= commit=": a auditoria automática da entrega não dispara para elas`);
  }
  const por = {}; for (const a of agentes) por[a.estado] = (por[a.estado] || 0) + 1;
  return { versao: VERSAO, em: agora.toISOString(), somente_leitura: true, resumo: por, agentes, sugestoes,
    aguardando: r.aguardando, impedimentos, observacoes,
    aviso: "consulta: nada foi emitido, acionado ou alterado. Quem emite é a Joana (ordem_emitir) dentro da janela assinada pelo Renato." };
}
