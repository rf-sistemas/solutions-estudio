// D4 · Demanda nº 20 · segurança final do canal (v4) — os achados do parecer D3 966e5eb (N-1, N-2, V-1, B-1) e, no lado do D4, do D5
// 1dacd07 (G-3, G-5, G-10), agora como testes que precisam PASSAR. Inclui as sondas do D3 (d20b) e do D5 (J-06) com a expectativa invertida.
// Postgres descartável, dados fictícios, passkey FICTÍCIA de teste. Roda pelo rodar.sh (D4_DB = d4, d4v16 ou d4v16sem).
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { banco, ANA, pid, hex, linhaEntrega, linhaParecer, assinarPasskey, outraChave, CHAVE_TESTE, pAcesso, pCiencia, corpoAcesso } from "./apoio/banco.mjs";
import { conferirMotor, consumirMotor, conferirContinuacao, vincularMotor, limitesDoCorpo, foraDoLimite, quemParaAutorizaIA, MAX_CONTINUACOES } from "../motor/guarda-motor.ts";
import { rotaEstudioJoana } from "../rota/estudio-joana.ts";
import { criarConferenciaCadastro } from "../rota/conferir-cadastro.ts";
import { deMensagemD6, criarCanalJoanaD4, hashDosBytes } from "../adaptador/canal-joana-d4.mjs";

const b = banco();
const sha = (x) => createHash("sha256").update(x).digest("hex");
const reg = (o = {}) => b.rpc("registrar", { pedido_id: pid(), projeto: "teste", solicitante: ANA, solicitante_nome: "Ana Fictícia", texto: "Pedido fictício da segurança final " + hex(8), ...o });
const conv = (r, leitor) => b.rpc("conversa", { protocolo: r.protocolo, ...(leitor ? { leitor } : { solicitante: ANA }) });
const tenta = (sql) => { try { b.run(sql, false); return "ok"; } catch (e) { return String(e.stderr || e.message); } };
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
const corpoMotor = (prot, texto, { usos = 1, horas = 1, em = new Date().toISOString(), projeto = "teste" } = {}) =>
  `ESTUDIO-MOTOR-AUTORIZA/2 ${prot} ${projeto} ${sha(String(texto).trim())} ${usos} ${horas} ${em}`;
/** autoriza (passkey de teste), confere e consome pelo banco descartável, como o estudio-motor faria */
async function gastar(r, texto, o = {}) {
  const c = await conferirMotor({ projeto: "teste", texto, protocolo: r.protocolo, ...o }, b.bancoMotor, CHAVE_TESTE);
  if (!c.ok) return c;
  return { c, v: await consumirMotor(c, b.bancoMotor) };
}

// ---------------------------------------------------------------- N-2
test("Q01 [N-2 · sonda D3] UPDATE não reabre autorização gasta: o banco recusa; e mesmo o DONO desligando a proteção, a guarda conta pelo corpo assinado", async () => {
  const r = reg(), texto = "trabalho pago fictício " + hex(6);
  const a = b.autorizarMotor(r.protocolo, "teste", texto, { usos: 1, horas: 1 }); assert.equal(a.status, 201);
  const g = await gastar(r, texto); assert.equal(g.v.ok, true); assert.equal(g.v.restante, 0);
  assert.equal((await conferirMotor({ projeto: "teste", texto, protocolo: r.protocolo }, b.bancoMotor, CHAVE_TESTE)).ok, false);
  // a sonda do D3, literal: zera usos, amplia para 3 e estende 1 ano → o banco recusa (gatilho; vale também para service_role)
  assert.match(tenta(`update estudio_joana.autorizacoes_motor set usos = 0, usos_max = 3, expira_em = now() + interval '365 days' where id = ${a.autorizacao}`), /não pode ser alterada|N-2/);
  assert.match(tenta(`delete from estudio_joana.usos_motor where autorizacao = ${a.autorizacao}`), /só de inserção/);
  assert.match(tenta(`delete from estudio_joana.autorizacoes_motor where id = ${a.autorizacao}`), /não se apaga/);
  // o dono do banco desliga os gatilhos e faz o mesmo UPDATE: a guarda ainda recusa (usos e validade vêm do CORPO ASSINADO; contagem só de inserção)
  b.run(`set session_replication_role = replica; update estudio_joana.autorizacoes_motor set usos = 0, usos_max = 3, expira_em = now() + interval '365 days' where id = ${a.autorizacao};
         delete from estudio_joana.usos_motor where autorizacao = ${a.autorizacao}`, false);              // e ainda apaga o registro do uso: os eventos motor_uso contam
  let gastos = 0;
  for (let i = 0; i < 3; i++) {
    const d = await conferirMotor({ projeto: "teste", texto, protocolo: r.protocolo }, b.bancoMotor, CHAVE_TESTE);
    if (d.ok && (await consumirMotor(d, b.bancoMotor)).ok) gastos++; else assert.match(d.erro || "", /usos assinados esgotados/);
  }
  assert.equal(gastos, 0, "N-2 resolvido: nenhum uso a mais sem assinatura nova");
});

test("Q02 [N-2] validade e usos lidos do corpo ASSINADO: vencido, hora no futuro, usos esgotados e corpo fora do formato são recusados", async () => {
  const PROT = "DEM-20261220-AAAAAAAA", texto = "relatório (fictício)";
  const lista = (corpo, usados = 0) => ({ autorizacoes: async () => ({ contrato: "estudio_joana/4", autorizacoes: [{ id: 1, corpo, assinatura: assinarPasskey(corpo), restante: 9, usados }] }),
    consumir: async () => ({ pode: true, usados: 1 }) });
  const conf = (bm) => conferirMotor({ projeto: "teste", texto, protocolo: PROT }, bm, CHAVE_TESTE);
  const velho = corpoMotor(PROT, texto, { horas: 1, em: new Date(Date.now() - 2 * 3600e3).toISOString() });
  assert.match((await conf(lista(velho))).erro, /vencida pela validade assinada/);                       // o banco diria "restante 9": não importa
  assert.match((await conf(lista(corpoMotor(PROT, texto, { em: new Date(Date.now() + 3600e3).toISOString() })))).erro, /futuro/);
  assert.match((await conf(lista(corpoMotor(PROT, texto, { usos: 2 }), 2))).erro, /esgotados \(2 de 2\)/);
  assert.match((await conf(lista(corpoMotor(PROT, texto), "1"))).erro, /contagem de usos ilegível/);
  assert.equal((await conf(lista(corpoMotor(PROT, texto, { usos: 2 }), 1))).ok, true);
  // consumir: o banco não pode devolver mais usos do que o assinado
  const c = await conf(lista(corpoMotor(PROT, texto, { usos: 1 })));
  assert.equal((await consumirMotor(c, { consumir: async () => ({ pode: true, usados: 2 }) })).status, 403);
  assert.equal((await consumirMotor(c, { consumir: async () => ({ pode: true }) })).status, 403);
  assert.equal((await consumirMotor(c, { consumir: async () => ({ pode: "sim", usados: 1 }) })).status, 403);   // só `pode: true` libera
  assert.equal(limitesDoCorpo(corpoMotor(PROT, texto) + " "), null);
  assert.equal(limitesDoCorpo(corpoMotor(PROT, texto, { usos: 4 })), null);
  assert.equal(limitesDoCorpo(corpoMotor(PROT, texto, { horas: 25 })), null);
  const l = limitesDoCorpo(corpoMotor(PROT, texto, { usos: 3, horas: 24 })); assert.equal(l.usos, 3); assert.equal(l.horas, 24);
  assert.equal(foraDoLimite(l, 0, l.vence - 1), null); assert.match(foraDoLimite(l, 0, l.vence), /vencida/);
});

test("Q03 [N-2] a autorização gravada tem de bater com o corpo assinado; só usos +1 e revogar uma vez", () => {
  const r = reg(), texto = "conferência de gravação " + hex(6);
  const a = b.autorizarMotor(r.protocolo, "teste", texto, { usos: 2, horas: 3 }); assert.equal(a.status, 201);
  const linha = (k) => b.run(`select ${k} from estudio_joana.autorizacoes_motor where id = ${a.autorizacao}`);
  assert.equal(linha("usos_max"), "2");
  assert.match(tenta(`update estudio_joana.autorizacoes_motor set usos = usos + 2 where id = ${a.autorizacao}`), /1 em 1/);
  assert.match(tenta(`update estudio_joana.autorizacoes_motor set corpo = corpo || 'x' where id = ${a.autorizacao}`), /não pode ser alterada/);
  assert.equal(tenta(`update estudio_joana.autorizacoes_motor set revogada_em = now() where id = ${a.autorizacao}`), "ok");
  assert.match(tenta(`update estudio_joana.autorizacoes_motor set revogada_em = null where id = ${a.autorizacao}`), /não se desfaz/);
  // inserção direta (service_role/SQL) com usos ou validade maiores que o corpo: recusada
  const em = new Date().toISOString(), corpo = corpoMotor(r.protocolo, texto + "2", { usos: 1, horas: 1, em });
  const ins = (usosMax, horas) => tenta(`insert into estudio_joana.autorizacoes_motor (protocolo, projeto, texto_sha256, usos_max, expira_em, por, corpo, assinatura)
    values ('${r.protocolo}', 'teste', '${sha(texto + "2")}', ${usosMax}, now() + interval '${horas} hours', 'renato.couto', '${corpo}', '{}'::jsonb)`);
  assert.match(ins(3, 1), /fora do corpo assinado/);
  assert.match(ins(1, 48), /fora do corpo assinado/);
  const c30 = corpoMotor(r.protocolo, texto + "3", { usos: 1, horas: 30, em });                      // validade assinada acima de 24 h
  assert.match(tenta(`insert into estudio_joana.autorizacoes_motor (protocolo, projeto, texto_sha256, usos_max, expira_em, por, corpo, assinatura)
    values ('${r.protocolo}', 'teste', '${sha(texto + "3")}', 1, now() + interval '29 hours', 'renato.couto', '${c30}', '{}'::jsonb)`), /fora do corpo assinado/);
});

test("Q04 [G-5 · D5] o mesmo `uso` reapresentado (resposta perdida, segundo toque) NÃO dispara outro trabalho pago: 409, sem gastar", async () => {
  const r = reg(), texto = "pedido com reenvio " + hex(6);
  b.autorizarMotor(r.protocolo, "teste", texto, { usos: 3 });
  const g = await gastar(r, texto, { uso: "tentativa-" + hex(12) }); assert.equal(g.v.ok, true);
  const de_novo = await gastar(r, texto, { uso: g.c.uso });
  assert.equal(de_novo.v.ok, false); assert.equal(de_novo.v.status, 409); assert.match(de_novo.v.erro, /não é repetido/);
  assert.equal(b.run(`select count(*) from estudio_joana.usos_motor u join estudio_joana.autorizacoes_motor a on a.id = u.autorizacao where a.protocolo = '${r.protocolo}'`), "1");
  assert.equal(b.rpc("pode_motor", { protocolo: r.protocolo }).restante, 2);                         // o reenvio não gastou
});

// ---------------------------------------------------------------- N-1
test("Q05 [N-1] 'continuar' só para pedido do Motor ligado a um uso consumido, com estado salvo, passkey e validade assinada; máx. 12", async () => {
  const r = reg(), texto = "trabalho longo (fictício) " + hex(6), PEDIDO = 900000 + Math.floor(Math.random() * 99999);
  const com = async () => true, sem = async () => false;
  const cont = (pedido, estado = com, bm = b.bancoMotor) => conferirContinuacao({ acao: "continuar", pedido }, bm, estado, CHAVE_TESTE);
  // a sonda do D3: pedidos 'aberto' sem uso (ids 1 e 2 no HML) — recusados
  assert.equal((await cont(1, sem)).status, 409);                                                          // sem estado salvo: "continuar" começaria trabalho novo
  assert.equal((await cont(PEDIDO)).status, 403);                                                          // sem uso ligado
  assert.equal((await cont("1 or 1=1")).status, 422); assert.equal((await cont(-3)).status, 422);
  assert.equal((await conferirContinuacao({ acao: "outra", pedido: 1 }, b.bancoMotor, com, CHAVE_TESTE)).status, 400);
  // fluxo real: autoriza → confere → consome → liga ao pedido do Motor
  b.autorizarMotor(r.protocolo, "teste", texto, { usos: 1 });
  const g = await gastar(r, texto); assert.equal(g.v.ok, true);
  assert.equal((await vincularMotor(g.v, PEDIDO, b.bancoMotor)).ok, true);
  assert.equal((await vincularMotor(g.v, PEDIDO, b.bancoMotor)).ok, true);                                // idempotente
  assert.equal((await vincularMotor(g.v, PEDIDO + 1, b.bancoMotor)).status, 409);                         // um uso, um pedido
  assert.equal((await vincularMotor({ uso: "nunca-consumido-1" }, PEDIDO, b.bancoMotor)).ok, false);
  assert.match(tenta(`update estudio_joana.vinculos_motor set pedido_motor = 1 where uso = '${g.v.uso}'`), /só de inserção/);
  for (let i = 1; i <= MAX_CONTINUACOES; i++) { const c = await cont(PEDIDO); assert.equal(c.ok, true, JSON.stringify(c)); }
  const passou = await cont(PEDIDO); assert.equal(passou.ok, false); assert.match(passou.erro, /12 continuações/);
  assert.equal(b.run(`select count(*) from estudio_joana.eventos where protocolo = '${r.protocolo}' and fonte like 'motor_continua:%'`), String(MAX_CONTINUACOES));
  // passkey e validade são conferidas de novo em cada continuação; banco antigo = recusa
  const fake = (corpo, assinatura) => ({ continuar: async () => ({ contrato: "estudio_joana/4", pode: true, uso: "u-12345678", continuacao: 1, autorizacao: { id: 1, corpo, assinatura } }) });
  const cv = corpoMotor(r.protocolo, texto), vencido = corpoMotor(r.protocolo, texto, { em: new Date(Date.now() - 2 * 3600e3).toISOString() });
  assert.equal((await cont(5, com, fake(cv, assinarPasskey(cv)))).ok, true);
  assert.match((await cont(5, com, fake(cv, assinarPasskey(cv, { chave: outraChave() })))).erro, /passkey não confere/);
  assert.match((await cont(5, com, fake(vencido, assinarPasskey(vencido)))).erro, /vencida/);
  assert.equal((await cont(5, com, { continuar: async () => ({ contrato: "estudio_joana/3", pode: true }) })).status, 503);
  const f13 = fake(cv, assinarPasskey(cv)); const c13 = f13.continuar; f13.continuar = async () => ({ ...(await c13()), continuacao: MAX_CONTINUACOES + 1 });
  assert.match((await cont(5, com, f13)).erro, /acima do limite/);                                          // a guarda não confia só no banco
  assert.equal((await cont(5, com, { continuar: async () => { throw new Error("fora"); } })).status, 503);
  assert.equal((await cont(5, async () => { throw new Error("storage fora"); })).status, 409);
  // revogada: continuação para na hora
  const r2 = reg(), t2 = "outro trabalho longo " + hex(6), P2 = PEDIDO + 7;
  b.autorizarMotor(r2.protocolo, "teste", t2, { usos: 1 });
  const g2 = await gastar(r2, t2); await vincularMotor(g2.v, P2, b.bancoMotor);
  assert.equal((await cont(P2)).ok, true);
  b.rpc("revogar_motor", { protocolo: r2.protocolo, humano: "renato.couto" });   // (revoga só as com uso restante; esta foi gasta → revoga direto)
  b.run(`update estudio_joana.autorizacoes_motor set revogada_em = now() where protocolo = '${r2.protocolo}' and revogada_em is null`, false);
  assert.match((await cont(P2)).erro, /revogada/);
});

// ---------------------------------------------------------------- V-1
test("Q06 [V-1 · sondas D3 V-a/V-b/V-c] 'aprovado' só com vínculo: revisor certo, a própria ordem, o commit da ÚLTIMA entrega e depois dela", () => {
  // V-a: auditar endereçada ao PRÓPRIO executor
  let r = reg(), t = b.criarTarefa(r.demanda, { protocolo: r.protocolo });
  let o1 = b.emitir(t.tarefa, "dev1-claude", "executar", "[finalidade: exec] executar (fictício)");
  b.fase(o1.codigo, "conclusao", "Entrega.\n" + linhaEntrega("a".repeat(40)));
  const o2 = b.emitir(t.tarefa, "dev1-claude", "auditar", "[finalidade: auditar] autoauditoria (fictício)");
  b.fase(o2.codigo, "conclusao", linhaParecer("APROVADO", o2.codigo, "a".repeat(40)));
  let c = conv(r); assert.equal(c.situacao, "em_revisao"); assert.ok(!c.eventos.some((e) => e.tipo === "aprovado"));
  assert.ok(!JSON.stringify(c.eventos).includes("vinculo_recusado"));                                   // o motivo NÃO vai ao solicitante
  assert.match(conv(r, "joana").eventos.at(-1).vinculo_recusado, /não é do revisor|próprio executor/);  // a Joana vê o motivo
  // V-b: commit DIFERENTE do entregue e OUTRA ordem
  r = reg(); t = b.criarTarefa(r.demanda, { protocolo: r.protocolo });
  o1 = b.emitir(t.tarefa, "dev1-claude", "executar", "[finalidade: exec] executar (fictício)");
  b.fase(o1.codigo, "conclusao", "Entrega.\n" + linhaEntrega("a".repeat(40)));
  const o3 = b.emitir(t.tarefa, "desenvolvedor-3", "auditar", "[finalidade: auditar] auditar (fictício)");
  b.fase(o3.codigo, "conclusao", linhaParecer("APROVADO", "ORD-20200101-ZZZZZZZZ", "f".repeat(40)), "d3-hml");
  c = conv(r); assert.equal(c.situacao, "em_revisao"); assert.notEqual(c.eventos.at(-1).commit, "f".repeat(40));
  assert.match(conv(r, "joana").eventos.at(-1).vinculo_recusado, /outra ordem/);
  const o3b = b.emitir(t.tarefa, "desenvolvedor-3", "auditar", "[finalidade: auditar-b] auditar (fictício)");
  b.fase(o3b.codigo, "conclusao", linhaParecer("CORRIGIR", o3b.codigo, "f".repeat(40)), "d3-hml");   // a própria ordem, mas commit nunca entregue
  assert.equal(conv(r).situacao, "em_revisao"); assert.match(conv(r, "joana").eventos.at(-1).vinculo_recusado, /última entrega/);
  // commit de uma entrega ANTERIOR (já substituída) também não vale
  const o4 = b.emitir(t.tarefa, "dev1-claude", "executar", "[finalidade: exec2] corrigir (fictício)");
  b.fase(o4.codigo, "conclusao", linhaEntrega("b".repeat(40)));
  const o5 = b.emitir(t.tarefa, "desenvolvedor-3", "auditar", "[finalidade: auditar2] auditar (fictício)");
  b.fase(o5.codigo, "conclusao", linhaParecer("APROVADO", o5.codigo, "a".repeat(40)), "d3-hml");
  assert.equal(conv(r).situacao, "em_revisao");
  const o6 = b.emitir(t.tarefa, "desenvolvedor-3", "auditar", "[finalidade: auditar3] auditar (fictício)");
  b.fase(o6.codigo, "conclusao", linhaParecer("APROVADO", o6.codigo, "b".repeat(40)), "d3-hml");
  c = conv(r); assert.equal(c.situacao, "aprovado"); assert.equal(c.eventos.at(-1).commit, "b".repeat(40));   // ligado: vale
  // ordem endereçada a TERCEIRO (nem D3 nem o revisor da tarefa) e tarefa cujo executor é o próprio auditor: a Central não deixa montar
  // isso pelo fluxo (R-PTS-02); simulado no banco descartável pelo dono (replica) para provar que a regra do D4 não depende disso
  const ligado = (ajuste) => {
    const rr = reg(), tt = b.criarTarefa(rr.demanda, { protocolo: rr.protocolo });
    const ex = b.emitir(tt.tarefa, "dev1-claude", "executar", "[finalidade: exec] executar (fictício)");
    b.fase(ex.codigo, "conclusao", linhaEntrega("c".repeat(40)));
    const au = b.emitir(tt.tarefa, "desenvolvedor-3", "auditar", "[finalidade: aud] auditar (fictício)");
    b.fase(au.codigo, "conclusao", linhaParecer("APROVADO", au.codigo, "c".repeat(40)), "d3-hml");
    b.run(`set session_replication_role = replica; ${ajuste(tt.tarefa, au.codigo)}`, false);
    return rr;
  };
  let rx = ligado((tarefa, cod) => `update pts_hml.ordens set para = 'desenvolvedor-2' where codigo = '${cod}' or ordem_id = '${cod}'`);
  assert.equal(conv(rx).situacao, "em_revisao"); assert.match(conv(rx, "joana").eventos.at(-1).vinculo_recusado, /não é do revisor/);
  rx = ligado((tarefa) => `update pts_hml.tarefas set executor = 'desenvolvedor-3' where id = '${tarefa}'`);
  assert.equal(conv(rx).situacao, "em_revisao"); assert.match(conv(rx, "joana").eventos.at(-1).vinculo_recusado, /próprio executor/);
  rx = ligado(() => "select 1");
  assert.equal(conv(rx).situacao, "aprovado");                                                             // sem ajuste: ligado, vale
  // V-c: 'aprovado' ANTES de qualquer entrega
  r = reg(); t = b.criarTarefa(r.demanda, { protocolo: r.protocolo });
  const o7 = b.emitir(t.tarefa, "desenvolvedor-3", "auditar", "[finalidade: auditar] auditar (fictício)");
  b.fase(o7.codigo, "conclusao", linhaParecer("APROVADO", o7.codigo, "e".repeat(40)), "d3-hml");
  assert.equal(conv(r).situacao, "em_revisao"); assert.match(conv(r, "joana").eventos.at(-1).vinculo_recusado, /antes de qualquer entrega/);
});

// ---------------------------------------------------------------- B-1
test("Q07 [B-1] cadastro e ciência só com a passkey: texto 'renato.couto' não basta; reapresentação = 409; hora fora = 422", () => {
  const EVA = "00000000-0000-4000-a000-00000000e0a7";
  b.run(`insert into auth.users (id, email) values ('${EVA}', 'eva.ficticia@exemplo.invalid') on conflict (id) do nothing`, false);
  const sem = b.rpc("autorizar_acesso", { humano: "renato.couto", projeto: "teste", pessoa: EVA, papel: "dono" });
  assert.equal(sem.status, 403); assert.match(sem.erro, /passkey/);
  const p = pAcesso("teste", EVA, "leitura");
  assert.equal(b.rpc("autorizar_acesso", { ...p, papel: "dono" }).status, 403);                         // corpo assinado é de 'leitura'
  assert.equal(b.rpc("autorizar_acesso", { ...p, assinatura: assinarPasskey("outro corpo") }).status, 403);   // assinatura de outro corpo
  assert.equal(b.rpc("autorizar_acesso", pAcesso("teste", EVA, "leitura", { em: new Date(Date.now() - 20 * 60e3).toISOString() })).status, 422);
  assert.equal(b.rpc("autorizar_acesso", p).status, 201);
  assert.equal(b.rpc("autorizar_acesso", p).status, 409);                                               // a mesma assinatura não serve 2 vezes
  assert.equal(b.rpc("meus_pedidos", { solicitante: EVA }).status, 200);
  assert.match(b.rpc("pode_enviar", { projeto: "teste", solicitante: EVA }).erro, /papel leitura/);
  b.run(`update estudio_joana.acessos set assinatura = '{"credencial":"x"}'::jsonb where pessoa = '${EVA}'`, false);   // assinatura trocada por fora
  assert.match(b.rpc("pode_enviar", { projeto: "teste", solicitante: EVA }).erro, /cadastro ausente/);
  b.run(`update estudio_joana.acessos set assinatura = '${JSON.stringify(p.assinatura)}'::jsonb where pessoa = '${EVA}'`, false);
  // linha gravada por fora (SQL), sem corpo/assinatura ligados: o banco não a reconhece
  b.run(`update estudio_joana.acessos set papel = 'dono' where pessoa = '${EVA}'`, false);                // o corpo assinado diz 'leitura'
  assert.equal(b.rpc("registrar", { pedido_id: pid(), projeto: "teste", solicitante: EVA, solicitante_nome: "Eva", texto: "pedido com papel forjado" }).status, 403);
  b.run(`update estudio_joana.acessos set papel = 'leitura' where pessoa = '${EVA}'`, false);
  // ciência
  assert.equal(b.rpc("revogar_ciencia", { humano: "renato.couto", projeto: "teste" }).revogadas, 1);
  try {
    assert.equal(b.rpc("registrar_ciencia", { humano: "renato.couto", projeto: "teste" }).status, 403);
    const pc = pCiencia("teste"); assert.equal(b.rpc("registrar_ciencia", { ...pc, humano: "joana" }).status, 403);
  } finally { assert.equal(b.rpc("registrar_ciencia", pCiencia("teste")).status, 201); }
  assert.equal(b.rpc("revogar_acesso", { humano: "renato.couto", projeto: "teste", pessoa: EVA }).revogados, 1);   // revogar não exige passkey (só reduz)
});

test("Q08 [B-1] a rota confere o ECDSA de TODAS as linhas de cadastro da pessoa com a chave fixada; linha forjada suspende o acesso", async () => {
  const FABIO = "00000000-0000-4000-a000-00000000f0b8";
  b.run(`insert into auth.users (id, email) values ('${FABIO}', 'fabio.ficticio@exemplo.invalid') on conflict (id) do nothing`, false);
  const cad = criarConferenciaCadastro(b.rpcAsync, CHAVE_TESTE);
  const rota = (quem, c = cad) => rotaEstudioJoana("GET", "/estudio/v1/pedidos?projeto=teste", null, { id: quem, nome: "x" }, b.rpcAsync, undefined, c);
  assert.equal((await rota(ANA)).status, 200);                                                         // cadastro fictício assinado
  const semCad = await rota(ANA, null); assert.equal(semCad.status, 503); assert.match(semCad.corpo.erro, /indisponível nesta instalação/);                                              // sem a conferência injetada = falha fechada
  // quem tem service_role chama autorizar_acesso com uma assinatura de OUTRA chave (o banco não tem ECDSA e aceita a forma)
  assert.equal(b.rpc("autorizar_acesso", pAcesso("teste", FABIO, "dono", { assinar: (c) => assinarPasskey(c, { chave: outraChave() }) })).status, 201);
  const r = await rota(FABIO); assert.equal(r.status, 403); assert.match(r.corpo.erro, /passkey/);
  // corpo de OUTRA pessoa copiado na linha: recusado pela forma
  b.run(`update estudio_joana.acessos set corpo = '${corpoAcesso("teste", ANA, "dono", new Date().toISOString())}' where pessoa = '${FABIO}'`, false);
  assert.equal((await rota(FABIO)).status, 403);
  // a linha VÁLIDA da Ana (corpo + assinatura certos) copiada para o Fábio: a passkey confere, mas o corpo é de outra pessoa
  b.run(`update estudio_joana.acessos f set corpo = a.corpo, assinatura = a.assinatura from estudio_joana.acessos a
         where f.pessoa = '${FABIO}' and a.pessoa = '${ANA}' and a.projeto = 'teste' and f.projeto = 'teste'`, false);
  const copia = await rota(FABIO); assert.equal(copia.status, 403); assert.match(copia.corpo.erro, /sem corpo assinado válido/);
  assert.equal((await rota(ANA, criarConferenciaCadastro(async () => ({ status: 200, contrato: "estudio_joana/3", acessos: [] }), CHAVE_TESTE))).status, 503);
  assert.equal((await rota(ANA, criarConferenciaCadastro(b.rpcAsync))).status, 403);                  // chave fixada do Renato ≠ chave de teste
  b.rpc("revogar_acesso", { humano: "renato.couto", projeto: "teste", pessoa: FABIO });
});

// ---------------------------------------------------------------- G-3 / G-10 (adaptador do D4) e AUTORIZA-IA/1
test("Q09 [G-3 · sonda D5 J-06] a mensagem do D6 no formato entregue à SOL vira imagem + áudio; ilegível = 422, nunca descarte em silêncio", () => {
  const img = "data:image/png;base64," + PNG.toString("base64"), voz = "data:audio/webm;base64,GkXfo0AAAA";
  const doD6 = { revisao: "REV-0001", mensagem: "M-1", autor: "Usuário A", texto: "ajuste", imagem: img, hash_marcada: "sha256:" + "a".repeat(64), versao: "V-1", rotulo: "proposta", audio: voz, duracao: 2 };
  const x = deMensagemD6(doD6, null);
  assert.equal(x.anexos.length, 2); assert.deepEqual(x.anexos.map((a) => a.origem), ["imagem_marcada", "audio"]);
  assert.equal(x.anexos[1].duracao_s, 2); assert.equal(x.texto, "ajuste");
  for (const ruim of [{ ...doD6, imagem: "ref:IMG-1" }, { ...doD6, audio: "ref:AUD-1" }, { ...doD6, imagem: 42 }, { mensagem: "M-2", audio: { duracao: 2 } }])
    assert.throws(() => deMensagemD6(ruim, null), (e) => e.codigo === 422);
  // formato antigo do D4 com o pacote do canal SEM imagens (ref:) continua 422 (não some)
  assert.throws(() => deMensagemD6({ id: "M-1", envio: "E-1" }, { envios: [{ id: "E-1", imagem: "ref:E-1" }] }), (e) => e.codigo === 422);
});

test("Q10 [G-10 + INT-1 v5] hash do D6 = SHA-256 dos BYTES, conferido no aparelho; o do texto do data URL não vale mais; campos internos não vão ao servidor", async () => {
  const img = "data:image/png;base64," + PNG.toString("base64");
  assert.equal(await hashDosBytes(PNG.toString("base64")), sha(PNG));
  const enviados = [];
  const cliente = (servidorSha) => ({
    meusPedidos: async () => ({ ok: true, pedidos: [] }),
    enviarAnexo: async (a) => (enviados.push(a), { ok: true, anexo: { sha256: servidorSha ?? sha(Buffer.from(a.dados, "base64")), nome: a.nome, tipo: a.tipo, tamanho: 1 } }),
    registrar: async () => ({ ok: true, protocolo: "DEM-20261220-BBBBBBBB" }), enviarPedido: async () => ({ ok: true, protocolo: "DEM-20261220-BBBBBBBB" }),
    enviarMensagem: async () => ({ ok: true }) });
  const mem = new Map(), guarda = { ler: (k) => mem.get(k) ?? null, pôr: (k, v) => mem.set(k, v) };
  const msg = (hm) => ({ projeto: "teste", pessoa: ANA, chave: "chave-" + hex(12), texto: "pedido com imagem marcada do D6",
    d6: { mensagem: { mensagem: "M-1", texto: "veja", imagem: img, hash_marcada: hm, versao: "V-1" } } });
  // hash do D6 não confere com a imagem: 409 antes de subir qualquer coisa
  await assert.rejects(criarCanalJoanaD4({ cliente: cliente(), guarda }).enviar(msg("sha256:" + "a".repeat(64))), (e) => e.codigo === 409);
  assert.equal(enviados.length, 0);
  // INT-1 (v5): o critério antigo (SHA-256 do TEXTO do data URL) não confere com os bytes = 409, nada sobe
  await assert.rejects(criarCanalJoanaD4({ cliente: cliente(), guarda }).enviar(msg("sha256:" + sha(img))), (e) => e.codigo === 409);
  assert.equal(enviados.length, 0);
  // servidor grava outro SHA-256: 409, mensagem não enviada
  await assert.rejects(criarCanalJoanaD4({ cliente: cliente("0".repeat(64)), guarda }).enviar(msg("sha256:" + sha(PNG))), (e) => e.codigo === 409);
  // certo (o hash do D6 é o dos bytes): sobe e nenhum campo interno vai ao servidor
  enviados.length = 0;
  const ok = criarCanalJoanaD4({ cliente: cliente(), guarda });
  try { await ok.enviar(msg("sha256:" + sha(PNG))); } catch (e) { assert.ok(e.codigo !== 409, e.message); }   // depois do anexo, o resto é do cliente falso
  assert.equal(enviados.length, 1); assert.ok(!Object.keys(enviados[0]).some((k) => k.startsWith("_")));
});

test("Q11 [AUTORIZA-IA/1] reconhecida e RECUSADA no Motor até ser habilitada; quando vier, é exigência A MAIS (dimensões prontas)", async () => {
  const PROT = "DEM-20261220-CCCCCCCC", texto = "trabalho (fictício)";
  const ia = JSON.stringify({ formato: "AUTORIZA-IA/1", id: "AUT-20261220-ABCD", emissor: "renato", funcionarios: ["ana"], projetos: ["teste"], modelos: ["claude"], teto_brl: 10, finalidade: "teste fictício" });
  const bm = { autorizacoes: async () => ({ contrato: "estudio_joana/4", autorizacoes: [{ id: 3, corpo: ia, assinatura: assinarPasskey(ia), restante: 1, usados: 0 }] }) };
  const v = await conferirMotor({ projeto: "teste", texto, protocolo: PROT }, bm, CHAVE_TESTE);
  assert.equal(v.ok, false); assert.match(v.erro, /AUTORIZA-IA\/1 ainda não habilitada/);
  const corpo = corpoMotor(PROT, texto);
  const c = await conferirMotor({ projeto: "teste", texto, protocolo: PROT }, { autorizacoes: async () => ({ contrato: "estudio_joana/4", autorizacoes: [{ id: 4, corpo, assinatura: assinarPasskey(corpo), restante: 1, usados: 0 }] }) }, CHAVE_TESTE);
  assert.deepEqual(quemParaAutorizaIA(c, { funcionario: "ana", ia: "claude-opus-5-5" }), { funcionario: "ana", projeto: "teste", ia: "claude-opus-5-5", demanda: PROT, autorizacao_motor: 4 });
});

test("Q12 [B-1 · tela de assinatura] corpos da tela = corpos do banco, da guarda e da rota; a linha SQL assinada é aceita; pinos = custódia", async () => {
  const T = await import("../assinatura/corpos.mjs");
  const { readFileSync } = await import("node:fs");
  const GIANE = "00000000-0000-4000-a000-00000000a9e1", em = new Date().toISOString();
  b.run(`insert into auth.users (id, email) values ('${GIANE}', 'giane.ficticia@exemplo.invalid') on conflict (id) do nothing`, false);
  assert.equal(T.corpoAcesso({ projeto: "teste", pessoa: GIANE, papel: "leitura", em }), corpoAcesso("teste", GIANE, "leitura", em));
  assert.throws(() => T.corpoAcesso({ projeto: "teste", pessoa: "x", papel: "leitura", em }), /uuid/);
  await assert.rejects(T.corpoMotor({ protocolo: "DEM-20261220-AAAAAAAA", projeto: "sol", texto: "x" }), /SOL/);
  await assert.rejects(T.corpoMotor({ protocolo: "DEM-20261220-AAAAAAAA", projeto: "teste", texto: "x", usos: 4 }), /usos/);
  // a resposta do navegador (ArrayBuffers) vira a MESMA forma que o banco confere
  const corpo = T.corpoAcesso({ projeto: "teste", pessoa: GIANE, papel: "leitura", em }), a = assinarPasskey(corpo);
  const buf = (s) => Uint8Array.from(Buffer.from(s, "base64url")).buffer;
  const cred = { rawId: buf(a.credencial), response: { authenticatorData: buf(a.autenticador), clientDataJSON: buf(a.cliente), signature: buf(a.assinatura) } };
  const da = T.deAssercao(cred);
  for (const k of ["autenticador", "cliente", "assinatura"]) assert.equal(da[k], a[k], k);
  const { op, p } = T.parametros("acesso", { projeto: "teste", pessoa: GIANE, papel: "leitura" }, corpo, { ...da, credencial: a.credencial });   // (a credencial de TESTE não é base64url canônica)
  assert.equal(JSON.parse(b.run(T.sqlPronto(op, p))).status, 201);                                       // a linha que a tela devolve, colada como está
  assert.equal((await criarConferenciaCadastro(b.rpcAsync, CHAVE_TESTE)(GIANE)), null);                 // e a rota confere a passkey
  // Motor: o corpo da tela é o que a guarda lê
  const r = reg(), texto = "  relatório pela tela (fictício)\n", cm = await T.corpoMotor({ protocolo: r.protocolo, projeto: "teste", texto, usos: 2, horas: 3 });
  const pm = T.parametros("motor", { protocolo: r.protocolo, texto, usos: 2, horas: 3 }, cm, assinarPasskey(cm));
  assert.equal(JSON.parse(b.run(T.sqlPronto(pm.op, pm.p))).status, 201);
  const l = limitesDoCorpo(cm); assert.equal(l.usos, 2); assert.equal(l.horas, 3);
  assert.equal((await conferirMotor({ projeto: "teste", texto, protocolo: r.protocolo }, b.bancoMotor, CHAVE_TESTE)).ok, true);
  b.rpc("revogar_acesso", { humano: "renato.couto", projeto: "teste", pessoa: GIANE });
  // pinos da tela = arquivos da custódia (núcleo aqui; a passkey fixada vem da main 96b1317, conferida por conferir-pacote.sh)
  const tela = readFileSync(new URL("../assinatura/assinar-estudio.mjs", import.meta.url), "utf8");
  assert.ok(tela.includes(`nucleo_sha256: "${sha(readFileSync(new URL("../../custodia/ordens-core.mjs", import.meta.url)))}"`));
  assert.ok(!/fetch\([^)]*(supabase|estudio_joana|http)/.test(tela.replace(/\/\/.*$/gm, "")));         // a tela não envia nada
});
