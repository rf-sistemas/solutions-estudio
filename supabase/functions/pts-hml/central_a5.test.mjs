// Testes do patch A5 (ORD-20261216-QB798VR7) da peça central_v512.ts: O-1 sem URL/token sem falso consumo, O-2 redirect manual,
// O-3 503/529 sem prova de origem = sem retorno; integração com PG16 local DESCARTÁVEL (od015 + v5.11 + v5.12 + v5.13 + v5.15 proposta)
// e volta da v5.15. Node 22 (node --test). Integração só com PGHOST/PGPORT/PGDATABASE e A5_V515=1 (rodar.sh prepara). Nunca banco real.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
const arq = (rel) => readFileSync(new globalThis.URL(rel, import.meta.url), "utf8");
import { cicloFilaV512, fireCanal, origemComprovada } from "./central_v512.ts";

const URL = "https://api.anthropic.com/v1/claude_code/routines/trig_teste01/fire";
const envLigado = (k) => ({ CENTRAL_FILA_A1: "1", CENTRAL_FIRE_URL_DEV1_CLAUDE: URL, CENTRAL_FIRE_TOKEN_DEV1_CLAUDE: "tok-teste" })[k];
const H = (o) => ({ get: (k) => o[k.toLowerCase()] ?? null });
const ORD = (c) => ({ versao: "ORD/1", ordem_id: c, para: "dev1-claude" });
const G = (c, ac = 7, tipo = "claude_code_api") => ({ acionar: true, acionamento: ac, agente: "dev1-claude", tipo, ordem_id: c, ord: ORD(c), assinatura: { sig: "x" } });
const ERRO_API = '{"type":"error","error":{"type":"overloaded_error","message":"Overloaded"}}';

test("O-1: sem URL, sem token ou URL fora do formato → nada enviado, fila_resultado com nao_enviado (sem falso consumo)", async () => {
  const envs = [(k) => (k === "CENTRAL_FILA_A1" ? "1" : undefined),
    (k) => ({ CENTRAL_FILA_A1: "1", CENTRAL_FIRE_URL_DEV1_CLAUDE: URL })[k],
    (k) => ({ CENTRAL_FILA_A1: "1", CENTRAL_FIRE_TOKEN_DEV1_CLAUDE: "t" })[k],
    (k) => ({ CENTRAL_FILA_A1: "1", CENTRAL_FIRE_URL_DEV1_CLAUDE: "https://exemplo.invalid/fire", CENTRAL_FIRE_TOKEN_DEV1_CLAUDE: "t" })[k]];
  for (const env of envs) {
    const ops = []; let fires = 0;
    const r = await cicloFilaV512(async (op, p) => { ops.push([op, p]); return op === "fila_varrer" ? { disparar: [G("ORD-20261216-A5000001")] } : { status: 200 }; },
      { conferir: async () => ({ ok: true }), fetch: async () => { fires++; return { status: 200, text: async () => "" }; }, env });
    assert.equal(fires, 0);
    assert.equal(ops.at(-1)[0], "fila_resultado"); assert.equal(ops.at(-1)[1].nao_enviado, "true"); assert.equal(ops.at(-1)[1].status_http, 0);
    assert.match(ops.at(-1)[1].motivo, /nada enviado/);
    assert.equal(r.disparos[0].enviado, false);
  }
});

test("O-2: redirect manual — nunca segue; 3xx e opaqueredirect = retorno ambíguo (enviado=true, sem estorno no banco)", async () => {
  let init = null, chamadas = 0;
  for (const [resp, st] of [[{ status: 302, headers: H({ location: "https://outro.exemplo/x" }), text: async () => "" }, 302],
                            [{ status: 307, text: async () => "" }, 307], [{ status: 0, type: "opaqueredirect", text: async () => "" }, 0]]) {
    const f = await fireCanal(G("ORD-20261216-A5000002"), { env: envLigado, fetch: async (u, i) => { chamadas++; init = i; return resp; } });
    assert.equal(init.redirect, "manual"); assert.equal(f.enviado, true); assert.equal(f.status, st); assert.match(f.resposta, /redirecionamento não seguido/);
  }
  assert.equal(chamadas, 3, "uma chamada por disparo, nenhuma ao endereço do redirect");
});

test("O-3: 503/529 só valem como recusa com prova de origem; sem prova → status 0 com o status real no texto", async () => {
  const casos = [
    [{ status: 529, headers: H({ "request-id": "req_1" }), text: async () => ERRO_API }, 529],
    [{ status: 503, headers: H({ "request-id": "req_1" }), text: async () => ERRO_API }, 503],
    [{ status: 503, headers: H({}), text: async () => ERRO_API }, 0],                                  // sem request-id
    [{ status: 503, headers: H({ "request-id": "r" }), text: async () => "<html>Service Unavailable</html>" }, 0],   // corpo de proxy
    [{ status: 529, text: async () => "overloaded" }, 0],                                               // sem cabeçalhos
    [{ status: 504, headers: H({}), text: async () => "x" }, 504],                                      // outros status: inalterados
    [{ status: 200, text: async () => "ok" }, 200],
    [{ status: 404, headers: H({}), text: async () => "x" }, 404],
  ];
  for (const [resp, st] of casos) {
    const f = await fireCanal(G("ORD-20261216-A5000003"), { env: envLigado, fetch: async () => resp });
    assert.equal(f.status, st, JSON.stringify([resp.status, st]));
    if (st === 0) assert.match(f.resposta, new RegExp("HTTP " + resp.status + " sem prova de origem"));
  }
  assert.equal(origemComprovada("github_dispatch", 503, H({ "x-github-request-id": "A:B" }), "x"), true);
  assert.equal(origemComprovada("github_dispatch", 503, H({}), "x"), false);
  assert.equal(origemComprovada("outro", 529, H({ "request-id": "r" }), ERRO_API), false);
});

// ---------------------------------------------------------------- integração PG16 local (descartável) com a v5.15 proposta
const PG = process.env.PGHOST, V515 = process.env.A5_V515 === "1";
function sql(q, vars = {}) {
  const args = ["-X", "-At", "-v", "ON_ERROR_STOP=1", "-h", PG, "-p", process.env.PGPORT || "5432", "-U", process.env.PGUSER || "postgres", "-d", process.env.PGDATABASE || "postgres"];
  for (const [k, v] of Object.entries(vars)) args.push("-v", `${k}=${v}`);
  return execFileSync("psql", [...args, "-f", "-"], { input: q, encoding: "utf8" }).trim();
}
const rpcPg = async (op, p) => JSON.parse(sql("select public.pts_central(:'op', :'p'::jsonb);", { op, p: JSON.stringify(p) }));
const um = (q) => sql(q).split("\n").at(-1);

test("integração PG16 + v5.15: O-1 estorna sem falso consumo, O-2/O-3 ficam sem retorno (consumido, sem redisparo), chave desligada, volta da v5.15",
  { skip: !(PG && V515) }, async () => {
  sql(`select public.pts_central_janela('encerrar', '{"motivo":"teste A5"}');
    update pts_hml.acionamentos_central set em = em - interval '60 minutes';
    alter table pts_hml.janelas disable trigger janelas_imutavel; update pts_hml.janelas set inicio = inicio - interval '60 minutes'; alter table pts_hml.janelas enable trigger janelas_imutavel;
    select public.pts_central_janela('abrir', jsonb_build_object('ord', jsonb_build_object('ordem_id','ORD-20261216-A5JANELA'), 'assinatura', '{}'::jsonb,
      'humano','renato.couto','agentes', jsonb_build_object('dev1-claude', 8), 'fim', now() + interval '6 hours'));`);
  const emitir = (c) => rpcPg("emitir", { conferida: "true", origem: "joana_mcp", humano: "joana", prioridade: "normal", assinatura: { alg: "Ed25519", sig: "sig-" + c },
    ord: { versao: "ORD/1", ordem_id: c, para: "dev1-claude", tarefa: "TSK-20261213-DEV102", tipo: "executar", texto: "teste " + c, emissor: "joana", chave_id: "j1",
      classe: "hml_baixo_risco", expira_em: new Date(Date.now() + 10 * 3600e3).toISOString().replace(/\.\d+Z$/, "Z") } });
  const id = (c) => Number(um(`select id from pts_hml.ordens where ordem_id = '${c}'`));
  const consumo = () => Number(um(`select n from pts_hml._fila_consumo('dev1-claude', (select inicio from pts_hml.janelas where encerrada_em is null))`));
  const recente = () => sql(`insert into pts_hml.acionamentos_central (ordem, agente, resultado, status_http, em, tentativa) values ((select min(id) from pts_hml.ordens), 'dev1-claude', 'aceito', 200, now(), 9);`);
  const vencer = () => sql(`update pts_hml.fila_intervalo set liberada_em = now() - interval '1 second' where estado = 'pendente';
    update pts_hml.acionamentos_central set em = em - interval '11 minutes'; update pts_hml.ordens set proxima_em = now() - interval '1 second', aviso_espera = 'intervalo:' || (now() - interval '1 second') where aviso_espera like 'intervalo:%';`);
  const naFila = async (c) => { assert.equal((await emitir(c)).status, 201); recente(); const r = await rpcPg("acionar_checar", { id: id(c) }); assert.equal(r.fila, true, JSON.stringify(r)); };
  const conf = async () => ({ ok: true });
  let fires = 0;

  // O-1: canal sem token → nada enviado, estorno, impedida (motivo canal), consumo igual ao de antes da varredura
  await naFila("ORD-20261216-A5SEMTOK"); vencer();
  const c0 = consumo();
  const r1 = await cicloFilaV512(rpcPg, { conferir: conf, fetch: async () => { fires++; return { status: 200, text: async () => "" }; },
    env: (k) => ({ CENTRAL_FILA_A1: "1", CENTRAL_FIRE_URL_DEV1_CLAUDE: URL })[k] });
  assert.equal(fires, 0); assert.equal(r1.disparos[0].banco.fila, "impedida"); assert.equal(r1.disparos[0].banco.estorno, true);
  assert.equal(consumo(), c0, "O-1: sem falso consumo");
  assert.equal(um(`select estado from pts_hml.fila_intervalo where ordem = 'ORD-20261216-A5SEMTOK'`), "impedida");
  assert.equal(um(`select count(*) from pts_hml.alertas where detalhe like '%ORD-20261216-A5SEMTOK%(canal)%'`), "1");
  // repetir o fila_resultado do mesmo disparo → 409 (idempotente, sem segundo estorno)
  const ac = Number(um(`select acionamento from pts_hml.fila_intervalo where ordem = 'ORD-20261216-A5SEMTOK'`));
  assert.equal((await rpcPg("fila_resultado", { codigo: "ORD-20261216-A5SEMTOK", acionamento: ac, nao_enviado: "true", motivo: "x" })).status, 409);

  // O-3: 503 sem prova de origem → sem_retorno, consumido, sem redisparo
  await naFila("ORD-20261216-A5PROXY0"); vencer();
  const c1 = consumo();
  const r2 = await cicloFilaV512(rpcPg, { conferir: conf, fetch: async () => { fires++; return { status: 503, headers: H({}), text: async () => "<html>proxy</html>" }; }, env: envLigado });
  assert.equal(fires, 1); assert.equal(r2.disparos[0].banco.fila, "sem_retorno"); assert.equal(r2.disparos[0].banco.estorno, false);
  assert.equal(consumo(), c1 + 1, "O-3: 503 sem prova não estorna");
  assert.match(um(`select resposta from pts_hml.acionamentos_central where id = (select acionamento from pts_hml.fila_intervalo where ordem = 'ORD-20261216-A5PROXY0')`), /HTTP 503 sem prova de origem/);
  // 529 COM prova de origem continua recusa comprovada (estorno)
  await naFila("ORD-20261216-A5OVERLD"); vencer();
  const c2 = consumo();
  const r3 = await cicloFilaV512(rpcPg, { conferir: conf, fetch: async () => { fires++; return { status: 529, headers: H({ "request-id": "req_x" }), text: async () => ERRO_API }; }, env: envLigado });
  assert.equal(r3.disparos[0].banco.fila, "falha_envio"); assert.equal(consumo(), c2, "529 comprovado estorna");

  // O-2: 302 → sem_retorno (ambíguo), consumido
  sql(`update pts_hml.ordens set estado = 'cancelada', reacionar = false where ordem_id = 'ORD-20261216-A5OVERLD'`);
  await naFila("ORD-20261216-A5REDIR0"); vencer();
  const c3 = consumo();
  const r4 = await cicloFilaV512(rpcPg, { conferir: conf, fetch: async () => { fires++; return { status: 302, headers: H({ location: "https://x" }), text: async () => "" }; }, env: envLigado });
  assert.equal(r4.disparos[0].banco.fila, "sem_retorno"); assert.equal(consumo(), c3 + 1);
  const r4b = await cicloFilaV512(rpcPg, { conferir: conf, fetch: async () => { fires++; return { status: 200, text: async () => "" }; }, env: envLigado });
  assert.equal(r4b.disparos.length, 0, "sem redisparo");
  assert.equal(um(`select count(*) from pts_hml.fila_intervalo where estado = 'disparando'`), "0");

  // chave desligada: não toca na fila
  await naFila("ORD-20261216-A5DESLIG"); vencer();
  assert.equal((await cicloFilaV512(rpcPg, { conferir: conf, fetch: async () => ({ status: 200, text: async () => "" }), env: () => undefined })).fila, "desligada");
  assert.equal(um(`select estado from pts_hml.fila_intervalo where ordem = 'ORD-20261216-A5DESLIG'`), "pendente");

  // permissões: v5.15 não fica exposta
  assert.equal(um(`select has_function_privilege('service_role', 'public.pts_central_v515(text,jsonb)', 'execute')::text`), "false");
  assert.equal(um(`select has_function_privilege('anon', 'public.pts_central(text,jsonb)', 'execute')::text`), "false");

  // volta da v5.15: casca volta à v5.12, função some, dados ficam
  const antes = um(`select count(*) from pts_hml.fila_intervalo`);
  sql(arq("../../procedimentos/od016_v5_15_volta.sql"));
  assert.equal(um(`select (to_regprocedure('public.pts_central_v515(text,jsonb)') is null)::text`), "true");
  assert.equal(um(`select count(*) from pts_hml.fila_intervalo`), antes, "volta sem perda");
  assert.equal(um(`select (position('pts_central_v512(op, p)' in prosrc) > 0 and position('v515' in prosrc) = 0)::text from pg_proc where oid = 'public.pts_central(text,jsonb)'::regprocedure`), "true");
  // reaplicação
  sql(arq("../../pts_hml_v5_15_fila_nao_enviado.sql"));
  assert.equal(um(`select (to_regprocedure('public.pts_central_v515(text,jsonb)') is not null)::text`), "true");
});
