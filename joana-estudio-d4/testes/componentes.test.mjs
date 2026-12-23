// D4 · Demanda nº 20 — cliente do Estúdio, rota, ferramentas MCP e guarda do Motor, sem banco (dependências falsas).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { execSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { criarCliente, escolherCanal } from "../nucleo/cliente-estudio.mjs";
import { rotaEstudioJoana as rotaReal } from "../rota/estudio-joana.ts";
// v4 (B-1): banco FALSO aqui; a conferência do cadastro com passkey é testada em quarta.test.mjs (C-B1*) com o banco descartável
const rotaEstudioJoana = (m, u, c, us, rpc, ar, cad = async () => null) => rotaReal(m, u, c, us, rpc, ar, cad);
import { ferramentasJoanaEstudio, idemPadrao } from "../mcp/joana-estudio.ts";
import { motorPodeReceber, conferirMotor, consumirMotor, CHAVE_RENATO } from "../motor/guarda-motor.ts";
import { assinarPasskey, outraChave, CHAVE_TESTE } from "./apoio/assinar.mjs";
import { criarCanalJoanaD4, deMensagemD6, deDataUrl } from "../adaptador/canal-joana-d4.mjs";
import { createHash } from "node:crypto";

const memoria = () => { const m = new Map(); return { ler: (k) => (m.has(k) ? JSON.parse(m.get(k)) : null), pôr: (k, v) => (v === null ? m.delete(k) : m.set(k, JSON.stringify(v))), m }; };
let semente = 0; const aleatorio = (n) => Uint8Array.from({ length: n }, () => (semente = (semente * 1103515245 + 12345) & 0xff));
const PROT = "DEM-20261220-ABCDEFGH", OUTRA = "00000000-0000-4000-a000-00000000b002";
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
  assert.equal(r1.ok, false); assert.equal(r1.pendente, true); assert.equal(g.ler("joana_pendentes:teste").length, 1);
  const r2 = await c.enviarPedido({ projeto: "teste", texto: "Pedido com rede ruim" }); assert.equal(r2.ok, false);
  const r3 = await c.enviarPedido({ projeto: "teste", texto: "Pedido com rede ruim" }); assert.equal(r3.ok, true);
  assert.equal(new Set(s.chamadas.map((x) => x.corpo.pedido_id)).size, 1); assert.equal(s.vistos.size, 1);
  assert.equal(g.ler("joana_pendentes:teste"), null);
});

test("C03 recarregar a página: um cliente NOVO com a mesma memória retoma o pendente com o mesmo pedido_id", async () => {
  const s = servidor({ falhas: 1 }), g = memoria();
  await criarCliente({ chamar: s.chamar, guarda: g, aleatorio }).enviarPedido({ projeto: "teste", texto: "Pedido antes do F5" });
  const id1 = g.ler("joana_pendentes:teste")[0].pedido_id;
  const r = await criarCliente({ chamar: s.chamar, guarda: g, aleatorio }).retomar("teste");   // "depois do F5"
  assert.ok(r.ok); assert.equal(s.chamadas.at(-1).corpo.pedido_id, id1);
  assert.equal((await criarCliente({ chamar: s.chamar, guarda: g, aleatorio }).retomar("teste")).nada, true);
});

test("C04 texto diferente = pedido novo; recusa 4xx limpa o pendente; 5xx mantém", async () => {
  const g = memoria(); let st = 422;
  const c = criarCliente({ chamar: async () => ({ status: st, j: { erro: "x" } }), guarda: g, aleatorio });
  assert.equal((await c.enviarPedido({ projeto: "teste", texto: "Um pedido recusado" })).pendente, false); assert.equal(g.ler("joana_pendentes:teste"), null);
  st = 503; assert.equal((await c.enviarPedido({ projeto: "teste", texto: "Um pedido com servidor fora" })).pendente, true); assert.equal(g.ler("joana_pendentes:teste").length, 1);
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

test("C07 escolherCanal: Automático e Joana vão ao canal Joana; Motor só com protocolo (o servidor confere a autorização); SOL nunca", () => {
  assert.equal(escolherCanal({ ia: "auto", projeto: "teste" }).canal, "joana");
  assert.equal(escolherCanal({ ia: "joana", projeto: "teste" }).canal, "joana");
  assert.equal(escolherCanal({ ia: "motor", projeto: "teste" }).canal, "bloqueado");
  assert.equal(escolherCanal({ ia: "motor", projeto: "teste", motorAutorizado: true }).canal, "bloqueado");   // a marca antiga não vale mais (A-3)
  assert.equal(escolherCanal({ ia: "motor", projeto: "teste", protocolo: "DEM-1" }).canal, "bloqueado");
  assert.equal(escolherCanal({ ia: "motor", projeto: "teste", protocolo: PROT }).canal, "motor");
  assert.equal(escolherCanal({ ia: "motor", projeto: "sol", protocolo: PROT }).canal, "pts_sol");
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
  const nv = rpc.v.length;
  for (const d of ["-9", "abc", "1.5", "9".repeat(16)]) assert.equal((await rotaEstudioJoana("GET", `/estudio/v1/pedidos/${PROT}?desde=${d}`, null, U, rpc)).status, 422, d);   // A-10
  assert.equal(rpc.v.length, nv);
  assert.equal((await rotaEstudioJoana("POST", `/estudio/v1/pedidos/${PROT}/motor`, "{}", U, rpc)).status, 404);
  assert.equal((await rotaEstudioJoana("GET", `/estudio/v1/pedidos/xx`, null, U, rpc)).status, 422);
  assert.equal((await rotaEstudioJoana("GET", `/outra`, null, U, rpc)).status, 404);
  const quebra = async () => { throw new Error("banco fora"); };
  assert.equal((await rotaEstudioJoana("GET", `/estudio/v1/pedidos/${PROT}`, null, U, quebra)).status, 503);
  // v5: o único import permitido é o da rota do C-2 (mesma pasta), que por sua vez só importa TIPOS daqui
  const fonte = readFileSync(new URL("../rota/estudio-joana.ts", import.meta.url), "utf8").replace(/\/\/.*$/gm, "")
    .replace('import { rotaAprovacoes, ROTA_APROVACOES, type AssinadorC2 } from "./aprovacoes.ts";', "");
  assert.ok(!/estudio-motor|anthropic|import /.test(fonte));
  const c2 = readFileSync(new URL("../rota/aprovacoes.ts", import.meta.url), "utf8").replace(/\/\/.*$/gm, "");
  assert.deepEqual(c2.match(/^import .*$/gm), ['import type { Resposta, Rpc, Usuario } from "./estudio-joana.ts";']);
  assert.ok(!/estudio-motor|anthropic|Deno\.env/.test(c2));
});


// ---------------- 2ª missão ----------------
const shaHex = (b) => createHash("sha256").update(b).digest("hex");
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from("imagem ficticia")]);
const WEBM = Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.from("audio ficticio")]);

test("C08 A-8: a rede cai no pedido A e a pessoa escreve o B — o A NÃO some: fica na fila, aparece em pendentes() e retomar() envia", async () => {
  let rede = false; const enviados = [];
  const g = memoria(), c = criarCliente({ guarda: g, aleatorio, chamar: async (m, cam, corpo) => { if (!rede) throw new Error("offline"); enviados.push(corpo); return { status: 201, j: { protocolo: "DEM-20261220-" + String(enviados.length).padStart(8, "0") } }; } });
  assert.equal((await c.enviarPedido({ projeto: "teste", texto: "Pedido A importante" })).pendente, true);
  rede = true;
  const b = await c.enviarPedido({ projeto: "teste", texto: "Pedido B diferente" });
  assert.equal(b.ok, true); assert.equal(b.pendentes, 1);                                // a tela avisa: 1 pedido aguardando
  assert.deepEqual(c.pendentes("teste").map((x) => x.texto), ["Pedido A importante"]);
  const r = await c.retomar("teste"); assert.equal(r.ok, true); assert.equal(r.resultados.length, 1);
  assert.deepEqual(enviados.map((x) => x.texto), ["Pedido B diferente", "Pedido A importante"]);
  assert.equal(c.pendentes("teste").length, 0); assert.equal((await c.retomar("teste")).nada, true);
});

test("C09 A-8: vários pendentes por projeto, cada um com o seu pedido_id; o formato antigo (um pendente) é migrado para a fila", async () => {
  const g = memoria(); g.pôr("joana_pendente:teste", { pedido_id: "ped-" + "a".repeat(24), texto: "Pedido de antes da atualização" });
  const s = servidor({ falhas: 2 }), c = criarCliente({ chamar: s.chamar, guarda: g, aleatorio });
  await c.enviarPedido({ projeto: "teste", texto: "Pedido número um" }); await c.enviarPedido({ projeto: "teste", texto: "Pedido número dois" });
  assert.equal(c.pendentes("teste").length, 3); assert.equal(g.ler("joana_pendente:teste"), null);
  const r = await c.retomar("teste"); assert.equal(r.ok, true);
  const ids = s.chamadas.slice(2).map((x) => x.corpo.pedido_id); assert.equal(new Set(ids).size, 3); assert.equal(ids[0], "ped-" + "a".repeat(24));
  // o mesmo texto com espaços diferentes reaproveita o MESMO pendente (A-9 do lado do aparelho)
  const s2 = servidor({ falhas: 1 }), c2 = criarCliente({ chamar: s2.chamar, guarda: memoria(), aleatorio });
  await c2.enviarPedido({ projeto: "teste", texto: "Relatório  semanal de entregas" }); await c2.enviarPedido({ projeto: "teste", texto: "Relatório semanal de entregas " });
  assert.equal(new Set(s2.chamadas.map((x) => x.corpo.pedido_id)).size, 1);
});

test("C10 A-9: mensagem igual em < 2 min volta com confirmar + aviso; reenviar com repetir usa OUTRO idem e manda repetir:true", async () => {
  const chamadas = []; let dup = true;
  const c = criarCliente({ guarda: memoria(), aleatorio, chamar: async (m, cam, corpo) => { chamadas.push(corpo); return { status: 200, j: dup ? { ja_existia: true, provavel_duplicata: true, aviso: "a mesma mensagem foi enviada há menos de 2 minutos" } : { situacao: "aguardando_joana" } }; } });
  const r1 = await c.enviarMensagem(PROT, "sim"); assert.equal(r1.confirmar, true); assert.match(r1.aviso, /2 minutos/);
  dup = false; const r2 = await c.enviarMensagem(PROT, "sim", { repetir: true }); assert.equal(r2.confirmar, undefined);
  assert.equal(chamadas[1].repetir, true); assert.notEqual(chamadas[0].idem, chamadas[1].idem); assert.equal(chamadas[0].repetir, undefined);
});

test("C11 anexos e trabalho pelo cliente: só rotas do Estúdio", async () => {
  const chamadas = [];
  const c = criarCliente({ guarda: memoria(), aleatorio, chamar: async (m, cam, corpo) => { chamadas.push({ m, cam, corpo }); return cam.endsWith("/anexos") ? { status: 201, j: { anexo: { sha256: "f".repeat(64) } } } : { status: 201, j: {} }; } });
  assert.equal((await c.enviarAnexo({ projeto: "teste", nome: "a.png", tipo: "image/png", dados: PNG.toString("base64") })).ok, true);
  assert.equal((await c.ligarTrabalho(PROT, "AGD-20261221-0001")).ok, true);
  assert.deepEqual(chamadas.map((x) => x.cam), ["/estudio/v1/anexos", `/estudio/v1/pedidos/${PROT}/trabalho`]);
});

// armazém falso (Storage privado) e banco falso que responde como o real nas operações usadas pela rota
function armazemFalso() { const m = new Map(), gravados = []; return { m, gravados, gravar: async (c, b) => { gravados.push(c); m.set(c, Uint8Array.from(b)); }, info: async (c) => (m.has(c) ? { tamanho: m.get(c).length } : null), ler: async (c) => m.get(c) }; }
const rpcRota = (membro = true) => { const v = []; const f = async (op, p) => { v.push({ op, p });
  if (op === "pode_enviar") return membro ? { status: 200, pode: true } : { status: 403, erro: "o solicitante não é membro do projeto" };
  if (op === "validar_anexos") return p.anexos[0].origem === "audio" && !String(p.anexos[0].tipo).startsWith("audio/") ? { status: 422, erro: "áudio só com tipo audio/*" } : { status: 200, ok: true };
  if (op === "conversa") return { status: 200, projeto: "teste", eventos: [] };
  if (op === "anexo") return { status: 200, sha256: p.sha256, nome: "a.png", tipo: "image/png", tamanho: PNG.length, caminho: "teste/" + U.id + "/" + p.sha256 };
  return { status: 201 }; }; f.v = v; return f; };

test("R03 item 7: upload de anexo — membro conferido ANTES de gravar, base64, tipo pelo conteúdo, SHA-256 do servidor, sem duplicar", async () => {
  const ar = armazemFalso(), up = (corpo, rpc = rpcRota()) => rotaEstudioJoana("POST", "/estudio/v1/anexos", JSON.stringify(corpo), U, rpc, ar);
  assert.equal((await up({ projeto: "teste", nome: "a.png", tipo: "image/png", dados: PNG.toString("base64") }, rpcRota(false))).status, 403);
  assert.equal(ar.gravados.length, 0);                                                                                   // não-membro nem grava
  assert.equal((await up({ projeto: "teste", nome: "a.png", tipo: "image/png", dados: "%%%" })).status, 422);
  assert.equal((await up({ projeto: "teste", nome: "a.png", tipo: "image/png", dados: WEBM.toString("base64") })).status, 415);   // diz PNG, é áudio
  assert.equal((await up({ projeto: "teste", nome: "x.exe", tipo: "application/x-msdownload", dados: PNG.toString("base64") })).status, 415);
  assert.equal((await up({ projeto: "teste", nome: "a.png", tipo: "image/png", dados: PNG.toString("base64"), solicitante: "outro" })).status, 422);
  assert.equal((await up({ projeto: "teste", nome: "voz.webm", tipo: "image/png", origem: "audio", dados: PNG.toString("base64") })).status, 422);
  const ok = await up({ projeto: "teste", nome: "a.png", tipo: "image/png", dados: PNG.toString("base64"), origem: "imagem_marcada", hash_original: "c".repeat(64) });
  assert.equal(ok.status, 201); assert.equal(ok.corpo.anexo.sha256, shaHex(PNG)); assert.equal(ok.corpo.anexo.tamanho, PNG.length);
  assert.deepEqual(ar.gravados, ["teste/" + U.id + "/" + shaHex(PNG)]);   // B-1: por dono
  await up({ projeto: "teste", nome: "de-novo.png", tipo: "image/png", dados: PNG.toString("base64") }); assert.equal(ar.gravados.length, 1);
  assert.equal((await rotaEstudioJoana("POST", "/estudio/v1/anexos", JSON.stringify({ projeto: "teste", nome: "a.png", tipo: "image/png", dados: PNG.toString("base64") }), U, rpcRota())).status, 503);   // sem Storage ligado
});

test("R04 pedido/mensagem só com anexo que subiu para o MESMO projeto; trabalho; repetir; download conferido pelo SHA-256", async () => {
  const ar = armazemFalso(), rpc = rpcRota(); const sha = shaHex(PNG);
  const desc = { sha256: sha, nome: "a.png", tipo: "image/png", tamanho: PNG.length };
  const ped = (corpo) => rotaEstudioJoana("POST", "/estudio/v1/pedidos", JSON.stringify({ pedido_id: "ped-" + "1".repeat(24), projeto: "teste", texto: "Pedido com anexo fictício", ...corpo }), U, rpc, ar);
  assert.equal((await ped({ anexos: [desc] })).status, 422);                                                             // ainda não subiu
  ar.m.set("demo-cliente/" + U.id + "/" + sha, PNG); assert.equal((await ped({ anexos: [desc] })).status, 422);                      // subiu para OUTRO projeto
  ar.m.set("teste/" + OUTRA + "/" + sha, PNG); assert.equal((await ped({ anexos: [desc] })).status, 422);                   // B-1: arquivo de OUTRA pessoa
  ar.m.set("teste/" + U.id + "/" + sha, PNG);
  assert.equal((await ped({ anexos: [{ ...desc, tamanho: 3 }] })).status, 422);                                          // tamanho não confere
  assert.equal((await ped({ anexos: [desc], trabalho: "AGD-20261221-0001" })).status, 201);
  assert.deepEqual(rpc.v.at(-1).p.anexos, [desc]); assert.equal(rpc.v.at(-1).p.trabalho, "AGD-20261221-0001"); assert.equal(rpc.v.at(-1).p.solicitante, U.id);
  assert.equal((await rotaEstudioJoana("POST", `/estudio/v1/pedidos/${PROT}/mensagens`, JSON.stringify({ idem: "msg-1", texto: "veja", anexos: [desc], repetir: true }), U, rpc, ar)).status, 201);
  assert.deepEqual(rpc.v.slice(-2).map((x) => x.op), ["conversa", "mensagem"]); assert.equal(rpc.v.at(-1).p.repetir, true);
  assert.equal((await rotaEstudioJoana("POST", `/estudio/v1/pedidos/${PROT}/mensagens`, JSON.stringify({ idem: "msg-1", texto: "veja", repetir: "sim" }), U, rpc, ar)).status, 422);
  assert.equal((await rotaEstudioJoana("POST", `/estudio/v1/pedidos/${PROT}/trabalho`, JSON.stringify({ trabalho: "AGD-20261221-0001" }), U, rpc, ar)).status, 201);
  assert.equal(rpc.v.at(-1).op, "ligar_trabalho");
  const g = await rotaEstudioJoana("GET", `/estudio/v1/pedidos/${PROT}/anexos/${sha}`, null, U, rpc, ar);
  assert.equal(g.status, 200); assert.equal(Buffer.from(g.corpo.dados, "base64").equals(PNG), true); assert.equal("caminho" in g.corpo, false);
  ar.m.set("teste/" + U.id + "/" + sha, Buffer.from("adulterado"));
  assert.equal((await rotaEstudioJoana("GET", `/estudio/v1/pedidos/${PROT}/anexos/${sha}`, null, U, rpc, ar)).status, 502);
});

// zod falso: só registra a forma (o MCP real usa zod 3.25.76)
const zf = new Proxy({}, { get: () => (..._a) => zf });
test("M01 ferramentas da Joana: leitura com leitor joana; só responder/encaminhar escrevem; resposta repetida = mesmo idem", async () => {
  const regs = [], chamadas = [];
  ferramentasJoanaEstudio((nome, _d, _s, fn, escrita = false) => regs.push({ nome, fn, escrita }), zf, async (op, p) => { chamadas.push({ op, p }); return { status: 200, itens: [] }; });
  assert.deepEqual(regs.map((r) => [r.nome, r.escrita]), [["estudio_caixa", false], ["estudio_pedido", false], ["estudio_responder", true], ["estudio_anexo", false],
    ["estudio_recebimento", true], ["estudio_tratar", true], ["estudio_recebimento_situacao", false], ["estudio_tempos", false]]);   // v5.2: recebimento/1
  await regs[1].fn({ protocolo: PROT }); assert.deepEqual(chamadas.at(-1), { op: "conversa", p: { protocolo: PROT, leitor: "joana" } });
  await regs[2].fn({ protocolo: PROT, texto: "Recebido." }); await regs[2].fn({ protocolo: PROT, texto: " Recebido. " });
  assert.equal(chamadas.at(-1).p.idem, chamadas.at(-2).p.idem); assert.match(chamadas.at(-1).p.idem, /^jna-[0-9a-f]{24}$/);
  assert.notEqual(await idemPadrao(PROT, "a"), await idemPadrao(PROT, "b"));
  await regs[3].fn({ protocolo: PROT, sha256: "a".repeat(64) }); assert.equal(chamadas.at(-1).p.leitor, "joana");
  await assert.rejects(() => { const r = []; ferramentasJoanaEstudio((n, d, s, fn) => r.push(fn), zf, async () => ({ status: 403, erro: "não" })); return r[0]({}); }, /não/);
  const fonte = readFileSync(new URL("../mcp/joana-estudio.ts", import.meta.url), "utf8").replace(/\/\/.*$/gm, "");
  assert.ok(!/autorizar_motor|consumir_motor|estudio-motor|ordem_emitir\(|pts_central/.test(fonte));
});

test("M02 A-1 estudio_encaminhar: tarefa com o protocolo na descrição + vincular; repetir não cria outra; projeto fora do PTS recusa", async () => {
  let tarefas = [], projeto = "teste"; const criadas = [], ops = [];
  const rpc = async (op, p) => { ops.push({ op, p }); if (op === "conversa") return { status: 200, projeto, demanda: 77, tarefas, situacao: "recebido" };
    if (op === "vincular") { tarefas = [p.tarefa]; return { status: 201, situacao: "encaminhado" }; }
    if (op === "guarda_maestro") return { status: 200, ok: true, visual: false };   // v5: pedido sem demanda visual — a guarda não se aplica
    return { status: 200 }; };
  const regs = {}; ferramentasJoanaEstudio((n, _d, _s, fn, e) => (regs[n] = { fn, e }), zf, rpc, { criarTarefa: async (p) => { criadas.push(p); return { status: 201, tarefa: "TSK-20261220-AAAAAA" }; } });
  assert.equal(regs.estudio_encaminhar.e, true);
  const a = { protocolo: PROT, titulo: "Relatório semanal", descricao: "detalhes", executor: "dev1-claude", revisor: "revisor-auto" };
  const r = await regs.estudio_encaminhar.fn(a);
  assert.equal(r.tarefa, "TSK-20261220-AAAAAA"); assert.equal(criadas.length, 1);
  assert.match(criadas[0].descricao, new RegExp(PROT)); assert.equal(criadas[0].demanda, 77); assert.equal(criadas[0].projeto, "teste");
  assert.deepEqual(ops.at(-1), { op: "vincular", p: { protocolo: PROT, tarefa: "TSK-20261220-AAAAAA" } });
  assert.equal((await regs.estudio_encaminhar.fn(a)).ja_encaminhado, true); assert.equal(criadas.length, 1);   // o ChatGPT repetiu
  await regs.estudio_encaminhar.fn({ ...a, nova: true }); assert.equal(criadas.length, 2);
  tarefas = []; projeto = "demo-cliente"; await assert.rejects(() => regs.estudio_encaminhar.fn(a), /só teste, sol e iap/); assert.equal(criadas.length, 2);
});

test("M03 item 7 estudio_anexo: imagem volta como IMAGEM conferida pelo SHA-256; adulterada = erro; áudio = só a transcrição", async () => {
  const sha = shaHex(PNG); let guardado = PNG, meta = { status: 200, sha256: sha, nome: "m.png", tipo: "image/png", tamanho: PNG.length, origem: "imagem_marcada", caminho: "teste/" + sha };
  const brutos = {}; ferramentasJoanaEstudio(() => {}, zf, async () => meta, { lerAnexo: async () => Uint8Array.from(guardado), regBruto: (n, _d, _s, fn) => (brutos[n] = fn) });
  const r = await brutos.estudio_anexo({ protocolo: PROT, sha256: sha });
  assert.equal(r.content[1].type, "image"); assert.equal(r.content[1].mimeType, "image/png"); assert.equal(Buffer.from(r.content[1].data, "base64").equals(PNG), true);
  guardado = Buffer.from("adulterado"); assert.equal((await brutos.estudio_anexo({ protocolo: PROT, sha256: sha })).isError, true);
  meta = { status: 200, sha256: "b".repeat(64), nome: "voz.webm", tipo: "audio/webm", tamanho: 9, origem: "audio", duracao_s: 4, transcricao: "trocar a cor do botão", caminho: "teste/" + "b".repeat(64) };
  const a = await brutos.estudio_anexo({ protocolo: PROT, sha256: "b".repeat(64) });
  assert.equal(a.content.length, 1); assert.match(a.content[0].text, /trocar a cor do botão/);
});

test("G01 guarda do Motor v4 (A-2/A-3, M-4, B-2, N-2): sem protocolo NUNCA; SOL nunca; passkey conferida com a chave fixada; conferir não consome", async () => {
  const vistos = [], autoriz = [];
  const banco = (lista, contrato = "estudio_joana/4") => ({ autorizacoes: async (p) => (autoriz.push(p), { contrato, autorizacoes: lista.map((a) => ({ usados: 0, ...a })) }),
    consumir: async (p) => (vistos.push(p), { pode: true, restante: 0, usados: 1 }) });
  const sim = banco([]), cai = { autorizacoes: async () => { throw new Error("x"); }, consumir: async () => ({ pode: true }) };
  assert.equal((await motorPodeReceber({ projeto: "teste", texto: "x" }, sim)).status, 428);
  assert.equal((await motorPodeReceber({ projeto: "teste", texto: "x", autorizacao_motor: "explicita" }, sim)).status, 428);   // A-3: a marca não vale
  assert.equal((await motorPodeReceber({ projeto: "teste", texto: "x", protocolo: "" , autorizacao_motor: "explicita" }, sim)).status, 428);
  assert.equal((await motorPodeReceber({ projeto: "sol", texto: "x", protocolo: PROT }, sim)).status, 403);
  assert.equal((await motorPodeReceber({ texto: "x", protocolo: PROT }, sim)).status, 422);
  assert.equal((await motorPodeReceber({ projeto: "teste", texto: "x", protocolo: "DEM-1" }, sim)).status, 422);
  assert.equal((await motorPodeReceber({ projeto: "teste", texto: "  ", protocolo: PROT }, sim)).status, 400);
  assert.equal((await motorPodeReceber({ projeto: "teste", texto: "x", protocolo: PROT, uso: "a b" }, sim)).status, 422);
  assert.equal(autoriz.length, 0);                                                                    // nada disso chega ao banco
  assert.equal((await motorPodeReceber({ projeto: "teste", texto: "x", protocolo: PROT }, sim)).status, 403);     // sem autorização
  assert.equal((await motorPodeReceber({ projeto: "teste", texto: "x", protocolo: PROT }, cai)).status, 503);     // banco fora = recusa
  assert.equal((await motorPodeReceber({ projeto: "teste", texto: "x", protocolo: PROT }, banco([], "estudio_joana/2"))).status, 503);   // SQL antigo = recusa
  assert.equal((await motorPodeReceber({ projeto: "teste", texto: "x", protocolo: PROT }, banco([], "estudio_joana/3"))).status, 503);   // v3 (sem N-1/N-2) = recusa
  // autorização com corpo certo mas SEM assinatura válida (gravada por quem tem service_role): recusada, nada consumido (M-4)
  const texto = "gerar relatório", corpo = `ESTUDIO-MOTOR-AUTORIZA/2 ${PROT} teste ${shaHex(Buffer.from(texto))} 1 1 ${new Date().toISOString()}`;
  const forjada = { id: 7, corpo, assinatura: { ...assinarPasskey(corpo), assinatura: assinarPasskey("outro corpo").assinatura }, restante: 1 };
  assert.equal((await motorPodeReceber({ projeto: "teste", texto, protocolo: PROT }, banco([forjada]), CHAVE_TESTE)).status, 403);
  const deOutro = { id: 8, corpo, assinatura: assinarPasskey(corpo, { chave: outraChave() }), restante: 1 };
  assert.equal((await motorPodeReceber({ projeto: "teste", texto, protocolo: PROT }, banco([deOutro]), CHAVE_TESTE)).status, 403);
  assert.equal((await motorPodeReceber({ projeto: "teste", texto, protocolo: PROT }, banco([{ id: 9, corpo, assinatura: assinarPasskey(corpo), restante: 1 }]))).status, 403);   // chave fixada do Renato ≠ chave de teste
  const outroTexto = { id: 10, corpo: corpo.replace(shaHex(Buffer.from(texto)), "f".repeat(64)), assinatura: null, restante: 1 };
  outroTexto.assinatura = assinarPasskey(outroTexto.corpo);
  assert.equal((await motorPodeReceber({ projeto: "teste", texto, protocolo: PROT }, banco([outroTexto]), CHAVE_TESTE)).status, 403);
  assert.equal(vistos.length, 0);
  // válida: conferir NÃO consome; consumir leva a MESMA autorização, o texto cortado como o Motor e o uso
  const boa = { id: 11, corpo, assinatura: assinarPasskey(corpo), restante: 1 };
  const c = await conferirMotor({ projeto: "teste", texto: "  gerar relatório \n", protocolo: PROT, uso: "tentativa-0001" }, banco([forjada, boa]), CHAVE_TESTE);
  assert.equal(c.ok, true); assert.equal(c.autorizacao, 11); assert.equal(vistos.length, 0);
  const v = await consumirMotor(c, banco([]));
  assert.equal(v.ok, true); assert.deepEqual(vistos[0], { protocolo: PROT, projeto: "teste", texto: "gerar relatório", uso: "tentativa-0001", autorizacao: 11 });
  const c2 = await conferirMotor({ projeto: "teste", texto, protocolo: PROT }, banco([boa]), CHAVE_TESTE); assert.match(c2.uso, /^uso-[0-9a-f]{24}$/);
  assert.equal((await consumirMotor(c2, { consumir: async () => ({ pode: false, motivo: "usos esgotados" }) })).status, 403);   // corrida perdida
  assert.equal((await consumirMotor(c2, { consumir: async () => { throw new Error("x"); } })).status, 503);
});

test("G02 Motor implantável (I-1, N-1): implantada 59075ff + só 8 linhas da guarda; continuar guardado; a guarda vem ANTES das chaves e o consumo DEPOIS do 409 (B-2); chave fixada = custódia", () => {
  const ix = readFileSync(new URL("../implantacao/estudio-motor/index.ts", import.meta.url), "utf8");
  const p = readFileSync(new URL("../implantacao/estudio-motor/guarda-sobre-59075ff.patch", import.meta.url), "utf8");
  assert.ok(!/^-(?!--)/m.test(p), "o patch só acrescenta linhas"); assert.equal(p.split("\n").filter((l) => /^\+(?!\+\+)/.test(l)).length, 8);
  const i = (t) => { const k = ix.indexOf(t); assert.ok(k > 0, t); return k; };
  assert.ok(i("conferirMotor(b, banco)") < i("if (!CHAVE_IA || !GH)"));
  assert.ok(i("ainda está trabalhando no pedido anterior") < i("consumirMotor(au, banco)"));
  assert.ok(i("consumirMotor(au, banco)") < i('sb.from("pedidos").insert'));
  assert.ok(i("consumirMotor(au, banco)") < i("EdgeRuntime.waitUntil(trabalhar(id))"));
  assert.ok(i("vincularMotor(uso, id, banco)") < i("EdgeRuntime.waitUntil(trabalhar(id))"));                      // N-1: o uso fica ligado ao pedido do Motor
  assert.ok(i("conferirContinuacao(") < i("trabalhar(Number(b.pedido), true)"));                                  // N-1: "continuar" passa pela guarda
  assert.equal(ix.split("trabalhar(").length - 1, 3);
  assert.ok(ix.includes("if (!c.ok) return J({ erro: c.erro }, c.status); }") && ix.includes("if (!vin.ok) return J({ erro: vin.erro }, vin.status);"));   // as recusas N-1 respondem                                                              // definição + pedido + continuar: nenhum outro caminho
  assert.match(ix, /from "\.\.\/\.\.\/motor\/guarda-motor\.ts"/);
  for (const [c, f] of [["59075ff", "supabase/functions/estudio-motor/index.ts"]]) {
    let orig; try { orig = execSync(`git show ${c}:${f}`, { encoding: "utf8", cwd: fileURLToPath(new URL("../..", import.meta.url)) }); } catch { continue; }
    const sem = ix.split("\n").filter((l) => !/D4 · Demanda 20/.test(l) && !/^\s*if \(!(au|uso)\.ok\) return J/.test(l) && !/const banco = bancoPeloSupabase/.test(l)).join("\n");
    assert.equal(sem, orig);
  }
  const g = readFileSync(new URL("../motor/guarda-motor.ts", import.meta.url), "utf8");
  assert.match(g, /from "\.\.\/\.\.\/custodia\/ordens-core\.mjs"/);                       // núcleo único, sem cópia
  let fix = null; try { fix = JSON.parse(execSync("git show 96b1317:custodia/renato-passkey.json", { encoding: "utf8", cwd: fileURLToPath(new URL("../..", import.meta.url)) })); } catch { }
  if (fix) for (const k of ["credencial", "spki", "rp"]) assert.equal(CHAVE_RENATO[k], fix[k], k);
  if (fix) assert.equal(CHAVE_RENATO.origem, fix.origem);
  const mcp = readFileSync(new URL("../../supabase/functions/mcp-estudio-v21/index.ts", import.meta.url), "utf8");
  assert.ok(!mcp.includes("ferramentasJoanaEstudio"));
  const motor = readFileSync(new URL("../../supabase/functions/estudio-motor/index.ts", import.meta.url), "utf8");
  assert.ok(!motor.includes("conferirMotor") && !motor.includes("motorPodeReceber"));               // nada aplicado no código dos outros
});

// ---------------- adaptador do D8 (sol.canal-joana/1) ----------------
function servidorCanal() {
  const pedidos = new Map(), msgs = [], chamadas = []; let fora = false;
  const chamar = async (m, cam, corpo) => {
    chamadas.push({ m, cam, corpo }); if (fora) throw new Error("offline");
    if (cam === "/estudio/v1/anexos") return { status: 201, j: { anexo: { sha256: shaHex(Buffer.from(corpo.dados, "base64")), nome: corpo.nome, tipo: corpo.tipo, tamanho: Buffer.from(corpo.dados, "base64").length, origem: corpo.origem } } };
    if (m === "POST" && cam === "/estudio/v1/pedidos") { if (!pedidos.has(corpo.pedido_id)) pedidos.set(corpo.pedido_id, PROT); return { status: 201, j: { protocolo: PROT } }; }
    if (m === "POST" && cam.endsWith("/trabalho")) return { status: 201, j: { trabalho: corpo.trabalho } };
    if (m === "POST" && cam.endsWith("/mensagens")) { if (!msgs.some((x) => x.idem === corpo.idem)) msgs.push(corpo); return { status: 201, j: {} }; }
    if (m === "GET" && cam.startsWith("/estudio/v1/pedidos?")) return { status: 200, j: { pedidos: [{ protocolo: PROT }] } };
    if (m === "GET" && cam === "/estudio/v1/pedidos") return { status: 200, j: { pedidos: [] } };
    if (m === "GET") return { status: 200, j: { eventos: [
      { seq: 1, tipo: "pedido", autor: "solicitante", texto: "meu pedido", em: "2026-12-20T10:00:00Z" },
      { seq: 2, tipo: "resposta_joana", autor: "joana", texto: "Recebido!", em: "2026-12-20T10:05:00Z" },
      { seq: 3, tipo: "entrega", autor: "maestro", texto: "entregue, commit 1111", em: "2026-12-20T11:00:00Z", ordem: "ORD-1" },
      { seq: 4, tipo: "motor_autorizado", autor: "renato", texto: "x", em: "2026-12-20T11:10:00Z" }] } };
    return { status: 404, j: {} };
  };
  return { chamar, pedidos, msgs, chamadas, cair: (v) => (fora = v) };
}

test("A01 adaptador sol.canal-joana/1: estado, 1ª mensagem vira pedido, seguintes entram na conversa; a mesma chave nunca duplica, nem sem memória", async () => {
  const s = servidorCanal(), g = memoria();
  const canal = () => criarCanalJoanaD4({ cliente: criarCliente({ chamar: s.chamar, guarda: g, aleatorio }), guarda: g });
  const c = canal();
  assert.equal(c.versao, "sol.canal-joana/1"); assert.equal(await c.estado(), "assincrono");
  const r1 = await c.enviar({ projeto: "teste", pessoa: "func01", texto: "Preciso de um relatório semanal", anexos: [], chave: "c0001abcd" });
  assert.equal(r1.protocolo, PROT); assert.ok(Date.parse(r1.recebida_em));
  const idPedido = [...s.pedidos.keys()][0];
  await c.enviar({ projeto: "teste", pessoa: "func01", texto: "com total do mês", anexos: [], chave: "c0002abcd" });
  await c.enviar({ projeto: "teste", pessoa: "func01", texto: "com total do mês", anexos: [], chave: "c0002abcd" });   // a fila do D8 reenviou
  assert.equal(s.msgs.length, 1); assert.equal(s.msgs[0].repetir, true);
  await c.enviar({ projeto: "teste", pessoa: "func01", texto: "Preciso de um relatório semanal", anexos: [], chave: "c0001abcd" });   // 1ª chave reenviada DEPOIS da conversa aberta
  assert.equal(s.msgs.length, 1); assert.equal(s.pedidos.size, 1);                                  // não vira mensagem repetida
  // aparelho sem memória (outra aba): a 1ª chave reenviada dá o MESMO pedido_id
  const g2 = memoria(); const c2 = criarCanalJoanaD4({ cliente: criarCliente({ chamar: s.chamar, guarda: g2, aleatorio }), guarda: g2 });
  await c2.enviar({ projeto: "teste", pessoa: "func01", texto: "Preciso de um relatório semanal", anexos: [], chave: "c0001abcd" });
  assert.equal(s.pedidos.size, 1); assert.equal([...s.pedidos.keys()][0], idPedido);
  await assert.rejects(() => c.enviar({ projeto: "teste", pessoa: "func01", texto: "x", chave: "curta" }), (e) => e.codigo === 422);
  await assert.rejects(() => criarCanalJoanaD4({ cliente: criarCliente({ chamar: s.chamar, guarda: memoria(), aleatorio }), guarda: memoria() }).enviar({ projeto: "teste", pessoa: "p", texto: "oi", chave: "c0003abcd" }), /10 caracteres/);
  s.cair(true); assert.equal(await c.estado(), "indisponivel");
  await assert.rejects(() => c.enviar({ projeto: "teste", pessoa: "func01", texto: "sem rede agora", chave: "c0004abcd" }), (e) => e.offline === true);   // a fila do D8 guarda e reenvia
});

test("A02 adaptador: novidades = respostas da Joana + retornos do Maestro (nunca o que a pessoa escreveu nem eventos internos), filtradas por desde", async () => {
  const s = servidorCanal(), g = memoria(); const c = criarCanalJoanaD4({ cliente: criarCliente({ chamar: s.chamar, guarda: g, aleatorio }), guarda: g });
  const n = await c.novidades({ projeto: "teste", pessoa: "func01" });
  assert.deepEqual(n.map((x) => [x.id, x.de, x.tipo]), [[PROT + "#2", "joana", "resposta_joana"], [PROT + "#3", "joana", "entrega"]]);
  assert.equal(n[0].texto, "Recebido!"); assert.match(n[1].texto, /^Entrega: entregue/); assert.equal(n[1].protocolo, PROT);
  assert.equal((await c.novidades({ projeto: "teste", pessoa: "func01", desde: "2026-12-20T10:05:00Z" })).length, 1);
});

test("A03 adaptador: anexos do D8 sobem pela rota e o SHA-256 tem de bater; D6 (imagem marcada + áudio) vira anexos; trabalho AGD liga ao protocolo", async () => {
  const s = servidorCanal(), g = memoria(); const sha = shaHex(PNG);
  const c = criarCanalJoanaD4({ cliente: criarCliente({ chamar: s.chamar, guarda: g, aleatorio }), guarda: g, lerAnexo: async (h) => (h === sha ? PNG.toString("base64") : h === "e".repeat(64) ? WEBM.toString("base64") : null) });
  await c.enviar({ projeto: "teste", pessoa: "p1", texto: "Veja o print do erro na tela", anexos: [{ nome: "print.png", tipo: "image/png", tamanho: PNG.length, sha256: sha, print: true }], chave: "k0001abcd" });
  assert.equal(s.chamadas.filter((x) => x.cam === "/estudio/v1/anexos").length, 1);
  await assert.rejects(() => c.enviar({ projeto: "teste", pessoa: "p1", texto: "outro", anexos: [{ nome: "x.png", tipo: "image/png", tamanho: 3, sha256: "e".repeat(64) }], chave: "k0002abcd" }), /outro SHA-256/);
  await assert.rejects(() => c.enviar({ projeto: "teste", pessoa: "p1", texto: "outro", anexos: [{ nome: "x.exe", tipo: "application/x-msdownload", tamanho: 3, sha256: sha }], chave: "k0003abcd" }), (e) => e.codigo === 415);
  // D6
  const img = "data:image/png;base64," + PNG.toString("base64"), voz = "data:audio/webm;codecs=opus;base64," + WEBM.toString("base64");
  const pacote = { formato: "sol.aprovacao-visual/1", envios: [{ id: "E1", versao: "V2", hash_original: "sha256:" + "d".repeat(64), imagem: img }] };
  const x = deMensagemD6({ id: "G1", texto: "o botão está fora do lugar", envio: "E1", versao: "V2", audio: { dados: voz, hash: "sha256:..", duracao: 3.4 } }, pacote, { transcricao: "mover o botão para a direita" });
  assert.deepEqual(x.anexos.map((a) => [a.origem, a.tipo]), [["imagem_marcada", "image/png"], ["audio", "audio/webm"]]);
  assert.equal(x.anexos[0].hash_original, "d".repeat(64)); assert.equal(x.anexos[1].duracao_s, 4); assert.equal(x.anexos[1].transcricao, "mover o botão para a direita");
  assert.throws(() => deMensagemD6({ id: "G2", envio: "E1" }, { envios: [{ id: "E1", imagem: "ref:E1" }] }), /com imagens/);
  assert.equal(deDataUrl("data:text/plain,abc"), null);
  await c.enviar({ projeto: "teste", pessoa: "p1", texto: "", d6: { mensagem: { id: "G1", texto: "o botão está fora do lugar", envio: "E1", versao: "V2", audio: { dados: voz, duracao: 3 } }, pacote }, chave: "k0004abcd" });
  const ups = s.chamadas.filter((x) => x.cam === "/estudio/v1/anexos").map((x) => x.corpo.origem); assert.deepEqual(ups.slice(-2), ["imagem_marcada", "audio"]);
  assert.equal(s.msgs.at(-1).anexos.length, 2);
  assert.deepEqual(await c.ligarTrabalho({ projeto: "teste", pessoa: "p1", trabalho: "AGD-20261221-0001" }), { protocolo: PROT, trabalho: "AGD-20261221-0001" });
  assert.equal(s.chamadas.at(-1).cam, `/estudio/v1/pedidos/${PROT}/trabalho`);
});
