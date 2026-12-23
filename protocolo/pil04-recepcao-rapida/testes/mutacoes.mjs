// Cada defesa retirada tem de derrubar a suíte. node mutacoes.mjs  (4 por vez, em cópias descartáveis)
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { spawn } from "node:child_process";
const AQUI = path.dirname(new URL(import.meta.url).pathname), RAIZ = path.resolve(AQUI, "../../..");
const R = "ponte/v2/receber-core.mjs", X = "ponte/v2/executar.mjs", A = "ponte/v2/agente.mjs";
const M = [
  ["ponte não confere a assinatura", R, "o.conferida = v.ok && mesma;", "o.conferida = mesma;"],
  ["código do banco não comparado ao assinado", R, "o.conferida = v.ok && mesma;", "o.conferida = v.ok;"],
  ["destino não conferido na ponte", R, "o.conferida && o.ord.para === agente", "o.conferida"],
  ["regrava ordem já recebida", R, "NOVAS.includes(o.estado)", "true"],
  ["várias novas: pega a primeira", R, "novas.length > 1", "false"],
  ["alvo ignorado", R, "p.alvo === undefined || alvoDe(p.id, o.codigo) === p.alvo", "true"],
  ["segue mesmo se recebida for recusada", R, "return r.status === 201; };", "return true; };"],
  ["aceita campo extra em claro", R, "if (!PERMITIDOS.includes(k))", "if (false)"],
  ["sessão não exigida", R, /if \(!\/\^\[0-9a-f\]\{8\}.*\n/, "\n"],
  ["conferência local retirada", R, "if (!v.ok) return { executar: false", "if (false) return { executar: false"],
  ["destino não conferido localmente", R, "if (o.ord.para !== agente)", "if (false)"],
  ["libera sem sessao_iniciada", R, " || g.sessao_iniciada !== 201", ""],
  ["ligada para todas as identidades", X, "c.recepcao_rapida !== true", "false"],
  ["pedido em claro liberado para tudo", X, '!["chave_pedido", "receber"].includes(p.acao)', "false"],
  ["livro de pedidos ignorado", X, "|| feitos.has(id)", ""],
  ["validade do pedido ignorada", X, "em < Date.now() - VALIDADE_MS", "false"],
  ["assinatura do pedido ignorada", X, "!conferirPedido(p, c.assinatura_ed25519)", "false"],
  ["código da ordem aberto no pedido", A, "{ alvo: alvoDe(id, a3) }", "{ codigo: a3 }"],
];
const roda = (raiz) => new Promise((ok) => { const p = spawn("node", ["--test", path.join(AQUI, "receber.test.mjs")], { env: { ...process.env, RAIZ: raiz } }); let s = ""; p.stdout.on("data", (x) => s += x); p.on("close", (rc) => ok({ rc, total: +(s.match(/^# pass (\d+)/m)?.[1] ?? 0), falhas: [...s.matchAll(/^not ok \d+ - (.+)$/gm)].map((m) => m[1]).filter((n) => !n.endsWith(".mjs")) })); });
const base = await roda(RAIZ); console.log(`controle sem mutação: saída ${base.rc}, ${base.total} testes passam`); if (base.rc || base.total < 23) process.exit(2);
let furos = 0; const fila = [...M.entries()], linhas = [];
await Promise.all(Array.from({ length: 4 }, async () => { for (let it; (it = fila.shift());) { const [i, [nome, arq, de, para]] = it;
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "pil04-mut-")); for (const p of ["ponte/v2", "custodia"]) fs.cpSync(path.join(RAIZ, p), path.join(d, p), { recursive: true });
  const f = path.join(d, arq), t = fs.readFileSync(f, "utf8"), n = t.replace(de, para); let r = { rc: 0, falhas: ["trecho não encontrado"] };
  if (n !== t) { fs.writeFileSync(f, n); r = await roda(d); } fs.rmSync(d, { recursive: true, force: true });
  const pega = r.rc !== 0 && r.falhas.length > 0; if (!pega) furos++; linhas[i] = `${pega ? "PEGA " : "FUROU"} ${String(i + 1).padStart(2)} ${nome} → ${r.falhas.length} teste(s): ${r.falhas[0]?.slice(0, 90) ?? "-"}`; } }));
console.log(linhas.join("\n")); console.log(`mutações pegas: ${M.length - furos}/${M.length}`); process.exit(furos ? 1 : 0);
