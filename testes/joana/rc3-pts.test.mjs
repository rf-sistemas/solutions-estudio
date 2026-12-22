// D1 · Joana RC3 · compatibilidade com a PTS v2.14 e trava contra a volta para a v2.2.
// O ambiente usa a pts-hml v2.13 (supabase/implantacao/pts-hml-v2.13) e a entrega K4K2A3 traz a v2.14. A pasta supabase/functions/pts-hml
// desta árvore (herdada da main) ainda é a v2.2: publicá-la faria o ambiente VOLTAR. A RC3 não toca em supabase/ e não publica a pts-hml.
// Uso (raiz): node --test testes/joana/rc3-pts.test.mjs      (MAIN=<commit da main>, V214=<ref com a v2.14>)
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, existsSync } from "node:fs";
const RAIZ = new URL("../../", import.meta.url).pathname;
const git = (...a) => execFileSync("git", ["-C", RAIZ, ...a], { encoding: "utf8", maxBuffer: 64 << 20 });
const tem = (ref) => { try { git("cat-file", "-e", ref + "^{commit}"); return true; } catch { return false; } };
const MAIN = process.env.MAIN || "4e078b9", V214 = process.env.V214 || ["origin/entrega/k4k2a3-f2", "todos/entrega/k4k2a3-f2", "ec0bc55"].find(tem);
const versao = (txt) => (txt.match(/VERSAO = "([^"]+)"/) || [])[1];

test("PTS-01 a RC3 não muda nada em supabase/ em relação à main: nenhum arquivo dela substitui a pts-hml no ar", () => {
  assert.deepEqual(git("diff", "--name-only", MAIN, "HEAD", "--", "supabase").trim(), "");
});
test("PTS-02 toda rota da pts-hml que a tela chama existe na v2.14 (e as do painel NÃO existem na v2.2: a tela já exige a v2.13+)", { skip: !V214 && "v2.14 ausente neste clone" }, () => {
  const tela = readFileSync(RAIZ + "index.html", "utf8"), rotas = [...new Set([...tela.matchAll(/\bpts\("([^"]+)"/g)].map((m) => m[1]))];
  const v214 = git("show", V214 + ":supabase/functions/pts-hml/index.ts"), v22 = readFileSync(RAIZ + "supabase/functions/pts-hml/index.ts", "utf8");
  assert.equal(versao(v214), "pts-hml v2.14"); assert.equal(versao(v22), "pts-hml v2.2");
  const existe = (src, r) => { const b = r.replace(/\/$/, ""); return src.includes(b) || src.includes(b.replaceAll("/", "\\/")); };
  assert.ok(rotas.length >= 4, rotas.join(" ")); for (const r of rotas) assert.ok(existe(v214, r), "falta na v2.14: " + r);
  assert.ok(rotas.filter((r) => r.startsWith("/pts/v1/painel")).every((r) => !existe(v22, r)), "a v2.2 não tem o painel");
});
test("PTS-03 o roteiro da RC3 não publica a pts-hml e proíbe publicá-la desta árvore", () => {
  // RC3 e RC4: cada candidata e cada roteiro proíbem publicar a pts-hml, e nenhum passo da implantação a publica
  const D = RAIZ + "protocolo/joana-consolidada/", docs = ["RC3.md", "ROTEIRO-HOMOLOGACAO-RC3.md", "RC4.md", "ROTEIRO-GALAXY-FISICO-RC4.md", "RC5.md", "ROTEIRO-GALAXY-S9-RC5.md"].filter((f) => existsSync(D + f));
  assert.ok(docs.length >= 2, docs.join(" "));
  for (const f of docs) { const t = readFileSync(D + f, "utf8"); assert.match(t, /NÃO publicar a pts-hml/, f);
    for (const l of t.split("\n").filter((l) => /^\| \d+ \|/.test(l))) assert.doesNotMatch(l, /functions\/pts-hml|pts-hml desta/, f + ": " + l); }
});
test("PTS-04 as peças da Joana não importam nem chamam a pts-hml", () => {
  for (const f of ["joana-estudio-d4/rota/estudio-joana.ts", "joana-estudio-d4/adaptador/canal-joana-d4.mjs", "joana-estudio-d4/nucleo/cliente-estudio.mjs",
    "estudio-integrado/canal-d4/encaixe-sol/sol-canal-joana.js", ...git("ls-files", "protocolo/joana-integral/v15/funcao").trim().split("\n")])
    assert.doesNotMatch(readFileSync(RAIZ + f, "utf8"), /pts-hml|functions\/pts/, f);
});
