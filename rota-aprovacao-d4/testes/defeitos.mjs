// D4 · I-2: defeitos plantados numa cópia das funções montadas. Cada um tem de derrubar o teste indicado; se passar, o teste não prova nada.
import { cpSync, readFileSync, writeFileSync } from "node:fs"; import { spawnSync } from "node:child_process";
const { MONTADAS, D4_ROTA_TESTE, B2 } = process.env, F = "/supabase/functions/pts-hml/", I = "index.ts", P = "maestro-pronto.ts", M = "decisao-maestro.ts";
const D = [
  ["RA-01", "um byte a mais fora das linhas do D4", I, "function erroBanco(", "function  erroBanco("],
  ["RA-02", "a rota do D3 deixa de existir", I, "await leituraD3(", "await (async () => null)("],
  ["RA-03", "a rota de decisões antiga muda de resposta", I, '"/pts/v1/ordens"', '"/pts/v1/ordensx"'],
  ["RA-05", "sem o banco, a rota nova responde falha interna", I, "/pts_decisao_d4/.test", "/pts_outra/.test"],
  ["RA-07", "a rota nova não é chamada", I, "await rotaMaestro(", "await (async () => null)("],
  ["RA-07", "a conferência não reconhece a autorização de publicação", I, '"publicada", "publicacao_autorizada", "cancelada"', '"publicada", "cancelada"'],
  ["RA-10", "a prontidão responde sem login", P, 'if ("recusa" in lg)', "if (false)"],
  ["RA-10", "a prontidão esquece o repositório dos pareceres", P, ', "rf-sistemas/solutions-tests"', ""],
  ["RA-10", "a prontidão ignora a credencial", P, "pode_instalar_banco: credencial && passkey", "pode_instalar_banco: passkey"],
  ["RA-10", "a prontidão ignora a passkey", P, "pode_instalar_banco: credencial && passkey, pronto: credencial && passkey &&", "pode_instalar_banco: credencial, pronto: credencial &&"],
  ["RA-06", "diz que o banco está instalado quando não está", P, 'e.code === "PGRST202" ? "não instalado (passo 08)"', 'e.code === "PGRST202" ? "instalado"'],
];
let ruim = 0;
const SO = process.env.SO;   // só os defeitos deste teste
for (const [i, [ra, nome, arq, de, para]] of D.entries()) {
  if (SO && ra !== SO) continue; const d = `${B2}/d${i}`; cpSync(MONTADAS, d, { recursive: true }); let trocas = 0;
  for (const v of ["rota", "completa"]) { const f = `${d}/${v}${F}${arq}`, s = readFileSync(f, "utf8"); if (s.includes(de)) { trocas++; writeFileSync(f, s.replaceAll(de, para)); } }
  if (trocas !== 2) { console.log(`✖ ${ra} ${nome}: o trecho não existe, o defeito não foi plantado`); ruim++; continue; }
  const r = spawnSync("node", ["--import", process.env.D4_ANTES, "--test", "--experimental-strip-types", "--no-warnings", "--test-reporter=spec", `--test-name-pattern=^${ra} `, D4_ROTA_TESTE], { env: { ...process.env, MONTADAS: d, MOLDE: "p19", SUFIXO: "_d" + i }, encoding: "utf8" });
  const pegou = /^ℹ fail 1$/m.test(r.stdout), motivo = (/\n\s+(AssertionError.*|\w*Error.*)\n/.exec(r.stdout.split("failing tests").pop() ?? "") ?? [])[1]; console.log(`${pegou ? "✔" : "✖"} ${ra} pega: ${nome}${pegou ? "" : " · NÃO PEGOU"}  [${(motivo ?? "").slice(0, 110)}]`); if (!pegou) ruim++;
}
console.log(`defeitos plantados: ${D.filter((x) => !SO || x[0] === SO).length}, não pegos: ${ruim}`); process.exit(ruim ? 1 : 0);
