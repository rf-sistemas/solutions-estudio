// Confere a ENTREGA pelo git, só leitura e sem rede.
//   node integracao-d2/laboratorio/conferir-entrega.mjs [commit]                       0 = tudo certo · 1 = algo não bate
//   node integracao-d2/laboratorio/conferir-entrega.mjs parecer <arquivo> <ordem do D3> <commit auditado>
import fs from "node:fs"; import { execFileSync } from "node:child_process"; import { pathToFileURL } from "node:url";
export const MAIN = "19a62e4646b468b36cd8321f1d2aaefbf635c0d7", RESERVA = "12c488c46a83e8dbacabe8252a6d2bf348acab10", D2 = "ec71f3fab8e90c553cd3e3fd6ee05370c675fa71";
const JUNCAO = [".github/workflows/ponte-agentes.yml", "ponte/v2/executar.mjs"], NOVO = "integracao-d2/laboratorio/";   // os dois arquivos que as duas entregas mudam · a única pasta nova

export function conferir(commit = "HEAD", raiz = import.meta.dirname) {
  const git = (...a) => execFileSync("git", ["-C", raiz, ...a], { encoding: "utf8", maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "pipe"] }), le = (f, c = commit) => { try { return git("show", `${c}:${f}`); } catch { return null; } };
  raiz = git("rev-parse", "--show-toplevel").trim();
  const base = (s) => git("merge-base", s, MAIN).trim(), muda = (a, b) => git("diff", "--no-renames", "--name-only", a, b).split("\n").filter(Boolean);
  const arvore = (c) => new Map(git("ls-tree", "-r", c).split("\n").filter(Boolean).map((l) => { const [m, f] = l.split("\t"); return [f, m]; })), aqui = arvore(commit);
  const linhas = (a, b, f) => git("diff", "-U0", a, b, "--", f).split("\n").filter((l) => /^[+-](?![+-]{2} )/.test(l)).join("\n");
  const r = [], ver = (n, ruins) => r.push({ n, ok: !ruins.length, ruins });
  ver("o ramo parte do main " + MAIN.slice(0, 7), base(commit) === MAIN ? [] : ["base " + base(commit).slice(0, 7)]);
  const mReserva = muda(MAIN, RESERVA), mD2 = muda(base(D2), D2);
  for (const [n, s, m] of [["reserva com C1 a C5 (12c488c)", RESERVA, mReserva], ["pacote do D2 (ec71f3f)", D2, mD2]]) { const de = arvore(s); ver(`${n}: arquivos idênticos aos entregues`, m.filter((f) => !JUNCAO.includes(f) && de.get(f) !== aqui.get(f))); }
  ver("nos 2 arquivos comuns, só a soma das duas entregas", JUNCAO.filter((f) => linhas(RESERVA, commit, f) !== linhas(base(D2), D2, f)));
  ver("fora disso, só a pasta do laboratório mudou", muda(MAIN, commit).filter((f) => !f.startsWith(NOVO) && !mReserva.includes(f) && !mD2.includes(f)));
  let modo; try { modo = JSON.parse(le("ponte/v2/recursos-modo.json")).modo; } catch { modo = "ilegível"; }
  ver("nada ligado", [modo !== "desligado" && `reserva em '${modo}'`, aqui.has("ponte/v2/chaves/d2-rotina.json") && "existe d2-rotina.json", aqui.get("docs/acionamento/dev1-rotina.md") !== arvore(MAIN).get("docs/acionamento/dev1-rotina.md") && "a rotina do D1 mudou", !/values \('d2_executor', 'false'/.test(le("integracao-d2/sql/d2_integracao.sql") || "") && "o SQL do D2 não nasce desligado"].filter(Boolean));
  return r;
}

// O que as duas leituras do Estúdio exigem JUNTAS: a do ciclo (d2_integracao.sql: um só cabeçalho, no começo) e a do canal (d4_joana_estudio.sql: linha inteira, um espaço entre os campos).
export function parecer(texto, ordem, commit) {
  const m = /^PARECER: (APROVADO|CORRIGIR) ordem=(\S+) commit=([0-9a-f]{40}) parecer=([\w.-]+\/[\w.-]+@[0-9a-f]{40}\/\S+) sha256=([0-9a-f]{64})[ \t]*(?:\n|$)/.exec(texto);
  if (!m) return { ok: false, erro: "a primeira linha não está no formato exigido" };
  if (texto.split("PARECER:").length !== 2) return { ok: false, erro: "há mais de um PARECER: no texto" };
  if (m[2] !== ordem) return { ok: false, erro: "ordem= não é a ordem de auditoria" };
  if (m[3] !== commit) return { ok: false, erro: "commit= não é o commit auditado" };
  return { ok: true, veredito: m[1] };
}

if (import.meta.url === pathToFileURL(process.argv[1] || "").href) {
  const [a, f, o, c] = process.argv.slice(2);
  if (a === "parecer") { const p = parecer(fs.readFileSync(f, "utf8"), o, c); console.log(p.ok ? `✔ parecer legível: ${p.veredito}` : `✖ ${p.erro}`); process.exit(p.ok ? 0 : 1); }
  const r = conferir(a); for (const x of r) console.log(`${x.ok ? "✔" : "✖"} ${x.n}${x.ok ? "" : ": " + x.ruins.join(", ")}`);
  const mal = r.filter((x) => !x.ok).length; console.log(mal ? `NÃO CONFERE: ${mal}` : "entrega confere"); process.exit(mal ? 1 : 0);
}
