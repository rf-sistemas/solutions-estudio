// Registro de Agentes — testes da entrega 3 (DEV102 etapa 2): correção da T1 (d3c1 ativa, espelho do HML), "sem informação" × "ausente no HML",
// D5 revisor independente inativo, consumo da M1 e alcance por identidade do D1 (proposta R-2). Rodar da raiz: node --test registro-agentes/testes/*.test.mjs
import test from "node:test"; import assert from "node:assert/strict";
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import * as R from "../registro-core.mjs";
import { carregar, comparar } from "../registro.mjs";
import { rodada } from "../m1/m1.mjs";
import { estimar } from "../m1/consumo.mjs";

const DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const { escopo, agentes } = carregar(DIR);
const copia = (x) => JSON.parse(JSON.stringify(x)), ag = (id) => copia(agentes.find((a) => a.id === id));
const erros = (a) => R.validarAgente(a, escopo, `${a.id}.json`);
const recusa = (a, t) => { const e = erros(a); assert.ok(e.some((m) => m.includes(t)), `esperava "${t}", veio ${JSON.stringify(e)}`); };
const T = "2026-12-21T10:00:00Z", sim = { valor: true, fonte: "teste", conferido_em: T };
const pres = (v) => (v === "desconhecido" ? { valor: v, fonte: "teste", conferido_em: null } : { valor: v, fonte: "teste", conferido_em: T });
const HML = JSON.parse(fs.readFileSync(path.join(DIR, "evidencias/hml-20261220T1415Z.json"), "utf8"));
const d3c1 = (a) => a.identidades.find((x) => x.nome === "d3c1");
const comHml = (muda) => { const h = copia(HML); muda?.(h); const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "hml-")), "h.json"); fs.writeFileSync(f, JSON.stringify(h)); return f; };
const regCom = (troca) => { const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "r3-")), reg = path.join(tmp, "registro-agentes"); fs.cpSync(DIR, reg, { recursive: true, filter: (f) => !f.endsWith("ANCORA.json") });
  for (const [id, a] of Object.entries(troca || {})) fs.writeFileSync(path.join(reg, "agentes", id + ".json"), JSON.stringify(a)); return reg; };
const item = (r, f) => r.itens.find((x) => x.fonte === f);

// ---------- item 1: T1 ocorreu; d3c1 ativa e espelhada do HML ----------
test("E3-01 d3c1 ativa = documento D3-CHAVE/1 do HML: mesma pública (SPKI), mesma impressão d72afff1…, no_hml presente", () => {
  const d = d3c1(ag("desenvolvedor-3")), doc = HML.d3_documentos[0];
  assert.equal(d.estado, "ativa"); assert.equal(d.no_hml.valor, "presente");
  assert.equal(crypto.createPublicKey(d.assinatura_ed25519).export({ type: "spki", format: "der" }).toString("base64url"), doc.publica_spki_b64url);
  assert.equal(d.impressao, doc.impressao_sha256); assert.equal(R.impressaoSpki(d.assinatura_ed25519), doc.impressao_sha256);
  assert.deepEqual(erros(ag("desenvolvedor-3")), []);
});
test("E3-02 canal direto: configurado, habilitado observado (d3_direto.ativo) e principal; mcanal-v2 segue volta; janela ainda manda", () => {
  const a = ag("desenvolvedor-3"), c = a.canais.find((x) => x.id === "direto-d3c1");
  assert.equal(c.configurado, true); assert.equal(c.habilitado.valor, true); assert.equal(c.papel, "principal");
  assert.equal(a.canais.find((x) => x.id === "mcanal-v2").papel, "volta");
  a.limites.bloqueado = false; a.limites.obs = "t"; delete a.limites.motivo;
  assert.equal(R.avaliarAcionamento(a, sim).canais.find((x) => x.canal === "direto-d3c1").aciona, true);
  assert.equal(R.avaliarAcionamento(a, { ...sim, valor: false }).aciona, false);
});
test("E3-03 registro desatualizado é recusado: d3c1 pendente quando o HML já tem a chave", () => {
  const a = ag("desenvolvedor-3"); Object.assign(d3c1(a), { estado: "pendente", assinatura_ed25519: null, impressao: null, criada_em: null });
  Object.assign(a.canais.find((x) => x.id === "direto-d3c1"), { configurado: false, habilitado: { valor: "desconhecido", fonte: "t", conferido_em: null } });
  recusa(a, "registro desatualizado");
});

// ---------- item 2: "sem informação no registro" × "ausente no HML" ----------
test("E3-04 d3c1 ativa exige presença lida: ausente e desconhecido são recusados, com mensagens diferentes", () => {
  const a = ag("desenvolvedor-3"); d3c1(a).no_hml = pres("ausente"); recusa(a, "AUSENTE no HML");
  const b = ag("desenvolvedor-3"); d3c1(b).no_hml = pres("desconhecido"); recusa(b, "não tem a informação");
  const c = ag("desenvolvedor-3"); delete d3c1(c).no_hml; recusa(c, "precisa de no_hml");
  const d = ag("desenvolvedor-3"); d3c1(d).no_hml = { valor: "presente", fonte: "t", conferido_em: null }; recusa(d, "exige conferido_em");
  const e = ag("desenvolvedor-3"); d3c1(e).no_hml = { valor: "desconhecido", fonte: "t", conferido_em: T }; recusa(e, "não tem conferido_em");
});
test("E3-05 acionamento: chave ausente no HML = false (motivo próprio); sem informação = desconhecido (não aciona)", () => {
  const base = ag("desenvolvedor-3"); base.limites.bloqueado = false;
  const a = copia(base); d3c1(a).no_hml = pres("ausente");
  const ra = R.avaliarAcionamento(a, sim).canais.find((x) => x.canal === "direto-d3c1");
  assert.equal(ra.acionavel, false); assert.ok(ra.motivos.includes("chave ausente no HML"));
  const b = copia(base); d3c1(b).no_hml = pres("desconhecido");
  const rb = R.avaliarAcionamento(b, sim).canais.find((x) => x.canal === "direto-d3c1");
  assert.equal(rb.acionavel, "desconhecido"); assert.equal(rb.aciona, false); assert.ok(rb.motivos.some((m) => m.includes("registro sem a informação")));
});
test("E3-06 comparar --hml: sem_informacao (registro não sabe) ≠ ausente (HML lido e vazio) ≠ divergente", () => {
  const d5 = ag("desenvolvedor-5"); delete d5.presenca_hml.politica;
  const reg = regCom({ "desenvolvedor-5": d5 }), r = comparar({ hml: comHml() }, reg);
  assert.equal(item(r, "hml.presenca.desenvolvedor-5.politica").situacao, "sem_informacao");
  assert.equal(item(r, "hml.presenca.desenvolvedor-5.emissor").situacao, "igual"); // registro: ausente; HML: ausente
  const d5b = ag("desenvolvedor-5"); d5b.presenca_hml.agente = pres("presente");
  assert.equal(item(comparar({ hml: comHml() }, regCom({ "desenvolvedor-5": d5b })), "hml.presenca.desenvolvedor-5.agente").situacao, "divergente");
  assert.equal(item(comparar({}, DIR), "hml").situacao, "indisponivel");
});
test("E3-07 comparar --hml: chave do HML fora do registro, impressão trocada e chave sumida do HML são divergências", () => {
  const r1 = comparar({ hml: comHml((h) => h.d3_documentos.push({ ...h.d3_documentos[0], seq: 2, chave_id: "d3c2", impressao_sha256: "0".repeat(64) })) }, DIR);
  assert.equal(item(r1, "hml.d3_chaves.d3c2").situacao, "divergente");
  const r2 = comparar({ hml: comHml((h) => (h.d3_documentos[0].impressao_sha256 = "f".repeat(64))) }, DIR);
  assert.equal(item(r2, "hml.d3_chaves.d3c1").situacao, "divergente");
  const r3 = comparar({ hml: comHml((h) => (h.d3_documentos = [])) }, DIR);
  assert.deepEqual(item(r3, "hml.d3_chaves.d3c1").detalhe.hml, "ausente");
  const r4 = comparar({ hml: comHml((h) => (h.config.d3_direto.ativo = false)) }, DIR);
  assert.equal(item(r4, "hml.d3_direto.direto-d3c1").situacao, "divergente");
});
test("E3-08 leitura real de 20/12 14:15Z: só a política do D3 diverge (D-1); chave, interruptor e presença conferem", () => {
  const r = comparar({ hml: path.join(DIR, "evidencias/hml-20261220T1415Z.json") }, DIR);
  const hmlItens = r.itens.filter((x) => x.fonte.startsWith("hml."));
  assert.deepEqual(hmlItens.filter((x) => x.situacao !== "igual").map((x) => x.fonte), ["hml.central_politica.desenvolvedor-3"]);
  assert.equal(item(r, "hml.d3_chaves.d3c1").situacao, "igual");
});

// ---------- item 3: D5 revisor independente, inativo, sem credenciais ----------
test("E3-09 D5: revisor, proposto, bloqueado, sem chave, sem canal, sem ordem; previstos sem executar; fora de tudo que a Central lê", () => {
  const d5 = ag("desenvolvedor-5");
  assert.equal(d5.papel, "revisor"); assert.equal(d5.situacao, "proposto"); assert.equal(d5.limites.bloqueado, true);
  assert.deepEqual(d5.canais, []); assert.deepEqual(d5.ordens.tipos, []); assert.ok(!d5.ordens.previstos.includes("executar"));
  assert.ok(d5.identidades.every((d) => d.estado === "pendente" && !d.assinatura_ed25519 && !d.impressao));
  for (const k of ["emissor", "agente", "politica"]) assert.equal(d5.presenca_hml[k].valor, "ausente");
  assert.deepEqual(erros(d5), []);
  for (const g of [R.gerarPolitica(agentes), R.gerarAlcance(agentes), R.gerarPrazo(agentes, escopo)]) assert.ok(!("desenvolvedor-5" in g));
  assert.ok(!R.gerarDelegacao(agentes, escopo).para.includes("desenvolvedor-5"));
  assert.ok(!R.gerarAllowedSigners(agentes).includes("d5."));
  assert.equal(R.avaliarAcionamento(d5, sim).aciona, false);
});
test("E3-10 revisor não recebe executar (nem previsto); auditor não recebe revisar previsto; proposto com política no HML é recusado", () => {
  const a = ag("desenvolvedor-5"); a.ordens.previstos.push("executar"); recusa(a, "revisor independente não recebe executar");
  const b = ag("desenvolvedor-3"); b.ordens.previstos = ["revisar"]; recusa(b, "auditor não recebe executar nem revisar");
  const c = ag("desenvolvedor-5"); c.presenca_hml.politica = pres("presente"); recusa(c, "proposto com política presente");
  const d = ag("desenvolvedor-5"); d.ordens.previstos = ["inventado"]; recusa(d, "ordens.previstos");
});
test("E3-11 independência: revisor ou auditor não divide ramo de escrita com outro agente no mesmo repositório", () => {
  assert.deepEqual(R.validarConjunto(agentes), []);
  const d5 = ag("desenvolvedor-5"); d5.alcance[1].escrita_ramos = ["entrega/ord-*"];
  const outros = agentes.filter((a) => a.id !== "desenvolvedor-5");
  assert.ok(R.validarConjunto([...outros, d5]).some((m) => m.startsWith("independência: desenvolvedor-5")));
});

// ---------- item 4: consumo da M1 ----------
test("E3-12 consumo da M1: 2 rodadas/dia = 62 min/mês; repositório público custa 0; privado cabe na franquia", () => {
  const pub = estimar({}); assert.equal(pub.minutos, 62); assert.equal(pub.custo_usd, 0);
  assert.equal(estimar({ execucoes_dia: 200 }).custo_usd, 0); // público: runner padrão gratuito mesmo acima da franquia
  const priv = estimar({ publico: false }); assert.equal(priv.custo_bruto_usd, 0.372); assert.equal(priv.custo_usd, 0); assert.ok(priv.uso_da_franquia < 0.05);
  assert.equal(estimar({ publico: false, execucoes_dia: 100, min_job: 1 }).custo_usd > 0, true); // fora da franquia o custo aparece
});

// ---------- item 6: alcance por identidade do D1 (R-2; adotado na entrega 4, só restringindo) ----------
const prop = () => ag("dev1-claude");
test("E3-13 D1 por identidade valida, com histórico só crescendo e evento alcance", () => {
  assert.deepEqual(erros(prop()), []);
  assert.ok(prop().historico.some((h) => h.acao === "alcance" && /identidade/.test(h.detalhe)));
  assert.deepEqual(R.validarConjunto(agentes), []);
});
test("E3-14 alcance por identidade: rotina só entrega/ord-* e ponte; sessão interativa só claude/d1-*", () => {
  const g = R.gerarAlcancePorIdentidade(prop());
  assert.deepEqual(g["dev1-rotina"].flatMap((x) => x.escrita_ramos), ["entrega/ord-*"]);
  assert.deepEqual(g["dev1-rotina"].flatMap((x) => x.canal_ramos), ["ponte-agentes"]);
  assert.deepEqual([...new Set(g["dev1-claude"].flatMap((x) => x.escrita_ramos))], ["claude/d1-*"]);
  assert.ok(!g["dev1-claude"].some((x) => x.canal_ramos.length), "sessão interativa não usa a ponte");
  // o ALCANCE do roteamento (ordens para a rotina) continua igual ao 8eb7f9b do D1
  const r = R.gerarAlcance([prop()])["dev1-claude"];
  assert.deepEqual(r.alcanca, ["rf-sistemas/solutions-estudio"]); assert.deepEqual(r.nao_alcanca, ["rf-sistemas/solutions-tests"]);
});
test("E3-15 alcance por identidade: identidade inexistente ou repetição para a mesma identidade é recusada", () => {
  const a = prop(); a.alcance[0].identidades = ["dev1-fantasma"]; recusa(a, "não existe ou está encerrada");
  const b = prop(); b.alcance[1].identidades = ["dev1-rotina"]; recusa(b, "repetido para a mesma identidade");
  const c = prop(); delete c.alcance[1].identidades; recusa(c, "repetido para a mesma identidade");
  const neg = (a, ids) => { a.alcance_negado.push({ repositorio: "rf-sistemas/solutions-estudio", prova: { ref: "t", em: T }, ...(ids ? { identidades: ids } : {}) }); return a; };
  recusa(neg(prop(), ["dev1-claude"]), "está no alcance e no alcance_negado");
  recusa(neg(prop(), null), "está no alcance e no alcance_negado");
});
test("E3-16 M1 com --hml lista 'sem informação' como desconhecido e a D-1 como registrada; sem --hml, o HML é fonte indisponível", () => {
  const d5 = ag("desenvolvedor-5"); delete d5.presenca_hml;
  const reg = regCom({ "desenvolvedor-5": d5 }), r = rodada({ hml: path.join(DIR, "evidencias/hml-20261220T1415Z.json"), agora: T }, reg);
  const u = r.desconhecidos.map((x) => x.item);
  assert.ok(u.includes("hml.presenca.desenvolvedor-5.emissor"));
  // entrega 5 (P-5): a D-1 foi encerrada no registro (HML restaurado, nota 385). A leitura ANTIGA de 14:15Z, que mostrava
  // max_janela 2 e bloqueado false, agora aparece como divergência NÃO registrada: o registro não aceita mais aquele estado.
  assert.ok(r.comparacao.divergencias.includes("hml.central_politica.desenvolvedor-3"));
  const r5 = rodada({ hml: path.join(DIR, "evidencias/hml-20261220T1708Z.json"), agora: "2026-12-20T17:30:00Z" }, reg);
  assert.ok(r5.comparacao.itens.some((x) => x.fonte === "hml.central_politica.desenvolvedor-3" && x.situacao === "igual"), "na leitura nova a política do D3 é igual");
  assert.ok(rodada({ agora: T }, DIR).desconhecidos.some((x) => x.item === "fonte.hml"));
});
