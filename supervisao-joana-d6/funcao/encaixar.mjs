// Gera a função da Joana nativa com a supervisão: node encaixar.mjs <pasta da função em uso> <pasta nova>. Mexe só no index.ts (3 pontos) e acrescenta supervisao.mjs.
// Base aceita: o index.ts da v30 no ar (o mesmo arquivo, byte a byte, da v24), sozinho, com a C1–C3 do D1 (que não altera o index.ts) ou com o vínculo do D4 (que altera 2 linhas). Qualquer outro = PARA, sem gravar nada.
// Ordem: primeiro a C1–C3, que só aceita a v30 exata; depois a supervisão e o vínculo, em qualquer ordem.
import fs from "node:fs"; import path from "node:path"; import crypto from "node:crypto";
const [de, para] = process.argv.slice(2); if (!de || !para) { console.error("uso: node encaixar.mjs <de> <para>"); process.exit(2); }
if (path.resolve(de) === path.resolve(para)) { console.error("PARAR: a saída não pode ser a pasta de origem"); process.exit(2); }
if (fs.existsSync(para) && fs.readdirSync(para).length) { console.error("PARAR: a pasta nova já tem arquivos"); process.exit(3); }
if (fs.existsSync(path.join(de, "supervisao.mjs"))) { console.error("PARAR: a supervisão já está encaixada"); process.exit(1); }
const V30 = "8cf8cc054286f5c85abd69f9376b292011054be14442b2fa1c82793baa8f360a", h = (t) => crypto.createHash("sha256").update(t).digest("hex");
let s = fs.readFileSync(path.join(de, "index.ts"), "utf8");
// as 2 linhas do vínculo são desfeitas só para conferir o resto
const semVinculo = (t) => t.replace(/^import \{ comVinculo \} from "\.\/vinculo\.mjs";.*\n/m, "").replace(/comVinculo\(\{ protocolo: m\.protocolo, seq: m\.seq \}, (\{.*\})\)\)\)$/m, "$1))");
const vinculo = fs.existsSync(path.join(de, "vinculo.mjs"));
if (h(vinculo ? semVinculo(s) : s) !== V30) { console.error(`PARAR: o index.ts não é o da v30, com ou sem o vínculo do D4 (${h(s).slice(0, 12)}); refazer a conferência`); process.exit(1); }
const T = [
  ['import { criarEmissorCiclo } from "./emissor-ciclo.mjs";\n', 'import { criarEmissorCiclo } from "./emissor-ciclo.mjs";\nimport { criarSupervisao, criarEmissorSupervisao, VERSAO_SUPERVISAO } from "./supervisao.mjs";   // D6: supervisão (precisa de supervisao.sql; desligada, nada muda)\n'],
  ["const autoria = portaAutoriaGitHub(", 'const emitirSupervisao = criarEmissorSupervisao({ K, contexto, acionar, centralComTravas, conferirRoteamento, central: porta("pts_central"), centralD4: porta("pts_central_d4"), chave: Deno.env.get("JOANA_ORD_CHAVE"), chaveId: Deno.env.get("JOANA_ORD_CHAVE_ID") || "j1" });\nconst autoria = portaAutoriaGitHub('],
  ["  if (Number.isInteger(m?.retorno) && m.retorno > 0) {", `  if (m?.rodada === "supervisao") {   // D6: ordem parada com algo a assinar. Sem modelo; o banco confere o segredo e decide
    const ts = criarSupervisao({ rpc: async (fn: string, args: Record<string, unknown>) => { const r = await admin.rpc(fn, args); if (r.error) throw new Error(r.error.message); return r.data; }, segredo, emitir: emitirSupervisao })()
      .then((r: any) => console.log(JSON.stringify({ v: VERSAO_SUPERVISAO, rodada: r }))).catch((e) => console.log(JSON.stringify({ v: VERSAO_SUPERVISAO, erro: String(e?.message || e).slice(0, 200) })));
    // @ts-ignore EdgeRuntime existe no Supabase
    if (typeof EdgeRuntime !== "undefined") EdgeRuntime.waitUntil(ts); else await ts; return new Response(JSON.stringify({ aceito: true }), { status: 202 });
  }
  if (Number.isInteger(m?.retorno) && m.retorno > 0) {`]];
for (const [a, b] of T) { const k = s.split(a).length - 1; if (k !== 1) { console.error(`PARAR: "${a.slice(0, 60)}" casou ${k}, esperado 1`); process.exit(1); } s = s.split(a).join(b); }
fs.mkdirSync(para, { recursive: true }); for (const f of fs.readdirSync(de)) if (fs.statSync(path.join(de, f)).isFile()) fs.copyFileSync(path.join(de, f), path.join(para, f));
fs.writeFileSync(path.join(para, "index.ts"), s); fs.copyFileSync(path.join(import.meta.dirname, "supervisao.mjs"), path.join(para, "supervisao.mjs")); console.log("encaixado em " + para);
