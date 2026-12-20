// Testes do núcleo do ditado com privacidade (apontamento do D4 49e7e84). Uso: node --test aprovacao-visual/teste/ditado.test.cjs
const test = require("node:test");
const assert = require("node:assert/strict");
const D = require("../ditado/ditado-privado.js");

const armazem = (ini = {}) => { const m = new Map(Object.entries(ini)); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), m }; };
const SEMPRE = D.novoConsentimento("sempre", "2026-12-20T00:00:00Z");
const SESSAO = D.novoConsentimento("sessao", "2026-12-20T00:00:00Z");

test("T01 ditado vem desligado: aparelho novo não dita, pergunta se quer ligar", () => {
  const p = D.lerPreferencias(armazem());
  assert.deepEqual(p, { ligado: false, consentimento: null });
  assert.equal(D.decidir({ ...p, temSR: true, local: "available" }).acao, "perguntar_ligar");
  assert.equal(D.decidir({ temSR: true }).acao, "perguntar_ligar", "sem argumentos = desligado");
});
test("T02 navegador sem reconhecimento: indisponível, mesmo ligado e autorizado", () => {
  assert.equal(D.decidir({ ligado: true, temSR: false, local: "available", consentimento: SEMPRE }).acao, "indisponivel");
});
test("T03 local disponível vem primeiro, mesmo havendo autorização externa", () => {
  assert.deepEqual(D.decidir({ ligado: true, temSR: true, local: "available" }), { acao: "ditar", local: true });
  assert.deepEqual(D.decidir({ ligado: true, temSR: true, local: "available", consentimento: SEMPRE }), { acao: "ditar", local: true });
});
test("T04 pacote local baixável: pergunta antes de baixar; baixando: aguarda (não manda para fora)", () => {
  assert.equal(D.decidir({ ligado: true, temSR: true, local: "downloadable", consentimento: SEMPRE }).acao, "perguntar_baixar");
  assert.equal(D.decidir({ ligado: true, temSR: true, local: "downloading", consentimento: SEMPRE }).acao, "aguardar_download");
});
test("T05 só externo (ou navegador que não informa): sem consentimento, pede; nunca dita direto", () => {
  for (const local of ["unavailable", "desconhecido", undefined]) {
    assert.equal(D.decidir({ ligado: true, temSR: true, local }).acao, "pedir_consentimento", String(local));
  }
});
test("T06 só externo com consentimento válido (sempre ou só desta vez): dita externo", () => {
  assert.deepEqual(D.decidir({ ligado: true, temSR: true, local: "unavailable", consentimento: SEMPRE }), { acao: "ditar", local: false });
  assert.deepEqual(D.decidir({ ligado: true, temSR: true, local: "desconhecido", consentimento: SESSAO }), { acao: "ditar", local: false });
});
test("T07 consentimento inválido não vale: versão do aviso antiga, sem 'externo', modo estranho", () => {
  assert.equal(D.consentimentoValido({ ...SEMPRE, versao_aviso: D.VERSAO_AVISO - 1 }), false);
  assert.equal(D.consentimentoValido({ ...SEMPRE, externo: "sim" }), false);
  assert.equal(D.consentimentoValido({ ...SEMPRE, modo: "talvez" }), false);
  assert.equal(D.consentimentoValido(null), false);
  assert.equal(D.decidir({ ligado: true, temSR: true, local: "unavailable", consentimento: { ...SEMPRE, versao_aviso: 0 } }).acao, "pedir_consentimento");
  assert.throws(() => D.novoConsentimento("talvez"), /inválido/);
});
test("T08 'só desta vez' nunca é gravado no aparelho; 'sempre' é", () => {
  const a = armazem();
  D.gravarPreferencias(a, { ligado: true, consentimento: SESSAO });
  assert.deepEqual(JSON.parse(a.getItem(D.CHAVE)), { ligado: true, consentimento: null });
  assert.equal(D.lerPreferencias(a).consentimento, null);
  D.gravarPreferencias(a, { ligado: true, consentimento: SEMPRE });
  assert.deepEqual(D.lerPreferencias(a), { ligado: true, consentimento: SEMPRE });
});
test("T09 preferência adulterada com 'sessao' gravada é ignorada na leitura", () => {
  const a = armazem({ [D.CHAVE]: JSON.stringify({ ligado: true, consentimento: SESSAO }) });
  assert.equal(D.lerPreferencias(a).consentimento, null);
});
test("T10 preferência ilegível ou de tipo errado volta ao padrão seguro (desligado)", () => {
  for (const v of ["{quebrado", "true", "[]", JSON.stringify({ ligado: "sim" }), "null"]) {
    const p = D.lerPreferencias(armazem({ [D.CHAVE]: v }));
    assert.equal(p.ligado, false, v); assert.equal(p.consentimento, null, v);
  }
  const quebra = { getItem() { throw new Error("bloqueado"); } };
  assert.deepEqual(D.lerPreferencias(quebra), { ligado: false, consentimento: null });
  assert.doesNotThrow(() => D.gravarPreferencias({ setItem() { throw new Error("cheio"); } }, { ligado: true }));
});
test("T11 aviso nomeia o serviço externo provável do navegador", () => {
  assert.match(D.servicoExterno("Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 Chrome/131.0 Safari/537.36 Edg/131.0"), /Microsoft/);
  assert.match(D.servicoExterno("Mozilla/5.0 (Linux; Android 14; SM-X710) Chrome/131.0 Safari/537.36"), /Google/);
  assert.match(D.servicoExterno("Mozilla/5.0 (Linux; Android 14) SamsungBrowser/26.0 Chrome/122.0 Safari/537.36"), /Samsung/);
  assert.match(D.servicoExterno("Mozilla/5.0 (iPad) AppleWebKit/605 Version/18 Safari/605.1"), /Apple/);
  assert.equal(D.servicoExterno(""), "o fabricante do navegador");
});
test("T12 chave e língua fixas (o D7 não precisa configurar nada)", () => {
  assert.equal(D.CHAVE, "sol-ditado-v1"); assert.equal(D.LINGUA, "pt-BR"); assert.equal(D.VERSAO_AVISO, 1);
});
