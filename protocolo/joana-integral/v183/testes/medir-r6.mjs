// r6: mede o contrato de execução nas frases já conhecidas (199 vetos e 194 pedidos legítimos do D3 e do D1). Uso: node testes/medir-r6.mjs [ver]
import { comando, confirmacao, analisar } from "../funcao/intencao.mjs"; import * as F from "./frases-r4.mjs"; import { VETO, ACAO, VETO2, ACAO2, VETO3, ACAO3 } from "./frases-d3.mjs";
const R = ["DEV", "N1", "N2", "N3"], vetos = [...Object.values(VETO).flat(), ...VETO2, ...VETO3, ...R.flatMap((k) => F[k].veto)], legit = [...Object.values(ACAO).flat(), ...ACAO2, ...ACAO3, ...R.flatMap((k) => F[k].acao)];
const C = (t) => "Encaminhe ao D1: " + t, sai = (l) => l.filter(comando), v = sai(vetos.map(C)), nao = legit.map(C).filter((t) => !comando(t));
console.log(`sem comando: vetos que saem ${sai(vetos).length}/${vetos.length}; legítimos que saem sem pergunta ${sai(legit).length}/${legit.length}`);
console.log(`com "Encaminhe ao D1:": vetos que saem ${v.length}/${vetos.length}; legítimos que saem sem pergunta ${legit.length - nao.length}/${legit.length} (perguntam ${nao.filter((t) => analisar(t).veto?.tipo !== "veto" && analisar(t).veto?.tipo !== "revisao").length}, recusados por veto ${nao.filter((t) => ["veto", "revisao"].includes(analisar(t).veto?.tipo)).length})`);
if (process.argv[2]) console.log("VETOS QUE SAEM\n" + v.join("\n") + "\n\nLEGÍTIMOS QUE NÃO SAEM\n" + nao.join("\n"));
