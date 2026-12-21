// Fixture fictícia deslocada para "agora" (para o ensaio do SQL, que compara com now()). Só dados fictícios.
const F = require("../../teste/exemplo-ficticio.js");
module.exports = function deslocada(agoraIso) {
  const delta = Date.parse(agoraIso) - Date.parse(F.agora);
  const re = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;
  const andar = (v) => (typeof v === "string" && re.test(v) ? new Date(Date.parse(v) + delta).toISOString() : Array.isArray(v) ? v.map(andar) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, andar(x)])) : v);
  return andar(JSON.parse(JSON.stringify(F)));
};
