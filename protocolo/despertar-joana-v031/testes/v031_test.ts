// DESPERTAR DA JOANA v0.3.1 · recuperação (D1, 24/12/2026). SQL e núcleo reais, PG16 descartável, dados fictícios. Rodar por rodar.sh.
// Cada teste parte de dados limpos. pg_net = tabela net.fila, esvaziada pelo mesmo despachar() da borda. O "relógio" anda recuando as datas gravadas.
const { tratar, despachar } = await import(Deno.env.get("NUCLEO")!);
const eq = (a: unknown, b: unknown, m = "") => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m}: ${JSON.stringify(a)} != ${JSON.stringify(b)}`); };
const ok = (c: unknown, m = "") => { if (!c) throw new Error("falhou: " + m); };
const [PSQL, ...PARGS] = Deno.env.get("PSQL")!.split(" ");
// uma sessão psql por suíte, por dois canais nomeados (leitura e escrita síncronas): abrir um processo por consulta deixava a suíte lenta
const dir = Deno.makeTempDirSync(); new Deno.Command("mkfifo", { args: [dir + "/e", dir + "/s"] }).outputSync();
const filho = new Deno.Command("bash", { args: ["-c", 'e=$1; s=$2; shift 2; exec "$@" <"$e" >"$s" 2>&1', "x", dir + "/e", dir + "/s", PSQL, ...PARGS, "-At", "-q"], stdin: "null", stdout: "null", stderr: "null" }).spawn(); filho.unref();
const ent = Deno.openSync(dir + "/e", { write: true }), sai = Deno.openSync(dir + "/s"), buf = new Uint8Array(65536); let nq = 0;
const sql = (q: string) => { const fim = `@@fim${++nq}@@`; let bytes = new TextEncoder().encode(`begin;\n${q}\n;\n\\echo ${fim} :ERROR\ncommit;\nreset session_replication_role;\n\\echo ${fim}z\n`);
  while (bytes.length) bytes = bytes.subarray(ent.writeSync(bytes)); let t = ""; const dec = new TextDecoder();
  while (!t.includes(fim + "z\n")) { const n = sai.readSync(buf); if (n === null) throw new Error("o psql encerrou: " + t); t += dec.decode(buf.subarray(0, n), { stream: true }); }
  const c = t.slice(0, t.indexOf(fim)); if (/^ERROR:|^FATAL:/m.test(c)) throw new Error(c); return c.trim(); };
const lit = (s: string) => "$q$" + s + "$q$";
const rpc = async (op: string, p: Record<string, unknown>) => JSON.parse(sql(`select public.prova_eventos(${lit(op)}, ${lit(JSON.stringify(p))}::jsonb)`));
const JOANA = "53f72002-0000-0000-0000-0000000000d1", OUTRA = "53f72002-0000-0000-0000-0000000000d2", RENATO = "a8900fbb-0000-0000-0000-0000000000d1";
sql(`insert into public.mcp_acessos (user_id, nome, papel, ativo) values ('${JOANA}', 'Joana', 'joana', true), ('${OUTRA}', 'Outra', 'joana', true), ('${RENATO}', 'Renato', 'renato', true)
  on conflict (user_id) do update set papel = excluded.papel, ativo = true`);
const SEG = "whsec_" + btoa("chave-de-teste-do-chatgpt-32bytes!!"), CB = "https://connectors.api.openai.com/callback/", EV = "solutions.estudio.desenvolvedor";
let resposta = 202; const recebidos: { onde: string; h: Record<string, string>; j: any }[] = [];
const deps = { rpc, agora: () => Date.now(), permitida: async () => ({ ok: true, host: "connectors.api.openai.com" }),
  buscar: async (url: string, init: RequestInit) => { const j = JSON.parse(String(init.body)); if (j.type === "verification") return Response.json({ challenge: j.challenge });
    recebidos.push({ onde: url.slice(CB.length), h: init.headers as Record<string, string>, j }); return new Response(null, { status: resposta }); } };
const mcp = (uid: string, method: string, params: unknown = {}) => tratar({ jsonrpc: "2.0", id: 1, method, params }, uid, deps);
const ferramenta = async (uid: string, name: string, args: unknown) => (await mcp(uid, "tools/call", { name, arguments: args })).result;
const assinar = async (onde: string, uid = JOANA): Promise<string> => { const r = await mcp(uid, "events/subscribe", { name: EV, arguments: {}, delivery: { mode: "webhook", url: CB + onde, secret: SEG } });
  ok(r.result?.id, JSON.stringify(r)); return r.result.id; };
const cancelar = (onde: string, uid = JOANA) => mcp(uid, "events/unsubscribe", { name: EV, arguments: {}, delivery: { mode: "webhook", url: CB + onde } });
const vencer = (id: string) => sql(`update prova_eventos.assinaturas set refresh_before = now() - interval '1 second' where id = '${id}'`);
const bomba = async () => { const fila = JSON.parse(sql("select coalesce(json_agg(json_build_object('id', id, 'body', body) order by id), '[]') from net.fila where not feito"));
  const st: number[] = []; for (const f of fila) { st.push((await despachar(f.body.envio, f.body.token, deps)).status); sql(`update net.fila set feito = true where id = ${f.id}`); } return st; };
const perder = () => sql("update net.fila set feito = true where not feito");     // o pedido de despacho se perde antes de chegar à borda
const ciclo = async () => { sql("select public.prova_eventos_ciclo()"); return await bomba(); };
const T031 = sql("select count(*) from information_schema.columns where table_schema = 'prova_eventos' and table_name = 'dev_envios' and column_name = 'pedido_em'") === "1";
const passar = (min: number) => { const i = `interval '${min} minutes'`; sql(`update prova_eventos.assinaturas set criada_em = criada_em - ${i}, verificada_em = verificada_em - ${i}, refresh_before = refresh_before - ${i};
  update prova_eventos.envios set criado_em = criado_em - ${i}, entregue_em = entregue_em - ${i}; update prova_eventos.dev_fila set em = em - ${i}, entrou_em = entrou_em - ${i};
  set session_replication_role = replica; update pts_hml.ordem_atividade set em = em - ${i};` + (T031 ? `update prova_eventos.dev_envios set pedido_em = pedido_em - ${i};` : "")); };
let nT = 0;
const fato = (fase = "conclusao") => { const id = "TSK-20261224-DR" + String(++nT).padStart(4, "0");
  const o = sql(`set session_replication_role = replica; insert into pts_hml.tarefas (id, projeto, ambiente, emissor, corpo_sha256, envelope, estado, seq, executor, camada, processamento, peso)
    values ('${id}', 'teste', 'homologacao', 'solutions-estudio', repeat('a', 64), '{}'::jsonb, 'atribuida', 2, 'dev1-claude', 'externa', 'nenhum', 1);
    insert into pts_hml.ordens (para, tarefa, tipo, texto, origem, humano, selo, estado) values ('dev1-claude', '${id}', 'executar', 'ordem fictícia', 'joana_mcp', 'joana', 'x', 'em_execucao') returning id`).split("\n").pop();
  return Number(sql(`insert into pts_hml.ordem_atividade (ordem, agente, fase, detalhe, por) values (${o}, 'dev1-claude', '${fase}', 'fictício', 'dev1-claude') returning id`).split("\n").pop()); };
const chegou = (a?: number) => recebidos.filter((x) => a === undefined || x.j.data.atividade === a).map((x) => `${x.onde}:${x.j.data.lembrete}`);
const tratada = (a: number) => sql(`select tratada_em is not null from prova_eventos.dev_fila where atividade = ${a}`) === "t";
const caso = (nome: string, f: () => Promise<void>) => Deno.test(nome, async () => {
  sql("truncate net.fila, prova_eventos.dev_envios, prova_eventos.dev_fila, prova_eventos.envios, prova_eventos.assinaturas, prova_eventos.registro; set session_replication_role = replica; delete from pts_hml.ordem_atividade");
  recebidos.length = 0; resposta = 202; await f(); });

// ---- L-A: endereço novo
caso("DR-01 primeira assinatura não puxa o passado", async () => { fato(); passar(5); await assinar("a"); await ciclo(); await ciclo(); eq(chegou(), []); });
caso("DR-02 vencida e renovada no MESMO endereço: o fato do intervalo sai uma vez", async () => {
  const s = await assinar("a"); passar(5); vencer(s); const x = fato(); await bomba(); passar(5); eq(chegou(), []);
  eq(await assinar("a"), s, "mesma assinatura"); await ciclo(); await ciclo(); eq(chegou(x), ["a:0"]); });
caso("DR-03 vencida e renovada em endereço NOVO: o fato do intervalo sai uma vez no novo", async () => {
  const s = await assinar("a"); passar(5); vencer(s); const x = fato(); await bomba(); passar(5); await assinar("b"); await ciclo(); await ciclo(); eq(chegou(x), ["b:0"]); });
caso("DR-04 cancelada (o endereço respondeu 410) e assinada em endereço NOVO: o fato sai no novo", async () => {
  await assinar("a"); passar(5); resposta = 410; const x = fato(); await bomba(); resposta = 202; passar(5); await assinar("b"); await ciclo(); await ciclo(); eq(chegou(x), ["a:0", "b:0"]); });
caso("DR-05 duas assinaturas ativas: a segunda não puxa o que a primeira já responde", async () => {
  await assinar("a"); passar(5); const x = fato(); await bomba(); passar(5); await assinar("b"); await ciclo(); await ciclo(); eq(chegou(x), ["a:0"]); });
caso("DR-06 endereço antigo ainda ativo, mas esgotado (5 tentativas): o novo assume", async () => {
  await assinar("a"); passar(5); resposta = 500; const x = fato(); await bomba(); for (let i = 0; i < 5; i++) { passar(40); await ciclo(); } const antes = chegou(x).length; eq(antes, 5);
  resposta = 202; await assinar("b"); await ciclo(); await ciclo(); eq(chegou(x).slice(antes), ["b:0"]); });
caso("DR-07 entregue e não confirmado: o endereço novo continua a contagem dos lembretes, sem recomeçar", async () => {
  const s = await assinar("a"); passar(5); const x = fato(); await bomba(); passar(11); await ciclo(); eq(chegou(x), ["a:0", "a:1"]);
  vencer(s); await assinar("b"); await ciclo(); passar(31); await ciclo(); passar(60); await ciclo(); eq(chegou(x), ["a:0", "a:1", "b:2"]); });
caso("DR-08 várias trocas seguidas de endereço: um aviso por endereço, nunca dois no mesmo", async () => {
  let s = await assinar("a"); passar(5); const x = fato(); await bomba();
  for (const e of ["b", "c", "d"]) { vencer(s); passar(1); s = await assinar(e); await ciclo(); await ciclo(); } eq(chegou(x), ["a:0", "b:1", "c:2", "d:2"]); });
caso("DR-09 dois endereços novos ao mesmo tempo: só um herda", async () => {
  const s = await assinar("a"); passar(5); vencer(s); const x = fato(); passar(5); await assinar("b"); await assinar("c"); await ciclo(); await ciclo(); eq(chegou(x).length, 1); });
caso("DR-10 fato tratado ou com mais de 48 h não vai para o endereço novo, mesmo se entrou tarde na fila", async () => {
  const s = await assinar("a"); passar(5); const x = fato(); await bomba(); ok(!(await ferramenta(JOANA, "estudio_confirmar", { eventId: recebidos[0].j.eventId })).isError); vencer(s);
  const velho = fato(); sql(`update prova_eventos.assinaturas set criada_em = now() - interval '60 hours'; update prova_eventos.dev_fila set em = now() - interval '49 hours' where atividade = ${velho}`);
  await assinar("b"); await ciclo(); eq([chegou(x), chegou(velho)], [["a:0"], []]); });
caso("DR-11 isolamento: a assinatura de outra pessoa, ou de outro evento, não dá direito ao passado", async () => {
  const s = await assinar("a"); await mcp(OUTRA, "events/subscribe", { name: "solutions.estudio.mensagem", arguments: {}, delivery: { mode: "webhook", url: CB + "m", secret: SEG } });
  passar(5); vencer(s); fato(); passar(5); await assinar("z", OUTRA); await ciclo(); await ciclo(); eq(chegou(), []); });

// ---- L-B e L-C: vencimento e perda entre a emissão e o despacho
caso("DR-12 vence entre a emissão e o despacho; renova no MESMO endereço: sai uma vez, com o mesmo eventId", async () => {
  const s = await assinar("a"); passar(5); const x = fato(); const id = sql("select event_id from prova_eventos.dev_envios"); vencer(s); eq(await bomba(), [410], "a borda recusa");
  eq(sql("select tentativas from prova_eventos.envios"), "0", "sem contar tentativa"); passar(5); await assinar("a"); await ciclo(); passar(5); await ciclo(); eq(chegou(x), ["a:0"]); eq(recebidos[0].j.eventId, id); });
caso("DR-13 vence entre a emissão e o despacho; renova em endereço NOVO: sai uma vez no novo", async () => {
  const s = await assinar("a"); passar(5); const x = fato(); vencer(s); eq(await bomba(), [410]); passar(5); await assinar("b"); await ciclo(); passar(5); await ciclo(); eq(chegou(x), ["b:0"]); });
caso("DR-14 pedido de despacho perdido (borda fora do ar): é pedido de novo com espera crescente, e entregue uma vez", async () => {
  await assinar("a"); passar(5); const x = fato(); perder(); await ciclo(); eq(chegou(), [], "antes de 2 min, nada");
  let pedidos = 0; for (let m = 0; m < 30; m++) { passar(1); sql("select public.prova_eventos_ciclo()"); pedidos += Number(sql("select count(*) from net.fila where not feito")); perder(); }
  ok(pedidos >= 3 && pedidos <= 5, `em 30 min fora do ar, de 3 a 5 pedidos; houve ${pedidos}`); passar(33); await ciclo(); await ciclo(); eq(chegou(x), ["a:0"]); });
caso("DR-15 o pedido antigo chega atrasado depois do novo: a borda recusa e não há segundo aviso", async () => {
  await assinar("a"); passar(5); const x = fato(); const velho = JSON.parse(sql("select body from net.fila")); perder(); passar(3); await ciclo(); eq((await despachar(velho.envio, velho.token, deps)).status, 403); eq(chegou(x), ["a:0"]); });
caso("DR-16 410 e a MESMA assinatura é verificada de novo: o fato sai de novo com o mesmo eventId", async () => {
  await assinar("a"); passar(5); resposta = 410; const x = fato(); await bomba(); resposta = 202; passar(5); await assinar("a"); await ciclo(); await ciclo(); eq(chegou(x), ["a:0", "a:0"]); eq(recebidos[0].j.eventId, recebidos[1].j.eventId); });
caso("DR-17 esgotado (5 tentativas): uma nova chance por renovação da mesma assinatura, e só uma", async () => {
  await assinar("a"); passar(5); resposta = 500; const x = fato(); await bomba(); for (let i = 0; i < 6; i++) { passar(40); await ciclo(); } eq(chegou(x).length, 5, "sem renovar, para em 5");
  await assinar("a"); await ciclo(); passar(40); await ciclo(); eq(chegou(x).length, 6); resposta = 202; await assinar("a"); await ciclo(); await ciclo(); eq(chegou(x).length, 7); ok(sql("select entregue_em is not null from prova_eventos.envios") === "t"); });

// ---- confirmação e identificador
caso("DR-18 confirmação recusada ou que não chega NÃO marca tratado, e o fato segue pendente com o identificador", async () => {
  await assinar("a"); passar(5); const x = fato(); await bomba(); const id = recebidos[0].j.eventId;
  ok((await ferramenta(RENATO, "estudio_confirmar", { eventId: id })).isError, "outro login"); ok((await ferramenta(JOANA, "estudio_confirmar", {})).isError, "sem eventId");
  ok((await ferramenta(JOANA, "estudio_confirmar", { eventId: "evt_est_" + "0".repeat(24) })).isError, "eventId que não existe"); eq(tratada(x), false);
  const falha = { ...deps, rpc: async (op: string, p: any) => { if (op === "confirmar") throw new Error("banco indisponível"); return rpc(op, p); } }; let caiu = false;
  try { await tratar({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "estudio_confirmar", arguments: { eventId: id } } }, JOANA, falha); } catch { caiu = true; } ok(caiu, "erro do banco não vira sucesso"); eq(tratada(x), false);
  const p = JSON.parse((await ferramenta(JOANA, "desenvolvedor_pendentes", {})).content[0].text).pendentes; eq(p.map((y: any) => [y.atividade, y.event_id]), [[x, id]]);
  ok(!(await ferramenta(JOANA, "estudio_confirmar", { eventId: p[0].event_id })).isError); eq(tratada(x), true); });
caso("DR-19 confirmar pelo identificador do endereço novo encerra também o do antigo", async () => {
  const s = await assinar("a"); passar(5); const x = fato(); await bomba(); vencer(s); await assinar("b"); await ciclo(); eq(chegou(x), ["a:0", "b:1"]);
  ok(!(await ferramenta(JOANA, "estudio_confirmar", { eventId: recebidos[1].j.eventId })).isError); eq(sql("select count(*) from prova_eventos.envios where confirmado_em is null"), "0");
  await assinar("a"); passar(31); await ciclo(); eq(chegou(x).length, 2); });
caso("DR-20 o identificador vai em todo envio (corpo e webhook-id), e nunca dentro de data; o contrato da mensagem não muda", async () => {
  const s = await assinar("a"); passar(5); fato(); fato("impedimento"); await bomba(); passar(11); await ciclo(); vencer(s); await assinar("b"); await ciclo(); ok(recebidos.length >= 4);
  for (const r of recebidos) { ok(/^evt_est_[0-9a-f]{24}$/.test(r.j.eventId), "eventId no corpo"); eq(r.h["webhook-id"], r.j.eventId); eq(Object.keys(r.j).sort(), ["cursor", "data", "eventId", "name", "timestamp"]);
    eq(Object.keys(r.j.data).sort(), ["agente", "atividade", "em", "fase", "lembrete", "ordem", "tarefa", "tipo"]); ok([0, 1, 2].includes(r.j.data.lembrete)); } });
