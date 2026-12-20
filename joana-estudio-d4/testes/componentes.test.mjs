// D4 · Demanda nº 20 — cliente do Estúdio, rota, ferramentas MCP e guarda do Motor, sem banco (dependências falsas).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { criarCliente, escolherCanal } from "../nucleo/cliente-estudio.mjs";
import { rotaEstudioJoana } from "../rota/estudio-joana.ts";
import { ferramentasJoanaEstudio, idemPadrao } from "../mcp/joana-estudio.ts";
import { motorPodeReceber } from "../motor/guarda-motor.ts";

const memoria = () => { const m = new Map(); return { ler: (k) => (m.has(k) ? JSON.parse(m.get(k)) : null), pôr: (k, v) => (v === null ? m.delete(k) : m.set(k, JSON.stringify(v))), m }; };
let semente = 0; const aleatorio = (n) => Uint8Array.from({ length: n }, () => (semente = (semente * 1103515245 + 12345) & 0xff));
const PROT = "DEM-20261220-ABCDEFGH";
// servidor falso que se comporta como o banco: mesmo pedido_id → mesmo protocolo
function servidor({ falhas = 0 } = {}) {
  const vistos = new Map(), chamadas = [];
  const chamar = async (metodo, caminho, corpo) => {
    chamadas.push({ metodo, caminho, corpo });
    if (falhas > 0) { falhas--; throw new Error("rede caiu"); }
    await new Promise((r) => setTimeout(r, 5));
    if (metodo === "POST" && caminho === "/estudio/v1/pedidos") {
      if (vistos.has(corpo.pedido_id)) return { status: 200, j: { protocolo: vistos.get(corpo.pedido_id), ja_existia: true } };
      const p = "DEM-20261220-" + String(vistos.size).padStart(8, "0"); vistos.set(corpo.pedido_id, p); return { status: 201, j: { protocolo: p } };
    }
    return { status: 201, j: { situacao: "aguardando_joana" } };
  };
  return { chamar, chamadas, vistos };
}

test("C01 segundo toque no mesmo instante = UMA chamada e o mesmo protocolo", async () => {
  const s = servidor(), g = memoria(), c = criarCliente({ chamar: s.chamar, guarda: g, aleatorio });
  const [a, b] = await Promise.all([c.enviarPedido({ projeto: "teste", texto: "Quero um relatório semanal" }), c.enviarPedido({ projeto: "teste", texto: "Quero um relatório semanal" })]);
  assert.equal(s.chamadas.length, 1); assert.equal(a.protocolo, b.protocolo); assert.ok(a.ok);
});

test("C02 perda de conexão: o pendente fica e o reenvio usa o MESMO pedido_id (nada duplica)", async () => {
  const s = servidor({ falhas: 2 }), g = memoria(), c = criarCliente({ chamar: s.chamar, guarda: g, aleatorio });
  const r1 = await c.enviarPedido({ projeto: "teste", texto: "Pedido com rede ruim" });
  assert.equal(r1.ok, false); assert.equal(r1.pendente, true); assert.ok(g.ler("joana_pendente:teste"));
  const r2 = await c.enviarPedido({ projeto: "teste", texto: "Pedido com rede ruim" }); assert.equal(r2.ok, false);
  const r3 = await c.enviarPedido({ projeto: "teste", texto: "Pedido com rede ruim" }); assert.equal(r3.ok, true);
  assert.equal(new Set(s.chamadas.map((x) => x.corpo.pedido_id)).size, 1); assert.equal(s.vistos.size, 1);
  assert.equal(g.ler("joana_pendente:teste"), null);
});

test("C03 recarregar a página: um cliente NOVO com a mesma memória retoma o pendente com o mesmo pedido_id", async () => {
  const s = servidor({ falhas: 1 }), g = memoria();
  await criarCliente({ chamar: s.chamar, guarda: g, aleatorio }).enviarPedido({ projeto: "teste", texto: "Pedido antes do F5" });
  const id1 = g.ler("joana_pendente:teste").pedido_id;
  const r = await criarCliente({ chamar: s.chamar, guarda: g, aleatorio }).retomar("teste");   // "depois do F5"
  assert.ok(r.ok); assert.equal(s.chamadas.at(-1).corpo.pedido_id, id1);
  assert.equal((await criarCliente({ chamar: s.chamar, guarda: g, aleatorio }).retomar("teste")).nada, true);
});

test("C04 texto diferente = pedido novo; recusa 4xx limpa o pendente; 5xx mantém", async () => {
  const g = memoria(); let st = 422;
  const c = criarCliente({ chamar: async () => ({ status: st, j: { erro: "x" } }), guarda: g, aleatorio });
  assert.equal((await c.enviarPedido({ projeto: "teste", texto: "Um pedido recusado" })).pendente, false); assert.equal(g.ler("joana_pendente:teste"), null);
  st = 503; assert.equal((await c.enviarPedido({ projeto: "teste", texto: "Um pedido com servidor fora" })).pendente, true); assert.ok(g.ler("joana_pendente:teste"));
  assert.equal((await c.enviarPedido({ projeto: "teste", texto: "curto" })).status, 422);
});

test("C05 mensagem e correção também não duplicam (idem guardado antes de enviar)", async () => {
  const s = servidor({ falhas: 1 }), g = memoria(), c = criarCliente({ chamar: s.chamar, guarda: g, aleatorio });
  await c.enviarMensagem(PROT, "um detalhe a mais"); await c.enviarMensagem(PROT, "um detalhe a mais");
  const ids = s.chamadas.map((x) => x.corpo.idem); assert.equal(new Set(ids).size, 1); assert.match(ids[0], /^msg-[0-9a-f]{24}$/);
  await c.pedirCorrecao(PROT, "o total está errado"); assert.match(s.chamadas.at(-1).corpo.idem, /^cor-[0-9a-f]{24}$/);
  assert.match(s.chamadas.at(-1).caminho, /\/correcoes$/);
  assert.equal((await c.enviarMensagem("DEM-x", "oi oi")).status, 422);
});

test("C06 o cliente só conhece a rota do Estúdio: nenhuma chamada ao Motor", async () => {
  const s = servidor(), c = criarCliente({ chamar: s.chamar, guarda: memoria(), aleatorio });
  await c.enviarPedido({ projeto: "teste", texto: "Qualquer pedido do Estúdio" }); await c.enviarMensagem(PROT, "msg"); await c.acompanhar(PROT, 3);
  assert.ok(s.chamadas.every((x) => x.caminho.startsWith("/estudio/v1/pedidos")));
  const fonte = readFileSync(new URL("../nucleo/cliente-estudio.mjs", import.meta.url), "utf8").replace(/\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "");
  assert.ok(!/estudio-motor|anthropic|acao\s*:\s*"pedido"/.test(fonte));
});

test("C07 escolherCanal: Automático e Joana vão ao canal Joana; Motor só autorizado; SOL nunca ao Motor", () => {
  assert.equal(escolherCanal({ ia: "auto", projeto: "teste" }).canal, "joana");
  assert.equal(escolherCanal({ ia: "joana", projeto: "teste" }).canal, "joana");
  assert.equal(escolherCanal({ ia: "motor", projeto: "teste" }).canal, "bloqueado");
  assert.equal(escolherCanal({ ia: "motor", projeto: "teste", motorAutorizado: "sim" }).canal, "bloqueado");
  assert.equal(escolherCanal({ ia: "motor", projeto: "teste", motorAutorizado: true }).canal, "motor");
  assert.equal(escolherCanal({ ia: "motor", projeto: "sol", motorAutorizado: true }).canal, "pts_sol");
});

const U = { id: "00000000-0000-4000-a000-00000000a001", nome: "Ana Fictícia" };
const rpcEco = () => { const v = []; const f = async (op, p) => { v.push({ op, p }); return { status: 200, ok: true }; }; f.v = v; return f; };

test("R01 rota: o solicitante vem do LOGIN, nunca do corpo; lista fechada de campos", async () => {
  const rpc = rpcEco();
  assert.equal((await rotaEstudioJoana("POST", "/estudio/v1/pedidos", JSON.stringify({ pedido_id: "ped-x", projeto: "teste", texto: "abc" }), U, rpc)).status, 200);
  assert.equal(rpc.v[0].op, "registrar"); assert.equal(rpc.v[0].p.solicitante, U.id); assert.equal(rpc.v[0].p.solicitante_nome, U.nome);
  for (const extra of [{ solicitante: "outro" }, { leitor: "joana" }, { ia: "motor" }, { humano: "renato.couto" }])
    assert.equal((await rotaEstudioJoana("POST", "/estudio/v1/pedidos", JSON.stringify({ pedido_id: "p", projeto: "t", texto: "x", ...extra }), U, rpc)).status, 422);
  assert.equal((await rotaEstudioJoana("POST", "/estudio/v1/pedidos", "{", U, rpc)).status, 400);
  assert.equal((await rotaEstudioJoana("POST", "/estudio/v1/pedidos", "{}", null, rpc)).status, 401);
});

test("R02 rota: conversa, mensagens, correções, meus pedidos; nada de leitor joana nem caminho de Motor", async () => {
  const rpc = rpcEco();
  await rotaEstudioJoana("GET", `/estudio/v1/pedidos/${PROT}?desde=4`, null, U, rpc);
  await rotaEstudioJoana("POST", `/estudio/v1/pedidos/${PROT}/mensagens`, JSON.stringify({ idem: "msg-1", texto: "oi" }), U, rpc);
  await rotaEstudioJoana("POST", `/estudio/v1/pedidos/${PROT}/correcoes`, JSON.stringify({ idem: "cor-1", texto: "oi" }), U, rpc);
  await rotaEstudioJoana("GET", `/estudio/v1/pedidos?projeto=teste`, null, U, rpc);
  assert.deepEqual(rpc.v.map((x) => x.op), ["conversa", "mensagem", "pedir_correcao", "meus_pedidos"]);
  assert.ok(rpc.v.every((x) => x.p.solicitante === U.id && !("leitor" in x.p)));
  assert.equal(rpc.v[0].p.desde, 4);
  assert.equal((await rotaEstudioJoana("GET", `/estudio/v1/pedidos/${PROT}?desde=-9`, null, U, rpc)).status, 200); assert.equal(rpc.v.at(-1).p.desde, 0);
  assert.equal((await rotaEstudioJoana("POST", `/estudio/v1/pedidos/${PROT}/motor`, "{}", U, rpc)).status, 404);
  assert.equal((await rotaEstudioJoana("GET", `/estudio/v1/pedidos/xx`, null, U, rpc)).status, 422);
  assert.equal((await rotaEstudioJoana("GET", `/outra`, null, U, rpc)).status, 404);
  const quebra = async () => { throw new Error("banco fora"); };
  assert.equal((await rotaEstudioJoana("GET", `/estudio/v1/pedidos/${PROT}`, null, U, quebra)).status, 503);
  const fonte = readFileSync(new URL("../rota/estudio-joana.ts", import.meta.url), "utf8").replace(/\/\/.*$/gm, "");
  assert.ok(!/estudio-motor|anthropic|import /.test(fonte));
});

// zod falso: só registra a forma (o MCP real usa zod 3.25.76)
const zf = new Proxy({}, { get: () => (..._a) => zf });
test("M01 ferramentas da Joana: 3 ferramentas, só estudio_responder escreve; leitura com leitor joana", async () => {
  const regs = [], chamadas = [];
  ferramentasJoanaEstudio((nome, _d, _s, fn, escrita = false) => regs.push({ nome, fn, escrita }), zf, async (op, p) => { chamadas.push({ op, p }); return { status: 200, itens: [] }; });
  assert.deepEqual(regs.map((r) => [r.nome, r.escrita]), [["estudio_caixa", false], ["estudio_pedido", false], ["estudio_responder", true]]);
  await regs[1].fn({ protocolo: PROT }); assert.deepEqual(chamadas.at(-1), { op: "conversa", p: { protocolo: PROT, leitor: "joana" } });
  await regs[2].fn({ protocolo: PROT, texto: "Recebido." }); await regs[2].fn({ protocolo: PROT, texto: " Recebido. " });
  assert.equal(chamadas.at(-1).p.idem, chamadas.at(-2).p.idem);   // a mesma resposta repetida tem o mesmo idem
  assert.match(chamadas.at(-1).p.idem, /^jna-[0-9a-f]{24}$/);
  assert.notEqual(await idemPadrao(PROT, "a"), await idemPadrao(PROT, "b"));
  await assert.rejects(() => { const r = []; ferramentasJoanaEstudio((n, d, s, fn) => r.push(fn), zf, async () => ({ status: 403, erro: "não" })); return r[0]({}); }, /não/);
});

test("G01 guarda do Motor: protocolo só com pode=true; sem protocolo só com confirmação explícita; falha = recusa", async () => {
  const sim = async () => ({ pode: true }), nao = async () => ({ pode: false, motivo: "sem autorização" }), cai = async () => { throw new Error("x"); };
  assert.equal((await motorPodeReceber({ projeto: "teste", texto: "x" }, sim)).status, 428);
  assert.equal((await motorPodeReceber({ projeto: "teste", texto: "x", autorizacao_motor: true }, sim)).status, 428);
  assert.equal((await motorPodeReceber({ projeto: "teste", autorizacao_motor: "explicita" }, nao)).ok, true);
  assert.equal((await motorPodeReceber({ protocolo: PROT }, nao)).status, 403);
  assert.equal((await motorPodeReceber({ protocolo: PROT, autorizacao_motor: "explicita" }, nao)).status, 403);   // protocolo manda
  assert.equal((await motorPodeReceber({ protocolo: PROT }, cai)).status, 503);
  assert.equal((await motorPodeReceber({ protocolo: PROT }, async () => ({ pode: "true" }))).status, 403);
  assert.equal((await motorPodeReceber({ protocolo: "DEM-1" }, sim)).status, 422);
  assert.equal((await motorPodeReceber({ canal: "joana", autorizacao_motor: "explicita" }, sim)).status, 403);
  assert.deepEqual(await motorPodeReceber({ protocolo: PROT }, sim), { ok: true, via: "protocolo_autorizado" });
});

test("G02 os patches propostos não foram aplicados nem tocam outros arquivos", () => {
  for (const [arq, alvo] of [["../mcp/integracao-mcp.patch", "supabase/functions/mcp-estudio-v21/index.ts"], ["../motor/estudio-motor-guarda.patch", "supabase/functions/estudio-motor/index.ts"]]) {
    const p = readFileSync(new URL(arq, import.meta.url), "utf8");
    assert.deepEqual([...new Set([...p.matchAll(/^\+\+\+ b\/(.+)$/gm)].map((m) => m[1]))], [alvo]);
    assert.ok(!/^-(?!--)/m.test(p), "o patch só acrescenta linhas");
  }
  const mcp = readFileSync(new URL("../../supabase/functions/mcp-estudio-v21/index.ts", import.meta.url), "utf8");
  assert.ok(!mcp.includes("ferramentasJoanaEstudio"));
});
