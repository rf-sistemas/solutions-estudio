// Registro de Agentes — testes da entrega 2 (DEV102 etapa 2): D5, canal direto do D3 (d3c1), configurado × habilitado × janela,
// estado desconhecido, revisão de alcance, M1 e allowed_signers. Rodar da raiz do solutions-estudio: node --test registro-agentes/testes/*.test.mjs
import test from "node:test"; import assert from "node:assert/strict";
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import crypto from "node:crypto"; import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import * as R from "../registro-core.mjs";
import { semObservacao } from "./apoio.mjs";
import { carregar, validarTudo } from "../registro.mjs";
import { rodada } from "../m1/m1.mjs";

const DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), RAIZ = path.resolve(DIR, "..");
const { escopo, agentes } = carregar(DIR);
const copia = (x) => JSON.parse(JSON.stringify(x)), ag = (id) => copia(agentes.find((a) => a.id === id));
const erros = (a) => R.validarAgente(a, escopo, `${a.id}.json`);
const recusa = (a, t) => { const e = erros(a); assert.ok(e.some((m) => m.includes(t)), `esperava "${t}", veio ${JSON.stringify(e)}`); };
const T = "2026-12-21T10:00:00Z", sim = { valor: true, fonte: "teste", conferido_em: T }, nao = { valor: false, fonte: "teste", conferido_em: T }, nsei = { valor: "desconhecido", fonte: "teste", conferido_em: null };
const edPem = () => crypto.generateKeyPairSync("ed25519").publicKey.export({ type: "spki", format: "pem" });
const ROTEAMENTO_8EB7F9B = `export const ALCANCE: Record<string, Alcance> = {
  "dev1-claude": { alcanca: ["rf-sistemas/solutions-estudio"], nao_alcanca: ["rf-sistemas/solutions-tests"],
  "desenvolvedor-3": { alcanca: ["rf-sistemas/solutions-tests"], nao_alcanca: [],
  "desenvolvedor-2": { alcanca: [], nao_alcanca: [], evidencia: "x" },`;

// ---------- item 1: D5 ----------
test("E2-01 D5 cadastrado como proposto e inativo: bloqueado, sem chave, sem canal, sem ordem e fora de tudo que a Central lê", () => {
  const d5 = ag("desenvolvedor-5");
  assert.equal(d5.situacao, "proposto"); assert.equal(d5.limites.bloqueado, true); assert.deepEqual(d5.canais, []); assert.deepEqual(d5.ordens.tipos, []);
  assert.ok(d5.identidades.every((d) => d.estado === "pendente" && !d.assinatura_ed25519));
  assert.deepEqual(erros(d5), []);
  assert.equal(R.avaliarAcionamento(d5, sim).aciona, false);
  assert.ok(!R.gerarAllowedSigners(agentes).includes("d5."));
});
test("E2-02 D5: papel a_definir só enquanto proposto; desbloquear proposto é recusado", () => {
  const a = ag("desenvolvedor-5"); a.papel = "a_definir"; a.situacao = "ativo"; recusa(a, "papel a_definir");
  const b = ag("desenvolvedor-5"); b.limites.bloqueado = false; recusa(b, "precisa estar bloqueado");
});

// ---------- item 2: canal direto Ed25519 do D3 (d3c1) ----------
const comChave = (pem) => { const a = ag("desenvolvedor-3"), d = a.identidades.find((x) => x.nome === "d3c1");
  Object.assign(d, { estado: "ativa", assinatura_ed25519: pem, impressao: R.impressaoSpki(pem), criada_em: T, fonte: "documento D3-CHAVE/1 seq 1 (teste)" }); return a; };
test("E2-03 d3c1 espelha a D3-CHAVE/1: impressão = sha256 do SPKI DER (64 hex), a mesma do impressao_sha256 do documento", () => {
  const pem = edPem(), spki = crypto.createPublicKey(pem).export({ type: "spki", format: "der" });
  assert.equal(spki.length, 44); assert.equal(spki.subarray(0, 12).toString("hex"), "302a300506032b6570032100"); // prefixo SPKI_ED25519 de lib/d3-chave.mjs
  assert.equal(R.impressaoSpki(pem), crypto.createHash("sha256").update(spki).digest("hex"));
  assert.deepEqual(erros(comChave(pem)), []);
});
test("E2-04 d3c1 pendente (sem chave, ausente no HML) é válido só com o canal direto não configurado", () => {
  const a = ag("desenvolvedor-3"), d = a.identidades.find((x) => x.nome === "d3c1"), c = a.canais.find((x) => x.modo === "direto_ed25519");
  Object.assign(d, { estado: "pendente", assinatura_ed25519: null, impressao: null, criada_em: null, no_hml: { valor: "ausente", fonte: "teste", conferido_em: T } });
  Object.assign(c, { configurado: false, habilitado: nsei, papel: "alvo" });
  assert.deepEqual(erros(a), []);
  c.configurado = true; recusa(a, "sem a declaração completa do modo direto_ed25519");
});
test("E2-05 canal direto configurado e habilitado com d3c1 ativa: aciona só com janela aberta; HMAC (mcanal) continua como volta", () => {
  const a = comChave(edPem()), c = a.canais.find((x) => x.id === "direto-d3c1");
  Object.assign(c, { configurado: true, habilitado: sim }); a.limites.bloqueado = false; a.limites.obs = "teste"; delete a.limites.motivo;
  // entrega 5: a D-1 foi encerrada (HML bloqueado de novo); desbloquear no teste exige registrar a divergência com o observado
  if (a.observado_hml) (a.divergencias ||= []).push({ campo: "politica", ref: "teste E2-05", desde: "2026-12-20T17:09:00Z", decisao: "teste" });
  assert.deepEqual(erros(a), []);
  const r = R.avaliarAcionamento(a, sim);
  assert.equal(r.canais.find((x) => x.canal === "direto-d3c1").aciona, true);
  assert.equal(r.canais.find((x) => x.canal === "mcanal-v2").acionavel, "desconhecido");
  assert.equal(R.avaliarAcionamento(a, nsei).aciona, false);
});
test("E2-06 regras da D3-CHAVE/1 no registro: formato, sem cifra, chave_id, só o D3, impressão", () => {
  const pem = edPem();
  let a = comChave(pem); a.identidades.at(-1).formato_impressao = "ponte-v2-32"; recusa(a, "usa formato_impressao spki-sha256-64");
  a = comChave(pem); a.identidades.at(-1).cifra_x25519 = crypto.generateKeyPairSync("x25519").publicKey.export({ type: "spki", format: "pem" }); recusa(a, "só Ed25519");
  a = comChave(pem); a.identidades.at(-1).chave_id = "D3_C1"; recusa(a, "chave_id fora do formato");
  a = comChave(pem); a.identidades.at(-1).impressao = R.impressao(pem); recusa(a, "impressão não confere");
  const d1 = ag("dev1-claude"); d1.identidades.push({ ...comChave(pem).identidades.at(-1), nome: "x1" }); recusa(d1, "só vale para o desenvolvedor-3");
});
test("E2-07 canal direto não aceita identidade da ponte ou do canal/v2 (só d3-chave-1)", () => {
  const a = ag("desenvolvedor-3"); a.canais.find((x) => x.id === "direto-d3c1").identidade = "d3-hml"; recusa(a, "não existe");
});
test("E2-08 a chave do canal/v2 continua conferindo com a tag canal/v2 (formato ponte-v2-32 só da assinatura)", () => {
  const d = ag("desenvolvedor-3").identidades.find((x) => x.estado === "ativa" && x.nome === "d3-hml");
  assert.equal(d.impressao, R.impressao(d.assinatura_ed25519));
});

// ---------- itens 3 e 4: configurado × habilitado × janela; desconhecido explícito ----------
test("E2-09 estado observável: true/false só com observação datada; desconhecido sem data e com fonte", () => {
  assert.deepEqual(R.validarEstado(sim, "x"), []); assert.deepEqual(R.validarEstado(nsei, "x"), []);
  assert.ok(R.validarEstado({ valor: true, fonte: "t", conferido_em: null }, "x").length);
  assert.ok(R.validarEstado({ valor: "desconhecido", fonte: "t", conferido_em: T }, "x").length);
  assert.ok(R.validarEstado({ valor: "talvez", fonte: "t", conferido_em: null }, "x").length);
  assert.ok(R.validarEstado({ valor: "desconhecido", fonte: "", conferido_em: null }, "x").length);
  assert.ok(R.validarEstado(undefined, "x").length);
});
test("E2-10 três valores: falso vence, desconhecido vence verdadeiro", () => {
  const D = "desconhecido";
  assert.equal(R.e3(true, true), true); assert.equal(R.e3(true, D), D); assert.equal(R.e3(D, false), false); assert.equal(R.e3(false, true), false); assert.equal(R.e3(D, D), D);
});
test("E2-11 acionável exige as quatro coisas; qualquer desconhecido = não aciona, com o motivo", () => {
  const a = ag("dev1-claude");
  assert.equal(R.avaliarAcionamento(a, sim).aciona, true);
  const j = R.avaliarAcionamento(a, nsei); assert.equal(j.acionavel, "desconhecido"); assert.equal(j.aciona, false); assert.ok(j.canais[0].motivos.includes("janela com estado desconhecido"));
  assert.equal(R.avaliarAcionamento(a, nao).acionavel, false);
  const b = ag("dev1-claude"); b.canais[0].habilitado = nsei; assert.equal(R.avaliarAcionamento(b, sim).acionavel, "desconhecido");
  const c = ag("dev1-claude"); c.canais[0].habilitado = nao; assert.equal(R.avaliarAcionamento(c, sim).acionavel, false);
  const d = ag("dev1-claude"); d.limites = { ...d.limites, bloqueado: true, motivo: "t" }; assert.equal(R.avaliarAcionamento(d, sim).acionavel, false);
  assert.equal(R.avaliarAcionamento(ag("desenvolvedor-7"), sim).acionavel, false);
  assert.equal(R.avaliarAcionamento(a, undefined).acionavel, "desconhecido");
});
test("E2-12 habilitado exige configurado e identidade ativa; janela aberta não é campo do registro", () => {
  const a = ag("desenvolvedor-2"); delete a.canais[0].irregularidade; a.canais[0].habilitado = sim; recusa(a, "habilitado sem estar configurado");
  const a2 = semObservacao(ag("desenvolvedor-2")); a2.situacao = "ativo"; a2.limites = { ...a2.limites, bloqueado: false, obs: "t" }; delete a2.limites.motivo;
  recusa(a2, "habilitado sem estar configurado"); // irregularidade só vale com o agente bloqueado
  const b = ag("desenvolvedor-3"); Object.assign(b.canais.find((x) => x.id === "direto-d3c1"), { configurado: false, habilitado: sim }); recusa(b, "habilitado sem estar configurado");
  const c = ag("dev1-claude"); c.canais[0].janela_aberta = true; recusa(c, "campo desconhecido");
  const d = ag("dev1-claude"); d.canais[0].interruptor = ""; recusa(d, "interruptor obrigatório");
});
test("E2-13 revogado exige canal comprovadamente desligado (desconhecido não basta)", () => {
  const a = semObservacao(ag("desenvolvedor-2")); delete a.canais[0].irregularidade; a.canais[0].habilitado = { valor: "desconhecido", fonte: "t", conferido_em: null };
  a.situacao = "revogado"; a.limites.motivo = "t"; a.identidades = a.identidades.map((d) => ({ ...d, estado: "revogada", encerrada_em: T, motivo: "t" }));
  a.historico.push({ seq: a.historico.length + 1, em: "2026-12-22T12:00:00Z", acao: "revogacao", por: "t", ref: "t" });
  a.canais[0].configurado = false; recusa(a, "agente revogado com canal que não está comprovadamente desligado");
  a.canais[0].habilitado = nao; assert.deepEqual(erros(a), []);
});

// ---------- item 5: revisão das ampliações de alcance ----------
test("E2-14 R-1: maestro-canal do D3 é uso=canal, preso ao mcanal-v2, sem escrita de trabalho, e fora do ALCANCE", () => {
  const x = ag("desenvolvedor-3").alcance.find((y) => y.repositorio === "rf-sistemas/maestro-canal");
  assert.equal(x.uso, "canal"); assert.equal(x.canal_id, "mcanal-v2"); assert.deepEqual(x.escrita_ramos, []);
  assert.ok(!R.gerarAlcance(agentes)["desenvolvedor-3"].alcanca.includes("rf-sistemas/maestro-canal"));
  const a = ag("desenvolvedor-3"); a.alcance.find((y) => y.uso === "canal").escrita_ramos = ["claude/d3-x"]; recusa(a, "não tem escrita de trabalho");
  const b = ag("desenvolvedor-3"); b.alcance.find((y) => y.uso === "canal").canal_id = "inexistente"; recusa(b, "canal_id de um canal cadastrado");
  const c = ag("dev1-claude"); c.alcance[0].canal_id = null; recusa(c, "canal_id de um canal cadastrado");
});
test("E2-15 comparar com o roteamento do D1: nenhuma ampliação nem divergência", async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "rt-")), f = path.join(tmp, "roteamento.ts"); fs.writeFileSync(f, ROTEAMENTO_8EB7F9B);
  const { comparar } = await import("../registro.mjs"), r = comparar({ estudio: RAIZ, roteamento: f }, DIR);
  assert.deepEqual(r.itens.filter((x) => x.fonte.startsWith("roteamento")).map((x) => x.situacao), ["igual", "igual", "igual"]);
  assert.equal(r.divergentes, 0);
});
test("E2-16 base b21cf3c: a cadeia antiga é RECUSADA pelas regras da entrega 4 (datas depois do commit, ampliação sem autorização)", { skip: (() => { try { execFileSync("git", ["-C", RAIZ, "cat-file", "-e", "b21cf3c"], { stdio: "ignore" }); return false; } catch { return "b21cf3c fora deste clone"; } })() }, () => {
  const e = validarTudo(DIR, "b21cf3c", { correcoes: [] }).erros;
  assert.ok(e.some((m) => m.startsWith("3eb8a6b") && m.includes("posterior ao commit")));
  assert.ok(e.some((m) => m.startsWith("f17a2cc") && m.includes("ampliação sem autorização verificável")));
});
test("E2-17 mudar a versão do formato sem evento formato é recusado na base", () => {
  const base = agentes.map(copia), atual = agentes.map(copia); atual[0].versao = "REGISTRO-AGENTES/3";
  assert.ok(R.compararComBase(base, atual).some((m) => m.includes("versão do formato")));
});

// ---------- item 6: M1 ----------
const fixture = () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "m1-")), reg = path.join(tmp, "registro-agentes"); fs.cpSync(DIR, reg, { recursive: true, filter: (f) => !f.endsWith("ANCORA.json") });
  for (const p of ["supabase/pts_hml_janela2_g1eb1t.sql", "custodia/chaves-ordens.json", "ponte/v2/chaves/dev1-rotina.json", "ponte/v2/chaves/dev1-claude.json", "custodia/agentes/desenvolvedor-2.json"]) {
    fs.mkdirSync(path.dirname(path.join(tmp, p)), { recursive: true }); fs.copyFileSync(path.join(RAIZ, p), path.join(tmp, p)); }
  const rt = path.join(tmp, "roteamento.ts"); fs.writeFileSync(rt, ROTEAMENTO_8EB7F9B);
  return { tmp, reg, rt };
};
test("E2-18 M1 sem divergência: código 2 só por fonte privada indisponível; desconhecidos listados, janela inclusa", () => {
  const { tmp, reg, rt } = fixture(), r = rodada({ estudio: tmp, roteamento: rt, agora: T }, reg);
  assert.equal(r.registro.ok, true); assert.deepEqual(r.comparacao.divergencias, []); assert.equal(r.codigo, 2);
  const itens = r.desconhecidos.map((x) => x.item);
  for (const k of ["janela", "desenvolvedor-3.canais.mcanal-v2.habilitado", "fonte.hml", "desenvolvedor-5.identidades.d5-revisor", "fonte.central_prazo_agente"])
    assert.ok(itens.includes(k), `faltou ${k}`);
  assert.ok(r.acionamento.every((a) => a.aciona === false), "com janela desconhecida ninguém aciona");
});
test("E2-19 M1 acusa divergência nova e mudança de acionamento contra a rodada anterior", () => {
  const { tmp, reg, rt } = fixture(), ant = rodada({ estudio: tmp, roteamento: rt, agora: T }, reg);
  const f = path.join(reg, "agentes/dev1-claude.json"), a = JSON.parse(fs.readFileSync(f, "utf8"));
  a.limites.teto_24h = 10; a.limites.max_janela = 10; a.historico.push({ seq: a.historico.length + 1, em: "2026-12-21T11:00:00Z", acao: "limites", por: "t", ref: "t" });
  fs.writeFileSync(f, JSON.stringify(a));
  const r = rodada({ estudio: tmp, roteamento: rt, janela: sim, anterior: ant, agora: "2026-12-21T12:00:00Z" }, reg);
  assert.equal(r.codigo, 1); assert.deepEqual(r.novidades.novas_divergencias, ["central_politica.dev1-claude"]);
  assert.deepEqual(r.novidades.acionamento_mudou, [{ canal: "dev1-claude/ponte-v2", antes: "desconhecido", agora: true }]);
  assert.ok(r.novidades.desconhecidos_resolvidos.includes("janela"));
});
test("E2-20 M1 acusa registro inválido e o momento em que passou a falhar", () => {
  const { tmp, reg, rt } = fixture(), ant = rodada({ estudio: tmp, roteamento: rt, agora: T }, reg);
  const f = path.join(reg, "agentes/desenvolvedor-5.json"), a = JSON.parse(fs.readFileSync(f, "utf8")); a.limites.bloqueado = false; fs.writeFileSync(f, JSON.stringify(a));
  const r = rodada({ estudio: tmp, roteamento: rt, anterior: ant, agora: T }, reg);
  assert.equal(r.codigo, 1); assert.equal(r.novidades.registro_passou_a_falhar, true);
});
test("E2-21 M1 inerte: o workflow está fora de .github/, só lê, sem segredo, e depende de REGISTRO_M1_ATIVO", () => {
  const y = fs.readFileSync(path.join(DIR, "m1/registro-m1.yml"), "utf8");
  assert.ok(!fs.existsSync(path.join(RAIZ, ".github/workflows/registro-m1.yml")));
  assert.match(y, /if: vars\.REGISTRO_M1_ATIVO == '1'/); assert.match(y, /permissions:\s*\n\s*contents: read/);
  assert.doesNotMatch(y, /secrets\./); assert.match(y, /persist-credentials: false/);
  for (const u of y.match(/uses: \S+/g)) assert.match(u, /@[0-9a-f]{40}$/, `ação sem SHA fixo: ${u}`);
});

// ---------- item 7 (proposta G4): allowed_signers ----------
test("E2-22 allowed_signers: OpenSSH ssh-ed25519 correto, só identidades ativas de agentes ativos com autoridade do registro", () => {
  const pem = edPem(), raw = crypto.createPublicKey(pem).export({ type: "spki", format: "der" }).subarray(12);
  const b = Buffer.from(R.sshEd25519(pem).split(" ")[1], "base64");
  assert.equal(b.readUInt32BE(0), 11); assert.equal(b.subarray(4, 15).toString(), "ssh-ed25519"); assert.equal(b.readUInt32BE(15), 32); assert.ok(b.subarray(19).equals(raw));
  assert.equal(R.gerarAllowedSigners(agentes), "", "C-6: nenhuma chave de ponte ou de canal vira chave de commit (dev1-rotina e d3-hml fora)");
  const a = comChave(pem); assert.ok(!R.gerarAllowedSigners([a]).includes("d3c1"), "chave da D3-CHAVE/1 não vira chave de commit");
});
