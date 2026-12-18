// RUNNER-IAP/1 · RN-C (parecer D3 a0a3dac): teto de disparos por MÊS (UTC). Lê a lista de execuções do workflow (API do GitHub, só leitura),
// conta as do mês corrente disparadas por workflow_dispatch, sem contar a execução atual, e PARA antes de gastar minutos se chegou ao teto.
// Uso: node runner/teto.mjs <runs.json> <id da execução atual> <teto>
import fs from "node:fs";
const [arq, atual, tetoTxt] = process.argv.slice(2);
const teto = Number(tetoTxt);
const parar = (m) => { console.log(JSON.stringify({ ok: false, motivo: m })); process.exit(1); };
if (!Number.isInteger(teto) || teto < 1 || teto > 100) parar("teto inválido");
let runs; try { runs = JSON.parse(fs.readFileSync(arq, "utf8")).workflow_runs; } catch { parar("lista de execuções ilegível (falha fechada)"); }
if (!Array.isArray(runs)) parar("lista de execuções sem workflow_runs (falha fechada)");
const agora = new Date(), mes = agora.toISOString().slice(0, 7);
const doMes = runs.filter((r) => String(r.id) !== String(atual) && r.event === "workflow_dispatch" && String(r.created_at || "").slice(0, 7) === mes);
const r = { ok: doMes.length < teto, mes, usados: doMes.length, teto };
console.log(JSON.stringify(r)); process.exit(r.ok ? 0 : 1);
