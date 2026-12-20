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
test("I-03 o inventário cobre os 7 desenvolvedores e os 4 repositórios, com a leitura do GitHub", { skip: !fs.existsSync(INV) && "inventário privado: defina ISO_INVENTARIO" }, () => {
  const inv = JSON.parse(fs.readFileSync(INV, "utf8"));
  assert.deepEqual(Object.keys(inv.alcance_comprovado), ["D1", "D2", "D3", "D4", "D5", "D6", "D7"]);
  assert.equal(inv.repositorios.length, 4); assert.ok(inv.repositorios.every((r) => r.github && r.github.permissions));
  assert.ok(!JSON.stringify(inv).includes("/home/"), "sem caminho local");
});

// ---------- item 2: divergências ----------
const invFicticio = () => ({ lido_em: "2026-12-20T15:00:00Z",
  alcance_efetivo: { D1: { conta_github: "conta", por_repositorio: { "rf-sistemas/solutions-tests": { admin: true }, "rf-sistemas/solutions-estudio": { admin: false } } } },
  alcance_comprovado: Object.fromEntries(["D1", "D2", "D3", "D4", "D5", "D6", "D7"].map((d) => [d, { ramos_com_escrita: [], autoria_declarada_em: [] }])),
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
  assert.deepEqual(cl("sem_cadastro_sem_rastro").map((x) => x.desenvolvedores[0]), ["D4", "D6"]);
  assert.equal(cl("protecao_nao_comprovada").length, 1);
});
test("I-05 o declarado vem do registro da entrega 4 sem alteração (D1 por identidade, irregulares, D4/D6 sem cadastro)", () => {
  const dec = declarado(REG);
  assert.ok(dec.D1.escrita.some((x) => x.padrao === "entrega/ord-*" && x.identidades?.includes("dev1-rotina")));
  assert.ok(dec.D3.irregular.some((x) => x.padrao === "claude/project-thread-*"));
  assert.equal(dec.D4.cadastrado, false); assert.equal(dec.D6.cadastrado, false);
});

// ---------- item 4: modelos ----------
test("I-06 o modelo gera cadastro válido para os quatro papéis, sem mudar a estrutura do registro", () => {
  for (const papel of ["executor", "infraestrutura", "auditor", "revisor"]) {
    const s = gerar({ dev: "D8", papel, em: "2026-12-20T15:50:00Z" });
    assert.deepEqual(conferir(s), [], papel);
    assert.equal(s.cadastro.situacao, "proposto"); assert.equal(s.cadastro.limites.bloqueado, true); assert.equal(s.segregacao.ativa, false);
    assert.ok(s.cadastro.identidades.every((d) => d.estado === "pendente" && !d.assinatura_ed25519), "sem chave");
    assert.ok(!s.segregacao.leitura.includes("rf-sistemas/maestro-canal"), "canal cifrado nunca por padrão");
    assert.ok(!JSON.stringify(s.manifesto).match(/private_key|pem|secret/i), "manifesto sem segredo");
  }
  assert.deepEqual(Object.keys(gerar({ dev: "D8", papel: "revisor" }).segregacao.escrita), ["rf-sistemas/solutions-tests"]);
  assert.deepEqual(Object.keys(gerar({ dev: "D8", papel: "executor" }).segregacao.escrita), ["rf-sistemas/solutions-estudio"]);
  assert.equal(gerar({ dev: "D8", papel: "auditor" }).ruleset, null); assert.ok(gerar({ dev: "D8", papel: "executor" }).ruleset);
});
test("I-07 o modelo recusa: papel a_definir, nome inválido, agente já cadastrado e ramo de outro desenvolvedor", () => {
  assert.throws(() => gerar({ dev: "D8", papel: "a_definir" }), /papel/); assert.throws(() => gerar({ dev: "X8", papel: "executor" }), /D<n>/);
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
