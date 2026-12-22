// D4 · Demanda nº 20 · 2ª missão — CONTRAPROVAS das lacunas do D5 (solutions-tests @a6a8300, validacao/d5-joana-estudio-c047563/
// testes/lacunas.test.mjs). Os MESMOS cenários L01–L15, agora com o comportamento CORRIGIDO (o D5 registrou o observado em c047563).
// Rodar a suíte do D5 sobre este commit deve FALHAR nos ensaios L01, L02, L03, L04, L06, L08, L09, L10, L11, L12 e L15 — é a prova
// de que os achados foram resolvidos (ver evidencias/ e RESOLUCAO-ACHADOS-D5.md).
import test from "node:test";
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { banco, DB, ANA, BRUNO, pid, hex, PSQL, CHAVE_TESTE, linhaEntrega } from "./apoio/banco.mjs";
import { motorPodeReceber } from "../motor/guarda-motor.ts";
import { criarCliente } from "../nucleo/cliente-estudio.mjs";

const b = banco();
const reg = (o = {}) => b.rpc("registrar", { pedido_id: pid(), projeto: "teste", solicitante: ANA, solicitante_nome: "Ana Fictícia", texto: "Pedido fictício do D5 " + hex(8), ...o });
const conv = (r, quem = ANA) => b.rpc("conversa", { protocolo: r.protocolo, solicitante: quem });
const consumir = b.bancoMotor;   // guarda v3: banco do laboratório; a chave é a passkey FICTÍCIA de teste

test("K01 [A-1 · L01] tarefa de OUTRO projeto com a demanda da Ana: NÃO liga; a Ana não vê nada do Bruno; a Joana vê o aviso", () => {
  const ana = reg(), bruno = reg({ solicitante: BRUNO, solicitante_nome: "Bruno Fictício" });
  const t = b.criarTarefa(ana.demanda, { projeto: "sol", descricao: "Tarefa do Bruno (fictícia) " + bruno.protocolo });
  assert.equal(t.status, 201);                                                                 // o PTS ainda aceita (não é do D4); o vínculo é que recusa
  const o = b.emitir(t.tarefa);
  for (const f of ["recebida", "sessao_iniciada", "execucao"]) b.fase(o.codigo, f);
  b.fase(o.codigo, "impedimento", "detalhe interno do pedido do Bruno (fictício)");
  const c = conv(ana);
  assert.deepEqual(c.tarefas, []); assert.ok(!c.eventos.some((e) => /Bruno/.test(e.texto || "")));
  assert.ok(!c.eventos.some((e) => e.tipo === "vinculo_recusado"));                            // aviso interno: não vai ao solicitante
  const j = b.rpc("conversa", { protocolo: ana.protocolo, leitor: "joana" });
  assert.ok(j.eventos.some((e) => e.tipo === "vinculo_recusado" && /projeto sol/.test(e.texto)));
  assert.ok(b.rpc("caixa_joana", {}).itens.some((i) => i.tipo === "vinculo_recusado" && i.protocolo === ana.protocolo));
  // mesmo projeto, demanda certa, mas sem o protocolo: também não liga sozinha (a Joana usa estudio_encaminhar ou escreve o protocolo)
  const t2 = b.criarTarefa(ana.demanda); assert.deepEqual(conv(ana).tarefas, []);
  const t3 = b.criarTarefa(ana.demanda, { protocolo: ana.protocolo }); assert.deepEqual(conv(ana).tarefas, [t3.tarefa]);
  assert.ok(t2.tarefa);
});

test("K02 [A-5 · L02] membro removido do projeto NÃO lê nem escreve mais no pedido antigo", () => {
  b.run(`create table public.projeto_membros (projeto text, pessoa uuid, papel text)`, false);
  try {
    b.run(`insert into public.projeto_membros values ('teste','${ANA}','desenvolvimento')`, false);
    const r = reg(); assert.equal(r.status, 201);
    b.run(`delete from public.projeto_membros where pessoa='${ANA}'`, false);
    assert.equal(conv(r).status, 403);
    assert.equal(b.rpc("mensagem", { protocolo: r.protocolo, solicitante: ANA, idem: "msg-" + hex(24), texto: "ainda escrevo" }).status, 403);
    assert.equal(reg().status, 403);
  } finally { b.run(`drop table public.projeto_membros`, false); }
});

test("K03 [A-6 · L03] projeto_membros com colunas fora do contrato: recusa CONTROLADA (503 com motivo), sem exceção", () => {
  b.run(`create table public.projeto_membros (projeto_id text, usuario_id uuid)`, false);
  try { const r = reg(); assert.equal(r.status, 503); assert.match(r.erro, /projeto text, pessoa uuid, papel text/); }
  finally { b.run(`drop table public.projeto_membros`, false); }
});

test("K04 [A-4 · L04] pedido_id que caiu em 'provável duplicata' vira APELIDO: reenviado depois de 11 min, devolve o MESMO protocolo", () => {
  const t = "Mesmo texto em duas abas " + hex(6);
  const a = reg({ texto: t }), p2 = pid();
  const d = reg({ pedido_id: p2, texto: t }); assert.equal(d.provavel_duplicata, true); assert.equal(d.protocolo, a.protocolo);
  b.run(`update estudio_joana.pedidos set criado_em = now() - interval '11 minutes' where protocolo='${a.protocolo}'`, false);
  const e = reg({ pedido_id: p2, texto: t });
  assert.equal(e.status, 200); assert.equal(e.protocolo, a.protocolo);
  assert.equal(b.run(`select count(*) from public.demandas where descricao = $$${t}$$`), "1");
});

test("K05 [L05] 8 pedido_id DIFERENTES com o mesmo texto ao mesmo tempo = 1 demanda (continua)", () => {
  const t = "Corrida de abas " + hex(8);
  const sql = (p) => `begin; select public.estudio_joana('registrar', '${JSON.stringify({ pedido_id: p, projeto: "teste", solicitante: ANA, solicitante_nome: "Ana", texto: t })}'::jsonb); select pg_sleep(0.3); commit;`;
  const cmds = Array.from({ length: 8 }, () => `${PSQL} -d ${DB} -At -q -c "${sql(pid()).replace(/"/g, '\\"')}" >/dev/null 2>&1 &`).join("\n");
  execSync(cmds + "\nwait", { shell: "/bin/bash" });
  assert.equal(b.run(`select count(*) from public.demandas where descricao = $$${t}$$`), "1");
  assert.equal(b.run(`select count(*) from estudio_joana.pedido_apelidos ap join estudio_joana.pedidos x on x.protocolo = ap.protocolo join public.demandas d on d.id = x.demanda where d.descricao = $$${t}$$`), "7");
});

test("K06 [A-9 · L06] o mesmo texto com espaço interno diferente é a MESMA demanda", () => {
  const t = "Relatorio semanal " + hex(6);
  const a = reg({ texto: t }), c = reg({ texto: t.replace(" ", "  ") });
  assert.equal(c.status, 200); assert.equal(c.protocolo, a.protocolo);
});

test("K07 [A-9 · L07] mensagem legítima repetida em < 2 min: aviso explícito + 'repetir' para mandar de propósito", () => {
  const r = reg();
  assert.equal(b.rpc("mensagem", { protocolo: r.protocolo, solicitante: ANA, idem: "msg-" + hex(24), texto: "sim" }).status, 201);
  const s = b.rpc("mensagem", { protocolo: r.protocolo, solicitante: ANA, idem: "msg-" + hex(24), texto: "sim" });
  assert.equal(s.provavel_duplicata, true); assert.match(s.aviso, /confirme \(repetir\)/);
  assert.equal(b.rpc("mensagem", { protocolo: r.protocolo, solicitante: ANA, idem: "msg-" + hex(24), texto: "sim", repetir: true }).status, 201);
});

test("K08 [A-2 · L08] a autorização do Motor vale só para o projeto e o texto assinados, com usos contados, prazo e rastro", async () => {
  const r = reg(), texto = "Texto exato autorizado (fictício)";
  assert.equal(b.autorizarMotor(r.protocolo, "teste", texto, { usos: 1 }).status, 201);
  for (let i = 0; i < 5; i++) {                                                                 // os 5 pedidos do ensaio do D5: outro projeto, outro texto
    const v = await motorPodeReceber({ acao: "pedido", protocolo: r.protocolo, projeto: "demo-cliente", texto: "qualquer outra coisa " + i }, consumir, CHAVE_TESTE);
    assert.equal(v.ok, false);
  }
  assert.equal((await motorPodeReceber({ acao: "pedido", protocolo: r.protocolo, projeto: "teste", texto }, consumir, CHAVE_TESTE)).ok, true);
  assert.equal((await motorPodeReceber({ acao: "pedido", protocolo: r.protocolo, projeto: "teste", texto }, consumir, CHAVE_TESTE)).ok, false);   // uso único consumido
  assert.equal(b.run(`select count(*) from estudio_joana.eventos where protocolo='${r.protocolo}' and tipo = 'motor_uso'`), "1");
  b.autorizarMotor(r.protocolo, "teste", texto, { usos: 1, em: new Date(Date.now() - 2000).toISOString() });
  b.run(`set session_replication_role = replica; update estudio_joana.autorizacoes_motor set expira_em = now() - interval '1 second' where protocolo='${r.protocolo}'`, false);   // v4 (N-2): só o DONO do banco, desligando a proteção, consegue simular o vencimento
  assert.equal(b.rpc("pode_motor", { protocolo: r.protocolo }).pode, false);                   // expira
});

test("K09 [A-3 · L09] sem protocolo, 'autorizacao_motor: explicita' NÃO libera mais nada (caminho removido)", async () => {
  const v = await motorPodeReceber({ acao: "pedido", projeto: "demo-cliente", texto: "x", autorizacao_motor: "explicita" }, { autorizacoes: async () => ({ contrato: "estudio_joana/3", autorizacoes: [] }), consumir: async () => ({ pode: true }) });
  assert.equal(v.ok, false); assert.equal(v.status, 428);
  const w = await motorPodeReceber({ acao: "pedido", projeto: "demo-cliente", texto: "x", protocolo: "", autorizacao_motor: "explicita" }, { autorizacoes: async () => ({ contrato: "estudio_joana/3", autorizacoes: [] }), consumir: async () => ({ pode: true }) });
  assert.equal(w.ok, false);
});

test("K10 [A-2/A-16 · L10] autorizar_motor exige hora da passkey ≤ 10 min, texto e corpo completos; recusas não incham a cadeia", () => {
  const r = reg();
  const a = b.rpc("autorizar_motor", { protocolo: r.protocolo, humano: "renato.couto", passkey_conferida: true, corpo: "ESTUDIO-MOTOR-AUTORIZA/1 " + r.protocolo, em: "2020-01-01" });
  assert.equal(a.status, 422);
  const velho = new Date(Date.now() - 3600e3).toISOString(), c = b.corpoMotor(r.protocolo, "teste", "abc", 1, 1, velho);
  assert.equal(b.rpc("autorizar_motor", { protocolo: r.protocolo, humano: "renato.couto", passkey_conferida: true, texto: "abc", em: velho, corpo: c.corpo }).status, 422);
  const n = Number(b.run("select count(*) from estudio_joana.eventos"));
  for (let i = 0; i < 3; i++) b.rpc("autorizar_motor", { protocolo: r.protocolo, humano: "outro" });
  assert.ok(Number(b.run("select count(*) from estudio_joana.eventos")) - n <= 2);
});

test("K11 [A-8 · L11] rede caiu no pedido A e a pessoa digita o B: o A fica na fila e é reenviado", async () => {
  const mem = new Map(); const guarda = { ler: (k) => mem.get(k) ?? null, pôr: (k, v) => (v === null ? mem.delete(k) : mem.set(k, v)) };
  const enviados = []; let rede = false;
  const chamar = async (m, c, corpo) => { if (!rede) throw new Error("offline"); enviados.push(corpo); return { status: 201, j: { protocolo: "DEM-20261220-AAAAAAAA" } }; };
  const cli = criarCliente({ chamar, guarda, aleatorio: (n) => new Uint8Array(n).map(() => Math.floor(Math.random() * 256)) });
  const a = await cli.enviarPedido({ projeto: "teste", texto: "Pedido A importante " + hex(4) }); assert.equal(a.pendente, true);
  rede = true;
  const bb = await cli.enviarPedido({ projeto: "teste", texto: "Pedido B diferente " + hex(4) }); assert.equal(bb.pendentes, 1);
  const r = await cli.retomar("teste"); assert.equal(r.nada, undefined); assert.equal(r.ok, true);
  assert.deepEqual(enviados.map((x) => x.texto.slice(0, 8)), ["Pedido B", "Pedido A"]);
});

test("K12 [A-7 · L12] mesmos fatos = mesma situação, consultando no meio ou não", () => {
  const mk = (consultarNoMeio) => {
    const r = reg(), t = b.criarTarefa(r.demanda, { protocolo: r.protocolo }), o = b.emitir(t.tarefa);
    for (const f of ["recebida", "sessao_iniciada", "execucao"]) b.fase(o.codigo, f);
    b.fase(o.codigo, "conclusao", "entregue (fictício)\n" + linhaEntrega("e".repeat(40)));
    if (consultarNoMeio) conv(r);
    b.comentarDemanda(r.demanda, "Obrigada, confira a entrega.");
    return conv(r).situacao;
  };
  assert.equal(mk(false), "entregue"); assert.equal(mk(true), "entregue");
});

test("K13 [L13] protocolo determinístico e cadeia íntegra depois de todas as contraprovas", () => {
  const p = pid(); const r = reg({ pedido_id: p });
  const dia = b.run(`select to_char(now() at time zone 'America/Bahia','YYYYMMDD')`);
  assert.equal(r.protocolo, b.run(`select estudio_joana._protocolo('${p}', '${dia}')`));
  const c = b.rpc("conferir_cadeia"); assert.equal(c.ok, true, JSON.stringify(c));
});

test("K14 [L14] nenhuma resposta devolve uuid do solicitante, texto_sha256, fonte, hash, anterior, dados brutos ou caminho de arquivo", () => {
  const r = reg({ anexos: [{ sha256: hex(64), nome: "a.png", tipo: "image/png", tamanho: 10 }] }); b.comentarDemanda(r.demanda, "resposta");
  const tudo = JSON.stringify([conv(r), b.rpc("meus_pedidos", { solicitante: ANA }), b.rpc("caixa_joana", {})]);
  for (const proibido of [ANA, "texto_sha256", "\"fonte\"", "\"hash\"", "\"anterior\"", "\"dados\"", "\"caminho\"", "\"corpo\""]) assert.ok(!tudo.includes(proibido), proibido);
});

test("K15 [A-10 · L15] desde inválido = 422 controlado em conversa e caixa (qualquer chamador)", () => {
  const r = reg();
  assert.equal(b.rpc("conversa", { protocolo: r.protocolo, solicitante: ANA, desde: "abc" }).status, 422);
  assert.equal(b.rpc("caixa_joana", { desde: "1.5" }).status, 422);
  assert.equal(b.rpc("caixa_joana", { desde: -3 }).status, 422);
});
