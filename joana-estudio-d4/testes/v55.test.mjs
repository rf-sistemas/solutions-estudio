// D4 · Demanda nº 20 · v5.5 — AJUSTE PRIORITÁRIO da Joana (21/12/2026). Postgres 16 descartável, dados fictícios, nenhuma rede.
//   A01  item 1: a confirmação técnica fica só no registro interno; nenhuma mensagem automática na conversa (banco, rota e adaptador)
//   A02  item 2: protocolos, registros e auditoria preservados na cadeia, mas fora do texto da Joana que o solicitante vê
//   A03  item 3: recuperação de mensagens COM ANEXO (o mesmo arquivo na 2ª mensagem da DEM, como o JR-05 do PR 19 do D7)
//   A04  item 3: mesmo texto com OUTRO anexo é outra mensagem (não "provável duplicata"); mesmo texto e mesmo anexo continua sendo
//   A05  item 4: Joana rápida/integral do D1 (claude/d1-joana-integral-tst ebefe36): o NÚCLEO REAL do D1 (nucleo.mjs, lido por git show)
//        responde pela porta só com a trava dela; sem trava ou devolvida = 403; resposta fica ligada à mensagem dela
//   A06  item 5: mensagem que chega ENQUANTO a resposta anterior é escrita não se perde; a função para o D1 diz isso por mensagem
//   A07  item 5: nada respondido duas vezes: integral + ChatGPT na mesma mensagem = uma resposta (responde_a = ja_respondida; sem
//        responde_a = 409; avulsa = de propósito); comentário importado depois da mensagem nova não a cobre
//   A08  item 4: PR 19 do D7 (ee266bf): a regra de "resposta definitiva" e o estado da conversa do D5 (estudio-conversa.js 1.0.1, o
//        arquivo REAL do PR, num vm) sobre a conversa projetada pelo canal; o filtro CJ-4 da tela não tem nada a esconder
// Complemento C-3c (Joana, 22/12): resposta vinculada (responde_a) encerra SÓ a mensagem correspondente. Validado com o núcleo REAL da
// Joana integral v1.5 do D1 (2220afa, protocolo/joana-integral/v15/funcao/nucleo.mjs, lido por git show):
//   A09  respostas FORA DE ORDEM: a 2ª respondida antes da 1ª — a 1ª continua pendente, na caixa e para o D1, até a resposta dela
//   A10  TRÊS mensagens consecutivas: respondidas na ordem 2, 3, 1 — cada resposta encerra só a sua; o caminho sem vínculo não mudou
//   A11  mensagens SIMULTÂNEAS: três respostas da integral (e a 1ª chamada duas vezes) em processos paralelos — uma por mensagem
//   A12  RECUPERAÇÃO: a 1ª cai no meio (trava vencida), a 2ª é respondida; a recuperação devolve SÓ a 1ª; sem perda nem duplicidade
//   A13  REENVIO DO MESMO ANEXO: o mesmo arquivo em duas mensagens, respondidas fora de ordem e recuperadas — cada uma com o seu anexo
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync, execSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import vm from "node:vm";
import { banco, PSQL, JOANA_MCP, ANA, CARLA, hex, pid } from "./apoio/banco.mjs";
import { criarCanalJoanaD4 } from "../adaptador/canal-joana-d4.mjs";

const D4DIR = new URL("../", import.meta.url).pathname, GIT = process.env.D4_GIT || new URL("../../", import.meta.url).pathname;
const D1 = "ebefe36", D1V15 = "2220afa", D7 = "ee266bf";   // D1: Joana integral v1.1 (ramo claude/d1-joana-integral-tst); D7: PR 19 (claude/d7-joana-rapida-correcao)
const git = (...a) => execFileSync("git", ["-C", GIT, ...a], { encoding: "utf8", maxBuffer: 1 << 26 });
const sha = (t) => createHash("sha256").update(t).digest("hex");
const SUF = (process.env.D4_DB || "d4").replace(/[^a-z0-9]/g, ""), DB = `v55_${SUF}`;
const psql = (args, input) => execSync(`${PSQL} ${args}`, { input, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] });
psql(`-q -c "drop database if exists ${DB}" -c "create database ${DB} template base"`);
psql(`-d ${DB} -q -1 -v ON_ERROR_STOP=1 -f -`, readFileSync(join(D4DIR, "sql/d4_joana_estudio.sql"), "utf8"));
psql(`-d ${DB} -q -v ON_ERROR_STOP=1 -f -`, execFileSync(process.execPath, [join(D4DIR, "testes/apoio/acessos-ficticios.mjs")], { encoding: "utf8" }));
// a tabela de chamadas da Joana integral, LITERAL do D1: a linha do v1 (5b5eea1) + as colunas do v1.1 (ebefe36), sem mudança
const v1 = git("show", `${D1}:protocolo/joana-integral/sql/joana_integral_v1.sql`).split("\n").find((l) => l.startsWith("create table joana_memoria.chamadas"));
const v11 = git("show", `${D1}:protocolo/joana-integral/v11/joana_integral_v1_1_tst.sql`);
const alt = v11.slice(v11.indexOf("alter table joana_memoria.chamadas"), v11.indexOf(";", v11.indexOf("alter table joana_memoria.chamadas")) + 1);
assert.ok(v1 && alt.includes("lease_ate"), "originais do D1 encontrados");
psql(`-d ${DB} -q -1 -v ON_ERROR_STOP=1 -f -`, `create schema joana_memoria;\n${v1}\n${alt}\n`);
const b = banco(DB);
const J = (op, p = {}) => b.rpcCru(op, { login_mcp: JOANA_MCP, ...p });
const reg = (o = {}) => b.rpc("registrar", { pedido_id: pid(), projeto: "teste", solicitante: CARLA, solicitante_nome: "Carla Fictícia", texto: "Pedido fictício " + hex(8), ...o });
const msg = (prot, texto, o = {}) => b.rpc("mensagem", { protocolo: prot, solicitante: CARLA, idem: "msg-" + hex(24), texto, ...o });
const conv = (prot, leitor) => b.rpc("conversa", { protocolo: prot, solicitante: CARLA, ...(leitor ? { leitor } : {}) });
const seqDe = (prot, texto) => Number(b.run(`select seq from estudio_joana.eventos where protocolo = '${prot}' and texto = $t$${texto}$t$ order by seq desc limit 1`, false));
const situ = (ev) => b.run(`select situacao from estudio_joana.recebimento where evento = ${ev}`, false);
const img = (n) => { const d = "imagem fictícia " + n; return { sha256: sha(d), nome: `tela-${n}.png`, tipo: "image/png", tamanho: d.length, origem: "anexo" }; };
const respostas = (prot) => Number(b.run(`select count(*) from estudio_joana.eventos where protocolo = '${prot}' and tipo = 'resposta_joana'`, false));
const cliente = { meusPedidos: async (projeto) => ({ ok: true, ...b.rpc("meus_pedidos", { solicitante: CARLA, projeto }) }),
  acompanhar: async (protocolo) => ({ ok: true, ...conv(protocolo) }) };
const canal = () => criarCanalJoanaD4({ cliente, guarda: { ler: () => null, pôr: () => {} } });

test("A01 item 1: confirmação técnica só no registro interno — nada na cadeia, na conversa, no adaptador; o estado da mensagem e o monitor continuam sabendo", async () => {
  const r = reg(); const ev = Number(b.run(`select evento from estudio_joana.recebimento where protocolo = '${r.protocolo}'`, false));
  const c = b.js(`select estudio_joana._confirmar_recebimento(rc, now() - interval '5 seconds') from estudio_joana.recebimento rc where evento = ${ev}`, false);   // como o v0.2 faz
  assert.deepEqual([c.status, c.origem, c.na_conversa], [201, "v0.2", false]);
  assert.equal(b.run(`select count(*) from estudio_joana.eventos where protocolo = '${r.protocolo}' and tipo = 'recebimento_confirmado'`, false), "0", "nada na cadeia");
  const cv = conv(r.protocolo);
  assert.ok(!cv.eventos.some((e) => e.tipo === "recebimento_confirmado" || e.autor === "sistema"), "nenhuma mensagem automática na conversa");
  assert.equal(cv.eventos.find((e) => e.seq === ev).acompanhamento.estado, "recebida_tecnicamente", "só como estado da mensagem");
  assert.equal((await canal().novidades({ projeto: "teste", pessoa: CARLA })).filter((x) => x.protocolo === r.protocolo).length, 0, "o adaptador não mostra nada");
  assert.ok(b.run(`select confirmado_em is not null and confirmacao_origem = 'v0.2' from estudio_joana.recebimento where evento = ${ev}`, false) === "t");
  assert.throws(() => b.run(`update estudio_joana.recebimento set confirmacao_origem = 'manual' where evento = ${ev}`, false), /confirmação de recebimento não muda/);
  // banco que rodou a v5.3/v5.4 (com o evento antigo na cadeia): continua preservado, mas some da conversa e do adaptador
  b.run(`select estudio_joana._evento('${r.protocolo}', 'recebimento_confirmado', 'sistema', 'estudio', 'Confirmação automática (v5.4, legado fictício).', '{}'::jsonb, 'legado-${hex(8)}')`, false);
  assert.ok(!conv(r.protocolo).eventos.some((e) => e.tipo === "recebimento_confirmado"));
  assert.ok(conv(r.protocolo, "joana").eventos.some((e) => e.tipo === "recebimento_confirmado"), "a Joana (leitura integral) ainda vê o registro");
  assert.equal((await canal().novidades({ projeto: "teste", pessoa: CARLA })).filter((x) => x.protocolo === r.protocolo).length, 0);
});

test("A02 item 2: protocolo, registro e auditoria ficam na cadeia e fora do texto da Joana na tela (rota e adaptador); a cadeia não muda", async () => {
  const r = reg(); const it = J("recebimento_proximos", { consumidor: "a02", limite: 50 }).itens.find((i) => i.protocolo === r.protocolo);
  const original = `Oi Carla, recebi (protocolo ${r.protocolo}) e já está com a equipe.\nENTREGA: repo=rf-sistemas/solutions-estudio ramo=entrega/ord-x commit=${"a1".repeat(20)}\n` +
    `Registro: auditoria interna\nVersão ${"b2".repeat(20)} conferida com o idem ${it.idem_resposta} e o evento evt_est_${"0f".repeat(8)}.\nAcompanhe por aqui (${r.protocolo}).`;
  assert.equal(J("responder", { protocolo: r.protocolo, texto: original, responde_a: it.evento, idem: it.idem_resposta }).status, 201);
  const tela = conv(r.protocolo).eventos.find((e) => e.tipo === "resposta_joana");
  assert.equal(tela.texto, "Oi Carla, recebi e já está com a equipe.\nVersão conferida com o idem e o evento.\nAcompanhe por aqui."); assert.equal(tela.texto_ajustado, true);
  for (const proibido of [r.protocolo, "ENTREGA", "commit=", "evt_est_", it.idem_resposta, "a1a1a1", "b2b2b2", "Registro:"]) assert.ok(!tela.texto.includes(proibido), proibido);
  assert.deepEqual([tela.natureza, tela.definitiva], ["resposta_definitiva", true]);
  assert.equal(conv(r.protocolo, "joana").eventos.find((e) => e.tipo === "resposta_joana").texto, original, "a Joana lê o original");
  assert.equal(b.run(`select texto from estudio_joana.eventos where protocolo = '${r.protocolo}' and tipo = 'resposta_joana'`, false), original, "a cadeia guarda o original");
  assert.equal(b.run(`select count(*) from public.demanda_eventos where demanda = ${r.demanda} and texto = $t$${original}$t$`, false), "1", "e a demanda também");
  const n = (await canal().novidades({ projeto: "teste", pessoa: CARLA })).filter((x) => x.protocolo === r.protocolo);
  assert.equal(n.length, 1); assert.equal(n[0].texto, tela.texto, "a tela do D7 recebe o texto já sem registro");
  // texto só técnico: não some a mensagem, vira um aviso neutro; texto comum não muda
  assert.equal(b.run(`select estudio_joana._texto_sem_registro('PROTOCOLO: ${r.protocolo}')`, false), "Mensagem registrada.");
  assert.equal(b.run(`select estudio_joana._texto_sem_registro('Tudo certo, Carla. Até amanhã!')`, false), "Tudo certo, Carla. Até amanhã!");
  // encaminhamento e entrega: sem número de tarefa e sem commit no texto (continuam nos campos e na cadeia)
  b.run(`select estudio_joana._evento('${r.protocolo}', 'encaminhado', 'joana', 'joana', 'Pedido encaminhado ao Maestro como tarefa TAR-FICT-${hex(4)}.', jsonb_build_object('tarefa', 'TAR-FICT'), 'a02-enc-${hex(8)}')`, false);
  b.run(`select estudio_joana._evento('${r.protocolo}', 'entrega', 'maestro', 'dev1-claude', 'ENTREGA: repo=x ramo=y commit=${"c3".repeat(20)}', jsonb_build_object('commit', '${"c3".repeat(20)}'), 'a02-ent-${hex(8)}')`, false);
  const ev2 = conv(r.protocolo).eventos;
  assert.equal(ev2.find((e) => e.tipo === "encaminhado").texto, "Pedido encaminhado à equipe.");
  assert.equal(ev2.find((e) => e.tipo === "entrega").texto, "Entrega registrada. Confira e, se precisar, peça correção.");
  assert.ok(conv(r.protocolo, "joana").eventos.find((e) => e.tipo === "encaminhado").texto.includes("TAR-FICT"), "a Joana vê o registro");
});

/** entrega a(s) mensagem(ns) pela caixa e deixa esquecidas há `min` minutos */
const esquecer = (protocolos, min) => {
  const itens = []; for (let i = 0; i < 10; i++) { const x = J("recebimento_proximos", { consumidor: "esquece-" + hex(4), limite: 50 }).itens; if (!x.length) break; itens.push(...x); }
  b.run(`update estudio_joana.recebimento set ultima_entrega = now() - interval '${min} minutes', reservado_ate = now() - interval '1 second'
         where protocolo in (${protocolos.map((p) => `'${p}'`).join(",")}) and situacao = 'pendente'`, false);
  return itens;
};

test("A03 item 3: recuperação com anexo — o MESMO arquivo na 2ª mensagem da DEM (JR-05 do PR 19) volta com o anexo; antes a 2ª mensagem chegava sem ele", () => {
  const a = img("a03"); const r = reg({ texto: "Veja a tela com erro " + hex(4), anexos: [a] });
  const i1 = J("recebimento_proximos", { consumidor: "a03", limite: 50 }).itens.find((i) => i.protocolo === r.protocolo);
  J("responder", { protocolo: r.protocolo, texto: "Vou olhar a tela.", responde_a: i1.evento, idem: i1.idem_resposta });
  assert.equal(msg(r.protocolo, "Continua igual, segue de novo a mesma tela", { anexos: [a] }).status, 201);
  const m2 = seqDe(r.protocolo, "Continua igual, segue de novo a mesma tela");
  assert.equal(b.run(`select count(*) from estudio_joana.anexos where protocolo = '${r.protocolo}'`, false), "1", "o arquivo continua guardado uma vez só");
  assert.deepEqual(conv(r.protocolo).eventos.find((e) => e.seq === m2).anexos.map((x) => x.sha256), [a.sha256], "a 2ª mensagem mostra o anexo dela");
  esquecer([r.protocolo], 40);
  const rec = J("recebimento_recuperar", { limite_min: 30 }); const x = rec.itens.find((i) => i.evento === m2);
  assert.ok(x, JSON.stringify(rec)); assert.equal(x.escalar, false);
  const volta = J("recebimento_proximos", { consumidor: "a03-depois", limite: 50 }).itens.find((i) => i.evento === m2);
  assert.ok(volta && volta.reentrega, "volta para a caixa");
  assert.deepEqual(volta.mensagem.anexos.map((y) => y.sha256), [a.sha256], "a mensagem recuperada volta COM o anexo");
  assert.equal(volta.contexto.filter((e) => (e.anexos || []).some((y) => y.sha256 === a.sha256)).length, 2, "o contexto mostra o anexo nas duas mensagens");
  const meta = b.rpc("anexo", { protocolo: r.protocolo, sha256: a.sha256, solicitante: CARLA });
  assert.deepEqual([meta.status, meta.sha256, meta.caminho.endsWith(a.sha256)], [200, a.sha256, true], "o conteúdo continua localizável pelo mesmo SHA-256");
  assert.equal(J("responder", { protocolo: r.protocolo, texto: "Achei a causa.", responde_a: m2, idem: volta.idem_resposta }).status, 201);
  assert.equal(situ(m2), "respondida");
  assert.throws(() => b.run(`insert into estudio_joana.anexos_mensagens (protocolo, sha256, seq_evento) values ('${r.protocolo}', '${"9".repeat(64)}', ${m2})`, false), /foreign key/, "vínculo só com arquivo do próprio pedido");
});

test("A04 item 3: mesmo texto com OUTRO anexo em menos de 2 min é outra mensagem; mesmo texto e mesmo anexo continua sendo provável duplicata", () => {
  const r = reg(); const a = img("a04-1"), c = img("a04-2");
  assert.equal(msg(r.protocolo, "Segue a foto", { anexos: [a] }).status, 201);
  const outra = msg(r.protocolo, "Segue a foto", { anexos: [c] });
  assert.equal(outra.status, 201, "antes: 200 provável duplicata e a 2ª foto ficava de fora");
  const dup = msg(r.protocolo, "Segue a foto", { anexos: [c] });
  assert.deepEqual([dup.status, dup.provavel_duplicata], [200, true], "o duplo toque continua protegido");
  const fotos = conv(r.protocolo).eventos.filter((e) => e.texto === "Segue a foto").map((e) => e.anexos.map((x) => x.sha256));
  assert.deepEqual(fotos, [[a.sha256], [c.sha256]]);
});

// ---- Joana integral (Joana rápida) do D1: o núcleo REAL dela, sem mudança, falando com a porta do canal
const tmp = mkdtempSync(join(tmpdir(), "d1-ji-"));
writeFileSync(join(tmp, "nucleo.mjs"), git("show", `${D1}:protocolo/joana-integral/v11/funcao/nucleo.mjs`));
const NUCLEO = await import(join(tmp, "nucleo.mjs"));
const sha256hex = async (t) => sha(t);
/** dependências do núcleo: a porta real do canal (estudio_joana) e uma joana_memoria mínima (contexto/rascunho/uso), modelo falso */
const depD1 = (texto = "Resposta da Joana integral (fictícia).") => ({
  sha256hex, agora: () => Date.now(),
  rpc: async (fn, a) => fn === "estudio_joana" ? b.rpcCru(a.op, a.p)   // como a função do D1 chama: SEM login MCP
    : a.op === "contexto" ? { status: 200, ligada: true, gasto_hoje_usd: 0, teto_dia_usd: 1, modelo: "modelo-ficticio", esforco: "none", memoria: [], conversa: [],
                              protocolo: a.p.protocolo, projeto: "teste", situacao: "recebido", solicitante_nome: "Carla Fictícia" }
    : { status: 200 },
  modelo: async function* () { yield { type: "response.output_text.delta", delta: texto }; yield { type: "response.completed", response: { usage: { input_tokens: 1, output_tokens: 1 } } }; },
});
const lease = (prot, seq, o = "now() + interval '90 seconds'") => b.run(`insert into joana_memoria.chamadas (protocolo, seq_origem, lease_ate) values ('${prot}', ${seq}, ${o})
  on conflict (protocolo, seq_origem) do update set lease_ate = excluded.lease_ate`, false);

test("A05 item 4: a Joana integral do D1 (núcleo real) responde pela porta SÓ com a trava dela; sem trava, outra mensagem ou devolvida = recusada", async () => {
  const r = reg(); const ev = Number(b.run(`select evento from estudio_joana.recebimento where protocolo = '${r.protocolo}'`, false));
  const sem = await NUCLEO.responder({ protocolo: r.protocolo, seq: ev }, depD1());
  assert.equal(sem.feito, false); assert.match(sem.motivo, /responder 403/, "sem a trava dela, CV-2 vale (403)");
  lease(r.protocolo, ev);
  const ok = await NUCLEO.responder({ protocolo: r.protocolo, seq: ev }, depD1());
  assert.equal(ok.feito, true, JSON.stringify(ok));
  const resp = b.js(`select dados from estudio_joana.eventos where protocolo = '${r.protocolo}' and tipo = 'resposta_joana'`, false);
  assert.equal(resp.responde_a, ev, "a resposta fica ligada à mensagem que ela atendeu");
  assert.equal(conv(r.protocolo).eventos.find((e) => e.tipo === "resposta_joana").responde_a, ev, "e a conversa diz a que mensagem ela responde");
  assert.equal(situ(ev), "respondida");
  const de_novo = await NUCLEO.responder({ protocolo: r.protocolo, seq: ev }, depD1("Outra redação da mesma resposta."));
  assert.equal(de_novo.feito, true, "o D1 recebe 200 (ja_respondida) e conclui"); assert.equal(respostas(r.protocolo), 1, "nada gravado de novo");
  // idem que não é o da mensagem travada, ou responde_a de outra mensagem: recusado
  const m2 = (msg(r.protocolo, "Outra dúvida fictícia"), seqDe(r.protocolo, "Outra dúvida fictícia"));
  lease(r.protocolo, m2);
  assert.equal(b.rpcCru("responder", { protocolo: r.protocolo, idem: "jin-" + "0".repeat(24), texto: "idem forjado" }).status, 403);
  assert.equal(b.rpcCru("responder", { protocolo: r.protocolo, idem: await NUCLEO.idemDe(r.protocolo, m2, sha256hex), texto: "outra", responde_a: ev }).status, 409);
  // devolvida ao caminho atual (ChatGPT) ou trava vencida: a resposta atrasada da integral é recusada — quem responde é o outro caminho
  b.run(`update joana_memoria.chamadas set devolvida_em = now() where protocolo = '${r.protocolo}' and seq_origem = ${m2}`, false);
  assert.match((await NUCLEO.responder({ protocolo: r.protocolo, seq: m2 }, depD1())).motivo, /responder 403/);
  b.run(`update joana_memoria.chamadas set devolvida_em = null, lease_ate = now() - interval '1 second' where protocolo = '${r.protocolo}' and seq_origem = ${m2}`, false);
  assert.match((await NUCLEO.responder({ protocolo: r.protocolo, seq: m2 }, depD1())).motivo, /responder 403/);
  assert.equal(situ(m2), "pendente", "segue esperando o caminho atual"); assert.equal(respostas(r.protocolo), 1);
});

test("A06 item 5: mensagem que chega enquanto a resposta anterior é escrita NÃO se perde (antes ficava 'respondida' pela resposta à anterior)", async () => {
  const r = reg(); const ev = Number(b.run(`select evento from estudio_joana.recebimento where protocolo = '${r.protocolo}'`, false));
  lease(r.protocolo, ev);
  const dep = depD1(); const modelo = dep.modelo; let m2;
  dep.modelo = async function* (p) { msg(r.protocolo, "E o prazo? (chegou durante a resposta)"); m2 = seqDe(r.protocolo, "E o prazo? (chegou durante a resposta)"); yield* modelo(p); };
  assert.equal((await NUCLEO.responder({ protocolo: r.protocolo, seq: ev }, dep)).feito, true);
  assert.ok(m2 > ev); assert.equal(situ(ev), "respondida"); assert.equal(situ(m2), "pendente", "a nova mensagem continua esperando");
  assert.equal(b.run(`select estudio_joana.mensagem_respondida('${r.protocolo}', ${m2})`, false), "f");
  // a regra de hoje do D1 (joana_memoria._respondida: "existe resposta_joana depois da mensagem") daria a nova como respondida
  assert.equal(b.run(`select exists (select 1 from estudio_joana.eventos e where e.protocolo = '${r.protocolo}' and e.seq > ${m2} and e.tipo = 'resposta_joana')`, false), "t",
    "ACHADO para o D1: _respondida/_integral_cuida por 'resposta depois' marcaria esta mensagem como atendida e o v0.2 não a mandaria ao ChatGPT");
  assert.ok(J("recebimento_proximos", { consumidor: "a06", limite: 50 }).itens.some((i) => i.evento === m2), "a caixa ainda a entrega");
  // comentário importado (comentar_demanda) escrito ANTES da mensagem nova não a cobre
  const r2 = reg(); const p2 = Number(b.run(`select evento from estudio_joana.recebimento where protocolo = '${r2.protocolo}'`, false));
  b.run(`insert into public.demanda_eventos (demanda, por, texto, quando) values (${r2.demanda}, 'joana', 'Resposta escrita antes (fictícia).', clock_timestamp());
         insert into public.mcp_log (user_id, client_id, ferramenta, args, ok, ms, quando) values ('${JOANA_MCP}', 'chatgpt-ficticio', 'comentar_demanda',
           jsonb_build_object('id', ${r2.demanda}, 'texto', 'Resposta escrita antes (fictícia).'), true, 5, clock_timestamp())`, false);
  // a mensagem entra na cadeia antes de alguém sincronizar (outra porta/sessão): a importação do comentário acontece depois dela
  b.run(`select estudio_joana._evento('${r2.protocolo}', 'mensagem_solicitante', 'solicitante', 'Carla Fictícia', 'Mensagem nova depois do comentário', '{}'::jsonb, 'a06-${hex(8)}')`, false); const n2 = seqDe(r2.protocolo, "Mensagem nova depois do comentário");
  conv(r2.protocolo);   // sincroniza (importa o comentário)
  assert.ok(Number(b.run(`select seq from estudio_joana.eventos where protocolo = '${r2.protocolo}' and tipo = 'resposta_joana'`, false)) > n2, "importado DEPOIS da mensagem nova (o caso da corrida)");
  assert.equal(situ(p2), "respondida"); assert.equal(situ(n2), "pendente", "a importação atrasada não engole a mensagem nova");
});

test("A07 item 5: nunca duas respostas à mesma mensagem — integral + ChatGPT: com responde_a = ja_respondida; sem responde_a e nada pendente = 409; avulsa = de propósito", async () => {
  const r = reg(); const ev = Number(b.run(`select evento from estudio_joana.recebimento where protocolo = '${r.protocolo}'`, false));
  lease(r.protocolo, ev); assert.equal((await NUCLEO.responder({ protocolo: r.protocolo, seq: ev }, depD1())).feito, true);
  const viaMcp = J("responder", { protocolo: r.protocolo, texto: "Resposta do ChatGPT (atrasada).", responde_a: ev, idem: "chg-" + hex(24) });
  assert.deepEqual([viaMcp.status, viaMcp.ja_respondida], [200, true]);
  const semRef = J("responder", { protocolo: r.protocolo, texto: "Resposta do ChatGPT sem referência.", idem: "chg-" + hex(24) });
  assert.equal(semRef.status, 409); assert.match(semRef.erro, /nenhuma mensagem pendente/);
  assert.equal(respostas(r.protocolo), 1, "uma resposta só");
  const av = J("responder", { protocolo: r.protocolo, texto: "Atualização por iniciativa da Joana (fictícia).", idem: "chg-" + hex(24), avulsa: true });
  assert.equal(av.status, 201); assert.equal(respostas(r.protocolo), 2);
  // com mensagem pendente, a resposta sem referência continua aceita (porta antiga) e cobre só o que chegou antes dela
  msg(r.protocolo, "Mais uma pergunta fictícia"); const m3 = seqDe(r.protocolo, "Mais uma pergunta fictícia");
  assert.equal(J("responder", { protocolo: r.protocolo, texto: "Respondendo a pergunta.", idem: "chg-" + hex(24) }).status, 201); assert.equal(situ(m3), "respondida");
  // o recebedor (caixa) reentregando: idem da mensagem = a mesma resposta (nada duplica)
  const r2 = reg(); const it = J("recebimento_proximos", { consumidor: "a07", limite: 50 }).itens.find((i) => i.protocolo === r2.protocolo);
  for (let k = 0; k < 3; k++) assert.ok([200, 201].includes(J("responder", { protocolo: r2.protocolo, texto: "Uma vez só.", responde_a: it.evento, idem: it.idem_resposta }).status));
  assert.equal(respostas(r2.protocolo), 1);
});

test("A08 item 4: PR 19 do D7 — o estado da conversa do D5 (estudio-conversa.js 1.0.1 REAL, num vm) sobre a conversa do canal: enviada → concluída, sem 'recebida' automática; a nova mensagem no mesmo protocolo volta a 'enviada'", async () => {
  const fonte = git("show", `${D7}:paineis/estudio-conversa.js`);
  const ctx = { window: {}, document: { getElementById: () => null }, console }; vm.createContext(ctx); vm.runInContext(fonte, ctx);
  const EC = ctx.window.EstudioConversa; assert.equal(EC.VERSAO, "1.0.1");
  const r = reg(); const ev = Number(b.run(`select evento from estudio_joana.recebimento where protocolo = '${r.protocolo}'`, false));
  b.js(`select estudio_joana._confirmar_recebimento(rc, now()) from estudio_joana.recebimento rc where evento = ${ev}`, false);
  const est = () => EC.estadoDe(JSON.parse(JSON.stringify(conv(r.protocolo).eventos)));
  let s = est(); assert.equal(s.estado, "enviada", "a confirmação técnica não vira mensagem nem passo automático na conversa"); assert.equal(s.recebimento_tecnico, false);
  lease(r.protocolo, ev); assert.equal((await NUCLEO.responder({ protocolo: r.protocolo, seq: ev }, depD1())).feito, true);
  s = est(); assert.equal(s.estado, "concluida", "a resposta da integral é a definitiva (natureza resposta_definitiva)"); assert.ok(s.final);
  msg(r.protocolo, "Segunda mensagem no mesmo protocolo (fictícia)");
  s = est(); assert.equal(s.estado, "enviada", "continuidade no mesmo protocolo (CJ-6): a nova mensagem volta a esperar a resposta DELA");
  // a tela do D7 (estudio-joana.js, CJ-4) pula natureza trecho/recebimento e recebimento_confirmado: o canal não manda nada disso
  const n = (await canal().novidades({ projeto: "teste", pessoa: CARLA })).filter((x) => x.protocolo === r.protocolo);
  assert.ok(n.length >= 1 && n.every((x) => x.de === "joana" && x.tipo !== "recebimento_confirmado" && !["trecho", "recebimento"].includes(x.natureza)));
});

// ---- C-3c · Joana integral v1.5 do D1 (2220afa): o núcleo REAL dela, sem mudança
writeFileSync(join(tmp, "nucleo-v15.mjs"), git("show", `${D1V15}:protocolo/joana-integral/v15/funcao/nucleo.mjs`));
const N15 = await import(join(tmp, "nucleo-v15.mjs"));
/** psql em processo próprio: as chamadas simultâneas são transações paralelas de verdade */
const psqlAsync = (sql) => new Promise((ok, falha) => {
  const [cmd, ...args] = PSQL.split(" ");
  const c = spawn(cmd, [...args, "-d", DB, "-At", "-q", "-v", "ON_ERROR_STOP=1", "-f", "-"]); let out = "", err = "";
  c.stdout.on("data", (d) => (out += d)); c.stderr.on("data", (d) => (err += d));
  c.on("close", (code) => (code === 0 ? ok(out.trim()) : falha(new Error(err)))); c.stdin.end(sql);
});
const dep15 = (texto, paralelo = false) => { const d = depD1(texto); if (paralelo) { const rpc = d.rpc; d.rpc = async (fn, a) => fn === "estudio_joana"
  ? JSON.parse((await psqlAsync(`select public.estudio_joana('${a.op}', $j$${JSON.stringify(a.p)}$j$::jsonb);`)).split("\n").pop()) : rpc(fn, a); } return d; };
const integral = async (prot, seq, texto = `Resposta à mensagem ${seq} (fictícia).`, paralelo = false) => { lease(prot, seq); return N15.responder({ protocolo: prot, seq }, dep15(texto, paralelo)); };
const primeira = (prot) => Number(b.run(`select evento from estudio_joana.recebimento where protocolo = '${prot}'`, false));
const resps = (prot) => b.js(`select coalesce(jsonb_agg((dados->>'responde_a')::bigint order by seq), '[]') from estudio_joana.eventos where protocolo = '${prot}' and tipo = 'resposta_joana'`, false);
const pendentes = (prot) => b.js(`select coalesce(jsonb_agg(evento order by evento), '[]') from estudio_joana.recebimento where protocolo = '${prot}' and exige_resposta and situacao = 'pendente'`, false);
const respondida = (prot, seq) => b.run(`select estudio_joana.mensagem_respondida('${prot}', ${seq})`, false) === "t";

test("A09 C-3c FORA DE ORDEM: a 2ª respondida antes da 1ª (integral v1.5) — a 1ª continua pendente, na caixa e para o D1, até a resposta dela", async () => {
  const r = reg(); const m1 = primeira(r.protocolo);
  msg(r.protocolo, "Segunda pergunta fictícia"); const m2 = seqDe(r.protocolo, "Segunda pergunta fictícia");
  assert.equal((await integral(r.protocolo, m2)).feito, true);
  assert.deepEqual([situ(m2), situ(m1)], ["respondida", "pendente"], "v5.5 (evento <= responde_a): a 1ª ficava 'respondida' pela resposta da 2ª");
  assert.deepEqual([respondida(r.protocolo, m1), respondida(r.protocolo, m2)], [false, true], "mensagem_respondida (lida pela v1.5 do D1) diz o mesmo");
  assert.ok(J("recebimento_proximos", { consumidor: "a09", limite: 50 }).itens.some((i) => i.evento === m1), "a caixa ainda entrega a 1ª");
  assert.equal((await integral(r.protocolo, m1)).feito, true);
  assert.deepEqual([situ(m1), situ(m2)], ["respondida", "respondida"]);
  assert.deepEqual(resps(r.protocolo), [m2, m1], "uma resposta para cada, cada uma ligada à sua mensagem");
  assert.equal(b.run(`select resposta from estudio_joana.recebimento where evento = ${m1}`, false), b.run(`select seq from estudio_joana.eventos where protocolo = '${r.protocolo}' and tipo = 'resposta_joana' and (dados->>'responde_a')::bigint = ${m1}`, false));
});

test("A10 C-3c TRÊS mensagens consecutivas respondidas na ordem 2, 3, 1: cada resposta encerra só a sua; sem vínculo, a regra da v5.5 não mudou", async () => {
  const r = reg(); const m1 = primeira(r.protocolo);
  msg(r.protocolo, "Pergunta dois"); msg(r.protocolo, "Pergunta três");
  const m2 = seqDe(r.protocolo, "Pergunta dois"), m3 = seqDe(r.protocolo, "Pergunta três");
  assert.deepEqual(pendentes(r.protocolo), [m1, m2, m3]);
  await integral(r.protocolo, m2); assert.deepEqual(pendentes(r.protocolo), [m1, m3]);
  const viaMcp = J("responder", { protocolo: r.protocolo, texto: "Resposta da três pelo ChatGPT.", responde_a: m3, idem: "chg-" + hex(24) });
  assert.equal(viaMcp.status, 201); assert.deepEqual(viaMcp.respondidas, [m3], "a porta do MCP: só a três"); assert.deepEqual(pendentes(r.protocolo), [m1]);
  await integral(r.protocolo, m1); assert.deepEqual(pendentes(r.protocolo), []);
  assert.deepEqual(resps(r.protocolo), [m2, m3, m1]);
  for (const m of [m1, m2, m3]) assert.equal((await integral(r.protocolo, m, "Outra redação.")).feito, false, "de novo: já respondida, nada gravado");
  assert.equal(respostas(r.protocolo), 3);
  // sem responde_a (comentário importado / porta antiga): continua cobrindo o que chegou até a hora de origem dela
  const s = reg(); const s1 = primeira(s.protocolo); msg(s.protocolo, "Mais uma"); msg(s.protocolo, "E outra");
  const semVinculo = J("responder", { protocolo: s.protocolo, texto: "Respondo tudo de uma vez.", idem: "chg-" + hex(24) });
  assert.equal(semVinculo.status, 201); assert.deepEqual(pendentes(s.protocolo), [], "sem vínculo = as três que chegaram antes");
  assert.equal(situ(s1), "respondida");
});

test("A11 C-3c SIMULTÂNEAS: a integral responde as três ao mesmo tempo (e a 1ª duas vezes), em transações paralelas — uma resposta por mensagem", async () => {
  const r = reg(); const m1 = primeira(r.protocolo);
  msg(r.protocolo, "Simultânea dois"); msg(r.protocolo, "Simultânea três");
  const m2 = seqDe(r.protocolo, "Simultânea dois"), m3 = seqDe(r.protocolo, "Simultânea três");
  const outro = reg(); const o1 = primeira(outro.protocolo);
  for (const [p, m] of [[r.protocolo, m1], [r.protocolo, m2], [r.protocolo, m3], [outro.protocolo, o1]]) lease(p, m);
  const res = await Promise.all([[r.protocolo, m1], [r.protocolo, m2], [r.protocolo, m3], [r.protocolo, m1], [outro.protocolo, o1]]
    .map(([p, m], k) => N15.responder({ protocolo: p, seq: m }, dep15(`Resposta ${k} à ${m}.`, true))));
  assert.ok(res.every((x) => x.feito || /já respondida/.test(x.motivo)), JSON.stringify(res));
  assert.deepEqual(resps(r.protocolo).sort((x, y) => x - y), [m1, m2, m3], "três respostas, uma por mensagem; a chamada repetida não duplica");
  assert.deepEqual(pendentes(r.protocolo), []); assert.deepEqual(resps(outro.protocolo), [o1], "a outra pessoa recebe só a dela");
  for (const m of [m1, m2, m3]) assert.equal(b.run(`select (dados->>'responde_a')::bigint from estudio_joana.eventos where seq = (select resposta from estudio_joana.recebimento where evento = ${m})`, false), String(m));
});

test("A12 C-3c RECUPERAÇÃO: a 1ª cai no meio (trava vencida), a 2ª é respondida; a recuperação devolve SÓ a 1ª — sem perda nem duplicidade", async () => {
  const r = reg(); const m1 = primeira(r.protocolo);
  msg(r.protocolo, "Recuperação dois"); const m2 = seqDe(r.protocolo, "Recuperação dois");
  lease(r.protocolo, m1, "now() - interval '1 second'");   // a 1ª caiu: trava vencida, nada gravado
  assert.match((await N15.responder({ protocolo: r.protocolo, seq: m1 }, dep15("atrasada"))).motivo, /responder 403/, "a resposta atrasada da que caiu é recusada");
  assert.equal((await integral(r.protocolo, m2)).feito, true);
  assert.equal(situ(m1), "pendente", "v5.5 (evento <= responde_a): a resposta da 2ª encerrava a 1ª e ela se perdia");
  esquecer([r.protocolo], 40);
  const rec = J("recebimento_recuperar", { limite_min: 30 });
  assert.deepEqual(rec.itens.filter((i) => i.protocolo === r.protocolo).map((i) => i.evento), [m1], "recupera só a 1ª");
  const volta = J("recebimento_proximos", { consumidor: "a12", limite: 50 }).itens.filter((i) => i.protocolo === r.protocolo);
  assert.deepEqual(volta.map((i) => [i.evento, i.reentrega]), [[m1, true]]);
  assert.equal(J("responder", { protocolo: r.protocolo, texto: "Respondendo a 1ª recuperada.", responde_a: m1, idem: volta[0].idem_resposta }).status, 201);
  assert.equal((await integral(r.protocolo, m1, "Integral de novo")).feito, false, "a integral chamada de novo não duplica");
  assert.deepEqual(resps(r.protocolo), [m2, m1]); assert.deepEqual(pendentes(r.protocolo), []);
  assert.equal(J("recebimento_recuperar", { limite_min: 30 }).itens.filter((i) => i.protocolo === r.protocolo).length, 0, "nada mais a recuperar");
});

test("A13 C-3c REENVIO DO MESMO ANEXO: o mesmo arquivo em duas mensagens, respondidas fora de ordem e recuperadas — cada uma com o seu anexo, uma resposta cada", async () => {
  const a = img("a13"); const r = reg({ texto: "Segue a tela do erro " + hex(4), anexos: [a] }); const m1 = primeira(r.protocolo);
  assert.equal(msg(r.protocolo, "Mando de novo a mesma tela", { anexos: [a] }).status, 201); const m2 = seqDe(r.protocolo, "Mando de novo a mesma tela");
  const dup = msg(r.protocolo, "Mando de novo a mesma tela", { anexos: [a] });
  assert.deepEqual([dup.status, dup.provavel_duplicata], [200, true], "o duplo toque não vira 3ª mensagem");
  assert.equal(b.run(`select count(*) from estudio_joana.anexos where protocolo = '${r.protocolo}'`, false), "1", "o arquivo é guardado uma vez");
  assert.deepEqual(b.js(`select jsonb_agg(seq_evento order by seq_evento) from estudio_joana.anexos_mensagens where protocolo = '${r.protocolo}' and sha256 = '${a.sha256}'`, false), [m1, m2], "vínculo por mensagem");
  assert.equal((await integral(r.protocolo, m2)).feito, true);
  assert.deepEqual(pendentes(r.protocolo), [m1], "a resposta da 2ª (mesmo anexo) não encerra a 1ª");
  esquecer([r.protocolo], 40); J("recebimento_recuperar", { limite_min: 30 });
  const volta = J("recebimento_proximos", { consumidor: "a13", limite: 50 }).itens.filter((i) => i.protocolo === r.protocolo);
  assert.deepEqual(volta.map((i) => i.evento), [m1]);
  assert.deepEqual(volta[0].mensagem.anexos.map((y) => y.sha256), [a.sha256], "a 1ª recuperada volta com o anexo dela");
  assert.equal((await integral(r.protocolo, m1)).feito, true);
  assert.deepEqual(resps(r.protocolo), [m2, m1]); assert.deepEqual(pendentes(r.protocolo), []);
  assert.deepEqual(conv(r.protocolo).eventos.filter((e) => e.tipo === "mensagem_solicitante" || e.seq === m1).map((e) => e.anexos.map((x) => x.sha256)), [[a.sha256], [a.sha256]]);
});
