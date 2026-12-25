// Contraprova: cada mutação no núcleo tem de derrubar pelo menos um teste. Uso: node aprovacao-visual/acompanhamento/teste/mutacoes.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
const ARQ_S = new URL("../sessoes/sessoes-manuais.js", import.meta.url).pathname, ORIG_S = readFileSync(ARQ_S, "utf8");
const ARQ = new URL("../acompanhamento-core.js", import.meta.url).pathname, TESTE = new URL("./acompanhamento.test.cjs", import.meta.url).pathname;
const ORIG = readFileSync(ARQ, "utf8");
const ARQ_J = new URL("../operacional/estado-operacional.js", import.meta.url).pathname, ORIG_J = readFileSync(ARQ_J, "utf8");
const TESTE_O = new URL("../operacional/teste-operacional.cjs", import.meta.url).pathname, TESTE_E = new URL("../operacional/teste-espera.cjs", import.meta.url).pathname;
const M = [
  ['const DE_FORA = new Set(["central", "joana", "renato", "operador"]);', 'const DE_FORA = new Set(["central"]);'],
  ['if (o.estado === "concluida") cont.concluidas++;', 'if (o.estado === "concluida") cont.pendentes++;'],
  ['o && o.tipo !== "controle"', "o"],
  ["pct: base_ > 0 ? Math.round((100 * x.concluidas) / base_) : null", "pct: x.total ? Math.round((100 * x.concluidas) / x.total) : null"],
  ["!tecnicas.has(t.id)", "true"],
  ['classes[d.id] === "teste_tecnico" || d.decisao', "d.decisao"],
  ['s = s.replace(/\\{[\\s\\S]*$/, "[cifra guardada]");', ";"],
  ['.replace(/^central:\\s*/i, "")', ""],
  ["const naoEntregues = canal && canal.ativo === false", "const naoEntregues = false"],
  ['rotulo: "sem ordem aberta"', 'rotulo: "parado"'],
  ['tipo: d > limiarH * 3600000 ? "sem_atualizacao" : "atualizado"', 'tipo: "atualizado"'],
  ["const acimaDoPrazo = !!(tempo.tipo === \"em_atividade\" && prazoMin && tempo.ms > prazoMin * 60000);", "const acimaDoPrazo = false;"],
  ["ultimo = maisNovo(ultimo, { em: ramos[0].em", "ultimo = maisNovo(null, { em: ramos[0].em"],
  ["const batimento = ag && ag.ultimo_batimento ? { em: ag.ultimo_batimento, automatico: true } : null;", "const batimento = null;"],
  ["if (centralMarcouParado) estado.centralParado", "if (false) estado.centralParado"],
  ['(a.status === "concluida") - (b.status === "concluida") ||', "0 ||"],
  ["const m = /^claude\\/d([1-8])-/.exec", "const m = /d([1-8])-/.exec"],
  ["if (TRABALHO.has(at[i].fase) && proprio(at[i])) inicio = at[i]; else if (inicio) break;", "if (TRABALHO.has(at[i].fase) && proprio(at[i])) inicio = at[i];"],
  ['else if (impedimentos.length) estado = { chave: "impedido"', 'else if (false) estado = { chave: "impedido"'],
  ['if (tempo.tipo === "sem_atualizacao" || tempo.tipo === "sem_registro")', "if (false)"],
  ["const i = ETAPAS.indexOf(d.status);", "const i = ETAPAS.indexOf(d.status) + 1;"],
  ['s = s.replace(/\\b[0-9a-f]{32,}\\b/gi, "[…]")', "s = s"],
  ["return s.length > max ? s.slice(0, max - 1).trimEnd() + \"…\" : s;", "return s;"],
  ['const cad = normalizarCadastro(registro.find((r) => r && (r.apelido === base.apelido || base.ids.includes(r.id))));', "const cad = null;"],
  // evolução (visão executiva): comprovada × sem dados × indisponível, Maestro do D1, Registro do D7, progresso comprovado
  ['if (mae.estado === "indisponivel" || mae.estado === "fora_do_registro")', 'if (mae.estado === "indisponivel")'],
  ['else if (mae.estado === "a_confirmar") { aConfirmar = true;', 'else if (mae.estado === "a_confirmar") { aConfirmar = false;'],
  ['if (cad && cad.situacao && cad.situacao !== "ativo" &&', "if (false &&"],
  ['if (!opAg && canal && canal.ativo === false) motivosInd.push', "if (false) motivosInd.push"],
  ['(agora - ms(ultimo.em)) <= limiarH * 3600000 ? { chave: "comprovada"', 'true ? { chave: "comprovada"'],
  ['if (o.estado === "concluida" && c) { concl++;', 'if (o.estado === "concluida") { concl++;'],
  ['if (o.estado === "cancelada" || o.estado === "recusada") continue;', ";"],
  ['else if (disponibilidade.chave === "indisponivel") operacional', "else if (false) operacional"],
  ['else if (evidencia.chave === "comprovada") operacional', "else if (false) operacional"],
  ['String(x.quem || "").split(/\\s*,\\s*/).some((q) => q === base.apelido || ids.includes(q))', "x.quem === base.apelido || ids.includes(x.quem)"],
  ['especialidade: "Comunicação e integração", ref: true', 'especialidade: "Programação", ref: true'],
  ['especialidade: "Integração e validação ponta a ponta", ref: true', 'especialidade: "Integração", ref: true'],
  ['commit=([0-9a-f]{7,40})/i', 'commit=(\\S+)/i'],
  ["const maestroSimulado = !!(maestro && (maestro.simulado || maestro._simulado));", "const maestroSimulado = false;"],
  ['const FM = maestroSimulado ? "Maestro (D1 · simulação)" : "Maestro (D1)";', 'const FM = "Maestro (D1)";'],
  // ajustes Joana 21/12: impedimento vencido só com evidência; cinco situações
  ["if (t && TAREFA_ENCERRADA.has(t.estado)) ev =", "if (t) ev ="],
  ['l.at.some((a) => a.fase === "conclusao" && proprio(a) && ms(a.em) > ms(i.em)));', 'true);'],
  ['if (!ev && i.por === "Central" && TEMPORARIA.test(i._bruto)) {', "if (!ev && TEMPORARIA.test(i._bruto)) {"],
  ["const volta = minhasFases.filter((f) => f.codigo !== i.codigo && ms(f.em) > lib)", "const volta = minhasFases.filter((f) => f.codigo !== i.codigo)"],
  ["if (!m) return ms(em);", "if (!m) return 0;"],
  ["if (ev) impedimentosVencidos.push({ ...i, evidencia: ev }); else impedimentos.push(i);", "impedimentos.push(i);"],
  // ---- monitoramento (21/12): cinco situações, alerta, entrega, atribuição, resumo ----
  ["const recenteAtual = atual && H(atual.ultima) <= limiarH * 3600000;", "const recenteAtual = !!atual;"],
  ["if (recenteAtual) {", "if (recenteAtual || ramos.length) {"],
  ['} else if (impedimentos.length || (ab && ab.estado === "impedida")) {', "} else if (impedimentos.length) {"],
  ['} else if ((ab && ab.estado === "aguardando") || (entregas && entregas.length) || naoEntregues || esperaCentral) {', "} else if (ab && ab.estado === \"aguardando\") {"],
  ["if (semAberto && ultS && ultS.disponivel === true", "if (semAberto && ultS"],
  ["const fMae = maestroSimulado ? null : mae;", "const fMae = mae;"],
  ['else if (semAberto && ag && ag.ativo !== false && ag.situacao === "disponivel" && canal && canal.ativo === true && concluiuRecente && (provaEm = concluiuRecente.em))', 'else if (semAberto && ag && ag.situacao === "disponivel" && (provaEm = (concluiuRecente || {}).em || agora))'],
  ['const semAberto = !ab && !(cont.pendentes || cont.emExecucao || cont.impedidas) && disponibilidade.chave !== "indisponivel";', "const semAberto = true;"],
  ["const limiteMin = atual && atual.sinalMin ? atual.sinalMin : alertaMin;", "const limiteMin = alertaMin;"],
  ["const alerta = atual && semAtu > limiteMin * 60000", "const alerta = atual && semAtu > limiarH * 3600000"],
  ["const alertaMin = Number(E.alertaSemAtualizacaoMin) > 0 ? Number(E.alertaSemAtualizacaoMin) : 60;", "const alertaMin = 60;"],
  ["const ultimaEntrega = entregasReg[0] || (ramos.length", "const ultimaEntrega = (ramos.length"],
  ["for (const { o, l } of lidas) if (!FINAIS.has(o.estado)) {", "for (const { o } of lidas) {"],
  ['for (const s of ses ? ses.sessoes : []) if (s.estado !== "concluida") {', "for (const s of ses ? ses.sessoes : []) {"],
  ["const conflitos = Object.values(atribuicoes).filter((x) => x.desenvolvedores.length > 1);", "const conflitos = Object.values(atribuicoes);"],
  ["candidatas.sort((a, b) => ms(b.ultima) - ms(a.ultima))[0]", "candidatas[0]"],
  ['if (ab && ab.estado === "em_andamento") candidatas.push', "if (ab) candidatas.push"],
  ['regra: "Ausência de commits ou de atualização nunca indica parado nem disponível; disponível só quando uma fonte afirma."', 'regra: ""'],
  // ---- estado_operacional (operacional/) ----
  ["const opFresco = opIdade != null && opIdade <=", "const opFresco = opIdade != null || opIdade <=", "O"],
  ['E.operacional.v === "JOANA-OPERACIONAL/2" &&', "", "O"],
  ["return !!v && v.vencida === true;", "return true;", "O"],
  ["opLista[opLista.length - 1].vencida === true);", "true);", "O"],
  ["(opAg.pode_emitir_agora === true ? motivosOk : motivosInd)", "motivosOk", "O"],
  ["if (!opAg && ag && ag.ativo === false) motivosInd.push", "if (ag && ag.ativo === false) motivosInd.push", "O"],
  ["} else if (bloqueado) {", "} else if (false) {", "O"],
  ["delete i._bruto;", 'if (!ev && vencida({ codigo: i.codigo })) ev = { regra: "V4", texto: "venceu" }; delete i._bruto;', "O"],   // a regra errada não pode voltar
  ['(o.estado === "pendente" || o.estado === "acionada") && !l.proprias.length && !l.espera;', "true;", "O"],
  ["&& !l.proprias.length && !l.espera;", ";", "O"],
  ['(pode === true ? ressalva : "")', '""', "O"],
  ['typeof pode === "boolean" ? pode : null', "opAg.pode_emitir_agora === true", "O"],
  [': venc === false ? {', ": true ? {", "O"],
  ["prazo = cont.pendentes - rec;", "prazo = cont.pendentes;", "O"],
  ["|| naoEntregues || esperaCentral) {", "|| naoEntregues) {", "O"],
  ["if (venceuSemReceber(o, l)) continue;", ";", "O"],
  ["else if (opAg && venceuSemReceber(o, l)) cont.vencidas++;", "", "O"],
  ['else if (opAg && (todosImp.length || cont.vencidas)) estado', "else if (false) estado", "O"],
  // classificação: impedimento de uma finalidade não é geral
  ["} else if (confirmado) {", "} else if (false) {", "O"],
  ["(impedimentos.length && !opAg) ||", "impedimentos.length ||", "O"],
  ["(impedimentos.length && !opAg) ||", "", "O"],
  ['novaOrdem.chave === "pode") && !ab &&', 'novaOrdem.chave === "pode") &&', "O"],
  ["&& !ab && !cont.pendentes &&", "&& !ab &&", "O"],
  ['.filter((i) => i.fatos.acionamento.chave !== "livre")', "", "O"],
  ['opChaves[i.tarefa].includes(i.codigo) : null', "opChaves[i.tarefa].includes(i.codigo) : true", "O"],
  ['opChaves[i.tarefa].includes(i.codigo)', "true", "O"],
  ["impedimentos.length && !(opAg && !(opAg.saldo && opAg.saldo.bloqueado === true))", "impedimentos.length", "O"],
  // junção e contrato e8b99c1
  ["const igual = (id &&", "const igual = null && (id &&", "J"],
  ["&& (!id || !b.id));", ");", "J"],
  ["Math.floor(ms(t) / 1000)", "ms(t)", "J"],
  [".slice(0, 5);", ";", "J"],
  ["if (ate != null && doc.ha_mais !== true) for", "if (ate != null) for", "J"],
  ["fim && fim.vencida === true ? ms(fim.criada_em) : null", "ms(doc.lido_em)", "J"],
  ["fim && fim.vencida === true ? ms(fim.criada_em) : null", "null", "J"],
  ["fim && fim.vencida === true ?", "fim ?", "J"],
  ['a.tipo === "cursor_futuro"', "false", "J"], ['a.tipo === "cursor_futuro"', "true", "J"],
  ["if (doc.ha_mais && pedido && doc.cursor === pedido)", "if (false)", "J"],
  ['else rever.push("a ordem "', 'else [].push("a ordem "', "J"],
  ["if (ids(anterior) !== ids(doc))", "if (false)", "J"],
  ['if (u && u.fase === "conclusao") o.estado = "concluida";', "if (false) ;", "J"],
  ["ordens = lista(base.ordens).map((o) => ({ ...o, atividade: lista(o.atividade).slice() }))", "ordens = lista(base.ordens)", "J"],
  // ---- espera de recebimento, retomada e falta de resposta (P-1 a P-6 do D5) ----
  ['a.fase === "retomada" && a.por !== "central") ini = i;', 'a.fase === "retomada") ini = i;', "E"],
  ['if (a.fase === "retomada" && a.por !== "central") ini = i;', ";", "E"],
  ["falha: iF > iD ? r[iF] : null", "falha: iF >= 0 ? r[iF] : null", "E"],
  ["(venceu || expira == null)) return null;", "true) return null;", "E"],
  ["if (sinalDepois(ms(ultimoEm)) &&", "if (false &&", "E"],
  ["(g.primeiro && g.primeiro.em) ||", "(g.disparo && g.disparo.em) ||", "E"],
  ['g.falha || falhouOp ? "falhou"', 'g.falha ? "falhou"', "E"],
  ['g.falha || falhouOp ? "falhou"', 'falhouOp ? "falhou"', "E"],
  ["const esquecida = retomando ? minUlt >= ESQUECIDA", "const esquecida = retomando ? false", "E"],
  ["min >= prazos.recebida, resumo", "min >= 20, resumo", "E"],
  ["opAg.pode_emitir_agora && !segura : null", "opAg.pode_emitir_agora : null", "E"],
  ['if (segura) motivosInd.push', 'if (false) motivosInd.push', "E"],
  ['if (d.motivo === "agente_parado")', "if (false)", "E"],
  ["return !!l.rod.auto && !l.rod.minhas.length;", "return false;", "E"],
  ["desistiu(o, l) && !deuSinal(ms(l.imp.em))", "desistiu(o, l)", "E"],
  ["ms(espera.ultimoEm) >= ultImp ? espera : null", "false ? espera : null", "E"],
  ["ms(espera.ultimoEm) >= ultImp ? espera : null", "true ? espera : null", "E"],
  ["if (fixas.size > 1)", "if (false)", "E"],
  ["if (rec.length > 1 && !iguais)", "if (rec.length > 1)", "E"],
  ["if (rec.length > 1 && !iguais)", "if (false)", "E"],
  ["if (g.disparo && g.minhas.some((a) => g.r.indexOf(a) < g.iD))", "if (false)", "E"],
  ["vivas.length > 1 &&", "false &&", "E"],
  ["const naFila = opAg ? 0 :", "const naFila = true ? 0 :", "E"],
  ["&& !l.proprias.length && !l.espera;", "&& !l.proprias.length;", "E"],
  // ---- sessões manuais (sessoes/sessoes-manuais.js) ----
  ['const EXIGE_MOTIVO = new Set(["impedimento", "aguardando"]);', "const EXIGE_MOTIVO = new Set();", "S"],
  ['if (vistos.has(chave)) continue;', ";", "S"],
  ['if (s && s.estado === "concluida") { ignorados.push', 'if (false) { ignorados.push', "S"],
  ['s.motivo = e.tipo === "impedimento" || e.tipo === "aguardando" ? e.texto : null;', 'if (e.tipo === "impedimento" || e.tipo === "aguardando") s.motivo = e.texto;', "S"],
  ['if (tipo !== "conclusao") erros.push("disponivel só na conclusão");', ";", "S"],
  ['!(Number.isInteger(sinal) && sinal >= 5 && sinal <= 1440)', "false", "S"],
  ['/^(?:d|dev|desenvolvedor[-\\s]?)?\\s*([1-8])$/i', '/([0-9])/', "S"],
  ['else if (e.tipo === "inicio") { ignorados.push', 'else if (false) { ignorados.push', "S"],
];
let mortas = 0, vivas = 0;
const passa = () => { try { execFileSync(process.execPath, ["--test", TESTE, TESTE_O, TESTE_E], { stdio: "ignore" }); return true; } catch { return false; } };
try {
  const so = process.argv.slice(2).map(Number);   // opcional: só estas (ex.: mutacoes.mjs 58 69)
  M.forEach(([de, para, alvo], i) => {
    if (so.length && !so.includes(i + 1)) return;
    const [arq, orig] = alvo === "S" ? [ARQ_S, ORIG_S] : alvo === "J" ? [ARQ_J, ORIG_J] : [ARQ, ORIG];
    if (!orig.includes(de)) { console.log(`M${i + 1} NÃO APLICOU: ${de}`); vivas++; return; }
    writeFileSync(arq, orig.replace(de, para));
    const p = passa(); writeFileSync(arq, orig);
    if (p) { console.log(`M${i + 1} VIVA: ${de}`); vivas++; } else { console.log(`M${i + 1} morta`); mortas++; }
  });
} finally { writeFileSync(ARQ, ORIG); writeFileSync(ARQ_S, ORIG_S); writeFileSync(ARQ_J, ORIG_J); }
console.log(passa() ? "controle sem mutação: passa" : "controle sem mutação FALHOU");
console.log(`mutações: ${mortas} mortas de ${mortas + vivas}`); process.exit(vivas ? 1 : 0);
