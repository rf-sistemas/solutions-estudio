// Contraprova: cada mutação no núcleo tem de derrubar pelo menos um teste. Uso: node aprovacao-visual/acompanhamento/teste/mutacoes.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
const ARQ = new URL("../acompanhamento-core.js", import.meta.url).pathname, TESTE = new URL("./acompanhamento.test.cjs", import.meta.url).pathname;
const ORIG = readFileSync(ARQ, "utf8");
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
  ['if (canal && canal.ativo === false) motivosInd.push', "if (false) motivosInd.push"],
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
  ['if (estado.chave === "em_atividade" && recente)', 'if (estado.chave === "em_atividade")'],
  ["quadro = { principal, disponivel: disponibilidade.chave === \"disponivel\",", "quadro = { principal, disponivel: disponibilidade.chave !== \"indisponivel\","],
  ['else if (impedimentos.length)\n        principal', 'else if (false)\n        principal'],
];
let mortas = 0, vivas = 0;
const passa = () => { try { execFileSync(process.execPath, ["--test", TESTE], { stdio: "ignore" }); return true; } catch { return false; } };
try {
  M.forEach(([de, para], i) => {
    if (!ORIG.includes(de)) { console.log(`M${i + 1} NÃO APLICOU: ${de}`); vivas++; return; }
    writeFileSync(ARQ, ORIG.replace(de, para));
    if (passa()) { console.log(`M${i + 1} VIVA: ${de}`); vivas++; } else { console.log(`M${i + 1} morta`); mortas++; }
  });
} finally { writeFileSync(ARQ, ORIG); }
console.log(passa() ? "controle sem mutação: passa" : "controle sem mutação FALHOU");
console.log(`mutações: ${mortas} mortas de ${M.length}`); process.exit(vivas ? 1 : 0);
