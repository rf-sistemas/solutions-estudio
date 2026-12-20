// Contraprova do validador: cada mutação DESLIGA uma regra de registro-core.mjs numa cópia temporária; a suíte precisa falhar.
// Uso (da raiz do solutions-estudio): node registro-agentes/testes/contraprova.mjs
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { spawnSync } from "node:child_process"; import { fileURLToPath } from "node:url";
const DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), RAIZ = path.resolve(DIR, "..");
const MUT = [
  ["C01 escopo do Estúdio", 'if (!(r in repos)) return E(', 'if (false) return E('],
  ["C02 repositório proibido (executor)", 'if (r in proibidos) return E(', 'if (false) return E('],
  ["C03 prefixo de escrita", 'if (!(escopo.prefixos_de_escrita || []).some', 'if (false && !(escopo.prefixos_de_escrita || []).some'],
  ["C04 ramo protegido", 'if ((cfg.ramos_protegidos || []).some((q) => sobrepoe(p, q)))', 'if (false)'],
  ["C05 ramo claude/ exclusivo", 'if (p.startsWith("claude/") && !p.startsWith', 'if (false && !p.startsWith'],
  ["C06 impressão", 'if (d.impressao !== impressao(d.assinatura_ed25519, d.cifra_x25519))', 'if (false)'],
  ["C07 chave privada", 'if (/PRIVATE/.test(', 'if (false && /PRIVATE/.test('],
  ["C08 faixa dos limites", 'if (!inteiro(L[k]) || L[k] < lo || L[k] > hi)', 'if (false)'],
  ["C09 max_janela ≤ teto", 'if (inteiro(L.max_janela) && inteiro(L.teto_24h) && L.max_janela > L.teto_24h)', 'if (false)'],
  ["C10 prova de alcance", 'if (a.situacao === "ativo" && escreve && !x.prova)', 'if (false)'],
  ["C11 proposto bloqueado", 'if (a.situacao !== "ativo" && L.bloqueado !== true)', 'if (false)'],
  ["C12 auditor sem executar", 'if (a.papel === "auditor" &&', 'if (false &&'],
  ["C13 seq do histórico", 'if (h.seq !== i + 1)', 'if (false)'],
  ["C14 histórico só cresce", 'if (ha.length < hb.length || hb.some(', 'if (false && hb.some('],
  ["C15 mudança exige evento", 'if (cond && !novas.some((h) => acoes.includes(h.acao)))', 'if (false)'],
  ["C16 identidade encerrada não volta", 'if (["substituida", "revogada"].includes(db.estado) && da.estado !== db.estado)', 'if (false)'],
  ["C17 revogado não volta", 'if (b.situacao === "revogado" && a.situacao !== "revogado")', 'if (false)'],
  ["C18 unicidade no conjunto", 'if (por.m.has(k)) e.push(', 'if (false) e.push('],
  ["C19 proposto fora da Central", 'if (a.situacao === "proposto") continue; // proposto não entra', '// mutado'],
  ["C20 campo desconhecido", 'if (!permitidas.includes(k) && !k.startsWith("_"))', 'if (false)'],
];
const orig = fs.readFileSync(path.join(DIR, "registro-core.mjs"), "utf8"); let derrubou = 0;
for (const [nome, de, para] of MUT) {
  if (!orig.includes(de)) { console.log(`${nome}: TRECHO NÃO ENCONTRADO`); continue; }
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "reg-")); fs.cpSync(DIR, path.join(tmp, "registro-agentes"), { recursive: true });
  for (const p of ["supabase/pts_hml_janela2_g1eb1t.sql", "custodia/chaves-ordens.json", "ponte/v2/chaves/dev1-rotina.json"]) { fs.mkdirSync(path.dirname(path.join(tmp, p)), { recursive: true }); fs.copyFileSync(path.join(RAIZ, p), path.join(tmp, p)); }
  fs.writeFileSync(path.join(tmp, "registro-agentes/registro-core.mjs"), orig.replace(de, para));
  const r = spawnSync(process.execPath, ["--test", path.join(tmp, "registro-agentes/testes/registro.test.mjs")], { encoding: "utf8" });
  const falhas = (r.stdout.match(/^# fail (\d+)/m) || [])[1];
  const ok = r.status !== 0; if (ok) derrubou++;
  console.log(`${nome}: ${ok ? `derruba a suíte (${falhas} falha(s))` : "NÃO DERRUBA"}`);
  fs.rmSync(tmp, { recursive: true, force: true });
}
console.log(`contraprova: ${derrubou}/${MUT.length} mutações derrubam a suíte`); process.exit(derrubou === MUT.length ? 0 : 1);
