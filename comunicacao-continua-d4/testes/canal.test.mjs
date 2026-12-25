// COMUNICAÇÃO CONTÍNUA SOLUTIONS ⇄ JOANA (D4). Banco e borda reais dos donos (ver base.sh); ChatGPT, pg_net e relógio simulados; dados fictícios.
// A MESMA suíte roda no HML de hoje (as falhas são as perdas de hoje) e com o canal contínuo. Cada caso usa um banco próprio, clonado de MODELO.
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { pathToFileURL } from "node:url";
const MODELO = process.env.MODELO, PSQL = process.env.PSQL.split(" "), N = await import(pathToFileURL(process.env.T + "/nucleo.ts").href);
process.env.D4_PSQL = process.env.PSQL;
const { banco, JOANA_MCP, OUTRO_LOGIN_MCP, CARLA, hex, pid } = await import("../../joana-estudio-d4/testes/apoio/banco.mjs");
const cmd = (db, sql) => execFileSync(PSQL[0], [...PSQL.slice(1), "-d", db, "-At", "-q", "-v", "ON_ERROR_STOP=1", "-f", "-"], { input: sql, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] }).trim();
const paralelo = (db, sql) => new Promise((ok) => { const p = spawn(PSQL[0], [...PSQL.slice(1), "-d", db, "-At", "-q", "-v", "ON_ERROR_STOP=1", "-c", sql]); let o = ""; p.stdout.on("data", (d) => o += d); p.stderr.on("data", (d) => o += d); p.on("close", () => ok(o.trim())); });
const NOVO = cmd(MODELO, "select to_regprocedure('public.prova_eventos_canal(text,jsonb)') is not null") === "t";
const EV = "solutions.estudio.mensagem", DEV = "solutions.estudio.desenvolvedor", SEG = "whsec_" + Buffer.from("segredo-ficticio-de-teste-0123456789").toString("base64");
let n = 0;
async function lab(opc = {}) {
  const db = `cc_${MODELO}_${process.pid}_${++n}`; cmd("postgres", `create database ${db} template ${MODELO}`);
  const s = (q) => cmd(db, q), b = banco(db);
  if (NOVO && opc.ligar !== false) s("select public.prova_eventos_canal('ligar')");
  const L = { db, s, b, status: 202, recebidos: [], perder: false };
  const deps = { rpc: async (op, p) => JSON.parse(s(`select public.prova_eventos($o$${op}$o$, $j$${JSON.stringify(p)}$j$::jsonb)`)), agora: () => Date.now(), permitida: async () => ({ ok: true, host: "chatgpt.exemplo" }),
    buscar: async (url, i) => { const j = JSON.parse(i.body); if (j.type === "verification") return Response.json({ challenge: j.challenge });
      L.recebidos.push({ onde: url.split("/").pop(), id: j.eventId, webhookId: i.headers["webhook-id"], nome: j.name, data: j.data }); if (L.status === "queda") throw new Error("rede"); return new Response(null, { status: L.status }); } };
  L.mcp = async (method, params, uid = JOANA_MCP) => (await N.tratar({ jsonrpc: "2.0", id: 1, method, params }, uid, deps));
  L.tool = async (name, args) => { const r = (await L.mcp("tools/call", { name, arguments: args })).result; return r.isError ? { erro: r.content[0].text } : JSON.parse(r.content[0].text); };
  L.assinar = async (onde, nome = EV) => { const r = await L.mcp("events/subscribe", { name: nome, arguments: {}, delivery: { mode: "webhook", url: "https://chatgpt.exemplo/" + onde, secret: SEG } }); assert.ok(r.result?.id, JSON.stringify(r)); return r.result.id; };
  L.vencer = (id) => s(`update prova_eventos.assinaturas set refresh_before = now() - interval '1 second' where id = '${id}'`);
  L.borda = async () => { const f = JSON.parse(s("select coalesce(json_agg(json_build_object('id', id, 'b', body) order by id), '[]') from net.fila where not feito")); if (f.length) s("update net.fila set feito = true");
    if (!L.perder) for (const x of f) await N.despachar(x.b.envio, x.b.token, deps); return f.length; };
  L.ciclo = async () => { s("select public.prova_eventos_ciclo()"); return L.borda(); };
  L.passar = (min) => { const i = `interval '${min} minutes'`; s(`set session_replication_role = replica;
    update estudio_joana.eventos set em = em - ${i}, origem_em = origem_em - ${i}; update estudio_joana.recebimento set disponivel_em = disponivel_em - ${i}, confirmado_em = confirmado_em - ${i}, reservado_ate = reservado_ate - ${i};
    update prova_eventos.assinaturas set criada_em = criada_em - ${i}, verificada_em = verificada_em - ${i}, refresh_before = refresh_before - ${i};
    update prova_eventos.envios set criado_em = criado_em - ${i}, entregue_em = entregue_em - ${i};
    update public.demanda_eventos set quando = quando - ${i}; update public.mcp_log set quando = quando - ${i}; update estudio_joana.marcas set valor = valor - ${i};` +
    (NOVO ? `update prova_eventos.canal_avisos set pedido_em = pedido_em - ${i}; update prova_eventos.canal_config set desde = desde - ${i};` : "")); };
  /** deixa o tempo passar como no HML: um ciclo a cada `passo` minutos; quem renova é a própria simulação do ChatGPT, se `manter` vier */
  L.correr = async (min, passo = 5) => { for (let t = 0; t < min; t += passo) { L.passar(passo); await L.ciclo(); } };
  L.pedido = (t = "Pedido fictício " + hex(6)) => { const r = b.rpc("registrar", { pedido_id: pid(), projeto: "teste", solicitante: CARLA, solicitante_nome: "Carla Fictícia", texto: t }); assert.equal(r.status, 201, JSON.stringify(r));
    return { p: r.protocolo, seq: Number(s(`select max(seq) from estudio_joana.eventos where protocolo = '${r.protocolo}' and tipo = 'pedido'`)) }; };
  L.responder = (p, texto, mais = {}) => b.rpc("responder", { protocolo: p, texto, idem: "jna-" + hex(24), ...mais });
  L.sit = (seq) => s(`select situacao from estudio_joana.recebimento where evento = ${seq}`);
  L.chegou = (seq) => L.recebidos.filter((x) => x.nome === EV && x.data.seq === seq).map((x) => x.onde);
  L.fim = () => cmd("postgres", `drop database ${db}`);
  return L;
}
const caso = (nome, f, opc) => test(nome, { concurrency: false }, async () => { const L = await lab(opc); try { await f(L); } finally { L.fim(); } });
const so = (nome, f, opc) => NOVO && caso(nome, f, opc);       // só faz sentido com o canal contínuo

const semErro = (L) => assert.equal(L.s("select coalesce(string_agg(detalhe, ' | '), '') from prova_eventos.registro where metodo = 'canal_erro'"), "");
// ---------- não perder
caso("CC-01 caminho normal: um aviso, sem texto, com o identificador; os ciclos seguintes não repetem", async (L) => {
  await L.assinar("a"); const m = L.pedido("texto que não pode sair no aviso"); await L.ciclo(); await L.ciclo(); await L.correr(6, 2);
  assert.deepEqual(L.chegou(m.seq), ["a"]); const x = L.recebidos[0]; assert.equal(x.id, x.webhookId); assert.match(x.id, /^evt_est_[0-9a-f]{24}$/);
  assert.deepEqual(Object.keys(x.data).sort(), ["em", "projeto", "protocolo", "seq", "tipo"]); assert.ok(!JSON.stringify(x).includes("não pode sair")); });
caso("CC-02 assinatura vence, mensagem chega, ChatGPT volta com endereço NOVO: sai uma vez no novo", async (L) => {
  L.vencer(await L.assinar("a")); const m = L.pedido(); await L.ciclo(); L.passar(5); await L.assinar("b"); await L.ciclo(); await L.ciclo(); assert.deepEqual(L.chegou(m.seq), ["b"]); });
caso("CC-03 sem assinatura por 30 h (fim de semana) e renovação no mesmo endereço: a mensagem ainda sai", async (L) => {
  L.vencer(await L.assinar("a")); const m = L.pedido(); await L.correr(1800, 600); await L.assinar("a"); await L.ciclo(); assert.deepEqual(L.chegou(m.seq), ["a"]); });
caso("CC-04 pedido de despacho perdido antes da borda: é pedido de novo, com o mesmo eventId", async (L) => {
  await L.assinar("a"); const m = L.pedido(); L.perder = true; assert.equal(await L.ciclo(), 1); assert.equal(await L.ciclo(), 0, "não repede no ciclo seguinte: espera"); L.perder = false; const id = L.s("select event_id from prova_eventos.envios"); await L.correr(6, 3);
  assert.deepEqual(L.chegou(m.seq), ["a"]); assert.equal(L.recebidos[0].id, id); });
caso("CC-05 ChatGPT fora do ar por 1 h (esgota as 5 tentativas) e volta: a mensagem sai sozinha, com o mesmo eventId", async (L) => {
  await L.assinar("a"); const m = L.pedido(); L.status = 503; await L.ciclo(); await L.correr(60); L.status = 202; const antes = L.recebidos.length, id = L.recebidos[0].id; assert.ok(antes >= 5);
  for (let t = 0; t < 90 && L.recebidos.length === antes; t += 10) { L.passar(10); await L.ciclo(); }
  assert.equal(L.recebidos.length, antes + 1); assert.ok(L.recebidos.every((x) => x.id === id && x.data.seq === m.seq)); });
caso("CC-06 endereço responde 410 e a MESMA assinatura é refeita: a mensagem sai", async (L) => {
  await L.assinar("a"); const m = L.pedido(); L.status = 410; await L.ciclo(); L.status = 202; L.passar(3); await L.assinar("a"); await L.ciclo(); await L.ciclo(); assert.deepEqual(L.chegou(m.seq), ["a", "a"]); });
caso("CC-07 pedido de correção do solicitante também avisa a Joana, e ela consegue ler", async (L) => {
  await L.assinar("a"); const m = L.pedido(); await L.ciclo(); L.responder(m.p, "resposta ao pedido", { responde_a: m.seq });
  const c = Number(L.s(`select estudio_joana._evento('${m.p}', 'correcao_solicitada', 'solicitante', '${CARLA}', 'corrigir a cor', '{}', 'teste:corr')->>'seq'`)); await L.ciclo(); assert.deepEqual(L.chegou(c), ["a"]);
  const l = await L.tool("estudio_mensagem", { protocolo: m.p, seq: c }); assert.equal(l.texto, "corrigir a cor"); assert.equal(l.tipo, "correcao_solicitada");
  assert.ok(["pedido", "mensagem_solicitante"].includes(L.recebidos.at(-1).data.tipo), "o evento segue o contrato publicado pelo D1"); });
caso("CC-08 aviso aceito e Joana sem responder: ela é lembrada (10 min, +30 min, +4 h, +24 h) e depois para; nunca em rajada", async (L) => {
  await L.assinar("a"); const m = L.pedido(); await L.ciclo(); const quando = []; let t = 0;
  while (t < 5760) { const passo = t < 60 ? 5 : 60; L.passar(passo); t += passo; if (t % 720 === 0) await L.assinar("a"); const a = L.chegou(m.seq).length; await L.ciclo(); const d = L.chegou(m.seq).length - a; assert.ok(d <= 1); if (d) quando.push(t); }
  assert.equal(quando.length, 4, "lembretes em min: " + quando); assert.ok(quando[0] >= 10 && quando[0] <= 15 && quando[1] - quando[0] >= 30 && quando[2] - quando[1] >= 240 && quando[3] - quando[2] >= 1440, String(quando));
  assert.equal(new Set(L.recebidos.map((x) => x.id)).size, 5, "cada lembrete tem o próprio eventId"); });
// ---------- não duplicar
caso("CC-09 duas conversas da Joana assinadas ao mesmo tempo: só uma recebe cada mensagem", async (L) => {
  await L.assinar("a"); L.passar(1); await L.assinar("b"); const m = L.pedido(); await L.ciclo(); await L.ciclo(); assert.deepEqual(L.chegou(m.seq), ["b"]); });
caso("CC-10 respondida enquanto o aviso ainda tentava: as novas tentativas param", async (L) => {
  await L.assinar("a"); const m = L.pedido(); L.status = 503; await L.ciclo(); assert.equal(L.chegou(m.seq).length, 1); L.responder(m.p, "já respondi por outro caminho", { responde_a: m.seq }); L.status = 202; await L.correr(40);
  assert.equal(L.chegou(m.seq).length, 1); });
caso("CC-11 aviso trocado de assinatura no meio das tentativas: quando a antiga volta, não repete", async (L) => {
  const a = await L.assinar("a"); const m = L.pedido(); L.status = 503; await L.ciclo(); L.status = 202; L.vencer(a); L.passar(1); await L.assinar("b"); await L.ciclo(); L.passar(3); await L.assinar("a"); await L.ciclo(); assert.deepEqual(L.chegou(m.seq), ["a", "b"]); });
caso("CC-12 dez ciclos ao mesmo tempo, cinco mensagens: um envio por mensagem", async (L) => {
  await L.assinar("a"); const ms = Array.from({ length: 5 }, () => L.pedido()); const o = await Promise.all(Array.from({ length: 10 }, () => paralelo(L.db, "select public.prova_eventos_ciclo()")));
  assert.ok(o.every((x) => x.startsWith("{")), o.join("|")); await L.borda(); await L.ciclo(); for (const m of ms) assert.deepEqual(L.chegou(m.seq), ["a"]); });
caso("CC-13 queda no meio do ciclo (transação desfeita): o ciclo seguinte manda tudo, uma vez", async (L) => {
  await L.assinar("a"); const m = L.pedido(); L.s("begin; select public.prova_eventos_ciclo(); rollback;"); assert.equal(await L.borda(), 0); await L.ciclo(); await L.ciclo(); assert.deepEqual(L.chegou(m.seq), ["a"]); });
caso("CC-14 a borda entregou, mas caiu antes de gravar o resultado: repete com o MESMO eventId (o ChatGPT descarta pelo webhook-id)", async (L) => {
  await L.assinar("a"); const m = L.pedido(); await L.ciclo(); L.s("update prova_eventos.envios set entregue_em = null, status_http = null"); await L.correr(6, 3);
  assert.equal(L.chegou(m.seq).length, 2); assert.equal(new Set(L.recebidos.map((x) => x.webhookId)).size, 1); });
caso("CC-15 Joana integral atendendo: o ChatGPT não é avisado; devolvida: é avisado uma vez", async (L) => {
  L.s(`update joana_memoria.config set valor = 'true' where chave = 'ligada'; update joana_memoria.config set valor = '["teste"]' where chave = 'projetos_ligados'`); await L.assinar("a"); const m = L.pedido();
  L.s(`insert into joana_memoria.chamadas (protocolo, seq_origem, ultima_em) values ('${m.p}', ${m.seq}, now()) on conflict do nothing`); await L.ciclo(); assert.deepEqual(L.chegou(m.seq), []);
  L.s("update joana_memoria.chamadas set devolvida_em = now()"); await L.ciclo(); await L.ciclo(); assert.deepEqual(L.chegou(m.seq), ["a"]); });
// ---------- sem a sessão do Renato
caso("CC-16 ponta a ponta com a tela fechada: aviso, leitura, resposta repetida por queda, confirmação; ao reabrir, uma mensagem e uma resposta", async (L) => {
  await L.assinar("a"); const m = L.pedido("qual o prazo?"); await L.ciclo(); const x = L.recebidos[0];                 // daqui em diante ninguém lê o canal pela tela
  assert.equal((await L.tool("estudio_mensagem", { protocolo: x.data.protocolo, seq: x.data.seq })).texto, "qual o prazo?");
  const idem = "jna-" + hex(24); assert.equal(L.responder(m.p, "sexta-feira", { idem }).status, 201); assert.equal(L.responder(m.p, "sexta-feira", { idem }).status, 200);   // a 1ª resposta HTTP se perdeu
  assert.equal(L.responder(m.p, "sexta, com outro texto").status, 409); await L.tool("estudio_confirmar", { eventId: x.id }); await L.correr(60, 10); assert.deepEqual(L.chegou(m.seq), ["a"]);
  const c = L.b.rpc("conversa", { protocolo: m.p, solicitante: CARLA }); const t = JSON.stringify(c); assert.equal(t.split("sexta-feira").length - 1, 1); assert.ok(!t.includes("com outro texto")); });
caso("CC-17 resposta da Joana por comentar_demanda com a tela fechada: entra na conversa sozinha e não gera lembrete", async (L) => {
  await L.assinar("a"); const m = L.pedido(); await L.ciclo(); L.b.comentarDemanda(L.s(`select demanda from estudio_joana.pedidos where protocolo = '${m.p}'`), "respondido pelo comentário"); await L.ciclo();
  assert.equal(L.sit(m.seq), "respondida"); await L.correr(60, 10); assert.deepEqual(L.chegou(m.seq), ["a"]); });
// ---------- não atrapalhar os donos
const fatoDev = (L) => { L.s(`set session_replication_role = replica; insert into pts_hml.tarefas (id, projeto, ambiente, emissor, corpo_sha256, envelope, estado, seq, executor, camada, processamento, peso)
    values ('TSK-20261225-CC0001', 'teste', 'homologacao', 'solutions-estudio', repeat('a', 64), '{}'::jsonb, 'atribuida', 2, 'dev1-claude', 'externa', 'nenhum', 1);
    insert into pts_hml.ordens (para, tarefa, tipo, texto, origem, humano, selo, estado) values ('dev1-claude', 'TSK-20261225-CC0001', 'executar', 'ordem fictícia', 'joana_mcp', 'joana', 'x', 'em_execucao')`);
  L.s(`insert into pts_hml.ordem_atividade (ordem, agente, fase, detalhe, por) select max(id), 'dev1-claude', 'conclusao', 'fictício', 'dev1-claude' from pts_hml.ordens`); };
caso("CC-18 o despertar do D1 (conclusão de desenvolvedor) segue igual, na mesma rodada das mensagens", async (L) => {
  await L.assinar("d", DEV); await L.assinar("a"); const m = L.pedido(); fatoDev(L); await L.ciclo(); await L.ciclo(); assert.deepEqual(L.recebidos.filter((x) => x.nome === DEV).map((x) => x.data.lembrete), [0]); assert.deepEqual(L.chegou(m.seq), ["a"]); });
so("CC-19 defeito no canal contínuo: o ciclo não cai, o v0.2 assume, o D1 segue e o erro é registrado uma vez por hora", async (L) => {
  await L.assinar("d", DEV); await L.assinar("a"); const m = L.pedido(); fatoDev(L); L.s("alter table prova_eventos.canal_avisos rename column aviso to quebrado"); await L.ciclo(); await L.ciclo();
  assert.deepEqual(L.chegou(m.seq), ["a"]); assert.equal(L.recebidos.filter((x) => x.nome === DEV).length, 1); assert.equal(L.s("select count(*) from prova_eventos.registro where metodo = 'canal_erro'"), "1"); });
so("CC-20 desligado = v0.2 de hoje; ao ligar, o que já foi avisado não repete; ao desligar, volta o v0.2", async (L) => {
  await L.assinar("a"); const m = L.pedido(); await L.ciclo(); assert.deepEqual(L.chegou(m.seq), ["a"]); assert.equal(L.s("select count(*) from prova_eventos.canal_avisos"), "0");
  L.s("select public.prova_eventos_canal('ligar')"); await L.ciclo(); const m2 = L.pedido(); await L.ciclo(); L.s("select public.prova_eventos_canal('desligar')"); await L.ciclo(); const m3 = L.pedido(); await L.ciclo();
  for (const x of [m, m2, m3]) assert.deepEqual(L.chegou(x.seq), ["a"]); semErro(L); }, { ligar: false });
so("CC-21 mensagem anterior ao início não é avisada, mas aparece na situação; religar não muda o início", async (L) => {
  await L.assinar("a"); const m = L.pedido(); L.passar(1500); await L.assinar("a"); L.s("select public.prova_eventos_canal('ligar')"); await L.ciclo(); assert.deepEqual(L.chegou(m.seq), []);
  const s = JSON.parse(L.s("select public.prova_eventos_canal('situacao')")); assert.deepEqual(s.por_estado, { anterior_ao_inicio: 1 }); L.s("select public.prova_eventos_canal('desligar')"); L.s("select public.prova_eventos_canal('ligar')");
  assert.equal(JSON.parse(L.s("select public.prova_eventos_canal('situacao')")).desde, s.desde); }, { ligar: false });
so("CC-22 acúmulo de 25 mensagens: 20 num ciclo e 5 no outro, em ordem, uma vez cada", async (L) => {
  const ms = Array.from({ length: 25 }, () => L.pedido().seq); await L.assinar("a"); assert.equal(await L.ciclo(), 20); assert.equal(await L.ciclo(), 5); assert.equal(await L.ciclo(), 0); assert.deepEqual(L.recebidos.map((x) => x.data.seq), ms); });
so("CC-23 login da Joana desativado: a assinatura dele não recebe mais; a mensagem espera", async (L) => {
  await L.assinar("a"); L.s(`update public.mcp_acessos set ativo = false where user_id = '${JOANA_MCP}'`); const m = L.pedido(); await L.ciclo(); assert.deepEqual(L.chegou(m.seq), []);
  L.s(`update public.mcp_acessos set ativo = true where user_id = '${JOANA_MCP}'`); await L.ciclo(); assert.deepEqual(L.chegou(m.seq), ["a"]); });
so("CC-24 confirmada sem resposta: não há lembrete, e a situação mostra", async (L) => {
  await L.assinar("a"); const m = L.pedido(); await L.ciclo(); await L.tool("estudio_confirmar", { eventId: L.recebidos[0].id }); await L.correr(60, 10); assert.deepEqual(L.chegou(m.seq), ["a"]);
  assert.deepEqual(JSON.parse(L.s("select public.prova_eventos_canal('situacao')")).por_estado, { confirmada_sem_resposta: 1 }); });
so("CC-27 mensagem reservada por um recebedor da Joana (caixa do canal): não há lembrete enquanto ele trata; a reserva vence e o lembrete sai", async (L) => {
  await L.assinar("a"); const m = L.pedido(); await L.ciclo(); L.b.rpc("recebimento_proximos", { consumidor: "teste", reserva_s: 1800, login_mcp: JOANA_MCP }); await L.correr(20); assert.deepEqual(L.chegou(m.seq), ["a"]);
  await L.correr(20); assert.deepEqual(L.chegou(m.seq), ["a", "a"]); });
so("CC-25 Joana respondendo no mesmo instante do ciclo: a resposta dela não é barrada nem cai em impasse", async (L) => {
  await L.assinar("a"); const m = L.pedido(); const dem = L.s(`select demanda from estudio_joana.pedidos where protocolo = '${m.p}'`); L.b.comentarDemanda(dem, "comentário que o ciclo vai importar");
  const p = JSON.stringify({ protocolo: m.p, texto: "resposta direta", idem: "jna-" + hex(24), responde_a: m.seq, login_mcp: JOANA_MCP });
  const r = paralelo(L.db, `do $x$ declare r jsonb; begin perform 1 from estudio_joana.recebimento where evento = ${m.seq} for update; perform pg_sleep(1.5); r := public.estudio_joana('responder', $j$${p}$j$::jsonb); if (r->>'status')::int not in (200, 201) then raise exception '%', r; end if; end $x$; select 'ok'`);
  await new Promise((k) => setTimeout(k, 400)); const c = await paralelo(L.db, "select public.prova_eventos_ciclo()"); assert.ok(c.startsWith("{"), c); assert.equal(await r, "ok"); assert.equal(L.sit(m.seq), "respondida"); });
so("CC-28 um ciclo ainda aberto e outro começando: o segundo sai na hora, sem erro e sem segundo envio", async (L) => {
  await L.assinar("a"); const m = L.pedido(); const um = paralelo(L.db, "begin; select public.prova_eventos_ciclo(); select pg_sleep(1.5); commit;"); await new Promise((k) => setTimeout(k, 500));
  assert.equal(await paralelo(L.db, "select public.prova_eventos_ciclo()"), '{"despachos": 0}'); await um; semErro(L); await L.borda(); await L.ciclo(); assert.deepEqual(L.chegou(m.seq), ["a"]); });
so("CC-29 a Joana assina uma segunda conversa enquanto a primeira ainda tenta: a primeira continua responsável", async (L) => {
  await L.assinar("a"); const m = L.pedido(); L.status = 503; await L.ciclo(); L.status = 202; L.passar(1); await L.assinar("b"); await L.correr(6, 2); assert.deepEqual(L.chegou(m.seq), ["a", "a"]); });
so("CC-26 ninguém além do dono do banco lê as tabelas ou chama a função nova", async (L) => {
  assert.equal(L.s(`select count(*) from unnest(array['anon','authenticated','service_role']) r where has_function_privilege(r, 'public.prova_eventos_canal(text,jsonb)', 'execute')
    or has_table_privilege(r, 'prova_eventos.canal_avisos', 'select,insert,update,delete') or has_table_privilege(r, 'prova_eventos.canal_config', 'select,insert,update,delete')`), "0"); });
