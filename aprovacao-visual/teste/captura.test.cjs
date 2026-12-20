// Testes do núcleo da captura (etapa 4). Uso: node --test aprovacao-visual/teste/captura.test.cjs
const test = require("node:test");
const assert = require("node:assert/strict");
const K = require("../captura/captura-core.js");

const H = "sha256:" + "a".repeat(64);
const IMG = "data:image/png;base64,iVBORw0KGgo=";
const AUD = "data:audio/webm;base64,GkXfo0I=";
const EST = "https://rf-sistemas.github.io";

test("K01 tela do próprio Estúdio abre com leitura; outro sistema no mesmo site abre isolado", () => {
  const prev = K.avaliarEndereco(EST + "/solutions-estudio/previas/p41.html", { origemEstudio: EST, confiaveis: [EST + "/solutions-estudio/"] });
  assert.equal(prev.permitido, true); assert.equal(prev.isolado, false); assert.match(prev.sandbox, /allow-same-origin/);
  const mr = K.avaliarEndereco(EST + "/contas-por-empresa/", { origemEstudio: EST, confiaveis: [EST + "/solutions-estudio/"] });
  assert.equal(mr.permitido, true); assert.equal(mr.mesmaOrigem, true); assert.equal(mr.isolado, true);
  assert.doesNotMatch(mr.sandbox, /allow-same-origin/, "sistema de outro projeto nunca recebe a origem do Estúdio");
  assert.match(mr.motivo, /isolado/);
});
test("K02 outro site abre isolado; javascript:, data: e http externo são recusados", () => {
  assert.equal(K.avaliarEndereco("https://exemplo.test/app", { origemEstudio: EST }).isolado, true);
  assert.equal(K.avaliarEndereco("javascript:alert(1)", { origemEstudio: EST }).permitido, false);
  assert.equal(K.avaliarEndereco("data:text/html,oi", { origemEstudio: EST }).permitido, false);
  assert.equal(K.avaliarEndereco("http://exemplo.test/", { origemEstudio: EST }).permitido, false);
  assert.equal(K.avaliarEndereco("http://127.0.0.1:8080/x", { origemEstudio: EST }).permitido, true);
  assert.equal(K.avaliarEndereco("::::", { origemEstudio: "null" }).permitido, false);
});
test("K03 confiável só por prefixo do Estúdio: caminho parecido não engana", () => {
  const r = K.avaliarEndereco(EST + "/solutions-estudio-falso/", { origemEstudio: EST, confiaveis: [EST + "/solutions-estudio/"] });
  assert.equal(r.isolado, true);
  const outro = K.avaliarEndereco("https://rf-sistemas.github.io.evil.test/solutions-estudio/", { origemEstudio: EST, confiaveis: [EST + "/solutions-estudio/"] });
  assert.equal(outro.isolado, true); assert.equal(outro.mesmaOrigem, false);
});
test("K04 métodos de captura em ordem, print sempre como reserva", () => {
  assert.deepEqual(K.escolherMetodos({ leituraPermitida: true, temCapturaTela: true }).map((m) => m.id), ["dom", "tela", "print"]);
  assert.deepEqual(K.escolherMetodos({ leituraPermitida: false, temCapturaTela: true }).map((m) => m.id), ["tela", "print"]);
  assert.deepEqual(K.escolherMetodos({}).map((m) => m.id), ["print"]);
  assert.equal(K.escolherMetodos({ temCapturaTela: true })[0].pergunta, true, "captura da aba pede permissão");
});
test("K05 falhas do navegador viram orientação para importar o print", () => {
  for (const n of ["NotAllowedError", "NotSupportedError", "NotReadableError", "SecurityError", "AbortError", "Qualquer"]) assert.match(K.explicarFalha(n), /Importar print/);
  assert.match(K.explicarFalha("NotSupportedError"), /S Pen/);
});
test("K06 região: normaliza arrasto ao contrário, prende na tela e ignora toque sem querer", () => {
  assert.deepEqual(K.normalizarRegiao([300, 200], [100, 50], { largura: 1000, altura: 800 }), { x: 100, y: 50, largura: 200, altura: 150 });
  assert.deepEqual(K.normalizarRegiao([-20, -10], [50, 40], { largura: 1000, altura: 800 }), { x: 0, y: 0, largura: 50, altura: 40 });
  assert.equal(K.normalizarRegiao([10, 10], [14, 60]), null);
  assert.equal(K.normalizarRegiao([10, 10], [10 + K.REGIAO_MIN, 10 + K.REGIAO_MIN]).largura, K.REGIAO_MIN);
});
test("K07 região escalada para os pixels reais (tablet densidade 2)", () => {
  assert.deepEqual(K.escalarRegiao({ x: 10, y: 20, largura: 100, altura: 50 }, { largura: 400, altura: 300 }, { largura: 800, altura: 600 }), { x: 20, y: 40, largura: 200, altura: 100 });
});
const CAD = [{ codigo: "exe", site: "https://x.test/exe/", versao: 12 }, { codigo: "MR", site: "https://x.test/", versao: 494 }];
test("K08 projeto e versão: página + Estúdio + cadastro concordam → confiável", () => {
  const d = K.detectarProjeto({ pagina: { projeto: "exe", versao: 12 }, estudio: { projeto: "EXE", versao: "12" }, url: "https://x.test/exe/clientes.html", cadastro: CAD });
  assert.equal(d.projeto, "EXE"); assert.equal(d.versao, "12"); assert.equal(d.confiavel, true); assert.match(d.fonte, /página/);
});
test("K09 cadastro: vence o endereço mais específico", () => {
  const d = K.detectarProjeto({ url: "https://x.test/exe/a.html", cadastro: CAD });
  assert.equal(d.projeto, "EXE"); assert.equal(d.fonte, "endereço cadastrado");
});
test("K10 sem fonte → não identificado; projetos diferentes → divergente; versões diferentes → divergente sem versão", () => {
  assert.deepEqual(K.detectarProjeto({ url: "https://y.test/" , cadastro: CAD }), { projeto: null, versao: null, fonte: "não identificado", confiavel: false, divergente: false });
  const p = K.detectarProjeto({ pagina: { projeto: "CPE", versao: "494" }, estudio: { projeto: "EXE", versao: "12" } });
  assert.equal(p.projeto, null); assert.equal(p.divergente, true); assert.equal(p.confiavel, false);
  const v = K.detectarProjeto({ pagina: { projeto: "EXE", versao: "12" }, estudio: { projeto: "EXE", versao: "13" } });
  assert.equal(v.projeto, "EXE"); assert.equal(v.versao, null); assert.equal(v.divergente, true); assert.equal(v.confiavel, false);
});
test("K11 só o Estúdio informa (sistema isolado): vale, com a fonte dita", () => {
  const d = K.detectarProjeto({ estudio: { projeto: "CPE", versao: 494, fonte: "Estúdio (versão publicada)" } });
  assert.equal(d.confiavel, true); assert.equal(d.versao, "494"); assert.equal(d.fonte, "Estúdio (versão publicada)");
});
test("K12 navegar × desenhar: voltar a navegar com traços pede decisão", () => {
  const m = K.criarModo();
  assert.throws(() => m.riscou(), (e) => e.codigo === 409);
  m.desenhar(); m.riscou(2);
  assert.deepEqual(m.navegar(), { modo: "desenhar", precisa: ["capturar", "descartar", "continuar"] });
  assert.equal(m.estado.pendente, true);
  assert.deepEqual(m.navegar("continuar"), { modo: "desenhar" });
  assert.deepEqual(m.navegar("capturar"), { modo: "navegar", capturar: true });
  assert.equal(m.estado.tracos, 0);
  m.desenhar(); assert.deepEqual(m.navegar(), { modo: "navegar", capturar: false }, "sem traços: volta direto");
  m.desenhar(); m.riscou(); assert.deepEqual(m.navegar("descartar"), { modo: "navegar", capturar: false });
  assert.equal(m.alternar().modo, "desenhar"); assert.equal(m.alternar().modo, "navegar");
  m.desenhar(); m.riscou(); m.desfez(); assert.deepEqual(m.navegar(), { modo: "navegar", capturar: false }, "desfez o único traço: volta direto");
  assert.equal(m.desfez(), 0, "não fica negativo");
});
test("K13 barra sempre inteira dentro da área e grudando na borda", () => {
  const b = { largura: 300, altura: 50 }, a = { largura: 800, altura: 600 };
  assert.deepEqual(K.prenderBarra({ x: -100, y: 9999 }, b, a), { x: 8, y: 542 });
  assert.deepEqual(K.prenderBarra({ x: 9999, y: -5 }, b, a), { x: 492, y: 8 });
  assert.deepEqual(K.grudarBarra({ x: 20, y: 300 }, b, a), { x: 8, y: 300 });
  assert.deepEqual(K.grudarBarra({ x: 480, y: 530 }, b, a), { x: 492, y: 542 });
  assert.deepEqual(K.prenderBarra({ x: 50, y: 50 }, { largura: 900, altura: 50 }, a), { x: 8, y: 50 }, "barra maior que a área fica na margem");
});
const base = { autor: "ana", texto: "Botão some no tablet", deteccao: { projeto: "EXE", versao: "12", fonte: "página", confiavel: true } };
test("K14 pedido completo: imagem, região, áudio, autoria e nunca publica", () => {
  const p = K.montarPedido({ ...base, url: "https://x.test/exe/", agora: "2026-12-20T10:00:00-03:00", anexos: [
    { tipo: "captura", dados: IMG, hash: H, largura: 10, altura: 10 },
    { tipo: "regiao", dados: IMG, hash: H, origem: { hash_original: H, regiao: { x: 1, y: 1, largura: 9, altura: 9 } } },
    { tipo: "audio", dados: AUD, hash: H, duracao: 7 }] });
  assert.equal(p.formato, "sol.captura/1"); assert.equal(p.publicacao_autorizada, false); assert.equal(p.projeto, "EXE"); assert.equal(p.versao, "12");
  assert.equal(p.anexos.length, 3); assert.equal(p.anexos[1].origem.hash_original, H); assert.equal(p.autor, "ana");
  assert.equal(K.PUBLICACAO_LIGADA, false);
});
test("K15 pedido recusa: sem autor, vazio, anexo sem hash, tipo trocado, áudio longo, recorte sem original, excesso", () => {
  const cod = (f) => { try { f(); } catch (e) { return e.codigo; } return 0; };
  assert.equal(cod(() => K.montarPedido({ ...base, autor: "" })), 401);
  assert.equal(cod(() => K.montarPedido({ ...base, texto: "  " })), 400);
  assert.equal(cod(() => K.montarPedido({ ...base, anexos: [{ tipo: "captura", dados: IMG, hash: "x" }] })), 400);
  assert.equal(cod(() => K.montarPedido({ ...base, anexos: [{ tipo: "audio", dados: IMG, hash: H, duracao: 3 }] })), 400);
  assert.equal(cod(() => K.montarPedido({ ...base, anexos: [{ tipo: "captura", dados: "data:text/html,<b>", hash: H }] })), 400);
  assert.equal(cod(() => K.montarPedido({ ...base, anexos: [{ tipo: "audio", dados: AUD, hash: H, duracao: 301 }] })), 400);
  assert.equal(cod(() => K.montarPedido({ ...base, anexos: [{ tipo: "regiao", dados: IMG, hash: H }] })), 400);
  assert.equal(cod(() => K.montarPedido({ ...base, anexos: Array.from({ length: 11 }, () => ({ tipo: "imagem", dados: IMG, hash: H })) })), 413);
  assert.equal(cod(() => K.montarPedido({ ...base, anexos: [{ tipo: "exe", dados: IMG, hash: H }] })), 400);
  const grande = "data:image/png;base64," + "A".repeat(Math.ceil(K.LIMITE_IMAGEM * 4 / 3) + 8);
  assert.equal(cod(() => K.montarPedido({ ...base, anexos: [{ tipo: "imagem", dados: grande, hash: H }] })), 413);
});
test("K16 projeto não confiável exige confirmação da pessoa", () => {
  const div = { projeto: "EXE", versao: null, fonte: "divergente", confiavel: false, divergente: true };
  assert.throws(() => K.montarPedido({ ...base, deteccao: div }), (e) => e.codigo === 409 && /divergentes/.test(e.motivo));
  assert.throws(() => K.montarPedido({ ...base, deteccao: { confiavel: false } }), (e) => e.codigo === 409 && /confirme/.test(e.motivo));
  const p = K.montarPedido({ ...base, deteccao: div, confirmado: { projeto: "exe", versao: "13" } });
  assert.equal(p.projeto, "EXE"); assert.equal(p.versao, "13"); assert.equal(p.fonte_projeto, "confirmado pela pessoa");
});
test("K17 traços da tela viram marcações do D6 na escala da imagem (pressão da S Pen preservada)", () => {
  const m = K.tracosParaMarcacoes([{ cor: "#2f6bff", espessura: 4, pontos: [[10, 10, 0.5], [20, 30, 0.8]] }, { pontos: [[1, 1]] }], { largura: 500, altura: 400 }, { largura: 1000, altura: 800 });
  assert.equal(m.length, 1, "toque solto (1 ponto) não vira marcação");
  assert.deepEqual(m[0], { tipo: "caneta", cor: "#2f6bff", espessura: 8, pontos: [[20, 20, 0.5], [40, 60, 0.8]] });
  const AC = require("../prototipo/aprovacao-core.js");
  const r = AC.criarRevisao({ id: "CAP-T", titulo: "t", participantes: { ana: "revisor" } });
  const v = r.importarVersao("ana", { papel: "proposta", imagem: IMG, hash: H });
  assert.equal(r.marcar("ana", v.id, m[0]).tipo, "caneta", "o núcleo do D6 aceita a marcação gerada");
});
test("K18 equipamento: Dell 2 em 1 (toque + mouse), Galaxy Tab e computador", () => {
  const dell = K.perfilEquipamento({ toque: 10, ponteiroFino: true, ponteiroGrosso: false, temCapturaTela: true });
  assert.equal(dell.perfil, "2em1"); assert.equal(dell.capturaDireta, true); assert.equal(dell.alvosGrandes, true); assert.equal(dell.atalhos, true);
  assert.deepEqual(dell.rotaPrint, ["colar", "arquivo"]);
  const tab = K.perfilEquipamento({ toque: 10, ponteiroGrosso: true, android: true, temCapturaTela: false });
  assert.equal(tab.perfil, "tablet"); assert.equal(tab.capturaDireta, false); assert.deepEqual(tab.rotaPrint, ["compartilhar", "colar", "galeria"]);
  assert.equal(K.perfilEquipamento({ android: true, temCapturaTela: true }).capturaDireta, false, "Android: mesmo se a função existir, não captura a tela");
  const pc = K.perfilEquipamento({ ponteiroFino: true, temCapturaTela: true });
  assert.equal(pc.perfil, "computador"); assert.equal(pc.alvosGrandes, false);
});
test("K19 palma: toque logo depois da caneta não risca; depois de 2 s volta a riscar", () => {
  assert.equal(K.tocarRisca("touch", 1000, 1500), false);
  assert.equal(K.tocarRisca("touch", 1000, 1000 + K.PALMA_MS + 1), true);
  assert.equal(K.tocarRisca("touch", 0, 5), true);
  assert.equal(K.tocarRisca("pen", 1000, 1001), true); assert.equal(K.tocarRisca("mouse", 1000, 1001), true);
});
