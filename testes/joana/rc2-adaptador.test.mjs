// D1 · RC2 da Joana (22/12/2026): o adaptador do D4 (com C-8/C-10 e a proposta A-1/A-2 do D5 refeita à mão) com um servidor FALSO em memória.
// Foco: item 5 da ordem — no "+ Nova", o reenvio explícito pela chave original é reconhecido (mesmo protocolo, nada duplica) e a conversa
// encerrada NÃO volta a ser a conversa aberta. Sem rede, sem banco. Uso: node --test testes/joana/rc2-adaptador.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { criarCanalJoanaD4 } from "../../joana-estudio-d4/adaptador/canal-joana-d4.mjs";

function laboratorio() {
  const loja = new Map(), guarda = { ler: (k) => (loja.has(k) ? JSON.parse(loja.get(k)) : null), pôr: (k, v) => (v == null ? loja.delete(k) : loja.set(k, JSON.stringify(v))) };
  const srv = { pedidos: new Map(), msgs: [], perder: 0, n: 0 };
  const espera = () => new Promise((r) => setTimeout(r, 5));
  const cliente = {
    async enviarPedido(p) { await espera();
      let prot = srv.pedidos.get(p.pedido_id);
      if (!prot) { prot = "DEM-20261222-" + String(++srv.n).padStart(8, "0"); srv.pedidos.set(p.pedido_id, prot); srv.msgs.push({ prot, texto: p.texto, tipo: "pedido" }); }
      if (srv.perder > 0) { srv.perder--; return { ok: false, status: 0, erro: "resposta perdida" }; }
      return { ok: true, status: 201, protocolo: prot }; },
    async enviarMensagem(prot, texto, o) { await espera();
      if (!srv.msgs.some((m) => m.idem === o.idem)) srv.msgs.push({ prot, texto, idem: o.idem, tipo: "mensagem" });
      if (srv.perder > 0) { srv.perder--; return { ok: false, status: 0, erro: "resposta perdida" }; }
      return { ok: true, status: 201 }; },
    async enviarAnexo() { throw new Error("não usado"); }, async meusPedidos() { return { ok: true, pedidos: [] }; },
  };
  const canal = criarCanalJoanaD4({ cliente, guarda, lerAnexo: async () => null });
  const PESSOA = "pessoa-1", PROJ = "teste", kConv = `joana_conversa:${PESSOA}:${PROJ}`;
  const enviar = (texto, chave) => canal.enviar({ projeto: PROJ, pessoa: PESSOA, texto, chave });
  const novaConversa = () => { guarda.pôr(kConv, null); guarda.pôr("joana_nova:" + PESSOA + ":" + PROJ, new Date().toISOString()); };   // o que o "+ Nova" faz (index + encaixe C-11)
  const vezes = (t) => srv.msgs.filter((m) => m.texto === t);
  return { srv, guarda, enviar, novaConversa, vezes, aberta: () => guarda.ler(kConv)?.protocolo || null };
}
const ch = (n) => "sol-" + String(n).padStart(24, "a");

test("R-01 (A-1) 1ª mensagem gravada com a resposta perdida, outra mensagem antes do reenvio: a 1ª fica gravada UMA vez", async () => {
  const L = laboratorio(); L.srv.perder = 1;
  await assert.rejects(L.enviar("Primeira mensagem do projeto", ch(1)));
  const r2 = await L.enviar("Segunda logo depois", ch(2));
  const r1 = await L.enviar("Primeira mensagem do projeto", ch(1));   // reenvio pela chave original
  assert.equal(L.vezes("Primeira mensagem do projeto").length, 1);
  assert.equal(L.vezes("Segunda logo depois").length, 1);
  assert.equal(r1.protocolo, L.vezes("Primeira mensagem do projeto")[0].prot, "reconhecida pelo protocolo original");
  assert.equal(L.aberta(), r2.protocolo, "a conversa aberta continua a da 2ª (não troca no reenvio)");
});

test("R-02 (A-2) primeiras mensagens simultâneas: um protocolo só, cada mensagem uma vez", async () => {
  const L = laboratorio();
  const r = await Promise.all([1, 2, 3].map((i) => L.enviar("Primeira junta número " + i, ch(10 + i))));
  assert.equal(new Set(r.map((x) => x.protocolo)).size, 1, JSON.stringify(r));
  for (const i of [1, 2, 3]) assert.equal(L.vezes("Primeira junta número " + i).length, 1);
  assert.equal(L.srv.pedidos.size, 1);
});

test("R-03 (item 5) '+ Nova' depois da 1ª perdida: o reenvio pela chave original é reconhecido (mesmo protocolo) e NÃO reabre a conversa encerrada", async () => {
  const L = laboratorio(); L.srv.perder = 1;
  await assert.rejects(L.enviar("Primeira antes do + Nova", ch(21)));
  const P1 = L.vezes("Primeira antes do + Nova")[0].prot;
  await new Promise((r) => setTimeout(r, 5)); L.novaConversa();
  const r = await L.enviar("Primeira antes do + Nova", ch(21));   // reenvio explícito (fila C-7)
  assert.equal(r.protocolo, P1); assert.equal(L.vezes("Primeira antes do + Nova").length, 1, "não duplicou");
  assert.equal(L.aberta(), null, "a conversa encerrada pelo + Nova não voltou a ser a aberta");
  const r3 = await L.enviar("Primeira da conversa nova", ch(22));
  assert.notEqual(r3.protocolo, P1, "a conversa nova abre outro protocolo");
  assert.equal(L.aberta(), r3.protocolo);
  const r4 = await L.enviar("Segunda da conversa nova", ch(23));
  assert.equal(r4.protocolo, r3.protocolo, "e continua nela");
});

test("R-04 sem '+ Nova': a 1ª perdida e reenviada sozinha vira a conversa aberta (a 2ª entra nela)", async () => {
  const L = laboratorio(); L.srv.perder = 1;
  await assert.rejects(L.enviar("Primeira sozinha perdida", ch(31)));
  const r1 = await L.enviar("Primeira sozinha perdida", ch(31));
  assert.equal(L.aberta(), r1.protocolo);
  const r2 = await L.enviar("Segunda na mesma conversa", ch(32));
  assert.equal(r2.protocolo, r1.protocolo); assert.equal(L.srv.pedidos.size, 1);
});

test("R-05 o mesmo toque (mesma chave) depois de aceito não chama o servidor de novo", async () => {
  const L = laboratorio();
  const a = await L.enviar("Mensagem com dois toques", ch(41)), antes = L.srv.msgs.length;
  const b = await L.enviar("Mensagem com dois toques", ch(41));
  assert.equal(b.protocolo, a.protocolo); assert.equal(L.srv.msgs.length, antes);
});
