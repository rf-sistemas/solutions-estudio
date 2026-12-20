// D8 · Demanda nº 20 · canal da Joana — SERVIDOR DO LABORATÓRIO (só 127.0.0.1, só dados fictícios).
// Serve a prévia montada e, no MESMO endereço, a rota autenticada do Estúdio (/estudio/v1/… → anfitrião do D8 → rota do D4 @9835cf8)
// sobre o banco v4 do D4 num Postgres 16 DESCARTÁVEL (quando D4_PSQL está no ambiente, via bin/banco-laboratorio.sh) ou no PGlite.
// A tela usa este caminho com ?canal=d4&lab=servidor: as chamadas viram HTTP de verdade (Origin e Authorization do navegador).
// Uso (da raiz do repositório):
//   node estudio-integrado/bin/montar-previa.mjs /tmp/previa
//   [source estudio-integrado/canal-d4/bin/banco-laboratorio.sh]      # opcional: Postgres 16 descartável em vez do PGlite
//   node estudio-integrado/canal-d4/bin/laboratorio.mjs /tmp/previa [porta]
//   → http://127.0.0.1:<porta>/estudio-integrado/index.html?canal=d4&lab=servidor&novo=1&como=func02&vista=laboratorio
// /laboratorio/entrar e /laboratorio/equipe existem SÓ aqui (login fictício e a equipe simulada); não fazem parte da proposta real.
import { createServer } from "node:http";
import { readFileSync, existsSync, statSync } from "node:fs";
import { join, normalize, extname, resolve } from "node:path";
import { criarAnfitriao, sessoesLaboratorio, armazemMemoria, BASE, CORPO_MAX } from "../anfitriao-rota.mjs";
import { criarEquipe } from "../equipe-laboratorio.mjs";
import { D4, Pessoas, aleatorio, bancoPsql, bancoPGlite } from "../teste/apoio.mjs";

const PREVIA = resolve(process.argv[2] || "");
if (!process.argv[2] || !existsSync(join(PREVIA, "estudio-integrado/index.html"))) { console.error("uso: laboratorio.mjs <pasta da prévia montada> [porta]"); process.exit(2); }
const PORTA = Number(process.argv[3] || 8787);
const banco = process.env.D4_PSQL ? bancoPsql() : await bancoPGlite();
const ORIGEM = `http://127.0.0.1:${PORTA}`;
const registro = [], armazem = armazemMemoria();
const sessoes = sessoesLaboratorio({ pessoas: Pessoas.PESSOAS, aleatorio });
const atender = criarAnfitriao({ rota: D4.rotaEstudioJoana, sessoes, rpc: banco.rpc, armazem, cadastro: D4.criarConferenciaCadastro(banco.rpc, Pessoas.CHAVE_LABORATORIO), origens: [ORIGEM, `http://localhost:${PORTA}`], registrar: (x) => { registro.push(x); console.log(`${x.em}  ${x.status}  ${x.metodo} ${x.caminho}`); } });
const equipe = criarEquipe({ sql: banco.sql, rpc: banco.rpc, ferramentasJoanaEstudio: D4.ferramentasJoanaEstudio, armazem, aleatorio });
const ACOES_EQUIPE = new Set(["listar", "caixa", "pedido", "responder", "encaminhar", "anexo", "executar", "impedimento", "entregar", "revisar", "pedidosMotor", "cadeia"]);
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml",
  ".json": "application/json", ".webmanifest": "application/manifest+json", ".wasm": "application/wasm", ".sql": "text/plain; charset=utf-8", ".data": "application/octet-stream", ".gz": "application/gzip" };

const lerCorpo = (q) => new Promise((ok, falha) => { const b = []; let n = 0; q.on("data", (c) => { n += c.length; if (n > CORPO_MAX + 1024) { q.destroy(); falha(new Error("grande")); } else b.push(c); }); q.on("end", () => ok(Buffer.concat(b).toString("utf8"))); q.on("error", falha); });
const json = (r, status, corpo) => { r.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" }); r.end(JSON.stringify(corpo)); };
const doLaboratorio = (q) => (q.headers.origin || ORIGEM) === ORIGEM || q.headers.origin === `http://localhost:${PORTA}`;

const srv = createServer(async (q, r) => {
  const url = new URL(q.url, ORIGEM);
  try {
    if (url.pathname.startsWith(BASE)) {
      const corpo = q.method === "POST" ? await lerCorpo(q) : null;
      const x = await atender({ metodo: q.method, url: url.pathname + url.search, cabecalhos: q.headers, corpo });
      r.writeHead(x.status, x.cabecalhos); return r.end(JSON.stringify(x.corpo));
    }
    if (url.pathname === "/laboratorio/entrar" && q.method === "POST" && doLaboratorio(q)) {
      const { u, nome } = JSON.parse(await lerCorpo(q) || "{}");
      if (!Pessoas.PESSOAS[u]) return json(r, 404, { erro: "pessoa fictícia desconhecida" });
      return json(r, 200, { token: sessoes.entrar(u, String(nome || u).slice(0, 120)) });
    }
    if (url.pathname === "/laboratorio/equipe" && q.method === "POST" && doLaboratorio(q)) {
      const { acao, args } = JSON.parse(await lerCorpo(q) || "{}");
      if (!ACOES_EQUIPE.has(acao)) return json(r, 404, { erro: "ação da equipe desconhecida" });
      try { return json(r, 200, await equipe[acao](...(Array.isArray(args) ? args : []))); } catch (e) { return json(r, 422, { erro: String(e.message || e) }); }
    }
    if (url.pathname === "/laboratorio/registro" && q.method === "GET") return json(r, 200, registro.slice(-200));
    const f = join(PREVIA, normalize(decodeURIComponent(url.pathname)));
    if (!f.startsWith(PREVIA) || !existsSync(f) || !statSync(f).isFile()) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { "content-type": TIPOS[extname(f)] || "application/octet-stream" }); r.end(readFileSync(f));
  } catch (e) { json(r, 503, { erro: "laboratório indisponível" }); }
});
srv.listen(PORTA, "127.0.0.1", () => console.log(`laboratório do canal (banco: ${banco.nome}) em ${ORIGEM}/estudio-integrado/index.html?canal=d4&lab=servidor&novo=1&como=func02&vista=laboratorio`));
