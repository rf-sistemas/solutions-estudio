// D1 · revisão do ajuste N-2 do D4 (atos numerados, suspensões e custos) no conferidor oficial — sem banco.
// Rodar (raiz): D1_ASSINAR=<assinar.mjs do main 3a314c8> node --test custodia/testes/atos.test.mjs  (ou bash custodia/testes/rodar-atos.sh)
import test from "node:test"; import assert from "node:assert/strict";
import { conferirTodas } from "../conferir.mjs";
const { assinarPasskey, CHAVE_TESTE, outraChave } = await import(process.env.D1_ASSINAR);
const P = "PRP-20261223-0A1B2C3D", T0 = Date.parse("2026-12-23T01:00:00Z"), iso = (min) => new Date(T0 + min * 6e4).toISOString(), J = JSON.stringify;
const corpo = (tipo, ato, min, { ordens = 2, custo = "10.00", horas = 8, semAto = false } = {}) => `COORDENA/1 ${tipo} ${P} PROT-1 sol sha256:${"a".repeat(64)} ${tipo === "complementar" ? "mais_" : ""}ordens=${ordens} ${tipo === "complementar" ? "mais_" : ""}custo_brl=${custo} horas=${horas}${semAto ? "" : " ato=" + ato} em=${iso(min)}`;
const aut = (tipo, ato, min, o = {}) => { const c = corpo(tipo, ato, min, o); return { proposta: P, ato: o.semAto ? null : ato, tipo, corpo: c, em: o.gravada ?? iso(min), assinatura: assinarPasskey(c, o.chave ? { chave: o.chave } : {}) }; };
const ordem = (n, min) => ({ ordem: "ORD-" + n, proposta: P, em: iso(min) }), custo = (n, v, min) => ({ codigo: "ORD-" + n, proposta: P, custo_brl: v, em: iso(min) });
const conf = (x) => conferirTodas({ ...CHAVE_TESTE }, [], null, { autorizacoes: [], ordens_coordenadas: [], suspensoes: [], custos: [], ...x });
const ok = (x) => { const r = conf(x); assert.equal(r.integra, true, J(r.linhas)); }, acusa = (x, re) => { const r = conf(x); assert.equal(r.integra, false); assert.match(J(r.linhas), re); };

test("AT-01 autorização + complemento com ato: ordens e custos somados dentro do assinado", () =>
  ok({ autorizacoes: [aut("autorizar", 1, 0), aut("complementar", 2, 30, { ordens: 1, custo: "5.00" })], ordens_coordenadas: [ordem(1, 5), ordem(2, 40), ordem(3, 41)], custos: [custo(1, 10, 5), custo(2, 5, 40)] }));
test("AT-02 corpo antigo, sem ato, continua aceito", () => ok({ autorizacoes: [aut("autorizar", 1, 0, { semAto: true })], ordens_coordenadas: [ordem(1, 5)] }));
test("AT-03 ato ou hora gravados diferentes do corpo assinado", () => {
  acusa({ autorizacoes: [{ ...aut("autorizar", 1, 0), ato: 2 }] }, /ato ou hora gravados/);
  acusa({ autorizacoes: [aut("autorizar", 1, 0, { gravada: iso(30) })] }, /ato ou hora gravados/); ok({ autorizacoes: [aut("autorizar", 1, 0, { gravada: iso(9) })] }); });
test("AT-04 falta um ato (autorização, complemento ou suspensão apagada)", () => {
  acusa({ autorizacoes: [aut("autorizar", 1, 0), aut("complementar", 3, 30)] }, /FALTA UM ATO/);
  acusa({ autorizacoes: [aut("autorizar", 1, 0), aut("autorizar", 3, 60)], ordens_coordenadas: [ordem(1, 61)] }, /FALTA UM ATO/);
  ok({ autorizacoes: [aut("autorizar", 1, 0), aut("autorizar", 3, 60)], suspensoes: [{ proposta: P, ato: 2, em: iso(30) }], ordens_coordenadas: [ordem(1, 61)] }); });
test("AT-05 suspensão: ordem e custo depois dela são acusados; antes dela e depois de nova autorização, não", () => {
  const s = { autorizacoes: [aut("autorizar", 1, 0)], suspensoes: [{ proposta: P, ato: 2, em: iso(30) }] };
  ok({ ...s, ordens_coordenadas: [ordem(1, 10)], custos: [custo(1, 1, 10)] });
  acusa({ ...s, ordens_coordenadas: [ordem(2, 31)] }, /COM A PROPOSTA SUSPENSA/); acusa({ ...s, custos: [custo(2, 1, 31)] }, /CUSTO COM A PROPOSTA SUSPENSA/);
  acusa({ ...s, autorizacoes: [...s.autorizacoes, aut("complementar", 3, 40)], ordens_coordenadas: [ordem(2, 41)] }, /SUSPENSA/);
  ok({ ...s, autorizacoes: [...s.autorizacoes, aut("autorizar", 3, 40)], ordens_coordenadas: [ordem(2, 41)] }); });
test("AT-06 custo além do assinado e acionamento depois da validade", () => {
  acusa({ autorizacoes: [aut("autorizar", 1, 0)], custos: [custo(1, 6, 5), custo(2, 4.01, 6)] }, /CUSTO ALÉM DO ASSINADO/);
  ok({ autorizacoes: [aut("autorizar", 1, 0)], custos: [custo(1, 6, 5), custo(2, 4, 6)] });
  acusa({ autorizacoes: [aut("autorizar", 1, 0, { horas: 1 })], custos: [custo(1, 0, 63)] }, /ACIONAMENTO DEPOIS DA VALIDADE/);
  ok({ autorizacoes: [aut("autorizar", 1, 0, { horas: 1 })], custos: [custo(1, 0, 59)] }); });
test("AT-07 complemento falso não soma saldo e é acusado", () =>
  acusa({ autorizacoes: [aut("autorizar", 1, 0, { ordens: 1 }), aut("complementar", 2, 30, { ordens: 5, chave: outraChave() })], ordens_coordenadas: [ordem(1, 5), ordem(2, 31)] }, /NÃO CUSTODIADA[\s\S]*ALÉM DO NÚMERO ASSINADO/));
