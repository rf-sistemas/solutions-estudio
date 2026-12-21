// Apoio dos testes do canal da Joana (D8): o laboratório inteiro em Node, com o banco v4 do D4 no Postgres 16 DESCARTÁVEL (D4_PSQL,
// montado por bin/banco-laboratorio.sh) ou no PGlite (mesmo SQL exportado). Nunca toca banco real.
import { execFileSync, execSync } from "node:child_process";
import { readFileSync, existsSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { createRequire } from "node:module";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { criarAnfitriao, sessoesLaboratorio, armazemMemoria } from "../anfitriao-rota.mjs";
import { montarCanal } from "../montar-canal.mjs";
import { criarPonteFila } from "../ponte-fila.mjs";
import { criarEquipe } from "../equipe-laboratorio.mjs";

export const AQUI = dirname(fileURLToPath(import.meta.url));
export const CANAL = resolve(AQUI, "..");
const ALH = join(CANAL, ".alheios");
if (!existsSync(join(ALH, "joana-estudio-d4"))) execFileSync("node", [join(CANAL, "alheios.mjs"), ALH], { stdio: "ignore" });
export const D4 = {
  ...(await import(join(ALH, "joana-estudio-d4/nucleo/cliente-estudio.mjs"))),
  ...(await import(join(ALH, "joana-estudio-d4/adaptador/canal-joana-d4.mjs"))),
  ...(await import(join(ALH, "joana-estudio-d4/rota/estudio-joana.mjs"))),
  ...(await import(join(ALH, "joana-estudio-d4/mcp/joana-estudio.mjs"))),
  ...(await import(join(ALH, "joana-estudio-d4/rota/conferir-cadastro.mjs"))),   // v4 (B-1)
};
const req = createRequire(import.meta.url);
export const I6 = req(join(ALH, "aprovacao-visual/anexos/integridade-anexos.js"));
export const ClienteEstudio = req(join(CANAL, "../cliente-estudio.js"));
export const Pessoas = req(join(CANAL, "pessoas-laboratorio.js"));
export const ORIGEM = "http://estudio.laboratorio.invalid";
export const aleatorio = (n) => new Uint8Array(randomBytes(n));

/** banco no Postgres 16 descartável, pelas mesmas chamadas psql que o apoio do D4 usa (parâmetros como literais dollar-quoted) */
export function bancoPsql(psql = process.env.D4_PSQL, db = process.env.D8_DB || "d8lab") {
  if (!psql) throw new Error("rode por bin/rodar-testes.sh (D4_PSQL ausente)");
  const lit = (v) => { const s = String(v); let tag = "q"; while (s.includes("$" + tag + "$")) tag += "q"; return `$${tag}$${s}$${tag}$`; };
  const run = (q) => execSync(`${psql} -d ${db} -At -q -v ON_ERROR_STOP=1 -f -`, { input: "set pts_hml.fixture_local = on;\n" + q, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] }).trim();
  const sql = async (q, p = []) => {
    const t = q.replace(/\$(\d+)/g, (_, i) => lit(p[Number(i) - 1]));
    return JSON.parse(run(`select coalesce(json_agg(t), '[]') from (${t}) t;`).split("\n").pop());
  };
  const rpc = async (op, p = {}) => (await sql("select public.estudio_joana($1, $2::jsonb) as r", [op, JSON.stringify(p)]))[0].r;
  /** comando com escrita fora de subconsulta (INSERT … RETURNING): devolve a última linha de saída */
  const exec = async (q, p = []) => run(q.replace(/\$(\d+)/g, (_, i) => lit(p[Number(i) - 1])) + ";").split("\n").pop();
  return { sql, rpc, exec, nome: "Postgres 16 descartável (" + db + ")" };
}

/** o mesmo banco no PGlite (o que a prévia carrega no navegador) */
export async function bancoPGlite() {
  const { PGlite } = await import(join(CANAL, "node_modules/@electric-sql/pglite/dist/index.js"));
  const { pgcrypto } = await import(join(CANAL, "node_modules/@electric-sql/pglite/dist/contrib/pgcrypto.js"));
  const { abrirBanco } = await import("../banco-pglite.mjs");
  const b = await abrirBanco({ PGlite, pgcrypto, sqlInicial: async () => readFileSync(join(CANAL, ".banco/banco-v4-previa.sql"), "utf8") });
  return { ...b, nome: "PGlite (prévia)" };
}

/** um "Storage" do navegador em memória (para a fila do D8 e a guarda do D4) */
export function armazenamento() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), get length() { return m.size; }, _m: m };
}

/** laboratório completo sobre um banco: anfitrião, sessões, armazém, equipe e pessoas (cada uma com o seu aparelho) */
export function laboratorio(banco) {
  const armazem = armazemMemoria();
  const sessoes = sessoesLaboratorio({ pessoas: Pessoas.PESSOAS, aleatorio });
  const registro = [];
  const atender = criarAnfitriao({ rota: D4.rotaEstudioJoana, sessoes, rpc: banco.rpc, armazem, cadastro: D4.criarConferenciaCadastro(banco.rpc, Pessoas.CHAVE_LABORATORIO), origens: [ORIGEM], registrar: (x) => registro.push(x) });
  const equipe = criarEquipe({ sql: banco.sql, rpc: banco.rpc, ferramentasJoanaEstudio: D4.ferramentasJoanaEstudio, armazem, aleatorio });
  const outro = { aplicar: async (_u, _k, acao) => ({ ok: true, outro: acao }) };   // o núcleo do Estúdio (não é o assunto aqui)
  /** aparelho = um navegador (localStorage + IndexedDB); várias abas do mesmo aparelho compartilham o aparelho */
  function aparelho() {
    const ls = armazenamento(), arquivos = new Map();
    const guarda = { ler: (k) => { const v = ls.getItem("d4:" + k); return v == null ? null : JSON.parse(v); }, pôr: (k, v) => (v === null ? ls.removeItem("d4:" + k) : ls.setItem("d4:" + k, JSON.stringify(v))) };
    const Anexos = { async guardar(f, print = false) { const b = new Uint8Array(await f.arrayBuffer()); const sha256 = await I6.sha256(b); arquivos.set(sha256, b); return { sha256, nome: f.name, tipo: f.type, tamanho: b.length, print }; },
      async ler(sha) { return arquivos.has(sha) ? { blob: new Blob([arquivos.get(sha)]), meta: {} } : null; } };
    return { ls, guarda, arquivos, Anexos };
  }
  /** uma aba de uma pessoa logada num aparelho */
  function aba(u, ap = aparelho(), { rede = { ok: true } } = {}) {
    const token = sessoes.entrar(u, u + " (fictício)");
    const { cliente, canal, chamar } = montarCanal({ d4: D4, atender, token: () => token, origem: ORIGEM, guarda: ap.guarda, lerArquivo: async (s) => ap.arquivos.get(s) || null, aleatorio, rede: () => rede.ok });
    const ponte = criarPonteFila({ canal, cliente, outro, pessoaDe: (x) => x, lerArquivo: async (s) => ap.arquivos.get(s) || null, hashD6: typeof D4.hashDoDataUrl === "function" ? "texto" : "bytes" });
    const fila = ClienteEstudio.criarCliente({ servidor: ponte, armazenamento: ap.ls, online: () => rede.ok });
    return { u, ap, token, cliente, canal, chamar, ponte, fila, rede };
  }
  return { banco, armazem, sessoes, atender, equipe, registro, aparelho, aba };
}
