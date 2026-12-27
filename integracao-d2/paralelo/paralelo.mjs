// D2 · guarda de trabalho em paralelo: o que ESTE ramo muda se cruza com ramo aberto de outro desenvolvedor? Só lê o git; não grava, não mescla, não usa rede.
//   node paralelo.mjs <repositório> <meu ramo|commit> [--planejo a.mjs,pasta/] [--dias 14]      (antes: git fetch origin, com o histórico inteiro)
// Saída JSON. 0 = livre, ou mesmo arquivo em trechos que se juntam sozinhos ("cruzam": declarar na conclusão) · 3 = conflito real ou arquivo reservado: o D2 cede e registra impedimento · 2 = não deu para conferir (vale como recusa)
import { spawnSync } from "node:child_process";
const [raiz, meu, ...op] = process.argv.slice(2), arg = (n) => { const i = op.indexOf(n); return i < 0 ? null : op[i + 1]; };
const git = (...a) => { const r = spawnSync("git", ["-C", raiz, ...a], { encoding: "utf8", maxBuffer: 1 << 28 }); return { ok: r.status === 0, st: r.status, s: String(r.stdout || "").trim(), e: String(r.stderr || "").trim() }; };
const fim = (st, o) => { console.log(JSON.stringify(o, null, 1)); process.exit(st); }, falha = (m) => fim(2, { ok: false, erro: m });
const linhas = (s) => s.split("\n").filter(Boolean);
/** só o dono mexe: guia e chaves dos outros agentes, delegação, conferência das ordens, workflows, e o ramo da ponte não passa por entrega */
export const RESERVADO = (f) => (/^ponte\/v2\/chaves\//.test(f) && f !== "ponte/v2/chaves/d2-rotina.json") || /^docs\/acionamento\/dev(1|3)-/.test(f) || f === "custodia/chaves-ordens.json" || f === "custodia/ordens-core.mjs" || f.startsWith(".github/workflows/");
if (!raiz || !meu) falha("uso: node paralelo.mjs <repositório> <ramo> [--planejo arquivos] [--dias n]");
if (git("rev-parse", "--is-shallow-repository").s !== "false") falha("histórico incompleto: git fetch --unshallow origin");
const main = "origin/main", eu = git("rev-parse", "--verify", meu + "^{commit}"); if (!eu.ok || !git("rev-parse", "--verify", main).ok) falha("ramo ou origin/main não encontrado");
const mudou = (r) => { const b = git("merge-base", main, r); if (!b.ok) return null; const d = git("diff", "--name-only", "--no-renames", "-z", b.s, r); return d.ok ? d.s.split("\0").filter(Boolean) : null; };
const conflitos = (a, b) => { const r = git("merge-tree", "--write-tree", "--name-only", "--no-messages", a, b); return r.st === 0 ? [] : r.st === 1 ? linhas(r.s).slice(1) : null; };
const plano = (arg("--planejo") || "").split(",").filter(Boolean), meus = mudou(eu.s); if (!meus) falha("sem base comum com o main");
const toca = (f) => meus.includes(f) || plano.some((p) => (p.endsWith("/") ? f.startsWith(p) : f === p)), desde = Date.now() / 1000 - Number(arg("--dias") || 14) * 86400;
const reservados = [...meus, ...plano].filter(RESERVADO), cruzam = [], emConflito = [];
const doMain = conflitos(eu.s, main); if (!doMain) falha("não foi possível comparar com o main"); if (doMain.length) emConflito.push({ ramo: main, arquivos: doMain });
for (const l of linhas(git("for-each-ref", "--format=%(refname:short) %(objectname) %(committerdate:unix)", "refs/remotes/origin").s)) { const [ramo, sha, em] = l.split(" ");
  if (!/^origin\/(entrega|claude)\//.test(ramo) || sha === eu.s || ramo === "origin/" + meu.replace(/^origin\//, "") || Number(em) < desde || git("merge-base", "--is-ancestor", sha, main).ok) continue;
  if (git("merge-base", "--is-ancestor", sha, eu.s).ok) continue;   // já está no meu ramo
  const dele = mudou(sha); if (!dele) falha("sem base comum com " + ramo); const comuns = dele.filter(toca); if (!comuns.length) continue;
  const c = conflitos(eu.s, sha), velho = conflitos(main, sha); if (!c || !velho) falha("não foi possível comparar com " + ramo);
  // conflito que o ramo dele já tem com o main não é meu; o que só aparece comigo, é
  const novo = c.filter((f) => comuns.includes(f) && !velho.includes(f)); (novo.length ? emConflito : cruzam).push({ ramo, arquivos: novo.length ? novo : comuns, ...(velho.length ? { ja_conflita_com_o_main: true } : {}) }); }
const ok = !emConflito.length && !reservados.length; fim(ok ? 0 : 3, { ok, meu: eu.s, arquivos: meus.length, reservados, conflito: emConflito, cruzam });
