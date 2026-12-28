// MATERIAL/1 — leva um documento INTEIRO entre os desenvolvedores pelas notas da tarefa, com soma conferida. Só JS puro do Node; não usa rede nem credencial.
//   node material.mjs partir <PARECER.md> --ordem <ORD-…> --commit <40 hex> [--raiz <checkout auditado> --base <ref>]   → notas prontas do D3 (JSON) e o sha256 do cabeçalho
//   node material.mjs partir <arquivo> --marca Joana [--ref mensagem-520]                                              → anexo ou texto avulso
//   node material.mjs montar <resposta.json da ponte já lida> <pasta FORA do repositório> [--doc <sha256>]              → refaz os documentos e lista os itens
import fs from "node:fs"; import path from "node:path"; import crypto from "node:crypto"; import { execFileSync } from "node:child_process"; import { pathToFileURL } from "node:url";
export const MAX_NOTA = 4000, MAX_PARTES = 7;   // canal do D3: nota de até 4000 caracteres; 12 pedidos por ordem, 5 deles são as fases
export const AUTORES = ["desenvolvedor-3", "joana", "renato.couto"];
const CAB = /^\[[^\]\n]{1,40}\] MATERIAL\/1 (?:ref=([a-z0-9-]{1,60}) )?doc=([0-9a-f]{64}) parte=([0-9]{1,2})\/([0-9]{1,2})$/;
const REF = /^(repo:[\w.-]+\/[\w.-]+|acesso:[a-z0-9-]{2,40}|mensagem:[0-9]{1,18}|documento:[0-9a-f]{64})$/;
export const sha256 = (t) => crypto.createHash("sha256").update(t, "utf8").digest("hex");
const esc = (s) => s.replace(/[.]/g, "\\.");

/** lê o bloco ```material do fim do parecer. Mesmas regras do banco (_material_parecer), menos o que depende das notas */
export function manifesto(texto, { ordem, commit } = {}) {
  const erros = [], marca = "\n```material\n", p = texto.indexOf(marca);
  if (p < 0 || texto.indexOf(marca, p + 5) >= 0) return { erros: ['o parecer precisa terminar com um único bloco "material"'], itens: [], exige: [], documentos: [] };
  const b = texto.slice(p + marca.length); let j = null;
  try { if (!/\n```\s*$/.test(b)) throw 0; j = JSON.parse(b.replace(/\n```\s*$/, "")); if (!j || Array.isArray(j) || String(j.v) !== "1" || !Array.isArray(j.itens) || !j.itens.length || j.itens.length > 60 || !Array.isArray(j.exige) || !Array.isArray(j.documentos ?? [])) throw 0; }
  catch { return { erros: ['bloco "material" ilegível: precisa de v=1, itens (1 a 60), exige (lista, pode ser vazia) e nada depois dele'], itens: [], exige: [], documentos: [] }; }
  const corpo = texto.slice(0, p + 1), ids = [];
  if (ordem && j.ordem !== ordem) erros.push(`ordem do bloco (${j.ordem}) não é ${ordem}`);
  if (commit && j.commit !== commit) erros.push(`commit do bloco (${j.commit}) não é ${commit}`);
  for (const x of j.itens) { const s = x?.id;
    if (typeof s !== "string" || !/^[A-Za-z0-9][A-Za-z0-9.-]{0,19}$/.test(s) || ids.includes(s)) { erros.push(`item sem identificação ou repetido: ${s}`); continue; } ids.push(s);
    if (!new RegExp(`(?<![A-Za-z0-9.-])${esc(s)}(?![A-Za-z0-9-])`).test(corpo)) erros.push(`o item ${s} está na lista e não está no texto do parecer`); }
  // título de achado no texto que ficou fora da lista: o executor não teria como responder por ele
  for (const m of corpo.matchAll(/^(?:#{1,6}[ \t]+|\*\*|[-*][ \t]+\*\*)([A-Z]{1,3}-?[0-9]{1,3}[a-z]?)\b/gm)) if (!ids.includes(m[1]) && !(j.fora ?? []).some((f) => f?.id === m[1] && String(f.motivo ?? "").length >= 10)) erros.push(`o achado ${m[1]} tem título no parecer e não está em "itens" nem em "fora" com o motivo`);
  for (const x of j.documentos ?? []) if (!/^[0-9a-f]{64}$/.test(x?.sha256 ?? "")) erros.push(`documento sem sha256: ${x?.nome}`);
  for (const x of j.exige) { if (!REF.test(x?.ref ?? "")) erros.push(`dependência fora do formato: ${x?.ref}`);
    if (x?.como != null && !/^(dispensa: *\S.{9}|documento:[0-9a-f]{64}$)/.test(x.como)) erros.push(`"como" de ${x?.ref} precisa ser "documento:<sha256>" ou "dispensa: <motivo>"`); }
  return { erros: [...new Set(erros)], itens: j.itens, ids, exige: j.exige, documentos: j.documentos ?? [], corpo };
}
/** o que o código auditado cita de outro repositório e o parecer não declarou: foi assim que o D1 descobriu, já com a sessão aberta, que não podia rodar o teste */
export function naoDeclaradas(raiz, base, commit, exige, alcance = ["solutions-estudio"]) {
  const git = (...a) => execFileSync("git", ["-C", raiz, ...a], { encoding: "utf8", maxBuffer: 1 << 28 }), achados = new Map();
  for (const f of git("diff", "--name-only", "--diff-filter=AMR", `${base}...${commit}`).split("\n").filter((x) => /\.(m?js|cjs|ts|sh|py|sql|ya?ml)$/.test(x))) {
    const t = git("show", `${commit}:${f}`);
    for (const r of ["solutions-tests", "ia-propria-solutions", "solutions-estudio"]) if (!alcance.includes(r) && new RegExp(`(?<![\\w-])${r}(?![\\w-])|\\b${r.replace(/-/g, "_").toUpperCase()}\\b`).test(t)) achados.set(r, [...(achados.get(r) ?? []), f]); }
  return [...achados].filter(([r]) => !exige.some((x) => x.ref === `repo:rf-sistemas/${r}`)).map(([r, fs_]) => `o código auditado usa ${r} (${fs_.slice(0, 3).join(", ")}${fs_.length > 3 ? ` e mais ${fs_.length - 3}` : ""}) e o parecer não declara "repo:rf-sistemas/${r}" em "exige"`);
}
/** notas prontas, na ordem de gravar. Nunca corta: se não couber, recusa */
export function partir(texto, { marca = "D3", ref = null, maxPartes = MAX_PARTES } = {}) {
  if (!texto) throw new Error("documento vazio");
  if (!/^[^\]\n]{1,40}$/.test(marca) || (ref !== null && !/^[a-z0-9-]{1,60}$/.test(ref))) throw new Error("marca ou ref fora do formato");
  if (texto.includes("\0") || !texto.isWellFormed()) throw new Error("o documento tem caractere que o banco não guarda");
  const doc = sha256(texto), cab = (k, n) => `[${marca}] MATERIAL/1 ${ref ? `ref=${ref} ` : ""}doc=${doc} parte=${k}/${n}\n`, util = MAX_NOTA - cab(99, 99).length, pedacos = [];
  for (let i = 0; i < texto.length;) { let f = Math.min(i + util, texto.length); if (f < texto.length && /[\uD800-\uDBFF]/.test(texto[f - 1])) f--; pedacos.push(texto.slice(i, f)); i = f; }
  if (pedacos.length > maxPartes) throw new Error(`o documento precisa de ${pedacos.length} notas e só cabem ${maxPartes} nesta ordem: resuma o parecer ou anexe parte dele por outra via; nada foi cortado`);
  return { doc, ref, notas: pedacos.map((p, k) => cab(k + 1, pedacos.length) + p) };
}
/** refaz os documentos a partir dos eventos da tarefa. Mesma regra do banco: junta por autor, vale a última gravação de cada parte, e só aceita se a soma bater */
export function montar(eventos) {
  const g = new Map();
  for (const e of [...eventos].sort((a, b) => a.seq - b.seq)) { const t = e?.tipo === "nota" ? String(e.dados?.texto ?? "") : "", q = t.indexOf("\n"), m = q > 0 && CAB.exec(t.slice(0, q)); if (!m) continue;
    const [, ref = null, doc, k, n] = m, c = [e.por, ref, doc, +n].join("|"); if (!g.has(c)) g.set(c, { por: e.por, ref, doc, n: +n, partes: new Map(), seq: 0 }); const x = g.get(c); x.partes.set(+k, t.slice(q + 1)); x.seq = e.seq; }
  const prontos = [], incompletos = [];
  for (const x of g.values()) { const l = Array.from({ length: x.n }, (_, i) => x.partes.get(i + 1)), falta = l.flatMap((p, i) => (p === undefined ? [i + 1] : [])), texto = falta.length ? null : l.join(""), r = { ref: x.ref, doc: x.doc, por: x.por, seq: x.seq };
    if (x.ref && !AUTORES.includes(x.por)) incompletos.push({ ...r, motivo: `texto avulso de autor não aceito (${x.por})` }); else if (falta.length) incompletos.push({ ...r, motivo: `falta a parte ${falta.join(", ")} de ${x.n}` }); else if (sha256(texto) !== x.doc) incompletos.push({ ...r, motivo: "a soma não confere: texto cortado ou alterado" });
    else prontos.push({ ...r, texto }); }
  const unicos = [...new Map(prontos.sort((a, b) => a.seq - b.seq).map((d) => [d.ref ?? d.doc, d])).values()];
  return { prontos: unicos, incompletos: incompletos.filter((i) => !unicos.some((d) => d.doc === i.doc && d.ref === i.ref)) };
}
const acharEventos = (o) => { if (!o || typeof o !== "object") return null; if (Array.isArray(o.eventos)) return o.eventos; for (const v of Object.values(o)) { const r = acharEventos(v); if (r) return r; } return null; };
const dentroDeGit = (d) => { for (let p = path.resolve(d); ; p = path.dirname(p)) { if (fs.existsSync(path.join(p, ".git"))) return p; if (p === path.dirname(p)) return null; } };

function principal([cmd, a, b, ...resto]) {
  const op = (n) => { const t = [b, ...resto], i = t.indexOf("--" + n); return i < 0 ? null : t[i + 1]; }, sai = (o, ok = true) => { console.log(JSON.stringify(o, null, 1)); process.exitCode = ok ? 0 : 1; };
  if (cmd === "partir" && a) {
    const texto = fs.readFileSync(a, "utf8"); if (!Buffer.from(texto, "utf8").equals(fs.readFileSync(a))) return sai({ ok: false, erros: ["o arquivo não é UTF-8 válido"] }, false);
    if (op("marca")) return sai({ ok: true, ...partir(texto, { marca: op("marca"), ref: op("ref"), maxPartes: 99 }) });
    if (!op("ordem") || !op("commit")) return sai({ ok: false, erros: ["o parecer precisa de --ordem e --commit"] }, false);
    const m = manifesto(texto, { ordem: op("ordem"), commit: op("commit") }), erros = [...m.erros];
    if (op("raiz")) erros.push(...naoDeclaradas(op("raiz"), op("base") ?? "origin/main", op("commit"), m.exige));
    if (erros.length) return sai({ ok: false, erros }, false);
    const depois = m.exige.filter((x) => x.ref.startsWith("mensagem:") && !/^dispensa:/.test(x.como ?? "")).map((x) => x.ref);
    return sai({ ok: true, itens: m.ids, anexar_antes_da_conclusao: [...m.documentos.map((d) => `${d.nome} (${d.sha256})`), ...depois], ...partir(texto) }); }
  if (cmd === "montar" && a && b && !b.startsWith("--")) {
    const raiz = dentroDeGit(b); if (raiz) return sai({ ok: false, erros: [`a pasta de destino está dentro do repositório ${raiz}; o material é privado e não pode ir para o git`] }, false);
    const ev = acharEventos(JSON.parse(fs.readFileSync(a, "utf8"))); if (!ev) return sai({ ok: false, erros: ["a resposta não traz os eventos da tarefa"] }, false);
    const r = montar(ev), alvo = op("doc"); fs.mkdirSync(b, { recursive: true, mode: 0o700 }); const arquivos = [];
    for (const d of r.prontos) { const f = path.join(b, `${d.ref ?? "documento-" + d.doc.slice(0, 12)}.md`); fs.writeFileSync(f, d.texto, { mode: 0o600 }); const m = d.ref ? null : manifesto(d.texto); arquivos.push({ arquivo: f, doc: d.doc, por: d.por, ...(m && m.ids ? { itens: m.itens } : {}) }); }
    // com --doc: o que decide é o parecer pedido e o que ele declara; sobra incompleta de outra gravação só é listada
    const tem = (sha) => r.prontos.some((d) => d.doc === sha && !d.ref), p = alvo && r.prontos.find((d) => d.doc === alvo && !d.ref), erros = [];
    if (alvo && !p) erros.push(`o documento ${alvo.slice(0, 12)} não está inteiro na tarefa`);
    if (p) { const m = manifesto(p.texto); for (const d of m.documentos) if (!tem(d.sha256)) erros.push(`falta o anexo ${d.nome}`); for (const x of m.exige) if (/^mensagem:/.test(x.ref ?? "") && !/^dispensa:/.test(x.como ?? "") && !r.prontos.some((d) => d.ref === x.ref.replace(":", "-"))) erros.push(`falta o texto da ${x.ref}`); }
    const ok = alvo ? erros.length === 0 : r.incompletos.length === 0; return sai({ ok, arquivos, incompletos: r.incompletos, ...(erros.length ? { erros } : {}) }, ok); }
  console.error("uso: partir <arquivo> (--ordem <ORD> --commit <sha> [--raiz <checkout> --base <ref>] | --marca <quem> [--ref <mensagem-n>]) · montar <resposta.json> <pasta fora do repositório> [--doc <sha256>]"); process.exitCode = 2;
}
if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) principal(process.argv.slice(2));
