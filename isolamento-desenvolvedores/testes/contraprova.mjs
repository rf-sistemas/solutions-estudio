// Contraprova: cada mutação desliga uma regra; a suíte PRECISA falhar. Controle sem mutação precisa passar.
//   node isolamento-desenvolvedores/testes/contraprova.mjs
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
const PKG = path.join(path.dirname(fileURLToPath(import.meta.url)), ".."), REG = path.join(PKG, "../registro-agentes");
const MUT = [
  ["K01 R1 identidade inativa", "laboratorio/porta.mjs", "if (eu && !eu.ativa)", "if (false)"],
  ["K02 R2 papel × classe", "laboratorio/porta.mjs", "if (!(ESCRITA_POR_PAPEL[eu.papel] || []).includes(cfg.classe))", "if (false)"],
  ["K03 R3 ramo da identidade", "laboratorio/porta.mjs", "if (!(eu.escrita[repo] || []).some((p) => casaRamo(p, ramo)))", "if (false)"],
  ["K04 R4 padrão de dois desenvolvedores", "laboratorio/porta.mjs", "if (erros.length) throw", "if (false) throw"],
  ["K05 R5 apagar", "laboratorio/porta.mjs", "if (ZERO.test(novo)) { motivos.push", "if (false) { motivos.push"],
  ["K06 R5 reescrever", "laboratorio/porta.mjs", 'git(dir, "merge-base", antigo, novo) !== antigo', "false"],
  ["K07 R6 protegido para agentes", "laboratorio/porta.mjs", "if (protegido) { motivos.push", "if (false) { motivos.push"],
  ["K08 R6 só aprovação de revisor", "laboratorio/porta.mjs", "!lab.integracao.exige_aprovacao_de.includes(id.papel)", "false"],
  ["K09 R6 autoaprovação", "laboratorio/porta.mjs", "if (autores.has(quem)) return", "if (false) return"],
  ["K10 diário: primeiro a empurrar", "laboratorio/porta.mjs", ".filter((c) => quemEmpurrou(raiz, repo, c) === null)", ""],
  ["K11 conta comum não é desenvolvedor", "inventario/inventario.mjs", 'return ATRIBUICAO.conta_comum.test(nome) ? "conta_comum" : "desconhecido";', 'return "D1";'],
  ["K12 chave compartilhada", "inventario/divergencias.mjs", "if (Object.keys(por).length > 1)", "if (Object.keys(por).length > 0)"],
  ["K13 já registrada × nova", "inventario/divergencias.mjs", "ja_registrada: irregular,", "ja_registrada: false,"],
  ["K14 ramo declarado não diverge", "inventario/divergencias.mjs", "if (coberto) continue;", ""],
  ["K15 modelo: canal fora da leitura", "modelos/novo-desenvolvedor.mjs", '.filter(([, c]) => c.classe !== "canal")', ""],
  ["K16 modelo: proposto bloqueado", "modelos/novo-desenvolvedor.mjs", "orcamento_brl_24h: 0, bloqueado: true,", "orcamento_brl_24h: 0, bloqueado: false,"],
  ["K17 modelo: confere o conjunto", "modelos/novo-desenvolvedor.mjs", "...R.validarConjunto([...atuais, saida.cadastro])", ""],
  // entrega 5
  ["K18 equipe D1 a D8 vem do escopo", "inventario/inventario.mjs", 'Object.keys(ESCOPO.equipe || {}).filter((k) => /^D\\d+$/.test(k))', '["D1", "D2", "D3", "D4", "D5", "D6", "D7"]'],
  ["K19 completude: ramos do remoto que faltam no clone", "inventario/inventario.mjs", "r.faltam = rem.filter((x) => !locais.has(x)).sort();", "r.faltam = [];"],
  ["K20 R7 leitura só do projeto da identidade", "laboratorio/porta.mjs", 'if (!(eu.leitura || []).includes(repo)) return', 'if (false) return'],
  ["K21 R7 identidade inativa não lê", "laboratorio/porta.mjs", 'if (!eu.ativa) return { ok: false, motivos: [`R1: identidade ${identidade} inativa`] };\n  if (!(eu.leitura', 'if (false) return { ok: false, motivos: [`R1: identidade ${identidade} inativa`] };\n  if (!(eu.leitura'],
];
const SO = process.env.SO ? process.env.SO.split(",") : null, LISTA = SO ? MUT.filter(([n]) => SO.includes(n.split(" ")[0])) : MUT;
let derrubou = 0;
for (const [nome, arq, de, para] of [["K00 controle sem mutação", null, null, null], ...LISTA]) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "iso-")), P = path.join(tmp, "isolamento-desenvolvedores"), Rg = path.join(tmp, "registro-agentes");
  fs.cpSync(PKG, P, { recursive: true }); fs.mkdirSync(Rg);
  for (const f of ["registro-core.mjs", "escopo.json", "agentes"]) fs.cpSync(path.join(REG, f), path.join(Rg, f), { recursive: true });
  // entrega 5: o registro-core importa o núcleo fixado do D3-CHAVE/1
  fs.mkdirSync(path.join(tmp, "custodia/d3-chave/tela"), { recursive: true }); fs.copyFileSync(path.join(PKG, "../custodia/d3-chave/tela/ordens-core.mjs"), path.join(tmp, "custodia/d3-chave/tela/ordens-core.mjs"));
  if (arq) { const orig = fs.readFileSync(path.join(PKG, arq), "utf8"); if (!orig.includes(de)) { console.log(`${nome}: TRECHO NÃO ENCONTRADO`); continue; } fs.writeFileSync(path.join(P, arq), orig.replace(de, para)); }
  const r = spawnSync(process.execPath, ["--test", path.join(P, "testes/isolamento.test.mjs")], { encoding: "utf8" });
  fs.rmSync(tmp, { recursive: true, force: true });
  if (!arq) { console.log(`${nome}: ${r.status === 0 ? "suíte passa na cópia (ok)" : "FALHA SEM MUTAÇÃO — contraprova inválida"}`); if (r.status !== 0) process.exit(1); continue; }
  const ok = r.status !== 0; if (ok) derrubou++;
  console.log(`${nome}: ${ok ? `derruba a suíte (${(r.stdout.match(/^# fail (\d+)/m) || [])[1]} falha(s))` : "NÃO DERRUBA"}`);
}
console.log(`contraprova: ${derrubou}/${LISTA.length} mutações derrubam a suíte${SO ? " (parcial)" : ""}`); process.exit(derrubou === LISTA.length ? 0 : 1);
