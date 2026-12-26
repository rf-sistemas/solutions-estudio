// D4 · V-2 integrada: a tela (adaptador, cliente e rota do D4) e o ciclo automático do D1 (nativa, retorno nativo e retorno_vetos.sql) no MESMO banco.
// Cada "aparelho" tem só a sua guarda (localStorage). Reais: adaptador, cliente, rota, SQL do canal, Central, PTS, função da Joana. Simulados: modelo,
// /fire, GitHub, sessões dos agentes e relógio (bancada do D1). Uso: bash testes/joana/v2-continuidade/rodar.sh
import { test } from "node:test"; import assert from "node:assert/strict"; import { randomBytes } from "node:crypto";
const { N, D1, D3, sql, js, banco, drenar, agenda, d1, ordens, fins, sit, rpcDe } = await import(process.env.RNT + "/apoio.mjs");
const R = process.env.D4DIR, { criarCanalJoanaD4 } = await import(process.env.CANAL || R + "/adaptador/canal-joana-d4.mjs"), { criarCliente } = await import(R + "/nucleo/cliente-estudio.mjs");
const { rotaEstudioJoana } = await import(R + "/rota/estudio-joana.ts"), { criarConferenciaCadastro } = await import(R + "/rota/conferir-cadastro.ts"), { CHAVE_TESTE } = await import(R + "/testes/apoio/assinar.mjs");
const ANA = N.TITULAR, BRUNO = N.BRUNO, NAT = "joana-nativa-desenvolvimento:1", hex = (n) => randomBytes(n / 2).toString("hex");

function aparelho(b, quem = ANA) {
  const m = new Map(), guarda = { ler: (k) => (m.has(k) ? JSON.parse(m.get(k)) : null), pôr: (k, v) => (v === null ? m.delete(k) : m.set(k, JSON.stringify(v))) }, rpc = (op, p) => rpcDe(b)("estudio_joana", { op, p });
  const conf = criarConferenciaCadastro(rpc, CHAVE_TESTE), sem = { gravar: async () => {}, info: async () => null, ler: async () => null };
  const chamar = async (met, cam, corpo) => { const r = await rotaEstudioJoana(met, cam, corpo === undefined ? null : JSON.stringify(corpo), { id: quem, nome: "Fictícia" }, rpc, sem, conf); return { status: r.status, j: r.corpo }; };
  const canal = criarCanalJoanaD4({ cliente: criarCliente({ chamar, guarda, aleatorio: (n) => crypto.getRandomValues(new Uint8Array(n)) }), guarda, lerAnexo: async () => null });
  return { nova: async () => { guarda.pôr(`joana_nova:${quem}:teste`, new Date().toISOString()); guarda.pôr(`joana_conversa:${quem}:teste`, null); await new Promise((r) => setTimeout(r, 5)); },
    /** envia pela tela e a Joana atende a mensagem que ficou gravada */
    async falar(texto, modelo = N.modelo("Certo.")) { const { protocolo: p } = await canal.enviar({ projeto: "teste", pessoa: quem, texto, chave: "sol-" + hex(24) });
      const seq = +sql(b, `select max(seq) from estudio_joana.eventos where protocolo = '${p}' and autor = 'solicitante'`); await N.atender({ protocolo: p, seq }, N.dep(b, modelo)); return { p, seq, resposta: N.resposta(b, p, seq) }; } };
}
const seguiu = (b, x) => ordens(b, x.tarefa).filter((o) => o.para === D3).length, tarefas = (b) => +sql(b, "select count(distinct tarefa) from joana_memoria.intencoes where tarefa is not null"), pedidos = (b, q = ANA) => +sql(b, `select count(*) from estudio_joana.pedidos where solicitante = '${q}'`);
/** no computador: pede, a ordem sai para o D1, uma dúvida segura o ciclo e o D1 entrega (a situação real de 26/12) */
async function preso() {
  const b = await banco(), pc = aparelho(b), a = await pc.falar(N.PEDIDO, N.modelo(N.CHAMA, N.OK)), i = N.intencao(b, a.p); assert.equal(i?.estado, "acionada", a.resposta);
  b.run("set session_replication_role = replica; update pts_hml.janelas set escopo = (select jsonb_agg(tarefa) from joana_memoria.intencoes where tarefa is not null) where encerrada_em is null");   // como o apoio do D1: a janela lista a tarefa
  await pc.falar("E se o filtro for por turma?"); await d1(b, i.ordem_id); await drenar(b); assert.equal(sit(b, i.ordem_id)[2], "veto_posterior");
  return { b, pc, a, tarefa: i.tarefa, ord: i.ordem_id };
}

test("CD-1 o caso real: pedido no computador, ciclo em espera, 'Prossiga com o pedido da mensagem N' no celular → mesma conversa, mesma tarefa, e a auditoria do D3 sai uma vez", async () => {
  const x = await preso(), { b } = x, cel = aparelho(b), r = await cel.falar(`Prossiga com o pedido da mensagem ${x.a.seq}.`);
  assert.equal(r.p, x.a.p, "a mesma conversa"); await agenda(b); await agenda(b);
  assert.equal(seguiu(b, x), 1, JSON.stringify(sit(b, x.ord))); assert.deepEqual(fins(b, x.tarefa), [NAT, "auditoria-1:1"]); assert.deepEqual([pedidos(b), tarefas(b)], [1, 1]);
  assert.equal((await x.pc.falar("Obrigado.")).p, x.a.p, "de volta ao computador, a mesma conversa"); assert.equal(pedidos(b), 1);
});
test("CD-2 no celular, 'Como está o pedido?' responde com a tarefa e a ordem do pedido feito no computador", async () => {
  const x = await preso(), r = await aparelho(x.b).falar("Como está o pedido?", N.modelo("Segue a situação.")); assert.equal(r.p, x.a.p); assert.match(r.resposta, new RegExp(x.tarefa)); assert.match(r.resposta, new RegExp(x.ord)); assert.match(r.resposta, /EM ESPERA/);
});
test("CD-3 'Prossiga.' sem número no celular também solta, porque entra na conversa do pedido", async () => {
  const x = await preso(), r = await aparelho(x.b).falar("Prossiga."); assert.equal(r.p, x.a.p); await agenda(x.b); assert.equal(seguiu(x.b, x), 1, JSON.stringify(sit(x.b, x.ord)));
});
test("CD-4 parte do D1: depois de '+ Nova' no celular a conversa é outra; com o número certo solta o pedido original, sem criar tarefa", async () => {
  const x = await preso(), cel = aparelho(x.b); await cel.nova(); const r = await cel.falar(`Prossiga com o pedido da mensagem ${x.a.seq}.`);
  assert.notEqual(r.p, x.a.p); await agenda(x.b); assert.equal(seguiu(x.b, x), 1, JSON.stringify(sit(x.b, x.ord))); assert.equal(tarefas(x.b), 1);
});
test("CD-5 outra pessoa no aparelho dela não entra na conversa nem solta o ciclo, mesmo com o número certo", async () => {
  const x = await preso(), r = await aparelho(x.b, BRUNO).falar(`Prossiga com o pedido da mensagem ${x.a.seq}.`); assert.notEqual(r.p, x.a.p); await agenda(x.b); assert.equal(seguiu(x.b, x), 0); assert.equal(pedidos(x.b), 1);
});
