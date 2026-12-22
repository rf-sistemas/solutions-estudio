// Registro de Agentes — testes da entrega 5 (DEV102): pendências P-1, P-2 e P-3 do parecer D5 8d95dc0 (sondas A1, P1, P2, S4c, T1, H1b refeitas aqui).
// Rodar da raiz do solutions-estudio: node --test registro-agentes/testes/*.test.mjs
import test from "node:test"; import assert from "node:assert/strict";
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import crypto from "node:crypto"; import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import * as R from "../registro-core.mjs";
import { validarTudo, comparar, corpoGovernanca, CONFIANCA_PADRAO } from "../registro.mjs";
import { rodada } from "../m1/m1.mjs";
import { passkeyDeTeste } from "./apoio.mjs";

const DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), RAIZ = path.resolve(DIR, "..");
const temGit = (() => { try { execFileSync("git", ["-C", RAIZ, "cat-file", "-e", `${CONFIANCA_PADRAO}^{commit}`], { stdio: "ignore" }); return true; } catch { return false; } })();
const sha = (b) => crypto.createHash("sha256").update(b).digest("hex");
const AG = "2026-12-22T16:00:00Z";

// repositório descartável com raiz de confiança PRÓPRIA: passkey de teste A fixada no commit de confiança, âncora = esse commit
function repoConf() {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), "reg5-")), reg = path.join(raiz, "registro-agentes");
  fs.cpSync(DIR, reg, { recursive: true, filter: (f) => !f.endsWith("ANCORA.json") && !f.includes(`${path.sep}governanca`) });
  fs.mkdirSync(path.join(raiz, "custodia/d3-chave/tela"), { recursive: true });
  fs.copyFileSync(path.join(RAIZ, "custodia/d3-chave/tela/ordens-core.mjs"), path.join(raiz, "custodia/d3-chave/tela/ordens-core.mjs"));
  const A = passkeyDeTeste(); fs.writeFileSync(path.join(raiz, "custodia/renato-passkey.json"), JSON.stringify({ v: 1, ...A.chave, anterior: null }, null, 1));
  const git = (...a) => execFileSync("git", ["-C", raiz, ...a], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  git("init", "-q");
  const commit = (m, data = "2026-12-22T13:00:00Z") => { git("add", "-A"); execFileSync("git", ["-C", raiz, "-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", "commit", "-qm", m, "--allow-empty"], { env: { ...process.env, GIT_COMMITTER_DATE: data, GIT_AUTHOR_DATE: data } }); return git("rev-parse", "HEAD").trim(); };
  const b = commit("base", "2026-12-22T12:00:00Z");
  fs.writeFileSync(path.join(reg, "ANCORA.json"), JSON.stringify({ commit: b }, null, 1)); const conf = commit("confianca", "2026-12-22T12:10:00Z");
  const arq = (id) => path.join(reg, "agentes", id + ".json"), ler = (id) => JSON.parse(fs.readFileSync(arq(id), "utf8")), grava = (id, o) => fs.writeFileSync(arq(id), JSON.stringify(o, null, 1) + "\n");
  const valida = (op = {}) => validarTudo(reg, null, { confianca: conf, agora: AG, ...op });
  return { raiz, reg, git, commit, conf, A, ler, grava, valida };
}
const ampliarD7 = (t, pk) => { // ampliação real (agente ativo, identidade viva): D3 ganha um padrão de ramo novo; evento com passkey assinada por `pk`
  const a = t.ler("desenvolvedor-3"); a.alcance.find((x) => x.repositorio === "rf-sistemas/solutions-tests").escrita_ramos.push("claude/d3-novo-*");
  pk.autorizar(a, "alcance", "2026-12-22T13:30:00Z"); t.grava("desenvolvedor-3", a);
};
const trocarPasskey = (t, B) => fs.writeFileSync(path.join(t.raiz, "custodia/renato-passkey.json"), JSON.stringify({ v: 1, ...B.chave, anterior: "A" }, null, 1));

// ---------- P-1: passkey e âncora fora da árvore ----------
test("E5-01 (P-1) controle: com a raiz de confiança fixada e nada trocado, a ampliação assinada pela passkey fixada passa", () => {
  const t = repoConf(); ampliarD7(t, t.A); t.commit("amplia", "2026-12-22T13:40:00Z");
  assert.deepEqual(t.valida().erros, []);
});
test("E5-02 (P-1, sonda A1) reescrever o histórico e mover ANCORA.json para o commit da reescrita é recusado", () => {
  const t = repoConf(); const a = t.ler("desenvolvedor-3"); a.historico[0].por = "reescrito"; t.grava("desenvolvedor-3", a); const x = t.commit("reescrita", "2026-12-22T13:20:00Z");
  fs.writeFileSync(path.join(t.reg, "ANCORA.json"), JSON.stringify({ commit: x })); t.commit("ancora", "2026-12-22T13:30:00Z");
  const e = t.valida().erros;
  assert.ok(e.some((m) => m.includes("ANCORA.json difere da raiz de confiança")), JSON.stringify(e));
  assert.ok(e.some((m) => m.includes("histórico reescrito")), "a cadeia continua partindo da âncora da raiz de confiança");
});
test("E5-03 (P-1, sondas P1 e P2) trocar a passkey na árvore e assinar a ampliação com a nova é recusado (em dois commits ou em um)", () => {
  for (const doisCommits of [true, false]) {
    const t = repoConf(), B = passkeyDeTeste(); trocarPasskey(t, B); if (doisCommits) t.commit("passkey", "2026-12-22T13:20:00Z");
    ampliarD7(t, B); t.commit("amplia", "2026-12-22T13:40:00Z");
    const e = t.valida().erros;
    assert.ok(e.some((m) => m.includes("renato-passkey.json difere da raiz de confiança")), JSON.stringify(e));
    assert.ok(e.some((m) => m.includes("ampliação sem autorização verificável")), "a passkey usada é a da raiz de confiança");
  }
});
test("E5-04 (P-1) troca de passkey COM registro GOVERNANCA/1 assinado pela passkey anterior vale, e a nova passa a autorizar", () => {
  const t = repoConf(), B = passkeyDeTeste(), pf = path.join(t.raiz, "custodia/renato-passkey.json"), antes = fs.readFileSync(pf);
  trocarPasskey(t, B); const depois = fs.readFileSync(pf);
  const g = { versao: "GOVERNANCA/1", arquivo: "custodia/renato-passkey.json", sha256_anterior: sha(antes), sha256_novo: sha(depois), em: "2026-12-22T13:15:00Z" };
  g.autorizacao = { passkey: t.A.assinar(corpoGovernanca(g)) };
  fs.mkdirSync(path.join(t.reg, "governanca")); fs.writeFileSync(path.join(t.reg, "governanca/0001-passkey.json"), JSON.stringify(g, null, 1));
  t.commit("governanca", "2026-12-22T13:20:00Z"); ampliarD7(t, B); t.commit("amplia", "2026-12-22T13:40:00Z");
  assert.deepEqual(t.valida().erros, []);
  // a mesma troca assinada pela passkey NOVA (e não pela anterior) é recusada
  g.autorizacao = { passkey: B.assinar(corpoGovernanca(g)) }; fs.writeFileSync(path.join(t.reg, "governanca/0001-passkey.json"), JSON.stringify(g, null, 1));
  assert.ok(t.valida().erros.some((m) => m.includes("não foi assinada pela passkey anterior")));
});
test("E5-05 (P-1, sonda S4c) --base no próprio commit da reescrita não encurta a cadeia: ela parte sempre da âncora", () => {
  const t = repoConf(); const a = t.ler("desenvolvedor-3"); a.historico[0].por = "outro"; t.grava("desenvolvedor-3", a); const x = t.commit("reescrita", "2026-12-22T13:20:00Z");
  assert.ok(validarTudo(t.reg, x, { confianca: t.conf, agora: AG }).erros.some((m) => m.includes("histórico reescrito")));
});
test("E5-06 (P-1) raiz de confiança inexistente é erro; modo local só quando pedido (confianca: null)", () => {
  const t = repoConf();
  assert.ok(validarTudo(t.reg, null, { confianca: "deadbeef", agora: AG }).erros.some((m) => m.includes("raiz de confiança inexistente")));
  assert.equal(validarTudo(t.reg, null, { confianca: null, agora: AG }).confianca.modo, "local");
});
test("E5-07 (P-1) no repositório real, a raiz de confiança padrão é o commit auditado pelo D5 e a validação passa", { skip: !temGit && "da249c4 fora deste clone" }, () => {
  const r = validarTudo(DIR); assert.equal(r.confianca.ref, CONFIANCA_PADRAO); assert.equal(r.confianca.modo, "fixada"); assert.deepEqual(r.erros, []);
});

// ---------- P-3: data pela rodada ----------
test("E5-08 (P-3, sonda T1) evento em 2099 num commit com data forjada para 2099 é recusado (o limite é a rodada)", () => {
  const t = repoConf(); const a = t.ler("desenvolvedor-7"); a.historico.push({ seq: a.historico.length + 1, em: "2099-01-01T00:00:00Z", acao: "limites", por: "x", ref: "y" });
  t.grava("desenvolvedor-7", a); t.commit("t1", "2099-01-02T00:00:00Z");
  const e = t.valida().erros;
  assert.ok(e.some((m) => m.includes("no futuro da rodada")), JSON.stringify(e)); assert.ok(e.some((m) => m.includes("posterior")));
});

// ---------- P-2: espelho e leitura do HML ----------
test("E5-09 (P-2, sonda H1b) chave d3c2 do atacante por espelho_hml com leitura do HML forjada é recusada", () => {
  const t = repoConf(), { publicKey } = crypto.generateKeyPairSync("ed25519"), der = publicKey.export({ type: "spki", format: "der" });
  const imp = sha(der), em = "2026-12-22T13:30:00Z", H = JSON.parse(fs.readFileSync(path.join(DIR, "evidencias/hml-20261220T1427Z.json"), "utf8"));
  H.lido_em = em; H.d3_documentos.push({ seq: 2, acao: "registrar", emissor: "d3-hml", chave_id: "d3c2", impressao_sha256: imp, publica_spki_b64url: der.toString("base64url"), aplicado_em: em });
  const txt = JSON.stringify(H); fs.writeFileSync(path.join(t.reg, "evidencias/hml-forjada.json"), txt);
  const a = t.ler("desenvolvedor-3"), d1 = a.identidades.find((x) => x.nome === "d3c1"), vivas = a.identidades.filter((x) => x.estado === "ativa").map((x) => x.nome);
  for (const x of a.alcance) if (!x.identidades) x.identidades = vivas;
  a.identidades.push({ ...d1, nome: "d3c2", chave_id: "d3c2", assinatura_ed25519: publicKey.export({ type: "spki", format: "pem" }), impressao: imp, criada_em: em, fonte: "forjada", no_hml: { valor: "presente", fonte: "forjada", conferido_em: em } });
  a.historico.push({ seq: a.historico.length + 1, em, acao: "alcance", por: "x", ref: "restrição" });
  a.historico.push({ seq: a.historico.length + 1, em, acao: "rotacao_chave", por: "x", ref: "y", autorizacao: { tipo: "espelho_hml", leitura: "evidencias/hml-forjada.json", sha256: sha(txt) } });
  t.grava("desenvolvedor-3", a); t.commit("h1b", "2026-12-22T13:40:00Z");
  assert.ok(t.valida().erros.some((m) => m.includes("leitura do HML não autoriza")));
});
test("E5-10 (P-2) a M1 só aceita a leitura do HML fixada por sha256, com nome igual à data e sem data depois da rodada", () => {
  const HML = path.join(DIR, "evidencias/hml-20261220T1427Z.json"), txt = fs.readFileSync(HML), s = sha(txt);
  const sit = (o) => comparar({ hml: HML, agora: "2026-12-20T15:00:00Z", ...o }, DIR).itens.find((x) => x.fonte === "hml")?.situacao || "lida";
  assert.equal(sit({ hmlSha256: s }), "lida"); assert.equal(sit({ hmlSha256: "0".repeat(64) }), "indisponivel");
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "h5-")), H = JSON.parse(txt);
  const f1 = path.join(tmp, "hml-20991231T0000Z.json"); fs.writeFileSync(f1, JSON.stringify({ ...H, lido_em: "2099-12-31T00:00:00Z" }));
  assert.equal(comparar({ hml: f1, agora: "2026-12-20T15:00:00Z" }, DIR).itens.find((x) => x.fonte === "hml").detalhe.includes("depois da rodada"), true);
  const f2 = path.join(tmp, "hml-20261220T2359Z.json"); fs.writeFileSync(f2, JSON.stringify(H));
  assert.match(comparar({ hml: f2, agora: "2026-12-22T04:00:00Z" }, DIR).itens.find((x) => x.fonte === "hml").detalhe, /não confere com lido_em/);
  const r = rodada({ hml: HML, hmlSha256: "0".repeat(64), fontesObrigatorias: ["hml"], agora: new Date().toISOString().replace(/\.\d{3}Z$/, "Z") }, DIR);
  assert.deepEqual(r.fontes.faltam, ["hml"]);
});
test("E5-11 (P-2) workflows: M1 com leitura do HML fixada por caminho e sha256 (sem 'a mais nova pelo nome'); validador do PR roda do commit de confiança", () => {
  const y = fs.readFileSync(path.join(DIR, "m1/registro-m1.yml"), "utf8"), v = fs.readFileSync(path.join(DIR, "isolamento/registro-validar.yml"), "utf8");
  assert.ok(!/sort \| tail -1/.test(y), "nada de escolher pelo nome"); assert.match(y, /HML_SHA256: "[0-9a-f]{64}"/); assert.match(y, /HML_LEITURA: "registro-agentes\/evidencias\/hml-\d{8}T\d{4}Z\.json"/);
  const pin = y.match(/HML_LEITURA: "([^"]+)"/)[1], pinSha = y.match(/HML_SHA256: "([0-9a-f]{64})"/)[1];
  assert.equal(sha(fs.readFileSync(path.join(RAIZ, pin))), pinSha, "o sha256 fixado é o do arquivo fixado");
  assert.match(v, /node confianca\/registro-agentes\/registro\.mjs validar --dir pr\/registro-agentes --confianca/);
});
test("E5-12 (P-2) núcleo do D3-CHAVE/1 fixado por sha256: cópia adulterada do ordens-core não confere documento nenhum", async () => {
  const PK = JSON.parse(fs.readFileSync(path.join(RAIZ, "custodia/renato-passkey.json"), "utf8")), DOC = fs.readFileSync(path.join(DIR, "evidencias/d3-documentos/d3c1-seq1.json"), "utf8");
  const copia = async (mexe) => {
    const t = fs.mkdtempSync(path.join(os.tmpdir(), "nucleo-")); fs.mkdirSync(path.join(t, "registro-agentes")); fs.mkdirSync(path.join(t, "custodia/d3-chave/tela"), { recursive: true });
    fs.copyFileSync(path.join(DIR, "registro-core.mjs"), path.join(t, "registro-agentes/registro-core.mjs"));
    fs.writeFileSync(path.join(t, "custodia/d3-chave/tela/ordens-core.mjs"), mexe(fs.readFileSync(path.join(RAIZ, "custodia/d3-chave/tela/ordens-core.mjs"), "utf8")));
    return import(path.join(t, "registro-agentes/registro-core.mjs"));
  };
  assert.equal((await copia((s) => s)).conferirDocumentoD3(DOC, PK), null, "controle: núcleo original confere o documento real");
  assert.match((await copia((s) => s + "\n// adulterado\n")).conferirDocumentoD3(DOC, PK), /núcleo do D3-CHAVE\/1 fora do pino/);
});
test("E5-13 (P-4) equipe do escopo: D1 a D8, cada um cadastrado com o mesmo agente e papel; D6 na aprovação visual", () => {
  const escopo = JSON.parse(fs.readFileSync(path.join(DIR, "escopo.json"), "utf8")), eq = escopo.equipe;
  assert.deepEqual(Object.keys(eq).filter((k) => !k.startsWith("_")), ["D1", "D2", "D3", "D4", "D5", "D6", "D7", "D8"]);
  const cad = Object.fromEntries(fs.readdirSync(path.join(DIR, "agentes")).filter((f) => f.endsWith(".json")).map((f) => { const a = JSON.parse(fs.readFileSync(path.join(DIR, "agentes", f), "utf8")); return [a.id, a]; }));
  for (const [d, x] of Object.entries(eq)) if (!d.startsWith("_")) { assert.ok(cad[x.agente], `${d} sem cadastro`); assert.equal(cad[x.agente].papel, x.papel, d); }
  for (const id of ["desenvolvedor-4", "desenvolvedor-6", "desenvolvedor-8"]) { assert.equal(cad[id].situacao, "proposto"); assert.equal(cad[id].limites.bloqueado, true); }
  assert.match(eq.D6.funcao, /aprovação visual/);
});
