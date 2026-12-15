// Testes das correções da ORD-20261215-Z22CPK2T (parecer D3 nota 108) no núcleo JS.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { criarFila, conferirCadeia } from "../fila-core.mjs";
import { criarCanal } from "../comunicacao-core.mjs";

const T0 = Date.parse("2026-12-15T00:00:00Z"), MIN = 60_000;
const sha = (s) => createHash("sha256").update(s).digest("hex");
function cenario(opcoes = {}) { let agora = T0; const f = criarFila(opcoes, () => agora); return { f, passar: (ms) => { agora += ms; } }; }
const ord = (codigo, extra = {}) => ({ codigo, para: "dev1-claude", tipo: "executar", prioridade: "normal", tarefa: "TSK-20261213-DEV102",
  expira_em: new Date(T0 + 10 * 3600_000).toISOString(), pode_executar: true, ...extra });
const fim = new Date(T0 + 11 * 3600_000).toISOString();

test("A1 teto financeiro inválido é recusado (nunca vira NaN e desliga o limite)", () => {
  for (const t of [NaN, "abc", -1, "1e9x", {}, Infinity]) {
    const { f } = cenario();
    assert.equal(f.abrirJanela({ fim, agentes: { "dev1-claude": { teto: 2 } }, tetoUsd: t }).status, 422, String(t));
  }
  assert.throws(() => criarFila({ tetoUsd: "x" }));
  // válido: só aperta; e qualquer custo acima trava
  const { f, passar } = cenario({ tetoUsd: 0 });
  assert.equal(f.abrirJanela({ fim, agentes: { "dev1-claude": { teto: 3 } }, tetoUsd: "0" }).ok, true);
  f.enfileirar(ord("ORD-20261215-AAAA0001")); f.enfileirar(ord("ORD-20261215-AAAA0002"));
  const a = f.proximo("dev1-claude"); f.fase(a.codigo, a.token, "recebida"); f.fase(a.codigo, a.token, "execucao");
  f.registrarCusto(a.codigo, 0.001); f.fase(a.codigo, a.token, "conclusao", "ok");
  passar(10 * MIN); assert.equal(f.proximo("dev1-claude").motivo, "limite de custo");
});

test("A2 intervalo da janela só aperta: 0, negativo, NaN, fração, texto e > 12 h → 422", () => {
  for (const i of [0, -5, NaN, 9, 10.5, "10", 721]) {
    const { f } = cenario();
    assert.equal(f.abrirJanela({ fim, agentes: { "dev1-claude": { teto: 2, intervaloMin: i } } }).status, 422, String(i));
  }
  const { f } = cenario();
  assert.equal(f.abrirJanela({ fim, agentes: { "dev1-claude": { teto: 2, intervaloMin: 30 } } }).ok, true);
  assert.equal(f.janela().agentes["dev1-claude"].intervaloMs, 30 * MIN);
  assert.throws(() => criarFila({ intervaloMinMs: 0 }));
});

test("A3 falha de canal não consome teto nem intervalo; teto 11/intervalo 10 (janela real do D1)", () => {
  const { f, passar } = cenario(); f.abrirJanela({ fim, agentes: { "dev1-claude": { teto: 11, intervaloMin: 10 } } });
  f.enfileirar(ord("ORD-20261215-AAAA0001")); f.enfileirar(ord("ORD-20261215-AAAA0002"));
  let a = f.proximo("dev1-claude"); f.resultadoAcionamento(a.codigo, a.token, { ok: false, status: 503 });
  passar(MIN); a = f.proximo("dev1-claude"); assert.equal(a.codigo, "ORD-20261215-AAAA0001"); assert.equal(a.tentativa, 2);
  f.resultadoAcionamento(a.codigo, a.token, { ok: true, status: 200 });
  for (const x of ["recebida", "execucao", "conclusao"]) f.fase(a.codigo, a.token, x, "ok");
  assert.equal(f.janela().acionamentos["dev1-claude"].length, 1, "só o aceito conta");
  // o intervalo conta do acionamento ACEITO (T0+1min), não da falha
  passar(10 * MIN - 1); assert.equal(f.proximo("dev1-claude").motivo, "intervalo mínimo");
  passar(1); assert.equal(f.proximo("dev1-claude").codigo, "ORD-20261215-AAAA0002");
});

test("A4 fase repetida em ordem encerrada: 200 só com o token que encerrou; sem token ou outro token → 409", () => {
  const { f } = cenario(); f.abrirJanela({ fim, agentes: { "dev1-claude": { teto: 2 } } });
  f.enfileirar(ord("ORD-20261215-AAAA0001"));
  const a = f.proximo("dev1-claude");
  for (const x of ["recebida", "execucao", "conclusao"]) f.fase(a.codigo, a.token, x, "ok");
  assert.equal(f.fase(a.codigo, a.token, "conclusao", "ok").status, 200);
  assert.equal(f.fase(a.codigo, undefined, "conclusao").status, 409);
  assert.equal(f.fase(a.codigo, "outro", "conclusao").status, 409);
  assert.equal(f.fase(a.codigo, a.token, "execucao").status, 200);
  assert.equal(f.fase(a.codigo, a.token, "impedimento", "x").status, 409, "fase nova em ordem encerrada");
});

test("A5 cadeia ancorada: recalcular tudo sem a âncora publicada não passa", () => {
  const ancora = sha("PTS-ORDEM-ANCORA/1|ORD-20261215-AAAA0001|{ord assinada}");
  const { f } = cenario({ ancora }); f.abrirJanela({ fim, agentes: { "dev1-claude": { teto: 2 } } });
  f.enfileirar(ord("ORD-20261215-AAAA0001")); f.proximo("dev1-claude");
  const ev = f.eventos();
  assert.equal(conferirCadeia(ev, ancora).ok, true);
  assert.equal(conferirCadeia(ev).ok, false, "sem a âncora certa a cadeia não confere");
  // falsificador reescreve tudo a partir de zeros: confere consigo mesmo, mas não com a âncora publicada
  const falsa = criarFila({}, () => T0); falsa.abrirJanela({ fim, agentes: { "dev1-claude": { teto: 2 } } });
  falsa.enfileirar(ord("ORD-20261215-AAAA0001")); falsa.proximo("dev1-claude");
  assert.equal(conferirCadeia(falsa.eventos(), ancora).ok, false);
  assert.throws(() => criarFila({ ancora: "xyz" }));
});

test("A9 token do agente: central não cria token, sessão reivindica na 1ª fase, só o dono segue; token antigo não assume trava nova", () => {
  const { f, passar } = cenario({ token: "agente" }); f.abrirJanela({ fim, agentes: { "dev1-claude": { teto: 5 } } });
  for (const n of [1, 2, 3]) f.enfileirar(ord("ORD-20261215-AAAA000" + n));
  const tk = () => randomBytes(16).toString("hex"), s1 = tk(), s2 = tk(), s3 = tk(), s4 = tk();
  const a = f.proximo("dev1-claude");
  assert.equal(a.token, undefined, "o /fire não leva token");
  assert.equal(f.trava("dev1-claude").token, null);
  assert.equal(f.fase(a.codigo, "curto", "recebida").status, 422);
  assert.equal(f.fase(a.codigo, s1, "recebida").status, 201);                 // reivindicou
  assert.equal(f.fase(a.codigo, s2, "sessao_iniciada").status, 403, "segunda sessão não entra");
  assert.ok(f.eventos().some((e) => e.tipo === "trava_reivindicada" && e.token_sha256 === sha(s1)));
  assert.ok(!JSON.stringify(f.eventos()).includes(s1), "o token nunca aparece nos eventos");
  for (const x of ["execucao", "conclusao"]) assert.equal(f.fase(a.codigo, s1, x, "ok").ok, true);
  passar(10 * MIN);
  const b = f.proximo("dev1-claude"); assert.equal(b.codigo, "ORD-20261215-AAAA0002");
  assert.equal(f.fase(b.codigo, s1, "recebida").status, 403, "token antigo não assume o acionamento novo");
  assert.equal(f.fase(b.codigo, s2, "recebida").status, 201);
  for (const x of ["execucao", "conclusao"]) f.fase(b.codigo, s2, x, "ok");
  // sem sessão no prazo → retomada: a trava nova nasce vazia; só uma sessão nova reivindica
  passar(10 * MIN); const c = f.proximo("dev1-claude"); assert.equal(c.codigo, "ORD-20261215-AAAA0003");
  passar(21 * MIN); f.ciclo(); assert.equal(f.trava("dev1-claude"), null);
  const c2 = f.proximo("dev1-claude"); assert.equal(c2.ok, true); assert.equal(c2.tentativa, 2);
  assert.equal(f.fase(c2.codigo, s2, "recebida").status, 403);
  assert.equal(f.fase(c2.codigo, s3, "recebida").status, 201);
  assert.equal(f.fase(c2.codigo, s4, "execucao").status, 403);
  // resultado do /fire no modo agente é pela tentativa (sem token)
  assert.equal(f.resultadoAcionamento(c2.codigo, 1, { ok: true }).ok, false, "tentativa antiga não confere");
});

test("A8 pergunta igual pode ser repetida depois de respondida; enquanto aberta continua idempotente; chave explícita manda", () => {
  let t = T0; const c = criarCanal({}, () => t);
  const P = { tarefa: "TSK-20261213-DEV102", seq: 7, evento: "nota" };
  const q = { de: "central", para: "dev1-claude", tipo: "pergunta", texto: "qual o commit?" };
  const m1 = c.enviar(q); assert.equal(c.enviar(q).id, m1.id);
  c.confirmar(m1.id, "dev1-claude"); c.responder(m1.id, "dev1-claude", "abc", P);
  const m2 = c.enviar(q); assert.equal(m2.status, 201); assert.notEqual(m2.id, m1.id, "nova pergunta igual depois da resposta");
  assert.equal(c.enviar(q).id, m2.id);
  const k1 = c.enviar({ ...q, texto: "outra", chave: "k-1" }); assert.equal(k1.status, 201);
  assert.equal(c.enviar({ ...q, texto: "outra", chave: "k-1" }).id, k1.id);
  assert.equal(c.enviar({ ...q, texto: "diferente", chave: "k-1" }).status, 422);
});

test("A6 (núcleo) verificador PTS opcional recusa referência inventada", () => {
  const reais = new Set(["TSK-20261213-DEV102#7"]);
  const c = criarCanal({ conferirPts: (p) => reais.has(p.tarefa + "#" + p.seq) }, () => T0);
  const m = c.enviar({ de: "central", para: "dev1-claude", tipo: "pergunta", texto: "x?" }); c.confirmar(m.id, "dev1-claude");
  assert.equal(c.responder(m.id, "dev1-claude", "r", { tarefa: "TSK-20261213-DEV102", seq: 999, evento: "nota" }).status, 422);
  assert.equal(c.responder(m.id, "dev1-claude", "r", { tarefa: "TSK-20261213-DEV102", seq: 7, evento: "nota" }).status, 201);
});
