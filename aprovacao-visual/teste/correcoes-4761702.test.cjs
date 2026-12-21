// D6 · Demanda nº 20 — CONTRAPROVAS das correções do parecer D5 4761702 (etapa 7) e dos pendentes das etapas 5 e 6.
// Cada teste reproduz o achado do D5 e exige o comportamento corrigido. Sem tela; o que só existe no navegador
// (E7-1 na lista, E7-2 armazenamento cheio, C-1 e C-4 na comparação) está em correcoes-4761702-e2e.mjs.
// Uso: node --test aprovacao-visual/teste/correcoes-4761702.test.cjs
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), crypto = require("node:crypto");
const C = require("../prototipo/aprovacao-core.js");
const P = require("../produtividade/produtividade-core.js");
const I = require("../anexos/integridade-anexos.js");
const K = require("../comparacao/comparacao-core.js");

const AMOSTRA = (n) => fs.readFileSync(__dirname + "/amostras/" + n);
const sha = (b) => crypto.createHash("sha256").update(b).digest("hex");
const URL_DE = (tipo, b) => "data:" + tipo + ";base64," + Buffer.from(b).toString("base64");
const WEBM = AMOSTRA("chrome-mediarecorder.webm");
const cod = (n, re) => (e) => e.codigo === n && (!re || re.test(e.message));

function revisao() {
  const r = C.criarRevisao({ id: "REV-C", titulo: "Contraprova", criado_por: "ana", participantes: { ana: "revisor", bruno: "desenvolvedor", carla: "leitura" } });
  const v = r.importarVersao("bruno", { papel: "proposta", imagem: "data:image/png;base64,iVBORw0KGgo=", hash: "sha256:" + "a".repeat(64), largura: 400, altura: 300 });
  const f1 = r.marcar("ana", v.id, { tipo: "retangulo", cor: "#e53935", espessura: 4, pontos: [[10, 10], [60, 40]] });
  const f2 = r.marcar("ana", v.id, { tipo: "seta", cor: "#2f6bff", espessura: 4, pontos: [[100, 100], [150, 80]] });
  return { r, v, f1, f2 };
}
const audio = (b, tipo = "audio/webm", h) => ({ dados: URL_DE(tipo, b), hash: "sha256:" + (h || sha(b)), duracao: 2 });

// ---------------- PRIORIDADE 1 ----------------
test("E7-1 áudio com aspas/HTML no data URL é recusado no núcleo (não chega à lista nem ao pacote)", () => {
  const { r, v, f1 } = revisao();
  const mau = 'data:audio/webm;base64,GkXfow==" onerror="alert(1)';
  assert.throws(() => r.anotarMarcacao("ana", v.id, f1.id, { audio: { dados: mau, hash: "sha256:" + "a".repeat(64), duracao: 1 } }), cod(400, /formato/));
  const mau2 = 'data:audio/webm;x="><img src=x onerror=alert(1)>;base64,GkXfow==';
  assert.throws(() => r.anotarMarcacao("ana", v.id, f1.id, { audio: { dados: mau2, hash: "sha256:" + "a".repeat(64), duracao: 1 } }), cod(400));
  assert.equal(r.estado.anotacoes.length, 0);
});

test("E7-3 áudio: hash dos BYTES conferido (409), conteúdo que não é áudio (415), áudio cortado (422), hash fora do formato (400)", () => {
  const { r, v, f1 } = revisao();
  const ok = r.anotarMarcacao("ana", v.id, f1.id, { audio: audio(WEBM) });
  assert.equal(ok.audio.hash, "sha256:" + sha(WEBM)); assert.equal(ok.audio.tipo, "audio/webm"); assert.equal(ok.audio.tamanho, WEBM.length);
  // o hash do TEXTO do data URL (como era antes) não serve mais
  const txt = audio(WEBM); txt.hash = "sha256:" + sha(Buffer.from(txt.dados));
  assert.throws(() => r.anotarMarcacao("ana", v.id, f1.id, { audio: txt }), cod(409));
  assert.throws(() => r.anotarMarcacao("ana", v.id, f1.id, { audio: audio(WEBM, "audio/webm", "0".repeat(64)) }), cod(409));
  const png = AMOSTRA("ffmpeg.gif");   // imagem com rótulo de áudio
  assert.throws(() => r.anotarMarcacao("ana", v.id, f1.id, { audio: audio(png) }), cod(415));
  for (const corte of [0.5, 0.9]) {
    const b = WEBM.subarray(0, Math.floor(WEBM.length * corte));
    assert.throws(() => r.anotarMarcacao("ana", v.id, f1.id, { audio: audio(b) }), cod(422), "webm cortado em " + corte);
  }
  assert.throws(() => r.anotarMarcacao("ana", v.id, f1.id, { audio: { ...audio(WEBM), hash: "sha256:xyz" } }), cod(400, /SHA-256/));
  assert.equal(r.estado.anotacoes.length, 1, "só a anotação íntegra ficou");
  assert.equal(r.conferirCadeia().ok, true);
  const ev = r.estado.registro.filter((e) => e.tipo === "anotou_marcacao").pop();
  assert.equal(ev.dados.audio, "sha256:" + sha(WEBM)); assert.equal(ev.dados.tamanho, WEBM.length);
});

// ---------------- PRIORIDADE 2 ----------------
test("E7-4 pinça curta (dedos se afastando/aproximando) não vira desfazer; toque parado de 2 dedos continua desfazendo", () => {
  const g = P.criarGestos();
  g.descer(1, 100, 100, 0); g.descer(2, 160, 100, 5);
  g.mover(1, 95, 100, 40); g.mover(2, 168, 100, 40);   // cada dedo anda < 14 px, mas a distância muda 13 px: pinça
  assert.equal(g.subir(1, 120), null); assert.equal(g.subir(2, 130), null);
  const h = P.criarGestos();
  h.descer(1, 100, 100, 0); h.descer(2, 160, 100, 5); h.mover(1, 102, 101, 40);
  assert.equal(h.subir(1, 120), null); assert.equal(h.subir(2, 130), "desfazer");
});

test("E7-5 palma + dedo não contam como toque de 2 dedos (contato largo e dedos muito afastados cancelam o gesto)", () => {
  const g = P.criarGestos();
  g.descer(1, 100, 100, 0, { largura: 70, altura: 60 }); g.descer(2, 160, 100, 5, { largura: 8, altura: 8 });
  assert.equal(g.subir(1, 120), null); assert.equal(g.subir(2, 130), null);
  const h = P.criarGestos();
  h.descer(1, 100, 100, 0); h.descer(2, 500, 400, 5);   // 500 px de distância: mão + dedo, não dois dedos juntos
  assert.equal(h.subir(1, 120), null); assert.equal(h.subir(2, 130), null);
});

test("E7-6 dedo de 30 px não é palma; o limiar é 44 px / 1600 px² e pode ser calibrado no aparelho (P-06)", () => {
  const t = (o) => ({ tipo: "touch", em: 10000, ...o });
  assert.equal(P.classificarToque(t({ largura: 30, altura: 30 }), { penVista: true }), "aceitar");
  assert.equal(P.classificarToque(t({ largura: 44, altura: 20 }), { penVista: true }), "palma");
  assert.deepEqual([P.PALMA.LARGURA_PX, P.PALMA.AREA_PX2], [44, 1600]);
  const L = P.calibrar({ LARGURA_PX: 5, AREA_PX2: 1e9 });   // fora da faixa segura: volta ao padrão
  assert.deepEqual([L.LARGURA_PX, L.AREA_PX2], [44, 1600]);
});

test("E7-8 texto acima de 2000 caracteres é RECUSADO com o tamanho (nada é cortado em silêncio); 2000 exatos passam", () => {
  const { r, v, f1 } = revisao();
  assert.equal(C.ANOTACAO_MAX_TEXTO, 2000);
  assert.throws(() => r.anotarMarcacao("ana", v.id, f1.id, { texto: "x".repeat(2001) }), cod(400, /2001 caracteres: o limite é 2000/));
  const n = r.anotarMarcacao("ana", v.id, f1.id, { texto: "y".repeat(2000) });
  assert.equal(n.texto.length, 2000);
});

test("E7-9 anotação de marcação apagada sem volta é descartada (com registro) e nunca vai no pacote; a que ainda pode voltar fica", () => {
  const { r, v, f1, f2 } = revisao();
  r.anotarMarcacao("ana", v.id, f1.id, { texto: "vai sumir" });
  r.anotarMarcacao("ana", v.id, f2.id, { texto: "fica" });
  r.desfazer("ana", v.id);                                     // f2 sai da tela, mas pode voltar
  assert.equal(r.pacoteIntegracao().anotacoes.length, 1, "fora da tela não vai no pacote");
  assert.equal(r.estado.anotacoes.length, 2, "ainda pode voltar: guardada");
  r.refazer("ana", v.id); assert.equal(r.pacoteIntegracao().anotacoes.length, 2);
  // apagar pode ser desfeito: a anotação de f1 segue guardada, mas fora do pacote
  r.apagar("ana", v.id, [f1.id]);
  assert.equal(r.estado.anotacoes.filter((n) => n.marcacao === f1.id).length, 1);
  assert.ok(r.pacoteIntegracao().anotacoes.every((n) => n.marcacao !== f1.id), "órfã nunca vai no pacote");
  // sem volta: desfaz a marcação f2 e faz outra (o refazer é zerado) → a anotação de f2 é descartada, com registro
  r.desfazer("ana", v.id); r.desfazer("ana", v.id);   // volta f1 e tira f2
  r.marcar("ana", v.id, { tipo: "seta", cor: "#2f6bff", espessura: 4, pontos: [[2, 2], [8, 8]] });
  assert.equal(r.estado.anotacoes.filter((n) => n.marcacao === f2.id).length, 0, "f2 não pode mais voltar: anotação descartada");
  const ev = r.estado.registro.filter((e) => e.tipo === "descartou_anotacoes").pop();
  assert.ok(ev && ev.dados.marcacoes.includes(f2.id));
  assert.equal(r.estado.anotacoes.filter((n) => n.marcacao === f1.id).length, 1, "f1 voltou com o desfazer e mantém a anotação");
  assert.equal(r.conferirCadeia().ok, true);
  assert.equal(C.abrirRevisao(r.exportar()).conferirCadeia().ok, true);
});

// ---------------- PRIORIDADE 3: etapa 6 (anexos) ----------------
test("I-1 WebM, WAV, MP3, OGG, M4A e WebP cortados são detectados (inteiros passam) — amostras reais", () => {
  const casos = [["chrome-mediarecorder.webm", "audio/webm"], ["chrome-mediarecorder.mp4", "audio/mp4"], ["ffmpeg.wav", "audio/wav"], ["ffmpeg.mp3", "audio/mpeg"], ["ffmpeg.ogg", "audio/ogg"], ["ffmpeg.webp", "image/webp"]];
  for (const [arq, tipo] of casos) {
    const b = AMOSTRA(arq);
    assert.equal(I.farejar(b), tipo, arq);
    assert.equal(I.cortado(tipo, b), false, arq + " inteiro");
    for (const f of [0.5, 0.9, 0.99]) assert.equal(I.cortado(tipo, b.subarray(0, Math.floor(b.length * f))), true, arq + " cortado em " + f);
    assert.equal(I.cortado(tipo, b.subarray(0, b.length - 1)), true, arq + " sem o último byte");
  }
});

test("I-2 GIF cortado com um 0x3B perto do fim não passa (os blocos são percorridos até o fim)", () => {
  const g = AMOSTRA("ffmpeg.gif");
  assert.equal(I.cortado("image/gif", g), false);
  for (const f of [0.5, 0.8, 0.95]) {
    const c = Buffer.from(g.subarray(0, Math.floor(g.length * f)));
    c[c.length - 1] = 0x3b; c[c.length - 3] = 0x3b;   // o truque do D5: um 0x3B no fim do pedaço
    assert.equal(I.cortado("image/gif", c), true, "gif cortado em " + f);
  }
});

test("I-5 partes 2..n do pacote dividido levam a referência do grupo, a parte 1 e o aviso de continuação", async () => {
  const PNG = Buffer.from("89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8ffff3f0005fe02fea7d6a1b60000000049454e44ae426082", "hex");
  const itens = Array.from({ length: 23 }, (_, i) => { const b = Buffer.concat([PNG.subarray(0, PNG.length - 12), Buffer.from([i]), PNG.subarray(PNG.length - 12)]); return { papel: "imagem", nome: "t" + i + ".png", dados: URL_DE("image/png", b) }; });
  const p = await I.montar({ texto: "Ajustar o cabeçalho da tela de pedidos 😀 com cuidado", itens, agora: "2026-12-20T12:00:00Z" });
  const partes = I.dividir(p);
  assert.equal(partes.length, 3);
  const g = partes[0].parte.grupo; assert.match(g, /^G-[0-9a-f]{12}$/);
  partes.forEach((x, i) => { assert.deepEqual([x.parte.n, x.parte.de, x.parte.grupo], [i + 1, 3, g]); });
  assert.match(partes[0].texto, /\(parte 1\/3 do pacote G-/);
  for (const x of partes.slice(1)) {
    assert.match(x.texto, new RegExp(`parte ${x.parte.n}/3 do pacote ${g}; começa na parte 1: “Ajustar o cabeçalho`));
    assert.equal(x.avisos[0].codigo, "continuacao"); assert.equal(x.preservados.length, 0);
  }
});

test("I-6 corte de texto nunca parte um emoji ao meio", () => {
  const t = "a".repeat(9) + "😀" + "b";
  assert.equal(I.cortarTexto(t, 10), "a".repeat(9));
  assert.equal(I.cortarTexto(t, 11), "a".repeat(9) + "😀");
  const r = I.cortarTexto("x".repeat(3739) + "😀".repeat(10), 3740);
  assert.ok(!/[\ud800-\udbff]$/.test(r));
});

// ---------------- PRIORIDADE 3: etapa 5 (comparação) ----------------
function img(w, h, rects) { const d = new Uint8ClampedArray(w * h * 4).fill(255); for (const [x, y, rw, rh, c] of rects) for (let j = y; j < y + rh; j++) for (let i = x; i < x + rw; i++) d.set([...c, 255], (j * w + i) * 4); return { w, h, dados: d }; }
const H = (n) => "sha256:" + String(n).repeat(64).slice(0, 64);
const A0 = img(300, 200, [[20, 20, 60, 24, [47, 107, 255]]]), P1 = img(300, 200, [[20, 20, 60, 24, [17, 137, 75]], [200, 150, 60, 24, [20, 20, 20]]]);
function base() {
  const c = K.criarComparacao({ id: "CMP-C", titulo: "C", participantes: { rev: "revisor", dev: "desenvolvedor" }, relogio: "2026-12-20T12:00:00Z", atual: { hash: H(0), largura: 300, altura: 200 } });
  c.novaRodada("dev", { proposta: { hash: H(1) }, comparacao: K.compararImagens(A0, P1) }); return c;
}
const V = (c) => ({ atual: c.estado.atual.hash, proposta: c.rodada().proposta.hash });

test("C-3 cadeia SHA-256 com sal: colar o registro de uma comparação gêmea (C05 do D5) é recusado (422)", () => {
  const c = base(); c.decidir("rev", c.rodada().alteracoes[0].id, "ajustar", { versao: V(c), nota: "x" });
  assert.equal(c.estado.cadeia, "sha256"); assert.match(c.estado.sal, /^[0-9a-f]{32}$/);
  assert.match(c.estado.registro[0].hash, /^[0-9a-f]{64}$/);
  const t = JSON.parse(JSON.stringify(c.exportar()));
  const alt = t.rodadas[0].alteracoes[0]; alt.estado = "aprovada"; alt.decisoes[0].decisao = "aprovar";
  const g = base(); g.decidir("rev", g.rodada().alteracoes[0].id, "aprovar", { versao: V(g) });
  t.registro = g.exportar().registro;
  assert.throws(() => K.abrirComparacao(t), cod(422, /sal/));
  t.sal = g.estado.sal;   // copiar também o sal não basta: a nota da decisão não confere
  assert.throws(() => K.abrirComparacao(t), cod(422));
});

test("C-3 só o estado mexido (sem tocar no registro) também é recusado: decisão, estado, aprovação sem decisão, comentário", () => {
  const c = base(); const id = c.rodada().alteracoes[0].id;
  c.decidir("rev", id, "ajustar", { versao: V(c), nota: "mais escuro" });
  c.comentar("dev", { texto: "ok", caixa: { x: 10, y: 10, w: 20, h: 20 } });
  const s = c.exportar(); assert.equal(K.abrirComparacao(s).conferirCadeia().ok, true);
  const muda = (f) => { const t = JSON.parse(JSON.stringify(s)); f(t); return t; };
  assert.throws(() => K.abrirComparacao(muda((t) => { t.rodadas[0].alteracoes[0].estado = "aprovada"; })), cod(422));
  assert.throws(() => K.abrirComparacao(muda((t) => { t.rodadas[0].alteracoes[0].decisoes[0].nota = "outra"; })), cod(422));
  assert.throws(() => K.abrirComparacao(muda((t) => { t.rodadas[0].alteracoes[1].estado = "aprovada"; })), cod(422));
  assert.throws(() => K.abrirComparacao(muda((t) => { t.comentarios[0].autor = "rev"; })), cod(422));
  assert.throws(() => K.abrirComparacao(muda((t) => { t.rodadas[0].proposta.hash = H(7); })), cod(422));
});

test("C-3 comparação antiga (cadeia FNV da etapa 5) continua abrindo; a nova não aceita cadeia FNV", () => {
  const fnv = C.fnv, ant0 = "0".repeat(8);
  const ev = { n: 1, por: "rev", tipo: "comparacao_criada", dados: { id: "OLD", atual: H(0) }, em: "2026-12-01T10:00:00Z", anterior: ant0 };
  ev.hash = fnv(ant0 + JSON.stringify([ev.n, ev.por, ev.tipo, ev.dados, ev.em]));
  const velha = { id: "OLD", titulo: "antiga", participantes: { rev: "revisor" }, atual: { hash: H(0), largura: 300, altura: 200 }, rodadas: [], comentarios: [], registro: [ev] };
  const a = K.abrirComparacao(velha); assert.equal(a.conferirCadeia().algoritmo, "fnv");
  const nova = base().exportar(); nova.cadeia = "fnv";
  assert.throws(() => K.abrirComparacao(nova), cod(422));
});

test("C-1 comparação: quem não é revisor não decide (403) e a recusa fica no registro", () => {
  const c = base(); const id = c.rodada().alteracoes[0].id;
  assert.throws(() => c.decidir("dev", id, "aprovar", { versao: V(c) }), cod(403));
  assert.throws(() => c.decidir("qualquer.logado", id, "aprovar", { versao: V(c) }), cod(403));
  assert.equal(c.estado.registro.filter((e) => e.tipo === "recusa").length, 2);
  assert.equal(K.abrirComparacao(c.exportar()).conferirCadeia().ok, true);
});

test("C-1 pontes: papel vem de data-revisores; sem estar na lista, o logado é desenvolvedor (marcação e comparação)", () => {
  const src = (f) => fs.readFileSync(__dirname + "/../" + f, "utf8");
  for (const f of ["integracao/d6-no-estudio.js", "comparacao/comparacao-no-estudio.js"]) {
    const s = src(f);
    assert.match(s, /dataset\.revisores/, f); assert.match(s, /REVISORES\.includes\(String\(u\)\) \? "revisor"/, f);
    assert.doesNotMatch(s, /: "revisor";\s*$/m, f + ": não há mais padrão revisor");
  }
  assert.doesNotMatch(src("prototipo/index.html"), /\[REAL\.id\]: "revisor"/);
  assert.match(src("comparacao/index.html"), /p\.papel \|\| "leitura"/);
});

test("C-4 comparação: o hash da tela é o SHA-256 dos BYTES (o do texto do data URL fica só para casos antigos)", () => {
  const s = fs.readFileSync(__dirname + "/../comparacao/index.html", "utf8");
  assert.match(s, /hash: await window\.IntegridadeAnexosD6\.hashD6\(src\), hashLegado: await sha256\(src\)/);
  assert.match(s, /<script src="\.\.\/anexos\/integridade-anexos\.js"><\/script>[^\n]*\n<script src="comparacao-core\.js">/);
});
