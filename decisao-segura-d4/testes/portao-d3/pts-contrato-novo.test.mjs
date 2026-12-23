// D3 · PTS-1, PTS-2 e PTS-5 refeitos para a Central com decisão segura (D4 1981f5f). O que cada um mede é o mesmo; muda o preparo:
// a decisão passa pela rota assinada, porque aprovar direto no banco agora é recusado. Rodar por rodar-tudo.sh.
import { test } from "node:test"; import assert from "node:assert/strict";
const { central, sha, lit, RENATO } = await import(process.env.D4_DIR + "/testes/apoio/central.mjs");
const st = (r, n, re) => { assert.equal(r.st, n, JSON.stringify(r).slice(0, 400)); if (re) assert.match(r.erro ?? "", re); return r; };
const abertas = (c, motivo) => c.sql(`select count(*) from pts_hml.decisoes where tarefa = '${c.t}' and motivo = '${motivo}' and decidido_em is null`);

test("PTS-0 o caminho antigo (aprovar direto no banco) é recusado: por isso os testes originais ficavam vermelhos no preparo", async () => {
  const c = await (await central("d3_pts0")).pronta(), id = await c.sql(`select id from pts_hml.decisoes where tarefa = '${c.t}' and decidido_em is null`);
  // prova de uso único válida, obtida de uma apresentação real: a recusa é por falta de conteúdo, e não por falta de prova
  let erro; globalThis.LAB.antesRpc = async (n, op, p) => { if (op !== "decidir" || erro) return; try { erro = JSON.stringify(await c.js(`select pts_hml.decidir(${id}, 'aprovada', '${RENATO}', 'sem conteúdo', ${lit(p.ancora)})`)); } catch (e) { erro = e.message; } };
  const a = st(await c.apresentar(), 201); st(await c.decidir(a, "aprovar"), 201); assert.match(erro, /CA-3.*sem conteúdo apresentado/);
});
test("PTS-1 aprovar não publica: a tarefa fica 'aprovada' e abre uma decisão SEPARADA de publicação", async () => {
  const c = await (await central("d3_pts1")).aprovada(); assert.equal(await c.estado(), "aprovada"); assert.equal(await abertas(c, "publicacao"), "1");
  const p = (await c.situacao()).publicacao; assert.deepEqual([p.estado, p.autorizada_em, p.iniciada_em, p.incorporada_em, p.publicada_em], ["aprovada", null, null, null, null]); st(await c.iniciar(), 409, /ainda não foi autorizada/);
});
test("PTS-2 a prova usada na aprovação não serve para autorizar; é preciso outra, e autorizar também não publica", async () => {
  const c = await (await central("d3_pts2")).pronta(), a = st(await c.apresentar(), 201), ap = await c.corpo(a, "aprovar"); let usada; globalThis.LAB.antesRpc = async (n, op, p) => { if (op === "decidir") usada = p.ancora; };
  st(await c.pede("maestro/decisoes", ap), 201); globalThis.LAB.antesRpc = null; const b = st(await c.apresentar(), 201), au = await c.corpo(b, "autorizar_publicacao"); assert.notEqual(b.decisao, a.decisao); assert.ok(usada?.prova);
  st(await c.pede("maestro/decisoes", { ...au, passkey: ap.passkey, passkey_em: ap.passkey_em }), 403, /não corresponde/);          // assinatura da aprovação
  st(await c.pede("maestro/decisoes", { ...ap, tipo: "autorizar_publicacao", chave: "outra-chave-1" }), 409, /já foi usada/);          // selo da aprovação
  assert.equal((await c.js(`select pts_hml.decidir(${b.decisao}, 'publicacao_autorizada', '${RENATO}', 'x', ${lit(usada)})`)).status, 403);   // elo de uso único da aprovação
  assert.equal(await c.estado(), "aprovada"); st(await c.pede("maestro/decisoes", au), 201); assert.equal(await c.estado(), "publicacao_autorizada"); assert.equal((await c.situacao()).publicacao.publicada_em, null);
});
test("PTS-5a entrega nova depois da aprovação, ou da autorização, derruba a aprovação antes de publicar", async () => {
  for (const f of ["aprovada", "autorizada"]) { const c = await (await central("d3_pts5a"))[f](); await c.entrega(sha("d"), "verde"); assert.equal(await c.estado(), "atribuida"); assert.equal(await abertas(c, "publicacao"), "0"); assert.equal((await c.situacao()).decisoes[0].vigente, false); st(await c.apresentar(), 409); st(await c.iniciar(), 409, /não há publicação autorizada/); }
});
test("PTS-5b depois do início só o commit aprovado pode ser publicado; a entrega nova espera e derruba a aprovação se houver interrupção", async () => {
  const c = await (await central("d3_pts5b")).autorizada(), r = st(await c.iniciar("juncao-0001"), 201); assert.equal(r.commit, c.e.commit); await c.entrega(sha("d"), "verde"); assert.equal(st(await c.iniciar("juncao-0001"), 200).commit, c.e.commit);
  c.gh.noMain.add(sha("d")); st(await c.publicacao(), 409, /não está no main/); st(await c.interromper(r, "juncao-0001"), 201); assert.equal(await c.estado(), "atribuida"); st(await c.iniciar("juncao-0002"), 409);
});
