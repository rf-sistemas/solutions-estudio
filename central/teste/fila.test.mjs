import { test } from "node:test";
import assert from "node:assert/strict";
import { criarFila, conferirCadeia } from "../fila-core.mjs";

const T0 = Date.parse("2026-12-15T00:00:00Z"), MIN = 60_000;
function cenario(opcoes = {}) {
  let agora = T0; const rel = () => agora;
  const f = criarFila(opcoes, rel);
  return { f, passar: (ms) => { agora += ms; }, agora: () => agora };
}
const ord = (codigo, extra = {}) => ({ codigo, para: "dev1-claude", tipo: "executar", prioridade: "normal", tarefa: "TSK-20261213-DEV102",
  expira_em: new Date(T0 + 10 * 3600_000).toISOString(), pode_executar: true, ...extra });
const janela = (f, extra = {}) => f.abrirJanela({ id: "J1", fim: new Date(T0 + 11 * 3600_000).toISOString(), agentes: { "dev1-claude": { teto: 5, intervaloMin: 10 } }, ...extra });

test("F1 exclusão mútua: uma ordem por agente; a segunda espera a liberação", () => {
  const { f, passar } = cenario(); janela(f);
  f.enfileirar(ord("ORD-20261215-AAAA0001")); f.enfileirar(ord("ORD-20261215-AAAA0002"));
  const a = f.proximo("dev1-claude"); assert.equal(a.ok, true); assert.equal(a.codigo, "ORD-20261215-AAAA0001");
  const b = f.proximo("dev1-claude"); assert.equal(b.ok, false); assert.equal(b.motivo, "agente ocupado");
  passar(30 * MIN);   // mesmo com o intervalo vencido, continua ocupado
  assert.equal(f.proximo("dev1-claude").motivo, "agente ocupado");
});

test("F2 liberação após conclusão, só com o token da trava, fases em ordem", () => {
  const { f, passar } = cenario(); janela(f);
  f.enfileirar(ord("ORD-20261215-AAAA0001")); f.enfileirar(ord("ORD-20261215-AAAA0002"));
  const a = f.proximo("dev1-claude");
  assert.equal(f.fase(a.codigo, "token-falso", "recebida").status, 403);
  assert.equal(f.fase(a.codigo, a.token, "conclusao").status, 409);     // fora de ordem
  for (const x of ["recebida", "sessao_iniciada", "execucao", "conclusao"]) assert.equal(f.fase(a.codigo, a.token, x).ok, true, x);
  assert.equal(f.trava("dev1-claude"), null);
  assert.equal(f.estado(a.codigo).estado, "concluida");
  passar(10 * MIN);
  const b = f.proximo("dev1-claude"); assert.equal(b.ok, true); assert.equal(b.codigo, "ORD-20261215-AAAA0002");
  // token antigo não mexe na ordem nova
  assert.equal(f.fase(b.codigo, a.token, "recebida").status, 403);
});

test("F2 impedimento do agente também libera a fila", () => {
  const { f } = cenario(); janela(f);
  f.enfileirar(ord("ORD-20261215-AAAA0001"));
  const a = f.proximo("dev1-claude"); f.fase(a.codigo, a.token, "recebida");
  assert.equal(f.fase(a.codigo, a.token, "impedimento", "repositório fora do ambiente").ok, true);
  assert.equal(f.trava("dev1-claude"), null); assert.equal(f.estado(a.codigo).estado, "impedida");
});

test("F3 retry limitado com espera crescente e impedimento na última falha (parâmetros reais: teto 2, intervalo 10 min — D3 nota 108)", () => {
  const { f, passar } = cenario({ maxTentativas: 3 }); janela(f, { agentes: { "dev1-claude": { teto: 2, intervaloMin: 10 } } });
  f.enfileirar(ord("ORD-20261215-AAAA0001"));
  let a = f.proximo("dev1-claude"); let r = f.resultadoAcionamento(a.codigo, a.token, { ok: false, status: 503 });
  assert.equal(r.novaTentativaEm - T0, 1 * MIN); assert.equal(f.trava("dev1-claude"), null);
  assert.equal(f.proximo("dev1-claude").motivo, "fila vazia");          // ainda na espera
  passar(1 * MIN); a = f.proximo("dev1-claude"); assert.equal(a.ok, true, "a falha não abre o intervalo de 10 min (A3)"); assert.equal(a.tentativa, 2);
  r = f.resultadoAcionamento(a.codigo, a.token, { ok: false, status: 429 }); assert.equal(r.novaTentativaEm - (T0 + MIN), 2 * MIN);
  passar(2 * MIN); a = f.proximo("dev1-claude"); assert.equal(a.ok, true, "com teto 2 a 3ª tentativa não vira 'teto' (A3)"); assert.equal(a.tentativa, 3);
  r = f.resultadoAcionamento(a.codigo, a.token, { ok: false, status: 500 }); assert.equal(r.impedida, true);
  assert.equal(f.estado(a.codigo).estado, "impedida");
  assert.ok(f.eventos().some((e) => e.tipo === "impedimento" && /falhou 3 vezes/.test(e.motivo)));
  assert.equal(f.janela().acionamentos["dev1-claude"].length, 0, "falha de canal não consome teto");
  assert.equal(f.janela().falhas["dev1-claude"], 3);
});

test("F4 idempotência: mesma chave e conteúdo devolve a mesma entrada; conteúdo diferente é recusado; fase repetida não duplica", () => {
  const { f } = cenario(); janela(f);
  assert.equal(f.enfileirar(ord("ORD-20261215-AAAA0001"), "k1").status, 201);
  const de_novo = f.enfileirar(ord("ORD-20261215-AAAA0001"), "k1"); assert.equal(de_novo.status, 200); assert.equal(de_novo.repetida, true);
  assert.equal(f.enfileirar(ord("ORD-20261215-AAAA0001", { prioridade: "alta" }), "k1").status, 422);
  assert.equal(f.enfileirar(ord("ORD-20261215-AAAA0001"), "k2").status, 409);
  const a = f.proximo("dev1-claude"); f.fase(a.codigo, a.token, "recebida");
  const n = f.eventos().length;
  assert.equal(f.fase(a.codigo, a.token, "recebida").repetida, true); assert.equal(f.eventos().length, n);
  assert.equal(a.idempotencyKey, "ORD-20261215-AAAA0001-t1");
});

test("F4 ordem não conferida pela ponte nunca entra", () => {
  const { f } = cenario();
  assert.equal(f.enfileirar(ord("ORD-20261215-AAAA0001", { pode_executar: false })).status, 403);
  assert.equal(f.enfileirar({ codigo: "x" }).status, 422);
});

test("prioridade: máxima antes de normal; mesma prioridade por chegada", () => {
  const { f } = cenario(); janela(f);
  f.enfileirar(ord("ORD-20261215-AAAA0001")); f.enfileirar(ord("ORD-20261215-AAAA0002", { prioridade: "maxima" })); f.enfileirar(ord("ORD-20261215-AAAA0003"));
  assert.equal(f.proximo("dev1-claude").codigo, "ORD-20261215-AAAA0002");
});

test("F5 sem janela aberta ou agente fora da janela: impedimento registrado (nunca silencioso)", () => {
  const { f } = cenario();
  f.enfileirar(ord("ORD-20261215-AAAA0001"));
  assert.equal(f.proximo("dev1-claude").impedida, "ORD-20261215-AAAA0001");
  janela(f); f.enfileirar(ord("ORD-20261215-BBBB0001", { para: "desenvolvedor-2" }));
  assert.equal(f.proximo("desenvolvedor-2").motivo, "agente fora da janela");
  assert.equal(f.eventos().filter((e) => e.tipo === "impedimento").length, 2);
});

test("F5 janela: no máximo 12 h, uma por vez, teto 1..12; fecha sozinha no fim sem ordem andando", () => {
  const { f, passar } = cenario();
  assert.equal(f.abrirJanela({ fim: new Date(T0 + 13 * 3600_000).toISOString(), agentes: { "dev1-claude": { teto: 2 } } }).status, 422);
  assert.equal(f.abrirJanela({ fim: new Date(T0 + 3600_000).toISOString(), agentes: { "dev1-claude": { teto: 50 } } }).status, 422);
  assert.equal(f.abrirJanela({ fim: new Date(T0 + 3600_000).toISOString(), agentes: { "dev1-claude": { teto: 2 } } }).ok, true);
  assert.equal(f.abrirJanela({ fim: new Date(T0 + 3600_000).toISOString(), agentes: { "dev1-claude": { teto: 2 } } }).status, 409);
  passar(3600_000); f.ciclo(); assert.equal(f.janela().encerrada, true);
});

test("F5 teto da janela e intervalo mínimo (espera registrada; retomada isenta mas conta no teto)", () => {
  const { f, passar } = cenario(); janela(f, { agentes: { "dev1-claude": { teto: 2, intervaloMin: 10 } } });
  f.enfileirar(ord("ORD-20261215-AAAA0001")); f.enfileirar(ord("ORD-20261215-AAAA0002")); f.enfileirar(ord("ORD-20261215-AAAA0003"));
  let a = f.proximo("dev1-claude"); for (const x of ["recebida", "execucao", "conclusao"]) f.fase(a.codigo, a.token, x);
  const w = f.proximo("dev1-claude"); assert.equal(w.motivo, "intervalo mínimo");
  assert.equal(f.eventos().filter((e) => e.tipo === "aguardando").length, 1);
  f.proximo("dev1-claude"); assert.equal(f.eventos().filter((e) => e.tipo === "aguardando").length, 1);   // não repete o aviso
  passar(10 * MIN); a = f.proximo("dev1-claude"); assert.equal(a.codigo, "ORD-20261215-AAAA0002");
  for (const x of ["recebida", "execucao", "conclusao"]) f.fase(a.codigo, a.token, x);
  passar(10 * MIN); const t = f.proximo("dev1-claude"); assert.equal(t.motivo, "teto"); assert.equal(f.estado("ORD-20261215-AAAA0003").estado, "impedida");
});

test("F5 retomada automática 1x (isenta do intervalo, conta no teto), depois impedimento", () => {
  const { f, passar } = cenario(); janela(f, { agentes: { "dev1-claude": { teto: 3, intervaloMin: 60 } } });
  f.enfileirar(ord("ORD-20261215-AAAA0001"));
  f.proximo("dev1-claude"); passar(21 * MIN); f.ciclo();
  assert.equal(f.estado("ORD-20261215-AAAA0001").estado, "pendente"); assert.equal(f.trava("dev1-claude"), null);
  const b = f.proximo("dev1-claude"); assert.equal(b.ok, true, "retomada não espera o intervalo de 60 min");
  assert.equal(f.janela().acionamentos["dev1-claude"].length, 2);
  passar(21 * MIN); f.ciclo(); assert.equal(f.estado("ORD-20261215-AAAA0001").estado, "impedida");
});

test("F5 validade: menos de 25 min não aciona; vencida na fila vira impedimento", () => {
  const { f, passar } = cenario(); janela(f);
  f.enfileirar(ord("ORD-20261215-AAAA0001", { expira_em: new Date(T0 + 20 * MIN).toISOString() }));
  assert.equal(f.proximo("dev1-claude").motivo, "validade insuficiente");
  f.enfileirar(ord("ORD-20261215-AAAA0002", { para: "desenvolvedor-3", expira_em: new Date(T0 + 5 * MIN).toISOString() }));
  passar(6 * MIN); assert.deepEqual(f.ciclo(), ["ORD-20261215-AAAA0002"]);
});

test("F5 limite financeiro: padrão US$ 0; qualquer custo trava novos acionamentos; a janela não afrouxa o teto", () => {
  const { f, passar } = cenario(); janela(f, { tetoUsd: 50 });
  assert.equal(f.janela().tetoUsd, 0);
  f.enfileirar(ord("ORD-20261215-AAAA0001")); f.enfileirar(ord("ORD-20261215-AAAA0002"));
  const a = f.proximo("dev1-claude"); f.fase(a.codigo, a.token, "recebida"); f.fase(a.codigo, a.token, "execucao");
  f.registrarCusto(a.codigo, 0.01); f.fase(a.codigo, a.token, "conclusao");
  passar(10 * MIN); assert.equal(f.proximo("dev1-claude").motivo, "limite de custo");
  assert.ok(f.eventos().some((e) => e.tipo === "limite_custo"));
});

test("execução sem sinal no prazo libera a fila; sinal renova o prazo", () => {
  const { f, passar } = cenario(); janela(f);
  f.enfileirar(ord("ORD-20261215-AAAA0001"));
  const a = f.proximo("dev1-claude"); f.fase(a.codigo, a.token, "recebida"); f.fase(a.codigo, a.token, "execucao");
  passar(80 * MIN); f.sinal(a.codigo, a.token); passar(80 * MIN); f.ciclo(); assert.equal(f.estado(a.codigo).estado, "em_execucao");
  passar(11 * MIN); f.ciclo(); assert.equal(f.estado(a.codigo).estado, "impedida"); assert.equal(f.trava("dev1-claude"), null);
});

test("F7 eventos com cadeia de hash; adulteração é detectada", () => {
  const { f } = cenario(); janela(f); f.enfileirar(ord("ORD-20261215-AAAA0001")); f.proximo("dev1-claude");
  const ev = f.eventos(); assert.equal(conferirCadeia(ev).ok, true);
  ev[1].agente = "desenvolvedor-2"; assert.equal(conferirCadeia(ev).ok, false);
});
