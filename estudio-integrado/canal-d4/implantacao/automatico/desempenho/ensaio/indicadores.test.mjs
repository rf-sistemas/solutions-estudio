// D8 · ensaio do indicadores.sql + indicadores.mjs (M1–M4) — Postgres 16 DESCARTÁVEL, dados fictícios, banco do D4 v4 (HML) ou v5.2.
// Real: canal do D4 (rota, cliente, MCP, SQL), fila do D8 e as operações SQL do D1. Simulado: ChatGPT (status do webhook), o pg_cron
// (chamada do ciclo), a linha que o mcp-estudio grava em public.mcp_log e os logs da tela (para o M4).
// O que se prova: M3 é a resposta DEFINITIVA (a de recebimento não conta), as duplicidades e as chamadas redundantes aparecem, e — na
// v5.2 do D4 — o efeito de responder "recebido" antes da resposta definitiva.
import test from "node:test";
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { laboratorio, bancoPsql } from "../../../../teste/apoio.mjs";
import { LOGIN_JOANA_FICTICIO } from "../../../../equipe-laboratorio.mjs";
import { indicadores, montar, resumo } from "../indicadores.mjs";

const AQUI = dirname(fileURLToPath(import.meta.url));
const SQL_IND = readFileSync(join(AQUI, "../indicadores.sql"), "utf8");
const B = bancoPsql(), L = laboratorio(B), JOANA = LOGIN_JOANA_FICTICIO;
const V52 = B.sql("select to_regclass('estudio_joana.recebimento') is not null as v").then((r) => r[0].v);
const lit = (s) => "'" + String(s).replace(/'/g, "''") + "'";
const psql = (q) => execSync(`${process.env.D4_PSQL} -d ${process.env.D8_DB || "d8lab"} -At -q -v ON_ERROR_STOP=1 -f -`, { input: q, encoding: "utf8" }).trim();
const ind = (protocolo) => {
  const corpo = SQL_IND.replace(/^--.*$/gm, "").trim().replace(/;\s*$/, "");
  return JSON.parse(psql(`select coalesce(jsonb_agg(t), '[]') from (${corpo}) t;`).split("\n").pop()).filter((l) => !protocolo || l.protocolo === protocolo);
};
const pe = async (op, p = {}) => (await B.sql("select public.prova_eventos($1, $2::jsonb) as r", [op, JSON.stringify(p)]))[0].r;
const logMcp = (f, args) => psql(`insert into public.mcp_log (user_id, client_id, ferramenta, args, ok, ms) values (${lit(JOANA)}::uuid, 'chatgpt-simulado', ${lit(f)}, ${lit(JSON.stringify(args))}::jsonb, true, 30);`);
const hex = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((x) => x.toString(16).padStart(2, "0")).join("");
/** a ferramenta estudio_responder do D4 (MCP), como a Joana chama; com responde_a (v5.2) quando pedido */
async function responder(protocolo, texto, respondeA = null) {
  const p = { protocolo, texto, idem: "jna-" + hex(12), login_mcp: JOANA, ...(respondeA ? { responde_a: String(respondeA) } : {}) };
  const r = await B.rpc("responder", p); logMcp("estudio_responder", { protocolo }); return r;
}
/** um minuto do pg_cron + despacho da Edge do D1 (ChatGPT aceita) → devolve os eventos entregues */
async function ciclo() {
  const out = [];
  for (const x of [...(await pe("emitir_estudio")).envios, ...(await pe("pendentes")).envios]) {
    const g = await pe("pegar", { envio: x.envio, token: x.token }); if (g.status !== 200) continue;
    await pe("resultado", { envio: x.envio, status_http: 200, erro: "" }); out.push(JSON.parse(g.corpo));
  }
  return out;
}
const ler = async (ev) => { await pe("registrar", { user_id: JOANA, metodo: "tools/call", detalhe: "" }); await L.equipe.pedido(ev.data.protocolo); logMcp("estudio_pedido", { protocolo: ev.data.protocolo }); };
const confirmar = (ev) => pe("confirmar", { event_id: ev.eventId, user_id: JOANA, obs: "ensaio" });
const ab = { renato: L.aba("renato"), ana: L.aba("func01"), bruno: L.aba("func02"), carla: L.aba("func03") };
async function falar(a, texto) { a.fila.enfileirar(a.u, "conversar", { projeto: "teste", texto, anexos: [] }); await a.fila.esvaziar(a.u); return a.fila.respostas(a.u).at(-1).resposta.protocolo; }
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

test("X0 preparação: login MCP da Joana (papel joana) e assinatura do evento do D1", async () => {
  psql(`insert into public.mcp_acessos (user_id, nome, papel) values (${lit(JOANA)}::uuid, 'Joana (fictícia)', 'joana') on conflict (user_id) do update set papel = 'joana', ativo = true;`);
  await pe("assinar", { id: "sub_" + "d8".repeat(16), user_id: JOANA, nome: "solutions.estudio.mensagem", url: "https://chatgpt.invalid/hook", host: "chatgpt.invalid",
    segredo: "whsec_" + Buffer.alloc(32, 7).toString("base64"), refresh_before: new Date(Date.now() + 86400e3).toISOString() });
  console.log("banco do D4:", (await V52) ? "v5.2 (estudio_joana.recebimento presente)" : "v4");
});

test("X1 resposta única: M1, M2 e M3 medidos; M3 = a resposta; sem intermediária nem duplicidade", async () => {
  const P = await falar(ab.renato, "Pedido para medir os indicadores M1 a M4 (fictício).");
  const [ev] = await ciclo(); await ler(ev); await espera(50);
  const r = await responder(P, "Resposta definitiva ao pedido (fictícia).", (await V52) ? ev.data.seq : null);
  assert.equal(r.status, 201); await confirmar(ev);
  const [l] = ind(P);
  for (const k of ["m1_entrega_s", "m2_primeira_acao_s", "m3_definitiva_s"]) assert.ok(Number(l[k]) >= 0, k);
  assert.ok(Number(l.m1_entrega_s) <= Number(l.m2_primeira_acao_s) && Number(l.m2_primeira_acao_s) <= Number(l.m3_definitiva_s));
  assert.equal(l.n_respostas, 1); assert.equal(l.respostas_intermediarias, 0); assert.equal(l.primeira_resposta_s, l.m3_definitiva_s);
  assert.deepEqual(l.achados.filter((c) => c.startsWith("D-")), []); assert.equal(l.leituras_do_pedido, 1);
});

test("X2 'recebido' antes da definitiva (sem responde_a): M3 = a ÚLTIMA (definitiva), a de recebimento vira intermediária", async () => {
  const P = await falar(ab.ana, "Pedido com confirmação de recebimento antes da resposta (fictício).");
  const [ev] = await ciclo(); await ler(ev);
  assert.equal((await responder(P, "Recebido, estou analisando.")).status, 201); await espera(300);
  assert.equal((await responder(P, "Resposta definitiva depois da análise (fictícia).")).status, 201); await confirmar(ev);
  const [l] = ind(P);
  assert.equal(l.n_respostas, 2); assert.equal(l.respostas_intermediarias, 1); assert.ok(l.achados.includes("RESPOSTAS-INTERMEDIARIAS"));
  assert.ok(Number(l.m3_definitiva_s) > Number(l.primeira_resposta_s), "M3 não conta a confirmação de recebimento");
  if (await V52) {   // achado: a v5.2 marca a mensagem como respondida pela 1ª resposta (o "recebido")
    const rc = (await B.sql("select r.respondido_em, (select em from estudio_joana.eventos where seq = r.resposta) as resp from estudio_joana.recebimento r where r.evento = $1::bigint", [ev.data.seq]))[0];
    assert.equal(Date.parse(rc.respondido_em), Date.parse(l.t4_primeira.replace(" ", "T").replace(/\+00$/, "Z")), "v5.2: respondido_em = hora do 'recebido'");
  }
});

test("X3 marca de resposta parcial (dados.parcial, convenção proposta): ignorada no M3 mesmo sendo a última", async () => {
  const P = await falar(ab.bruno, "Pedido para a marca de resposta parcial (fictício).");
  const [ev] = await ciclo(); await ler(ev);
  assert.equal((await responder(P, "Resposta definitiva (fictícia).")).status, 201); await espera(300);
  psql(`select estudio_joana._evento(${lit(P)}, 'resposta_joana', 'joana', 'joana', 'Complemento em andamento (fictício).', '{"parcial": true}'::jsonb, 'responder:jna-${hex(12)}');`);
  const [l] = ind(P);
  assert.equal(l.n_respostas, 2); assert.equal(l.m3_definitiva_s, l.primeira_resposta_s, "a parcial não vira definitiva");
});

test("X4 v5.2: com responde_a, o 'recebido' BLOQUEIA a definitiva (ja_respondida) — na v4 grava as duas", async () => {
  const P = await falar(ab.carla, "Pedido para responde_a com recebido antes (fictício).");
  const [ev] = await ciclo(); await ler(ev);
  const r1 = await responder(P, "Recebido, estou analisando.", ev.data.seq); await espera(300);
  const r2 = await responder(P, "Resposta definitiva depois da análise (fictícia).", ev.data.seq);
  const [l] = ind(P);
  if (await V52) {
    assert.equal(r1.status, 201); assert.equal(r2.status, 200); assert.equal(r2.ja_respondida, true, "a definitiva NÃO é gravada");
    assert.equal(l.n_respostas, 1); assert.equal(l.m3_definitiva_s, l.primeira_resposta_s, "o M3 fica sendo o 'recebido': a definitiva se perdeu");
  } else {
    assert.equal(r1.status, 201); assert.equal(r2.status, 201); assert.equal(l.n_respostas, 2);
  }
});

test("X5 resposta repetida, confirmação tardia e leituras redundantes aparecem como achados", async () => {
  const P = await falar(ab.renato, "Mais uma mensagem para os achados (fictício).");
  const [ev] = await ciclo(); await ler(ev); await ler(ev); await ler(ev);
  const texto = "Resposta enviada duas vezes (fictícia).";
  assert.equal((await responder(P, texto)).status, 201); await espera(200);
  const r2 = await responder(P, texto);
  await confirmar(ev);
  psql(`update prova_eventos.envios set confirmado_em = confirmado_em + interval '40 seconds' where event_id = ${lit(ev.eventId)};`);
  const l = ind(P).find((x) => x.seq === ev.data.seq);
  assert.ok(l.leituras_do_pedido >= 3, JSON.stringify(l)); assert.ok(l.achados.includes("LEITURA-REDUNDANTE"));
  assert.ok(l.achados.includes("CONFIRMACAO-TARDIA"));
  if ((await V52)) assert.equal(r2.status, 201, "sem responde_a a v5.2 aceita o texto repetido (idem novo)");
  assert.ok(l.achados.includes("D-RESPOSTA-REPETIDA"), JSON.stringify(l.achados));
});

test("X6 M4 e a tela a partir dos logs: 1ª leitura depois da definitiva, intervalo da tela, desde=0 e 4 HTTP por ferramenta", async () => {
  const [l] = ind(await (async () => (await B.sql("select protocolo from estudio_joana.pedidos order by criado_em limit 1"))[0].protocolo)());
  const t4 = Date.parse(l.t4d.replace(" ", "T").replace(/\+00$/, "Z")), t2 = Date.parse(l.t2.replace(" ", "T").replace(/\+00$/, "Z"));
  const iso = (t) => new Date(t).toISOString().replace("Z", "000");
  const g = (t) => ({ em: iso(t), metodo: "GET", url: `/estudio-joana/estudio/v1/pedidos/${l.protocolo}?desde=0`, status: "200", ms: "120" });
  const p = (t, s) => ({ em: iso(t), metodo: "POST", url: "/mcp-estudio", status: String(s), ms: "100" });
  const logs = [g(t4 - 30e3), g(t4 - 10e3), g(t4 + 8e3), ...[400, 200, 202, 200, 400, 200, 202, 200].map((s, i) => p(t2 + 500 + i * 100, s))];
  // no laboratório tudo acontece em segundos e a janela t2…t4+2 s pega chamadas de outros casos: fixa 2 ferramentas (1 leitura + 1 resposta)
  const [x] = indicadores([{ ...l, chamadas_mcp: { estudio_pedido: 1, estudio_responder: 1 } }], logs);
  assert.equal(x.tela_apos_resposta_s, 8); assert.ok(x.m4 > x.m3); assert.ok(x.achados.includes("TELA-RELE-TUDO(desde=0)"));
  assert.ok(x.achados.includes("MCP-4-HTTP-POR-CHAMADA")); assert.equal(x.mcp_http, 8);
  const t0 = Date.parse(l.t0.replace(" ", "T").replace(/\+00$/, "Z"));
  const [y] = indicadores([l], [g(t0 + 50), g(t4 + 90e3)]);
  assert.ok(y.achados.includes("TELA-ATRASOU") && y.achados.includes("TELA-PAROU"));
  const [z] = indicadores([l], []); assert.equal(z.m4, null); assert.ok(z.achados.includes("TELA-SEM-LEITURA"));
  const md = montar({ antes: [x, y], depois: [x] });
  assert.match(md, /\| M4 resposta na tela \|/); assert.match(md, /Δ média/); assert.equal(resumo([x, y], "m1").n, 2);
});

test("X7 só leitura: rodar indicadores.sql não muda nenhuma tabela", async () => {
  const foto = () => psql(`select (select count(*) from estudio_joana.eventos) || '|' || (select count(*) from prova_eventos.envios) || '|' || (select count(*) from public.mcp_log)
    || '|' || coalesce((select max(confirmado_em)::text from prova_eventos.envios), '') || '|' || (select string_agg(hash, '' order by seq) from estudio_joana.eventos);`);
  const a = foto(); ind(); ind(); assert.equal(foto(), a);
});
