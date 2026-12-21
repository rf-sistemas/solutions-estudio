// Contraprova: cada mutação no núcleo por demanda tem de derrubar pelo menos um teste.
// Uso: node aprovacao-visual/acompanhamento/por-demanda/teste/mutacoes-demandas.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
const ARQ = new URL("../demandas-acompanhamento.js", import.meta.url).pathname, ORIG = readFileSync(ARQ, "utf8");
const TESTE = new URL("./demandas.test.cjs", import.meta.url).pathname;
const M = [
  ['const AUDITORES = new Set(["D3", "D5"]);', 'const AUDITORES = new Set(["D3"]);'],
  ["const ESQUECIDA_H = 72;", "const ESQUECIDA_H = 24;"],
  ["semRegistroMs > esquecidaH * 3600000", "semRegistroMs > 0"],
  ['semResponsavel: !encerrada && responsavel.tipo === "nenhum"', 'semResponsavel: !encerrada && responsavel.tipo !== "atual"'],
  ["atrasada: !encerrada && atrasos.length > 0", "atrasada: !encerrada"],
  ['if (pz && desde != null && od.estado !== "impedida" && agora - desde > pz * 60000)', "if (desde != null)"],
  ["if (!encerrada && prazoDem != null && agora > prazoDem)", "if (false)"],
  ['if (s.estado === "em_andamento" && Number(s.proximo_sinal_min) > 0', "if (false"],
  ["if (!FINAIS.has(od.estado)) {", "if (true) {"],
  ['const prop = at.filter((a) => a.por && !DE_FORA.has(a.por));', "const prop = at;"],
  ["const donos = execAbertos.length ? execAbertos : abertos;", "const donos = abertos;"],
  ['/(distribui|atribu|respons[áa]vel|encaminh|designad|fica com)/i.test(x.texto)', "true"],
  ['else if (d.status === "aguardando_validacao") responsavel', 'else if (false) responsavel'],
  ["ultAud === ultNaoApta", "true"],
  ["ms(c.em) > ms(ultNaoApta.em)", "true"],
  ["else if (pedido && (!ultAprov || ms(pedido.em) > ms(ultAprov.em)))", "else if (pedido)"],
  ["aprovou: /\\b(aprovou|aprovad[oa]s?|autorizou|autoriza[çc][ãa]o registrada)\\b/i,", "aprovou: /(aprov|autoriz|validad)/i,"],
  ['else if (sinais.semResponsavel && condicao) proxima', "else if (false) proxima"],
  ["const semResposta = !!(ultPedido && (!ultJoana || ms(ultPedido.em) > ms(ultJoana.em)));", "const semResposta = !!ultPedido;"],
  ['if (primeiro && d.status === "registrada") etapa.nota', "if (false) etapa.nota"],
  ["passo: i >= 0 ? i + 1 : null", "passo: i + 1"],
  ['(x.sinais.impedida ? 6 : 0)', "0"],
  ["if (RE.bloqueio.test(x.texto)) deps", "if (false) deps"],
  ['if (s.estado === "impedida" || s.estado === "aguardando")', "if (false)"],
  ["const linhas = r.demandas.filter((d) => !d.encerrada).map(", "const linhas = r.demandas.map("],
  ['if (od.estado === "concluida" && conc) {', "if (conc) {"],
  ['RE.naoApto.test(r.titulo) ? "não apto"', '"apto" === "x" ? "não apto"'],
  ["const ev = (Array.isArray(d.eventos) ? d.eventos : []).filter((x) => ms(x.quando) != null)", "const ev = (Array.isArray(d.eventos) ? d.eventos : [])"],
];
let mortas = 0, vivas = 0;
const passa = () => { try { execFileSync(process.execPath, ["--test", TESTE], { stdio: "ignore" }); return true; } catch { return false; } };
try {
  M.forEach(([de, para], i) => {
    if (!ORIG.includes(de)) { console.log(`D${i + 1} NÃO APLICOU: ${de}`); vivas++; return; }
    writeFileSync(ARQ, ORIG.replace(de, para));
    const p = passa(); writeFileSync(ARQ, ORIG);
    if (p) { console.log(`D${i + 1} VIVA: ${de}`); vivas++; } else { console.log(`D${i + 1} morta`); mortas++; }
  });
} finally { writeFileSync(ARQ, ORIG); }
console.log(passa() ? "controle sem mutação: passa" : "controle sem mutação FALHOU");
console.log(`mutações: ${mortas} mortas de ${M.length}`); process.exit(vivas ? 1 : 0);
