// D8 · defeitos plantados na tela e na porta, um de cada vez, numa cópia temporária: a suíte tem de reprovar cada um. Rodar: MUTACOES=1 bash testes/coordenacao-estudio/rodar.sh
import { readFileSync, writeFileSync, mkdtempSync, cpSync, symlinkSync, readdirSync, mkdirSync, rmSync } from "node:fs"; import { join } from "node:path"; import { tmpdir } from "node:os"; import { spawn } from "node:child_process";
const RAIZ = new URL("../../", import.meta.url).pathname, N = "coordenacao-estudio/nucleo.mjs", C = "coordenacao-estudio/coordenacao.mjs", P = "estudio-integrado/coordenacao/porta-coordenacao.js", d4 = "d4-coordenacao", d8 = "d8-porta";
const M = [
  ["controle, sem defeito: tudo passa", N, "", "", "nucleo", "N-0[2-9]"],
  ["parecer sem assinatura do D3 conta como aprovado", N, "if (aud && o.parecer?.valido !== true)", "if (aud && !o.parecer)", "nucleo", "N-06"],
  ["complemento assinado deixa o texto ilegível", N, "const soma = p.complementos > 0", "const soma = false", "nucleo", "N-09"],
  ["ato em vigor aparece com a proposta suspensa", N, 'p.estado === "autorizada" ? (p.atos', "p.estado ? (p.atos", "nucleo", "N-08"],
  ["Suspender some da faixa", C, 'roda.length === 1 ? bt("suspender"', 'roda.length === 9 ? bt("suspender"', d4, "T-08"],
  ["tentar de novo pede outra assinatura", C, "const r = pendente ?", "const r = false ?", d4, "T-02"],
  ["coordenação desligada ainda oferece assinatura", C, '(a === "recusar" || c.ligado)', "true", d4, "T-10"],
  ["relógio errado fecha a porta para tentar de novo", C, "/relógio|hora do aparelho/i.test", "/nunca/.test", d4, "T-11"],
  ["número do ato some da folha", C, '${dado("Ato", `nº ${esc(proximoAto(p) ?? "não informado")}`, "vale uma vez")}</dl>\n    ${c?.canal', "</dl>\n    ${c?.canal", d4, "T-02"],
  ["o resumo do complemento mostra outros números", C, "montarComplemento(p, lerMais(f)).then", "montarComplemento(p, { ...lerMais(f), ordens: lerMais(f).ordens + 1 }).then", d4, "T-09"],
  ["o aviso da suspensão não aparece", C, 'esc(r.aviso ?? "Nenhuma ordem nova sai.")', '"Nenhuma ordem nova sai."', d4, "T-04"],
  ["o texto da folha vira HTML", C, "Autorizar não abre a janela de trabalho.</p><pre>${esc(p.texto)}</pre>", "Autorizar não abre a janela de trabalho.</p><pre>${p.texto}</pre>", d4, "T-06"],
  ["a porta liga sozinha", P, 'S.dataset.ligado !== "1"', "false", d8, "D-02"],
  ["qualquer pessoa pode decidir na tela", P, "return !!q && PESSOAS.includes(q);", "return true;", d8, "D-03"],
  ["a porta assina outro texto", P, "encode(texto)", 'encode(texto + " ")', d8, "D-01"],
  ["a porta aceita qualquer rota", P, "if (!ROTAS[via].test(caminho))", "if (false)", d8, "D-05"],
  ["a digital deixa de ser exigida", P, 'userVerification: "required"', 'userVerification: "discouraged"', d8, "D-03"],
];
const COPIA = ["coordenacao-estudio", "estudio-integrado", "testes/coordenacao-estudio"];
async function um([nome, arq, de, para, suite, filtro]) {
  const t = mkdtempSync(join(tmpdir(), "mut-")); mkdirSync(join(t, "testes")); for (const x of readdirSync(RAIZ)) if (![".git", "testes", ...COPIA].includes(x)) symlinkSync(join(RAIZ, x), join(t, x)); for (const x of COPIA) cpSync(join(RAIZ, x), join(t, x), { recursive: true });
  if (de) { const s = readFileSync(join(t, arq), "utf8"); if (s.split(de).length !== 2) throw new Error("defeito não encaixa: " + nome); writeFileSync(join(t, arq), s.replace(de, () => para)); }
  const r = await new Promise((ok) => { let s = ""; const { NODE_TEST_CONTEXT, ...env } = process.env, c = spawn("node", ["--test", "--experimental-strip-types", "--no-warnings", "--test-reporter=spec", "--test-force-exit", "--test-timeout=90000", "--test-name-pattern=" + filtro, join(t, "testes/coordenacao-estudio", suite + ".test.mjs")], { env, cwd: process.cwd() }); c.stdout.on("data", (x) => (s += x)); c.stderr.on("data", (x) => (s += x)); c.on("close", (k) => ok({ k, s })); });
  rmSync(t, { recursive: true, force: true }); const m = /Error[^\n]*: ([^\n]{0,110})/.exec(r.s), certo = de ? r.k !== 0 && new RegExp("✖ " + filtro).test(r.s) : r.k === 0; console.log(`${certo ? "✔" : "✖"} ${nome}${de ? (certo ? " → reprovado por " + filtro + (m ? ` (${m[1].trim()})` : "") : " → ESCAPOU de " + filtro) : ""}`); return certo;
}
const so = process.env.SO ? M.filter((m) => m[0].includes(process.env.SO)) : M; let i = 0, bons = 0; await Promise.all(Array.from({ length: 3 }, async () => { while (i < so.length) bons += await um(so[i++]) ? 1 : 0; }));
console.log(`${bons} de ${so.length} como esperado`); process.exit(bons === so.length ? 0 : 1);
