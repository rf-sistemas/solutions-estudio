// D2 · encaixe da integridade da missão na função joana-integral-tst EM USO. LABORATÓRIO: só gera arquivos; não implanta.
// node encaixar.mjs <pasta da função em uso (Edge v28)> <pasta nova>. A base privada não está neste repositório: cada âncora tem de casar UMA vez, senão PARA sem gravar nada. O sha256 da base usada sai no fim, para o D3 conferir.
import fs from "node:fs"; import path from "node:path"; import crypto from "node:crypto";
const [de, para] = process.argv.slice(2); if (!de || !para) { console.error("uso: node encaixar.mjs <de> <para>"); process.exit(2); }
if (path.resolve(de) === path.resolve(para) || fs.existsSync(para)) { console.error("PARAR: a pasta de saída tem de ser nova"); process.exit(2); }
export const TROCAS = {
  "missao.mjs": [
    // a etapa pode dizer o que aproveita. Obrigatória e anulável, como o modo estrito do esquema exige
    ['required: ["titulo", "objetivo"], properties: {', 'required: ["titulo", "objetivo", "referencia"], properties: { referencia: { type: ["string", "null"], description: "código TSK-… ou ORD-… que o titular CITOU e mandou aproveitar nesta etapa; null quando a etapa é trabalho novo. Nunca invente nem deduza um código" },'],
    ['objetivo: String(x?.objetivo || "").trim() }));', 'objetivo: String(x?.objetivo || "").trim(), referencia: String(x?.referencia || "").trim().toUpperCase() || null }));'],
  ],
  "encaminhar.mjs": [
    ['import { bahia } from "./nucleo.mjs";', 'import { bahia } from "./nucleo.mjs"; import { pararMissao, resultadoParada, reciboParada } from "./parada.mjs";   // D2: parada dirigida da missão'],
    // antes da leitura comum: a parada grava o veto dela e a leitura desta mensagem na mesma transação
    ["const deMissao = sm?.status === 200 ?", "const parMis = conf || falta ? null : await pararMissao(rpc, msg, texto); if (parMis?.estado === \"parada\") { e.resultado = resultadoParada(parMis); return e; }\n      const deMissao = sm?.status === 200 ?"],
    // não parou: a leitura comum já foi gravada; a resposta é só a do registro, junto do que a leitura tiver suspendido
    ["const dizer = (x) => {", "if (parMis) { e.resultado = { ...resultadoParada(parMis), ...(tambem ? { tambem: { suspensao: tambem } } : {}) }; return e; }\n      const dizer = (x) => {"],
    ["if (r.escolher) return", "if (r.paradaMissao) return reciboParada(r.paradaMissao); if (r.escolher) return"],
  ],
};
if (fs.existsSync(path.join(de, "parada.mjs"))) { console.error("PARAR: já encaixado"); process.exit(1); }
const novo = {}, base = {}; for (const [f, l] of Object.entries(TROCAS)) { const arq = path.join(de, f); if (!fs.existsSync(arq)) { console.error("PARAR: falta " + f); process.exit(1); }
  let s = fs.readFileSync(arq, "utf8"); base[f] = crypto.createHash("sha256").update(s).digest("hex");
  for (const [a, b] of l) { const k = s.split(a).length - 1; if (k !== 1) { console.error(`PARAR: ${f}: "${a.slice(0, 60)}" casou ${k}, esperado 1`); process.exit(1); } s = s.split(a).join(b); } novo[f] = s; }
fs.cpSync(de, para, { recursive: true }); for (const [f, s] of Object.entries(novo)) fs.writeFileSync(path.join(para, f), s);
fs.copyFileSync(path.join(import.meta.dirname, "parada.mjs"), path.join(para, "parada.mjs")); console.log("encaixado em " + para + "\nbase: " + JSON.stringify(base));
