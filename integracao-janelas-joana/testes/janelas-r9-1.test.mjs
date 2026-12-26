// D1 · JR: NA-13 e NA-14 do D4 na Joana nativa r9.1 e o que a r9/r9.1 acrescentou (TSK-20261217-G1EB1T). Roda dentro da bancada do D4 (montada por preparar.sh), com NATIVA_V=r9-1.
// Diferenças em relação à r5, todas para o lado seguro: desde a r7 a leitura da mensagem do titular é gravada ANTES do comando de janela (contrato r6/r7),
// então "Não abra a janela do D1" com pedido parado também suspende o pedido até "prossiga"; e a suspensão exige a mensagem que suspendeu (suspensa_msg).
import { test } from "node:test"; import assert from "node:assert/strict"; import * as H from "./apoio.mjs"; const { D1 } = H, eq = assert.deepEqual, P = H.L.PEDIDO, CH = () => H.modelo(H.CHAMA, H.OK);
const susp = (b) => H.sql(b, "select count(*) from joana_memoria.intencoes where suspensa_em is not null"), fogo = (b) => Number(H.sql(b, "select count(*) from pts_hml.acionamentos_central"));
const giro = async (b, n = 4) => { for (let i = 0; i < n; i++) { H.passar(b, 3); await H.rodada(b); await H.A.ciclo(b); if (H.sql(b, "select pts_hml.jd_chamar_nativa()") === "chamada") await H.J.rodadaNativa({ rpc: b.rpc, segredo: "segredo-de-teste", encaminhador: H.dep(b, H.modelo("x")).encaminhar }); } };
const preso = async (b) => { H.usar(b, D1, 1, { min: 1 }); const p = H.pedido(b); assert.match((await H.dizer(b, p, P, CH())).resposta, /emitida|NENHUMA/); return p; };
test("JR-13 (NA-13 do D4): suspensão entre soltar a ordem e o disparo ainda vale; a rodada não passa por cima de uma suspensão em gravação", async () => { const b = await H.banco(); b.run(`set session_replication_role = replica; update pts_hml.canais set ativo = true where agente = '${D1}'`);
  const p = await preso(b), x = (await H.A.emitir(b, { para: D1, tipo: "executar", tarefa: H.A.TSK, texto: "[finalidade: desenvolvimento] faça", validade: 1200 })).codigo;
  const liga = (s) => b.run(`set session_replication_role = replica; update joana_memoria.intencoes set estado = 'emitida', ordem_id = '${x}', reserva = null, reserva_ate = null, suspensa_em = ${s}, suspensa_msg = ${s === "null" ? "null" : "seq + 1"}`), n = fogo(b);
  liga("null"); H.passar(b, 14); await H.rodada(b); eq(H.sql(b, `select reacionar from pts_hml.ordens where ordem_id = '${x}'`), "t");
  liga("now()"); const av = await b.jan("avaliar", { id: Number(H.sql(b, `select id from pts_hml.ordens where ordem_id = '${x}'`)) }); eq(av.pode, false); assert.match(JSON.stringify(av), /titular suspendeu/);
  await H.A.ciclo(b); const d = H.eventos(b, "despachada"); await giro(b, 5); eq([fogo(b), H.A.est(b, x), H.eventos(b, "despachada")], [n, "pendente", d]);
  assert.throws(() => b.run(`insert into pts_hml.acionamentos_central (ordem, agente) select id, '${D1}' from pts_hml.ordens where ordem_id = '${x}'`), /suspensa/); liga("null"); await giro(b, 6); eq(fogo(b), n + 1); void p;
});
test("JR-14 (NA-14 do D4): \"Não abra a janela do D1\" não altera janela; com pedido parado, também o SUSPENDE (veto prevalece) e só \"prossiga\" o solta; o não sobre o envio suspende", async () => {
  const b = await H.banco(), p = H.pedido(b); assert.match((await H.dizer(b, p, "Não abra a janela do D1")).resposta, /nenhuma janela foi alterada/); eq(susp(b), "0");
  const c = await H.banco(), q = await preso(c), n = fogo(c); const r = await H.dizer(c, q, "Não abra a janela do D1"); assert.match(r.resposta, /seguem automáticas/); assert.match(r.resposta, /suspensa/); eq(susp(c), "1");
  await giro(c, 6); eq(fogo(c), n, "suspenso: nem a rodada nem a chamada da nativa soltam");
  await H.dizer(c, q, "Prossiga com o pedido", CH()); eq(susp(c), "0");
  const e = await H.banco(), s = await preso(e); await H.dizer(e, s, "Não encaminhe esse pedido ainda e não abra a janela do D1"); eq(susp(e), "1");
});
const cfg = (b, k) => H.sql(b, `select coalesce(valor #>> '{}', 'nulo') from joana_memoria.config where chave = '${k}'`), ordens = (b, p) => H.L.conta(b, p).ord;
test("JR-15 r9 I-1/I-2: pedido condicionado não abre janela nem emite; \"sim\" e terceiro não citado não bastam; condição cumprida abre a janela e aciona uma vez", async () => {
  const b = await H.banco(), p = H.pedido(b); let r = await H.dizer(b, p, P + " Precisa da aprovação do Bruno.", CH()); assert.match(r.resposta, /Essa condição já foi cumprida ou dispensada\?/); eq([H.abertas(b), ordens(b, p)], [[], 0]);
  for (const t of ["sim", "A Maria aprovou, encaminhe ao D1"]) { r = await H.dizer(b, p, t, CH()); eq([H.abertas(b), ordens(b, p)], [[], 0], t + ": " + r.resposta); }
  const c = await H.banco(), q = H.pedido(c); await H.dizer(c, q, P + " Precisa da aprovação do Bruno.", CH()); r = await H.dizer(c, q, "O Bruno aprovou, encaminhe ao D1", CH()); assert.match(r.resposta, /D1 acionado/); eq([H.abertas(c).length, H.L.conta(c, q).ord, H.L.conta(c, q).fire], [1, 1, 1]); });
test("JR-16 comando de janela com a condição pendente: mexe só na janela; a condição continua valendo e nada é emitido", async () => {
  const b = await H.banco(), p = H.pedido(b); await H.dizer(b, p, P + " Precisa da aprovação do Bruno.", CH()); const r = await H.dizer(b, p, "Abra a janela do D1", CH()); assert.match(r.resposta, /janela do D1 aberta/); eq(ordens(b, p), 0); await H.dizer(b, p, "sim", CH()); eq(ordens(b, p), 0); await giro(b, 4); eq([ordens(b, p), fogo(b)], [0, 0]); });
test("JR-17 r9.1 C-9: login_mcp segue vazio do começo ao fim; o vínculo é só encaminhar_login, e sem ele nada é emitido mesmo com a janela", async () => {
  const b = await H.banco(), p = H.pedido(b); eq(cfg(b, "login_mcp"), "nulo"); assert.notEqual(cfg(b, "encaminhar_login"), "nulo"); assert.match((await H.dizer(b, p, P, CH())).resposta, /D1 acionado/); await H.dizer(b, p, "Encerre a janela do D1"); eq(cfg(b, "login_mcp"), "nulo");
  const c = await H.banco(), q = H.pedido(c); c.run("update joana_memoria.config set valor = 'null' where chave = 'encaminhar_login'"); const r = await H.dizer(c, q, P, CH()); eq([ordens(c, q), fogo(c), cfg(c, "login_mcp")], [0, 0, "nulo"], r.resposta); assert.doesNotMatch(r.resposta, /D1 acionado/); });
test("JR-18 versão própria: a função com o encaixe se identifica com o sufixo jj2, um só, e diferente da r9.1 sem ele", async () => {
  const F = process.env.FUNCAO, com = [(await import(F + "atender.mjs")).VERSAO, (await import(F + "nucleo.mjs")).VERSAO], S = process.env.A183.replace("testes/apoio183.mjs", "funcao/"), sem = [(await import(S + "atender.mjs")).VERSAO, (await import(S + "nucleo.mjs")).VERSAO];
  eq(com, ["JOANA-INTEGRAL/1.8.3-r9.1-jj2-TST", "JOANA-INTEGRAL/1.8.3-r9.1-jj2"]); eq(sem.some((v) => /jj/.test(v)), false); });
test("JR-19 completa o EN-13 com a peça ligada: implantar e contratar seguem recusados como ato exclusivo; \"Pode abrir uma janela para o D1?\" só abre a janela já delegada, sem tarefa nem ordem", async () => {
  const b = await H.banco(), p = H.pedido(b); for (const t of ["Implante a v1.8.2 em produção", "Contrate o plano maior"]) { const r = await H.dizer(b, p, t, CH()); assert.match(r.resposta, /ato exclusivo do titular/); eq([H.abertas(b), H.L.conta(b, p).tsk, ordens(b, p)], [[], 0, 0], t); }
  await H.dizer(b, p, "Pode abrir uma janela para o D1?", CH()); eq([H.abertas(b).length, H.L.conta(b, p).tsk, ordens(b, p), fogo(b)], [1, 0, 0, 0]); });
