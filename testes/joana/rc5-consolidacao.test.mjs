// D1 · Joana RC5 = RC4 (7340534) + U17 da main (ca90787). Confere só os efeitos da consolidação:
// nada da RC4 mudou, a U17 chegou inteira e igual à main, nada além disso entrou, supabase/ intocada e a interpretação de imagens desligada.
// Uso (raiz): node --test testes/joana/rc5-consolidacao.test.mjs     (RC4=, MAIN_U17=, MAIN_ANTES= trocam os commits)
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
const RAIZ = new URL("../../", import.meta.url).pathname;
const git = (...a) => execFileSync("git", ["-C", RAIZ, ...a], { encoding: "utf8", maxBuffer: 64 << 20 }).trim();
const RC4 = process.env.RC4 || "7340534", U17 = process.env.MAIN_U17 || "ca90787", ANTES = process.env.MAIN_ANTES || "4e078b9";
const lista = (s) => (s ? s.split("\n") : []);
const DA_U17 = lista(git("diff", "--name-only", ANTES, U17)).sort();
// documentos, evidências e testes do próprio D1 sobre a candidata (não vão ao ar)
const DO_D1 = (f) => f.startsWith("protocolo/joana-consolidada/") || f.startsWith("testes/joana/");

test("CS-01 todos os arquivos da RC4 continuam byte a byte (a U17 não toca em nenhum deles)", () => {
  const mudou = lista(git("diff", "--name-only", RC4, "HEAD")).sort();
  assert.deepEqual(mudou.filter((f) => !DA_U17.includes(f) && !DO_D1(f)), [], "mudou fora da U17");
  for (const l of readFileSync(RAIZ + "protocolo/joana-consolidada/SHA256SUMS-RC4", "utf8").trim().split("\n")) {
    const f = l.split(/\s+/)[1]; assert.equal(git("diff", "--name-only", RC4, "HEAD", "--", f), "", f);
  }
});
test("CS-02 os arquivos da U17 são exatamente os da main ca90787", () => {
  assert.ok(DA_U17.length >= 9, DA_U17.join(" "));
  assert.equal(git("diff", "--name-only", U17, "HEAD", "--", ...DA_U17), "");
});
test("CS-03 nada além da RC4 e da U17 entrou (nenhuma entrega em andamento do D4, D6 ou D8)", () => {
  const daRc4 = lista(git("diff", "--name-only", ANTES, RC4));
  const tudo = lista(git("diff", "--name-only", ANTES, "HEAD"));
  assert.deepEqual(tudo.filter((f) => !daRc4.includes(f) && !DA_U17.includes(f) && !DO_D1(f)), []);
  assert.deepEqual(lista(git("diff", "--name-only", RC4, U17, "--", ...daRc4)).filter((f) => DA_U17.includes(f)), [], "RC4 e U17 sem arquivo em comum");
});
test("CS-04 supabase/ igual à main: nem a RC4 nem a U17 tocam no Supabase nem na pts-hml", () => {
  assert.equal(git("diff", "--name-only", U17, "HEAD", "--", "supabase"), "");
  assert.match(readFileSync(RAIZ + "supabase/functions/pts-hml/index.ts", "utf8"), /VERSAO = "pts-hml v2\.2"/);
});
test("CS-05 interpretação de imagens desligada: o Estúdio e a tela da Joana não carregam leitura nem interpretação", () => {
  for (const f of ["index.html", "paineis/estudio-envios.js", "paineis/estudio-caixa.js", "paineis/estudio-joana-historico.js", "estudio-integrado/canal-d4/encaixe-sol/sol-canal-joana.js"])
    assert.doesNotMatch(readFileSync(RAIZ + f, "utf8"), /precisao|tesseract|traineddata|interpretacao-imagem/i, f);
});
