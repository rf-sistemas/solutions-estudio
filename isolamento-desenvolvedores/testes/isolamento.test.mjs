// Testes do pacote de isolamento (DEV102, D7). node --test isolamento-desenvolvedores/testes/
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { agenteDoRamo, agenteDoAutor, impressaoAssinatura } from "../inventario/inventario.mjs";
import { divergencias, declarado } from "../inventario/divergencias.mjs";
import { gerar, conferir } from "../modelos/novo-desenvolvedor.mjs";
import { carregarLab, decidir } from "../laboratorio/porta.mjs";
import { cenarios } from "../laboratorio/laboratorio.mjs";

const AQUI = path.dirname(fileURLToPath(import.meta.url)), PKG = path.join(AQUI, ".."), REG = path.join(PKG, "../registro-agentes"), RAIZ = path.join(PKG, "..");
const temGit = spawnSync("git", ["-C", RAIZ, "cat-file", "-e", "2709aca^{commit}"]).status === 0;

// ---------- item 1: inventário ----------
test("I-01 atribuição por ramo e por autor; nome genérico da conta não vira desenvolvedor", () => {
  assert.equal(agenteDoRamo("entrega/ord-20261216-abc"), "D1"); assert.equal(agenteDoRamo("ponte-agentes"), "D1");
  assert.equal(agenteDoRamo("claude/project-thread-ma7f7m"), "D3"); assert.equal(agenteDoRamo("claude/d5-validacao-m1"), "D5");
  assert.equal(agenteDoRamo("claude/determined-cray-x"), null); assert.equal(agenteDoRamo("claude/d10-x"), null);
  assert.equal(agenteDoAutor("ponte-agentes[bot]"), "D1"); assert.equal(agenteDoAutor("Desenvolvedor-2"), "D2"); assert.equal(agenteDoAutor("D3 (Claude)"), "D3");
  // entrega 5 (P-4): equipe D1 a D8; o D6 existe (aprovação visual)
  assert.equal(agenteDoRamo("claude/d4-autonomia-maestro"), "D4"); assert.equal(agenteDoRamo("claude/d6-aprovacao-visual"), "D6"); assert.equal(agenteDoRamo("claude/d8-estudio-integral"), "D8");
  assert.equal(agenteDoAutor("Claude (D6)"), "D6"); assert.equal(agenteDoAutor("D4 (Claude)"), "D4"); assert.equal(agenteDoAutor("D8"), "D8");
  assert.equal(agenteDoAutor("Claude"), "conta_comum"); assert.equal(agenteDoAutor("RFLOGISTICA"), "conta_comum"); assert.equal(agenteDoAutor("fulano"), "desconhecido");
});
test("I-02 impressão da chave que assinou commits reais (2709aca e da249c4), no formato do ssh-keygen", { skip: !temGit && "2709aca fora deste clone" }, () => {
  const imp = (c) => impressaoAssinatura(execFileSync("git", ["-C", RAIZ, "cat-file", "commit", c], { encoding: "utf8" }));
  assert.match(imp("2709aca"), /^SHA256:[A-Za-z0-9+/]{43}$/); assert.equal(imp("2709aca"), imp("da249c4"));
  assert.equal(impressaoAssinatura("tree x\nauthor a\n\nmsg"), null);
});
// o inventário real tem dados de repositórios privados e fica FORA do repositório público (pacote privado do projeto);
// para conferir, aponte ISO_INVENTARIO para o arquivo
const INV = process.env.ISO_INVENTARIO || path.join(PKG, "evidencias/inventario.json");
test("I-03 o inventário cobre os 8 desenvolvedores (D1 a D8) e os 4 repositórios, com a leitura do GitHub e leitura completa dos ramos", { skip: !fs.existsSync(INV) && "inventário privado: defina ISO_INVENTARIO" }, () => {
  const inv = JSON.parse(fs.readFileSync(INV, "utf8"));
  assert.deepEqual(Object.keys(inv.alcance_comprovado), ["D1", "D2", "D3", "D4", "D5", "D6", "D7", "D8"]);
  assert.equal(inv.leitura_completa, true, "todos os ramos do remoto estão no clone (lição do refspec só da main)");
  assert.equal(inv.repositorios.length, 4); assert.ok(inv.repositorios.every((r) => r.github && r.github.permissions));
  assert.ok(!JSON.stringify(inv).includes("/home/"), "sem caminho local");
});

// ---------- item 2: divergências ----------
const invFicticio = () => ({ lido_em: "2026-12-20T15:00:00Z",
  alcance_efetivo: { D1: { conta_github: "conta", por_repositorio: { "rf-sistemas/solutions-tests": { admin: true }, "rf-sistemas/solutions-estudio": { admin: false } } } },
  alcance_comprovado: Object.fromEntries(["D1", "D2", "D3", "D4", "D5", "D6", "D7", "D8"].map((d) => [d, { ramos_com_escrita: [], autoria_declarada_em: [] }])),
  repositorios: [
    { repositorio: "rf-sistemas/solutions-tests", ramo_padrao: "main", github: { visibilidade: "private", rulesets: [{ nome: "r" }] }, chaves_de_assinatura: { "SHA256:k": { D3: 1, D5: 1 } },
      ramos: [
        { ramo: "claude/d3-rotina-1", commits_proprios: 1, agente_pelo_ramo: "D3", agentes_pelos_autores: ["D3"] },
        { ramo: "claude/project-thread-a", commits_proprios: 1, agente_pelo_ramo: "D3", agentes_pelos_autores: ["conta_comum"] },
        { ramo: "claude/d3-outro", commits_proprios: 2, agente_pelo_ramo: "D3", agentes_pelos_autores: ["D3"] },
        { ramo: "claude/sem-dono", commits_proprios: 1, agente_pelo_ramo: null, agentes_pelos_autores: ["conta_comum"] },
      ] },
    { repositorio: "rf-sistemas/solutions-estudio", ramo_padrao: "main", github: { visibilidade: "public", rulesets: [] }, chaves_de_assinatura: { "SHA256:s": { D7: 1 } }, ramos: [] },
  ] });
test("I-04 divergências: efetivo, chave comum, fora do declarado (novo × já registrado), sem dono, sem cadastro, proteção não comprovada", () => {
  const d = divergencias(invFicticio(), REG), cl = (c) => d.divergencias.filter((x) => x.classe === c);
  assert.equal(cl("efetivo_maior_que_declarado").length, 1); assert.match(cl("efetivo_maior_que_declarado")[0].fato, /1 de 2/);
  assert.equal(cl("assinatura_compartilhada").length, 1); // SHA256:s só tem D7: não é compartilhada
  assert.deepEqual(cl("comprovado_fora_do_declarado").map((x) => x.fato.includes("claude/d3-outro")), [true]);
  assert.ok(cl("comprovado_fora_do_declarado_ja_registrado")[0].fato.includes("claude/project-thread-a"));
  assert.ok(!JSON.stringify(d).includes("claude/d3-rotina-1"), "ramo declarado não é divergência");
  assert.ok(cl("ramo_sem_dono")[0].fato.includes("claude/sem-dono"));
  // entrega 5: D4, D6 e D8 estão cadastrados (propostos); num registro sem eles, a classe volta a aparecer
  assert.deepEqual(cl("sem_cadastro_sem_rastro"), []);
  const sem = fs.mkdtempSync(path.join(os.tmpdir(), "reg-")); fs.mkdirSync(path.join(sem, "agentes"));
  fs.copyFileSync(path.join(REG, "escopo.json"), path.join(sem, "escopo.json"));
  for (const f of fs.readdirSync(path.join(REG, "agentes"))) if (!/desenvolvedor-[468]\.json$/.test(f)) fs.copyFileSync(path.join(REG, "agentes", f), path.join(sem, "agentes", f));
  assert.deepEqual(divergencias(invFicticio(), sem).divergencias.filter((x) => x.classe === "sem_cadastro_sem_rastro").map((x) => x.desenvolvedores[0]), ["D4", "D6", "D8"]);
  assert.equal(cl("protecao_nao_comprovada").length, 1);
});
test("I-05 o declarado vem do registro (D1 por identidade, irregulares; entrega 5: D4, D6 e D8 cadastrados como propostos)", () => {
  const dec = declarado(REG);
  assert.ok(dec.D1.escrita.some((x) => x.padrao === "entrega/ord-*" && x.identidades?.includes("dev1-rotina")));
  assert.ok(dec.D3.irregular.some((x) => x.padrao === "claude/project-thread-*"));
  for (const d of ["D4", "D6", "D8"]) { assert.equal(dec[d].cadastrado, true, d); assert.equal(dec[d].situacao, "proposto", d); assert.equal(dec[d].papel, "executor", d); }
  assert.ok(dec.D4.escrita.some((x) => x.repositorio === "rf-sistemas/ia-propria-solutions" && x.padrao === "claude/d4-*"));
  assert.ok(dec.D6.escrita.some((x) => x.repositorio === "rf-sistemas/solutions-estudio" && x.padrao === "claude/d6-*"));
  assert.ok(dec.D8.irregular.some((x) => x.repositorio === "rf-sistemas/solutions-tests" && x.padrao === "claude/d8-*"), "executor no repositório do auditor = irregular");
});

// ---------- item 4: modelos ----------
test("I-06 (entrega 5: exemplo D9, porque o D8 agora é real) o modelo gera cadastro válido para os quatro papéis, sem mudar a estrutura do registro", () => {
  for (const papel of ["executor", "infraestrutura", "auditor", "revisor"]) {
    const s = gerar({ dev: "D9", papel, em: "2026-12-20T15:50:00Z" });
    assert.deepEqual(conferir(s), [], papel);
    assert.equal(s.cadastro.situacao, "proposto"); assert.equal(s.cadastro.limites.bloqueado, true); assert.equal(s.segregacao.ativa, false);
    assert.ok(s.cadastro.identidades.every((d) => d.estado === "pendente" && !d.assinatura_ed25519), "sem chave");
    assert.ok(!s.segregacao.leitura.includes("rf-sistemas/maestro-canal"), "canal cifrado nunca por padrão");
    assert.ok(!JSON.stringify(s.manifesto).match(/private_key|pem|secret/i), "manifesto sem segredo");
  }
  assert.deepEqual(Object.keys(gerar({ dev: "D9", papel: "revisor" }).segregacao.escrita), ["rf-sistemas/solutions-tests"]);
  assert.deepEqual(Object.keys(gerar({ dev: "D9", papel: "executor" }).segregacao.escrita), ["rf-sistemas/solutions-estudio"]);
  assert.equal(gerar({ dev: "D9", papel: "auditor" }).ruleset, null); assert.ok(gerar({ dev: "D9", papel: "executor" }).ruleset);
});
test("I-07 o modelo recusa: papel a_definir, nome inválido, agente já cadastrado e ramo de outro desenvolvedor", () => {
  assert.throws(() => gerar({ dev: "D9", papel: "a_definir" }), /papel/); assert.throws(() => gerar({ dev: "X8", papel: "executor" }), /D<n>/);
  assert.match(conferir(gerar({ dev: "D5", papel: "revisor" })).join(), /já existe/);
  assert.ok(conferir(gerar({ dev: "D1", papel: "executor" })).some((m) => m.startsWith("exclusividade")), "claude/d1-* já é do D1");
});

// ---------- item 5: laboratório ----------
test("I-08 a carga do laboratório recusa dois desenvolvedores com o mesmo padrão de ramo (R4)", () => {
  const lab = JSON.parse(fs.readFileSync(path.join(PKG, "laboratorio/identidades-lab.json"), "utf8"));
  lab.identidades[3].escrita.execucao.push("claude/d1-*");
  const arq = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "lab-")), "l.json"); fs.writeFileSync(arq, JSON.stringify(lab));
  assert.throws(() => carregarLab(arq), /R4/);
});
test("I-09 a porta sem identidade autenticada recusa tudo (R1)", () => {
  const lab = carregarLab(path.join(PKG, "laboratorio/identidades-lab.json"));
  assert.match(decidir({ lab, repo: "execucao", dir: ".", identidade: null, raiz: "." }, [{ antigo: "0".repeat(40), novo: "a".repeat(40), ref: "refs/heads/claude/d1-x" }]).motivos[0], /R1/);
});
test("I-10 laboratório: os 19 cenários executor × auditor × revisor conferem", () => {
  const { raiz, casos } = cenarios();
  try {
    for (const c of casos) assert.ok(c.confere, `${c.n} ${c.desc}: esperado ${c.esperado}, obtido ${c.obtido} (${c.motivo})`);
    assert.equal(casos.length, 19);
    const m = Object.fromEntries(casos.map((c) => [c.n, c.motivo]));
    assert.match(m.L02, /^R2/); assert.match(m.L04, /^R2/); assert.match(m.L05, /^R2/); assert.match(m.L06, /^R3/); assert.match(m.L07, /^R3/);
    assert.match(m.L08, /^R6/); assert.match(m.L09, /^R5/); assert.match(m.L10, /^R5/); assert.match(m.L11, /^R1/); assert.match(m.L12, /^R1/);
    assert.match(m.L14, /sem aprovação/); assert.match(m.L18, /autoaprovação/);
  } finally { fs.rmSync(raiz, { recursive: true, force: true }); }
});

// ---------- entrega 5 (P-4): equipe D1 a D8 e completude da leitura ----------
import { DESENVOLVEDORES, EQUIPE, completude } from "../inventario/inventario.mjs";
test("I-11 (P-4) a equipe do escopo tem D1 a D8 e cada um tem cadastro com o mesmo agente e papel", () => {
  assert.deepEqual(DESENVOLVEDORES, ["D1", "D2", "D3", "D4", "D5", "D6", "D7", "D8"]);
  const dec = declarado(REG);
  for (const d of DESENVOLVEDORES) { assert.equal(dec[d].cadastrado, true, d); assert.equal(dec[d].id, EQUIPE[d].agente, d); assert.equal(dec[d].papel, EQUIPE[d].papel, d); }
  assert.match(EQUIPE.D6.funcao, /aprovação visual/);
});
test("I-12 completude: clone com refspec só da main é apontado; com refs/heads/* e todos os ramos do remoto, completa", { skip: spawnSync("git", ["--version"]).status !== 0 && "sem git" }, () => {
  // só precisa do binário do git (repositórios descartáveis), não do clone: roda também na cópia da contraprova
  const t = fs.mkdtempSync(path.join(os.tmpdir(), "cmp-")), g = (d, ...a) => execFileSync("git", ["-C", d, ...a], { encoding: "utf8", env: { ...process.env, GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@t", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@t" } });
  const rem = path.join(t, "rem"); fs.mkdirSync(rem); g(rem, "init", "-q", "-b", "main"); g(rem, "commit", "-q", "--allow-empty", "-m", "a");
  const parcial = path.join(t, "parcial"); g(t, "clone", "-q", "--single-branch", "-b", "main", rem, parcial);
  g(rem, "branch", "claude/d8-novo"); // ramo criado DEPOIS do clone (o caso do D4 e do D8)
  g(parcial, "fetch", "-q");
  const p = completude(parcial); assert.equal(p.refspec_todos_os_ramos, false); assert.deepEqual(p.faltam, ["claude/d8-novo"]); assert.equal(p.completa, false);
  g(parcial, "fetch", "-q", "origin", "+refs/heads/*:refs/remotes/origin/*");
  const c = completude(parcial); assert.deepEqual(c.faltam, []); assert.equal(c.completa, true);
  fs.rmSync(t, { recursive: true, force: true });
});

// ---------- entrega 5, itens 5 e 6: pessoa × projeto ----------
import { cenarios as cenariosProjetos } from "../laboratorio/laboratorio-projetos.mjs";
import { laboratorio as labPg, binPg } from "../pessoa-projeto/laboratorio-pg.mjs";
test("I-13 laboratório git pessoa × projeto: Ana (agenda) e Bruno (estoque) sem leitura nem escrita cruzada; 13 cenários", () => {
  const { raiz, casos } = cenariosProjetos();
  try {
    for (const c of casos) assert.ok(c.confere, `${c.n} ${c.desc}: esperado ${c.esperado}, obtido ${c.obtido} (${c.motivo})`);
    assert.equal(casos.length, 13);
    const m = Object.fromEntries(casos.map((c) => [c.n, c.motivo]));
    assert.match(m.LP03, /^R7/); assert.match(m.LP04, /^R7/); assert.match(m.LP13, /^R7/); assert.match(m.LP07, /^R3/); assert.match(m.LP09, /^R1/);
  } finally { fs.rmSync(raiz, { recursive: true, force: true }); }
});
test("I-14 laboratório PG16 pessoa × projeto: 31 cenários de RLS conferem e as 19 mutações do SQL são pegas", { skip: !binPg() && "PostgreSQL 16 ausente" }, () => {
  const { casos, mutacoes } = labPg();
  for (const c of casos) assert.ok(c.confere, `${c.n} ${c.desc}: esperado ${c.esperado}, obtido ${c.obtido}`);
  assert.equal(casos.length, 31); assert.equal(mutacoes.length, 19);
  for (const m of mutacoes) assert.ok(m.morta, `${m.n} ${m.desc} sobreviveu`);
});
