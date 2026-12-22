// Mutações da v1.1: cada uma quebra UMA proteção; algum teste tem de cair. Restaura os arquivos no fim. Uso: node v11/testes/mutacoes.mjs
import fs from "node:fs"; import { spawnSync } from "node:child_process"; import path from "node:path"; import { fileURLToPath } from "node:url";
const V11 = path.join(path.dirname(fileURLToPath(import.meta.url)), ".."), RAIZ = path.join(V11, "..");
const SQL = path.join(V11, "joana_integral_v1_1_tst.sql"), AT = path.join(V11, "funcao/atender.mjs"), TELA = path.join(V11, "tela/joana-ao-vivo.js");
const SO = process.env.SO ? new RegExp(process.env.SO) : null;
const M0 = [
  ["MV-1 gatilho dispara fora do TST", SQL, " or not _projeto_ligado(new.protocolo)) then return null; end if;", ") then return null; end if;", "v11"],
  ["MV-2 trava sem lease (duas respostas ao mesmo tempo)", SQL, "if c.lease_ate is not null and c.lease_ate > clock_timestamp() then", "if false then", "v11"],
  ["MV-3 trava sem segredo do Vault", SQL, "and decrypted_secret = coalesce(p->>'segredo', '')) then", ") then", "v11"],
  ["MV-4 teto total ignorado", SQL, "if _gasto_total() >= (cfg('teto_total_usd') #>> '{}')::numeric then", "if false then", "v11"],
  ["MV-5 recuperação sem esperar 20 s", SQL, "if coalesce(c.ultima_em, c.em) > clock_timestamp() - make_interval(secs => (cfg('recuperar_apos_s') #>> '{}')::int) or url is null then continue; end if;", "if url is null then continue; end if;", "v11"],
  ["MV-6 v0.2 avisa o ChatGPT mesmo com a API atendendo", SQL, "and not joana_memoria._integral_cuida(ev.protocolo, ev.seq)", "and true", "v11"],
  ["MV-7 desligar reenvia ao ChatGPT o que já foi respondido", SQL, "and (c.concluida_em is not null or joana_memoria._respondida(p_protocolo, p_seq)\n                        or (", "and ((", "v11"],
  ["MV-8 consumo do ensaio não descontado", SQL, "having count(*) > 0 and not exists", "having false and not exists", "v11"],
  ["MV-9 falha não é registrada (sem devolução depois de 3)", AT, 'else await trava("falhar", { motivo: r.motivo });', "", "v11"],
  ["MV-10 cursor fracionário vai para a rota do D4", TELA, "const d = Math.max(0, Math.floor(Number(desde) || 0));", "const d = desde || 0;", "tela"],
  ["MV-11 definitiva só pela leitura de 3 s (sem ler na hora)", TELA, "lerRota(rec.protocolo, Math.floor(Number(rec.seq_origem))).then((j) => c.aoChegar((j && j.eventos) || [])).catch(() => {});", "", "tela"],
  ["MV-12 adaptador abre Realtime fora do TST", TELA, "if (!ativo() || !prot) return () => {};", "if (!prot) return () => {};", "tela"],
];
const M = SO ? M0.filter((m) => SO.test(m[0])) : M0;
const orig = Object.fromEntries([SQL, AT, TELA].map((f) => [f, fs.readFileSync(f, "utf8")]));
let pegas = 0;
try {
  for (const [nome, arq, de, para, suite] of M) {
    if (!orig[arq].includes(de)) { console.log(`${nome}: TRECHO NÃO ENCONTRADO`); continue; }
    fs.writeFileSync(arq, orig[arq].replace(de, para));
    const r = spawnSync("node", ["--test", "--test-timeout=60000", `v11/testes/${suite}.test.mjs`], { cwd: RAIZ, encoding: "utf8", timeout: 240000 });
    const falhou = r.status !== 0; pegas += falhou;
    console.log(`${falhou ? "pega " : "VIVA "} ${nome}${falhou ? " ← " + ((r.stdout.match(/^not ok \d+ - ([A-Z]+-\d+)/gm) || []).map((x) => x.replace(/^not ok \d+ - /, "")).join(", ")) : ""}`);
    fs.writeFileSync(arq, orig[arq]);
  }
} finally { for (const [a, t] of Object.entries(orig)) fs.writeFileSync(a, t); }
console.log(`# mutações pegas: ${pegas}/${M.length}`); process.exit(pegas === M.length ? 0 : 1);
