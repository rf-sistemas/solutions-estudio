// Registro de Agentes — testes da entrega 4 (DEV102 etapa 2): pendências C-1 a C-8 do parecer D3 66a4c42 (sondas S1 a S11 refeitas aqui).
// Rodar da raiz do solutions-estudio: node --test registro-agentes/testes/*.test.mjs
import test from "node:test"; import assert from "node:assert/strict";
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import crypto from "node:crypto"; import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import * as R from "../registro-core.mjs";
import { carregar, validarTudo, comparar, carregarBase, carregarCorrecoes } from "../registro.mjs";
import { rodada } from "../m1/m1.mjs";
import { passkeyDeTeste, semObservacao } from "./apoio.mjs";

const DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), RAIZ = path.resolve(DIR, "..");
const { escopo, agentes } = carregar(DIR);
const copia = (x) => JSON.parse(JSON.stringify(x)), ag = (id) => copia(agentes.find((a) => a.id === id));
const erros = (a) => R.validarAgente(a, escopo, `${a.id}.json`);
const recusa = (a, t) => { const e = erros(a); assert.ok(e.some((m) => m.includes(t)), `esperava "${t}", veio ${JSON.stringify(e)}`); };
const T = "2026-12-21T10:00:00Z";
const ev = (a, acao, em = T, extra = {}) => a.historico.push({ seq: a.historico.length + 1, em, acao, por: "Renato", ref: "texto livre", ...extra });
const HML2 = path.join(DIR, "evidencias/hml-20261220T1708Z.json"); // entrega 5: leitura nova (P-5); a de 14:27Z continua guardada
const temGit = (() => { try { execFileSync("git", ["-C", RAIZ, "cat-file", "-e", "f17a2cc"], { stdio: "ignore" }); return true; } catch { return false; } })();

// repositório git descartável com o registro atual, para provar as regras da CADEIA (commit a commit)
function repoTemp() {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), "reg4-")), reg = path.join(raiz, "registro-agentes");
  fs.cpSync(DIR, reg, { recursive: true, filter: (f) => !f.endsWith("ANCORA.json") });
  const git = (...a) => execFileSync("git", ["-C", raiz, ...a], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  git("init", "-q"); git("-c", "user.name=t", "-c", "user.email=t@t", "add", "-A");
  const commit = (m, data = "2026-12-21T09:00:00Z") => { execFileSync("git", ["-C", raiz, "-c", "user.name=t", "-c", "user.email=t@t", "commit", "-qam", m, "--allow-empty"], { env: { ...process.env, GIT_COMMITTER_DATE: data, GIT_AUTHOR_DATE: data } }); return git("rev-parse", "HEAD").trim(); };
  const base = commit("base", "2026-12-21T08:00:00Z");
  const A = (id) => path.join(reg, "agentes", id + ".json"), ler = (id) => JSON.parse(fs.readFileSync(A(id), "utf8")), grava = (id, o) => fs.writeFileSync(A(id), JSON.stringify(o, null, 1) + "\n");
  return { raiz, reg, git, commit, base, ler, grava };
}
// repositório descartável não tem a raiz de confiança fixada (P-1): modo local explícito
const valida = (reg, base, op = {}) => validarTudo(reg, base, { passkey: null, confianca: null, agora: "2026-12-21T12:00:00Z", ...op });

// ---------- C-1: D3 pelo estado observado ----------
test("E4-01 (C-1) D3: d3c1 ativa e canal direto observado; eventos citam T1 (4932a0d), T2-6 (nota 357) e T2-7 (d4e3e68); mcanal-v2 com o lado da Central", () => {
  const a = ag("desenvolvedor-3"), ult = a.historico.filter((h) => h.acao === "canal").at(-1);
  for (const t of ["4932a0d", "nota 357", "d4e3e68"]) assert.ok(ult.ref.includes(t), t);
  assert.match(a.canais.find((c) => c.id === "mcanal-v2").habilitado.fonte, /github_dispatch.*ativo=false/);
  assert.equal(a.canais.find((c) => c.id === "direto-d3c1").habilitado.valor, true);
});

// ---------- C-2: fonte HML completa ----------
test("E4-02 (C-2) leitura do HML /2: prazo, cobertura do pts_hml.agentes (registro ou excluído com motivo), emissor e observação guardada conferem", () => {
  const r = comparar({ hml: HML2 }, DIR), hml = r.itens.filter((x) => x.fonte.startsWith("hml."));
  assert.deepEqual(hml.filter((x) => !["igual", "divergencia_registrada"].includes(x.situacao)).map((x) => x.fonte), []);
  assert.equal(r.itens.find((x) => x.fonte === "hml.central_prazo_agente").situacao, "igual");
  assert.deepEqual(Object.keys(escopo.agentes_hml_excluidos).filter((k) => !k.startsWith("_")).sort(), ["exec-teste", "fantasma-teste", "lento-teste", "motor-solutions", "rev-teste", "revisor-auto"]);
  // 22/12: a IA própria saiu da lista de excluídos e entrou como cadastro (natureza sistema, proposta)
  assert.equal(r.itens.find((x) => x.fonte === "hml.agentes.ia-propria")?.situacao ?? "coberto", "coberto");
});
test("E4-03 (C-2) cadastro do HML fora do registro sem motivo, e observação desatualizada, são divergências", () => {
  const h = JSON.parse(fs.readFileSync(HML2, "utf8")); h.agentes.push({ id: "agente-novo", emissor: "x", modo: "manual", ativo: true, tem_endpoint: false });
  h.config.central_politica["dev1-claude"].teto_24h = 11;
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "h-")), "h.json"); fs.writeFileSync(f, JSON.stringify(h));
  const r = comparar({ hml: f }, DIR), sit = (k) => r.itens.find((x) => x.fonte === k)?.situacao;
  assert.equal(sit("hml.agentes.agente-novo"), "divergente"); assert.equal(sit("hml.observado.dev1-claude"), "divergente"); assert.equal(sit("hml.central_politica.dev1-claude"), "divergente");
});
test("E4-04 (C-2) D2 corrigido: emissor do HML (ia-propria) × d2-hml é divergência registrada; webhook ligado é irregularidade e não aciona", () => {
  const a = ag("desenvolvedor-2");
  assert.equal(a.observado_hml.agente.emissor, "ia-propria"); assert.ok(a.divergencias.some((d) => d.campo === "emissor"));
  assert.equal(a.canais[0].habilitado.valor, true); assert.ok(a.canais[0].irregularidade);
  assert.equal(R.avaliarAcionamento(a, { valor: true, fonte: "t", conferido_em: T }).aciona, false);
  const b = copia(a); b.divergencias = []; recusa(b, "emissor declarado difere do observado");
});

// ---------- C-3: histórico ----------
test("E4-05 (C-3, S2/S3) base inexistente é ERRO, nunca 'nada a comparar'", () => {
  assert.ok(validarTudo(DIR, "naoexiste123").erros.some((m) => m.includes("base inexistente")));
  assert.throws(() => carregarBase("naoexiste123", RAIZ), /base inexistente/);
});
test("E4-06 (C-3, S4) reescrita propagada em dois commits é pega na CADEIA (a base ~1 não esconde mais)", () => {
  const t = repoTemp(); let a = t.ler("desenvolvedor-3"); a.historico[0].por = "outro"; t.grava("desenvolvedor-3", a); t.commit("reescreve");
  a = t.ler("desenvolvedor-3"); ev(a, "formato", "2026-12-21T09:30:00Z"); t.grava("desenvolvedor-3", a); const c2 = t.commit("acrescenta", "2026-12-21T09:31:00Z");
  const e = valida(t.reg, t.base).erros; assert.ok(e.some((m) => m.includes("histórico reescrito")), JSON.stringify(e));
  assert.deepEqual(R.compararComBase(carregarBase(`${c2}^`, t.raiz), carregarBase(c2, t.raiz)), [], "comparar só com o pai não pegaria: por isso a cadeia");
});
test("E4-07 (C-3, S5) data posterior ao commit (evento, observação ou prova) é recusada; 2099 também na árvore de trabalho", () => {
  const t = repoTemp(), a = t.ler("desenvolvedor-7"); ev(a, "formato", "2026-12-21T10:00:00Z"); t.grava("desenvolvedor-7", a); t.commit("futuro", "2026-12-21T09:00:00Z");
  assert.ok(valida(t.reg, t.base).erros.some((m) => m.includes("posterior ao commit")));
  const u = repoTemp(), b = u.ler("desenvolvedor-7"); ev(b, "formato", "2099-01-01T00:00:00Z"); u.grava("desenvolvedor-7", b);
  assert.ok(valida(u.reg, u.base).erros.some((m) => m.startsWith("árvore de trabalho") && m.includes("2099")));
});
test("E4-08 (C-3) base não ancestral do HEAD e base anterior à âncora são recusadas", () => {
  const t = repoTemp(); const c1 = t.commit("vazio", "2026-12-21T09:10:00Z");
  fs.writeFileSync(path.join(t.reg, "ANCORA.json"), JSON.stringify({ commit: c1 })); t.git("add", "-A"); t.commit("ancora", "2026-12-21T09:20:00Z");
  assert.ok(valida(t.reg, t.base).erros.some((m) => m.includes("anterior à âncora")));
  assert.deepEqual(valida(t.reg, null).erros, []); // sem --base, vale a âncora
  const ramo = t.git("rev-parse", "--abbrev-ref", "HEAD").trim();
  t.git("checkout", "-q", "--orphan", "outro"); const orf = t.commit("orfao", "2026-12-21T09:30:00Z"); t.git("checkout", "-q", "-f", ramo);
  assert.ok(valida(t.reg, orf).erros.some((m) => m.includes("não é ancestral")));
});
test("E4-09 (C-3) regravação única: só as datas listadas mudaram desde f17a2cc, todas para ANTES do commit que as trouxe", { skip: !temGit && "f17a2cc fora deste clone" }, () => {
  const cor = carregarCorrecoes(DIR); assert.equal(cor.length, 17);
  for (const c of cor) {
    const quando = execFileSync("git", ["-C", RAIZ, "show", "-s", "--format=%cI", c.commit], { encoding: "utf8" }).trim();
    assert.ok(Date.parse(c.de) > Date.parse(quando) && Date.parse(c.para) <= Date.parse(quando), `${c.agente}#${c.seq}`);
  }
  assert.deepEqual(validarTudo(DIR, "f17a2cc", { correcoes: cor }).erros, []);
  assert.ok(validarTudo(DIR, "f17a2cc", { correcoes: cor.slice(1) }).erros.some((m) => m.includes("histórico reescrito")), "sem a correção listada, é reescrita");
});

// ---------- C-4: autorizações verificáveis ----------
test("E4-10 (C-4, S8) D5 ativado só com texto 'por: Renato' é recusado; com passkey (de teste) sobre o estado final, passa", () => {
  const novo = semObservacao(ag("desenvolvedor-5")); delete novo.presenca_hml;
  Object.assign(novo, { papel: "revisor", situacao: "ativo", emissor_pts: "d5-hml" });
  const pem = crypto.generateKeyPairSync("ed25519").publicKey.export({ type: "spki", format: "pem" });
  Object.assign(novo.identidades[0], { estado: "ativa", assinatura_ed25519: pem, impressao: R.impressao(pem, null), criada_em: T, fonte: "t" });
  novo.ordens.tipos = ["revisar", "informar", "parar"]; novo.limites = { ...novo.limites, bloqueado: false, obs: "t" }; delete novo.limites.motivo;
  const texto = copia(novo); ev(texto, "ativacao");
  const outros = agentes.filter((a) => a.id !== "desenvolvedor-5");
  assert.ok(R.compararComBase(agentes, [...outros, texto], {}).some((m) => m.includes("ampliação sem autorização verificável") && m.includes("texto em por/ref não autoriza")));
  const pk = passkeyDeTeste(), ok = copia(novo); pk.autorizar(ok, "ativacao", T);
  assert.deepEqual(R.compararComBase(agentes, [...outros, ok], { passkey: pk.chave }), []);
  const mexido = copia(ok); mexido.limites.teto_24h = 2; // mudou depois de assinado
  assert.ok(R.compararComBase(agentes, [...outros, mexido], { passkey: pk.chave }).some((m) => m.includes("a passkey assinou outro conteúdo")));
  const real = JSON.parse(fs.readFileSync(path.join(RAIZ, "custodia/renato-passkey.json"), "utf8"));
  assert.ok(R.compararComBase(agentes, [...outros, ok], { passkey: real }).some((m) => m.includes("não é a passkey fixada")), "a passkey real não aceita assinatura de teste");
});
test("E4-11 (C-4) passkey: origem, rpId e presença do usuário são conferidos", () => {
  const pk = passkeyDeTeste(), corpo = "x";
  assert.equal(R.conferirPasskeySync(pk.chave, corpo, pk.assinar(corpo)), null);
  assert.equal(R.conferirPasskeySync(pk.chave, corpo, pk.assinar(corpo, { origem: "https://evil.example" })), "origem");
  assert.equal(R.conferirPasskeySync(pk.chave, corpo, pk.assinar(corpo, { rp: "evil.example" })), "rpId");
  assert.equal(R.conferirPasskeySync(pk.chave, corpo, pk.assinar(corpo, { flags: 0x01 })), "sem presença/verificação do usuário");
});
test("E4-12 (C-4, S9) escopo.json e cadastro no mesmo commit são recusados", () => {
  const t = repoTemp(), e = JSON.parse(fs.readFileSync(path.join(t.reg, "escopo.json"), "utf8"));
  e.repositorios["rf-sistemas/cliente-x"] = { classe: "execucao", papel: "x", ramos_protegidos: ["main"], ramos_canal: [] };
  fs.writeFileSync(path.join(t.reg, "escopo.json"), JSON.stringify(e)); const a = t.ler("desenvolvedor-7"); ev(a, "formato", "2026-12-21T08:30:00Z"); t.grava("desenvolvedor-7", a); t.commit("junto");
  assert.ok(valida(t.reg, t.base).erros.some((m) => m.includes("escopo em commit próprio")));
});
// P-2 (parecer D5 8d95dc0): o espelho só vale com o DOCUMENTO D3-CHAVE/1 assinado pela passkey; a leitura do HML não autoriza mais
const PASSKEY = JSON.parse(fs.readFileSync(path.join(RAIZ, "custodia/renato-passkey.json"), "utf8"));
const DOC = "evidencias/d3-documentos/d3c1-seq1.json", lerDir = (rel) => { try { return fs.readFileSync(path.join(DIR, rel)); } catch { return null; } };
const comDoc = (evA, extra = {}) => ({ ...evA, autorizacao: { tipo: "espelho_hml", documento: DOC, documento_sha256: "9aea53aedf45e66ab8355b82123aa6c55339746f529476ca50c83c2f07be23e5", ...extra } });
test("E4-13 (C-4, P-2) o espelho antigo da d3c1 (só leitura do HML) não autoriza mais; com o documento D3-CHAVE/1 assinado, autoriza", { skip: !temGit && "3eb8a6b fora deste clone" }, () => {
  const antes = carregarBase("3eb8a6b", RAIZ).find((a) => a.id === "desenvolvedor-3"), d3 = ag("desenvolvedor-3");
  const exp = R.expansoes(antes, d3), evA = d3.historico.find((h) => h.autorizacao?.tipo === "espelho_hml");
  assert.ok(exp.some((x) => x.tipo === "identidade") && exp.some((x) => x.tipo === "canal"));
  assert.match(R.conferirAutorizacao(evA, d3, exp, { ler: lerDir, passkey: PASSKEY }), /leitura do HML não autoriza/);
  assert.equal(R.conferirAutorizacao(comDoc(evA), d3, exp, { ler: lerDir, passkey: PASSKEY }), null);
  assert.match(R.conferirAutorizacao(comDoc(evA, { documento_sha256: "0".repeat(64) }), d3, exp, { ler: lerDir, passkey: PASSKEY }), /sha256/);
  assert.match(R.conferirAutorizacao(comDoc(evA), d3, [{ tipo: "limites", detalhe: "desbloqueio" }], { ler: lerDir, passkey: PASSKEY }), /não autoriza/);
});
test("E4-13b (C-4, P-2) espelho sem git: documento forjado, passkey de outra pessoa ou identidade diferente do documento são recusados", () => {
  const d3 = ag("desenvolvedor-3"), evA = d3.historico.find((h) => h.autorizacao?.tipo === "espelho_hml");
  const idt = d3.identidades.find((d) => d.autoridade === "d3-chave-1"), cd = d3.canais.find((c) => c.modo === "direto_ed25519");
  const exp = [{ tipo: "identidade", identidade: idt.nome, detalhe: `identidade ${idt.nome}` }, { tipo: "canal", canal: cd.id, detalhe: `canal ${cd.id}` }];
  assert.equal(R.conferirAutorizacao(comDoc(evA), d3, exp, { ler: lerDir, passkey: PASSKEY }), null);
  // H1b do D5: documento fabricado pelo próprio autor do commit, com sha256 calculado por ele
  const doc = JSON.parse(lerDir(DOC)); doc.chave_id = "d3c2"; const txt = Buffer.from(JSON.stringify(doc));
  const lerForjado = (rel) => rel === "f.json" ? txt : lerDir(rel), sha = crypto.createHash("sha256").update(txt).digest("hex");
  assert.match(R.conferirAutorizacao(comDoc(evA, { documento: "f.json", documento_sha256: sha }), d3, exp, { ler: lerForjado, passkey: PASSKEY }), /assinatura válida da passkey/);
  assert.match(R.conferirAutorizacao(comDoc(evA), d3, exp, { ler: lerDir, passkey: passkeyDeTeste().chave }), /passkey/);
  // o sha256 fixado no evento escolhe QUAL documento autoriza: documento autêntico com sha256 diferente do declarado é recusado
  assert.match(R.conferirAutorizacao(comDoc(evA, { documento_sha256: "0".repeat(64) }), d3, exp, { ler: lerDir, passkey: PASSKEY }), /sha256 do documento D3-CHAVE\/1 não confere/);
  const outra = d3.identidades.find((d) => d.autoridade !== "d3-chave-1"), mcanal = d3.canais.find((c) => c.modo !== "direto_ed25519");
  assert.match(R.conferirAutorizacao(comDoc(evA), d3, [{ tipo: "identidade", identidade: outra.nome, detalhe: "outra" }], { ler: lerDir, passkey: PASSKEY }), /só autoriza identidade d3-chave-1/);
  assert.match(R.conferirAutorizacao(comDoc(evA), d3, [{ tipo: "canal", canal: mcanal.id, detalhe: "mcanal" }], { ler: lerDir, passkey: PASSKEY }), /só autoriza o canal direto/);
  assert.match(R.conferirAutorizacao(comDoc(evA), d3, [{ tipo: "ativacao", detalhe: "ativação" }], { ler: lerDir, passkey: PASSKEY }), /não autoriza/);
});

// ---------- C-5: isolamento ----------
test("E4-14 (C-5, S6) canal_ramos claude/ é exclusivo do agente", () => {
  const a = ag("desenvolvedor-3"); a.alcance.find((x) => x.uso === "canal").canal_ramos.push("claude/d1-rotina-*"); recusa(a, "ramo de canal claude/ deve ser exclusivo");
});
test("E4-15 (C-5, S7) nenhum ramo é de dois agentes (entrega/ord-* do D1 no D7 é recusado)", () => {
  const d7 = ag("desenvolvedor-7"); d7.alcance[0].escrita_ramos.push("entrega/ord-*");
  assert.ok(R.validarConjunto(agentes.map((a) => (a.id === "desenvolvedor-7" ? d7 : a))).some((m) => m.startsWith("exclusividade: dev1-claude e desenvolvedor-7")));
});
test("E4-16 (C-5, S10/S11) auditor não grava onde o executor trabalha, e vice-versa", () => {
  const d3 = ag("desenvolvedor-3"); d3.alcance.push({ repositorio: "rf-sistemas/solutions-estudio", uso: "trabalho", canal_id: null, leitura: true, escrita_ramos: ["claude/d3-*"], canal_ramos: [], prova: { ref: "x", em: T } });
  recusa(d3, "auditor não grava em repositório de execucao");
  const d1 = ag("dev1-claude"); d1.alcance.push({ repositorio: "rf-sistemas/solutions-tests", uso: "trabalho", canal_id: null, leitura: true, escrita_ramos: ["claude/d1-*"], canal_ramos: [], prova: { ref: "x", em: T }, identidades: ["dev1-claude"] });
  d1.alcance_negado = [];
  recusa(d1, "executor não grava em repositório de auditoria");
});
test("E4-17 (C-5) alcance real declarado: D1 no solutions-tests e D3 em claude/project-thread-* como irregulares (fora dos geradores); D7 com a leitura dos privados", () => {
  const d1 = ag("dev1-claude"), d3 = ag("desenvolvedor-3"), d7 = ag("desenvolvedor-7");
  assert.deepEqual(d1.alcance_irregular.map((x) => [x.repositorio, x.identidades]), [["rf-sistemas/solutions-tests", ["dev1-claude"]]]);
  assert.ok(d3.alcance_irregular.some((x) => x.ramos.includes("claude/project-thread-*")));
  assert.deepEqual(d7.alcance.map((x) => x.repositorio).sort(), ["rf-sistemas/ia-propria-solutions", "rf-sistemas/maestro-canal", "rf-sistemas/solutions-estudio", "rf-sistemas/solutions-tests"]);
  assert.ok(!R.gerarAlcance(agentes)["dev1-claude"].alcanca.includes("rf-sistemas/solutions-tests"));
  const x = ag("dev1-claude"); delete x.alcance_irregular[0].tratamento; recusa(x, "tratamento obrigatório");
  assert.ok(escopo.irregularidade_global.fato.includes("RFLOGISTICA"));
});

// ---------- C-6: chaves só de commit ----------
test("E4-18 (C-6) allowed_signers só com finalidade commit; chave de commit não serve canal nem é D3-CHAVE/1", () => {
  assert.equal(R.gerarAllowedSigners(agentes), "");
  const a = ag("dev1-claude"), pem = crypto.generateKeyPairSync("ed25519").publicKey.export({ type: "spki", format: "pem" });
  a.identidades.push({ nome: "d1-commit", estado: "ativa", finalidade: "commit", assinatura_ed25519: pem, cifra_x25519: null, impressao: R.impressao(pem, null), criada_em: T, valida_ate: null, encerrada_em: null, motivo: null, fonte: "t" });
  assert.deepEqual(erros(a), []);
  assert.deepEqual(R.gerarAllowedSigners([a]).trim().split(" ")[0], "d1.d1-commit@maestro");
  const b = copia(a); b.canais[0].identidade = "d1-commit"; recusa(b, "canal não usa chave de commit");
  const c = ag("desenvolvedor-3"); c.identidades.find((d) => d.nome === "d3c1").finalidade = "commit"; recusa(c, "a D3-CHAVE/1 nunca assina commit");
  c.situacao = "ativo"; assert.equal(R.gerarAllowedSigners([c]), "", "mesmo sem o validador, o gerador não emite chave D3-CHAVE/1");
});

// ---------- C-7: M1 e declarado × observado ----------
test("E4-19 (C-7) política declarada × observada: diferença sem divergência registrada é recusada; divergência que não existe mais também", () => {
  // entrega 5: a D-1 foi encerrada; o caso recusado é o estado anterior (observado max_janela 2 / bloqueado false) sem divergência
  const a = ag("desenvolvedor-3"); Object.assign(a.observado_hml.politica, { max_janela: 2, bloqueado: false }); a.divergencias = []; recusa(a, "politica declarado difere do observado");
  const a2 = ag("desenvolvedor-3"); a2.divergencias = [{ campo: "politica", ref: "D-1", desde: T, decisao: "t" }]; recusa(a2, "encerre a divergência");
  const b = ag("dev1-claude"); b.divergencias = [{ campo: "politica", ref: "t", desde: T, decisao: "t" }]; recusa(b, "encerre a divergência");
  const c = ag("desenvolvedor-5"); c.presenca_hml.politica = { valor: "presente", fonte: "t", conferido_em: T }; recusa(c, "contradiz observado_hml");
  assert.equal(R.gerarPolitica(agentes)["desenvolvedor-3"].bloqueado, true, "o gerador usa só o DECLARADO");
});
test("E4-20 (C-7) M1: fonte obrigatória ausente ou leitura do HML velha dá código 2; com as fontes, lista irregulares e divergências registradas", () => {
  // P-3: a rodada não pode ser anterior aos commits; a leitura do HML é copiada com lido_em relativo a agora
  const AG = new Date().toISOString().replace(/\.\d{3}Z$/, "Z"), menos = (h) => new Date(Date.now() - h * 3600e3).toISOString().replace(/\.\d{3}Z$/, "Z");
  const hmlCom = (lido, mexe = () => {}) => { const h = JSON.parse(fs.readFileSync(HML2, "utf8")); h.lido_em = lido; mexe(h); const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "h-")), "h.json"); fs.writeFileSync(f, JSON.stringify(h)); return f; };
  const sem = rodada({ estudio: RAIZ, fontesObrigatorias: ["estudio", "hml"], agora: AG }, DIR);
  assert.deepEqual(sem.fontes.faltam, ["hml"]); assert.equal(sem.codigo, 2);
  const velha = rodada({ estudio: RAIZ, hml: hmlCom(menos(30)), hmlMaxIdadeH: 26, fontesObrigatorias: ["hml"], agora: AG }, DIR);
  assert.deepEqual(velha.fontes.faltam, ["hml"]);
  const ok = rodada({ estudio: RAIZ, hml: hmlCom(menos(1)), hmlMaxIdadeH: 26, fontesObrigatorias: ["estudio", "hml"], agora: AG }, DIR);
  assert.deepEqual(ok.fontes.faltam, []); assert.ok(ok.irregulares.length >= 4); assert.ok(!ok.divergencias_registradas.some((d) => d.item === "desenvolvedor-3.politica"), "D-1 encerrada (P-5)");
  assert.match(ok.aviso, /60 dias/); assert.equal(ok.codigo, 2, "só fontes opcionais indisponíveis (maestro-canal, roteamento): código 2, saída 0 sem --exigir-fontes");
  const f = hmlCom(menos(1), (h) => h.agentes.push({ id: "agente-novo", emissor: "x", modo: "manual", ativo: true, tem_endpoint: false }));
  const div = rodada({ estudio: RAIZ, hml: f, fontesObrigatorias: ["estudio", "hml"], agora: AG }, DIR);
  assert.equal(div.registro.ok, true); assert.deepEqual(div.comparacao.divergencias, ["hml.agentes.agente-novo"]); assert.equal(div.codigo, 1);
});
test("E4-21 (C-7) workflow da M1: só a main, âncora e roteamento por SHA, fontes obrigatórias, HML com idade máxima", () => {
  const y = fs.readFileSync(path.join(DIR, "m1/registro-m1.yml"), "utf8");
  assert.ok(!/ref:\s*claude\//.test(y), "não roda do ramo do D7"); assert.match(y, /github\.ref == 'refs\/heads\/main'/);
  assert.match(y, /ROTEAMENTO_SHA: "[0-9a-f]{40}"/); assert.ok(!/claude\/d1-mcp-janela-roteamento/.test(y));
  assert.match(y, /--fontes-obrigatorias estudio,roteamento,hml/); assert.match(y, /--hml-max-idade-h 26/); assert.ok(!/~1/.test(y));
  const anc = (() => { try { return JSON.parse(fs.readFileSync(path.join(DIR, "ANCORA.json"), "utf8")).commit; } catch { return null; } })();
  if (anc) assert.ok(y.includes(`ANCORA: "${anc}"`), "a âncora do workflow é a do ANCORA.json");
});

// ---------- C-8: G1 ----------
test("E4-22 (C-8) G1 sem revisão por CODEOWNERS e sem bypass; PR + verificação obrigatória do validador", () => {
  const g = JSON.parse(fs.readFileSync(path.join(DIR, "isolamento/g1-solutions-estudio-main.json"), "utf8"));
  const pr = g.rules.find((r) => r.type === "pull_request").parameters;
  assert.equal(pr.required_approving_review_count, 0); assert.equal(pr.require_code_owner_review, false); assert.deepEqual(g.bypass_actors, []);
  assert.deepEqual(g.rules.find((r) => r.type === "required_status_checks").parameters.required_status_checks.map((x) => x.context), ["registro-validar"]);
  assert.ok(fs.readFileSync(path.join(DIR, "isolamento/registro-validar.yml"), "utf8").includes("registro-validar:"));
  assert.ok(!fs.readFileSync(path.join(DIR, "ISOLAMENTO-GITHUB.md"), "utf8").includes("exigir PR com revisão do Renato (CODEOWNERS)"));
});
