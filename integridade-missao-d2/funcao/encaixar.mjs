// D2 · encaixe da integridade da missão na função joana-integral-tst EM USO. LABORATÓRIO: só gera arquivos; não implanta.
// node encaixar.mjs <pasta da função em uso (Edge v28)> <pasta nova>. A base privada não está neste repositório: cada âncora tem de casar UMA vez, senão PARA sem gravar nada. O sha256 da base usada sai no fim, para o D3 conferir.
import fs from "node:fs"; import path from "node:path"; import crypto from "node:crypto"; import { spawnSync } from "node:child_process";
const [de, para] = process.argv.slice(2); if (!de || !para) { console.error("uso: node encaixar.mjs <de> <para>"); process.exit(2); }
if (path.resolve(de) === path.resolve(para) || fs.existsSync(para)) { console.error("PARAR: a pasta de saída tem de ser nova"); process.exit(2); }
// [âncora, troca]. Âncora texto: casa uma vez. Âncora regex: casa uma vez, ou uma ou mais com o terceiro campo "varias"
export const TROCAS = {
  "missao.mjs": [
    // a etapa pode dizer o que aproveita. Obrigatória e anulável, como o modo estrito do esquema exige
    ['required: ["titulo", "objetivo"], properties: {', 'required: ["titulo", "objetivo", "referencia"], properties: { referencia: { type: ["string", "null"], description: "código TSK-… ou ORD-… que o titular CITOU e mandou aproveitar nesta etapa; null quando a etapa é trabalho novo. Nunca invente nem deduza um código" },'],
    ['objetivo: String(x?.objetivo || "").trim() }));', 'objetivo: String(x?.objetivo || "").trim(), referencia: String(x?.referencia || "").trim().toUpperCase() || null }));'],
    // C2: planoEntregaUnica devolve {titulo, objetivo}. A original fica intacta, com o nome terminado em Base; o embrulho devolve a referência. Aceita function ou const
    [/^(export )?(async function|function|const) planoEntregaUnica\b/gm, (_, exp, tipo) => { exporta = exp || ""; return `${tipo} planoEntregaUnicaBase`; }],
  ],
  "encaminhar.mjs": [
    // C1: import em linha PRÓPRIA, antes da linha do núcleo. Nada é posto depois da âncora: na função com o D2 a mesma linha segue com o import de destino.mjs
    [/^import \{ bahia \} from "\.\/nucleo\.mjs";/gm, (a) => `import { pararMissao, resultadoParada, reciboParada } from "./parada.mjs";   // D2: parada dirigida da missão\n${a}`],
    // antes da leitura comum: a parada grava o veto dela e a leitura desta mensagem na mesma transação
    ["const deMissao = sm?.status === 200 ?", "const parMis = conf || falta ? null : await pararMissao(rpc, msg, texto); if (parMis?.estado === \"parada\") { e.resultado = resultadoParada(parMis); return e; }\n      const deMissao = sm?.status === 200 ?"],
    // não parou: a leitura comum já foi gravada; a resposta é só a do registro, junto do que a leitura tiver suspendido
    ["const dizer = (x) => {", "if (parMis) { e.resultado = { ...resultadoParada(parMis), ...(tambem ? { tambem: { suspensao: tambem } } : {}) }; return e; }\n      const dizer = (x) => {"],
    ["if (r.escolher) return", "if (r.paradaMissao) return reciboParada(r.paradaMissao); if (r.escolher) return"],
    // C2: missao() remonta cada etapa ao chamar a porta: "(x) => ({ titulo: …, objetivo: …". A referência entra em cada remontagem
    [/\(?\b(\w+)\)?\s*=>\s*\(\{\s*(?=titulo:[^{}]*?\bobjetivo:)/g, (a, x) => `${a}referencia: ${x}?.referencia ?? null, `, "varias"],
  ],
};
let exporta = null; const NOVOS = ["parada.mjs", "referencia.mjs"];
if (NOVOS.some((f) => fs.existsSync(path.join(de, f)))) { console.error("PARAR: já encaixado"); process.exit(1); }
const novo = {}, base = {}, casou = {}; for (const [f, l] of Object.entries(TROCAS)) { const arq = path.join(de, f); if (!fs.existsSync(arq)) { console.error("PARAR: falta " + f); process.exit(1); }
  let s = fs.readFileSync(arq, "utf8"); base[f] = crypto.createHash("sha256").update(s).digest("hex"); casou[f] = [];
  for (const [a, b, varias] of l) { const re = a instanceof RegExp, k = re ? [...s.matchAll(a)].length : s.split(a).length - 1; casou[f].push(k);
    if (varias ? k < 1 : k !== 1) { console.error(`PARAR: ${f}: "${String(a).slice(0, 60)}" casou ${k}, esperado ${varias ? "1 ou mais" : 1}`); process.exit(1); } s = re ? s.replace(a, b) : s.split(a).join(b); } novo[f] = s; }
novo["missao.mjs"] = `import { comReferencia } from "./referencia.mjs";   // D2: a referência atravessa a entrega única\n${novo["missao.mjs"].replace(/\n*$/, "\n")}${exporta}const planoEntregaUnica = comReferencia(planoEntregaUnicaBase);\n`;
fs.cpSync(de, para, { recursive: true }); for (const [f, s] of Object.entries(novo)) fs.writeFileSync(path.join(para, f), s); for (const f of NOVOS) fs.copyFileSync(path.join(import.meta.dirname, f), path.join(para, f));
// a prova do encaixe é lida pelo próprio Node: cada arquivo trocado compila e continua importando TUDO o que importava (foi assim que o import de destino.mjs sumiu dentro de um comentário)
const ler = `import vm from "node:vm";import fs from "node:fs";const r={};for(const f of process.argv.slice(1))r[f]=new vm.SourceTextModule(fs.readFileSync(f,"utf8"),{identifier:f}).dependencySpecifiers;console.log(JSON.stringify(r))`, fs2 = Object.keys(TROCAS);
const v = spawnSync(process.execPath, ["--experimental-vm-modules", "--no-warnings", "--input-type=module", "-e", ler, ...fs2.flatMap((f) => [path.join(de, f), path.join(para, f)])], { encoding: "utf8" });
let falta = v.status === 0 ? [] : ["não compila: " + v.stderr.trim().split("\n").slice(0, 5).join(" ")]; if (!falta.length) { const d = JSON.parse(v.stdout); falta = fs2.flatMap((f) => d[path.join(de, f)].filter((i) => !d[path.join(para, f)].includes(i)).map((i) => `${f} deixou de importar ${i}`)); }
if (falta.length) { fs.rmSync(para, { recursive: true, force: true }); console.error("PARAR: " + falta.join("; ")); process.exit(1); }
console.log("encaixado em " + para + "\nbase: " + JSON.stringify(base) + "\ncasou: " + JSON.stringify(casou));
