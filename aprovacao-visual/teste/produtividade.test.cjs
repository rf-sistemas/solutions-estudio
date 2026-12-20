// D6 · Demanda nº 20, etapa 7 — regras da prévia de produtividade (sem tela) e anotação por marcação no núcleo da marcação.
// Uso: node --test aprovacao-visual/teste/produtividade.test.cjs
const { test } = require("node:test");
const assert = require("node:assert/strict");
const P = require("../produtividade/produtividade-core.js");
const C = require("../prototipo/aprovacao-core.js");

test("Q01 atalhos: padrão = os que já existiam + os novos; letra/algarismo, sem repetir, sem tecla reservada; vazio permitido", () => {
  const v = P.validarAtalhos({});
  assert.equal(v.ok, true);
  for (const [a, k] of Object.entries({ caneta: "p", seta: "a", retangulo: "r", circulo: "c", texto: "t", borracha: "e", mao: "h" })) assert.equal(v.mapa[a], k);
  assert.equal(P.validarAtalhos({ caneta: "K" }).mapa.caneta, "k");
  const conf = P.validarAtalhos({ caneta: "k", seta: "k" }); assert.equal(conf.ok, false); assert.match(conf.erros[0].motivo, /Caneta/);
  for (const k of ["m", "f", "v", "0", "1", "+", "-", " "]) assert.equal(P.validarAtalhos({ caneta: k }).ok, false, "reservada " + JSON.stringify(k));
  assert.equal(P.validarAtalhos({ caneta: "ç" }).ok, false); assert.equal(P.validarAtalhos({ caneta: "ab" }).ok, false);
  const vazio = P.validarAtalhos({ lupa: "" }); assert.equal(vazio.ok, true); assert.equal(P.acaoDaTecla(vazio.mapa, ""), null);
  assert.equal(P.acaoDaTecla(v.mapa, "L"), "lupa"); assert.equal(P.acaoDaTecla(v.mapa, "x"), null);
});

test("Q02 palma: caneta encostada/pairando, janela depois da caneta e contato largo são palma; dedo normal e mouse passam", () => {
  const t = (o) => ({ tipo: "touch", em: 10000, largura: 8, altura: 8, ...o });
  assert.equal(P.classificarToque(t(), {}), "aceitar");
  assert.equal(P.classificarToque({ tipo: "mouse" }, { canetaEncostada: true }), "aceitar");
  assert.equal(P.classificarToque(t(), { canetaEncostada: true }), "palma");
  assert.equal(P.classificarToque(t(), { canetaPerto: true }), "palma");
  assert.equal(P.classificarToque(t(), { ultimaCaneta: 10000 - 599 }), "palma");
  assert.equal(P.classificarToque(t(), { ultimaCaneta: 10000 - 601 }), "aceitar");
  assert.equal(P.classificarToque(t({ largura: 44 }), { penVista: true }), "palma");
  assert.equal(P.classificarToque(t({ largura: 41, altura: 40 }), { penVista: true }), "palma", "área ≥ 1600 px²");
  assert.equal(P.classificarToque(t({ largura: 30, altura: 24 }), { penVista: true }), "aceitar", "E7-6: dedo de 30 px (≈ 8 mm) não é palma");
  assert.equal(P.classificarToque(t({ largura: 50 }), { penVista: false }), "aceitar", "sem S Pen, dedo largo ainda é dedo");
  // calibragem do P-06: só números dentro da faixa segura
  const L = P.calibrar({ LARGURA_PX: 36, AREA_PX2: "x", JANELA_MS: 99999 });
  assert.deepEqual([L.LARGURA_PX, L.AREA_PX2, L.JANELA_MS], [36, 1600, 600]);
  assert.equal(P.classificarToque(t({ largura: 36 }), { penVista: true }, L), "palma");
});

test("Q03 gestos: toque rápido com 2 dedos = desfazer, 3 = refazer; demorado, mexido ou 1 dedo = nada", () => {
  const g = P.criarGestos();
  g.descer(1, 0, 0, 0); g.descer(2, 50, 0, 10); assert.equal(g.subir(1, 100), null); assert.equal(g.subir(2, 120), "desfazer");
  g.descer(1, 0, 0, 0); g.descer(2, 50, 0, 5); g.descer(3, 90, 0, 9); g.subir(1, 100); g.subir(2, 110); assert.equal(g.subir(3, 130), "refazer");
  g.descer(1, 0, 0, 0); g.descer(2, 50, 0, 5); g.subir(1, 300); assert.equal(g.subir(2, 300), null, "demorou");
  g.descer(1, 0, 0, 0); g.descer(2, 50, 0, 5); g.mover(2, 80, 0); g.subir(1, 100); assert.equal(g.subir(2, 100), null, "pinça não é desfazer");
  g.descer(1, 0, 0, 0); assert.equal(g.subir(1, 50), null, "1 dedo");
  g.descer(1, 0, 0, 0); g.descer(2, 50, 0, 5); g.cancelar(); g.descer(3, 0, 0, 8); assert.equal(g.subir(3, 20), null);
});

test("Q04 navegação e enquadramento: dá a volta nos dois sentidos; a observação fica no centro, sem passar de 4×", () => {
  assert.equal(P.passo(3, 0, 1), 1); assert.equal(P.passo(3, 0, -1), 3); assert.equal(P.passo(3, 3, 1), 1); assert.equal(P.passo(3, 1, -1), 3); assert.equal(P.passo(0, 0, 1), 0);
  const v = P.enquadrar({ x0: 100, y0: 50, x1: 300, y1: 150 }, 800, 600);
  assert.ok(Math.abs(v.x + 200 * v.z - 400) < 1e-9 && Math.abs(v.y + 100 * v.z - 300) < 1e-9);
  assert.equal(P.enquadrar({ x0: 10, y0: 10, x1: 11, y1: 11 }, 800, 600).z, 4);
});

test("Q05 lupa: fica acima e à esquerda do ponto (a mão não cobre) e vira quando não cabe; mostra 1/3 da área (3×)", () => {
  const a = P.posicaoLupa(500, 400, 1280, 800); assert.ok(a.x + a.tam < 500 && a.y + a.tam < 400); assert.equal(a.origem.w, 160 / 3);
  const b = P.posicaoLupa(30, 30, 1280, 800); assert.ok(b.x > 30 && b.y > 30);
  const c = P.posicaoLupa(1275, 795, 1280, 800); assert.ok(c.x + c.tam <= 1276 && c.y + c.tam <= 796);
});

function revisao() {
  const r = C.criarRevisao({ id: "REV-T", titulo: "Teste", criado_por: "ana", participantes: { ana: "revisor", bruno: "desenvolvedor", carla: "leitura" } });
  const v = r.importarVersao("bruno", { papel: "proposta", imagem: "data:image/png;base64,iVBORw0KGgo=", hash: "sha256:" + "a".repeat(64), largura: 400, altura: 300 });
  const f1 = r.marcar("ana", v.id, { tipo: "retangulo", cor: "#e53935", espessura: 4, pontos: [[10, 10], [60, 40]] });
  const f2 = r.marcar("ana", v.id, { tipo: "seta", cor: "#2f6bff", espessura: 4, pontos: [[100, 100], [150, 80]] });
  return { r, v, f1, f2 };
}
// áudio REAL do MediaRecorder do Chrome; o hash é o SHA-256 dos bytes (contrato da etapa 6, correção E7-3)
const BYTES_AUD = require("node:fs").readFileSync(__dirname + "/amostras/chrome-mediarecorder.webm");
const AUD = "data:audio/webm;base64," + BYTES_AUD.toString("base64");
const HAUD = "sha256:" + require("node:crypto").createHash("sha256").update(BYTES_AUD).digest("hex");

test("Q06 anotação presa à marcação: texto e/ou áudio; permissões; marcação inexistente; registrada na cadeia", () => {
  const { r, v, f1, f2 } = revisao();
  const n = r.anotarMarcacao("ana", v.id, f2.id, { texto: "  mais à direita  ", audio: { dados: AUD, hash: HAUD, duracao: 3.04 } });
  assert.equal(n.texto, "mais à direita"); assert.equal(n.audio.duracao, 3); assert.equal(n.audio.tipo, "audio/webm"); assert.equal(n.marcacao, f2.id);
  r.anotarMarcacao("bruno", v.id, f1.id, { texto: "ok" });
  assert.throws(() => r.anotarMarcacao("carla", v.id, f1.id, { texto: "x" }), (e) => e.codigo === 403);
  assert.throws(() => r.anotarMarcacao("ana", v.id, "F-9999", { texto: "x" }), (e) => e.codigo === 404);
  assert.throws(() => r.anotarMarcacao("ana", v.id, f1.id, {}), (e) => e.codigo === 400);
  assert.throws(() => r.anotarMarcacao("ana", v.id, f1.id, { audio: { dados: "data:image/png;base64,AA", hash: "x", duracao: 1 } }), (e) => e.codigo === 400);
  assert.throws(() => r.anotarMarcacao("ana", v.id, f1.id, { audio: { dados: AUD, hash: "x", duracao: 301 } }), (e) => e.codigo === 400);
  assert.throws(() => r.anotarMarcacao("ana", v.id, f1.id, { audio: { dados: AUD, duracao: 2 } }), (e) => e.codigo === 400 && /sem hash/.test(e.message));
  assert.throws(() => r.anotarMarcacao("ana", v.id, f1.id, { audio: { dados: AUD, hash: "sha256:" + "b".repeat(64), duracao: 2 } }), (e) => e.codigo === 409);
  assert.equal(r.estado.registro.filter((e) => e.tipo === "anotou_marcacao").length, 2);
  assert.equal(r.conferirCadeia().ok, true);
});

test("Q07 observações numeradas na ordem das marcações; numeração refeita ao desfazer/apagar sem perder a anotação", () => {
  const { r, v, f1, f2 } = revisao();
  r.anotarMarcacao("ana", v.id, f2.id, { texto: "seta" });
  let o = r.observacoes(v.id);
  assert.deepEqual(o.map((x) => [x.n, x.marcacao]), [[1, f1.id], [2, f2.id]]);
  assert.deepEqual(o[0].caixa, { x0: 10, y0: 10, x1: 60, y1: 40 });
  r.desfazer("ana", v.id); assert.equal(r.observacoes(v.id).length, 1);
  r.refazer("ana", v.id); assert.equal(r.observacoes(v.id)[1].anotacoes[0].texto, "seta");
  r.apagar("ana", v.id, [f1.id]); o = r.observacoes(v.id);
  assert.deepEqual(o.map((x) => [x.n, x.marcacao, x.anotacoes.length]), [[1, f2.id, 1]]);
  // a anotação fica na versão em que foi feita: outra versão com marcação de mesmo id não a herda
  const v2 = r.importarVersao("bruno", { papel: "proposta", imagem: "data:image/png;base64,iVBORw0KGgp=", hash: "sha256:" + "c".repeat(64), largura: 400, altura: 300 });
  const anots = r.estado.anotacoes; anots.push({ ...anots[0], id: "N-falsa", versao: "V-outra" });
  r.marcar("ana", v2.id, { tipo: "seta", cor: "#2f6bff", espessura: 4, pontos: [[1, 1], [9, 9]] });
  for (const x of r.observacoes(v.id)) assert.ok(x.anotacoes.every((a) => a.versao === v.id));
});

test("Q08 compatível com o que já existe: revisão salva antes da etapa 7 abre (sem anotações) e o pacote leva as anotações (áudio como ref sem imagens)", () => {
  const { r, v, f2 } = revisao();
  const antiga = r.exportar(); delete antiga.anotacoes;
  const r2 = C.abrirRevisao(antiga); assert.deepEqual(r2.estado.anotacoes, []); assert.equal(r2.observacoes(v.id).length, 2);
  r.anotarMarcacao("ana", v.id, f2.id, { audio: { dados: AUD, hash: HAUD, duracao: 2 } });
  const p = r.pacoteIntegracao(); assert.equal(p.anotacoes.length, 1); assert.match(p.anotacoes[0].audio.dados, /^ref:N-/);
  assert.equal(r.pacoteIntegracao({ comImagens: true }).anotacoes[0].audio.dados, AUD);
  const r3 = C.abrirRevisao(r.exportar()); assert.equal(r3.observacoes(v.id)[1].anotacoes.length, 1);
});

test("Q09 relatório consolidado: conteúdo escapado, sem script, só imagens/áudios em data URL, nunca autoriza publicação", () => {
  const html = P.relatorioHtml({
    revisao: { id: "REV-1", titulo: "Tela <x>", projeto: "EXE", estado: "em_revisao", decisoes: [{ decisao: "solicitar_ajustes", por: "ana", em: "2026-12-20T10:00:00Z", nota: "ajustar <b>", hash_versao: "sha256:abc" }], registro: [{}, {}] },
    cadeia: { ok: true }, pessoas: { ana: "Ana <Revisora>" }, gerado_em: "2026-12-20T10:00:00Z", demonstracao: true,
    versoes: [{ id: "V-1", rotulo: "Proposta", papel: "proposta", hash: "sha256:abc", imagem_marcada: "data:image/png;base64,AAAA",
      observacoes: [{ n: 1, tipo: "seta", cor: "#e53935", recorte: "javascript:alert(1)", texto: null, anotacoes: [{ autor: "ana", texto: "<img src=x onerror=1>", audio: { dados: "data:audio/webm;base64,GkXf", duracao: 2, hash: "sha256:b" }, criado_em: "2026-12-20T10:00:00Z" }] },
        { n: 2, tipo: "texto", cor: "red;background:url(x)", recorte: "data:image/png;base64,BBBB", texto: "<b>urgente</b>", anotacoes: [] }] }],
  });
  assert.ok(!/<script/i.test(html)); assert.ok(!html.includes("javascript:")); assert.ok(!html.includes("<img src=x"));
  assert.ok(html.includes("&lt;img src=x onerror=1&gt;") && html.includes("Ana &lt;Revisora&gt;") && html.includes("ajustar &lt;b&gt;"));
  assert.ok(html.includes("&lt;b&gt;urgente&lt;/b&gt;") && !html.includes("<b>urgente"));
  assert.ok(!html.includes("url(x)"), "cor só em #hex");
  assert.equal((html.match(/class="obs"/g) || []).length, 2); assert.ok(html.includes("<audio controls"));
  assert.ok(html.includes("publicacao_autorizada: false") && html.includes("dados fictícios") && html.includes("cadeia íntegra"));
});
