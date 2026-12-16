// Testes da peça v5.12 da função pts-hml (ORD-20261216-RYEKW9NL). Node 22 (node --test), sem dependência externa.
// Unidade: sempre. Integração: só com PGHOST/PGPORT/PGDATABASE (e PGUSER) apontando para o banco DESCARTÁVEL já com od015 + v5.11 +
// fixtures + v5.12 + v5.13 (supabase/testes/v5_12/rodar.sh prepara e chama). Nunca apontar para o banco real.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cicloFilaV512, corpoFire, fireCanal, filaLigada } from "./central_v512.ts";

const ORD = (c) => ({ versao: "ORD/1", ordem_id: c, para: "dev1-claude" });
const G = (c, ac = 7) => ({ acionar: true, acionamento: ac, agente: "dev1-claude", tipo: "claude_code_api", codigo: c, ordem_id: c, id: 1, ord: ORD(c), assinatura: { sig: "x" } });
const H = (o) => ({ get: (k) => o[k.toLowerCase()] ?? null });
const URL = "https://api.anthropic.com/v1/claude_code/routines/trig_teste01/fire";
const envLigado = (k) => ({ CENTRAL_FILA_A1: "1", CENTRAL_FIRE_URL_DEV1_CLAUDE: URL, CENTRAL_FIRE_TOKEN_DEV1_CLAUDE: "tok-teste" })[k];
function falso(disparar, ops = []) {
  return async (op, p) => { ops.push([op, p]); return op === "fila_varrer" ? { disparar, impedidas: 0, esperando: 0, puladas: 0, erros: 0 } : { status: 200, eco: p }; };
}

test("desligada (padrão e 1º passo da volta): nenhuma chamada fila_*", async () => {
  const ops = [];
  for (const env of [() => undefined, (k) => (k === "CENTRAL_FILA_A1" ? "0" : undefined), (k) => (k === "CENTRAL_FILA_A1" ? "true" : undefined)]) {
    const r = await cicloFilaV512(falso([G("ORD-20261216-UN000001")], ops), { conferir: async () => ({ ok: true }), fetch: async () => ({ status: 200, text: async () => "" }), env });
    assert.equal(r.fila, "desligada");
  }
  assert.equal(ops.length, 0);
  assert.equal(filaLigada(envLigado), true);
});

test("assinatura conferida ANTES do /fire; recusada (ou erro na conferência, ou ord de outra ordem) → nada enviado e fila_resultado com assinatura_recusada", async () => {
  const casos = [
    [async () => ({ ok: false, motivo: "chave j1 retirada" }), G("ORD-20261216-UN000002"), "chave j1 retirada"],
    [async () => { throw new Error("GitHub fora"); }, G("ORD-20261216-UN000003"), "conferência falhou: GitHub fora"],
    [async () => ({ ok: true }), { ...G("ORD-20261216-UN000004"), ord: ORD("ORD-20261216-OUTRA000") }, "texto assinado é de outra ordem"],
    [async () => ({ ok: "sim" }), G("ORD-20261216-UN000005"), "assinatura não confere"],
  ];
  for (const [conferir, g, motivo] of casos) {
    const ops = [], ordem = []; let fires = 0;
    const r = await cicloFilaV512(falso([g], ops), { conferir: async (o) => { ordem.push("conferir"); return conferir(o); },
      fetch: async () => { fires++; return { status: 200, text: async () => "" }; }, env: envLigado });
    assert.equal(fires, 0, "nada enviado");
    assert.deepEqual(ops.map((x) => x[0]), ["fila_varrer", "fila_resultado"]);
    assert.equal(ops[1][1].assinatura_recusada, "true");
    assert.match(ops[1][1].motivo, new RegExp(motivo.replace(/[()]/g, ".")));
    assert.equal(r.disparos[0].enviado, false);
  }
});

test("/fire depois da conferência e SEMPRE fila_resultado com o status real (2xx, 504, 503, rede, sem segredo)", async () => {
  const casos = [
    [async () => ({ status: 200, text: async () => "ok" }), envLigado, 200, true],
    [async () => ({ status: 504, text: async () => "Gateway Timeout" }), envLigado, 504, true],
    [async () => ({ status: 503, headers: H({ "request-id": "req_1" }), text: async () => '{"type":"error","error":{"type":"overloaded_error"}}' }), envLigado, 503, true],
    [async () => { throw new Error("timeout"); }, envLigado, 0, true],
    [async () => ({ status: 200, text: async () => "" }), (k) => (k === "CENTRAL_FILA_A1" ? "1" : undefined), 0, false],
  ];
  for (const [fetch, env, status, enviado] of casos) {
    const ops = [], seq = []; const g = G("ORD-20261216-UN000010", 42);
    const r = await cicloFilaV512(async (op, p) => { seq.push(op); ops.push([op, p]); return op === "fila_varrer" ? { disparar: [g] } : { status: 200 }; },
      { conferir: async () => { seq.push("conferir"); return { ok: true }; }, fetch: async (u, i) => { seq.push("fire"); return fetch(u, i); }, env });
    assert.deepEqual(seq, enviado ? ["fila_varrer", "conferir", "fire", "fila_resultado"] : ["fila_varrer", "conferir", "fila_resultado"]);
    assert.deepEqual({ ...ops.at(-1)[1], resposta: undefined, nao_enviado: undefined, motivo: undefined }, { codigo: "ORD-20261216-UN000010", acionamento: 42, status_http: status, resposta: undefined, nao_enviado: undefined, motivo: undefined });
    assert.equal(ops.at(-1)[1].nao_enviado, enviado ? undefined : "true", "O-1: sem segredo = nao_enviado");
    assert.equal(r.disparos[0].status, status);
  }
});

test("/fire leva só o aviso (sem token nem instrução) e URL fora do formato não é chamada", async () => {
  let corpo = null, chamadas = 0;
  await fireCanal(G("ORD-20261216-UN000020"), { env: envLigado, fetch: async (u, i) => { chamadas++; corpo = JSON.parse(i.body); return { status: 200, text: async () => "" }; } });
  assert.deepEqual(corpo, corpoFire("claude_code_api", "ORD-20261216-UN000020"));
  assert.ok(!JSON.stringify(corpo).includes("tok-teste"));
  const r = await fireCanal(G("ORD-20261216-UN000021"), { env: (k) => (k.startsWith("CENTRAL_FIRE_URL") ? "https://exemplo.invalid/fire" : "tok"), fetch: async () => { chamadas++; return { status: 200, text: async () => "" }; } });
  assert.equal(chamadas, 1); assert.equal(r.status, 0); assert.equal(r.enviado, false);
});

test("erro do banco no fila_resultado de um disparo não impede os outros", async () => {
  const ops = []; let n = 0;
  const r = await cicloFilaV512(async (op, p) => { ops.push(op); if (op === "fila_varrer") return { disparar: [G("ORD-20261216-UN000030", 1), G("ORD-20261216-UN000031", 2)] };
    if (++n === 1) throw new Error("conexão caiu"); return { status: 200 }; },
    { conferir: async () => ({ ok: true }), fetch: async () => ({ status: 200, text: async () => "" }), env: envLigado });
  assert.deepEqual(ops, ["fila_varrer", "fila_resultado", "fila_resultado"]);
  assert.match(r.disparos[0].banco.erro, /não chegou ao banco/);
  assert.equal(r.disparos[1].banco.status, 200);
});

// ---------------------------------------------------------------- integração PG16 local (descartável)
const PG = process.env.PGHOST;
function sql(q, vars = {}) {
  const args = ["-X", "-At", "-v", "ON_ERROR_STOP=1", "-h", PG, "-p", process.env.PGPORT || "5432", "-U", process.env.PGUSER || "postgres", "-d", process.env.PGDATABASE || "postgres"];
  for (const [k, v] of Object.entries(vars)) args.push("-v", `${k}=${v}`);
  return execFileSync("psql", [...args, "-f", "-"], { input: q, encoding: "utf8" }).trim();
}
const rpcPg = async (op, p) => JSON.parse(sql("select public.pts_central(:'op', :'p'::jsonb);", { op, p: JSON.stringify(p) }));
const um = (q) => sql(q).split("\n").at(-1);

test("integração PG16: conferência antes do /fire, fila_resultado sempre, A-01 (504 sem estorno), recusa de assinatura com estorno", { skip: !PG }, async () => {
  const prep = `
    select public.pts_central_janela('encerrar', '{"motivo":"teste função"}');
    update pts_hml.acionamentos_central set em = em - interval '60 minutes';
    alter table pts_hml.janelas disable trigger janelas_imutavel; update pts_hml.janelas set inicio = inicio - interval '60 minutes'; alter table pts_hml.janelas enable trigger janelas_imutavel;
    select public.pts_central_janela('abrir', jsonb_build_object('ord', jsonb_build_object('ordem_id','ORD-20261216-FJANELA1'), 'assinatura', '{}'::jsonb,
      'humano','renato.couto','agentes', jsonb_build_object('dev1-claude', 8), 'fim', now() + interval '6 hours'));`;
  sql(prep);
  const emitir = (c) => rpcPg("emitir", { conferida: "true", origem: "joana_mcp", humano: "joana", prioridade: "normal", assinatura: { alg: "Ed25519", sig: "sig-" + c },
    ord: { versao: "ORD/1", ordem_id: c, para: "dev1-claude", tarefa: "TSK-20261213-DEV102", tipo: "executar", texto: "teste " + c, emissor: "joana", chave_id: "j1",
      classe: "hml_baixo_risco", expira_em: new Date(Date.now() + 10 * 3600e3).toISOString().replace(/\.\d+Z$/, "Z") } });
  const id = (c) => Number(um(`select id from pts_hml.ordens where ordem_id = '${c}'`));
  const consumo = () => Number(um(`select n from pts_hml._fila_consumo('dev1-claude', (select inicio from pts_hml.janelas where encerrada_em is null))`));
  const recente = () => sql(`insert into pts_hml.acionamentos_central (ordem, agente, resultado, status_http, em, tentativa) values ((select min(id) from pts_hml.ordens), 'dev1-claude', 'aceito', 200, now(), 9);`);
  const vencer = () => sql(`update pts_hml.fila_intervalo set liberada_em = now() - interval '1 second' where estado = 'pendente';
    update pts_hml.acionamentos_central set em = em - interval '11 minutes'; update pts_hml.ordens set proxima_em = now() - interval '1 second', aviso_espera = 'intervalo:' || (now() - interval '1 second') where aviso_espera like 'intervalo:%';`);
  const naFila = async (c) => { assert.equal((await emitir(c)).status, 201); recente(); const r = await rpcPg("acionar_checar", { id: id(c) }); assert.equal(r.fila, true, JSON.stringify(r)); };
  const conferidas = [];
  const deps = (fetch, conferir = async (o) => { conferidas.push(o.ordem_id); return { ok: true }; }) => ({ conferir, fetch, env: envLigado });

  // 504 → sem_retorno, SEM estorno, sem redisparo
  await naFila("ORD-20261216-FN504000"); vencer();
  const c0 = consumo(); let fires = 0;   // medido depois de vencer e ANTES da varredura (que reserva 1)
  const r1 = await cicloFilaV512(rpcPg, deps(async () => { fires++; return { status: 504, text: async () => "Gateway Timeout" }; }));
  assert.equal(fires, 1); assert.deepEqual(conferidas, ["ORD-20261216-FN504000"]);
  assert.equal(r1.disparos[0].banco.fila, "sem_retorno"); assert.equal(r1.disparos[0].banco.estorno, false);
  assert.equal(um(`select estado from pts_hml.fila_intervalo where ordem = 'ORD-20261216-FN504000'`), "sem_retorno");
  assert.equal(consumo(), c0 + 1, "504 não estorna: a reserva feita pela varredura continua consumida");
  const r1b = await cicloFilaV512(rpcPg, deps(async () => { fires++; return { status: 200, text: async () => "" }; }));
  assert.equal(r1b.disparos.length, 0); assert.equal(fires, 1, "sem redisparo");

  // assinatura recusada → nada enviado, estorno + impedida
  await naFila("ORD-20261216-FNASS000"); vencer();
  const c1 = consumo();
  const r2 = await cicloFilaV512(rpcPg, deps(async () => { fires++; return { status: 200, text: async () => "" }; }, async () => ({ ok: false, motivo: "chave j1 retirada" })));
  assert.equal(fires, 1, "nada enviado"); assert.equal(r2.disparos[0].banco.fila, "impedida"); assert.equal(r2.disparos[0].banco.estorno, true);
  assert.equal(consumo(), c1, "assinatura recusada: a reserva feita pela varredura é estornada (consumo igual ao de antes da varredura)");

  // 2xx → disparada; rede caiu → sem_retorno
  await naFila("ORD-20261216-FN200000"); vencer();
  const r3 = await cicloFilaV512(rpcPg, deps(async () => ({ status: 200, text: async () => "ok" })));
  assert.equal(r3.disparos[0].banco.fila, "disparada");
  sql(`update pts_hml.ordens set estado = 'cancelada', reacionar = false where ordem_id = 'ORD-20261216-FN200000'`);
  await naFila("ORD-20261216-FNREDE00"); vencer();
  const r4 = await cicloFilaV512(rpcPg, deps(async () => { throw new Error("ECONNRESET"); }));
  assert.equal(r4.disparos[0].status, 0); assert.equal(r4.disparos[0].banco.fila, "sem_retorno");
  assert.equal(um(`select count(*) from pts_hml.fila_intervalo where estado = 'disparando'`), "0", "nenhum disparo pendurado");

  // desligada: não toca na fila (1º passo da volta)
  await naFila("ORD-20261216-FNDESL00"); vencer();
  const r5 = await cicloFilaV512(rpcPg, { ...deps(async () => ({ status: 200, text: async () => "" })), env: () => undefined });
  assert.equal(r5.fila, "desligada");
  assert.equal(um(`select estado from pts_hml.fila_intervalo where ordem = 'ORD-20261216-FNDESL00'`), "pendente");
});
