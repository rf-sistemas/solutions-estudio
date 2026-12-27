// node --test integracao-d2/laboratorio/conferir-entrega.test.mjs   (git com histórico inteiro; tudo numa cópia descartável)
import { test, after } from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { execFileSync } from "node:child_process"; import { conferir, parecer } from "./conferir-entrega.mjs";
const R = path.resolve(import.meta.dirname, "../.."), T = fs.mkdtempSync(path.join(os.tmpdir(), "conf-")), W = path.join(T, "w"); after(() => fs.rmSync(T, { recursive: true, force: true }));
const git = (...a) => execFileSync("git", ["-C", W, "-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", ...a], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
execFileSync("git", ["clone", "-q", "--shared", "--no-checkout", R, W], { stdio: "ignore" }); const INI = execFileSync("git", ["-C", R, "rev-parse", "HEAD"], { encoding: "utf8" }).trim(); git("checkout", "-q", "--detach", INI);
const ruins = (c) => conferir(c, W).filter((x) => !x.ok).map((x) => x.n + ": " + x.ruins.join(", ")).join("\n");
test("CE-01 esta entrega confere", () => assert.equal(ruins(INI), ""));
const troca = (f, a, b) => { const p = path.join(W, f), s = fs.readFileSync(p, "utf8"); assert.ok(s.includes(a), f); fs.writeFileSync(p, s.replace(a, b)); }, poe = (f, t) => fs.writeFileSync(path.join(W, f), t);
for (const [n, f, espera] of [
  ["C4 desfeito", () => troca("ponte/v2/recursos.mjs", "if (!s.isDirectory()) throw", "if (false) throw"), /C1 a C5.*recursos\.mjs/],
  ["C5 desfeito", () => troca("ponte/v2/executar.mjs", 'const toma = x.modo !== "desligado" && await', "const toma = false && await"), /2 arquivos comuns.*executar\.mjs/],
  ["teste da reserva afrouxado", () => troca("ponte/v2/recursos.test.mjs", 'test("RP-24', 'test.skip("RP-24'), /C1 a C5.*recursos\.test\.mjs/],
  ["SQL do D2 mudado", () => troca("integracao-d2/sql/ligar.sql", "ativo = true", "ativo = false"), /pacote do D2.*ligar\.sql/],
  ["workflow com linha a mais", () => troca(".github/workflows/ponte-agentes.yml", "          PTS_D2_TOKEN:", "          OUTRO: x\n          PTS_D2_TOKEN:"), /2 arquivos comuns.*ponte-agentes\.yml/],
  ["reserva ligada", () => troca("ponte/v2/recursos-modo.json", "desligado", "exigir"), /nada ligado: reserva em 'exigir'/],
  ["identidade do D2 criada", () => poe("ponte/v2/chaves/d2-rotina.json", "{}"), /nada ligado: existe d2-rotina\.json/],
  ["rotina do D1 mudada", () => fs.appendFileSync(path.join(W, "docs/acionamento/dev1-rotina.md"), "x"), /a rotina do D1 mudou/],
  ["página mudada", () => fs.appendFileSync(path.join(W, "index.html"), "x"), /só a pasta do laboratório.*index\.html/],
]) test("CE-02 acusa: " + n, () => { git("checkout", "-q", "--detach", INI); f(); git("add", "-A"); git("commit", "-qm", "x"); assert.match(ruins(git("rev-parse", "HEAD")), espera); });

// as expressões são lidas dos dois SQL, para o exemplo valer nos leitores de verdade e não só na cópia
const O = "ORD-20261227-EXEMPLO1", C = "a".repeat(40), linha = (v = "APROVADO", x = {}) => `PARECER: ${v} ordem=${x.o || O} commit=${x.c || C} parecer=rf-sistemas/solutions-tests@${"b".repeat(40)}/pareceres/exemplo.md sha256=${"c".repeat(64)}`;
const exp = (f, ini) => { const s = fs.readFileSync(path.join(R, f), "utf8"), i = s.indexOf(ini); assert.ok(i > 0, f); return s.slice(i, s.indexOf("')", i)); };
const ciclo = new RegExp(exp("integracao-d2/sql/d2_integracao.sql", "^\\s*PARECER:")), canal = new RegExp(exp("joana-estudio-d4/sql/d4_joana_estudio.sql", "(?n)^PARECER:").slice(4), "m");
test("CE-03 os dois formatos valem, e os dois leitores do Estúdio os leem", () => { for (const v of ["APROVADO", "CORRIGIR"]) { const t = linha(v) + "\nAchados: 1."; assert.deepEqual(parecer(t, O, C), { ok: true, veredito: v }); assert.equal(ciclo.exec(t)?.[1], v); assert.equal(canal.exec(t)?.[1], v); } });
for (const [n, t, e] of [["só o veredito, sem referências", "PARECER: APROVADO", /formato/], ["outro veredito", linha("APROVADO COM RESSALVAS"), /formato/], ["texto antes", "Segue:\n" + linha(), /formato/], ["commit curto", linha("APROVADO", { c: "a".repeat(7) }), /formato/], ["dois pareceres", linha() + "\n" + linha("CORRIGIR"), /mais de um/], ["outra ordem", linha("APROVADO", { o: "ORD-20261227-KUZUV7M8" }), /ordem=/], ["outro commit", linha("APROVADO", { c: "d".repeat(40) }), /commit=/]])
  test("CE-04 recusa parecer: " + n, () => { const p = parecer(t, O, C); assert.equal(p.ok, false); assert.match(p.erro, e); });
