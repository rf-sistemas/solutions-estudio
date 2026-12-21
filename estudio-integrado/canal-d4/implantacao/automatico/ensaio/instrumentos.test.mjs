// D8 · ensaio dos instrumentos do teste automático completo (Renato ↔ Joana pelo recebimento automático do D1).
// Banco: Postgres 16 DESCARTÁVEL com o banco v4 do D4 @9835cf8 + o SQL v0.2 do D1 @f3e6a01 (aplicado por ensaiar-instrumentos.sh).
// O que é REAL aqui: o canal do D4 (rota, cliente, MCP estudio_*), a fila do D8 e as operações SQL do D1 (emitir_estudio, pendentes,
// pegar, resultado, mensagem, confirmar, assinar, cancelar). O que é SIMULADO: o ChatGPT (status do webhook), o pg_cron (chamada do
// ciclo) e o registro que o mcp-estudio do D1 faz em public.mcp_log. O objetivo é provar que prontidao.sql, acompanhar.sql e
// relatorio.mjs dão o veredito certo em cada caso — inclusive nas falhas e duplicidades —, não refazer as provas do D1 (E-0…E-9).
import test from "node:test";
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { laboratorio, bancoPsql } from "../../../teste/apoio.mjs";
import { LOGIN_JOANA_FICTICIO } from "../../../equipe-laboratorio.mjs";
import { avaliar, montar, lerLinhas } from "../relatorio.mjs";

const AQUI = dirname(fileURLToPath(import.meta.url)), DIR = join(AQUI, "..");
const B = bancoPsql(), L = laboratorio(B), JOANA = LOGIN_JOANA_FICTICIO;
// D8_ACOMP: contraprova com uma cópia alterada do acompanhar.sql
const SQL_ACOMP = readFileSync(process.env.D8_ACOMP || join(DIR, "acompanhar.sql"), "utf8"), SQL_PRONT = readFileSync(join(DIR, "prontidao.sql"), "utf8");
const lit = (s) => "'" + String(s).replace(/'/g, "''") + "'";
/** roda um instrumento como o Renato rodaria no SQL editor (com set_config antes), devolvendo as linhas */
function instrumento(sql, cfg = {}) {
  const corpo = sql.replace(/^--.*$/gm, "").trim().replace(/;\s*$/, "");
  const pre = Object.entries(cfg).map(([k, v]) => `select set_config(${lit("d8." + k)}, ${lit(v)}, false);`).join("\n");
  const out = execSync(`${process.env.D4_PSQL} -d ${process.env.D8_DB || "d8lab"} -At -q -v ON_ERROR_STOP=1 -f -`,
    { input: `${pre}\nselect coalesce(jsonb_agg(t), '[]') from (${corpo}) t;`, encoding: "utf8" }).trim();
  return JSON.parse(out.split("\n").pop());
}
const acompanhar = (protocolo, cfg = {}) => instrumento(SQL_ACOMP, { protocolo, ...cfg });
const pront = () => Object.fromEntries(instrumento(SQL_PRONT).map((p) => [p.ordem, p]));
/** comando de escrita no laboratório (DML não cabe no embrulho de leitura do apoio) */
const exec = (q) => execSync(`${process.env.D4_PSQL} -d ${process.env.D8_DB || "d8lab"} -At -q -v ON_ERROR_STOP=1 -f -`, { input: q, encoding: "utf8" });
const pe = async (op, p = {}) => (await B.sql("select public.prova_eventos($1, $2::jsonb) as r", [op, JSON.stringify(p)]))[0].r;

// ── simulação do que fica FORA do banco ──
let webhook = 200;                                   // resposta do ChatGPT ao POST do evento
const entregues = [];                                // eventos que "chegaram" à conversa da Joana
/** um minuto do pg_cron: prova_eventos_ciclo() do D1 sem o pg_net — mesma lista (emitir_estudio + pendentes) e o despacho da Edge */
async function ciclo() {
  const lista = [...(await pe("emitir_estudio")).envios, ...(await pe("pendentes")).envios];
  for (const x of lista) {
    const g = await pe("pegar", { envio: x.envio, token: x.token });
    if (g.status !== 200) continue;
    await pe("resultado", { envio: x.envio, status_http: webhook, erro: webhook >= 300 ? "simulado: ChatGPT respondeu " + webhook : "" });
    if (webhook < 300) entregues.push({ envio: x.envio, token: x.token, evento: JSON.parse(g.corpo) });
  }
  return lista.length;
}
const logMcp = async (ferramenta, args, ok = true) => exec(`insert into public.mcp_log (user_id, client_id, ferramenta, args, ok, ms) values (${lit(JOANA)}::uuid, 'chatgpt-simulado', ${lit(ferramenta)}, ${lit(JSON.stringify(args))}::jsonb, ${ok}, 30);`);
/** a Joana acordada pelo evento: lê (estudio_mensagem), busca o contexto (estudio_pedido), responde (estudio_responder) e confirma */
async function joanaTrata(ev, { responder = true, confirmar = true, texto = "Recebido pelo recebimento automático; sigo pela conversa." } = {}) {
  const { protocolo, seq } = ev.evento.data;
  await pe("registrar", { user_id: JOANA, metodo: "tools/call", detalhe: "" });             // o servidor de eventos do D1 registra assim
  const msg = await pe("mensagem", { protocolo, seq }); assert.equal(msg.status, 200);
  await L.equipe.pedido(protocolo); await logMcp("estudio_pedido", { protocolo });
  if (responder) { const r = await L.equipe.responder(protocolo, texto); await logMcp("estudio_responder", { protocolo, texto: "(omitido)" }, !!r); }
  if (confirmar) await pe("confirmar", { event_id: ev.evento.eventId, user_id: JOANA, obs: "ensaio" });
  return msg;
}
const SUB = "sub_" + "d8".repeat(16), SUB2 = "sub_" + "e9".repeat(16);
const assinar = (id) => pe("assinar", { id, user_id: JOANA, nome: "solutions.estudio.mensagem", url: "https://chatgpt.invalid/hook/" + id, host: "chatgpt.invalid",
  segredo: "whsec_" + Buffer.alloc(32, 7).toString("base64"), refresh_before: new Date(Date.now() + 86400e3).toISOString() });
const ultimaResp = (a) => a.fila.respostas(a.u).at(-1).resposta;
async function falar(a, texto) { a.fila.enfileirar(a.u, "conversar", { projeto: "teste", texto, anexos: [] }); await a.fila.esvaziar(a.u); return ultimaResp(a).protocolo; }
const C = ["c1_enviada", "c2_evento_chegou", "c3_joana_leu", "c4_respondeu_pelo_conector", "c5_resposta_na_conversa", "c6_confirmado_sem_duplicidade"];
const estados = (l) => C.map((k) => l[k]).join(" ");

const renato = L.aba("renato"), ana = L.aba("func01"), bruno = L.aba("func02"), carla = L.aba("func03");
let P_RENATO, P_CARLA;

test("I01 prontidão ANTES do passo 3: login da Joana ok, sem assinatura → PENDENTE; mensagem anterior à assinatura fica 'fora'", async () => {
  exec(`insert into public.mcp_acessos (user_id, nome, papel) values (${lit(JOANA)}::uuid, 'Joana (fictícia)', 'joana') on conflict (user_id) do update set papel = 'joana', ativo = true;`);
  const p = pront();
  assert.equal(p[1].situacao, "ok", "md5 do SQL v0.2 do D1 confere");
  assert.equal(p[2].situacao, "ok"); assert.equal(p[6].situacao, "PENDENTE"); assert.equal(p[7].situacao, "PENDENTE");
  assert.equal(p[8].situacao, "ok"); assert.equal(p[9].valor, "estudio_joana/4"); assert.equal(p[10].situacao, "ok");
  P_CARLA = await falar(carla, "Pedido feito antes de a Joana assinar o evento (fictício).");
  assert.equal(await ciclo(), 0, "sem assinatura, o D1 não emite");
  const [l] = acompanhar(P_CARLA);
  assert.equal(estados(l), "ok fora fora fora fora fora"); assert.deepEqual(l.codigos, ["E-SEM-ASSINATURA"]);
  assert.equal(avaliar([l]).veredito, "INCOMPLETO");
});

test("I02 caminho feliz: pedido e mensagem do Renato → evento → Joana lê, busca contexto, responde e confirma → 6 cenários ok, tempos medidos", async () => {
  await assinar(SUB);
  const p = pront(); assert.equal(p[6].situacao, "ok"); assert.equal(p[7].situacao, "ok");
  assert.equal(acompanhar(P_CARLA)[0].c2_evento_chegou, "fora", "mensagem anterior à assinatura continua fora (o D1 também não a emite)");
  assert.equal(await ciclo(), 0);
  P_RENATO = await falar(renato, "Quero o relatório semanal de entregas do projeto de teste (fictício).");
  let [l] = acompanhar(P_RENATO);
  assert.equal(estados(l), "ok aguardando aguardando aguardando aguardando aguardando", "antes do cron: tudo aguardando, nada é falha");
  assert.equal(await ciclo(), 1);
  const ev = entregues.at(-1); assert.equal(ev.evento.name, "solutions.estudio.mensagem"); assert.equal(ev.evento.data.tipo, "pedido");
  assert.equal(ev.evento.data.texto, undefined, "o evento não leva o texto");
  const msg = await joanaTrata(ev); assert.match(msg.texto, /relatório semanal/);
  await falar(renato, "Pode ser por semana fechada, de segunda a domingo.");
  assert.equal(await ciclo(), 1); const ev2 = entregues.at(-1); assert.equal(ev2.evento.data.tipo, "mensagem_solicitante");
  await joanaTrata(ev2, { texto: "Combinado: semana fechada." });
  const linhas = acompanhar(P_RENATO);
  assert.equal(linhas.length, 2);
  for (const x of linhas) {
    assert.equal(estados(x), "ok ok ok ok ok ok", JSON.stringify(x)); assert.deepEqual(x.codigos, []);
    assert.equal(x.n_eventos, 1); assert.equal(x.n_respostas, 1); assert.equal(x.n_confirmados, 1); assert.equal(x.tentativas, 1);
    for (const k of ["s_emissao", "s_entrega", "s_leitura", "s_resposta", "s_confirmacao"]) assert.ok(Number(x[k]) >= 0, k);
    assert.ok(Number(x.s_entrega) <= Number(x.s_resposta) && Number(x.s_resposta) <= Number(x.s_confirmacao), "ordem t2 ≤ t4 ≤ t5");
  }
  const r = montar({ acompanhar: linhas, prontidao: instrumento(SQL_PRONT) });
  assert.equal(r.veredito, "APROVADO"); assert.match(r.texto, /F2 .*pendente de login real/);
});

test("I03 sem duplicidade: ciclo repetido não reemite, webhook repetido é recusado (409), confirmação repetida não conta duas vezes", async () => {
  assert.equal(await ciclo(), 0); assert.equal(await ciclo(), 0);
  const ev = entregues.at(-1);
  assert.equal((await pe("pegar", { envio: ev.envio, token: ev.token })).status, 409);
  await pe("confirmar", { event_id: ev.evento.eventId, user_id: JOANA, obs: "de novo" });
  await L.equipe.responder(P_RENATO, "Combinado: semana fechada.");           // mesma resposta repetida = idempotente no D4
  const linhas = acompanhar(P_RENATO);
  for (const x of linhas) { assert.equal(estados(x), "ok ok ok ok ok ok"); assert.equal(x.n_eventos, 1); assert.equal(x.n_confirmados, 1); assert.equal(x.n_respostas, 1); }
});

test("I04 falha de entrega: ChatGPT 500 → E-ENTREGA; nova tentativa do D1 (mesmo eventId) entrega → 'atenção' E-NOVA-TENTATIVA, veredito com ressalvas", async () => {
  webhook = 500;
  const P = await falar(ana, "Pedido para testar a falha de entrega do evento (fictício).");
  assert.equal(await ciclo(), 1);
  let [l] = acompanhar(P, { sla_entrega_s: 0 });
  assert.equal(l.c2_evento_chegou, "falha"); assert.ok(l.codigos.includes("E-ENTREGA")); assert.equal(l.status_http, "500"); assert.match(l.erro_entrega, /500/);
  assert.equal(avaliar([l]).veredito, "REPROVADO");
  const eid = l.event_id;
  assert.equal(await ciclo(), 0, "antes da espera de 2 min, nada é reenviado");
  exec(`update prova_eventos.envios set criado_em = criado_em - interval '3 minutes' where event_id = ${lit(eid)};`);   // só o relógio do laboratório
  webhook = 200;
  assert.equal(await ciclo(), 1);
  const ev = entregues.at(-1); assert.equal(ev.evento.eventId, eid, "mesmo eventId na nova tentativa");
  await joanaTrata(ev);
  [l] = acompanhar(P);
  assert.equal(estados(l), "ok atencao ok ok ok ok"); assert.equal(l.tentativas, 2); assert.equal(l.n_eventos, 1);
  assert.ok(l.codigos.includes("E-NOVA-TENTATIVA"));
  assert.equal(avaliar([...acompanhar(P_RENATO), l]).veredito, "APROVADO COM RESSALVAS");
});

test("I05 evento entregue sem ação da Joana: aguardando no prazo; passado o prazo → J-NAO-LEU, J-SEM-RESPOSTA, J-SEM-CONFIRMAR (REPROVADO)", async () => {
  const P = await falar(bruno, "Pedido para testar a Joana sem responder (fictício).");
  assert.equal(await ciclo(), 1);
  let [l] = acompanhar(P);
  assert.equal(estados(l), "ok ok aguardando aguardando aguardando aguardando"); assert.equal(avaliar([l]).veredito, "EM ANDAMENTO");
  [l] = acompanhar(P, { sla_resposta_s: 0 });
  assert.equal(estados(l), "ok ok falha falha falha falha");
  for (const c of ["J-NAO-LEU", "J-SEM-RESPOSTA", "J-SEM-CONFIRMAR"]) assert.ok(l.codigos.includes(c), c);
  assert.equal(avaliar([l]).veredito, "REPROVADO");
});

test("I06 resposta duplicada: a Joana trata o mesmo evento duas vezes com textos diferentes → D-RESPOSTA (cenário 6 em falha)", async () => {
  const ev = entregues.at(-1);
  await joanaTrata(ev, { texto: "Primeira resposta ao pedido do Bruno." });
  await joanaTrata(ev, { texto: "Segunda resposta ao mesmo pedido (duplicada)." });
  const [l] = acompanhar(ev.evento.data.protocolo);
  assert.equal(l.n_respostas, 2); assert.equal(l.n_confirmados, 1, "a confirmação do D1 é idempotente");
  assert.equal(l.c6_confirmado_sem_duplicidade, "falha"); assert.ok(l.codigos.includes("D-RESPOSTA"));
});

test("I07 duas conversas assinadas: prontidão acusa; cada mensagem vira 2 eventos → D-ASSINATURAS + D-EVENTO", async () => {
  await assinar(SUB2);
  assert.equal(pront()[6].situacao, "PENDENTE");
  await falar(carla, "Mensagem na conversa da Carla com duas assinaturas ativas (fictício).");
  assert.equal(await ciclo(), 2);
  for (const ev of entregues.slice(-2)) await joanaTrata(ev, { responder: ev === entregues.at(-1) });
  const l = acompanhar(P_CARLA).find((x) => x.tipo === "mensagem_solicitante");
  assert.equal(l.assinaturas_no_momento, 2); assert.equal(l.n_eventos, 2);
  assert.ok(l.codigos.includes("D-ASSINATURAS") && l.codigos.includes("D-EVENTO")); assert.equal(l.c6_confirmado_sem_duplicidade, "falha");
  await pe("cancelar", { id: SUB2, user_id: JOANA });
  assert.equal(pront()[6].situacao, "ok");
});

test("I08 resposta pela caixa manual ANTES do evento: o instrumento distingue (J-RESPOSTA-ANTES-DO-EVENTO); sem estudio_responder no log → J-RESPOSTA-SEM-MCP", async () => {
  await falar(renato, "Mais uma mensagem do Renato (fictício).");
  await L.equipe.responder(P_RENATO, "Respondida pela caixa, antes do evento.");   // sem registro do mcp-estudio
  assert.equal(await ciclo(), 1); await pe("confirmar", { event_id: entregues.at(-1).evento.eventId, user_id: JOANA, obs: "" });
  const l = acompanhar(P_RENATO).at(-1);
  assert.equal(l.c4_respondeu_pelo_conector, "falha"); assert.ok(l.codigos.includes("J-RESPOSTA-SEM-MCP"));
  await logMcp("estudio_responder", { protocolo: P_RENATO });
  exec(`update public.mcp_log set quando = (select min(em) from estudio_joana.eventos where protocolo = ${lit(P_RENATO)} and tipo = 'resposta_joana' and seq > (select max(seq) from estudio_joana.eventos where protocolo = ${lit(P_RENATO)} and tipo = 'mensagem_solicitante')) where id = (select max(id) from public.mcp_log);`);
  const l2 = acompanhar(P_RENATO).at(-1);
  assert.ok(l2.codigos.includes("J-RESPOSTA-ANTES-DO-EVENTO"), JSON.stringify(l2.codigos));
});

test("I09 relatório: lê a saída do conector Supabase (texto com o JSON dentro) e a saída pura; nada de texto de mensagem nem uuid", async () => {
  const linhas = acompanhar(P_RENATO).slice(0, 2);
  const embrulho = JSON.stringify({ result: "Below is the result ... <untrusted-data-x>\n" + JSON.stringify(linhas) + "\n</untrusted-data-x>" });
  assert.deepEqual(lerLinhas(embrulho), linhas); assert.deepEqual(lerLinhas(JSON.stringify(linhas)), linhas); assert.deepEqual(lerLinhas("[]"), []);
  const r = montar({ acompanhar: linhas });
  assert.equal(r.veredito, "APROVADO");
  assert.doesNotMatch(r.texto, /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/); assert.doesNotMatch(r.texto, /relatório semanal/);
  assert.equal(Object.keys(linhas[0]).some((k) => /texto|user_id|segredo|url/.test(k)), false, "a consulta não expõe texto, pessoa, segredo nem url");
});

test("I10 os instrumentos são só leitura: rodar prontidão e acompanhamento não muda nenhuma tabela", async () => {
  const foto = async () => JSON.stringify(await B.sql(`select (select count(*) from estudio_joana.eventos) e, (select count(*) from prova_eventos.envios) v,
    (select count(*) from prova_eventos.registro) r, (select count(*) from public.mcp_log) m, (select max(confirmado_em) from prova_eventos.envios) c,
    (select sum(tentativas) from prova_eventos.envios) t, (select string_agg(hash, '') from estudio_joana.eventos) h`));
  const antes = await foto(); pront(); acompanhar(P_RENATO); instrumento(SQL_ACOMP); assert.equal(await foto(), antes);
});
