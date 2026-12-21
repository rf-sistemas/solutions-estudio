// D4 · Demanda nº 20 · v5.4 — testes práticos (Postgres 16 descartável, dados fictícios, nenhuma rede):
//   S01–S07  SESSAO-MANUAL/1 do D6 (6dff85a) reconhecido no canal e a comunicação com o D1 (caixa de saída + cliente da rota do contrato).
//            O lado do D1 (dono da gravação) ainda não existe em ramo nenhum: no laboratório ele é IMITADO com a proposta SQL que o D6 fez
//            para o D1 aplicar (sessoes/sql/sessoes-manuais.sql, lida por git show, sem mudança) atrás de um fetch falso com as rotas do contrato.
//   T01–T02  item 4: a tela distingue o recebimento técnico da resposta definitiva (conversa do banco e adaptador sol.canal-joana/1).
//   U01–U03  item 5: recuperação das mensagens entregues que ficaram sem tratamento.
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync, execSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { banco, PSQL, JOANA_MCP, OUTRO_LOGIN_MCP, ANA, CARLA, CHAVE_TESTE, hex, pid } from "./apoio/banco.mjs";
import { criarSessoesCanal, criarClienteSessoesD1, SessoesManuais, ehLinhaDeSessao } from "../sessoes/sessoes-canal.mjs";
import { criarCanalJoanaD4, TEXTO_RECEBIMENTO_TECNICO } from "../adaptador/canal-joana-d4.mjs";
import { criarRecebedor } from "../recebimento/recebedor-joana.mjs";
import { rotaEstudioJoana } from "../rota/estudio-joana.ts";
import { criarConferenciaCadastro } from "../rota/conferir-cadastro.ts";

const D4DIR = new URL("../", import.meta.url).pathname, GIT = process.env.D4_GIT || new URL("../../", import.meta.url).pathname, D6 = "6dff85a";
const git = (...a) => execFileSync("git", ["-C", GIT, ...a], { encoding: "utf8", maxBuffer: 1 << 26 });
const sha = (t) => createHash("sha256").update(t).digest("hex");
const SUF = (process.env.D4_DB || "d4").replace(/[^a-z0-9]/g, ""), DB = `v54_${SUF}`;
const psql = (args, input) => execSync(`${PSQL} ${args}`, { input, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] });
psql(`-q -c "drop database if exists ${DB}" -c "create database ${DB} template base"`);
psql(`-d ${DB} -q -1 -v ON_ERROR_STOP=1 -f -`, readFileSync(join(D4DIR, "sql/d4_joana_estudio.sql"), "utf8"));
psql(`-d ${DB} -q -v ON_ERROR_STOP=1 -f -`, execFileSync(process.execPath, [join(D4DIR, "testes/apoio/acessos-ficticios.mjs")], { encoding: "utf8" }));
psql(`-d ${DB} -q -1 -v ON_ERROR_STOP=1 -f -`, git("show", `${D6}:aprovacao-visual/acompanhamento/sessoes/sql/sessoes-manuais.sql`));   // o lado do D1, imitado
const b = banco(DB);
const J = (op, p = {}) => b.rpcCru(op, { login_mcp: JOANA_MCP, ...p });
const reg = (o = {}) => b.rpc("registrar", { pedido_id: pid(), projeto: "teste", solicitante: ANA, solicitante_nome: "Ana Fictícia", texto: "Pedido fictício " + hex(8), ...o });

// ---- a Central do D1, imitada: as duas rotas do contrato SESSAO-MANUAL/1 sobre a função proposta (registrar_sessao_manual, sessoes_manuais_recentes)
const d1 = { fora: 0, chamadas: [], credencial: "segredo-ficticio-do-canal" };
const fetchD1 = async (url, init = {}) => {
  d1.chamadas.push({ url, metodo: init.method, auth: init.headers?.authorization });
  if (d1.fora) return new Response(JSON.stringify({ erro: "fora" }), { status: d1.fora });
  if (init.headers?.authorization !== "Bearer " + d1.credencial) return new Response("{}", { status: 401 });
  const u = new URL(url);
  if (init.method === "POST" && u.pathname === "/functions/v1/pts-hml/pts/v1/sessoes") {
    const ev = JSON.parse(init.body);
    const r = b.js(`select pts_hml.registrar_sessao_manual($j$${JSON.stringify(ev)}$j$::jsonb, $p$${ev.por}$p$)`, false);
    return new Response(JSON.stringify(r), { status: r.ok ? 201 : 422 });
  }
  if (init.method === "GET" && u.pathname === "/functions/v1/pts-hml/pts/v1/painel/sessoes")
    return new Response(b.run(`select pts_hml.sessoes_manuais_recentes(${Number(u.searchParams.get("horas"))})`, false), { status: 200 });
  return new Response("{}", { status: 404 });
};
const BASE_D1 = "https://central-ficticia.exemplo.com/functions/v1/pts-hml";
const clienteD1 = criarClienteSessoesD1({ fetch: fetchD1, base: BASE_D1, credencial: d1.credencial });
const sessoes = criarSessoesCanal({ rpc: b.rpcAsync, clienteD1 });
const noD1 = () => Number(b.run("select count(*) from pts_hml.sessoes_manuais", false));
const cadastro = criarConferenciaCadastro(b.rpcAsync, CHAVE_TESTE);
const rota = (m, cam, corpo, ses = sessoes) => rotaEstudioJoana(m, cam, corpo === undefined ? null : JSON.stringify(corpo), { id: ANA, nome: "Ana Fictícia" }, b.rpcAsync, undefined, cadastro, undefined, ses);

test("S01 o leitor é o do D6, LITERAL (sha256 = 6dff85a), e a linha SESSÃO: é reconhecida só no começo", () => {
  assert.equal(sha(readFileSync(join(D4DIR, "sessoes/sessoes-manuais.js"), "utf8")), sha(git("show", `${D6}:aprovacao-visual/acompanhamento/sessoes/sessoes-manuais.js`)));
  assert.equal(SessoesManuais.FORMATO, "SESSAO-MANUAL/1");
  for (const t of ["SESSÃO: inicio dev=D4 | x", "  sessao: andamento dev=4 | y", "SESSAO : conclusao dev=D4 | z"]) assert.equal(ehLinhaDeSessao(t), true, t);
  for (const t of ["Bom dia, SESSÃO: inicio dev=D4", "sessões amanhã", "", null]) assert.equal(ehLinhaDeSessao(t), false, String(t));
});

test("S02 conversa: SESSÃO: válida vai ao D1 (202, enviada, por = canal-d4:<pessoa>) e NÃO vira fala para a Joana; inválida = 422 com os erros do leitor; sem o módulo = mensagem comum", async () => {
  const r = reg(); const antes = b.run(`select count(*) from estudio_joana.eventos where protocolo = '${r.protocolo}'`, false);
  const ini = await rota("POST", `/estudio/v1/pedidos/${r.protocolo}/mensagens`, { idem: "msg-" + hex(24), texto: "SESSÃO: inicio dev=D4 demanda=20 sinal=30 | integração v5.4 (fictícia)" });
  assert.equal(ini.status, 202, JSON.stringify(ini)); assert.equal(ini.corpo.situacao, "enviada"); assert.equal(ini.corpo.sessao, true);
  assert.equal(noD1(), 1); assert.equal(b.run("select por from pts_hml.sessoes_manuais", false), "canal-d4:" + ANA);
  assert.equal(b.run(`select count(*) from estudio_joana.eventos where protocolo = '${r.protocolo}'`, false), antes, "nada entra na conversa da Joana");
  const ruim = await rota("POST", `/estudio/v1/pedidos/${r.protocolo}/mensagens`, { idem: "msg-" + hex(24), texto: "SESSÃO: impedimento dev=D4" });
  assert.equal(ruim.status, 422); assert.ok(ruim.corpo.erros.includes("impedimento exige o motivo em texto")); assert.equal(noD1(), 1);
  const outro = await rota("POST", `/estudio/v1/pedidos/DEM-20261221-ZZZZZZZZ/mensagens`, { idem: "msg-" + hex(24), texto: "SESSÃO: andamento dev=D4 | x" });
  assert.equal(outro.status, 404, "pedido de outro/inexistente: nem chega ao D1"); assert.equal(noD1(), 1);
  const sem = await rota("POST", `/estudio/v1/pedidos/${r.protocolo}/mensagens`, { idem: "msg-" + hex(24), texto: "SESSÃO: andamento dev=D4 | sem o módulo" }, null);
  assert.equal(sem.status, 201, "sem o módulo de sessões, tudo como antes (vira mensagem)"); assert.equal(noD1(), 1);
  const comum = await rota("POST", `/estudio/v1/pedidos/${r.protocolo}/mensagens`, { idem: "msg-" + hex(24), texto: "Conversa normal sobre a sessão de ontem" });
  assert.equal(comum.status, 201, "mensagem comum não é deduzida como sessão"); assert.equal(noD1(), 1);
  const fim = await rota("POST", "/estudio/v1/sessoes", { linha: "SESSÃO: conclusao dev=D4 entrega=rf-sistemas/solutions-estudio@claude/d4-x@abc1234 disponivel=sim | entregue" });
  assert.equal(fim.status, 202); assert.equal(noD1(), 2);
  assert.equal((await rota("POST", "/estudio/v1/sessoes", { linha: "x", evento: {} })).status, 422);
  assert.equal((await rota("POST", "/estudio/v1/sessoes", { linha: "SESSÃO: inicio dev=D4 | y" }, null)).status, 503);
  const lido = await clienteD1.ler(48); assert.equal(lido.ok, true); assert.ok(lido.eventos.length >= 2);
  const g = SessoesManuais.agrupar(lido.eventos); assert.equal(g.porDev.D4.ultimaConcluida?.disponivel ?? g.porDev.D4.sessoes.at(-1).disponivel, true, "o painel do D6 lê o que o canal mandou");
});

test("S03 D1 fora do ar ou rota ainda não publicada: a sessão fica na fila do canal (nada se perde) e o despachante entrega UMA vez quando volta", async () => {
  const n0 = noD1();
  d1.fora = 404;
  const a = await sessoes.registrarLinha("SESSÃO: inicio dev=D5 | revisão fictícia", { por: "canal-d4:" + CARLA });
  assert.equal(a.status, 202); assert.equal(a.situacao, "na_fila"); assert.equal(noD1(), n0);
  d1.fora = 0;
  assert.equal((await sessoes.despachar()).tentadas, 0, "ainda não é a vez (espera 2^n min)");
  b.run(`update estudio_joana.sessoes_saida set proxima_em = now() - interval '1 second' where chave = '${a.chave}'`, false);
  const d = await sessoes.despachar(); assert.deepEqual([d.tentadas, d.enviadas], [1, 1]); assert.equal(noD1(), n0 + 1);
  const de_novo = await sessoes.registrarEvento(a.evento, { por: "canal-d4:" + CARLA });
  assert.equal(de_novo.repetido, true); assert.equal(de_novo.situacao, "enviada"); assert.equal(noD1(), n0 + 1, "reenvio idêntico não duplica");
  // rede caiu (status 0) e sem cliente configurado: também fila
  const semCli = criarSessoesCanal({ rpc: b.rpcAsync, clienteD1: null });
  const f = await semCli.registrarLinha("SESSÃO: inicio dev=D6 | sem rota ainda", { por: "canal-d4:" + CARLA }); assert.equal(f.situacao, "na_fila");
  const sit = await sessoes.situacao(); assert.ok(sit.na_fila >= 1); assert.ok(sit.enviadas >= 3);
});

test("S04 recusa de conteúdo do D1 (sessão já concluída) = recusada com o motivo, sem nova tentativa; a caixa de saída não se altera por fora", async () => {
  const i = await sessoes.registrarLinha("SESSÃO: inicio dev=D7 sessao=manual-d7-teste-s04 | x", { por: "canal-d4:" + ANA }); assert.equal(i.situacao, "enviada");
  const c = await sessoes.registrarLinha("SESSÃO: conclusao dev=D7 sessao=manual-d7-teste-s04 | feito", { por: "canal-d4:" + ANA }); assert.equal(c.situacao, "enviada");
  const tarde = await sessoes.registrarLinha("SESSÃO: andamento dev=D7 sessao=manual-d7-teste-s04 | depois do fim", { por: "canal-d4:" + ANA });
  assert.equal(tarde.status, 422); assert.equal(tarde.situacao, "recusada"); assert.match(tarde.erro, /já concluída/);
  b.run(`update estudio_joana.sessoes_saida set proxima_em = now() - interval '1 hour' where chave = '${tarde.chave}'`, false);
  await sessoes.despachar();
  assert.equal(b.run(`select tentativas from estudio_joana.sessoes_saida where chave = '${tarde.chave}'`, false), "1", "recusada não volta");
  assert.throws(() => b.run(`update estudio_joana.sessoes_saida set evento = evento || '{"dev":"D1"}' where chave = '${tarde.chave}'`, false), /não muda/);
  assert.throws(() => b.run(`delete from estudio_joana.sessoes_saida where chave = '${tarde.chave}'`, false), /não se apaga/);
  assert.throws(() => b.run(`update estudio_joana.sessoes_saida set recusado_em = null where chave = '${tarde.chave}'`, false), /resultado final não muda/);
  assert.equal(b.rpcCru("sessao_registrar", { evento: { formato: "OUTRO/1" }, por: "x-canal" }).status, 422);
  assert.equal(b.rpcCru("sessao_registrar", { evento: { ...i.evento, dev: "D9" }, por: "x-canal" }).status, 422);
  assert.equal(b.rpcCru("sessao_resultado", { chave: "nao-existe-xxxx", status_http: 201 }).status, 404);
});

test("S05 credencial e base: o cliente do D1 exige https e credencial (no servidor), manda Bearer e aceita só o formato SESSAO-MANUAL/1 na leitura", async () => {
  assert.throws(() => criarClienteSessoesD1({ fetch: fetchD1, base: "http://central.exemplo.com", credencial: "x" }), /https/);
  assert.throws(() => criarClienteSessoesD1({ fetch: fetchD1, base: BASE_D1 }), /credencial/);
  assert.ok(d1.chamadas.every((c) => c.auth === "Bearer " + d1.credencial));
  const errado = criarClienteSessoesD1({ fetch: async () => new Response(JSON.stringify({ formato: "X/1", eventos: [] }), { status: 200 }), base: BASE_D1, credencial: "x" });
  assert.equal((await errado.ler()).ok, false);
  const caiu = criarClienteSessoesD1({ fetch: async () => { throw new Error("rede"); }, base: BASE_D1, credencial: "x" });
  assert.equal((await caiu.enviar({})).status, 0);
});

test("S06 monitor do D5: bloco 'sessoes' (na fila, enviadas, recusadas) e aviso quando a fila passa de 30 min sem chegar ao D1", () => {
  return criarSessoesCanal({ rpc: b.rpcAsync, clienteD1: null }).registrarLinha("SESSÃO: inicio dev=D8 | fila do S06", { por: "canal-d4:" + ANA }).then(() => {
  const m0 = b.js("select public.estudio_joana_monitor()", false);
  assert.ok(m0.sessoes.na_fila >= 1); assert.ok(m0.sessoes.enviadas >= 1); assert.ok(m0.sessoes.recusadas >= 1);
  b.run("alter table estudio_joana.sessoes_saida disable trigger sessao_protegida; update estudio_joana.sessoes_saida set criado_em = criado_em - interval '1 hour' where enviado_em is null and recusado_em is null; alter table estudio_joana.sessoes_saida enable trigger sessao_protegida;", false);
  assert.ok(b.js("select public.estudio_joana_monitor()", false).motivos.includes("sessões manuais na fila do canal há mais de 30 min sem chegar ao D1"));
  });
});

test("S07 caixa de saída por dentro: 2xx com ok:false = recusada; resultado repetido depois do fim = ja_final (não mexe); dois despachantes não pegam a mesma; rota exige linha OU evento", async () => {
  const sc = criarSessoesCanal({ rpc: b.rpcAsync, clienteD1: null });
  const a = await sc.registrarLinha("SESSÃO: inicio dev=D2 sessao=manual-d2-teste-s07a | ok falso", { por: "canal-d4:" + ANA });
  assert.equal(b.rpcCru("sessao_resultado", { chave: a.chave, status_http: 200, resposta: { ok: false, erro: "recusa fictícia" } }).situacao, "recusada");
  const fim = b.rpcCru("sessao_resultado", { chave: a.chave, status_http: 201, resposta: { ok: true } });
  assert.deepEqual([fim.ja_final, fim.situacao], [true, "recusada"]);
  const c = await sc.registrarLinha("SESSÃO: inicio dev=D2 sessao=manual-d2-teste-s07b | lease", { por: "canal-d4:" + ANA });
  b.run(`update estudio_joana.sessoes_saida set proxima_em = now() - interval '1 second' where chave = '${c.chave}'`, false);
  const p1 = b.rpcCru("sessao_pendentes", { limite: 100 }).itens.map((i) => i.chave), p2 = b.rpcCru("sessao_pendentes", { limite: 100 }).itens.map((i) => i.chave);
  assert.ok(p1.includes(c.chave)); assert.ok(!p2.includes(c.chave), "segurada por 2 min para quem pegou");
  const rep = b.rpcCru("sessao_registrar", { evento: b.js(`select evento - 'por' from estudio_joana.sessoes_saida where chave = '${c.chave}'`, false), por: "canal-d4:" + ANA });
  assert.deepEqual([rep.status, rep.repetido, rep.chave], [200, true, c.chave], "reenvio idêntico = 200, o mesmo registro");
  const dois = await rota("POST", "/estudio/v1/sessoes", { linha: "SESSÃO: inicio dev=D2 | z", evento: { formato: "SESSAO-MANUAL/1" } });
  assert.deepEqual([dois.status, dois.corpo.erro], [422, "envie linha ou evento"]);
});

test("T01 tela (conversa do banco): o recebimento técnico vem marcado como NÃO definitivo; a resposta da Joana como definitiva; cada mensagem diz em que ponto está", () => {
  const r = reg(); const conv = () => b.rpc("conversa", { protocolo: r.protocolo, solicitante: ANA });
  const ped = () => conv().eventos.find((e) => e.tipo === "pedido");
  assert.equal(ped().acompanhamento.estado, "enviada");
  const ev = Number(b.run(`select evento from estudio_joana.recebimento where protocolo = '${r.protocolo}'`, false));
  assert.equal(J("recebimento_confirmar", { evento: ev }).status, 201);
  const tec = conv().eventos.find((e) => e.tipo === "recebimento_confirmado");
  assert.deepEqual([tec.natureza, tec.definitiva, tec.autor], ["recebimento_tecnico", false, "sistema"]); assert.match(tec.texto, /Ainda não é a resposta/);
  assert.equal(ped().acompanhamento.estado, "recebida_tecnicamente"); assert.ok(ped().acompanhamento.recebida_tecnicamente_em);
  const it = J("recebimento_proximos", { consumidor: "t01", limite: 50 }).itens.find((i) => i.protocolo === r.protocolo);
  assert.equal(J("responder", { protocolo: r.protocolo, texto: "Resposta definitiva (fictícia).", responde_a: it.evento, idem: it.idem_resposta }).status, 201);
  const resp = conv().eventos.find((e) => e.tipo === "resposta_joana");
  assert.deepEqual([resp.natureza, resp.definitiva], ["resposta_definitiva", true]);
  const a = ped().acompanhamento; assert.equal(a.estado, "respondida"); assert.equal(a.resposta, resp.seq); assert.ok(Date.parse(a.respondida_em) >= Date.parse(a.recebida_tecnicamente_em));
});

test("T02 tela pelo adaptador sol.canal-joana/1: o recebimento técnico aparece como 'sistema' (nunca como fala da Joana) e com o texto que diz que não é a resposta", async () => {
  const r = reg(); const ev = Number(b.run(`select evento from estudio_joana.recebimento where protocolo = '${r.protocolo}'`, false));
  J("recebimento_confirmar", { evento: ev });
  const cliente = { meusPedidos: async (projeto) => ({ ok: true, ...b.rpc("meus_pedidos", { solicitante: ANA, projeto }) }),
    acompanhar: async (protocolo) => ({ ok: true, ...b.rpc("conversa", { protocolo, solicitante: ANA }) }) };
  const canal = criarCanalJoanaD4({ cliente, guarda: { ler: () => null, pôr: () => {} } });
  const n1 = (await canal.novidades({ projeto: "teste", pessoa: ANA })).filter((x) => x.protocolo === r.protocolo);
  assert.equal(n1.length, 1); assert.deepEqual([n1[0].de, n1[0].tipo, n1[0].natureza, n1[0].definitiva], ["sistema", "recebimento_confirmado", "recebimento_tecnico", false]);
  assert.equal(n1[0].texto, TEXTO_RECEBIMENTO_TECNICO); assert.match(n1[0].texto, /Ainda não é a resposta da Joana/);
  const it = J("recebimento_proximos", { consumidor: "t02", limite: 50 }).itens.find((i) => i.protocolo === r.protocolo);
  J("responder", { protocolo: r.protocolo, texto: "Resposta definitiva (fictícia).", responde_a: it.evento, idem: it.idem_resposta });
  const n2 = (await canal.novidades({ projeto: "teste", pessoa: ANA })).filter((x) => x.protocolo === r.protocolo);
  const j = n2.find((x) => x.tipo === "resposta_joana"); assert.deepEqual([j.de, j.natureza, j.definitiva], ["joana", "resposta_definitiva", true]);
  assert.equal(n2.filter((x) => x.de === "joana" && x.definitiva).length, 1, "uma só resposta definitiva");
  // retorno do fluxo (andamento do Maestro, autor d1) aparece como da Joana, mas NÃO é a resposta definitiva
  const fluxo = criarCanalJoanaD4({ cliente: { meusPedidos: async () => ({ ok: true, pedidos: [{ protocolo: r.protocolo }] }),
    acompanhar: async () => ({ ok: true, eventos: [{ seq: 1, tipo: "andamento", autor: "d1", texto: "em execução (fictício)", em: new Date().toISOString() }] }) },
    guarda: { ler: () => null, pôr: () => {} } });
  const f = (await fluxo.novidades({ projeto: "teste", pessoa: ANA }))[0];
  assert.deepEqual([f.de, f.natureza, f.definitiva], ["joana", "retorno_do_fluxo", false]);
});

/** mensagens pendentes ENTREGUES (pela caixa, a recebedores) há `min` minutos: entrega todas primeiro, depois acerta as horas (uma nova
 *  entrega da caixa atualizaria ultima_entrega) */
const entreguesHa = (lista) => {
  const rs = lista.map(() => reg());
  const itens = [], cons = "u-rec-" + hex(6);
  for (let i = 0; i < 10 && !rs.every((r) => itens.some((x) => x.protocolo === r.protocolo)); i++) itens.push(...J("recebimento_proximos", { consumidor: cons, limite: 50 }).itens);
  return lista.map(([min, reservaValida], k) => {
    const it = itens.find((i) => i.protocolo === rs[k].protocolo);
    b.run(`update estudio_joana.recebimento set ultima_entrega = now() - interval '${min} minutes', reservado_por = 'u-x',
           reservado_ate = ${reservaValida ? "now() + interval '5 minutes'" : "now() - interval '1 second'"} where evento = ${it.evento}`, false);
    return { r: rs[k], it };
  });
};
const entregueHa = (min) => entreguesHa([[min, false]])[0];
test("U01 recuperação: entregue e sem tratamento há > limite volta à frente (reentrega, mesmo idem); uma vez por janela; reserva válida, nunca entregue e respondida não", () => {
  for (let i = 0; i < 10; i++) { const x = J("recebimento_proximos", { consumidor: "limpa", limite: 50 }); if (!x.itens.length) break;
    for (const it of x.itens) it.exige === "resposta" ? J("responder", { protocolo: it.protocolo, texto: "limpeza do teste", responde_a: it.evento, idem: it.idem_resposta }) : J("recebimento_tratar", { evento: it.evento, motivo: "limpeza" }); }
  const [velha, nova, presa, resp] = entreguesHa([[40, false], [5, false], [40, true], [40, false]]);
  const nunca = reg();
  J("responder", { protocolo: resp.r.protocolo, texto: "Respondida antes.", responde_a: resp.it.evento, idem: resp.it.idem_resposta });
  assert.equal(b.rpcCru("recebimento_recuperar", { login_mcp: OUTRO_LOGIN_MCP }).status, 403);
  assert.equal(J("recebimento_recuperar", { limite_min: "x" }).status, 422);
  const rc = J("recebimento_recuperar", { limite_min: 30 });
  assert.deepEqual(rc.itens.map((i) => i.evento), [velha.it.evento], JSON.stringify(rc));
  assert.equal(rc.itens[0].recuperacoes, 1); assert.equal(rc.itens[0].escalar, false);
  assert.equal(J("recebimento_recuperar", { limite_min: 30 }).recuperadas, 0, "uma vez por janela");
  const de_novo = J("recebimento_proximos", { consumidor: "outro-rec", limite: 50 }).itens.find((i) => i.evento === velha.it.evento);
  assert.ok(de_novo, "volta para qualquer recebedor"); assert.equal(de_novo.reentrega, true); assert.equal(de_novo.idem_resposta, velha.it.idem_resposta); assert.equal(de_novo.recuperacoes, 1);
  void nova; void presa; void nunca;
  assert.throws(() => b.run(`update estudio_joana.recebimento set recuperacoes = 0 where evento = ${velha.it.evento}`, false), /só sobe/);
});

test("U02 entregue pelo v0.2 (confirmação técnica) e esquecida também volta; passou de 3 recuperações = escalar (resposta da recuperação e motivo no monitor)", () => {
  const r = reg(); const ev = Number(b.run(`select evento from estudio_joana.recebimento where protocolo = '${r.protocolo}'`, false));
  b.run(`select estudio_joana._confirmar_recebimento(rc, now() - interval '50 minutes') from estudio_joana.recebimento rc where evento = ${ev}`, false);
  const m0 = b.js("select public.estudio_joana_monitor()", false);
  assert.ok(m0.caixa.entregues_sem_tratamento_ha_mais_de_30_min >= 1); assert.ok(m0.motivos.includes("mensagem entregue sem resposta nem tratamento há mais de 30 min (recuperar)"));
  for (let k = 1; k <= 4; k++) {
    const x = J("recebimento_recuperar", { limite_min: 30, max_recuperacoes: 3 }).itens.find((i) => i.evento === ev);
    assert.ok(x, "rodada " + k); assert.equal(x.recuperacoes, k); assert.equal(x.escalar, k > 3);
    if (k === 4) assert.match(x.motivo, /levar à Joana\/Renato/);
    b.run(`update estudio_joana.recebimento set recuperado_em = now() - interval '31 minutes' where evento = ${ev}`, false);
  }
  const m1 = b.js("select public.estudio_joana_monitor()", false);
  assert.ok(m1.caixa.para_escalar >= 1); assert.ok(m1.motivos.includes("mensagem recuperada mais de 3 vezes sem tratamento (levar à Joana/Renato)"));
  const it = J("recebimento_proximos", { consumidor: "u02", limite: 50 }).itens.find((i) => i.evento === ev);
  assert.equal(J("responder", { protocolo: r.protocolo, texto: "Enfim respondida.", responde_a: ev, idem: it.idem_resposta }).status, 201);
  assert.equal(J("responder", { protocolo: r.protocolo, texto: "Outra vez?", responde_a: ev, idem: it.idem_resposta }).ja_existia, true, "a recuperação não abre caminho para resposta duplicada");
  assert.equal(J("recebimento_recuperar", { limite_min: 30 }).itens.filter((i) => i.evento === ev).length, 0, "respondida sai da recuperação");
});

test("U03 o recebedor com recuperar ligado recupera antes de pegar a caixa e devolve as que vão para a Joana/Renato; desligado (padrão) não chama", async () => {
  const [{ it }, { it: outro }] = entreguesHa([[45, false], [45, false]]); const ops = [];
  b.run(`update estudio_joana.recebimento set recuperacoes = 1 where evento = ${it.evento}`, false);   // já recuperada uma vez antes
  const rpc = async (op, p) => { ops.push(op); return b.rpcCru(op, p); };
  const rec = criarRecebedor({ rpc, loginMcp: JOANA_MCP, consumidor: "u03-rec", limite: 50, base_ms: 1, recuperar: { limite_min: 30, max_recuperacoes: 1 },
    decidir: async (item) => (item.evento === it.evento ? { responder: "Respondida depois da recuperação." } : null) });
  const s = await rec.rodada();
  assert.ok(s.recuperadas >= 1, JSON.stringify(s)); assert.equal(ops[0], "recebimento_recuperar"); assert.ok(s.respondidas >= 1);
  assert.ok(s.escalar.some((x) => x.evento === it.evento && /levar à Joana\/Renato/.test(x.motivo)), "passou do máximo do recebedor = escalar");
  assert.ok(!s.escalar.some((x) => x.evento === outro.evento), "a recuperada pela 1ª vez não vai para a Joana/Renato");
  const ops2 = []; const padrao = criarRecebedor({ rpc: async (op, p) => { ops2.push(op); return b.rpcCru(op, p); }, loginMcp: JOANA_MCP, consumidor: "u03-padrao", base_ms: 1, decidir: async () => null });
  await padrao.rodada(); assert.ok(!ops2.includes("recebimento_recuperar"));
});
