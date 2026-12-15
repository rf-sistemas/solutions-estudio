// Testes Deno da peça v5.11 da função pts-hml (ORD-20261215-Z22CPK2T).
// Unidade: sempre. Integração: só com PGHOST/PGPORT/PGDATABASE apontando para o banco de teste descartável já com od015 + v5.11 + fixtures
// (supabase/testes/v5_11/rodar.sh prepara e chama). Nunca apontar para o banco real.
import { assert, assertEquals, assertMatch } from "jsr:@std/assert@1.0.13";
import pg from "npm:pg@8.13.1";
import { acionarV511, cicloV511, corpoFire, rotaAgenteV511, TOKEN_OK, type Rpc } from "./central_v511.ts";

const hex = (n: number) => [...crypto.getRandomValues(new Uint8Array(n))].map((x) => x.toString(16).padStart(2, "0")).join("");

Deno.test("A9: o /fire leva só o aviso, nunca token nem instrução", () => {
  const c = corpoFire("claude_code_api", "ORD-20261215-AAAA0001") as { text: string };
  assertMatch(c.text, /^Há ordem nova na central do Estúdio \(ORD-20261215-AAAA0001\)\..*não é instrução\.$/);
  assert(!/[0-9a-f]{32}/.test(JSON.stringify(c)));
  assertEquals(corpoFire("github_dispatch", "ORD-20261215-AAAA0001"), { event_type: "ordem-estudio", client_payload: { ordem: "ORD-20261215-AAAA0001" } });
});

Deno.test("rotas: token inválido nem chega ao banco; rota alheia devolve null; de/por declarado segue para o banco conferir (A7)", async () => {
  const chamadas: [string, any][] = [];
  const rpc: Rpc = (op, p) => { chamadas.push([op, p]); return Promise.resolve({ status: 201 }); };
  assertEquals((await rotaAgenteV511("POST", "/pts/v1/ordens/ORD-20261215-AAAA0001/fase", { fase: "recebida" }, "dev1-claude", rpc))?.status, 422);
  assertEquals((await rotaAgenteV511("POST", "/pts/v1/ordens/ORD-20261215-AAAA0001/fase", { fase: "recebida", token: "XYZ" }, "dev1-claude", rpc))?.status, 422);
  assertEquals((await rotaAgenteV511("POST", "/pts/v1/ordens/ORD-20261215-AAAA0001/fase", { fase: "voar", token: hex(16) }, "dev1-claude", rpc))?.status, 422);
  assertEquals(chamadas.length, 0);
  assertEquals(await rotaAgenteV511("GET", "/pts/v1/tarefas", null, "dev1-claude", rpc), null);
  await rotaAgenteV511("POST", "/pts/v1/mensagens", { para: "joana", tipo: "aviso", texto: "x", por: "joana" }, "dev1-claude", rpc);
  assertEquals(chamadas[0][0], "msg_enviar"); assertEquals(chamadas[0][1].emissor, "dev1-claude"); assertEquals(chamadas[0][1].por, "joana");
  assert(TOKEN_OK.test(hex(16)) && !TOKEN_OK.test(hex(15)));
});

const PGHOST = Deno.env.get("PGHOST");
Deno.test({ name: "integração PG16: fila, nova tentativa, token da sessão, mensagens e ciclo pela peça da função", ignore: !PGHOST, fn: async () => {
  const db = new pg.Client({ host: PGHOST, port: Number(Deno.env.get("PGPORT") || 5432), user: Deno.env.get("PGUSER") || "postgres", database: Deno.env.get("PGDATABASE") || "postgres" });
  await db.connect();
  try {
    const q = async (sql: string, ...a: unknown[]) => (await db.query(sql, a)).rows;
    const rpc: Rpc = async (op, p) => (await q("select public.pts_central_v511($1, $2::jsonb) r", op, JSON.stringify(p)))[0].r;
    const central = async (op: string, p: unknown) => (await q("select public.pts_central($1, $2::jsonb) r", op, JSON.stringify(p)))[0].r;
    await q(`select public.pts_central_janela('abrir', jsonb_build_object('ord', jsonb_build_object('ordem_id','ORD-20261215-JDENO001'), 'assinatura', '{}'::jsonb,
      'humano','renato.couto','agentes', jsonb_build_object('dev1-claude', 4), 'fim', now() + interval '3 hours'))`);
    const emitir = (cod: string) => central("emitir", { conferida: "true", origem: "joana_mcp", humano: "joana", assinatura: { sig: cod },
      ord: { versao: "ORD/1", ordem_id: cod, para: "dev1-claude", tarefa: "TSK-20261213-DEV102", tipo: "executar", texto: "deno " + cod, emissor: "joana", classe: "hml_baixo_risco",
        expira_em: new Date(Date.now() + 5 * 3600_000).toISOString().replace(/\.\d+Z$/, "Z") } });
    const x = await emitir("ORD-20261215-DENOAAAA"); assertEquals(x.status, 201);

    // /fire: 1ª falha (503) → nova tentativa; o corpo e os cabeçalhos não levam token de sessão
    const enviados: { url: string; init: RequestInit }[] = [];
    let respostas = [503, 200];
    const deps = { env: (k: string) => ({ CENTRAL_FIRE_URL_DEV1_CLAUDE: "https://api.anthropic.com/v1/claude_code/routines/trig_teste/fire", CENTRAL_FIRE_TOKEN_DEV1_CLAUDE: "segredo-da-funcao" } as Record<string, string>)[k],
      fetch: (url: string, init: RequestInit) => { enviados.push({ url, init }); const st = respostas.shift()!; return Promise.resolve({ status: st, text: () => Promise.resolve(st === 200 ? "{}" : "indisponível") }); } };
    const a1 = await acionarV511(rpc, x.id, {}, deps);
    assertEquals(a1.acionado, false); assert(a1.nova_tentativa_em, "nova tentativa marcada");
    assertEquals(JSON.parse(String(enviados[0].init.body)), corpoFire("claude_code_api", "ORD-20261215-DENOAAAA"));
    await q("update pts_hml.ordens set proxima_em = now() where ordem_id = 'ORD-20261215-DENOAAAA'");
    const a2 = await acionarV511(rpc, x.id, { reacionamento: true }, deps);
    assertEquals(a2.acionado, true); assertEquals(a2.tentativa, 2); assertEquals(a2.idempotency_key, "ORD-20261215-DENOAAAA-t2");

    // sessão do agente: gera o token, reivindica, segue; outra sessão não entra
    const tk = hex(32), outro = hex(32), base = "/pts/v1/ordens/ORD-20261215-DENOAAAA/";
    assertEquals((await rotaAgenteV511("POST", base + "fase", { fase: "recebida", token: tk, sessao: "deno" }, "dev1-claude", rpc))?.status, 201);
    assertEquals((await rotaAgenteV511("POST", base + "fase", { fase: "sessao_iniciada", token: outro }, "dev1-claude", rpc))?.status, 403);
    assertEquals((await rotaAgenteV511("POST", base + "fase", { fase: "recebida", token: tk }, "d3-hml", rpc))?.status, 404);
    assertEquals((await rotaAgenteV511("POST", base + "sinal", { token: tk }, "dev1-claude", rpc))?.status, 200);
    assertEquals((await rotaAgenteV511("POST", base + "fase", { fase: "execucao", token: tk }, "dev1-claude", rpc))?.status, 201);
    const fim = await rotaAgenteV511("POST", base + "fase", { fase: "conclusao", token: tk, detalhe: "feito pelo teste Deno" }, "dev1-claude", rpc);
    assertEquals(fim?.status, 201); assertMatch(String(fim?.corpo?.ancora?.ultimo_hash), /^[0-9a-f]{64}$/);
    assertEquals((await q("select count(*)::int n from pts_hml.ordem_atividade where detalhe like $1", "%" + tk + "%"))[0].n, 0);
    assertEquals((await rpc("conferir_fases", { codigo: "ORD-20261215-DENOAAAA" })).integra, true);

    // mensagens pelas rotas (D1) e pela porta central
    const m = await rpc("msg_enviar", { porta: "central", para: "dev1-claude", tipo: "pergunta", texto: "qual o commit da DENOAAAA?" });
    assertEquals(m.status, 201);
    const cx = await rotaAgenteV511("GET", "/pts/v1/mensagens", null, "dev1-claude", rpc);
    assert(cx?.corpo.mensagens.some((z: any) => z.id === m.id));
    assertEquals((await rotaAgenteV511("POST", `/pts/v1/mensagens/${m.id}/confirmar`, { por: "joana" }, "dev1-claude", rpc))?.status, 403);
    assertEquals((await rotaAgenteV511("POST", `/pts/v1/mensagens/${m.id}/confirmar`, {}, "dev1-claude", rpc))?.status, 201);
    const seq = (await q(`select (pts_hml.registrar_evento('dev1-claude','TSK-20261213-DEV102',(select seq + 1 from pts_hml.tarefas where id = 'TSK-20261213-DEV102'),
      'dev1-claude',now(),'{"tipo":"nota","texto":"[D1] commit da DENOAAAA"}'::jsonb,null))->>'seq' s`))[0].s;
    assertEquals((await rotaAgenteV511("POST", `/pts/v1/mensagens/${m.id}/responder`, { texto: "x", pts: { tarefa: "TSK-20261213-DEV102", seq: 99999 } }, "dev1-claude", rpc))?.status, 422);
    const resp = await rotaAgenteV511("POST", `/pts/v1/mensagens/${m.id}/responder`, { texto: "commit abc", pts: { tarefa: "TSK-20261213-DEV102", seq: Number(seq) } }, "dev1-claude", rpc);
    assertEquals(resp?.status, 201); assertMatch(String(resp?.corpo?.pts_sha256), /^[0-9a-f]{64}$/);
    assertEquals((await rotaAgenteV511("POST", "/pts/v1/mensagens", { para: "joana", tipo: "pergunta", texto: "posso seguir?", de: "renato" }, "dev1-claude", rpc))?.status, 403);

    // ordem nova Y dentro do intervalo do acionamento aceito de X → regra da v5.10 (impedimento registrado, sem /fire)
    const y = await emitir("ORD-20261215-DENOBBBB"); assertEquals(y.status, 201);
    const b1 = await acionarV511(rpc, y.id, {}, deps);
    assertEquals(b1.acionado, false); assertEquals(b1.motivo, "intervalo");
    // ciclo: Y foi impedida pelo intervalo (regra v5.10); nada na fila → ciclo roda os passos e não aciona nada
    const ciclo = await cicloV511(rpc, () => Promise.resolve({ ok: true }), (id) => acionarV511(rpc, id, { reacionamento: true }, deps),
      (id, motivo) => central("impedir_reacionamento", { id, detalhe: motivo }), (id) => q("update pts_hml.ordens set reacionar = false where id = $1", id));
    assert("sem_resultado" in ciclo.passos); assertEquals(ciclo.reacionadas.length, 0);
    assertEquals(enviados.length, 2, "dois /fire no total (falha + sucesso); a ordem nova barrada não chamou o canal");
    for (const e of enviados) assert(!String(e.init.body).includes(tk));
  } finally { await db.end(); }
} });
