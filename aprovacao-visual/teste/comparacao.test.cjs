// Testes do núcleo da comparação visual (etapa 5). Uso: node --test aprovacao-visual/teste/comparacao.test.cjs
const test = require("node:test");
const assert = require("node:assert/strict");
const K = require("../comparacao/comparacao-core.js");

// imagens sintéticas RGBA: fundo branco + retângulos [x, y, w, h, [r,g,b]]
function img(w, h, rects, fundo = [255, 255, 255]) {
  const d = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) d.set([...fundo, 255], i * 4);
  for (const [x, y, rw, rh, c] of rects) for (let j = y; j < y + rh; j++) for (let i = x; i < x + rw; i++) d.set([...c, 255], (j * w + i) * 4);
  return { w, h, dados: d };
}
const AZ = [47, 107, 255], VD = [17, 137, 75], PR = [20, 20, 20];
const botao = (x, y, c = AZ) => [[x, y, 60, 24, c], [x + 8, y + 8, 10, 8, PR], [x + 30, y + 8, 20, 8, PR]];
const tipos = (r) => r.alteracoes.map((a) => a.tipo);
const H = (n) => "sha256:" + String(n).repeat(64).slice(0, 64);

test("K01 imagens iguais: nenhuma alteração", () => {
  const a = img(200, 120, botao(20, 20)), r = K.compararImagens(a, img(200, 120, botao(20, 20)));
  assert.equal(r.alteracoes.length, 0); assert.equal(r.alteradoPct, 0);
});
test("K02 elemento novo = adicionado; elemento que saiu = removido (caixa justa)", () => {
  const a = img(200, 120, botao(20, 20)), b = img(200, 120, [...botao(20, 20), ...botao(120, 70)]);
  const r = K.compararImagens(a, b);
  assert.deepEqual(tipos(r), ["adicionado"]); assert.deepEqual(r.alteracoes[0].caixa, { x: 120, y: 70, w: 60, h: 24 });
  assert.equal(r.alteracoes[0].antes, null);
  const r2 = K.compararImagens(b, a); assert.deepEqual(tipos(r2), ["removido"]); assert.equal(r2.alteracoes[0].depois, null);
});
test("K03 mesma posição, cor diferente = alterado", () => {
  const r = K.compararImagens(img(200, 120, botao(20, 20)), img(200, 120, botao(20, 20, VD)));
  assert.deepEqual(tipos(r), ["alterado"]); assert.deepEqual(r.alteracoes[0].caixa, { x: 20, y: 20, w: 60, h: 24 });
});
test("K04 deslocado longe: removido + adicionado iguais viram um deslocado, com dx e dy", () => {
  const r = K.compararImagens(img(300, 200, botao(20, 20)), img(300, 200, botao(200, 150)));
  assert.deepEqual(tipos(r), ["deslocado"]); assert.deepEqual(r.alteracoes[0].deslocamento, { dx: 180, dy: 130 });
  assert.deepEqual(r.alteracoes[0].antes, { x: 20, y: 20, w: 60, h: 24 }); assert.deepEqual(r.alteracoes[0].depois, { x: 200, y: 150, w: 60, h: 24 });
});
test("K05 deslocado perto (as duas posições se tocam) também é reconhecido", () => {
  const r = K.compararImagens(img(200, 120, botao(40, 40)), img(200, 120, botao(44, 43)));
  assert.deepEqual(tipos(r), ["deslocado"]); assert.deepEqual(r.alteracoes[0].deslocamento, { dx: 4, dy: 3 });
});
test("K06 removido e adicionado DIFERENTES não viram deslocado", () => {
  const r = K.compararImagens(img(300, 200, botao(20, 20)), img(300, 200, [[200, 150, 60, 24, VD]]));
  assert.deepEqual(tipos(r).sort(), ["adicionado", "removido"]);
});
test("K07 bloco que se move em partes vira uma alteração só", () => {
  const card = (x, y) => [[x, y, 80, 10, PR], [x, y + 20, 80, 10, AZ], [x, y + 40, 80, 10, AZ]];
  const r = K.compararImagens(img(400, 300, card(20, 20)), img(400, 300, card(250, 200)));
  assert.equal(r.alteracoes.length, 1); assert.equal(r.alteracoes[0].tipo, "deslocado"); assert.deepEqual(r.alteracoes[0].deslocamento, { dx: 230, dy: 180 });
});
test("K08 ruído abaixo do limiar e pontinhos isolados são ignorados", () => {
  const a = img(200, 120, botao(20, 20)), b = img(200, 120, botao(20, 20)); b.dados[(60 * 200 + 150) * 4] = 250; // 5 tons no R
  const c = img(200, 120, [...botao(20, 20), [150, 90, 2, 2, PR]]); // 4 pixels < mínimo
  assert.equal(K.compararImagens(a, b).alteracoes.length, 0); assert.equal(K.compararImagens(a, c).alteracoes.length, 0);
});
test("K09 tamanhos diferentes: a área nova aparece como adicionada", () => {
  const r = K.compararImagens(img(200, 100, []), img(200, 140, [], [230, 230, 230]));
  assert.equal(r.largura, 200); assert.equal(r.altura, 140); assert.ok(r.alteracoes.length >= 1);
  assert.ok(r.alteracoes.some((a) => a.caixa.y + a.caixa.h === 140));
});
test("K10 ordem de leitura e ids A1..An", () => {
  const r = K.compararImagens(img(300, 200, []), img(300, 200, [...botao(200, 10), ...botao(10, 10), ...botao(10, 150)]));
  assert.deepEqual(r.alteracoes.map((a) => [a.id, a.caixa.x, a.caixa.y]), [["A1", 10, 10], ["A2", 200, 10], ["A3", 10, 150]]);
});
test("K11 transparência é comparada sobre branco (PNG com alfa não gera diferença falsa)", () => {
  const a = img(100, 60, []), b = img(100, 60, []); for (let i = 0; i < 100 * 60; i++) b.dados[i * 4 + 3] = 0; // tudo transparente
  assert.equal(K.compararImagens(a, b).alteracoes.length, 0);
});

// ---------- decisões, comentários e histórico ----------
const P = { ana: "revisor", bruno: "desenvolvedor", carla: "leitura" };
function nova(c1) { return K.criarComparacao({ id: "CMP-T", titulo: "Teste", participantes: P, relogio: "2026-12-20T12:00:00Z", atual: { rotulo: "Atual", hash: H(0), largura: 300, altura: 200 } }); }
const A0 = img(300, 200, [...botao(20, 20), ...botao(20, 150)]);
const P1 = img(300, 200, [...botao(20, 20, VD), ...botao(20, 150), ...botao(200, 80)]);       // A1 alterado (cor), A2 adicionado
const P2 = img(300, 200, [...botao(20, 20), ...botao(20, 150), ...botao(200, 80)]);           // cor volta à atual; o adicionado fica igual
const P3 = img(300, 200, [...botao(20, 20), ...botao(20, 150), ...botao(200, 80, VD)]);       // muda o adicionado
// decisão presa à versão analisada: hash da atual e da proposta da rodada vigente
const V = (c) => ({ atual: c.estado.atual.hash, proposta: c.rodada().proposta.hash });
function dec(c, u, id, d, o = {}) { return c.decidir(u, id, d, { versao: V(c), ...o }); }
function comRodadas() {
  const c = nova();
  c.novaRodada("bruno", { proposta: { rotulo: "Proposta 1", hash: H(1) }, comparacao: K.compararImagens(A0, P1) });
  return c;
}
test("K12 decidir por alteração: só a revisora; ajuste exige o que ajustar; leitura só vê", () => {
  const c = comRodadas(), r = c.rodada();
  assert.deepEqual(r.alteracoes.map((a) => [a.id, a.tipo, a.estado]), [["A1", "alterado", "pendente"], ["A2", "adicionado", "pendente"]]);
  assert.throws(() => dec(c, "bruno", "A1", "aprovar"), (e) => e.codigo === 403);
  assert.throws(() => dec(c, "carla", "A1", "aprovar"), (e) => e.codigo === 403);
  assert.throws(() => dec(c, "ana", "A1", "ajustar", { nota: "  " }), (e) => e.codigo === 400);
  assert.throws(() => dec(c, "ana", "A9", "aprovar"), (e) => e.codigo === 404);
  assert.throws(() => dec(c, "ana", "A1", "publicar"), (e) => e.codigo === 400);
  dec(c, "ana", "A1", "ajustar", { nota: "manter o azul da marca" }); const d = dec(c, "ana", "A2", "aprovar");
  assert.equal(d.publicacao_autorizada, false);
  assert.deepEqual(c.resumo(), { rodada: 1, total: 2, pendente: 0, aprovada: 1, ajuste: 1, por_tipo: { alterado: 1, adicionado: 1 }, tudo_decidido: true, tudo_aprovado: false });
  assert.ok(c.estado.registro.some((e) => e.tipo === "recusa" && e.por === "carla"), "recusa registrada");
});
test("K13 comentário preso à região: valida a caixa e liga à alteração que ela cobre", () => {
  const c = comRodadas();
  const cm = c.comentar("bruno", { texto: "Este botão novo cabe no tablet?", caixa: { x: 195, y: 75, w: 70, h: 34 } });
  assert.equal(cm.alteracao, "A2"); assert.equal(cm.rodada, 1); assert.deepEqual(cm.caixa, { x: 195, y: 75, w: 70, h: 34 });
  assert.equal(c.comentar("ana", { texto: "Rodapé", caixa: { x: 100, y: 180, w: 50, h: 15 } }).alteracao, null);
  assert.throws(() => c.comentar("ana", { texto: "x", caixa: { x: 290, y: 0, w: 20, h: 10 } }), (e) => e.codigo === 400, "fora da tela");
  assert.throws(() => c.comentar("ana", { texto: "x", caixa: { x: 0, y: 0, w: 2, h: 2 } }), (e) => e.codigo === 400, "pequena demais");
  assert.throws(() => c.comentar("ana", { texto: " ", caixa: { x: 0, y: 0, w: 20, h: 20 } }), (e) => e.codigo === 400, "vazio");
  assert.throws(() => c.comentar("carla", { texto: "oi", caixa: { x: 0, y: 0, w: 20, h: 20 } }), (e) => e.codigo === 403);
});
test("K14 apontar à mão o que a detecção não pegou; depois decide como as outras", () => {
  const c = comRodadas(), a = c.apontar("ana", { caixa: { x: 100, y: 100, w: 40, h: 20 }, nota: "fonte mudou" });
  assert.equal(a.id, "M1"); assert.equal(a.tipo, "apontada"); dec(c, "ana", "M1", "aprovar");
  assert.equal(c.rodada().alteracoes.find((x) => x.id === "M1").estado, "aprovada");
  assert.throws(() => c.apontar("carla", { caixa: { x: 0, y: 0, w: 20, h: 20 } }), (e) => e.codigo === 403);
});
test("K15 nova rodada: aprovado que não mudou continua aprovado; ajuste é conferido (desfeito / corrigido / sem mudança)", () => {
  const c = comRodadas();
  dec(c, "ana", "A1", "ajustar", { nota: "manter o azul da marca" }); dec(c, "ana", "A2", "aprovar");
  assert.throws(() => c.novaRodada("bruno", { proposta: { rotulo: "P2", hash: H(2) }, comparacao: K.compararImagens(A0, P2) }), (e) => e.codigo === 400, "sem comparar com a anterior");
  const r2 = c.novaRodada("bruno", { proposta: { rotulo: "Proposta 2", hash: H(2) }, comparacao: K.compararImagens(A0, P2), entrePropostas: K.compararImagens(P1, P2) });
  assert.deepEqual(r2.alteracoes.map((a) => [a.id, a.tipo, a.estado]), [["A1", "adicionado", "aprovada"]]);
  assert.deepEqual(r2.alteracoes[0].herdada, { rodada: 1, id: "A2" });
  assert.deepEqual(r2.correcoes.map((x) => [x.id_anterior, x.situacao, x.pedido]), [["A1", "desfeita", "manter o azul da marca"]]);
  // decidir na rodada antiga é recusado
  assert.throws(() => dec(c, "ana", "A1", "aprovar", { rodada: 1 }), (e) => e.codigo === 409);
  // pede ajuste no adicionado; a proposta 3 muda ele → "corrigida, conferir" e volta a pendente
  dec(c, "ana", "A1", "ajustar", { nota: "botão em contorno" });
  const r3 = c.novaRodada("bruno", { proposta: { rotulo: "Proposta 3", hash: H(3) }, comparacao: K.compararImagens(A0, P3), entrePropostas: K.compararImagens(P2, P3) });
  assert.deepEqual(r3.correcoes.map((x) => x.situacao), ["corrigida_conferir"]); assert.equal(r3.alteracoes[0].estado, "pendente"); assert.equal(r3.alteracoes[0].herdada, null);
  // mesma proposta de novo é recusada; e uma proposta que não mexe no pedido fica "sem mudança"
  assert.throws(() => c.novaRodada("bruno", { proposta: { rotulo: "P3 de novo", hash: H(3) }, comparacao: K.compararImagens(A0, P3), entrePropostas: K.compararImagens(P3, P3) }), (e) => e.codigo === 409);
  dec(c, "ana", "A1", "ajustar", { nota: "ainda não" });
  const P4 = img(300, 200, [...botao(20, 20), ...botao(20, 150), ...botao(200, 80, VD), [120, 180, 30, 10, PR]]);
  const r4 = c.novaRodada("bruno", { proposta: { rotulo: "Proposta 4", hash: H(4) }, comparacao: K.compararImagens(A0, P4), entrePropostas: K.compararImagens(P3, P4) });
  assert.deepEqual(r4.correcoes.map((x) => x.situacao), ["sem_mudanca"]);
  assert.equal(c.estado.rodadas.length, 4); assert.ok(c.conferirCadeia().ok);
});
test("K16 registro encadeado: adulterar uma decisão é detectado ao reabrir", () => {
  const c = comRodadas(); dec(c, "ana", "A2", "aprovar");
  const salvo = c.exportar(); assert.ok(K.abrirComparacao(salvo).conferirCadeia().ok);
  const mexido = JSON.parse(JSON.stringify(salvo)); mexido.registro.find((e) => e.tipo === "decidiu").dados.decisao = "ajustar";
  assert.throws(() => K.abrirComparacao(mexido), (e) => e.codigo === 422);
});
test("K17 nunca publica: publicar recusa (423) e o relatório sai com publicacao_autorizada false", () => {
  const c = comRodadas(); assert.throws(() => c.publicar(), (e) => e.codigo === 423);
  const rel = c.relatorio(); assert.equal(rel.publicacao_autorizada, false); assert.equal(rel.formato, "sol.comparacao/1"); assert.ok(rel.cadeia.ok);
  assert.equal(c.estado.publicacao_autorizada, false);
});
test("K18 relatório HTML: escapa textos, aceita só imagens data:image e mostra antes/depois de cada alteração", () => {
  const c = comRodadas(); dec(c, "ana", "A1", "ajustar", { nota: '<script>alert(1)</script> "x"' });
  c.comentar("ana", { texto: "<img src=x onerror=alert(1)>", caixa: { x: 195, y: 75, w: 70, h: 34 } });
  const png = "data:image/png;base64,iVBORw0KGgo=";
  const html = K.relatorioHtml(c.relatorio(), { atual: png, rodadas: { 1: { proposta: "javascript:alert(1)", recortes: { A1: { antes: png, depois: png } } } } }, { nomes: { ana: "Ana <b>" } });
  assert.doesNotMatch(html, /<script>alert/); assert.doesNotMatch(html, /<img src=x/); assert.doesNotMatch(html, /javascript:/);
  assert.match(html, /&lt;script&gt;/); assert.match(html, /Ana &lt;b&gt;/);
  assert.match(html, /A1 · <span class="selo tipo">Alterado/); assert.match(html, /A2 · <span class="selo tipo">Adicionado/);
  assert.match(html, /não autoriza publicação/); assert.equal((html.match(/<figure><img/g) || []).length, 3, "atual + antes/depois de A1");
});
test("K19 comparação exige id, título e hash da atual; rodada exige hash da proposta", () => {
  assert.throws(() => K.criarComparacao({ titulo: "x", atual: { hash: H(0) } }), (e) => e.codigo === 400);
  assert.throws(() => K.criarComparacao({ id: "x", titulo: "x", atual: {} }), (e) => e.codigo === 400);
  const c = nova(); assert.throws(() => c.novaRodada("bruno", { proposta: {}, comparacao: K.compararImagens(A0, P1) }), (e) => e.codigo === 400);
  assert.throws(() => c.novaRodada("carla", { proposta: { hash: H(1) }, comparacao: K.compararImagens(A0, P1) }), (e) => e.codigo === 403);
});
test("K20 aprovado que MUDOU na nova proposta volta a pendente (não herda a aprovação)", () => {
  const c = comRodadas(); dec(c, "ana", "A1", "aprovar"); dec(c, "ana", "A2", "aprovar");
  const Pn = img(300, 200, [...botao(20, 20, VD), ...botao(20, 150), ...botao(200, 80, VD)]); // o adicionado mudou de cor
  const r2 = c.novaRodada("bruno", { proposta: { rotulo: "Proposta 2", hash: H(2) }, comparacao: K.compararImagens(A0, Pn), entrePropostas: K.compararImagens(P1, Pn) });
  assert.deepEqual(r2.alteracoes.map((a) => [a.tipo, a.estado, !!a.herdada]), [["alterado", "aprovada", true], ["adicionado", "pendente", false]]);
});
test("K21 aprovação presa à versão analisada: sem a versão é recusada; versão diferente da rodada é recusada; a decisão guarda os hashes", () => {
  const c = K.criarComparacao({ id: "CMP-V", titulo: "V", projeto: "EXE", versao: "12", participantes: P, atual: { rotulo: "Atual", hash: H(0) } });
  c.novaRodada("bruno", { proposta: { rotulo: "Proposta 1", hash: H(1) }, comparacao: K.compararImagens(A0, P1) });
  assert.throws(() => c.decidir("ana", "A1", "aprovar"), (e) => e.codigo === 400);
  assert.throws(() => c.decidir("ana", "A1", "aprovar", { versao: { atual: H(0), proposta: H(9) } }), (e) => e.codigo === 409, "proposta trocada");
  assert.throws(() => c.decidir("ana", "A1", "aprovar", { versao: { atual: H(8), proposta: H(1) } }), (e) => e.codigo === 409, "atual trocada");
  const d = c.decidir("ana", "A1", "aprovar", { versao: { atual: H(0), proposta: H(1) } });
  assert.deepEqual(d.versao, { atual: H(0), proposta: H(1), projeto: "EXE", versao_projeto: "12" }); assert.equal(d.rodada, 1);
  const ev = c.estado.registro.find((e) => e.tipo === "decidiu"); assert.equal(ev.dados.atual, H(0)); assert.equal(ev.dados.proposta, H(1));
  // na rodada 2 a mesma aprovação não vale para a proposta nova
  c.novaRodada("bruno", { proposta: { rotulo: "Proposta 2", hash: H(2) }, comparacao: K.compararImagens(A0, P3), entrePropostas: K.compararImagens(P1, P3) });
  assert.throws(() => c.decidir("ana", "A1", "aprovar", { versao: { atual: H(0), proposta: H(1) } }), (e) => e.codigo === 409);
  assert.match(K.relatorioHtml(c.relatorio(), {}), new RegExp("Proposta da rodada 2: Proposta 2 · " + H(2)));
});
