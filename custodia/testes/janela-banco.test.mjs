// D1 · L-2 — a janela só abre com a passkey do Renato conferida NO BANCO e com o que está no texto assinado.
// Rodar por custodia/testes/rodar-janela-banco.sh (PG16 descartável). D1_JANELAS_REAIS (opcional, fora do repositório público):
// as janelas reais do HML + a chave real, conferidas por d1_janela_assinada num banco à parte (PSQL_REAL).
import test from "node:test"; import assert from "node:assert/strict"; import { execFileSync } from "node:child_process"; import fs from "node:fs";
import { canonicoOrdem } from "../ordens-core.mjs";
const { assinarPasskey, outraChave } = await import(process.env.D1_ASSINAR);
const q = (psql, s) => { const [c, ...a] = psql.split(" "); return execFileSync(c, [...a, "-At", "-c", s], { encoding: "utf8" }).trim(); };
const lit = (s) => "'" + String(s).replace(/'/g, "''") + "'", J = JSON.stringify;
const abrir = (p) => JSON.parse(q(process.env.PSQL, `select public.pts_central_janela('abrir', ${lit(J(p))}::jsonb)`));
const assinada = (psql, p) => q(psql, `select coalesce(pts_hml.d1_janela_assinada(${lit(J(p))}::jsonb), 'OK')`);
let k = 0;
const pedido = (texto = "JANELA/2 dev1-claude=1 | teto24 dev1-claude=12 | escopo TSK-20261213-DEV102 | só homologação", { chave, mudar = {} } = {}) => {
  const agora = Date.now(), ord = { versao: "ORD/1", ordem_id: "ORD-20261222-L2TESTE" + String(++k).padStart(2, "0"), emissor: "renato.couto", chave_id: "passkey", classe: "janela",
    tarefa: "TSK-20261213-DEV102", texto, emitida_em: new Date(agora).toISOString().replace(/\.\d+Z$/, "Z"), expira_em: new Date(agora + 2 * 36e5).toISOString().replace(/\.\d+Z$/, "Z") };
  const pares = (s) => Object.fromEntries(s.trim().split(" ").map((x) => [x.split("=")[0], +x.split("=")[1]])), partes = texto.split(" | ");
  return { ord, assinatura: assinarPasskey(canonicoOrdem(ord), chave ? { chave } : {}), humano: "renato.couto", versao: texto.slice(0, 8),
    agentes: pares(partes[0].slice(9)), teto24: partes[1]?.startsWith("teto24 ") ? pares(partes[1].slice(7)) : null,
    escopo: partes[2] === "escopo *" ? null : partes[2]?.slice(7).split(","), fim: ord.expira_em, ...mudar };
};
const recusaL2 = (r, re) => { assert.equal(r.status, 403, J(r)); assert.match(r.erro, /^L-2: /); if (re) assert.match(r.erro, re); };

test("JN-01 pedido certo passa pela conferência do banco (o que vier depois é a política de sempre)", () => {
  assert.equal(assinada(process.env.PSQL, pedido()), "OK"); const r = abrir(pedido()); assert.doesNotMatch(String(r.erro ?? ""), /^L-2/, J(r)); });
test("JN-02 assinatura de outra chave com a chave de serviço: recusada no banco", () => recusaL2(abrir(pedido(undefined, { chave: outraChave() })), /passkey/));
test("JN-03 assinatura verdadeira, mas agentes, teto24 ou escopo diferentes do texto assinado", () => {
  recusaL2(abrir(pedido(undefined, { mudar: { agentes: { "dev1-claude": 9 } } })), /texto assinado/);
  recusaL2(abrir(pedido(undefined, { mudar: { agentes: { "dev1-claude": 1, "desenvolvedor-3": 1 } } })), /texto assinado/);
  recusaL2(abrir(pedido(undefined, { mudar: { teto24: { "dev1-claude": 24 } } })), /texto assinado/);
  recusaL2(abrir(pedido(undefined, { mudar: { escopo: null } })), /texto assinado/); });
test("JN-04 fim, versão ou humano diferentes do assinado", () => {
  recusaL2(abrir(pedido(undefined, { mudar: { fim: new Date(Date.now() + 20 * 36e5).toISOString() } })), /fim/);
  recusaL2(abrir(pedido(undefined, { mudar: { versao: "JANELA/1" } })), /versão/);
  recusaL2(abrir(pedido(undefined, { mudar: { humano: "joana" } })), /Renato/); });
test("JN-05 texto da ordem trocado depois de assinado e assinatura ausente", () => {
  const p = pedido(); recusaL2(abrir({ ...p, ord: { ...p.ord, texto: p.ord.texto.replace("dev1-claude=1", "dev1-claude=4") }, agentes: { "dev1-claude": 4 } }), /passkey/);
  recusaL2(abrir({ ...pedido(), assinatura: null }), /passkey/); recusaL2(abrir({ ...pedido(), ord: null }), /ordem/); });
test("JN-06 escopo * e JANELA/1 são lidos do texto assinado", () => {
  assert.equal(assinada(process.env.PSQL, pedido("JANELA/2 dev1-claude=1 | teto24 dev1-claude=12 | escopo * | só homologação")), "OK");
  assert.equal(assinada(process.env.PSQL, pedido("JANELA/1 dev1-claude=2 | só homologação")), "OK");
  assert.equal(assinada(process.env.PSQL, pedido("JANELA/1 dev1-claude=2")), "OK");
  assert.match(assinada(process.env.PSQL, pedido("JANELA/1 dev1-claude=2", { mudar: { agentes: { "dev1-claude": 3 } } })), /texto assinado/); });
test("JN-07 janelas REAIS do HML conferem com a chave real no banco (só com D1_JANELAS_REAIS, fora do repositório público)", { skip: !process.env.D1_JANELAS_REAIS && "sem D1_JANELAS_REAIS" }, () => {
  for (const j of JSON.parse(fs.readFileSync(process.env.D1_JANELAS_REAIS, "utf8"))) {
    const p = { ord: j.ord, assinatura: j.assinatura, humano: "renato.couto", versao: j.versao, agentes: j.agentes, teto24: j.teto24, escopo: j.escopo, fim: j.ord.expira_em };
    assert.equal(assinada(process.env.PSQL_REAL, p), "OK", "janela " + j.id);
    assert.match(assinada(process.env.PSQL_REAL, { ...p, agentes: { ...p.agentes, "dev1-claude": 12 } }), /texto assinado/, "janela " + j.id + " adulterada"); } });
