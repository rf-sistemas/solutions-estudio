// node ponte-inicio-d4/comparar.mjs — ANTES medido x DEPOIS PROJETADO, ordem a ordem, com os tempos reais de cada uma (medidas.json).
// Projeção (o caminho novo ainda não rodou no HML):
//   recebida    = hora do 1º pedido real + duração real da ida e volta de "ordens" + 2 s (a gravação extra de "recebida")
//   em execução = recebida + intervalo real entre a resposta das ordens e o pedido seguinte + duração real do envio de "recebida" + 4 s (uma fase a mais e a releitura das ordens, E-1)
import fs from "node:fs"; import path from "node:path";
const { ordens } = JSON.parse(fs.readFileSync(path.join(path.dirname(new URL(import.meta.url).pathname), "evidencias/medidas.json"), "utf8"));
const med = (v) => { const s = [...v].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; }, mmss = (x) => `${Math.floor(Math.round(x) / 60)}min${String(Math.round(x) % 60).padStart(2, "0")}`;
const L = [], fora = [];
for (const o of ordens) {
  const e = o.ponte.slice(o.ponte.findIndex(([t, s]) => t === "pedido")), alterna = e.every(([t], i) => t === (i % 2 ? "resposta" : "pedido"));
  const envio = e.filter(([t, s]) => t === "pedido" && s < o.recebida).at(-1);
  if (!alterna || e.length < 5 || !envio) { fora.push(o.ordem); continue; }
  const rec = e[0][1] + (e[3][1] - e[2][1]) + 2, exe = rec + (e[4][1] - e[3][1]) + (o.recebida - envio[1]) + 4;
  L.push({ ordem: o.ordem, idas: e.filter(([t, s]) => t === "pedido" && s < o.execucao).length, ra: o.recebida, rd: rec, ea: o.execucao, ed: exe });
}
console.log("ordem                  idas  recebida: antes -> projetado   em execução: antes -> projetado");
for (const x of L) console.log(`${x.ordem}  ${String(x.idas).padStart(3)}   ${mmss(x.ra).padStart(8)} -> ${mmss(x.rd).padEnd(8)}          ${mmss(x.ea).padStart(8)} -> ${mmss(x.ed)}`);
const c = (k) => med(L.map((x) => x[k]));
console.log(`\n${L.length} ordens; fora da conta por pedidos sobrepostos: ${fora.join(", ") || "nenhuma"}`);
console.log(`MEDIANA recebida:    antes ${mmss(c("ra"))} -> projetado ${mmss(c("rd"))}`);
console.log(`MEDIANA em execução: antes ${mmss(c("ea"))} -> projetado ${mmss(c("ed"))}`);
console.log(`PIOR recebida:       antes ${mmss(Math.max(...L.map((x) => x.ra)))} -> projetado ${mmss(Math.max(...L.map((x) => x.rd)))}`);
console.log(`Idas e voltas até "em execução": antes ${Math.min(...L.map((x) => x.idas))} a ${Math.max(...L.map((x) => x.idas))} -> 2 (medido no teste PP-01)`);
console.log(`Ordens que ficariam mais lentas: ${L.filter((x) => x.rd >= x.ra || x.ed >= x.ea).length}`);
