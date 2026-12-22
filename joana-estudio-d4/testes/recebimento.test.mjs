// D4 · Demanda nº 20 · v5.2 — testes PRÁTICOS do recebimento automático (estudio_joana.recebimento/1) no Postgres 16 descartável:
// reentrega sem resposta duplicada, contexto, situação, queda de conexão, uma tarefa por pedido e tempos. Dados fictícios.
// R01 inclui a CONTRAPROVA do cursor da caixa_joana (que perde um evento gravado fora de ordem) — o recebimento não perde.
import test from "node:test";
import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { banco, PSQL, JOANA_MCP, OUTRO_LOGIN_MCP, ANA, CARLA, hex, pid } from "./apoio/banco.mjs";
import { criarRecebedor, comRepeticao, CONTRATO_RECEBIMENTO } from "../recebimento/recebedor-joana.mjs";
import { ferramentasJoanaEstudio, idemDaMensagem } from "../mcp/joana-estudio.ts";

const b = banco(), DB = process.env.D4_DB || "d4";
const D4DIR = new URL("../", import.meta.url).pathname, RAIZ = new URL("../../", import.meta.url).pathname;
const J = (op, p = {}) => b.rpc(op, { login_mcp: JOANA_MCP, ...p });
const reg = (o = {}) => b.rpc("registrar", { pedido_id: pid(), projeto: "teste", solicitante: CARLA, solicitante_nome: "Carla Fictícia", texto: "Pedido fictício " + hex(8), ...o });
const msg = (prot, texto) => b.rpc("mensagem", { protocolo: prot, solicitante: CARLA, idem: "msg-" + hex(24), texto });
const meus = (itens, prot) => itens.filter((i) => i.protocolo === prot);
/** psql em PARALELO (processo próprio), para as corridas */
const psqlAsync = (sql) => new Promise((ok, falha) => {
  const [cmd, ...args] = PSQL.split(" ");
  const c = spawn(cmd, [...args, "-d", DB, "-At", "-q", "-v", "ON_ERROR_STOP=1", "-f", "-"]); let out = "", err = "";
  c.stdout.on("data", (d) => (out += d)); c.stderr.on("data", (d) => (err += d));
  c.on("close", (code) => (code === 0 ? ok(out.trim()) : falha(new Error(err)))); c.stdin.end(sql);
});
const rpcSql = (op, p) => `select public.estudio_joana('${op}', $j$${JSON.stringify(p)}$j$::jsonb);`;
const esvaziar = () => { for (let i = 0; i < 20; i++) { const r = J("recebimento_proximos", { consumidor: "limpeza", limite: 50 }); if (!r.itens.length) break;
  for (const it of r.itens) if (it.exige === "resposta") J("responder", { protocolo: it.protocolo, texto: "ok (limpeza)", responde_a: it.evento, idem: it.idem_resposta });
  else J("recebimento_tratar", { evento: it.evento, motivo: "limpeza do teste" }); } };

test("R00 contrato e acesso: só o login próprio da Joana usa a caixa do recebimento (CV-2); o contrato do canal continua estudio_joana/4", () => {
  assert.deepEqual(b.rpc("versao"), { status: 200, contrato: "estudio_joana/4", aprovacoes: "estudio_joana.aprovacoes/1", recebimento: CONTRATO_RECEBIMENTO });
  for (const op of ["recebimento_proximos", "recebimento_tratar", "recebimento_situacao", "recebimento_tempos", "reservar_encaminhamento"]) {
    assert.equal(b.rpc(op, { login_mcp: OUTRO_LOGIN_MCP, consumidor: "x" }).status, 403, op);
    assert.equal(b.rpcCru(op, { consumidor: "x" }).status, 403, op + " sem login");
  }
  esvaziar();
});

test("R01 [item 4] gravações concorrentes: a trava da cadeia de eventos põe os dois em ordem; a caixa e o recebimento entregam os dois", async () => {
  const r1 = reg(), r2 = reg(); esvaziar();
  const cur = b.rpc("caixa_joana", {}).agora;
  // A grava primeiro (seq menor) mas só confirma depois; B grava e confirma antes; a leitura acontece entre os dois
  const lenta = psqlAsync(`begin; ${rpcSql("mensagem", { protocolo: r1.protocolo, solicitante: CARLA, idem: "msg-" + hex(24), texto: "A: gravada antes, confirmada depois" })} select pg_sleep(2); commit;`);
  await new Promise((ok) => setTimeout(ok, 600));
  msg(r2.protocolo, "B: gravada depois, confirmada antes");
  const leitura = b.rpc("caixa_joana", { desde: cur });
  await lenta;
  const depois = b.rpc("caixa_joana", { desde: leitura.agora });
  const vistosCursor = [...leitura.itens, ...depois.itens].map((i) => i.texto);
  // a cadeia SHA-256 dos eventos (trava estudio_joana.cadeia) faz a B esperar a A: o cursor da caixa_joana também não perde nada
  assert.ok(vistosCursor.includes("B: gravada depois, confirmada antes")); assert.ok(vistosCursor.includes("A: gravada antes, confirmada depois"));
  const rec = J("recebimento_proximos", { consumidor: "d1-recebimento", limite: 50 }).itens.map((i) => i.mensagem.texto);
  assert.ok(rec.includes("A: gravada antes, confirmada depois")); assert.ok(rec.includes("B: gravada depois, confirmada antes"));
  esvaziar();
});

test("R02 [itens 1 e 4] reserva e reentrega: o mesmo item não vai a dois recebedores; vencida a reserva (queda), volta como reentrega", () => {
  const r = reg(); const p1 = meus(J("recebimento_proximos", { consumidor: "recebedor-a", limite: 50 }).itens, r.protocolo);
  assert.equal(p1.length, 1); assert.equal(p1[0].situacao, "recebida"); assert.equal(p1[0].reentrega, false);
  assert.equal(meus(J("recebimento_proximos", { consumidor: "recebedor-b", limite: 50 }).itens, r.protocolo).length, 0);          // reservado para A
  assert.equal(meus(J("recebimento_proximos", { consumidor: "recebedor-a", limite: 50 }).itens, r.protocolo)[0].entregas, 2);      // A de novo: o mesmo
  b.run(`update estudio_joana.recebimento set reservado_ate = now() - interval '1 second' where evento = ${p1[0].evento}`);        // A caiu
  const p2 = meus(J("recebimento_proximos", { consumidor: "recebedor-b", limite: 50 }).itens, r.protocolo);
  assert.equal(p2.length, 1); assert.equal(p2[0].evento, p1[0].evento); assert.equal(p2[0].reentrega, true); assert.equal(p2[0].entregas, 3);
  assert.equal(p2[0].primeira_entrega, p1[0].primeira_entrega);                                                                     // o tempo conta da 1ª
  esvaziar();
});

test("R03 [item 1] reentrega não gera resposta duplicada: 2ª resposta (outro texto, outro idem) devolve a 1ª; duas ao mesmo tempo = uma", async () => {
  const r = reg(); const it = meus(J("recebimento_proximos", { consumidor: "d1", limite: 50 }).itens, r.protocolo)[0];
  assert.equal(it.idem_resposta, await idemDaMensagem(it.evento));
  const a = J("responder", { protocolo: r.protocolo, texto: "Primeira resposta", responde_a: it.evento, idem: it.idem_resposta });
  assert.equal(a.status, 201); assert.deepEqual(a.respondidas, [it.evento]);
  const b2 = J("responder", { protocolo: r.protocolo, texto: "Resposta gerada de novo na reentrega", responde_a: it.evento, idem: "jna-" + hex(24) });
  assert.equal(b2.status, 200); assert.equal(b2.ja_respondida, true); assert.equal(b2.texto, "Primeira resposta");
  // corrida: duas respostas à MESMA mensagem em transações paralelas
  const m = msg(r.protocolo, "Outra pergunta"); assert.equal(m.status, 201);
  const it2 = meus(J("recebimento_proximos", { consumidor: "d1", limite: 50 }).itens, r.protocolo)[0];
  const corrida = await Promise.all(["texto um", "texto dois"].map((t) => psqlAsync(`begin; ${rpcSql("responder", { login_mcp: JOANA_MCP, protocolo: r.protocolo, texto: t,
    responde_a: it2.evento, idem: "jna-" + hex(24) })} select pg_sleep(0.3); commit;`)));
  assert.deepEqual(corrida.map((x) => JSON.parse(x.split("\n")[0]).status).sort(), [200, 201]);
  const resp = b.rpc("conversa", { protocolo: r.protocolo, solicitante: CARLA }).eventos.filter((e) => e.tipo === "resposta_joana");
  assert.equal(resp.length, 2);                                                                                                     // uma por mensagem
  assert.equal(J("responder", { protocolo: r.protocolo, texto: "x".repeat(5), responde_a: 999999999 }).status, 422);                  // sem idem
  assert.equal(J("responder", { protocolo: r.protocolo, texto: "x".repeat(5), responde_a: 999999999, idem: "jna-" + hex(24) }).status, 404);
});

test("R04 [itens 2 e 3] contexto e situação: o item traz o pedido e as falas anteriores; comentar_demanda da Joana responde as pendentes; nova mensagem reabre", () => {
  const r = reg({ texto: "Quero um relatório de entregas" }); msg(r.protocolo, "Pode ser em PDF?");
  const its = meus(J("recebimento_proximos", { consumidor: "d1", limite: 50 }).itens, r.protocolo);
  assert.equal(its.length, 2);
  assert.deepEqual(its[1].contexto.map((e) => e.texto), ["Quero um relatório de entregas", "Pode ser em PDF?"]);
  assert.equal(its[1].pedido.projeto, "teste"); assert.equal(its[1].pedido.solicitante_nome, "Carla Fictícia");
  let s = J("recebimento_situacao", { protocolo: r.protocolo }).contagem;
  assert.deepEqual([s.pendentes, s.recebidas, s.respondidas], [0, 2, 0]);
  b.comentarDemanda(r.demanda, "Sim, sai em PDF toda segunda.");                                                                    // pelo MCP do D1, login dela
  assert.equal(b.rpc("conversa", { protocolo: r.protocolo, solicitante: CARLA }).status, 200);                                     // sincroniza
  s = J("recebimento_situacao", { protocolo: r.protocolo }).contagem; assert.deepEqual([s.recebidas, s.respondidas], [0, 2]);
  msg(r.protocolo, "E por e-mail também?");
  const sit = J("recebimento_situacao", { protocolo: r.protocolo }); assert.equal(sit.contagem.pendentes, 1);
  assert.equal(sit.abertas[0].mensagem.texto, "E por e-mail também?");
  const novo = meus(J("recebimento_proximos", { consumidor: "d1", limite: 50 }).itens, r.protocolo)[0];
  assert.deepEqual(novo.contexto.map((e) => e.texto).slice(-2), ["Sim, sai em PDF toda segunda.", "E por e-mail também?"]);        // o contexto inclui a resposta
  // o recebimento não volta atrás e não se apaga
  for (const sql of [`update estudio_joana.recebimento set situacao = 'pendente', respondido_em = null, resposta = null where evento = ${its[0].evento}`,
                     `delete from estudio_joana.recebimento where evento = ${its[0].evento}`, `update estudio_joana.recebimento set disponivel_em = now() where evento = ${its[0].evento}`])
    assert.throws(() => b.run(sql, false), /recebimento:/);
  esvaziar();
});

test("R05 [itens 1, 4 e 6] o recebedor do pacote: rede instável é repetida; resposta perdida na volta não duplica; queda na caixa não marca nada; tempos", async () => {
  const r1 = reg(), r2 = reg(), r3 = reg();
  const prots = new Set([r1.protocolo, r2.protocolo, r3.protocolo]);
  let falhasCaixa = 2, perderVolta = 1; const chamadas = [];
  const rede = async (op, p) => {
    chamadas.push(op);
    if (op === "recebimento_proximos" && falhasCaixa-- > 0) throw new Error("ECONNRESET (simulado)");
    const res = b.rpcCru(op, p);
    if (op === "responder" && perderVolta-- > 0) throw new Error("conexão caiu depois de gravar (simulado)");   // gravou, a resposta se perdeu
    return res;
  };
  const vistos = [];
  const rec = criarRecebedor({ rpc: rede, loginMcp: JOANA_MCP, consumidor: "d1-v02", limite: 50, base_ms: 5,
    decidir: async (it) => { if (!prots.has(it.protocolo)) return { tratar: "fora deste teste" }; vistos.push(it.evento);
      return it.protocolo === r3.protocolo ? null : { responder: "Recebido: " + it.mensagem.texto + " (" + hex(4) + ")" }; } });
  const res = await rec.rodada();
  assert.equal(res.falhas.length, 0, JSON.stringify(res.falhas));
  assert.equal(res.respondidas + res.ja_respondidas, 2); assert.equal(res.adiadas, 1);
  assert.equal(chamadas.filter((c) => c === "recebimento_proximos").length, 3);                                                      // 2 falhas + 1
  for (const r of [r1, r2]) assert.equal(b.rpc("conversa", { protocolo: r.protocolo, solicitante: CARLA }).eventos.filter((e) => e.tipo === "resposta_joana").length, 1);
  // queda total na caixa: nada muda no banco
  const antes = b.run("select md5(string_agg(evento || situacao || entregas, ',' order by evento)) from estudio_joana.recebimento", false);
  const caido = criarRecebedor({ rpc: async () => { throw new Error("sem rede"); }, loginMcp: JOANA_MCP, base_ms: 1, decidir: async () => ({ responder: "x" }) });
  assert.equal((await caido.rodada()).falhas[0].etapa, "caixa");
  assert.equal(b.run("select md5(string_agg(evento || situacao || entregas, ',' order by evento)) from estudio_joana.recebimento", false), antes);
  // o adiado (r3) volta ao mesmo recebedor e é respondido
  const res2 = await criarRecebedor({ rpc: b.rpcAsync, loginMcp: JOANA_MCP, consumidor: "d1-v02", limite: 50,
    decidir: async (it) => (it.protocolo === r3.protocolo ? { responder: "Agora sim" } : null) }).rodada();
  assert.equal(res2.respondidas, 1);
  // tempos: chegada → entrega → resposta
  const t = await rec.tempos({ protocolo: r1.protocolo });
  assert.equal(t.status, 200); assert.equal(t.itens.length, 1); assert.equal(t.itens[0].situacao, "respondida");
  assert.ok(t.itens[0].ate_entrega_s >= 0 && t.itens[0].ate_resposta_s >= t.itens[0].ate_entrega_s);
  const g = await rec.tempos(); assert.ok(g.tempos.respondidas >= 3); assert.ok(g.tempos.resposta_mediana_s >= 0);
  esvaziar();
});

test("R06 [item 6] tempos medidos pela hora do servidor: chegada às 09:00, entrega às 09:02, resposta às 09:05 = 120 s e 300 s", () => {
  const r = reg(); const it = meus(J("recebimento_proximos", { consumidor: "d1", limite: 50 }).itens, r.protocolo)[0];
  // a linha guarda as horas do servidor; aqui elas são fixadas só para a conta ser exata (gatilho desligado só neste ajuste de teste)
  b.run(`alter table estudio_joana.recebimento disable trigger recebimento_protegido;
         update estudio_joana.recebimento set disponivel_em = '2026-12-21T09:00:00Z', primeira_entrega = '2026-12-21T09:02:00Z' where evento = ${it.evento};
         alter table estudio_joana.recebimento enable trigger recebimento_protegido;`, false);
  J("responder", { protocolo: r.protocolo, texto: "Respondido", responde_a: it.evento, idem: it.idem_resposta });
  b.run(`alter table estudio_joana.recebimento disable trigger recebimento_protegido;
         update estudio_joana.recebimento set respondido_em = '2026-12-21T09:05:00Z' where evento = ${it.evento};
         alter table estudio_joana.recebimento enable trigger recebimento_protegido;`, false);
  const x = J("recebimento_tempos", { protocolo: r.protocolo }).itens[0];
  assert.equal(x.ate_entrega_s, 120); assert.equal(x.ate_resposta_s, 300);
});

test("R07 [item 5] uma tarefa por pedido: reserva do encaminhamento; duas tentativas ao mesmo tempo pelo MCP = uma tarefa; aviso tratado com a tarefa", async () => {
  const r = reg();
  assert.equal(J("reservar_encaminhamento", { protocolo: r.protocolo, chave: "enc-aaaaaaaa" }).status, 200);
  assert.equal(J("reservar_encaminhamento", { protocolo: r.protocolo, chave: "enc-bbbbbbbb" }).status, 409);                        // outro em andamento
  assert.equal(J("reservar_encaminhamento", { protocolo: r.protocolo, chave: "enc-aaaaaaaa" }).status, 200);                        // o mesmo, repetindo
  b.run(`delete from estudio_joana.reservas_encaminhamento where protocolo = '${r.protocolo}'`, false);
  const zf = new Proxy({}, { get: () => (..._a) => zf });
  const criadas = [], regs = {};
  ferramentasJoanaEstudio((n, _d, _s, fn) => (regs[n] = fn), zf, b.rpcAsync, { loginMcp: JOANA_MCP, criarTarefa: async (p) => {
    criadas.push(p); await new Promise((ok) => setTimeout(ok, 150));
    return b.js(`select public.pts_hml_joana('criar', $j$${JSON.stringify({ titulo: p.titulo, executor: p.executor, revisor: p.revisor, projeto: p.projeto, demanda: p.demanda, descricao: p.descricao })}$j$::jsonb)`); } });
  const a = { protocolo: r.protocolo, titulo: "Relatório de entregas (fictício)", executor: "dev1-claude", revisor: "revisor-auto" };
  const res = await Promise.allSettled([regs.estudio_encaminhar(a), regs.estudio_encaminhar({ ...a, titulo: "Mesmo pedido, outro título" })]);
  assert.equal(criadas.length, 1, "uma só tarefa no PTS");
  assert.equal(res.filter((x) => x.status === "fulfilled" && x.value.tarefa).length, 1);
  const rej = res.find((x) => x.status === "rejected"); assert.match(String(rej.reason.message), /em andamento/);
  const de_novo = await regs.estudio_encaminhar(a); assert.equal(de_novo.ja_encaminhado, true); assert.equal(criadas.length, 1);       // reentrega
  assert.equal(b.run(`select count(*) from estudio_joana.reservas_encaminhamento where protocolo = '${r.protocolo}'`, false), "0");
  // mesma solicitação não vira duas demandas: o mesmo pedido_id (recarga, 2º toque, reenvio) devolve o mesmo protocolo
  const pedido = pid(), txt = "Pedido repetido " + hex(4), t1 = reg({ pedido_id: pedido, texto: txt }), t2 = reg({ pedido_id: pedido, texto: txt });
  assert.equal(t1.status, 201); assert.equal(t2.protocolo, t1.protocolo); assert.equal(t2.ja_existia, true);
  assert.equal(b.run(`select count(*) from estudio_joana.pedidos where protocolo = '${t1.protocolo}'`, false), "1");
  assert.equal(b.run(`select count(*) from estudio_joana.recebimento where protocolo = '${t1.protocolo}'`, false), "1");                // uma entrada na caixa
  esvaziar();
});

test("R08 MCP: ferramentas do recebimento com o login da sessão; responder com responde_a usa o idem da mensagem; aviso tratado uma vez", async () => {
  const r = reg(); const zf = new Proxy({}, { get: () => (..._a) => zf }); const regs = {};
  ferramentasJoanaEstudio((n, _d, _s, fn) => (regs[n] = fn), zf, b.rpcAsync, { loginMcp: JOANA_MCP });
  const it = meus((await regs.estudio_recebimento({ limite: 50 })).itens, r.protocolo)[0];
  assert.equal((await regs.estudio_responder({ protocolo: r.protocolo, texto: "Oi Carla", responde_a: it.evento })).ja_existia, false);
  assert.equal((await regs.estudio_responder({ protocolo: r.protocolo, texto: "Oi Carla (de novo)", responde_a: it.evento })).ja_respondida, true);
  // aviso: um vínculo recusado (tarefa de outro projeto citando a demanda) é tratado, não respondido
  b.criarTarefa(r.demanda, { projeto: "sol" }); b.rpc("conversa", { protocolo: r.protocolo, solicitante: CARLA });
  const aviso = meus((await regs.estudio_recebimento({ limite: 50 })).itens, r.protocolo).find((i) => i.exige === "tratamento");
  assert.ok(aviso, "o vínculo recusado entra na caixa como aviso");
  assert.equal((await regs.estudio_tratar({ evento: aviso.evento, motivo: "tarefa de outro projeto; nada a fazer" })).item.situacao, "tratada");
  assert.equal((await regs.estudio_tratar({ evento: aviso.evento, motivo: "repetido" })).ja_tratada, true);
  await assert.rejects(() => regs.estudio_responder({ protocolo: r.protocolo, texto: "resposta a aviso", responde_a: aviso.evento }), /aviso/);
  assert.equal((await regs.estudio_recebimento_situacao({ protocolo: r.protocolo })).contagem.tratadas, 1);
  assert.ok((await regs.estudio_tempos({})).tempos.respondidas >= 1);
  const semLogin = {}; ferramentasJoanaEstudio((n, _d, _s, fn) => (semLogin[n] = fn), zf, b.rpcAsync, {});
  await assert.rejects(() => semLogin.estudio_recebimento({}), /login próprio da Joana/);
  esvaziar();
});

test("R09 carga sobre a v4 implantada: mensagem já respondida = respondida; sem resposta = pendente; aviso antigo = tratado; nada da v4 muda", () => {
  const db = `rec_evo_${DB.replace(/[^a-z0-9]/g, "")}`;
  const P = (args, input) => execFileSync("bash", ["-c", `${PSQL} ${args}`], { input, encoding: "utf8" });
  P(`-q -c "drop database if exists ${db}" -c "create database ${db} template base"`);
  P(`-d ${db} -q -1 -v ON_ERROR_STOP=1 -f -`, execFileSync("git", ["-C", process.env.D4_GIT || RAIZ, "show", "9835cf8:joana-estudio-d4/sql/d4_joana_estudio.sql"]).toString());
  P(`-d ${db} -q -v ON_ERROR_STOP=1 -f -`, execFileSync(process.execPath, [join(D4DIR, "testes/apoio/acessos-ficticios.mjs")], { encoding: "utf8" }));
  const v4 = banco(db);
  const a = v4.rpc("registrar", { pedido_id: pid(), projeto: "teste", solicitante: CARLA, solicitante_nome: "Carla", texto: "respondido na v4 " + hex(4) });
  const c = v4.rpc("registrar", { pedido_id: pid(), projeto: "teste", solicitante: CARLA, solicitante_nome: "Carla", texto: "sem resposta na v4 " + hex(4) });
  v4.rpc("responder", { protocolo: a.protocolo, idem: "jna-" + hex(24), texto: "Resposta da v4" });
  v4.criarTarefa(c.demanda, { projeto: "sol" }); v4.rpc("conversa", { protocolo: c.protocolo, solicitante: CARLA });              // aviso antigo
  const foto = () => v4.run("select md5(string_agg(to_jsonb(e)::text, '|' order by seq)) from estudio_joana.eventos e", false);
  const antes = foto();
  P(`-d ${db} -q -1 -v ON_ERROR_STOP=1 -f -`, readFileSync(join(D4DIR, "sql/d4_joana_estudio.sql"), "utf8"));
  assert.equal(foto(), antes);
  const sit = (prot) => v4.run(`select string_agg(tipo || ':' || situacao, ',' order by evento) from estudio_joana.recebimento where protocolo = '${prot}'`, false);
  assert.equal(sit(a.protocolo), "pedido:respondida"); assert.equal(sit(c.protocolo), "pedido:pendente,vinculo_recusado:tratada");
  P(`-d ${db} -q -1 -v ON_ERROR_STOP=1 -f -`, readFileSync(join(D4DIR, "sql/d4_joana_estudio.sql"), "utf8"));                       // reaplicar: igual
  assert.equal(sit(c.protocolo), "pedido:pendente,vinculo_recusado:tratada");
});

test("R10 [itens 1, 4 e 5] bordas: dois recebedores ao mesmo tempo não pegam o mesmo item; respondida não é tratada e tratada não é respondida; a reserva é só de quem a fez", async () => {
  // dois recebedores na mesma hora: A pega e segura a transação; B não recebe os itens que A está pegando (trava da marca + skip locked)
  const r = reg(); msg(r.protocolo, "Segunda mensagem do mesmo pedido");
  const a = psqlAsync(`begin; ${rpcSql("recebimento_proximos", { login_mcp: JOANA_MCP, consumidor: "corrida-a", limite: 50 })} select pg_sleep(2); commit;`);
  await new Promise((ok) => setTimeout(ok, 700));
  const doB = meus(J("recebimento_proximos", { consumidor: "corrida-b", limite: 50 }).itens, r.protocolo);
  const doA = meus(JSON.parse((await a).split("\n")[0]).itens, r.protocolo);
  assert.equal(doA.length, 2); assert.equal(doB.length, 0, "B não recebe o que A está pegando");
  assert.equal(b.run(`select string_agg(distinct reservado_por, ',') from estudio_joana.recebimento where protocolo = '${r.protocolo}'`, false), "corrida-a");
  b.run(`update estudio_joana.recebimento set reservado_ate = now() - interval '1 second' where reservado_por = 'corrida-a'`);
  // respondida não vira "tratada"; tratada não recebe resposta depois
  assert.equal(J("responder", { protocolo: r.protocolo, texto: "Respondido", responde_a: doA[0].evento, idem: doA[0].idem_resposta }).status, 201);
  assert.equal(J("recebimento_tratar", { evento: doA[0].evento, motivo: "tentativa de tratar a respondida" }).status, 409);
  const r2 = reg(); const it2 = meus(J("recebimento_proximos", { consumidor: "d1", limite: 50 }).itens, r2.protocolo)[0];
  assert.equal(J("recebimento_tratar", { evento: it2.evento, motivo: "duplicada de outro pedido" }).status, 201);
  const tarde = J("responder", { protocolo: r2.protocolo, texto: "Resposta tardia", responde_a: it2.evento, idem: it2.idem_resposta });
  assert.equal(tarde.status, 409); assert.match(tarde.erro, /tratada/);
  // proteção da linha: a contagem de entregas não diminui; apagar é recusado com a mensagem própria
  assert.throws(() => b.run(`update estudio_joana.recebimento set entregas = 0 where evento = ${it2.evento}`, false), /campo de origem/);
  assert.throws(() => b.run(`delete from estudio_joana.recebimento where evento = ${it2.evento}`, false), /não se apaga/);
  // reserva do encaminhamento: liberar com a chave de OUTRO não solta a minha; já encaminhado devolve as tarefas sem nova reserva
  const r3 = reg();
  assert.equal(J("reservar_encaminhamento", { protocolo: r3.protocolo, chave: "enc-minha-01" }).reservado, true);
  assert.equal(J("reservar_encaminhamento", { protocolo: r3.protocolo, chave: "enc-outra-01", liberar: true }).liberado, false);
  assert.equal(J("reservar_encaminhamento", { protocolo: r3.protocolo, chave: "enc-outra-01" }).status, 409);
  assert.equal(J("reservar_encaminhamento", { protocolo: r3.protocolo, chave: "enc-minha-01", liberar: true }).liberado, true);
  const t = b.criarTarefa(r3.demanda, { projeto: "teste", protocolo: r3.protocolo }); b.rpc("conversa", { protocolo: r3.protocolo, solicitante: CARLA });
  assert.equal(b.run(`select count(*) from estudio_joana.encaminhamentos where protocolo = '${r3.protocolo}'`, false), "1", "tarefa ligada ao pedido");
  const ja = J("reservar_encaminhamento", { protocolo: r3.protocolo, chave: "enc-depois-01" });
  assert.equal(ja.ja_encaminhado, true); assert.equal(ja.tarefas.length, 1); void t;
  assert.equal(b.run(`select count(*) from estudio_joana.reservas_encaminhamento where protocolo = '${r3.protocolo}'`, false), "0");
  esvaziar();
});

test("R11 [v5.3] confirmação técnica manual separada da resposta: uma por mensagem, não muda a situação, aviso = 422, respondida = dispensada; o recebedor confirma antes de decidir", async () => {
  esvaziar();
  const r2 = reg(); const ev2 = Number(b.run(`select evento from estudio_joana.recebimento where protocolo = '${r2.protocolo}' and tipo = 'pedido'`, false));
  assert.equal(b.rpc("recebimento_confirmar", { login_mcp: OUTRO_LOGIN_MCP, evento: ev2 }).status, 403);
  assert.equal(b.rpcCru("recebimento_confirmar", { evento: ev2 }).status, 403);
  assert.equal(J("recebimento_confirmar", { evento: "x" }).status, 422);
  assert.equal(J("recebimento_confirmar", { evento: 999999999 }).status, 404);
  const c1 = J("recebimento_confirmar", { evento: ev2 }); assert.equal(c1.status, 201);
  const c2 = J("recebimento_confirmar", { evento: ev2 }); assert.deepEqual([c2.status, c2.ja_confirmado, c2.confirmado_em, c2.origem], [200, true, c1.confirmado_em, "manual"]);   // v5.5: registro interno
  assert.equal(b.run(`select situacao from estudio_joana.recebimento where evento = ${ev2}`, false), "pendente", "continua aguardando a Joana");
  const conv = b.rpc("conversa", { protocolo: r2.protocolo, solicitante: CARLA });
  const conf = conv.eventos.filter((x) => x.tipo === "recebimento_confirmado");
  assert.equal(conf.length, 0, "v5.5 · item 1: a confirmação técnica não aparece na conversa"); assert.equal(c1.na_conversa, false);
  assert.equal(b.run(`select count(*) from estudio_joana.eventos where protocolo = '${r2.protocolo}' and tipo = 'recebimento_confirmado'`, false), "0", "nem na cadeia");
  assert.equal(conv.eventos.find((x) => x.seq === ev2).acompanhamento.estado, "recebida_tecnicamente", "fica como ESTADO da mensagem, não como mensagem");
  assert.ok(!conv.eventos.some((x) => x.tipo === "resposta_joana"), "não é a resposta definitiva");
  assert.ok(meus(J("recebimento_proximos", { consumidor: "r11", limite: 50 }).itens, r2.protocolo).length >= 1, "segue na caixa");
  assert.throws(() => b.run(`update estudio_joana.recebimento set confirmado_em = now() - interval '1 day' where evento = ${ev2}`, false), /confirmação de recebimento não muda/);
  // respondida = dispensada (nada gravado); aviso interno = 422
  const r3 = reg(); const ev3 = Number(b.run(`select evento from estudio_joana.recebimento where protocolo = '${r3.protocolo}' and tipo = 'pedido'`, false));
  const i3 = meus(J("recebimento_proximos", { consumidor: "r11", limite: 50 }).itens, r3.protocolo)[0];
  assert.equal(J("responder", { protocolo: r3.protocolo, texto: "Resposta definitiva (fictícia).", responde_a: i3.evento, idem: i3.idem_resposta }).status, 201);
  const d = J("recebimento_confirmar", { evento: ev3 }); assert.deepEqual([d.status, d.dispensada], [200, true]);
  assert.equal(b.run(`select count(*) from estudio_joana.eventos where protocolo = '${r3.protocolo}' and tipo = 'recebimento_confirmado'`, false), "0");
  b.run(`select estudio_joana._evento('${r3.protocolo}', 'impedimento', 'maestro', 'dev1-claude', 'Impedimento fictício', '{}'::jsonb, 'r11-aviso-${hex(8)}')`, false);
  const av = Number(b.run(`select evento from estudio_joana.recebimento where protocolo = '${r3.protocolo}' and not exige_resposta`, false));
  assert.equal(J("recebimento_confirmar", { evento: av }).status, 422);
  esvaziar();
  // o recebedor: confirma ANTES de decidir (a decisão vê o item já confirmado no banco); confirmar:false não confirma
  const r4 = reg(), r5 = reg(); const vistos = [];
  const rec = criarRecebedor({ rpc: b.rpcAsync, loginMcp: JOANA_MCP, consumidor: "r11-rec", limite: 50, base_ms: 1,
    decidir: async (item) => { if (item.protocolo !== r4.protocolo) return null;
      vistos.push(b.run(`select confirmado_em is not null from estudio_joana.recebimento where evento = ${item.evento}`, false)); return { responder: "Certo, combinado." }; } });
  const s = await rec.rodada();
  assert.ok(s.confirmadas >= 2, JSON.stringify(s)); assert.deepEqual(vistos, ["t"]);
  const sem = criarRecebedor({ rpc: b.rpcAsync, loginMcp: JOANA_MCP, consumidor: "r11-sem", limite: 50, base_ms: 1, confirmar: false, decidir: async () => null });
  const r6 = reg(); b.run(`update estudio_joana.recebimento set reservado_ate = now() - interval '1 second' where protocolo in ('${r5.protocolo}', '${r6.protocolo}')`, false);
  assert.equal((await sem.rodada()).confirmadas, 0);
  assert.equal(b.run(`select confirmado_em is null from estudio_joana.recebimento where protocolo = '${r6.protocolo}' and tipo = 'pedido'`, false), "t");
  esvaziar();
});
