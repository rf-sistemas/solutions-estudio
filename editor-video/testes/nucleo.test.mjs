// Núcleo do editor de vídeo. Uso: node --test editor-video/testes/nucleo.test.mjs
import { test } from "node:test"; import assert from "node:assert/strict"; import { createRequire } from "node:module";
const C = createRequire(import.meta.url)("../editor-core.js");
const base = (x) => ({ ...C.vazio(), ...x }), sem = (l) => l.map(({ ini, fim }) => [ini, fim]);

test("N-01 cortes sobrepostos ou encostados viram um só e respeitam o tamanho do vídeo", () => {
  assert.deepEqual(sem(C.unir([{ ini: 4, fim: 6 }, { ini: 1, fim: 2 }, { ini: 2, fim: 3 }, { ini: 5, fim: 99 }, { ini: 3.5, fim: 3.5 }], 10)), [[1, 3], [4, 10]]);
});
test("N-02 retirar e manter só a seleção", () => {
  let p = C.retirar(C.vazio(), 2, 4, 10); assert.deepEqual(sem(C.mantidos(p.cortes, 0, 10)), [[0, 2], [4, 10]]);
  p = C.manterSo(p, 1, 6, 10); assert.deepEqual(sem(C.mantidos(p.cortes, 0, 10)), [[1, 2], [4, 6]]);
  assert.deepEqual(C.mantidos(C.retirar(C.vazio(), 0, 10, 10).cortes, 0, 10), []);
});
test("N-03 roteiro: cortes, congelados e trecho; congelado dentro do corte não entra; na borda entra uma vez só", () => {
  const p = base({ cortes: [{ id: "a", ini: 2, fim: 4 }], congelados: [{ id: "x", t: 1, dur: 2 }, { id: "y", t: 3, dur: 9 }, { id: "z", t: 4, dur: 1 }] });
  const r = C.roteiro(p, 0, 6);
  assert.deepEqual(r, [{ tipo: "video", de: 0, ate: 1 }, { tipo: "parado", t: 1, dur: 2 }, { tipo: "video", de: 1, ate: 2 }, { tipo: "parado", t: 4, dur: 1 }, { tipo: "video", de: 4, ate: 6 }]);
  assert.equal(C.duracaoRoteiro(r), 7);
  assert.equal(C.duracaoRoteiro(C.roteiro(p, 1.5, 5)), 2.5);
  assert.deepEqual(C.roteiro(base({ congelados: [{ id: "x", t: 6, dur: 1 }] }), 0, 6).at(-1), { tipo: "parado", t: 6, dur: 1 });
});
test("N-04 prévia: segue, pula o corte, congela uma vez e termina quando o fim foi cortado", () => {
  const p = base({ cortes: [{ id: "a", ini: 2, fim: 4 }, { id: "b", ini: 8, fim: 10 }], congelados: [{ id: "x", t: 1, dur: 2 }, { id: "y", t: 3, dur: 9 }] });
  assert.equal(C.avaliar(p, 0, 0.5, 10).acao, "seguir");
  assert.deepEqual(C.avaliar(p, 0.9, 1.01, 10), { acao: "congelar", t: 1, dur: 2, id: "x" });
  assert.equal(C.avaliar(p, 1, 1.02, 10).acao, "seguir");
  assert.deepEqual(C.avaliar(p, 1.99, 2.01, 10), { acao: "pular", t: 4 });
  assert.equal(C.avaliar(p, 2.5, 3.1, 10).acao, "pular");
  assert.deepEqual(C.avaliar(p, 7.9, 8.01, 10), { acao: "fim", t: 8 });
});
test("N-05 marca aparece só no seu tempo; a do congelado (início = fim) aparece naquele instante", () => {
  const m = { ini: 1, fim: 3 }; assert.deepEqual([0.9, 1, 2, 3, 3.1].map((t) => C.ativa(m, t)), [false, true, true, true, false]);
  assert.deepEqual([1.9, 2, 2.1].map((t) => C.ativa({ ini: 2, fim: 2 }, t)), [false, true, false]);
});
test("N-06 acertar a marca: borda do retângulo e da elipse, traço, seta e texto; a de cima ganha", () => {
  const b = { cor: "#ff0000", esp: 4, ini: 0, fim: 5 }, ret = { ...b, id: "r", tipo: "ret", pts: [[0.8, 0.8], [0.2, 0.2]] };
  assert.equal(C.acertou(ret, 200, 500, 1000, 1000), true); assert.equal(C.acertou(ret, 500, 500, 1000, 1000), false);
  const el = { ...ret, tipo: "elipse" }; assert.equal(C.acertou(el, 200, 500, 1000, 1000), true); assert.equal(C.acertou(el, 205, 205, 1000, 1000), false);
  const li = { ...b, id: "l", tipo: "seta", pts: [[0, 0], [1, 1]] }; assert.equal(C.acertou(li, 500, 503, 1000, 1000), true); assert.equal(C.acertou(li, 500, 560, 1000, 1000), false);
  const tx = { ...b, id: "t", tipo: "texto", texto: "Olá\nmundo", pts: [[0.1, 0.1]] }; assert.equal(C.acertou(tx, 130, 130, 1000, 1000), true);
  assert.equal(C.acharMarca([ret, li], 1, 200, 200, 1000, 1000).id, "l"); assert.equal(C.acharMarca([ret, li], 9, 200, 200, 1000, 1000), null);
});
test("N-07 mover não deixa a marca sair do quadro nem muda a forma", () => {
  assert.deepEqual(C.mover({ pts: [[0.25, 0.25], [0.5, 0.75]] }, 0.9, 0.9).pts, [[0.75, 0.5], [1, 1]]);
});
test("N-08 links: YouTube em todos os formatos, vídeo direto, e recusas explicadas", () => {
  for (const l of ["https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10", "youtu.be/dQw4w9WgXcQ?si=1", "https://youtube.com/shorts/dQw4w9WgXcQ", "https://m.youtube.com/live/dQw4w9WgXcQ"]) assert.equal(C.interpretarLink(l).id, "dQw4w9WgXcQ", l);
  assert.deepEqual(C.interpretarLink(" https://ex.com/a%20b.mp4?x=1 "), { tipo: "link", url: "https://ex.com/a%20b.mp4?x=1" });
  for (const l of ["", "javascript:alert(1)", "file:///etc/passwd", "data:text/html,x", "blob:https://a.com/1", "https://u:s@ex.com/a.mp4", "https://vimeo.com/1", "https://drive.google.com/file/d/1", "https://youtube.com/@canal", "qualquer"]) assert.ok(C.interpretarLink(l).erro, l);
  assert.equal(C.interpretarLink("https://youtube.com.golpe.com/watch?v=dQw4w9WgXcQ").tipo, "link");   // não é o YouTube: vira link direto comum
});
test("N-09 projeto: vai e volta igual; arquivo estranho é recusado; campo inválido é descartado", () => {
  const e = base({ cortes: [{ id: "a", ini: 1, fim: 2 }], trechos: [{ id: "t", nome: "Um", ini: 0, fim: 3 }], congelados: [{ id: "g", t: 1, dur: 2 }], marcas: [{ id: "m", tipo: "texto", cor: "#ff0000", esp: 6, pts: [[0.1, 0.2]], ini: 0, fim: 1, texto: "<b>oi</b>" }] });
  const tira = (x) => JSON.parse(JSON.stringify(x, (k, v) => k === "id" ? undefined : v));
  const v = C.lerProjeto(C.gravarProjeto({ tipo: "arquivo", nome: "a.mp4", duracao: 9 }, e), 9);
  assert.deepEqual(tira(v.edicao), tira(e)); assert.equal(v.fonte.nome, "a.mp4");
  for (const s of ["x", "null", "{}", '{"formato":"solutions-editor-video","versao":2}']) assert.throws(() => C.lerProjeto(s, 9), /não é um projeto/);
  const ruim = C.limpar({ cortes: [{ ini: "1", fim: 2 }, { ini: 5, fim: 1 }, null], congelados: [{ t: 1, dur: 1e9 }, { t: 99, dur: 1 }], trechos: 7, marcas: [{ tipo: "script", cor: "#ff0000", esp: 1, pts: [[0, 0]], ini: 0, fim: 1 }, { tipo: "ret", cor: "red;x", esp: 1, pts: [[0, 0], [1, 1]], ini: 0, fim: 1 }, { tipo: "ret", cor: "#ff0000", esp: 1, pts: [[0, 0]], ini: 0, fim: 1 }, { tipo: "ret", cor: "#ff0000", esp: 999, pts: [[-5, 0], [1, 9]], ini: 0, fim: 100 }] }, 9);
  assert.deepEqual([ruim.cortes.length, ruim.trechos.length, ruim.congelados.length, ruim.congelados[0].dur, ruim.marcas.length], [0, 0, 1, 60, 1]);
  assert.deepEqual([ruim.marcas[0].esp, ruim.marcas[0].pts, ruim.marcas[0].fim], [40, [[0, 0], [1, 1]], 9]);
});
test("N-10 tempo e nome de arquivo", () => {
  assert.deepEqual([0, 5.04, 59.96, 62.5, 3661].map(C.relogio), ["0:00,0", "0:05,0", "1:00,0", "1:02,5", "1:01:01,0"]);
  assert.deepEqual(["1:02,5", "62.5", "1:00:01", "abc", "1:-2", ""].map(C.lerTempo), [62.5, 62.5, 3601, null, null, null]);
  assert.equal(C.nomeArquivo("Reunião / José.mp4"), "reuniao-jose"); assert.equal(C.nomeArquivo("../../"), "video");
});
test("N-11 duração no WebM: insere quando falta, preenche quando é zero, não toca no que não conhece", () => {
  const info = [0x2A, 0xD7, 0xB1, 0x83, 0x0F, 0x42, 0x40], seg = (i) => Uint8Array.from([0x1A, 0x45, 0xDF, 0xA3, 0x80, 0x18, 0x53, 0x80, 0x67, 1, 255, 255, 255, 255, 255, 255, 255, 0x15, 0x49, 0xA9, 0x66, 0x80 + i.length, ...i, 0x1F, 0x43, 0xB6, 0x75, 0xFF, 1, 2, 3]);
  const s = C.duracaoWebm(seg(info), 5000), pos = Buffer.from(s).indexOf(Buffer.from([0x44, 0x89, 0x88]));
  assert.equal(new DataView(s.buffer).getFloat64(pos + 3), 5000); assert.deepEqual([...s.slice(-8)], [0x1F, 0x43, 0xB6, 0x75, 0xFF, 1, 2, 3]);
  assert.equal(s.length, seg(info).length + 11 + 7);
  const z = C.duracaoWebm(seg([...info, 0x44, 0x89, 0x84, 0, 0, 0, 0]), 1500); assert.equal(new DataView(z.buffer).getFloat32(Buffer.from(z).indexOf(Buffer.from([0x44, 0x89])) + 3), 1500);
  const mp4 = Uint8Array.from([0, 0, 0, 24, 102, 116, 121, 112]); assert.equal(C.duracaoWebm(mp4, 1), mp4);
});
test("N-12 nome do arquivo no link: % solto, codificado, vazio e longo", () => {
  const n = (x) => C.nomeDoLink("https://a.com/" + x); assert.equal(n("100%.webm"), "100%.webm"); assert.equal(n("100%25.webm"), "100%.webm"); assert.equal(n("a%20b%C3%A7.mp4"), "a bç.mp4"); assert.equal(n("%E0%A4%A.mp4"), "%E0%A4%A.mp4"); assert.equal(n("50%/v.mp4"), "v.mp4"); assert.equal(n(""), "video"); assert.equal(n("x".repeat(300)).length, 200);
});
