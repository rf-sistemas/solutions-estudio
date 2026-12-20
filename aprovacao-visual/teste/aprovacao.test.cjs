// Testes do núcleo da aprovação visual (D6). Uso: node --test aprovacao-visual/teste/aprovacao.test.cjs  (Node 20+, sem dependências)
const test = require("node:test");
const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const C = require("../prototipo/aprovacao-core.js");
const D = require("../prototipo/dados-ficticios.js");

const sha = (t) => "sha256:" + createHash("sha256").update(t).digest("hex");
function nova() {
  const r = C.criarRevisao({ id: "REV-T", titulo: "Tela teste", projeto: "Projeto fictício", criado_por: "bruno",
    participantes: { ana: "revisor", bruno: "desenvolvedor", carla: "leitura" } });
  const img = D.revisoes[0].versoes;
  const atual = r.importarVersao("bruno", { papel: "atual", imagem: img[0].imagem, hash: sha(img[0].imagem) });
  const p1 = r.importarVersao("bruno", { papel: "proposta", rotulo: "Proposta 1", imagem: img[1].imagem, hash: sha(img[1].imagem) });
  return { r, atual, p1, img };
}
const linha = (x0, y0, x1, y1, extra = {}) => ({ tipo: "caneta", cor: "#e53935", espessura: 4, pontos: [[x0, y0], [x1, y1]], ...extra });

test("01 dados fictícios: 3 pessoas, 3 revisões, imagens SVG embutidas (sem rede)", () => {
  assert.equal(D.pessoas.length, 3);
  assert.equal(D.revisoes.length, 3);
  for (const rv of D.revisoes) for (const v of rv.versoes) assert.match(v.imagem, /^data:image\/svg\+xml/);
  assert.ok(!JSON.stringify(D).match(/https?:\/\//) || JSON.stringify(D).match(/https?:\/\//g).every((u) => u.includes("w3.org")), "só o namespace SVG");
});

test("02 importar versão guarda hash e congela a imagem original", () => {
  const { r, p1, img } = nova();
  assert.equal(r.estado.proposta, p1.id);
  assert.equal(p1.hash, sha(img[1].imagem));
  assert.ok(Object.isFrozen(p1));
  assert.throws(() => { "use strict"; p1.imagem = "outra"; });
  assert.equal(r.versao(p1.id).imagem, img[1].imagem);
});

test("03 importar exige papel, imagem e hash", () => {
  const { r } = nova();
  assert.throws(() => r.importarVersao("bruno", { papel: "x", imagem: "a", hash: "h" }), /papel/);
  assert.throws(() => r.importarVersao("bruno", { papel: "proposta", imagem: "", hash: "h" }), /sem imagem/);
  assert.throws(() => r.importarVersao("bruno", { papel: "proposta", imagem: "a" }), /hash/);
});

test("04 marcar todos os tipos com autoria e versão", () => {
  const { r, p1 } = nova();
  const tipos = [linha(1, 1, 50, 50), { tipo: "seta", cor: "#2f6bff", espessura: 3, pontos: [[0, 0], [100, 100]] },
    { tipo: "retangulo", cor: "#43a047", espessura: 2, pontos: [[10, 10], [60, 40]] }, { tipo: "circulo", cor: "#fb8c00", espessura: 2, pontos: [[0, 0], [80, 80]] },
    { tipo: "texto", cor: "#0f1b33", espessura: 2, texto: "  Botão maior  ", tamanho: 24, pontos: [[200, 200]] }];
  for (const f of tipos) { const m = r.marcar("ana", p1.id, f); assert.equal(m.autor, "ana"); assert.equal(m.versao, p1.id); }
  assert.equal(r.marcas(p1.id).length, 5);
  assert.equal(r.marcas(p1.id)[4].texto, "Botão maior");
});

test("05 validação de marcação: tipo, cor, espessura, pontos, texto", () => {
  const { r, p1 } = nova();
  assert.throws(() => r.marcar("ana", p1.id, { ...linha(0, 0, 1, 1), tipo: "spray" }), /tipo/);
  assert.throws(() => r.marcar("ana", p1.id, { ...linha(0, 0, 1, 1), cor: "red" }), /cor/);
  assert.throws(() => r.marcar("ana", p1.id, { ...linha(0, 0, 1, 1), espessura: 0 }), /espessura/);
  assert.throws(() => r.marcar("ana", p1.id, { ...linha(0, 0, 1, 1), espessura: 999 }), /espessura/);
  assert.throws(() => r.marcar("ana", p1.id, { ...linha(0, 0, 1, 1), pontos: [[0, "x"]] }), /pontos/);
  assert.throws(() => r.marcar("ana", p1.id, { tipo: "seta", cor: "#000000", espessura: 2, pontos: [[0, 0]] }), /início e fim/);
  assert.throws(() => r.marcar("ana", p1.id, { tipo: "texto", cor: "#000000", espessura: 2, texto: "  ", pontos: [[0, 0]] }), /texto vazio/);
  assert.throws(() => r.marcar("ana", "V-9999", linha(0, 0, 1, 1)), /inexistente/);
});

test("06 desfazer e refazer (incluindo borracha) e refazer zera após nova marcação", () => {
  const { r, p1 } = nova();
  const a = r.marcar("ana", p1.id, linha(0, 0, 100, 0));
  const b = r.marcar("ana", p1.id, linha(0, 50, 100, 50));
  r.apagar("ana", p1.id, [a.id]);
  assert.deepEqual(r.marcas(p1.id).map((f) => f.id), [b.id]);
  r.desfazer("ana", p1.id);                       // desfaz a borracha
  assert.deepEqual(r.marcas(p1.id).map((f) => f.id), [a.id, b.id], "ordem original preservada");
  r.desfazer("ana", p1.id);                       // desfaz b
  assert.deepEqual(r.marcas(p1.id).map((f) => f.id), [a.id]);
  assert.ok(r.podeRefazer(p1.id));
  r.refazer("ana", p1.id);
  assert.equal(r.marcas(p1.id).length, 2);
  r.desfazer("ana", p1.id); r.marcar("ana", p1.id, linha(5, 5, 9, 9));
  assert.equal(r.podeRefazer(p1.id), false);
  assert.equal(r.refazer("ana", p1.id), null);
});

test("07 desfazer/refazer separados por versão", () => {
  const { r, atual, p1 } = nova();
  r.marcar("ana", atual.id, linha(0, 0, 10, 10)); r.marcar("ana", p1.id, linha(0, 0, 10, 10));
  r.desfazer("ana", atual.id);
  assert.equal(r.marcas(atual.id).length, 0); assert.equal(r.marcas(p1.id).length, 1);
});

test("08 borracha por ponto acerta caneta, seta, retângulo, círculo e texto e não apaga o que está longe", () => {
  const { r, p1 } = nova();
  const c = r.marcar("ana", p1.id, linha(0, 0, 100, 0));
  const rt = r.marcar("ana", p1.id, { tipo: "retangulo", cor: "#000000", espessura: 2, pontos: [[200, 200], [300, 260]] });
  const ci = r.marcar("ana", p1.id, { tipo: "circulo", cor: "#000000", espessura: 2, pontos: [[400, 400], [500, 500]] });
  const tx = r.marcar("ana", p1.id, { tipo: "texto", cor: "#000000", espessura: 2, texto: "Oi", tamanho: 20, pontos: [[600, 100]] });
  assert.deepEqual(r.apagarNoPonto("ana", p1.id, 50, 300, 4), []);           // vazio
  assert.deepEqual(r.apagarNoPonto("ana", p1.id, 250, 230, 4), []);          // dentro do retângulo, longe da borda
  assert.equal(r.apagarNoPonto("ana", p1.id, 50, 2, 3)[0].id, c.id);
  assert.equal(r.apagarNoPonto("ana", p1.id, 300, 230, 3)[0].id, rt.id);
  assert.equal(r.apagarNoPonto("ana", p1.id, 500, 450, 3)[0].id, ci.id);
  assert.equal(r.apagarNoPonto("ana", p1.id, 610, 95, 2)[0].id, tx.id);
  assert.equal(r.marcas(p1.id).length, 0);
});

test("09 papéis: leitura não marca nem comenta; desenvolvedor não decide; estranho é recusado e registrado", () => {
  const { r, p1 } = nova();
  assert.throws(() => r.marcar("carla", p1.id, linha(0, 0, 1, 1)), (e) => e.codigo === 403);
  assert.throws(() => r.comentar("carla", "oi"), (e) => e.codigo === 403);
  assert.throws(() => r.decidir("bruno", "aprovar"), (e) => e.codigo === 403);
  assert.throws(() => r.marcar("intruso", p1.id, linha(0, 0, 1, 1)), (e) => e.codigo === 403);
  assert.throws(() => r.marcar(null, p1.id, linha(0, 0, 1, 1)), (e) => e.codigo === 401);
  assert.equal(r.estado.registro.filter((e) => e.tipo === "recusa").length, 4);
});

test("10 aprovar registra hash da versão, marcações e publicacao_autorizada=false", () => {
  const { r, p1 } = nova();
  const m = r.marcar("ana", p1.id, linha(0, 0, 10, 10));
  const d = r.decidir("ana", "aprovar");
  assert.equal(r.estado.estado, "aprovada");
  assert.equal(d.hash_versao, p1.hash);
  assert.deepEqual(d.marcacoes, [m.id]);
  assert.equal(d.publicacao_autorizada, false);
  assert.equal(C.PUBLICACAO_LIGADA, false);
});

test("11 aprovação visual nunca publica", () => {
  const { r } = nova();
  r.decidir("ana", "aprovar");
  assert.throws(() => r.publicar("ana"), (e) => e.codigo === 423);
  assert.equal(r.pacoteIntegracao().publicacao_autorizada, false);
});

test("12 ajustes e rejeição exigem motivo", () => {
  const { r } = nova();
  assert.throws(() => r.decidir("ana", "solicitar_ajustes", {}), /ajustar/);
  assert.throws(() => r.decidir("ana", "rejeitar", { nota: "   " }), /ajustar|rejeitar/);
  assert.throws(() => r.decidir("ana", "talvez", { nota: "x" }), /inválida/);
  r.decidir("ana", "solicitar_ajustes", { nota: "Botão maior" });
  assert.equal(r.estado.estado, "ajustes_solicitados");
});

test("13 não decide duas vezes; nova proposta reabre a revisão", () => {
  const { r, img } = nova();
  r.decidir("ana", "rejeitar", { nota: "fora da identidade" });
  assert.throws(() => r.decidir("ana", "aprovar"), (e) => e.codigo === 409);
  r.importarVersao("bruno", { papel: "proposta", rotulo: "Proposta 2", imagem: img[2].imagem, hash: sha(img[2].imagem) });
  assert.equal(r.estado.estado, "em_revisao");
  r.decidir("ana", "aprovar");
  assert.equal(r.estado.decisoes.length, 2);
});

test("14 voltar à versão anterior não apaga nada e reabre; avançar volta à mais nova", () => {
  const { r, p1, img } = nova();
  assert.throws(() => r.voltarVersaoAnterior("bruno"), (e) => e.codigo === 409);
  const p2 = r.importarVersao("bruno", { papel: "proposta", rotulo: "Proposta 2", imagem: img[2].imagem, hash: sha(img[2].imagem) });
  r.marcar("ana", p2.id, linha(0, 0, 5, 5));
  r.decidir("ana", "solicitar_ajustes", { nota: "volta a anterior" });
  const v = r.voltarVersaoAnterior("ana");
  assert.equal(v.id, p1.id); assert.equal(r.estado.estado, "em_revisao");
  assert.equal(r.estado.versoes.length, 3); assert.equal(r.marcas(p2.id).length, 1);
  assert.equal(r.avancarVersao("ana").id, p2.id);
  assert.throws(() => r.avancarVersao("ana"), (e) => e.codigo === 409);
  assert.throws(() => r.voltarVersaoAnterior("carla"), (e) => e.codigo === 403);
});

test("15 comentários: autoria, versão, texto vazio recusado", () => {
  const { r, p1, atual } = nova();
  const c = r.comentar("bruno", "  Ajustei o espaçamento ");
  assert.equal(c.texto, "Ajustei o espaçamento"); assert.equal(c.autor, "bruno"); assert.equal(c.versao, p1.id);
  assert.equal(r.comentar("ana", "na atual", { versao: atual.id }).versao, atual.id);
  assert.throws(() => r.comentar("ana", "   "), /vazio/);
});

test("16 envio da imagem marcada guarda hash do original e da marcada, sem tocar o original", () => {
  const { r, p1 } = nova();
  r.marcar("ana", p1.id, linha(0, 0, 9, 9));
  const e = r.registrarEnvio("ana", { versao: p1.id, imagem: "data:image/png;base64,AAA", hash: sha("AAA") });
  assert.equal(e.hash_original, p1.hash); assert.equal(e.hash_marcada, sha("AAA")); assert.equal(e.marcacoes.length, 1);
  assert.equal(r.versao(p1.id).hash, p1.hash);
  assert.throws(() => r.registrarEnvio("carla", { versao: p1.id, imagem: "x", hash: "h" }), (x) => x.codigo === 403);
  assert.throws(() => r.registrarEnvio("ana", { versao: p1.id, imagem: "x" }), /hash/);
});

test("17 registro encadeado: íntegro, e qualquer adulteração é detectada", () => {
  const { r, p1 } = nova();
  r.marcar("ana", p1.id, linha(0, 0, 9, 9)); r.decidir("ana", "aprovar");
  assert.deepEqual(r.conferirCadeia(), { ok: true, eventos: r.estado.registro.length });
  const salvo = r.exportar();
  salvo.registro[2].por = "outra pessoa";
  assert.throws(() => C.abrirRevisao(salvo), (e) => e.codigo === 422);
  const salvo2 = r.exportar(); salvo2.registro.splice(1, 1);
  assert.throws(() => C.abrirRevisao(salvo2), (e) => e.codigo === 422);
});

test("18 exportar e reabrir preserva marcações, pilhas de desfazer, decisões e autoria", () => {
  const { r, p1 } = nova();
  r.marcar("ana", p1.id, linha(0, 0, 9, 9)); r.marcar("bruno", p1.id, linha(1, 1, 8, 8));
  r.decidir("ana", "solicitar_ajustes", { nota: "x" });
  const r2 = C.abrirRevisao(JSON.parse(JSON.stringify(r.exportar())));
  assert.deepEqual(r2.marcas(p1.id).map((f) => f.autor), ["ana", "bruno"]);
  assert.equal(r2.estado.estado, "ajustes_solicitados");
  r2.desfazer("bruno", p1.id); assert.equal(r2.marcas(p1.id).length, 1);
  assert.ok(Object.isFrozen(r2.versao(p1.id)));
});

test("19 pacote de integração: formato, sem imagens por padrão, com hashes e cadeia", () => {
  const { r, p1 } = nova();
  r.marcar("ana", p1.id, linha(0, 0, 9, 9));
  const p = r.pacoteIntegracao();
  assert.equal(p.formato, "sol.aprovacao-visual/1");
  assert.ok(p.versoes.every((v) => v.imagem.startsWith("ref:") && v.hash.startsWith("sha256:")));
  assert.equal(p.cadeia.ok, true); assert.equal(p.proposta, p1.id);
  assert.ok(r.pacoteIntegracao({ comImagens: true }).versoes[0].imagem.startsWith("data:"));
  p.marcacoes[p1.id][0].cor = "#000000"; // pacote é cópia
  assert.equal(r.marcas(p1.id)[0].cor, "#e53935");
});

test("20 geometria: distância a segmento e caixa do texto", () => {
  assert.equal(C.distSeg(5, 5, 0, 0, 10, 0), 5);
  assert.equal(C.distSeg(-3, 4, 0, 0, 10, 0), 5);
  assert.equal(C.distSeg(1, 1, 2, 2, 2, 2), Math.hypot(1, 1));
  const c = C.caixa({ tipo: "texto", texto: "abcd", tamanho: 10, pontos: [[0, 20]] });
  assert.deepEqual([c.x0, c.y0, c.x1], [0, 10, 24]);
});

test("21 desenharForma chama o canvas para cada tipo (pressão da caneta muda a largura)", () => {
  const larguras = []; const ctx = new Proxy({}, { get: (o, k) => (k in o ? o[k] : () => {}), set: (o, k, v) => { if (k === "lineWidth") larguras.push(v); o[k] = v; return true; } });
  C.desenharForma(ctx, { tipo: "caneta", cor: "#000000", espessura: 10, pontos: [[0, 0, 0.1], [5, 5, 0.1], [9, 9, 1]] });
  assert.ok(larguras.includes(10 * (0.35 + 1.3 * 0.1)) && larguras.includes(10 * (0.35 + 1.3 * 1)));
  for (const t of ["seta", "retangulo", "circulo"]) C.desenharForma(ctx, { tipo: t, cor: "#000000", espessura: 2, pontos: [[0, 0], [9, 9]] });
  C.desenharForma(ctx, { tipo: "texto", cor: "#000000", espessura: 2, texto: "x", pontos: [[0, 0]] });
});

test("22 limpar apaga tudo numa só ação desfazível", () => {
  const { r, p1 } = nova();
  r.marcar("ana", p1.id, linha(0, 0, 9, 9)); r.marcar("ana", p1.id, linha(0, 9, 9, 0));
  r.limpar("ana", p1.id); assert.equal(r.marcas(p1.id).length, 0);
  r.desfazer("ana", p1.id); assert.equal(r.marcas(p1.id).length, 2);
});

test("23 conversa: texto, imagem marcada e áudio com hash; mensagem vazia recusada; leitura não escreve", () => {
  const { r, p1 } = nova();
  const e = r.registrarEnvio("ana", { versao: p1.id, imagem: "data:image/png;base64,AA", hash: sha("AA") });
  const au = { dados: "data:audio/webm;base64,GkXf", hash: sha("GkXf"), duracao: 3.24 };
  const m = r.enviarMensagem("ana", { texto: "  veja  ", envio: e.id, audio: au });
  assert.equal(m.texto, "veja"); assert.equal(m.envio, e.id); assert.equal(m.audio.tipo, "audio/webm"); assert.equal(m.audio.duracao, 3.2);
  assert.equal(r.estado.envios[0].mensagem, m.id);
  assert.equal(r.enviarMensagem("bruno", { audio: au }).texto, null);
  assert.throws(() => r.enviarMensagem("ana", {}), /vazia/);
  assert.throws(() => r.enviarMensagem("ana", { envio: "E-9999" }), /inexistente/);
  assert.throws(() => r.enviarMensagem("ana", { audio: { ...au, dados: "data:text/plain;base64,AA" } }), /áudio inválido/);
  assert.throws(() => r.enviarMensagem("ana", { audio: { ...au, hash: "" } }), /hash/);
  assert.throws(() => r.enviarMensagem("ana", { audio: { ...au, duracao: 301 } }), /5 min/);
  assert.throws(() => r.enviarMensagem("carla", { texto: "oi" }), (x) => x.codigo === 403);
  const p = r.pacoteIntegracao();
  assert.equal(p.mensagens.length, 2); assert.equal(p.mensagens[0].audio.dados, `ref:${m.id}`);
  assert.equal(r.pacoteIntegracao({ comImagens: true }).mensagens[0].audio.dados, au.dados);
  assert.ok(r.estado.registro.some((ev) => ev.tipo === "mensagem" && ev.dados.audio.hash === au.hash));
});

test("24 decisão guarda as marcações da tela atual e da proposta", () => {
  const { r, atual, p1 } = nova();
  const a = r.marcar("ana", atual.id, linha(0, 0, 9, 9)); const b = r.marcar("ana", p1.id, linha(0, 0, 9, 9));
  const d = r.decidir("ana", "solicitar_ajustes", { nota: "as duas" });
  assert.deepEqual(d.marcacoes, [b.id]); assert.deepEqual(d.marcacoes_atual, [a.id]);
});
