// D1 · RT-4 (parecer D3 da reauditoria e3c7449, achado I-1): conferidor OFICIAL + listagem D1-CUSTODIA/2 no laboratório do D4.
// Rodar por custodia/testes/rodar-d1.sh (banco com d4_decisao_segura.sql + d1_custodia_estados.sql). Sem rede, sem HML.
import { test } from "node:test"; import assert from "node:assert/strict";
const D4 = process.env.D4_DIR, { central } = await import(D4 + "/testes/apoio/central.mjs"), { CHAVE_TESTE } = await import(D4 + "/testes/apoio/assinar.mjs");
const { conferirTodas } = await import(new URL("../conferir.mjs", import.meta.url));
const CH = { ...CHAVE_TESTE, desde: null }, st = (r, n) => { assert.equal(r.st, n, JSON.stringify(r).slice(0, 300)); return r; };
const listar = async (c) => c.js("select public.pts_custodia('listar', '{\"emissor\":\"d3-hml\"}')");
const conf = async (c) => { const l = await listar(c); return conferirTodas(CH, l.decisoes, null, l); };
const admin = (c, q) => c.sql(`set session_replication_role = replica; ${q}`);

test("R-01 fechamento automático legítimo (desistir de versão aprovada): íntegra, contado como automático, sem cadeia assinada", async () => {
  const c = await (await central("d1_r1")).aprovada(); st(await c.retirar("desistir"), 201);
  const l = await listar(c), r = conferirTodas(CH, l.decisoes, null, l), auto = l.decisoes.filter((d) => d.decisao === "devolvida_auditoria");
  assert.equal(l.conferencia, "D1-CUSTODIA/2"); assert.ok(auto.length >= 1); assert.ok(auto.every((d) => Array.isArray(d.cadeia) && d.cadeia.length === 0));
  assert.equal(r.integra, true, JSON.stringify(r.linhas)); assert.equal(r.automaticas, auto.length);
});
test("R-02 (X3 do D3) decisão do Renato disfarçada: custódia apagada e rótulo trocado no banco → acusada pela cadeia", async () => {
  const c = await (await central("d1_r2")).autorizada(); st(await c.retirar("desistir"), 201);
  const boa = (await listar(c)).decisoes.find((d) => d.passkey); assert.ok(boa);
  await admin(c, `delete from pts_hml.custodia where decisao=${boa.id}; update pts_hml.decisoes set decisao='devolvida_auditoria', por='orquestrador' where id=${boa.id}`);
  const r = await conf(c), linha = r.linhas.find((x) => x.id === boa.id);
  assert.equal(r.integra, false); assert.match(linha.situacao, /rotulada como fechamento automático.*a cadeia registra decisão assinada: .* por renato/);
});
test("R-03 sobrou só a impressão da chave (passkey, data e motivo apagados): acusada", async () => {
  const c = await (await central("d1_r3")).autorizada(); st(await c.retirar("desistir"), 201);
  const l = await listar(c), boa = l.decisoes.find((d) => d.passkey), x = { ...boa, decisao: "devolvida_auditoria", por: "orquestrador", passkey: null, em: null, motivo_assinado: null, cadeia: [] };
  const r = conferirTodas(CH, [x]); assert.equal(r.integra, false); assert.match(r.linhas[0].situacao, /impressão da chave/);
});
test("R-04 listagem antiga (sem 'cadeia'): fechamento automático NÃO é aceito — não há como provar que não houve decisão humana", async () => {
  const c = await (await central("d1_r4")).aprovada(); st(await c.retirar("desistir"), 201);
  const velha = (await listar(c)).decisoes.map(({ cadeia, ...d }) => d), r = conferirTodas(CH, velha);
  assert.equal(r.integra, false); assert.match(r.linhas.find((x) => /fechamento/.test(x.situacao))?.situacao ?? "", /não traz a cadeia/);
});
test("R-05 decisão assinada apagada do banco (linha inteira): o cruzamento inverso com a cadeia acusa", async () => {
  const c = await (await central("d1_r5")).autorizada(); st(await c.retirar("desistir"), 201);
  const boa = (await listar(c)).decisoes.find((d) => d.passkey);
  await admin(c, `delete from pts_hml.custodia where decisao=${boa.id}; delete from pts_hml.decisoes where id=${boa.id}`);
  const r = await conf(c); assert.equal(r.integra, false); assert.equal(r.apagadas, 1); assert.match(r.linhas.find((x) => x.id === boa.id).situacao, /DECISÃO APAGADA DO BANCO — a cadeia registra: .* por renato/);
});
test("R-06 o que já era acusado continua acusado (assinatura alterada; rótulo errado com passkey; outro autor)", async () => {
  const c = await (await central("d1_r6")).autorizada(); st(await c.retirar("desistir"), 201);
  const l = await listar(c), boa = l.decisoes.find((d) => d.passkey);
  for (const x of [{ ...boa, motivo_assinado: (boa.motivo_assinado ?? "") + "x" }, { ...boa, decisao: "devolvida_auditoria", por: "orquestrador" }, { ...boa, passkey: null, em: null, motivo_assinado: null, impressao: null, cadeia: [], decisao: "devolvida_auditoria", por: "central" }])
    assert.equal(conferirTodas(CH, [x]).integra, false, JSON.stringify([x.decisao, x.por]));
  assert.equal(conferirTodas(CH, l.decisoes, null, l).integra, true);
});
