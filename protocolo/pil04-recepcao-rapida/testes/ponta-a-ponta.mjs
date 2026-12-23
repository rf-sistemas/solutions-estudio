// Ensaio local do ponte/v2/receber.sh: git de verdade (repositório local), executor de verdade, Central fictícia. Mede só o custo próprio (sem GitHub).
import { lab, AG, RAIZ } from "./lab.mjs"; import fs from "node:fs"; import path from "node:path"; import { execFileSync } from "node:child_process";
const L = await lab(), g = (d, ...a) => execFileSync("git", ["-C", d, "-c", "user.name=t", "-c", "user.email=t@exemplo.invalid", ...a], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
const org = path.join(L.dir, "origem.git"), acoes = path.join(L.dir, "acoes"); let fim = false;
execFileSync("git", ["init", "-q", "--bare", org]);
g(L.cod, "init", "-qb", "main"); g(L.cod, "config", "user.name", "t"); g(L.cod, "config", "user.email", "t@exemplo.invalid"); g(L.cod, "add", "-A"); g(L.cod, "commit", "-qm", "x"); g(L.cod, "remote", "add", "origin", org); g(L.cod, "push", "-q", "origin", "main");
fs.writeFileSync(path.join(L.dados, "ponte/pedidos/LEIA-ME.md"), "x\n"); fs.writeFileSync(path.join(L.dados, "ponte/respostas/LEIA-ME.md"), "x\n");
g(L.dados, "init", "-qb", "ponte-agentes"); g(L.dados, "add", "-A"); g(L.dados, "commit", "-qm", "x"); g(L.dados, "remote", "add", "origin", org); g(L.dados, "push", "-q", "origin", "ponte-agentes");
g(L.dir, "clone", "-q", "-b", "ponte-agentes", org, acoes);
const actions = (async () => { while (!fim) { g(acoes, "pull", "-q", "--rebase", "origin", "ponte-agentes"); await L.executor({}, acoes); if (g(acoes, "status", "--porcelain")) { g(acoes, "add", "-A"); g(acoes, "commit", "-qm", "r"); g(acoes, "push", "-q", "origin", "ponte-agentes"); } await new Promise((r) => setTimeout(r, 100)); } })();
const roda = async (cod) => { const t = Date.now(), r = await L.roda("bash", ["ponte/v2/receber.sh", AG, ...(cod ? [cod] : [])], { PONTE_DIR: path.join(L.dir, "ponte"), PONTE_PASSO_S: "0.5", PONTE_ESPERA_S: "20" }); return { ...r, t, ms: Date.now() - t }; };
const o = await L.nova(), a = await roda(o.codigo), rec = Date.parse(L.posts[0]?.em) - a.t, n1 = L.posts.length, b = await roda(o.codigo), n2 = L.posts.length; fim = true; await actions;
fs.writeFileSync(path.join(L.cod, `ponte/v2/chaves/${AG}.json`), fs.readFileSync(path.join(L.cod, `ponte/v2/chaves/${AG}.json`), "utf8").replace('"ativa":true', '"ativa":false')); const c = await roda(o.codigo); L.fim();
const ok = a.rc === 0 && n1 === 2 && b.rc === 3 && n2 === 2 && c.rc === 1 && /NÃO APTO/.test(c.s) && !/enviado/.test(c.s);
console.log(JSON.stringify({ ok, primeira: { saida: a.rc, fases: n1, ate_recebida_ms: rec, total_ms: a.ms }, repetida: { saida: b.rc, fases_novas: n2 - n1 }, nao_apto: { saida: c.rc, pedido_enviado: /enviado/.test(c.s) } }, null, 1)); if (!ok) { console.log(a.s, a.e, b.s, b.e, c.s, c.e); process.exit(1); }
