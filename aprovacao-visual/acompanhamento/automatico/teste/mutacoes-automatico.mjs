// Contraprova do automático: cada mutação em mudancas.js / ciclo.js / mcp/acompanhamento.ts tem de derrubar pelo menos um teste.
// Uso: node aprovacao-visual/acompanhamento/automatico/teste/mutacoes-automatico.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
const A = { M: new URL("../mudancas.js", import.meta.url).pathname, C: new URL("../ciclo.js", import.meta.url).pathname, T: new URL("../mcp/acompanhamento.ts", import.meta.url).pathname };
const ORIG = Object.fromEntries(Object.entries(A).map(([k, p]) => [k, readFileSync(p, "utf8")]));
const TESTE = new URL("./automatico.test.mjs", import.meta.url).pathname;
const MUT = [
  ['if (o.origem !== "real") return', "if (false) return", "M"],
  ["if (!(idade <= o.maxLeituraMin * 60000)) return", "if (false) return", "M"],
  ['f.situacao === "falha");', "false);", "M"],
  ["o.cursor ? ms(o.cursor) - o.recuoMin * 60000 : -Infinity", "-Infinity", "M"],
  ["o.cursor ? ms(o.cursor) - o.recuoMin * 60000 : -Infinity", "o.cursor ? ms(o.cursor) : -Infinity", "M"],
  ["Math.max(agora - o.janelaMin * 60000,", "Math.max(-Infinity,", "M"],
  ['alertar: e.tipo === "conclusao", geraOrdem: false', "alertar: true, geraOrdem: false", "M"],
  ["if (t > agora + o.futuroMin * 60000)", "if (false)", "M"],
  ["if (t <= desde) { res.historico.push", "if (false) { res.historico.push", "M"],
  ["o.validadeDisponivelMin * 60000", "o.validadeDisponivelMin * 3600000", "M"],
  ['if (m.situacao.chave === "impedido" && m.motivo)', "if (m.motivo)", "M"],
  // (guardas "disponivel"/"trabalhando" em evidencias() são equivalentes com o núcleo atual — provaEm e atual só existem nessas situações — e ficam fora)
  ["a[d.apelido] && a[d.apelido] !== d.monitor.situacao.chave", "a[d.apelido]", "M"],
  ['if (r.estado !== "ok") return', "if (false) return", "C"],
  ["if (portas.salvarCursor && r.cursor) await", "if (false) await", "C"],
  ["recuoMin: 0,", "", "T"],
];
let mortas = 0, vivas = 0;
const passa = () => { try { execFileSync(process.execPath, ["--test", TESTE], { stdio: "ignore" }); return true; } catch { return false; } };
try {
  MUT.forEach(([de, para, k], i) => {
    if (!ORIG[k].includes(de)) { console.log(`A${i + 1} NÃO APLICOU: ${de}`); vivas++; return; }
    writeFileSync(A[k], ORIG[k].replace(de, para));
    const p = passa(); writeFileSync(A[k], ORIG[k]);
    if (p) { console.log(`A${i + 1} VIVA: ${de}`); vivas++; } else { console.log(`A${i + 1} morta`); mortas++; }
  });
} finally { for (const k in A) writeFileSync(A[k], ORIG[k]); }
console.log(passa() ? "controle sem mutação: passa" : "controle sem mutação FALHOU");
console.log(`mutações: ${mortas} mortas de ${MUT.length}`); process.exit(vivas ? 1 : 0);
