// R-01 (nota 141 do D3) e compatibilidade do A2 — ORD-20261216-Y0LRK9VL, sobre 79d0273.
// Teste COMPORTAMENTAL: um PTS falso que imita o SQL (pts_hml.sql / pts_hml_v3.sql):
//   • proximo_seq = seq + 1; registrar_evento exige p_seq = seq + 1 (senão 409) e avança o seq;
//   • op 'recebido' só atualiza pts_hml.caixa (recebido_em) — NÃO grava evento e NÃO avança o seq.
// Um "evento alheio" (outro agente/Joana gravando na tarefa) pode ser injetado em qualquer ponto da sequência de chamadas.
// Rodar: node --test protocolo/maestro/teste/*.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { receberEConferir, notaComSeq, seqDoPedido } from "../../../ponte/v2/nota-core.mjs";

const RAIZ = path.join(path.dirname(new URL(import.meta.url).pathname), "..", "..", "..");
const TSK = "TSK-20990101-EXEMPL";

/** PTS falso com estado. `alheio` = { depoisDe: n } injeta 1 evento alheio logo depois da n-ésima chamada (1-based). */
function ptsFalso({ seq = 6, comItem = true, estado = "atribuida", executor = "dev1-claude", alheio = null } = {}) {
  const st = { seq, eventos: [], caixa: comItem ? [{ id: 55, tarefa: TSK, motivo: "executar", recebido_em: null }] : [] };
  const chamadas = [];
  const injetar = () => { st.seq += 1; st.eventos.push({ seq: st.seq, por: "desenvolvedor-3", tipo: "nota", alheio: true }); };
  const tratar = (m, rota, corpo) => {
    if (m === "GET" && rota === "/pts/v1/tarefas/" + TSK) return { status: 200, d: { proximo_seq: st.seq + 1, estado, executor, tentativas: 0 } };
    if (m === "GET" && rota === "/pts/v1/caixa") return { status: 200, d: { itens: st.caixa.filter((i) => !i.recebido_em) } };
    const rc = rota.match(/^\/pts\/v1\/caixa\/(\d+)\/recebido$/);
    if (m === "POST" && rc) { const it = st.caixa.find((i) => i.id === Number(rc[1])); if (it) it.recebido_em = corpo.em; return { status: 200, d: { ok: true, id: it?.id } }; }
    if (m === "POST" && rota === `/pts/v1/tarefas/${TSK}/eventos`) {
      if (corpo.seq_esperada !== st.seq + 1) return { status: 409, d: { erro: "fora de ordem: o próximo seq é " + (st.seq + 1), seq: st.seq } };
      st.seq += 1; st.eventos.push({ seq: st.seq, por: corpo.por, tipo: corpo.evento.tipo }); return { status: 201, d: { seq_atual: st.seq } };
    }
    return { status: 404, d: { erro: "rota desconhecida " + m + " " + rota } };
  };
  return {
    st, chamadas,
    escritas: () => chamadas.filter((c) => c.m !== "GET"),
    escritasNaTarefa: () => st.eventos.filter((e) => !e.alheio),
    chamar: async (m, rota, corpo) => {
      chamadas.push({ m, rota, corpo }); const r = tratar(m, rota, corpo);
      if (alheio && chamadas.length === alheio.depoisDe) injetar();
      return r;
    },
  };
}
const conferirTarefa = (x) => { if (x.estado !== "atribuida") throw new Error("estado " + x.estado); if (x.executor !== "dev1-claude") throw new Error("executor " + x.executor); };

test("R-01: com item na caixa e sem evento alheio, o recebido NÃO avança o seq e a entrega segue com o seq do agente", async () => {
  const api = ptsFalso({ seq: 6, comItem: true });
  const r = await receberEConferir(api, TSK, 7, { conferirTarefa });
  assert.equal(r.ok, true); assert.equal(r.t.proximo_seq, 7); assert.equal(r.item.id, 55);
  assert.equal(api.st.seq, 6, "recebido não gravou evento"); assert.ok(api.st.caixa[0].recebido_em, "caixa marcada");
  // a 1ª escrita da entrega usa exatamente o seq do agente e é aceita pelo "SQL"
  const e = await api.chamar("POST", `/pts/v1/tarefas/${TSK}/eventos`, { seq_esperada: r.t.proximo_seq, por: "dev1-claude", evento: { tipo: "estado" } });
  assert.equal(e.status, 201); assert.equal(e.d.seq_atual, 7);
});

test("R-01: evento alheio ENTRE a leitura do agente e a entrega ⇒ 409 com ZERO escritas (nem recebido na caixa)", async () => {
  const api = ptsFalso({ seq: 6, comItem: true });
  const lidoPeloAgente = (await api.chamar("GET", "/pts/v1/tarefas/" + TSK)).d.proximo_seq;   // agente lê 7
  await api.chamar("POST", `/pts/v1/tarefas/${TSK}/eventos`, { seq_esperada: 7, por: "desenvolvedor-3", evento: { tipo: "nota" } });   // alheio grava o 7
  api.chamadas.length = 0;
  const r = await receberEConferir(api, TSK, lidoPeloAgente, { conferirTarefa });
  assert.equal(r.ok, false); assert.equal(r.resposta.status, 409); assert.equal(r.resposta.d.proximo_seq, 8);
  assert.deepEqual(api.escritas(), [], "nenhuma escrita"); assert.equal(api.st.caixa[0].recebido_em, null);
});

test("R-01: evento alheio na corrida (depois do recebido, antes da releitura) — era o caso que passava com a tolerância +1 — agora 409 sem evento na tarefa", async () => {
  // chamadas: 1 GET tarefa (pré) · 2 GET caixa · 3 POST recebido → alheio injetado aqui · 4 GET tarefa (releitura)
  const api = ptsFalso({ seq: 6, comItem: true, alheio: { depoisDe: 3 } });
  const r = await receberEConferir(api, TSK, 7, { conferirTarefa });
  assert.equal(r.ok, false); assert.equal(r.resposta.status, 409);
  assert.equal(r.resposta.d.seq_esperada, 7); assert.equal(r.resposta.d.proximo_seq, 8);
  assert.deepEqual(api.escritasNaTarefa(), [], "nenhum evento do agente na tarefa");
  assert.deepEqual(api.escritas().map((c) => c.rota), ["/pts/v1/caixa/55/recebido"], "só o recebido da caixa (não toca o seq)");
  // regra antiga (proximo_seq ≤ seq + 1 com item) teria aceitado exatamente este estado:
  const antiga = (prox, seqAg, item) => !(prox > seqAg + (item ? 1 : 0));
  assert.equal(antiga(8, 7, true), true, "a tolerância antiga deixava passar"); assert.equal(r.ok, false, "a nova recusa");
});

test("R-01: sem item na caixa, evento alheio na corrida também dá 409; sem corrida segue normal", async () => {
  const a = ptsFalso({ seq: 6, comItem: false, alheio: { depoisDe: 2 } });
  const r = await receberEConferir(a, TSK, 7, { conferirTarefa });
  assert.equal(r.ok, false); assert.equal(r.resposta.status, 409); assert.deepEqual(a.escritas(), []);
  const b = ptsFalso({ seq: 6, comItem: false });
  const ok = await receberEConferir(b, TSK, 7, { conferirTarefa });
  assert.equal(ok.ok, true); assert.equal(ok.item, null); assert.deepEqual(b.escritas(), []);
});

test("R-01: evento alheio DEPOIS da releitura — o pts-hml reconfere na transação e dá 409 sem gravar", async () => {
  const api = ptsFalso({ seq: 6, comItem: true });
  const r = await receberEConferir(api, TSK, 7, { conferirTarefa }); assert.equal(r.ok, true);
  await api.chamar("POST", `/pts/v1/tarefas/${TSK}/eventos`, { seq_esperada: 7, por: "desenvolvedor-3", evento: { tipo: "nota" } });
  const e = await api.chamar("POST", `/pts/v1/tarefas/${TSK}/eventos`, { seq_esperada: r.t.proximo_seq, por: "dev1-claude", evento: { tipo: "estado" } });
  assert.equal(e.status, 409); assert.deepEqual(api.escritasNaTarefa().filter((x) => x.por === "dev1-claude"), []);
});

test("R-01: seq ausente/inválido, tarefa em outro estado ou de outro executor ⇒ nada é gravado (nem recebido)", async () => {
  for (const ruim of [undefined, null, 0, "7", 7.5]) { const a = ptsFalso(); await assert.rejects(receberEConferir(a, TSK, ruim, { conferirTarefa })); assert.deepEqual(a.chamadas, []); }
  for (const cfg of [{ estado: "publicada" }, { executor: "desenvolvedor-2" }]) {
    const a = ptsFalso(cfg); await assert.rejects(receberEConferir(a, TSK, 7, { conferirTarefa })); assert.deepEqual(a.escritas(), []);
  }
});

test("R-01: executar.mjs — entregar usa receberEConferir antes de qualquer escrita e não tem mais a tolerância +1", () => {
  const src = fs.readFileSync(path.join(RAIZ, "ponte", "v2", "executar.mjs"), "utf8");
  const ini = src.indexOf("async function entregar("), f = src.slice(ini, src.indexOf("\n}\n", ini));
  const i = f.indexOf("receberEConferir(api, id, p.seq_esperada");
  assert.ok(i > 0);
  for (const w of ['"POST"', "/pts/v1/caixa", "/pts/v1/arquivos"]) { const j = f.indexOf(w); assert.ok(j === -1 || j > i, w + " só depois"); }
  assert.ok(!/seq_esperada \+ \(item \? 1 : 0\)/.test(src), "tolerância +1 removida");
  assert.ok(!f.includes('"/pts/v1/caixa"'), "a caixa é tratada só dentro de receberEConferir");
});

// ------------------------------------------------------------------ compatibilidade das instruções do D1 (A2)
const rotina = fs.readFileSync(path.join(RAIZ, "docs", "acionamento", "dev1-rotina.md"), "utf8");

test("A2: dev1-rotina.md manda ler a tarefa e enviar seq_esperada na nota (o modelo de pedido passa na validação da ponte)", async () => {
  assert.ok(rotina.includes('{"acao":"tarefa","tarefa":"<tarefa>"}'), "passo de leitura da tarefa");
  const m = rotina.match(/`(\{"acao":"nota"[^`]*\})`/); assert.ok(m, "modelo de nota presente");
  assert.ok(m[1].includes('"seq_esperada":'), "modelo com seq_esperada");
  assert.ok(!/\{"acao":"nota","tarefa":"<tarefa>","texto"/.test(rotina), "não sobrou o modelo antigo sem seq");
  const pedido = JSON.parse(m[1].replace("<proximo_seq lido>", "7").replace("<tarefa>", TSK));
  assert.equal(seqDoPedido(pedido.seq_esperada), 7);
  const api = ptsFalso({ seq: 6 });
  assert.equal((await notaComSeq(api, pedido, "dev1-claude")).status, 201, "nota com o seq lido grava");
  const velho = ptsFalso({ seq: 7 });
  const r = await notaComSeq(velho, pedido, "dev1-claude");
  assert.equal(r.status, 409); assert.deepEqual(velho.escritas(), [], "seq velho: 409 sem escrita");
  assert.match(rotina, /409[\s\S]{0,200}leia a tarefa de novo e repita UMA vez/, "regra de nova tentativa limitada");
});

test("A2: compatibilidade — o modelo antigo (sem seq) é recusado SEM gravar; o novo também funciona na ponte antiga (campo extra ignorado)", async () => {
  const api = ptsFalso();
  await assert.rejects(notaComSeq(api, { acao: "nota", tarefa: TSK, texto: "x" }, "dev1-claude"), /seq_esperada obrigatória/);
  assert.deepEqual(api.chamadas, []);
  // ponte antiga (main em be6b840): lia o proximo_seq sozinha e só usava p.tarefa/p.texto/p.para — seq_esperada extra não muda nada.
  const notaAntiga = async (a, p, agente) => { const t = (await a.chamar("GET", "/pts/v1/tarefas/" + p.tarefa)).d;
    return a.chamar("POST", `/pts/v1/tarefas/${p.tarefa}/eventos`, { tarefa: p.tarefa, seq_esperada: t.proximo_seq, por: agente, evento: { tipo: "nota", para: p.para, texto: p.texto } }); };
  const b = ptsFalso({ seq: 6 });
  assert.equal((await notaAntiga(b, { acao: "nota", tarefa: TSK, seq_esperada: 7, texto: "x" }, "dev1-claude")).status, 201,
    "instruções novas + ponte antiga ⇒ funciona (por isso a volta do A2 não exige reverter as instruções no mesmo instante)");
});
