// node ponte/v2/recursos.mutacoes.mjs — planta um defeito por vez numa cópia descartável e roda os testes que deveriam acusá-lo. Sai 1 se algum passar.
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { spawn } from "node:child_process";
const RAIZ = path.resolve(import.meta.dirname, "../.."), T = fs.mkdtempSync(path.join(os.tmpdir(), "mut-")), REC = "ponte/v2/recursos.mjs", EXE = "ponte/v2/executar.mjs", INI = "ponte/v2/inicio.mjs", YML = ".github/workflows/ponte-agentes.yml";
const L = [
  ["sem comparar recursos", REC, "outra.recursos.some((b) => cruza(a, b))", "false", "RC-04|RP-03|RP-14"],
  ["pasta não protege o que está dentro", REC, 'return x === y || x.startsWith(y + "/") || y.startsWith(x + "/");', "return x === y;", "RC-02|RP-03"],
  ["sem a regra da mesma finalidade", REC, "mesma = r.tarefa === outra.tarefa && r.finalidade === outra.finalidade", "mesma = false", "RC-04|RP-04"],
  ["dúvida solta a reserva do outro", REC, "return false;\n    const o", "return true;\n    const o", "RP-07"],
  ["reserva vencida segura para sempre", REC, "Date.parse(r.ate) > agora && !(await", "!(await", "RP-07|RP-15"],
  ["selo não conferido", REC, "chave && r.selo === selo(chave, r)", "true", "RP-10|RP-16"],
  ["reserva de ordem que não é da sessão", REC, "if (!f || f.length) return", "if (false) return", "RP-05|RP-09"],
  ["commit velho aceito", REC, "if (ponta !== commit)", "if (false)", "RP-05"],
  ["arquivo fora da reserva aceito", REC, "if (fora.length) return", "if (false) return", "RP-05"],
  ["arquivo apagado não conta", REC, '"--name-only", "--no-renames", "-z"', '"--name-only", "--diff-filter=d", "--no-renames", "-z"', "RP-05"],
  ["ramo de outra ordem aceito", REC, 'if (e.ramo !== "entrega/" + p.codigo.toLowerCase())', "if (false)", "RP-05"],
  ["modo exigir não barra", EXE, 'x.modo === "exigir"', "false", "RP-05|RP-07"],
  ["reserva não sai na conclusão", EXE, '["conclusao", "impedimento"].includes(p.fase)', "false", "RP-02|RP-08"],
  ["solta mesmo com recusa da Central", EXE, "resultado.status === 201 &&", "true &&", "RP-08"],
  ["push sem conferir a corrida", YML, "node ../codigo/ponte/v2/recursos.mjs conferir . && ", "", "RP-12"],
  ["choque antigo para a ponte", REC, "(minhas.includes(a.ordem) || minhas.includes(b.ordem)) && ", "", "RP-14"],
  ["reserva não vai no commit", YML, "git add -A ponte/reservas", "true", "RP-11|RP-13"],
  ["C1: reserva ilegível volta a parar tudo", REC, "const conflitos = [], soltas = [];", 'const conflitos = ilegiveis.map((ordem) => ({ ordem })), soltas = [];', "RP-10|RP-16"],
  ["C1: ilegível fica no ramo", REC, "for (const n of retiradas) fs.unlinkSync", "for (const n of []) fs.unlinkSync", "RP-10"],
  ["C1: selo com a chave do agente", EXE, "chave: R.chaveDaPonte(process.env.PONTE_RESERVAS_HMAC)", 'chave: (de("dev1-claude")?.chave || "").padEnd(32, "x")', "RP-16|RP-19"],
  ["C2: conclusão não olha as outras reservas", REC, "if (conflitos.length) return nao(", "if (false) return nao(", "RP-17"],
  ["C2: reserva morta barra a dona de verdade", REC, "if (k && await viva(y, x, agora))", "if (k)", "RP-15|RP-17"],
  ["C3: fase não anota a sessão", EXE, "reg.anotarFase(p.codigo, sessaoReal(p.sessao), p.fase, toma);", "", "RP-18"],
  ["C3: fase toma a ordem de outra sessão", INI, "(minha !== false && i > n)", "i > n", "RP-18|RP-25"],
  ["C3: anota mesmo desligada", EXE, 'if (x.modo !== "desligado" && resultado.status === 201) reg', "if (resultado.status === 201) reg", "RP-18"],
  ["C4: link ou arquivo aceito no lugar da pasta", REC, "if (!s.isDirectory()) throw", "if (false) throw", "RP-20|RP-21|RP-23"],
  ["C4: a conferência segue o link", REC, "fs.lstatSync(d, { throwIfNoEntry: false })", "fs.statSync(d, { throwIfNoEntry: false })", "RP-20|RP-21|RP-23"],
  ["C4: só ponte/reservas é conferida", REC, 'of [path.join(dados, "ponte"), pastaDe(dados)]', "of [pastaDe(dados)]", "RP-21"],
  ["C4: só ponte é conferida", REC, 'of [path.join(dados, "ponte"), pastaDe(dados)]', 'of [path.join(dados, "ponte")]', "RP-20|RP-23"],
  ["C4: limpeza volta a apagar recursivo", REC, "for (const n of retiradas) fs.unlinkSync(path.join(pastaDe(x.dados), n));", "for (const n of ilegiveis) fs.rmSync(path.join(pastaDe(x.dados), n), { recursive: true, force: true });", "RP-22"],
  ["C4: pasta no lugar da reserva não é vista antes", REC, 'if (mantidas.includes(p.codigo + ".json")) return', "if (false) return", "RP-22"],
  ["C4: soltar vira erro depois da Central", REC, "catch { return false; }\n  const r = boas", "catch (e) { throw e; }\n  const r = boas", "RP-23"],
  ["C4: link no ramo para a ponte inteira", REC, "if (!minhas.length) return [];", "", "RP-23"],
  ["C5: a retomada não troca a dona", INI, "(retomada || (minha", "(false || (minha", "RP-24|RP-26"],
  ["C5: toda fase de outra sessão conta como retomada", INI, "agente, sessao, reg) !== null;", "agente, sessao, reg) !== undefined;", "RP-18|RP-25"],
  ["C5: Central muda vale como não retomada", INI, 'throw new Error("não consegui conferir se a ordem foi retomada', 'return false; throw new Error("não consegui conferir se a ordem foi retomada', "RP-27"],
  ["C5: conexão cortada deixa a ordem com a sessão antiga", EXE, "catch (e) { incerta(); throw e; }", "catch (e) { throw e; }", "RP-27"],
  ["C5: erro 5xx deixa a ordem com a sessão antiga", EXE, "if (resultado.status >= 500) incerta();", "", "RP-27"],
  ["C5: recusa certa troca a dona", EXE, "if (resultado.status >= 500) incerta();", "if (resultado.status >= 400) incerta();", "RP-27"],
  ["C5: consulta mesmo desligada", EXE, 'const toma = x.modo !== "desligado" && await', "const toma = await", "RP-28"],
];
const um = ([nome, arq, de, para, quais], i) => new Promise((ok) => {
  const d = path.join(T, String(i)); for (const x of ["ponte", "custodia", ".github", "docs/acionamento"]) fs.cpSync(path.join(RAIZ, x), path.join(d, x), { recursive: true });
  const f = path.join(d, arq), s = fs.readFileSync(f, "utf8"); if (s.split(de).length !== 2) return ok([nome, "NÃO PLANTADO"]); fs.writeFileSync(f, s.replace(de, () => para));
  const p = spawn(process.execPath, ["--test", "--test-reporter=tap", `--test-name-pattern=${quais}`, "ponte/v2/recursos.test.mjs"], { cwd: d }); let o = ""; p.stdout.on("data", (x) => o += x);
  p.on("close", (c) => { const q = [...new Set([...o.matchAll(/^\s*not ok \d+ - ((?:RC|RP)-\d+)/gm)].map((m) => m[1]))]; ok([nome, c && q.length ? "pego por " + q.join(", ") : "ESCAPOU"]); }); });
const fila = L.map((l, i) => [l, i]), r = []; await Promise.all(Array.from({ length: Math.min(4, os.availableParallelism()) }, async () => { for (let x; (x = fila.shift());) r[x[1]] = await um(...x); }));
fs.rmSync(T, { recursive: true, force: true }); for (const [n, x] of r) console.log(`${x.startsWith("pego") ? "ok" : "FALHOU"}  ${n}: ${x}`);
const mal = r.filter((x) => !x[1].startsWith("pego")).length; console.log(`${r.length - mal} de ${r.length} defeitos pegos`); process.exit(mal ? 1 : 0);
