// Só laboratório: a função pública é a v21 e não tem missão. Aqui entram, na v21, as âncoras da v28 citadas na tarefa e a FORMA que o D3 descreveu (nota 7 e ordem GHK3QC9Y): planoEntregaUnica devolvendo
// {titulo, objetivo} e missao() remontando as etapas na porta. O corpo em volta é substituto, escrito aqui. node como-v28.mjs <pasta da v21 (cópia)>. Roda ANTES do encaixe do D2, como na função real.
import fs from "node:fs"; import path from "node:path"; const d = process.argv[2], f = path.join(d, "encaminhar.mjs"); let s = fs.readFileSync(f, "utf8");
const t = (a, b) => { if (s.split(a).length !== 2) { console.error("como-v28: a v21 mudou: " + a); process.exit(1); } s = s.replace(a, () => b); };
t('import { reciboJanela, falaDeJanela } from "./janelas.mjs";', 'import { limpar, planoEntregaUnica, pareceMissao } from "./missao.mjs"; import { reciboJanela, falaDeJanela } from "./janelas.mjs";');
t("      const parados = e.itens.filter(", "      const ehMissao = !conf && !falta && pareceMissao(texto);\n      const sm = await rpc(\"joana_missao\", { op: \"situacao\", p: { protocolo: msg.protocolo, seq: msg.seq } }).catch(() => null);\n      const deMissao = sm?.status === 200 ? sm.intencoes_de_missao || [] : [];\n      const parados = e.itens.filter(");
t("efeito = conf || falta ? ", "efeito = conf || falta || ehMissao ? ");
t('poupar: efeito === "nenhum" ? [] : poupados(texto, parados) }', 'poupar: efeito === "nenhum" ? [] : [...poupados(texto, parados), ...(efeito === "duvida" ? deMissao : [])] }');
t("      if (janelas && !conf && !falta) { const j", "      if (ehMissao) {   // substituto: a missão sai por missao(), chamada pelo modelo\n        e.classe = \"missao\"; return e; }\n      if (janelas && !conf && !falta) { const j");
t("    async executar(msg, a) {", `    async missao(msg, a) {
      const portaMissao = (op, p) => rpc("joana_missao", { op, p }), etapas = limpar(a?.etapas || []), plano = planoEntregaUnica(msg.texto, etapas) || { etapas };
      try { return await portaMissao("registrar", { protocolo: msg.protocolo, seq: msg.seq, objetivo: a.objetivo, etapas: plano.etapas.map((x) => ({ titulo: x.titulo.slice(0, 140), objetivo: x.objetivo.slice(0, 1500) })) }); }
      catch (x) { return { recusa: { codigo: "missao_recusada", motivo: /RECUSA_MISSAO: (.*)/.exec(String(x?.message))?.[1] || erro(x) } }; } },
    async executar(msg, a) {`); fs.writeFileSync(f, s);
fs.writeFileSync(path.join(d, "missao.mjs"), `export const ETAPAS = {\n    items: { type: "object", additionalProperties: false, required: ["titulo", "objetivo"], properties: {\n      titulo: { type: "string" }, objetivo: { type: "string" } } } };
export const pareceMissao = (t) => /^(?:sua|esta e a sua) missao\\b/i.test(String(t).normalize("NFD").replace(/[\\u0300-\\u036f]/g, ""));
export function limpar(etapas) {\n  const limpas = etapas.map(x => ({ titulo: String(x?.titulo || "").trim(), objetivo: String(x?.objetivo || "").trim() }));\n  return limpas; }
export function planoEntregaUnica(texto, etapas) {\n  if (!/entrega unica|uma so entrega/i.test(String(texto).normalize("NFD").replace(/[\\u0300-\\u036f]/g, ""))) return null;\n  return { unica: true, etapas: [{ titulo: etapas[0].titulo, objetivo: etapas.map((e) => e.objetivo).join(" ") }] }; }\n`);
