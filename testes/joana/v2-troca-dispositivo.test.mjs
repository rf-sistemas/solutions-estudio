// D4 · V-2 (parecer D3 d9f3e1f): o adaptador da conversa com um servidor FALSO em memória. Foco: quando recuperar, quando não, e as falhas.
// Banco e rota reais: joana-estudio-d4/testes/v2-dispositivo.test.mjs. Uso: node --test testes/joana/v2-troca-dispositivo.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { criarCanalJoanaD4 } from "../../joana-estudio-d4/adaptador/canal-joana-d4.mjs";

const PES = "pessoa-1", espera = (ms = 3) => new Promise((r) => setTimeout(r, ms));
function servidor() {
  const s = { ped: [], ev: new Map(), seq: 0, listas: 0, leituras: 0, foraLista: 0, foraLeitura: new Map(), negar: new Set(), perder: 0, aoListar: null };
  const gravar = (prot, texto, idem) => { const l = s.ev.get(prot); if (!l.some((e) => e.idem === idem)) l.push({ seq: ++s.seq, autor: "solicitante", texto, idem }); };
  s.abrir = (projeto, texto, extra = {}) => { const protocolo = "DEM-20261226-" + String(s.ped.length + 1).padStart(8, "0"); s.ped.unshift({ protocolo, projeto, criado_em: new Date().toISOString(), demanda_visual: null, revisao_visual: null, ...extra }); s.ev.set(protocolo, []); gravar(protocolo, texto, "p" + protocolo); return protocolo; };
  s.joana = (prot) => s.ev.get(prot).push({ seq: ++s.seq, autor: "joana", texto: "resposta" });
  s.dizer = (prot, texto) => gravar(prot, texto, "d" + s.seq);
  const porId = new Map();
  s.cliente = {
    async meusPedidos(p) { s.listas++; await espera(); s.aoListar?.(); return s.foraLista-- > 0 ? { ok: false, status: 0, erro: "sem rede" } : (s.foraLista = 0, { ok: true, pedidos: s.ped.filter((x) => !p || s.semFiltro || x.projeto === p) }); },
    async acompanhar(prot) { s.leituras++; await espera(); const st = s.foraLeitura.get(prot); return st ? { ok: false, status: st, erro: "erro " + st } : { ok: true, eventos: s.ev.get(prot) }; },
    async enviarPedido(p) { await espera(); if (!porId.has(p.pedido_id)) porId.set(p.pedido_id, s.abrir(p.projeto, p.texto, p.demanda_visual ? { demanda_visual: p.demanda_visual, revisao_visual: p.revisao_visual } : {})); if (s.perder-- > 0) return { ok: false, status: 0, erro: "resposta perdida" }; s.perder = 0; return { ok: true, status: 201, protocolo: porId.get(p.pedido_id) }; },
    async enviarMensagem(prot, texto, o) { await espera(); if (s.negar.has(prot)) return { ok: false, status: 403, erro: "sem acesso" }; gravar(prot, texto, o.idem); return { ok: true, status: 201 }; },
  };
  return s;
}
let n = 0;
function aparelho(s) {
  const m = new Map(), guarda = { ler: (k) => (m.has(k) ? JSON.parse(m.get(k)) : null), pôr: (k, v) => (v == null ? m.delete(k) : m.set(k, JSON.stringify(v))) };
  const canal = criarCanalJoanaD4({ cliente: s.cliente, guarda, lerAnexo: async () => null });
  return { guarda, aberta: (p = "teste") => guarda.ler(`joana_conversa:${PES}:${p}`)?.protocolo || null, nova: async () => { guarda.pôr(`joana_conversa:${PES}:teste`, null); guarda.pôr(`joana_nova:${PES}:teste`, new Date().toISOString()); await espera(5); },
    enviar: (texto, o = {}) => canal.enviar({ projeto: "teste", pessoa: PES, texto, chave: "sol-" + String(++n).padStart(24, "a"), ...o }) };
}
const textos = (s, p) => s.ev.get(p).filter((e) => e.autor === "solicitante").map((e) => e.texto);

test("V2-01 aparelho sem conversa lembrada continua a do servidor, inclusive com texto curto, e passa a lembrá-la (uma consulta só)", async () => {
  const s = servidor(), A = s.abrir("teste", "Pedido do computador"), c = aparelho(s);
  assert.equal((await c.enviar("Prossiga")).protocolo, A); assert.equal((await c.enviar("e mais isto")).protocolo, A);
  assert.equal(s.ped.length, 1); assert.equal(s.listas, 1); assert.equal(c.aberta(), A); assert.deepEqual(textos(s, A), ["Pedido do computador", "Prossiga", "e mais isto"]);
});
test("V2-02 vale a última mensagem da PESSOA: conversa criada depois, ou com resposta da Joana mais nova, não passa na frente (13 conversas, mais de um lote)", async () => {
  const s = servidor(), A = s.abrir("teste", "Pedido em uso"); let B; for (let i = 0; i < 12; i++) B = s.abrir("teste", "Outro pedido " + i); s.dizer(A, "continuo em A"); s.joana(B);
  assert.equal((await aparelho(s).enviar("Prossiga")).protocolo, A);
});
test("V2-03 sem conversa neste projeto (a de outro projeto não serve) abre pedido novo", async () => {
  const s = servidor(), O = s.abrir("mr", "Pedido de outro projeto"); s.semFiltro = true; const r = await aparelho(s).enviar("Primeiro pedido daqui");
  assert.notEqual(r.protocolo, O); assert.deepEqual(textos(s, O), ["Pedido de outro projeto"]);
});
test("V2-04 '+ Nova' neste aparelho abre conversa nova sem consultar o servidor", async () => {
  const s = servidor(), A = s.abrir("teste", "Pedido do computador"), c = aparelho(s); await c.nova();
  const r = await c.enviar("Outro assunto, conversa nova"); assert.notEqual(r.protocolo, A); assert.equal(s.listas, 0); assert.equal((await c.enviar("segue")).protocolo, r.protocolo);
});
test("V2-05 aparelho com conversa lembrada continua nela, sem consulta", async () => {
  const s = servidor(), c = aparelho(s), r = await c.enviar("Pedido deste aparelho"); s.listas = 0; s.abrir("teste", "Aberto em outro aparelho");
  assert.equal((await c.enviar("sigo aqui")).protocolo, r.protocolo); assert.equal(s.listas, 0);
});
test("V2-06 lista ou leitura fora do ar: nada é aberto nem gravado; o reenvio pela mesma chave entra na conversa certa, uma vez", async () => {
  const s = servidor(), A = s.abrir("teste", "Pedido A"), B = s.abrir("teste", "Pedido B"), c = aparelho(s), o = { chave: "sol-reenvio-0000000001" };
  s.foraLista = 1; await assert.rejects(c.enviar("Prossiga daqui", o), (e) => e.codigo === 0 && e.offline === true);
  s.foraLeitura.set(A, 503); await assert.rejects(c.enviar("Prossiga daqui", o), (e) => e.codigo === 503);
  assert.equal(s.ped.length, 2); assert.equal(c.aberta(), null);
  s.foraLeitura.clear(); assert.equal((await c.enviar("Prossiga daqui", o)).protocolo, B); await c.enviar("Prossiga daqui", o); assert.deepEqual(textos(s, B), ["Pedido B", "Prossiga daqui"]);
});
test("V2-07 conversa que a pessoa não pode mais ler é deixada de lado", async () => {
  const s = servidor(), A = s.abrir("teste", "Pedido A"), B = s.abrir("teste", "Pedido B"); s.foraLeitura.set(B, 403); assert.equal((await aparelho(s).enviar("Prossiga")).protocolo, A);
});
test("V2-08 conversa recuperada que recusa a mensagem (403): a recusa aparece e a próxima abre outro pedido, sem voltar à mesma", async () => {
  const s = servidor(), A = s.abrir("teste", "Pedido A"), c = aparelho(s); s.negar.add(A);
  await assert.rejects(c.enviar("Prossiga daqui"), (e) => e.codigo === 403); await espera(5);
  const r = await c.enviar("Mensagem seguinte da pessoa"); assert.notEqual(r.protocolo, A); assert.equal((await c.enviar("segue")).protocolo, r.protocolo);
});
test("V2-09 primeiras mensagens juntas no aparelho novo entram todas na conversa recuperada, com uma consulta", async () => {
  const s = servidor(), A = s.abrir("teste", "Pedido A"), c = aparelho(s), r = await Promise.all(["um", "dois", "três"].map((t) => c.enviar("Mensagem " + t)));
  assert.ok(r.every((x) => x.protocolo === A)); assert.equal(s.listas, 1); assert.equal(textos(s, A).length, 4);
});
test("V2-10 '+ Nova' tocado em outra aba durante a consulta vence: a conversa antiga não volta", async () => {
  const s = servidor(), A = s.abrir("teste", "Pedido A"), c = aparelho(s); s.aoListar = () => c.guarda.pôr(`joana_nova:${PES}:teste`, new Date().toISOString());
  assert.notEqual((await c.enviar("Mensagem depois do + Nova")).protocolo, A);
});
test("V2-11 a chave que já saiu como pedido (resposta perdida) repete como pedido, sem recuperar outra conversa nem duplicar", async () => {
  const s = servidor(), c = aparelho(s), o = { chave: "sol-perdida-0000000001" }; s.perder = 1; await assert.rejects(c.enviar("Primeira mensagem perdida", o));
  const P = s.ped[0].protocolo; s.abrir("teste", "Aberto em outro aparelho"); assert.equal((await c.enviar("Primeira mensagem perdida", o)).protocolo, P); assert.deepEqual(textos(s, P), ["Primeira mensagem perdida"]); assert.equal(s.ped.length, 2); assert.equal(c.aberta(), P, "a conversa aberta é a do próprio pedido");
});
test("V2-12 demanda visual: só a conversa da mesma demanda e revisão; a comum nunca vira a da demanda, nem o contrário", async () => {
  const s = servidor(), C = s.abrir("teste", "Pedido comum"), D = s.abrir("teste", "Demanda", { demanda_visual: "DV-001", revisao_visual: "r1" });
  assert.equal((await aparelho(s).enviar("Na demanda", { demanda: "DV-001", revisao: "r1" })).protocolo, D); assert.equal((await aparelho(s).enviar("Na comum")).protocolo, C);
  assert.ok(![C, D].includes((await aparelho(s).enviar("Outra revisão da demanda", { demanda: "DV-001", revisao: "r2" })).protocolo)); assert.deepEqual(textos(s, D), ["Demanda", "Na demanda"]);
});
