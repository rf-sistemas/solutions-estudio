// Regras puras da leitura das marcações (Node, sem navegador): node --test aprovacao-visual/precisao/teste/leitura.test.cjs
const { test } = require("node:test"), A = require("node:assert/strict"), L = require("../leitura-core.js"), C = require("../../prototipo/aprovacao-core.js");
// estrutura fictícia: tabela de 6 linhas de 40 px (y 100 a 380, a 1ª é o cabeçalho) e dois botões
const E = { largura: 1280, altura: 720, tabelas: [{ id: "T1", cabecalho: true, caixa: { x0: 60, y0: 100, x1: 960, y1: 380 }, linhas: Array.from({ length: 7 }, (_, i) => ({ n: i, cabecalho: i === 0, y0: 100 + i * 40, y1: 140 + i * 40 })), colunas: [[60, 400], [400, 700], [700, 960]].map(([x0, x1], i) => ({ n: i + 1, x0, x1 })) }],
  blocos: [{ id: "B1", x0: 100, y0: 500, x1: 280, y1: 544 }, { id: "B2", x0: 310, y0: 500, x1: 490, y1: 544 }] };
const seta = (a, b, id = "M1") => ({ id, tipo: "seta", cor: "#e53935", espessura: 5, pontos: [a, b] }), area = (tipo, x0, y0, x1, y1, id = "M1") => ({ id, tipo, cor: "#e53935", espessura: 4, pontos: [[x0, y0], [x1, y1]] }), texto = (x, y, t, id) => ({ id, tipo: "texto", cor: "#e53935", espessura: 3, tamanho: 20, texto: t, pontos: [[x, y]] });
const ler = (formas, op = {}) => L.ler({ imagem: { largura: 1280, altura: 720 }, estrutura: E, formas, ...op }), ids = (i) => i.alvos.map((a) => a.id).join();
const responder = (formas, r, op = {}) => { const c = ler(formas, op).conflitos.find((k) => !k.resposta); return ler(formas, { ...op, respostas: [...(op.respostas || []), { chave: c.chave, resposta: r }] }); };

test("L01 seta: ponta exata, início, direção, porcentagem, linha e coluna", () => {
  const i = ler([seta([1100, 260], [900, 240])]).itens[0];
  A.deepEqual([i.ponta.x, i.ponta.y, i.cauda.x, i.cauda.y], [900, 240, 1100, 260]); A.equal(i.ponta.x_pct, 70.3); A.equal(i.ponta.y_pct, 33.3); A.equal(i.direcao, "para a esquerda");
  A.equal(ids(i), "T1.L3"); A.equal(i.alvos[0].coluna, 3); A.match(i.alvos[0].descricao, /linha 3 da tabela \(sem contar o cabeçalho\), coluna 3/);
});
test("L02 ponta na divisa: pergunta pelas DUAS linhas, não afirma nenhuma e não fica pronta", () => {
  for (const y of [252, 256, 259, 260, 261, 264, 268]) { const l = ler([seta([1100, y + 30], [900, y])]), c = l.conflitos[0]; A.equal(l.pronto, false, "y " + y); A.equal(c.tipo, "entre_linhas"); A.deepEqual(c.opcoes.map((o) => o.id), ["T1.L3.C3", "T1.L4.C3", "todas", "entre"]); A.equal(l.itens[0].alvos.length, 0); A.match(L.paraTexto(l), /EM ABERTO, não executar/); }
});
test("L03 respostas: uma linha, as duas ou o espaço entre elas", () => {
  const f = [seta([1100, 300], [900, 260])]; let l = responder(f, "T1.L4.C3"); A.equal(l.pronto, true); A.equal(ids(l.itens[0]), "T1.L4"); A.match(L.paraTexto(l), /Esclarecido: .*divisa entre a linha 3 e a linha 4.* Resposta: linha 4/);
  A.equal(ids(responder(f, "todas").itens[0]), "T1.L3,T1.L4"); l = responder(f, "entre"); A.match(l.itens[0].alvos[0].descricao, /espaço entre a linha 3 e a linha 4/);
  l = responder(f, "nenhuma"); A.equal(l.pronto, true); A.equal(l.itens[0].alvos[0].tipo, "regiao"); A.equal(l.conflitos[0].opcoes.some((o) => o.id === "nenhuma"), false); A.match(L.paraTexto(l), /Nenhuma das opções/);
  l = ler(f, { ignoradas: [f[0].id], anotacoes: [{ marcacao: f[0].id, texto: "trocar o valor" }] }); A.equal(l.pronto, true); A.equal(l.itens[0].descartada, true); A.match(L.paraTexto(l), /tirou da leitura: “trocar o valor”/);   // o pedido escrito não some junto
});
test("L04 mexer na marca faz a pergunta voltar; resposta que não é opção não vale", () => {
  const f = [seta([1100, 300], [900, 260])], c = ler(f).conflitos[0]; A.equal(ler([seta([1100, 300], [900, 261])], { respostas: [{ chave: c.chave, resposta: "T1.L4.C3" }] }).pronto, false); A.equal(ler(f, { respostas: [{ chave: c.chave, resposta: "T1.L9" }] }).pronto, false);
});
test("L05 primeira e última linha não perguntam na borda de fora; a divisa com o cabeçalho pergunta", () => {
  A.equal(ids(ler([seta([1100, 300], [900, 377])]).itens[0]), "T1.L6"); A.deepEqual(ler([seta([1100, 100], [900, 141])]).conflitos[0].opcoes.slice(0, 2).map((o) => o.id), ["T1.cab.C3", "T1.L1.C3"]);
});
test("L06 seta que parou ao lado da tabela: altura e rumo na mesma linha valem; se discordam, pergunta", () => {
  A.equal(ids(ler([seta([1200, 240], [980, 240])]).itens[0]), "T1.L3"); const l = ler([seta([1100, 360], [990, 242])]); A.equal(l.pronto, false);
});
test("L07 botões: dentro, a caminho, no vão entre dois, longe de tudo e fora da imagem", () => {
  A.equal(ids(ler([seta([190, 650], [190, 520])]).itens[0]), "B1"); A.equal(ids(ler([seta([190, 650], [190, 556])]).itens[0]), "B1");
  A.equal(ler([seta([295, 640], [295, 522])]).conflitos[0].tipo, "alvo_parcial"); A.equal(ler([seta([800, 650], [900, 600])]).conflitos[0].tipo, "sem_alvo"); A.equal(ler([seta([800, 650], [900, 740])]).conflitos[0].tipo, "fora");
  const l = responder([seta([800, 650], [900, 600])], "descartar"); A.equal(l.pronto, true); A.equal(l.itens[0].descartada, true); A.doesNotMatch(L.paraTexto(l), /1\. Seta/);
});
test("L08 círculo, retângulo e destacador: uma linha, várias inteiras e linha pela metade", () => {
  const c = ler([area("circulo", 710, 222, 860, 258)]).itens[0]; A.equal(ids(c), "T1.L3"); A.deepEqual([c.centro.x, c.centro.y, c.raio_x, c.raio_y], [785, 240, 75, 18]);
  A.equal(ids(ler([area("retangulo", 70, 183, 950, 297)]).itens[0]), "T1.L2,T1.L3,T1.L4"); A.equal(ler([area("retangulo", 70, 183, 950, 280)]).conflitos[0].tipo, "alvo_parcial"); A.equal(ler([area("circulo", 710, 240, 860, 280)]).conflitos[0].tipo, "alvo_parcial");
  const d = { id: "M1", tipo: "destacador", cor: "#fdd835", espessura: 26, pontos: [[70, 240], [650, 240]] }; const i = ler([d]).itens[0]; A.equal(ids(i), "T1.L3"); A.deepEqual([i.caixa.y0, i.caixa.y1], [227, 253]);
});
test("L09 seta que segue para outra marca: sem alvo próprio vale o dela; com alvo próprio diferente, pergunta", () => {
  const ci = area("circulo", 80, 480, 300, 564, "M1"); A.equal(ids(ler([ci, seta([20, 640], [60, 580], "M2")]).itens[1]), "B1");
  const de = { id: "M1", tipo: "destacador", cor: "#fdd835", espessura: 36, pontos: [[60, 200], [960, 200]] }, l = ler([de, seta([900, 420], [880, 234], "M2")]); A.equal(l.conflitos[0].tipo, "seta_ou_marca"); A.deepEqual(l.conflitos[0].opcoes.slice(0, 2).map((o) => o.id), ["T1.L3.C3", "T1.L2"]);
});
test("L10 texto vai para a marca mais próxima (cauda da seta); empate pergunta; longe vira comentário geral", () => {
  const s1 = seta([1100, 160], [900, 160], "M1"), s2 = seta([1100, 320], [900, 320], "M2");
  let l = ler([s1, s2, texto(1105, 326, "remover", "M3")]); A.deepEqual(l.itens.map((i) => i.textos), [[], ["remover"], []]); A.deepEqual(l.itens[2].ligado_a, [2]);
  const f = [s1, s2, texto(1105, 247, "corrigir", "M3")]; l = ler(f); A.equal(l.conflitos[0].tipo, "texto_dividido"); A.deepEqual(responder(f, "MM1").itens.map((i) => i.textos.length), [1, 0, 0]); A.deepEqual(responder(f, "todas").itens.map((i) => i.textos.length), [1, 1, 0]); A.equal(responder(f, "nenhuma").itens[2].solto, true);
  A.equal(ler([s1, texto(100, 660, "boa tela", "M2")]).itens[1].solto, true);
});
test("L11 pedidos opostos no mesmo lugar perguntam; complementares e em linhas diferentes não", () => {
  const f = (a, b, y = 240) => [seta([1100, 240], [900, 240], "M1"), area("retangulo", 70, y - 14, 300, y + 14, "M2")].concat([]), an = (a, b) => ({ anotacoes: [{ marcacao: "M1", texto: a }, { marcacao: "M2", texto: b }] });
  const l = ler(f(), an("remover esta linha", "manter como está")); A.equal(l.conflitos[0].tipo, "pedidos_opostos"); const r = responder(f(), l.conflitos[0].opcoes[0].id, an("remover esta linha", "manter como está")); A.deepEqual([r.pronto, r.itens[0].textos, r.itens[1].textos, r.itens[1].anulados], [true, ["remover esta linha"], [], ["manter como está"]]);
  A.equal(ler(f(), an("aumentar a fonte", "trocar para azul")).pronto, true); A.equal(ler(f("", "", 320), an("remover", "manter")).pronto, true); A.equal(ler(f(), an("trocar para azul", "trocar para verde")).pronto, false);
  A.equal(L.seOpoem("não remover", "manter"), false); A.equal(L.seOpoem("não remover", "remover"), true); A.equal(L.seOpoem("retirar o valor", "apagar o valor"), false);
});
test("L12 texto que cita outra linha pergunta; destino (“para a linha 2”) e linha certa não", () => {
  const f = [seta([1100, 240], [900, 240])], an = (t) => ({ anotacoes: [{ marcacao: "M1", texto: t }] }); const l = ler(f, an("apagar a linha 5")); A.equal(l.conflitos[0].tipo, "texto_diverge"); A.equal(ids(responder(f, "texto", an("apagar a linha 5")).itens[0]), "T1.L5"); A.equal(ids(responder(f, "marca", an("apagar a linha 5")).itens[0]), "T1.L3");
  for (const t of ["apagar a linha 3", "mover para a linha 2", "colocar abaixo da linha 5"]) A.equal(ler(f, an(t)).pronto, true, t); A.deepEqual(L.linhasCitadas("linhas 2 a 4 e linha 7"), [2, 3, 4, 7]);
});
test("L13 caneta: seta em dois traços é uma marca só; reta sem ponta pergunta qual lado; volta fechada é círculo", () => {
  const cn = (id, p) => ({ id, tipo: "caneta", cor: "#e53935", espessura: 4, pontos: p }); const l = ler([cn("M1", [[1100, 300], [1000, 270], [900, 240]]), cn("M2", [[922, 232], [900, 240], [916, 258]])]);
  A.equal(l.itens.length, 1); A.equal(l.itens[0].tipo, "seta"); A.deepEqual(l.itens[0].numeros, [1, 2]); A.ok(Math.hypot(l.itens[0].ponta.x - 900, l.itens[0].ponta.y - 240) < 3); A.equal(ids(l.itens[0]), "T1.L3");
  const r = [cn("M1", [[1100, 300], [900, 240]])]; A.equal(ler(r).conflitos[0].tipo, "sem_ponta"); const op = ler(r).conflitos[0].opcoes; A.equal(responder(r, op[0].rotulo.includes("(900") ? "A" : "B").itens[0].alvos[0].id, "T1.L3");
  const v = cn("M1", Array.from({ length: 50 }, (_, i) => [190 + 110 * Math.cos(i / 49 * 6.4), 522 + 36 * Math.sin(i / 49 * 6.4)])); const c = ler([v]).itens[0]; A.equal(c.tipo, "circulo"); A.equal(ids(c), "B1");
});
test("L14 sem leitura da imagem ficam só as coordenadas: nada é afirmado nem inventado", () => { const l = L.ler({ imagem: { largura: 1280, altura: 720 }, estrutura: null, formas: [seta([1100, 300], [900, 260])] }); A.equal(l.estrutura_lida, false); A.equal(l.itens[0].alvos.length, 0); A.equal(l.itens[0].ponta.y, 260); A.equal(l.conflitos.length, 0); });
test("L15 texto da leitura respeita o limite e diz o que ficou de fora", () => { const f = Array.from({ length: 60 }, (_, k) => seta([1100, 240], [900 - k, 240], "M" + k)), t = L.paraTexto(ler(f), { max: 900 }); A.ok(t.length <= 960); A.match(t, /\(\+\d+ item\(ns\) não couberam aqui\)$/); });

// ---- pelos pixels, com uma tela desenhada ponto a ponto (sem suavização)
function tela(W, H) { const d = new Uint8ClampedArray(W * H * 4).fill(255), im = { data: d, width: W, height: H }; im.r = (x0, y0, x1, y1, c) => { for (let y = Math.max(0, Math.round(y0)); y < Math.min(H, y1); y++) for (let x = Math.max(0, Math.round(x0)); x < Math.min(W, x1); x++) d.set(c, (y * W + x) * 4); }; im.linha = (a, b, e, c) => { const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1])); for (let k = 0; k <= n; k++) { const x = a[0] + (b[0] - a[0]) * k / n, y = a[1] + (b[1] - a[1]) * k / n; im.r(x - e / 2, y - e / 2, x + e / 2, y + e / 2, c); } }; return im; }
function tabelaPx(im, { y = 100, h = 36, n = 6, divisa = true } = {}) { for (let i = 0; i <= n; i++) { const y0 = y + i * h; im.r(40, y0, 700, y0 + h, i ? [255, 255, 255] : [225, 232, 246]); if (divisa) im.r(40, y0 + h - 1, 700, y0 + h, [205, 212, 226]); for (const [x, l] of [[54, 150], [300, 90], [520, 70]]) for (let k = 0; k < l; k += 7) im.r(x + k, y0 + h / 2 - 6, x + k + 4, y0 + h / 2 + 6, [20, 30, 50]); } }
const R = [229, 57, 53];
function setaPx(im, a, b, c = R) { const g = Math.atan2(b[1] - a[1], b[0] - a[0]); im.linha(a, [b[0] - 12 * Math.cos(g), b[1] - 12 * Math.sin(g)], 5, c); for (let k = 0; k <= 20; k++) { const w = k * 0.5, x = b[0] - k * Math.cos(g), y = b[1] - k * Math.sin(g); im.linha([x - w * Math.sin(g), y + w * Math.cos(g)], [x + w * Math.sin(g), y - w * Math.cos(g)], 1.5, c); } }
test("P01 acha as linhas e colunas da tabela, com e sem divisas, sem contar o cabeçalho", () => { for (const divisa of [true, false]) { const im = tela(800, 480); tabelaPx(im, { divisa }); const T = L.estrutura(im).tabelas; A.equal(T.length, 1); A.equal(T[0].cabecalho, true); A.equal(T[0].linhas.length, 7); A.equal(T[0].linhas.at(-1).n, 6); A.equal(T[0].colunas.length, 3); T[0].linhas.forEach((l, i) => A.ok(Math.abs(l.y0 - (100 + i * 36)) <= 4, `${divisa} ${l.y0}`)); } });
test("P02 texto logo acima da tabela não vira linha", () => { const im = tela(800, 480); tabelaPx(im); for (const x of [40, 130, 236, 420]) im.r(x, 76, x + 60, 90, [20, 30, 50]); A.equal(L.estrutura(im).tabelas[0].linhas.length, 7); });
test("P03 seta já no print: ponta a menos de 4 px, na linha certa, sem apagar a divisa que ela cobre", () => { for (const [ini, y] of [[330, 100 + 36 * 3.5], [100 + 36 * 4 + 2, 100 + 36 * 4]]) { const im = tela(800, 480); tabelaPx(im); setaPx(im, [780, ini], [640, y]); const p = L.lerPrint(im), l = L.ler({ imagem: { largura: 800, altura: 480 }, estrutura: L.estrutura(im, p), doPrint: p.marcas }); A.deepEqual(p.marcas.map((m) => m.tipo), ["seta"]); A.ok(Math.hypot(l.itens[0].ponta.x - 640, l.itens[0].ponta.y - y) < 4); if (y % 36 === 28) A.deepEqual(l.conflitos[0].opcoes.slice(0, 2).map((o) => o.id.slice(0, 5)), ["T1.L3", "T1.L4"]); else A.equal(ids(l.itens[0]), "T1.L3"); } });
test("P04 destacador e retângulo no print; botão cheio e contorno fino de campo não são marca", () => {
  const im = tela(800, 480); tabelaPx(im); for (let y = 100 + 36 * 2 + 4; y < 100 + 36 * 3 - 4; y++) for (let x = 44; x < 500; x++) { const j = (y * 800 + x) * 4; if (im.data[j] > 200) im.data.set([254, 239, 150], j); } for (const [a, b] of [[[300, 250], [420, 250]], [[420, 250], [420, 280]], [[420, 280], [300, 280]], [[300, 280], [300, 250]]]) im.linha(a, b, 4, R);
  im.r(60, 400, 200, 440, [47, 107, 255]); for (const [a, b] of [[[300, 400], [500, 400]], [[500, 400], [500, 440]], [[500, 440], [300, 440]], [[300, 440], [300, 400]]]) im.linha(a, b, 1, [47, 107, 255]);
  const p = L.lerPrint(im); A.deepEqual(p.marcas.map((m) => m.tipo), ["destacador", "retangulo"]); const l = L.ler({ imagem: { largura: 800, altura: 480 }, estrutura: L.estrutura(im, p), doPrint: p.marcas }); A.deepEqual(l.itens.map(ids), ["T1.L2", "T1.L4"]);
});

test("P05 seta comprida quase deitada em cima da divisa não some com ela: mesmas linhas, com desvio de até 3 px (menos da metade da faixa de dúvida, de 7 px)", () => {
  const limpa = tela(800, 480); tabelaPx(limpa); const t0 = L.estrutura(limpa).tabelas[0];
  for (const [xa, xb] of [[780, 120], [780, 420], [560, 60]]) for (const dy of [0, 3, 6]) { const y = 100 + 36 * 4, im = tela(800, 480); tabelaPx(im); setaPx(im, [xa, y + dy], [xb, y]); const t = L.estrutura(im, L.lerPrint(im)).tabelas[0], d = [xa, xb, dy].join();
    A.equal(t.linhas.length, t0.linhas.length, d); t.linhas.forEach((l, k) => A.ok(Math.abs(l.y0 - t0.linhas[k].y0) <= 3 && Math.abs(l.y1 - t0.linhas[k].y1) <= 3, d + " linha " + k + " " + JSON.stringify([l, t0.linhas[k]]))); A.ok(Math.abs(t.caixa.x0 - t0.caixa.x0) <= 3 && Math.abs(t.caixa.x1 - t0.caixa.x1) <= 3, d + " largura " + JSON.stringify(t.caixa)); }
});

// ---- o que mudou no núcleo da marcação
const nova = () => { const r = C.criarRevisao({ id: "R", titulo: "t", participantes: { ana: "revisor", carla: "leitura" } }); const v = r.importarVersao("ana", { papel: "proposta", imagem: "data:,x", hash: "h" }); return { r, v: v.id }; };
test("N01 ajuste fino: mantém o id, vira um passo de desfazer e volta exato, também depois de salvar e reabrir", () => {
  let { r, v } = nova(); const f = r.marcar("ana", v, seta([10, 10], [50, 50])); for (let k = 1; k <= 3; k++) r.ajustar("ana", v, f.id, [[10, 10], [50, 50 + k]], { juntar: true });
  A.deepEqual(r.marcas(v)[0].pontos[1], [50, 53]); A.equal(r.marcas(v)[0].id, f.id); r = C.abrirRevisao(JSON.parse(JSON.stringify(r.exportar()))); r.desfazer("ana", v); A.deepEqual(r.marcas(v)[0].pontos[1], [50, 50]); r.desfazer("ana", v); A.equal(r.marcas(v).length, 0); r.refazer("ana", v); A.deepEqual(r.marcas(v)[0].pontos[1], [50, 50]); r.refazer("ana", v); A.deepEqual(r.marcas(v)[0].pontos[1], [50, 53]); A.equal(r.conferirCadeia().ok, true);
  A.throws(() => r.ajustar("carla", v, f.id, [[0, 0], [1, 1]]), /não pode marcar/); A.throws(() => r.ajustar("ana", v, f.id, [[0, 0]]), /início e fim/);
});
test("N02 esclarecimento: com autor, no registro e no pacote; a nova resposta substitui; só leitura não responde", () => { const { r, v } = nova(), q = { chave: "k", pergunta: "Qual?", resposta: "A" }; r.esclarecer("ana", v, q); r.esclarecer("ana", v, { ...q, resposta: "B" }); const p = r.pacoteIntegracao(); A.deepEqual(p.esclarecimentos.map((e) => [e.resposta, e.por]), [["B", "ana"]]); A.equal(p.registro.filter((e) => e.tipo === "esclareceu").length, 2); A.equal(p.cadeia.ok, true); A.throws(() => r.esclarecer("carla", v, q), /não pode comentar/); A.throws(() => r.esclarecer("ana", v, { ...q, resposta: "" }), /sem pergunta ou resposta/); });
test("N03 destacador é uma marcação completa: valida, apaga e tem a altura da faixa; revisão antiga abre", () => { const { r, v } = nova(); r.marcar("ana", v, { tipo: "destacador", cor: "#fdd835", espessura: 20, pontos: [[10, 50], [200, 50]] }); A.deepEqual(r.observacoes(v)[0].caixa, { x0: 10, y0: 40, x1: 200, y1: 60 }); A.equal(r.apagarNoPonto("ana", v, 100, 57, 2).length, 1); const e = r.exportar(); delete e.esclarecimentos; A.equal(C.abrirRevisao(e).estado.esclarecimentos.length, 0); });
// ---- parecer do D5 sobre o a33c9da
const px = (W, H) => ({ width: W, height: H, data: new Uint8ClampedArray(W * H * 4).fill(255) }), risca = (t, x0, y0, x1, y1) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) t.data.set([229, 57, 53], (y * t.width + x) * 4); return t; };
test("N04 traço fino que a leitura deixa de fora aparece no aviso; aceito, entra; descartado pela pessoa, não avisa", () => {
  const t = L.daImagem(risca(px(1280, 600), 200, 300, 600, 302)), ep = (m = {}) => ({ ligada: true, aceitas: [], descartadas: [], ...m }); A.equal(L.marcasDoPrint(t, ep()).length, 0); const f = L.foraDoPrint(t, ep()); A.equal(f.length, 1); A.match(L.avisosDoPrint(t, ep()).join(" "), /fora da leitura/); A.equal(L.marcasDoPrint(t, ep({ aceitas: [f[0].id] })).length, 1); A.equal(L.avisosDoPrint(t, ep({ descartadas: [f[0].id] })).length, 0);
});
test("N05 demanda: sem leitura não segue; lida, segue; marca mexida depois vence a leitura; dúvida aberta não segue", () => {
  const { r, v } = nova(), f = r.marcar("ana", v, seta([10, 10], [50, 50])), s = r.estado, motivo = () => (C.leituraPendente(s, v, [f.id]) || {}).motivo; A.equal(motivo(), "sem_leitura");
  C.leituraFeita(s, v, { modo: "textos", em_aberto: [] }); A.equal(motivo(), undefined); r.ajustar("ana", v, f.id, [[10, 10], [60, 60]]); A.equal(motivo(), "sem_leitura"); C.leituraFeita(s, v, { modo: "textos", em_aberto: [{ pergunta: "Qual?", marcacoes: [f.id] }] }); A.equal(motivo(), "duvida"); C.leituraVencida(s, v, "lendo"); A.equal(motivo(), "sem_leitura");
  C.leituraFeita(s, v, { modo: "textos", em_aberto: [] }); s.leitura_print = { [v]: { ligada: true, aceitas: [], descartadas: ["P1"] } }; A.equal(motivo(), "sem_leitura", "mudou o que vale da imagem"); C.leituraFeita(s, v, { modo: "textos", em_aberto: [] }); r.desfazer("ana", v); A.notEqual(s.leituras[v].estado, "lida");
});
test("N06 seta pequena de cor desbotada não é lida sozinha, mas também não some: fica entre as possíveis, mesmo encostada num botão", () => {
  for (const botao of [false, true]) { const t = px(1280, 600), cor = [70, 125, 95], p = (x, y, c) => t.data.set(c, (Math.round(y) * 1280 + Math.round(x)) * 4); if (botao) for (let y = 215; y < 290; y++) for (let x = 340; x < 480; x++) p(x, y, [11, 111, 130]); for (let k = 0; k < 60; k++) for (let u = -2; u <= 2; u++) p(400 + u + k * 0.2, 292 + k, cor); for (let k = 0; k < 14; k++) for (let u = -k * 0.6; u <= k * 0.6; u++) p(400 + u, 290 + k, cor);
    const r = L.daImagem(t); A.equal(r.print.length, 0); A.ok(r.possiveis.some((m) => m.tipo === "seta"), "botão " + botao); } });
