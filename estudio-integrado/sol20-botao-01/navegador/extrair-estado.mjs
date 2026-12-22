// D8 · extrai do retrato (banco.sql da Central do D4) o estado que a réplica em JavaScript (banco-js.mjs) precisa.
// Roda no Node com o PGlite (o mesmo Postgres em WebAssembly do laboratório), carrega o SQL REAL do D4 e lê com o próprio SQL do D4:
// a tarefa, a cadeia de eventos, as decisões, a âncora, a configuração e o conteúdo da Central (pts_hml.d4_conteudo_central).
// Uso: node navegador/extrair-estado.mjs <retrato com banco.sql> [<estado.json>]   (PGlite em NAV_PGLITE, padrão o node_modules do canal-d4)
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const AQUI = dirname(fileURLToPath(import.meta.url));
const [RETRATO, SAIDA = join(process.argv[2] ?? ".", "estado.json")] = process.argv.slice(2);
if (!RETRATO) { console.error("uso: extrair-estado.mjs <retrato> [<estado.json>]"); process.exit(2); }
const PG = process.env.NAV_PGLITE || resolve(AQUI, "../../canal-d4/node_modules/@electric-sql/pglite/dist");
const { PGlite } = await import(pathToFileURL(join(PG, "index.js")).href);
const { pgcrypto } = await import(pathToFileURL(join(PG, "contrib/pgcrypto.js")).href);

const db = await PGlite.create({ extensions: { pgcrypto } });
await db.exec("create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;");
await db.exec(readFileSync(join(RETRATO, "banco.sql"), "utf8"));
const linhas = async (q) => (await db.query(q)).rows;
// linhas como o próprio Postgres as serializa em jsonb (horários com microssegundos, como o banco devolve nas respostas)
const jsonbs = async (q) => (await db.query(`select to_jsonb(x) j from (${q}) x`)).rows.map((r) => r.j);
const valor = async (q) => (await linhas(q))[0]?.v ?? null;

const estado = {
  formato: "ESTADO-BANCO-D8/1",
  origem: "retrato do laboratório do D8 (SQL real da Central do D4), lido pelo próprio SQL do D4",
  tarefas: (await jsonbs("select id, projeto, estado, seq, executor, revisor, bloqueio, evidencias, custo_usd::float8 custo_usd, tentativas, reprovacoes_auditoria from pts_hml.tarefas order by id")),
  // dados_txt = dados::text do Postgres, para a réplica conferir que serializa o jsonb igual (o hash da cadeia depende disso)
  eventos: (await jsonbs("select tarefa, seq, tipo, dados, dados::text dados_txt, por, emissor, gravado_em, sha256, sha256_anterior from pts_hml.eventos order by tarefa, seq")),
  decisoes: (await jsonbs("select * from pts_hml.decisoes order by id")),
  apresentacoes: (await jsonbs("select * from pts_hml.d4_apresentacoes order by emitida_em")),
  ancora: (await jsonbs("select epoca, cabeca, n, usos, chave from pts_hml.ancora_estado where id = 1"))[0] ?? null,
  ancora_usos: (await jsonbs("select epoca, prova, cabeca_anterior, tarefa, seq, decisao, uso from pts_hml.ancora_usos order by n")),
  emissores: (await jsonbs("select id, ativo, agentes, projetos, pode_humano, pode_orquestrar from pts_hml.emissores order by id")),
  operadores: (await jsonbs("select lower(email) email, ativo from public.operadores")),
  cfg: {
    humanos: await valor("select pts_hml.cfg('humanos') v"),
    humanos_email: await valor("select pts_hml.cfg('humanos_email') v"),
    ancora_desde: await valor("select pts_hml.cfg('ancora_desde') #>> '{}' v"),
    ancora_v5_desde: await valor("select pts_hml.cfg('ancora_v5_desde') v"),
    taxa_min_anonimo: await valor("select (pts_hml.cfg('taxa_min_anonimo'))::text::int v"),
    janela_relogio_min: await valor("select (pts_hml.cfg('janela_relogio_min'))::text::int v"),
  },
  // a Central (ordens e atividade) não muda no navegador: o conteúdo de cada tarefa é lido uma vez, pelo SQL do D4
  central: Object.fromEntries((await linhas("select id, pts_hml.d4_conteudo_central(id) c from pts_hml.tarefas")).map((r) => [r.id, r.c])),
  custodia_aceites: (await jsonbs("select impressao, anterior, chave, em from pts_hml.custodia_aceites order by id")),
};
await db.close();
writeFileSync(SAIDA, JSON.stringify(estado, null, 1));
console.log("estado em", SAIDA, "·", estado.eventos.length, "eventos,", estado.decisoes.length, "decisões");
