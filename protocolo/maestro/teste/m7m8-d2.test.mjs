// M7/M8 do D2 (especificação IAP 3765669, A2.1/A2.2) — integração no MAESTRO/1 SEM ligar o D2 e SEM mudar o maestro-core.mjs.
// M7: o D2 só vira emissor/destino com a configuração assinada pelo Renato (P3, AUTORIZA-D2/1) — já existia; aqui é provado de ponta a
//     ponta com a configuração proposta. M8: repositório POR EXECUTOR (P7): D2 → só rf-sistemas/ia-propria-solutions, D1 → só
//     rf-sistemas/solutions-estudio; a tabela entra no config_sha256 que o Renato assina. Tudo sintético. Rodar: node --test protocolo/maestro/teste/
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { webcrypto } from "node:crypto";
import { conferirEvento, assinar, impressaoDe } from "../maestro-core.mjs";
import { carregarPapeis, textoAutorizacaoD2, REPOS_POR_EXECUTOR_PERMITIDOS } from "../papeis.mjs";

const RAIZ = path.join(path.dirname(new URL(import.meta.url).pathname), "..");
const ler = (p) => JSON.parse(fs.readFileSync(path.join(RAIZ, p), "utf8"));
const schema = ler("maestro-1.schema.json"), papeisCfg = ler("papeis-maestro-1.json"), proposta = ler("papeis-maestro-1-d2-proposta.json");
const ex = { entrega: ler("exemplos/01-entrega.json"), impedimento: ler("exemplos/05-impedimento.json") };
const chavesEx = ler("exemplos/chaves-sinteticas.json").chaves, ordemD1 = ler("exemplos/ordem-sintetica.json");
const ordemD2 = { ...ordemD1, para: "desenvolvedor-2" };
const AGORA = Date.parse("2099-01-01T15:00:00Z");
const IAP = "rf-sistemas/ia-propria-solutions", EST = "rf-sistemas/solutions-estudio";
const S = webcrypto.subtle;
async function par(agente) {
  const k = await S.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
  const pem = "-----BEGIN PUBLIC KEY-----\n" + Buffer.from(await S.exportKey("spki", k.publicKey)).toString("base64") + "\n-----END PUBLIC KEY-----\n";
  return { privada: k.privateKey, publico: { agente, assinatura_ed25519: pem, impressao: impressaoDe(pem), ativa: true } };
}
const kR = await par("renato"), k1 = await par("dev1-claude"), k2 = await par("desenvolvedor-2");
const chaves = { ...chavesEx, "t-renato": kR.publico, "t-d1": k1.publico, "t-d2": k2.publico };
const assinaTexto = async (k, t) => Buffer.from(new Uint8Array(await S.sign({ name: "Ed25519" }, k.privada, new TextEncoder().encode(t)))).toString("base64url");
/** a configuração proposta com a autorização assinada pelo Renato (o que ele faria no dia) */
async function assinada(mudarAntes = () => {}) {
  const c = structuredClone(proposta); mudarAntes(c);
  const a = { por: "renato", nota: 999, ordem: "ORD-20990101-EXEMPLO1", emitida_em: "2099-01-01T10:00:00Z", identidade: "t-renato" };
  c.agentes["desenvolvedor-2"].autorizacao = null;
  a.assinatura = await assinaTexto(kR, textoAutorizacaoD2(c, a)); c.agentes["desenvolvedor-2"].autorizacao = a; return c;
}
/** entrega do executor `de` com alvo no repositório `repo`, reassinada */
async function entrega(de, repo) {
  const c = structuredClone(ex.entrega); delete c.id; delete c.integridade;
  c.de = de; c.corpo.alvo.repositorio = repo; c.corpo.evidencias = c.corpo.evidencias.map((e) => ({ ...e, ref: e.ref.replace(EST, repo) }));
  const [id, k] = de === "desenvolvedor-2" ? ["t-d2", k2] : ["t-d1", k1];
  return assinar(c, k.privada, id, k.publico.impressao);
}
const leituraDe = (ev) => ({ tarefa_proximo_seq: ev.leitura.tarefa_proximo_seq, ordem_estado: ev.leitura.ordem_estado, estado_sha256: ev.leitura.estado_sha256 });
const ctx = (p, ordem, ev) => ({ schema, ordem, chaves, leituraAtual: leituraDe(ev), referido: null, ciclosReprovados: 0, eventosNaOrdem: 0, custoUsdNaOrdem: 0, agora: AGORA,
  ...p.contextoDaOrdem(ordem) });
const regras = (r) => r.erros.map((x) => x.split(":")[0]);

test("MD-1 configuração de HOJE (D2 desligado) continua igual: sem tabela, o contexto usa a lista global; D2 recusado (M7)", async () => {
  const p = carregarPapeis(papeisCfg);
  assert.deepEqual(p.repositoriosPara("dev1-claude"), [EST]); assert.deepEqual(p.repositoriosPara("desenvolvedor-2"), [EST]);
  assert.equal(p.destinosAtivos.includes("desenvolvedor-2"), false);
  const ev = await entrega("desenvolvedor-2", IAP), r = await conferirEvento(ev, ctx(p, ordemD2, ev));
  assert.ok(regras(r).includes("M7") && regras(r).includes("M8"), r.erros.join(" | "));
  const d1 = await entrega("dev1-claude", EST), r1 = await conferirEvento(d1, ctx(p, ordemD1, d1)); assert.deepEqual(r1.erros, [], "D1 de hoje não muda");
});
test("MD-2 proposta SEM a assinatura do Renato não carrega (P3): a ativação é só por configuração assinada", () => {
  assert.throws(() => carregarPapeis(proposta, { chaves, agora: AGORA }), /P3/);
});
test("MD-3 proposta ASSINADA: D2 entrega na ordem DELE, no ia-propria-solutions → aceito (M7 e M8 ok)", async () => {
  const p = carregarPapeis(await assinada(), { chaves, agora: AGORA });
  assert.ok(p.destinosAtivos.includes("desenvolvedor-2")); assert.deepEqual(p.repositoriosPara("desenvolvedor-2"), [IAP]);
  const ev = await entrega("desenvolvedor-2", IAP), r = await conferirEvento(ev, ctx(p, ordemD2, ev)); assert.deepEqual(r.erros, []);
});
test("MD-4 NEGATIVO cruzado: D2 no repositório do Estúdio e D1 no repositório da IAP → M8", async () => {
  const p = carregarPapeis(await assinada(), { chaves, agora: AGORA });
  const a = await entrega("desenvolvedor-2", EST); assert.ok(regras(await conferirEvento(a, ctx(p, ordemD2, a))).includes("M8"));
  const b = await entrega("dev1-claude", IAP); assert.ok(regras(await conferirEvento(b, ctx(p, ordemD1, b))).includes("M8"));
  const c = await entrega("dev1-claude", EST); assert.deepEqual((await conferirEvento(c, ctx(p, ordemD1, c))).erros, [], "D1 no Estúdio segue ok");
});
test("MD-5 NEGATIVO: D2 entregando na ordem do D1 (mesmo no repositório dele) → M6", async () => {
  const p = carregarPapeis(await assinada(), { chaves, agora: AGORA });
  const ev = await entrega("desenvolvedor-2", IAP); assert.ok(regras(await conferirEvento(ev, ctx(p, ordemD1, ev))).some((x) => x === "M6" || x === "M8"));
});
test("MD-6 NEGATIVO P7: tabela editada depois da assinatura desliga o D2 (P3); repositório fora da tabela fixa, chave que não é executor ou executor sem linha → lança", async () => {
  const c = await assinada(); const ed = structuredClone(c); ed.repositorios_por_executor["desenvolvedor-2"] = [IAP, EST];
  assert.throws(() => carregarPapeis(ed, { chaves, agora: AGORA }), /P3/);
  await assert.rejects(async () => carregarPapeis(await assinada((x) => { x.repositorios_por_executor["desenvolvedor-2"] = [EST]; }), { chaves, agora: AGORA }), /P7: repositório rf-sistemas\/solutions-estudio não permitido para desenvolvedor-2/);
  await assert.rejects(async () => carregarPapeis(await assinada((x) => { x.repositorios_por_executor["dev1-claude"] = [IAP]; }), { chaves, agora: AGORA }), /P7/);
  await assert.rejects(async () => carregarPapeis(await assinada((x) => { x.repositorios_por_executor["desenvolvedor-3"] = [EST]; }), { chaves, agora: AGORA }), /P7: repositórios para quem não é executor/);
  await assert.rejects(async () => carregarPapeis(await assinada((x) => { delete x.repositorios_por_executor["dev1-claude"]; }), { chaves, agora: AGORA }), /P7: executor sem repositório/);
  await assert.rejects(async () => carregarPapeis(await assinada((x) => { x.repositorios_por_executor["desenvolvedor-2"] = []; }), { chaves, agora: AGORA }), /P7: lista/);
});
test("MD-7 tabela fixa no código: só os dois pares permitidos", () => {
  assert.deepEqual(JSON.parse(JSON.stringify(REPOS_POR_EXECUTOR_PERMITIDOS)), { "dev1-claude": [EST], "desenvolvedor-2": [IAP] });
  assert.throws(() => { REPOS_POR_EXECUTOR_PERMITIDOS["desenvolvedor-2"].push(EST); });
});
test("MD-8 a proposta não é a configuração vigente: papeis-maestro-1.json segue com o D2 desligado e sem tabela", () => {
  assert.equal(papeisCfg.agentes["desenvolvedor-2"].ativo, false); assert.equal(papeisCfg.repositorios_por_executor, undefined);
});

// ---- M8-1 (parecer D3 a0a3dac): com a tabela, o contexto GLOBAL falha fechado ----
const ctxGlobal = (p, ordem, ev) => ({ schema, ordem, chaves, leituraAtual: leituraDe(ev), referido: null, ciclosReprovados: 0, eventosNaOrdem: 0, custoUsdNaOrdem: 0, agora: AGORA,
  papeis: p.papeis, destinosAtivos: p.destinosAtivos, autoridadesImpedimento: p.autoridadesImpedimento, repositorios: p.repositorios });
test("MD-9 M8-1: com a tabela, montar o contexto pelo padrão ANTIGO (p.repositorios ou {...p}) LANÇA — o D2 no Estúdio nunca é aceito por esse caminho", async () => {
  const p = carregarPapeis(await assinada(), { chaves, agora: AGORA });
  const a = await entrega("desenvolvedor-2", EST);
  await assert.rejects(async () => conferirEvento(a, ctxGlobal(p, ordemD2, a)), /P7: com repositorios_por_executor não há lista global/);
  assert.throws(() => ({ ...p }), /P7/); assert.throws(() => p.repositorios, /P7/);
  const r = await conferirEvento(a, ctx(p, ordemD2, a)); assert.ok(regras(r).includes("M8"), "contextoDaOrdem continua recusando");
});
test("MD-10 M8-1: SEM a tabela (configuração de hoje), o padrão antigo segue funcionando igual", async () => {
  const p = carregarPapeis(papeisCfg); assert.deepEqual(p.repositorios, [EST]); assert.deepEqual({ ...p }.repositorios, [EST]);
  const d1 = await entrega("dev1-claude", EST); assert.deepEqual((await conferirEvento(d1, ctxGlobal(p, ordemD1, d1))).erros, []);
});
