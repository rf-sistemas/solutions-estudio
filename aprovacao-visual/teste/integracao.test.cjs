// Integração D6 → D8 com o NÚCLEO REAL do D8 (lido do ramo dele, sem alterar nada do D8).
// Uso: node --test aprovacao-visual/teste/integracao.test.cjs
//   Fonte do D8: variável D8_DIR (pasta estudio-integral/prototipo) ou, sem ela, `git show` do ramo
//   origin/claude/d8-estudio-integral (D8_REF muda o ramo). Sem nenhuma das duas, os testes com D8 são pulados.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { mkdtempSync, writeFileSync, existsSync } = require("node:fs");
const { tmpdir } = require("node:os");
const { join, resolve } = require("node:path");
const { createHash } = require("node:crypto");
const C = require("../prototipo/aprovacao-core.js");
const A = require("../integracao/adaptador-d8.js");
const DF = require("../prototipo/dados-ficticios.js");

function carregarD8() {
  if (process.env.D8_DIR) { const d = resolve(process.env.D8_DIR); return { F: require(join(d, "fluxo-core.js")), S: require(join(d, "dados-ficticios.js")), fonte: d }; }
  const ref = process.env.D8_REF || "origin/claude/d8-estudio-integral";
  try {
    const raiz = execFileSync("git", ["rev-parse", "--show-toplevel"], { cwd: __dirname }).toString().trim();
    const dir = mkdtempSync(join(tmpdir(), "d8-")), base = "estudio-integral/prototipo/";
    for (const f of ["fluxo-core.js", "dados-ficticios.js"]) writeFileSync(join(dir, f), execFileSync("git", ["show", `${ref}:${base}${f}`], { cwd: raiz }));
    const commit = execFileSync("git", ["rev-parse", "--short", ref], { cwd: raiz }).toString().trim();
    return { F: require(join(dir, "fluxo-core.js")), S: require(join(dir, "dados-ficticios.js")), fonte: `${ref} @${commit}` };
  } catch (_) { return null; }
}
const D8 = carregarD8();
const pular = D8 ? false : "núcleo do D8 indisponível (sem D8_DIR e sem o ramo do D8)";
if (D8) console.log("# D8 carregado de:", D8.fonte);

const sha = (t) => "sha256:" + createHash("sha256").update(t).digest("hex");
function revisaoDecidida(decisao, nota) {
  const r = C.criarRevisao({ id: "REV-I", titulo: "Agenda", participantes: { ana: "revisor", bruno: "desenvolvedor" } });
  const v = DF.revisoes[0].versoes;
  r.importarVersao("bruno", { papel: "atual", imagem: v[0].imagem, hash: sha(v[0].imagem) });
  const p = r.importarVersao("bruno", { papel: "proposta", imagem: v[1].imagem, hash: sha(v[1].imagem), rotulo: "Proposta 1" });
  r.marcar("ana", p.id, { tipo: "seta", cor: "#e53935", espessura: 3, pontos: [[0, 0], [50, 50]] });
  const e = r.registrarEnvio("ana", { versao: p.id, imagem: "data:image/png;base64,AA", hash: sha("AA") });
  r.enviarMensagem("ana", { texto: "veja a seta", envio: e.id });
  r.decidir("ana", decisao, { nota });
  return r;
}
function d8AguardandoTeste() {
  const e = D8.F.criarEstudio(D8.S.SEMENTE); ["renato", "func01", "func02", "func04"].forEach((u) => e.entrar(u));
  const t = e.criarDemanda("func02", "agenda", { pedido_id: "ped-d6000001", titulo: "Tela de check-in", descricao: "cartões", criterios: ["visual aprovado"] }).trabalho;
  e.enviarDemanda("func02", t.id); e.joanaAnalisa(t.id); e.joanaConclui(t.id, { ok: true, nota: "ok" });
  const o = e.emitirOrdem("renato", t.id, { agente: "dev1-claude", acionamentos: 1, assinatura: "passkey-ok" });
  e.agenteInicia("dev1-claude");
  const commit = D8.S.commitFicticio(t.id + "d6");
  e.agenteEntrega("dev1-claude", o.id, { commit, arquivos: ["src/checkin.html"], testes: { total: 2, passou: true } });
  e.parecerD3("desenvolvedor-3", t.id, { resultado: "aprovado", commit });
  return { e, t, commit };
}

test("I01 plano: ajustes viram pedirCorrecao com origem e hash da imagem marcada", () => {
  const p = A.planoD8(revisaoDecidida("solicitar_ajustes", "botão maior").pacoteIntegracao(), { trabalho: "DEM-1", usuario: "func04" });
  assert.equal(p.intencoes.length, 1); assert.equal(p.intencoes[0].acao, "pedirCorrecao");
  assert.match(p.intencoes[0].args[2], /^\[D6 REV-I · Proposta 1 · imagem marcada sha256:/);
  assert.match(p.intencoes[0].args[2], /Ajustes: botão maior$/);
  assert.equal(p.intencoes[0].origem.hash_marcada, sha("AA")); assert.equal(p.publicacao_autorizada, false);
});
test("I02 plano: aprovação visual vira evidência de teste, nunca aprovar/publicar", () => {
  const p = A.planoD8(revisaoDecidida("aprovar").pacoteIntegracao(), { trabalho: "DEM-1", usuario: "func04", commit: "abc1234" });
  assert.equal(p.intencoes[0].acao, "registrarTeste");
  assert.equal(p.intencoes[0].args[2].commit, "abc1234");
  assert.ok(!JSON.stringify(p).match(/"acao":"(aprovar|publicar)"/));
  assert.throws(() => A.planoD8(revisaoDecidida("aprovar").pacoteIntegracao(), { trabalho: "DEM-1", usuario: "func04" }), /commit/);
});
test("I03 executor recusa ação proibida e, desligado, não executa nada", () => {
  assert.equal(A.D8_LIGADO, false);
  const falso = { aprovar() { throw new Error("chamou aprovar"); }, pedirCorrecao() { throw new Error("executou desligado"); } };
  assert.throws(() => A.executarNoD8(falso, { intencoes: [{ acao: "aprovar", args: [] }] }, { ligado: true }), /proibida/);
  assert.throws(() => A.executarNoD8(falso, { intencoes: [{ acao: "publicar", args: [] }] }, { ligado: true }), /proibida/);
  const r = A.executarNoD8(falso, A.planoD8(revisaoDecidida("rejeitar", "fora da identidade").pacoteIntegracao(), { trabalho: "X", usuario: "u" }));
  assert.equal(r.executado, false);
});
test("I04 pacote com registro quebrado não integra", () => {
  const p = revisaoDecidida("rejeitar", "x").pacoteIntegracao(); p.cadeia = { ok: false, quebra: 3 };
  assert.throws(() => A.planoD8(p, { trabalho: "X", usuario: "u" }), /quebrado/);
});
test("I05 D8 real: ajustes do D6 movem o trabalho para correção pedida", { skip: pular }, () => {
  const { e, t } = d8AguardandoTeste(); assert.equal(t.estado, "aguardando_teste");
  const plano = A.planoD8(revisaoDecidida("solicitar_ajustes", "aumentar contraste").pacoteIntegracao(), { trabalho: t.id, usuario: "func04" });
  const r = A.executarNoD8(e, plano, { ligado: true });
  assert.deepEqual(r.feitas, ["pedirCorrecao"]); assert.equal(t.estado, "correcao_solicitada");
  assert.match(t.correcoes.at(-1).texto, /D6 REV-I/); assert.equal(e.conferirCadeia().ok, true);
});
test("I06 D8 real: aprovação visual vira teste humano aprovado, e o trabalho NÃO fica aprovado nem publicado", { skip: pular }, () => {
  const { e, t, commit } = d8AguardandoTeste();
  A.executarNoD8(e, A.planoD8(revisaoDecidida("aprovar").pacoteIntegracao(), { trabalho: t.id, usuario: "func04", commit }), { ligado: true });
  assert.equal(t.estado, "testada"); assert.ok(!t.aprovacao, "D8 marcou aprovação");
  assert.throws(() => e.publicar("renato", t.id), (x) => x.codigo === 423);
});
test("I07 D8 real: aprovação de outro commit é recusada pelo D8 (409)", { skip: pular }, () => {
  const { e, t } = d8AguardandoTeste();
  assert.throws(() => A.executarNoD8(e, A.planoD8(revisaoDecidida("aprovar").pacoteIntegracao(), { trabalho: t.id, usuario: "func04", commit: "0000000" }), { ligado: true }), (x) => x.codigo === 409);
});
test("I08 D8 real: papel de leitura do D8 não pede correção pelo D6 (403)", { skip: pular }, () => {
  const { e, t } = d8AguardandoTeste(); e.entrar("func07");
  assert.throws(() => A.executarNoD8(e, A.planoD8(revisaoDecidida("rejeitar", "x").pacoteIntegracao(), { trabalho: t.id, usuario: "func07" }), { ligado: true }), (x) => x.codigo === 403);
});
