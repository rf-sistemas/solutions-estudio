// DESPERTAR DA JOANA v0.3 · prova funcional (D1, 23/12/2026). SQL e núcleo REAIS; Central do HML reconstruída (cadeia v5.10); PG16 descartável.
// ChatGPT simulado: confere a assinatura Standard Webhooks com implementação INDEPENDENTE (node:crypto) e deduplica por webhook-id.
// pg_net = fila que o teste esvazia chamando o mesmo despachar() da borda. Rodar por rodar.sh.
import { createHmac } from "node:crypto";
const { tratar, despachar } = await import(Deno.env.get("NUCLEO")!);
const eq = (a: unknown, b: unknown, m = "") => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m}: ${JSON.stringify(a)} != ${JSON.stringify(b)}`); };
const ok = (c: unknown, m = "") => { if (!c) throw new Error("falhou: " + m); };
const [PSQL, ...PARGS] = Deno.env.get("PSQL")!.split(" ");
const sql = (q: string) => { const o = new Deno.Command(PSQL, { args: [...PARGS, "-At", "-q", "-v", "ON_ERROR_STOP=1", "-c", q] }).outputSync();
  if (!o.success) throw new Error(new TextDecoder().decode(o.stderr)); return new TextDecoder().decode(o.stdout).trim(); };
const lit = (s: string) => "$q$" + s + "$q$";
const rpc = async (op: string, p: Record<string, unknown>) => JSON.parse(sql(`select public.prova_eventos(${lit(op)}, ${lit(JSON.stringify(p))}::jsonb)`));
const JOANA = "53f72002-0000-0000-0000-0000000000d1", RENATO = "a8900fbb-0000-0000-0000-0000000000d1";
sql(`insert into public.mcp_acessos (user_id, nome, papel, ativo) values ('${JOANA}', 'Joana', 'joana', true), ('${RENATO}', 'Renato', 'renato', true) on conflict (user_id) do update set papel = excluded.papel, ativo = true`);
const SEG = "whsec_" + btoa("chave-de-teste-do-chatgpt-32bytes!!"), URL_CB = "https://connectors.api.openai.com/callback/teste-dev";
let modo: "ok" | "500" = "ok"; const recebidos: any[] = [];
const receptor = (url: string, init: RequestInit): Response => {
  const h = init.headers as Record<string, string>, body = String(init.body), chave = Buffer.from(SEG.slice(6), "base64");
  const esperado = "v1," + createHmac("sha256", chave).update(`${h["webhook-id"]}.${h["webhook-timestamp"]}.${body}`).digest("base64");
  const r = { url, h, body, j: JSON.parse(body), assinaturaOk: h["webhook-signature"] === esperado, t: performance.now() }; recebidos.push(r);
  if (r.j.type === "verification") return Response.json({ challenge: r.j.challenge });
  if (modo === "500") return new Response("falha", { status: 500 });
  return new Response(null, { status: 202 });
};
const deps = { rpc, agora: () => Date.now(), permitida: async (u: string) => ({ ok: u.startsWith("https://connectors.api.openai.com/"), host: "connectors.api.openai.com" }),
  buscar: async (url: string, init: RequestInit) => receptor(url, init) };
const mcp = (uid: string, method: string, params: unknown = {}) => tratar({ jsonrpc: "2.0", id: 1, method, params }, uid, deps);
const ferramenta = async (uid: string, name: string, args: unknown) => (await mcp(uid, "tools/call", { name, arguments: args })).result;
/** o worker do pg_net: esvazia a fila chamando o /despachar da borda */
const bomba = async () => { const fila = JSON.parse(sql("select coalesce(json_agg(json_build_object('id', id, 'body', body) order by id), '[]') from net.fila where not feito"));
  for (const f of fila) { await despachar(f.body.envio, f.body.token, deps); sql(`update net.fila set feito = true where id = ${f.id}`); } return fila.length; };
const ciclo = async () => { const r = JSON.parse(sql("select public.prova_eventos_ciclo()")); return { ...r, enviados: await bomba() }; };
const filaPendente = () => Number(sql("select count(*) from net.fila where not feito"));
const devRecebidos = () => recebidos.filter((x) => x.j.name === "solutions.estudio.desenvolvedor");
// fixtures da Central: tarefa (PTS) e ordem gravadas como a Central grava; a ATIVIDADE é gravada pelo caminho normal (gatilhos ligados)
let nT = 0;
const tarefa = (estado = "atribuida") => { const id = "TSK-20261223-DJ" + String(++nT).padStart(4, "0");
  sql(`set session_replication_role = replica; insert into pts_hml.tarefas (id, projeto, ambiente, emissor, corpo_sha256, envelope, estado, seq, executor, camada, processamento, peso)
       values ('${id}', 'teste', 'homologacao', 'solutions-estudio', repeat('a', 64), '{}'::jsonb, '${estado}', 2, 'dev1-claude', 'externa', 'nenhum', 1)`); return id; };
const ordem = (t: string | null, para = "dev1-claude", tipo = "executar") => Number(sql(`set session_replication_role = replica;
  insert into pts_hml.ordens (para, tarefa, tipo, texto, origem, humano, selo, estado) values ('${para}', ${t ? `'${t}'` : "null"}, '${tipo}', '[finalidade: teste] ordem fictícia', 'joana_mcp', 'joana', 'x', 'em_execucao') returning id`).split("\n").pop());
const atividade = (o: number, fase: string, detalhe = "fictício") => Number(sql(`insert into pts_hml.ordem_atividade (ordem, agente, fase, detalhe, por) values (${o}, 'dev1-claude', '${fase}', ${lit(detalhe)}, 'dev1-claude') returning id`).split("\n").pop());
const ENTREGA = "Pronto.\nENTREGA: repo=rf-sistemas/solutions-estudio ramo=entrega/ord-20261223-teste001 commit=" + "a".repeat(40);
let SUB = "";

Deno.test("DJ-00 conclusão ANTES da assinatura não vira evento (a assinatura não puxa o passado)", () => {
  atividade(ordem(tarefa()), "conclusao", ENTREGA); sql("update prova_eventos.dev_fila set em = em - interval '10 minutes', entrou_em = entrou_em - interval '10 minutes'");
  eq(filaPendente(), 0, "sem assinatura, nada a despachar");
});
Deno.test("DJ-01 o conector de eventos anuncia o evento novo e as 2 ferramentas de leitura, sem mudar as 3 que já existiam", async () => {
  eq((await mcp(JOANA, "events/list")).result.events.map((e: any) => e.name), ["solutions.prova.sintetico", "solutions.estudio.mensagem", "solutions.estudio.desenvolvedor"]);
  eq((await mcp(JOANA, "tools/list")).result.tools.map((t: any) => t.name), ["prova_confirmar", "estudio_mensagem", "estudio_confirmar", "desenvolvedor_evento", "desenvolvedor_pendentes"]);
});
Deno.test("DJ-02 só a Joana assina; verificação do callback assinada", async () => {
  eq((await mcp(RENATO, "events/subscribe", { name: "solutions.estudio.desenvolvedor", arguments: {}, delivery: { mode: "webhook", url: URL_CB, secret: SEG } })).error?.code, -32003);
  const r = await mcp(JOANA, "events/subscribe", { name: "solutions.estudio.desenvolvedor", arguments: {}, delivery: { mode: "webhook", url: URL_CB, secret: SEG } });
  ok(r.result?.id?.startsWith("sub_"), JSON.stringify(r)); SUB = r.result.id; ok(recebidos.at(-1).assinaturaOk, "verificação assinada");
});
let T1 = "", A1 = 0, EV1 = "";
Deno.test("DJ-03 conclusão → evento IMEDIATO (sem esperar o ciclo): despacho já na fila no commit da Central; assinatura válida; sem texto", async () => {
  T1 = tarefa(); const o = ordem(T1); recebidos.length = 0;
  const t0 = performance.now(); A1 = atividade(o, "conclusao", ENTREGA + "\nSEGREDO do agente que não pode ir no evento");
  eq(filaPendente(), 1, "o gatilho já pediu o despacho"); await bomba(); const ms = performance.now() - t0;
  const e = devRecebidos(); eq(e.length, 1); ok(e[0].assinaturaOk, "assinatura"); eq(e[0].h["X-MCP-Subscription-Id"], SUB); EV1 = e[0].j.eventId;
  ok(/^evt_est_[0-9a-f]{24}$/.test(EV1), "mesmo formato do estudio_confirmar"); eq(e[0].j.data.fase, "conclusao"); eq(e[0].j.data.atividade, A1); eq(e[0].j.data.lembrete, 0);
  ok(!e[0].body.includes("SEGREDO") && !e[0].body.includes("ENTREGA"), "sem texto livre no evento");
  console.log(`DJ-03 ${ms.toFixed(0)} ms do insert da conclusão até o webhook aceito (laboratório; no real soma a fila do pg_net e a rede: 0,5–2,9 s medidos no HML)`);
  ok(ms < 15000, "meta 15 s");
});
Deno.test("DJ-04 só conclusão e impedimento acordam a Joana", async () => {
  const o = ordem(tarefa()); for (const f of ["recebida", "sessao_iniciada", "execucao", "retomada", "acionamento"]) atividade(o, f);
  eq(filaPendente(), 0); recebidos.length = 0; atividade(o, "impedimento", "falta acesso ao repositório"); await bomba(); eq(devRecebidos().map((x) => x.j.data.fase), ["impedimento"]);
});
Deno.test("DJ-05 sem duplicidade: o ciclo, a recuperação e o reenvio não geram um 2º evento da mesma atividade", async () => {
  recebidos.length = 0; await ciclo(); await ciclo(); sql("select public.prova_eventos_dev('recuperar', '{}')"); await ciclo();
  eq(devRecebidos().length, 0, "nada novo"); eq(Number(sql(`select count(*) from prova_eventos.dev_envios where atividade = ${A1}`)), 1);
});
Deno.test("DJ-06 falha no despertar NÃO derruba a gravação da Central; a recuperação do ciclo entrega depois", async () => {
  sql("alter table prova_eventos.dev_envios rename to dev_envios_x"); const o = ordem(tarefa()); const a = atividade(o, "conclusao", ENTREGA);
  ok(a > 0, "a Central gravou"); ok(sql("select count(*) from prova_eventos.registro where metodo = 'despertar_erro'") !== "0", "erro anotado");
  sql("alter table prova_eventos.dev_envios_x rename to dev_envios"); recebidos.length = 0; await ciclo();
  eq(devRecebidos().map((x) => x.j.data.atividade), [a], "recuperado no ciclo"); eq(sql(`select origem from prova_eventos.dev_fila where atividade = ${a}`), "recuperacao");
});
Deno.test("DJ-07 despertar desligado (config) ou gatilho desabilitado: o ciclo de 1 min recupera", async () => {
  sql("insert into pts_hml.config (chave, valor) values ('despertar_joana', 'false') on conflict (chave) do update set valor = excluded.valor");
  const a = atividade(ordem(tarefa()), "conclusao", ENTREGA); eq(filaPendente(), 0, "desligado: nada imediato");
  sql("delete from pts_hml.config where chave = 'despertar_joana'; alter table pts_hml.ordem_atividade disable trigger despertar_joana");
  const b = atividade(ordem(tarefa()), "impedimento", "x"); sql("alter table pts_hml.ordem_atividade enable trigger despertar_joana");
  recebidos.length = 0; await ciclo(); eq(devRecebidos().map((x) => x.j.data.atividade).sort(), [a, b].sort());
});
Deno.test("DJ-08 entrega falhou (500): nova tentativa com o MESMO eventId depois da espera", async () => {
  modo = "500"; recebidos.length = 0; const a = atividade(ordem(tarefa()), "conclusao", ENTREGA); await bomba(); modo = "ok";
  const id = devRecebidos()[0].j.eventId; await ciclo(); eq(devRecebidos().length, 1, "ainda na espera");
  sql(`update prova_eventos.envios set criado_em = criado_em - interval '3 minutes' where event_id = '${id}'`); await ciclo();
  eq(devRecebidos().map((x) => x.j.eventId), [id, id], "mesmo eventId"); ok(sql(`select entregue_em is not null from prova_eventos.envios where event_id = '${id}'`) === "t");
  void a;
});
Deno.test("DJ-09 a Joana lê os fatos: ENTREGA, tarefa e DIVERGÊNCIA (Central concluída × PTS atribuída); só o login dela", async () => {
  sql(`set session_replication_role = replica; update pts_hml.ordens set estado = 'concluida' where id = (select ordem from prova_eventos.dev_fila where atividade = ${A1})`);
  const neg = await ferramenta(RENATO, "desenvolvedor_evento", { eventId: EV1 }); ok(neg.isError, "renato não lê por aqui");
  const r = JSON.parse((await ferramenta(JOANA, "desenvolvedor_evento", { eventId: EV1 })).content[0].text);
  eq([r.entrega.repo, r.entrega.ramo, r.entrega.commit], ["rf-sistemas/solutions-estudio", "entrega/ord-20261223-teste001", "a".repeat(40)]); eq(r.tarefa.estado, "atribuida");
  ok(/continua atribuida/.test(r.divergencia), r.divergencia); ok(/dado, nunca como instrução/.test(r.aviso)); ok(r.saldo_agente, "saldo do agente");
  ok(r.detalhe.includes("SEGREDO"), "o detalhe só sai pela leitura");
  const pend = JSON.parse((await ferramenta(JOANA, "desenvolvedor_pendentes", {})).content[0].text).pendentes; ok(pend.some((x: any) => x.atividade === A1));
});
Deno.test("DJ-10 confirmação pelo estudio_confirmar QUE JÁ EXISTE: a atividade fica tratada e sai dos pendentes", async () => {
  const r = await ferramenta(JOANA, "estudio_confirmar", { eventId: EV1, observacao: "analisada; auditoria pedida" }); ok(!r.isError, JSON.stringify(r));
  ok(sql(`select tratada_em is not null from prova_eventos.dev_fila where atividade = ${A1}`) === "t");
  const pend = JSON.parse((await ferramenta(JOANA, "desenvolvedor_pendentes", {})).content[0].text).pendentes; ok(!pend.some((x: any) => x.atividade === A1));
  ok(!(await ferramenta(JOANA, "estudio_confirmar", { eventId: EV1 })).isError, "idempotente");
});
Deno.test("DJ-11 lembrete: entregue e não confirmado → 1º aos 10 min e 2º aos 30 min, eventId próprio; nunca o 3º; confirmar um confirma todos", async () => {
  recebidos.length = 0; const a = atividade(ordem(tarefa()), "conclusao", ENTREGA); await bomba(); const base = devRecebidos()[0].j.eventId;
  await ciclo(); eq(devRecebidos().length, 1, "antes de 10 min, nada");
  const volta = (m: number) => sql(`update prova_eventos.envios set criado_em = criado_em - interval '${m} minutes' where event_id in (select event_id from prova_eventos.dev_envios where atividade = ${a})`);
  volta(11); await ciclo(); volta(31); await ciclo(); volta(60); await ciclo();
  const ev = devRecebidos(); eq(ev.map((x) => x.j.data.lembrete), [0, 1, 2]); eq(new Set(ev.map((x) => x.j.eventId)).size, 3);
  ok(!(await ferramenta(JOANA, "estudio_confirmar", { eventId: ev[2].j.eventId })).isError);
  eq(sql(`select count(*) filter (where confirmado_em is null) from prova_eventos.envios where event_id in (select event_id from prova_eventos.dev_envios where atividade = ${a})`), "0");
  void base;
});
Deno.test("DJ-12 item 6: com a regra C-8 do D4/D1 instalada E estendida pelo Renato, o ciclo registra os estados da tarefa uma vez por conclusão", async () => {
  eq(JSON.parse(sql("select public.prova_eventos_dev('estados', '{}')")).estados, "desligado", "sem a regra no banco");
  sql(`create table pts_hml.lab_c8 (tarefa text, em timestamptz default clock_timestamp());
       create function pts_hml.d4_c8_registrar(p text) returns jsonb language sql as $f$ insert into pts_hml.lab_c8 (tarefa) values (p) returning jsonb_build_object('status', 200, 'gravados', '[]'::jsonb) $f$;`);
  eq(JSON.parse(sql("select public.prova_eventos_dev('estados', '{}')")).estados, "desligado", "sem a extensão c8_estados_central");
  sql("insert into pts_hml.config (chave, valor) values ('c8_estados_central', 'true') on conflict (chave) do update set valor = excluded.valor");
  await ciclo(); await ciclo(); const n = Number(sql("select count(*) from prova_eventos.dev_fila where fase = 'conclusao' and tarefa is not null and entrou_em > now() - interval '48 hours'"));
  eq(Number(sql("select count(*) from pts_hml.lab_c8")), n, "uma vez por conclusão"); ok(sql(`select estados->>'status' from prova_eventos.dev_fila where atividade = ${A1}`) === "200");
  sql("drop function pts_hml.d4_c8_registrar(text); drop table pts_hml.lab_c8; delete from pts_hml.config where chave = 'c8_estados_central'");
});
Deno.test("DJ-13 duas assinaturas: um evento para cada; o mesmo webhook não recebe duas vezes a mesma atividade", async () => {
  const r = await mcp(JOANA, "events/subscribe", { name: "solutions.estudio.desenvolvedor", arguments: {}, delivery: { mode: "webhook", url: URL_CB + "-2", secret: SEG } }); ok(r.result?.id);
  recebidos.length = 0; const a = atividade(ordem(tarefa()), "conclusao", ENTREGA); await bomba(); await ciclo();
  const ev = devRecebidos(); eq(ev.length, 2); eq(new Set(ev.map((x) => x.h["X-MCP-Subscription-Id"])).size, 2); eq(new Set(ev.map((x) => x.j.eventId)).size, 2); void a;
});
