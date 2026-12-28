// A suíte coordenadora do D1 (6064457) INTEIRA, trocando só os simulacros das portas do D4 pela liberação real. uso: node suite-d1.mjs <origem> <destino> <modulo|null>
import fs from "node:fs";
const [, , de, para, modulo] = process.argv; let s = fs.readFileSync(de, "utf8");
const ini = s.indexOf("  // D4: o contrato pedido"), fim = s.indexOf("\n};", ini);
if (ini < 0 || fim < 0) throw new Error("PARAR: a suíte do D1 mudou de forma");
const m = modulo === "null" ? "null" : `'${modulo}'`, P = { d4_contrato: ["select 1", "select 1"],
  d4_projeto_mr: [`select bancada.libera(${m}, '{dev1-claude}', 'desenvolvedor-3', '{sol}')`, "select bancada.revoga()"],
  d4_executor_d3: ["select bancada.troca('{desenvolvedor-3}', 'dev1-claude', null)", "select 1"], d4_vinculo: ["select bancada.troca(null, null, '{teste}')", "select bancada.troca(null, null, '{sol}')"] };
s = s.slice(0, ini) + Object.entries(P).map(([k, v]) => `  ${k}: ${JSON.stringify(v)},`).join("\n") + s.slice(fim);
// duas expectativas mudam POR REGRA (L-2: um só dono da escolha, a liberação), as duas à vista aqui:
const troca = (a, b) => { if (s.split(a).length !== 2) throw new Error("PARAR: não casou: " + a.slice(0, 50)); s = s.replace(a, () => b); };
// E-11: com a liberação dizendo "D3 executa, D1 audita", o plano não pode pôr o D1 para executar
troca(`[r, m] = await caso("D1"); assert.ok(r.missao, JSON.stringify(r)); assert.deepEqual([m.etapas[0].executor, m.etapas[0].auditor], ["dev1-claude", "desenvolvedor-3"]);`, `[r, m] = await caso("D1"); assert.ok(["atribuicao", "recusada"].includes(r.recusa?.codigo), JSON.stringify(r)); assert.equal(m, null);`);
// E-06: enquanto a liberação diz D1, a etapa vai ao D1; quando diz D3, a porta 5 já abre com ela (R-PTS-09 por sistema)
if (modulo !== "null") troca(`["d4_projeto_mr", 3, "3:D4,5:Renato (regra R-PTS-09),6:D4"]`, `["d4_projeto_mr", 1, "6:D4"]`),
  troca(`["d4_executor_d3", 2, "5:Renato (regra R-PTS-09),6:D4"], ["d4_vinculo", 1, "5:Renato (regra R-PTS-09)"]`, `["d4_executor_d3", 1, "6:D4"], ["d4_vinculo", 0, ""]`);
fs.writeFileSync(para, s);
