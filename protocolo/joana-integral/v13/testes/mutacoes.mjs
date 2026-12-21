// Mutações da v1.3: cada uma desfaz UMA correção; algum cenário tem de cair. SQL no alvo v4 (banco refeito a cada rodada);
// núcleo/atender no alvo v54c3c (banco do bin/banco-d454.sh já no ar). Uso: node v13/testes/mutacoes.mjs
import fs from "node:fs"; import { spawnSync } from "node:child_process"; import path from "node:path"; import { fileURLToPath } from "node:url";
const V13 = path.join(path.dirname(fileURLToPath(import.meta.url)), ".."), RAIZ = path.join(V13, "..");
const SQL = path.join(V13, "joana_integral_v1_3_d4.sql"), NUC = path.join(V13, "funcao/nucleo.mjs"), AT = path.join(V13, "funcao/atender.mjs");
const SO = process.env.SO ? new RegExp(process.env.SO) : null;
const M0 = [
  ["MC-1 respondida volta a ser 'qualquer resposta depois' (C-3)", SQL, "and ( r.dados->>'responde_a' = p_seq::text", "and ( true", "v4"],
  ["MC-2 sem a ligação pelo idem da integral (D4 v4 de hoje)", SQL, "or r.fonte = 'responder:' || joana_memoria._idem(p_protocolo, p_seq)", "", "v4"],
  ["MC-3 409 do contexto continua pela regra antiga", SQL, "  if position(velho in d) = 0 then raise exception 'C-3: a condição do contexto não é a conferida; nada aplicado'; end if;\n  execute replace(d, velho, novo);", "  return;", "v4"],
  ["MC-4 sem EXECUTE explícito ao service_role (C-6)", SQL, "execute 'grant execute on function public.joana_integral_trava(text, jsonb), public.joana_integral_recuperar(), public.joana_integral(text, jsonb) to service_role';", "null;", "v4"],
  ["MC-5 núcleo sem responde_a (C-1)", NUC, "const pr = { protocolo: msg.protocolo, idem, texto, responde_a: msg.seq };", "const pr = { protocolo: msg.protocolo, idem, texto };", "v54c3c"],
  ["MC-6 núcleo sem o login técnico (C-1)", NUC, "if (dep.login_mcp) pr.login_mcp = dep.login_mcp;", "", "v54c3c"],
  ["MC-7 'ja_respondida' tratado como resposta gravada", NUC, "if (resp.status === 200 && resp.ja_respondida) {", "if (false) {", "v54c3c"],
  ["MC-8 atender não repassa o login da trava", AT, "login_mcp: res.login_mcp || null,", "login_mcp: null,", "v54c3c"],
];
const M = SO ? M0.filter((m) => SO.test(m[0])) : M0;
const orig = Object.fromEntries([SQL, NUC, AT].map((f) => [f, fs.readFileSync(f, "utf8")]));
let pegas = 0;
try {
  for (const [nome, arq, de, para, alvo] of M) {
    if (!orig[arq].includes(de)) { console.log(`${nome}: TRECHO NÃO ENCONTRADO`); continue; }
    fs.writeFileSync(arq, orig[arq].replace(de, para));
    const r = spawnSync("node", ["--test", "--test-timeout=60000", "v13/testes/cenarios.test.mjs"], { cwd: RAIZ, encoding: "utf8", timeout: 300000, env: { ...process.env, ALVO: alvo } });
    const falhou = r.status !== 0; pegas += falhou;
    console.log(`${falhou ? "pega " : "VIVA "} ${nome} [${alvo}]${falhou ? " ← " + (r.stdout.match(/^not ok \d+ - .*/gm) || []).length + " cenário(s)" : ""}`);
    fs.writeFileSync(arq, orig[arq]);
  }
} finally { for (const [a, t] of Object.entries(orig)) fs.writeFileSync(a, t); }
console.log(`# mutações pegas: ${pegas}/${M.length}`); process.exit(pegas === M.length ? 0 : 1);
