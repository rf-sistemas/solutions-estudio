// D8 · rodar da raiz: node --test estudio-integrado/link-maestro/gerar-link.test.mjs   (lê a página do D7 em 428d5a2 pelo git; sem rede e sem HML)
import { test } from "node:test"; import assert from "node:assert/strict";
import { execFileSync } from "node:child_process"; import { mkdtempSync, writeFileSync, mkdirSync } from "node:fs"; import { join } from "node:path"; import { tmpdir } from "node:os";
import { gerarLink, conferirEntrega } from "./gerar-link.mjs";
const D7 = "428d5a2", d = mkdtempSync(join(tmpdir(), "link-")), sh = (c, cwd) => execFileSync("bash", ["-c", c], { cwd, encoding: "utf8" }).trim();
sh(`git archive ${D7} assinatura-maestro rota-aprovacao-d4/cliente decisao-segura-d4/cliente | tar -x -C ${d}`); writeFileSync(join(d, "package.json"), '{"type":"module"}');
const { lerEndereco } = await import(join(d, "assinatura-maestro/central.mjs"));
const T = { tarefa: "TSK-20261225-ABC123", demanda: "DM-PED-20261225-FICTICIA" }, busca = (l) => new URL(l).search;

test("LK-1 a página do D7 lê do link exatamente o que foi informado, com tela e com relatório", () => {
  const v = lerEndereco(busca(gerarLink({ ...T, tela: "pasta/tela-1.html", largura: 1205 })));
  assert.deepEqual([v.tarefa, v.demanda, v.arquivo, v.largura, v.tecnica, v.completo], [T.tarefa, T.demanda, "pasta/tela-1.html", 1205, false, true]);
  const r = lerEndereco(busca(gerarLink({ ...T, relatorio: "entregas/relatorio.json" })));
  assert.deepEqual([r.arquivo, r.tecnica, r.completo], ["entregas/relatorio.json", true, true]); });
test("LK-2 o que a página recusaria não vira link", () => {
  for (const x of [{ tarefa: "TSK-1" }, { demanda: "" }, { demanda: undefined }, { demanda: "a b c" }, { tela: "/a.html" }, { tela: "../a.html" }, { tela: "a b.html" }, { tela: "ação.html" }, { tela: "a.js" }, { largura: 100 }, { largura: NaN }, { relatorio: "x.json" }, { tela: undefined }])
    assert.throws(() => gerarLink({ ...T, tela: "a.html", ...x }), undefined, JSON.stringify(x)); });
test("LK-3 pelo commit: acha a única tela mudada; com duas, sem nenhuma, com script, ausente ou já no main, para e diz por quê", () => {
  const g = join(d, "g"); mkdirSync(g); const s = (c) => sh(c, g);
  s("git init -q -b main . && git config user.name t && git config user.email t@t && git config commit.gpgsign false && echo a > x.txt && git add . && git commit -qm base");
  const ramo = (n, arq) => { s(`git checkout -q -b ${n} main`); for (const [f, t] of Object.entries(arq)) writeFileSync(join(g, f), t); s("git add . && git commit -qm e"); return s("git rev-parse HEAD"); };
  const c = (commit, x = {}) => conferirEntrega({ repo: g, commit, main: "main", ...x });
  const um = ramo("um", { "a.html": "<p>oi", "a.css": "" }), dois = ramo("dois", { "a.html": "<p>", "b.html": "<p>" }), nada = ramo("nada", { "f.sql": "select 1" }), js = ramo("js", { "a.html": "<script>1</script>" });
  assert.deepEqual(c(um), { tela: "a.html" }); assert.deepEqual(c(dois, { tela: "b.html" }), { tela: "b.html" });
  assert.throws(() => c(dois), /2 telas/); assert.throws(() => c(nada), /não muda nenhum/); assert.throws(() => c(js), /script/); assert.throws(() => c(um, { tela: "z.html" }), /não existe/);
  assert.throws(() => c(s("git rev-parse main")), /já está no main/); assert.throws(() => c("0".repeat(40)), /não encontrado/); });
