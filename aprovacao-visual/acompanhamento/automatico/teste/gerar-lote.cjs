// Gera o lote que o ciclo mandaria ao banco (fixture fictícia deslocada para agora). Uso: node gerar-lote.cjs [deslocamento-min]
const Ciclo = require("../ciclo.js"), deslocada = require("./deslocar.cjs");
const agora = new Date(Date.now() - Number(process.argv[2] || 0) * 60000).toISOString();
let lote = null;
Ciclo.rodar({ ler: async () => deslocada(agora), cursor: async () => null, registrar: async (l) => { lote = l; return { gravados: l.length, repetidos: 0 }; } }, { agora, origem: "real" })
  .then((r) => { process.stdout.write(JSON.stringify({ lido_em: agora, eventos: lote || [] })); if (r.estado !== "ok") process.exit(3); });
