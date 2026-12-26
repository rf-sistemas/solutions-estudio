// D1 · JR: NA-13 e NA-14 do D4 na Joana nativa r7 (TSK-20261217-G1EB1T). Roda dentro da bancada do D4 (montada por preparar.sh), com NATIVA_V=r7.
// Diferenças em relação à r5, todas para o lado seguro: na r7 a leitura da mensagem do titular é gravada ANTES do comando de janela (contrato r6/r7),
// então "Não abra a janela do D1" com pedido parado também suspende o pedido até "prossiga"; e a suspensão exige a mensagem que suspendeu (suspensa_msg).
import { test } from "node:test"; import assert from "node:assert/strict"; import * as H from "./apoio.mjs"; const { D1 } = H, eq = assert.deepEqual, P = H.L.PEDIDO, CH = () => H.modelo(H.CHAMA, H.OK);
const susp = (b) => H.sql(b, "select count(*) from joana_memoria.intencoes where suspensa_em is not null"), fogo = (b) => Number(H.sql(b, "select count(*) from pts_hml.acionamentos_central"));
const giro = async (b, n = 4) => { for (let i = 0; i < n; i++) { H.passar(b, 3); await H.rodada(b); await H.A.ciclo(b); if (H.sql(b, "select pts_hml.jd_chamar_nativa()") === "chamada") await H.J.rodadaNativa({ rpc: b.rpc, segredo: "segredo-de-teste", encaminhador: H.dep(b, H.modelo("x")).encaminhar }); } };
const preso = async (b) => { H.usar(b, D1, 1, { min: 1 }); const p = H.pedido(b); assert.match((await H.dizer(b, p, P, CH())).resposta, /emitida|NENHUMA/); return p; };
test("JR-13 r7 (NA-13 do D4): suspensão entre soltar a ordem e o disparo ainda vale; a rodada não passa por cima de uma suspensão em gravação", async () => { const b = await H.banco(); b.run(`set session_replication_role = replica; update pts_hml.canais set ativo = true where agente = '${D1}'`);
  const p = await preso(b), x = (await H.A.emitir(b, { para: D1, tipo: "executar", tarefa: H.A.TSK, texto: "[finalidade: desenvolvimento] faça", validade: 1200 })).codigo;
  const liga = (s) => b.run(`set session_replication_role = replica; update joana_memoria.intencoes set estado = 'emitida', ordem_id = '${x}', reserva = null, reserva_ate = null, suspensa_em = ${s}, suspensa_msg = ${s === "null" ? "null" : "seq + 1"}`), n = fogo(b);
  liga("null"); H.passar(b, 14); await H.rodada(b); eq(H.sql(b, `select reacionar from pts_hml.ordens where ordem_id = '${x}'`), "t");
  liga("now()"); const av = await b.jan("avaliar", { id: Number(H.sql(b, `select id from pts_hml.ordens where ordem_id = '${x}'`)) }); eq(av.pode, false); assert.match(JSON.stringify(av), /titular suspendeu/);
  await H.A.ciclo(b); const d = H.eventos(b, "despachada"); await giro(b, 5); eq([fogo(b), H.A.est(b, x), H.eventos(b, "despachada")], [n, "pendente", d]);
  assert.throws(() => b.run(`insert into pts_hml.acionamentos_central (ordem, agente) select id, '${D1}' from pts_hml.ordens where ordem_id = '${x}'`), /suspensa/); liga("null"); await giro(b, 6); eq(fogo(b), n + 1); void p;
});
test("JR-14 r7 (NA-14 do D4): \"Não abra a janela do D1\" não altera janela; com pedido parado, na r7 também o SUSPENDE (veto prevalece) e só \"prossiga\" o solta; o não sobre o envio suspende", async () => {
  const b = await H.banco(), p = H.pedido(b); assert.match((await H.dizer(b, p, "Não abra a janela do D1")).resposta, /nenhuma janela foi alterada/); eq(susp(b), "0");
  const c = await H.banco(), q = await preso(c), n = fogo(c); const r = await H.dizer(c, q, "Não abra a janela do D1"); assert.match(r.resposta, /seguem automáticas/); assert.match(r.resposta, /suspensa/); eq(susp(c), "1");
  await giro(c, 6); eq(fogo(c), n, "suspenso: nem a rodada nem a chamada da nativa soltam");
  await H.dizer(c, q, "Prossiga com o pedido", CH()); eq(susp(c), "0");
  const e = await H.banco(), s = await preso(e); await H.dizer(e, s, "Não encaminhe esse pedido ainda e não abra a janela do D1"); eq(susp(e), "1");
});
