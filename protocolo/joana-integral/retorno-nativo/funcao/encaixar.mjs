// Gera a função completa do Estúdio com o retorno: copia a pasta v183/funcao da base (r9.1 ou r9.2) e encaixa 4 trechos no index.ts. Nenhum outro arquivo da base muda.
//   node encaixar.mjs <pasta v183/funcao da base> <destino novo>     âncora ausente ou repetida = PARAR, nada é gravado
import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";
const [base, destino] = process.argv.slice(2), aqui = path.dirname(fileURLToPath(import.meta.url));
if (!base || !destino) { console.error("uso: node encaixar.mjs <v183/funcao> <destino novo>"); process.exit(2); }
if (fs.existsSync(destino) && fs.readdirSync(destino).length) { console.error("PARAR: o destino já tem arquivos"); process.exit(3); }
const troca = [
  ['import { criarEmissor } from "./emissor.mjs";\n', (a) => a + 'import { criarRetorno, VERSAO_RETORNO } from "./retorno.mjs";\nimport { criarEmissorCiclo } from "./emissor-ciclo.mjs";\n// V-6: a mesma porta de autoria do mcp-estudio, no mesmo commit; sem token ou sem as identidades confirmadas pelo Renato ela falha fechado\nimport { portaAutoriaGitHub } from "https://raw.githubusercontent.com/rf-sistemas/solutions-estudio/916b55facd3a19de0a9e8828d993780d8db20876/autonomia-d4/coordenacao/autoria-github.mjs";\n'],
  ['\nDeno.serve(async (req) => {\n', (a) => `const emitirCiclo = criarEmissorCiclo({ K, contexto, acionar, centralComTravas, conferirRoteamento, central: porta("pts_central"), centralD4: porta("pts_central_d4"), chave: Deno.env.get("JOANA_ORD_CHAVE"), chaveId: Deno.env.get("JOANA_ORD_CHAVE_ID") || "j1" });
const autoria = portaAutoriaGitHub({ token: Deno.env.get("D4_AUTORIA_GITHUB_LEITURA") ?? undefined, repos: ["rf-sistemas/solutions-estudio"],
  identidades: (() => { try { return JSON.parse(Deno.env.get("D4_AUTORIA_IDENTIDADES_D3") ?? "null"); } catch { return null; } })() } as any);
` + a],
  ['  const m = await req.json().catch(() => null);\n', (a) => a + `  if (Number.isInteger(m?.retorno) && m.retorno > 0) {   // evento da Central (retorno nativo): sem modelo e sem resposta à conversa; o banco confere o segredo
    const tr = criarRetorno({ rpc: async (fn: string, args: Record<string, unknown>) => { const r = await admin.rpc(fn, args); if (r.error) throw new Error(r.error.message); return r.data; }, segredo, emitir: emitirCiclo, autoria })(m.retorno)
      .then((r: any) => console.log(JSON.stringify({ v: VERSAO_RETORNO, atividade: m.retorno, feito: r.feito, status: r.status, estado: r.item?.estado ?? null, decisao: r.item?.decisao ?? null, codigo: r.item?.codigo ?? null, ordem: r.item?.ordem ?? null })))
      .catch((e) => console.log(JSON.stringify({ v: VERSAO_RETORNO, atividade: m.retorno, erro: String(e?.message || e).slice(0, 200) })));
    // @ts-ignore EdgeRuntime existe no Supabase
    if (typeof EdgeRuntime !== "undefined") EdgeRuntime.waitUntil(tr); else await tr;
    return new Response(JSON.stringify({ aceito: true }), { status: 202, headers: { "content-type": "application/json" } });
  }
`],
];
let t = fs.readFileSync(path.join(base, "index.ts"), "utf8");
for (const [a, f] of troca) { if (t.split(a).length !== 2) { console.error("PARAR: âncora ausente ou repetida no index.ts: " + a.trim().slice(0, 60)); process.exit(4); } t = t.replace(a, () => f(a)); }
fs.mkdirSync(destino, { recursive: true });
for (const n of fs.readdirSync(base)) if (n !== "index.ts") fs.copyFileSync(path.join(base, n), path.join(destino, n));
for (const n of ["retorno.mjs", "emissor-ciclo.mjs"]) fs.copyFileSync(path.join(aqui, n), path.join(destino, n));
fs.writeFileSync(path.join(destino, "index.ts"), t); console.log("encaixado em " + destino);
