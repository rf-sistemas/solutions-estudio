// Mutações da v1.5: cada uma desfaz UMA mudança (compatibilidade v5.5, N-1, N-2, respondida pela caixa, contagem v0.2); algum teste tem de cair.
// Cada mutação roda num banco novo (ji14 + SQL mutado) do laboratório D4 v5.5. Uso: node v15/testes/mutacoes.mjs
import fs from "node:fs"; import { spawnSync, execSync } from "node:child_process"; import path from "node:path"; import { fileURLToPath } from "node:url";
const V15 = path.join(path.dirname(fileURLToPath(import.meta.url)), ".."), RAIZ = path.join(V15, "..");
const IM = path.join(V15, "funcao/imagens.mjs"), SQL = path.join(V15, "joana_integral_v1_5_d4v55.sql");
const PSQL = "psql -X -q -h /tmp/ji-d455 -p 55831 -U postgres";
const M = [
  ["M15-1 N-1 no banco: ciência vale para imagens de antes dela", SQL, "select min(c.em) into desde", "select min(c.em) - interval '100 years' into desde"],
  ["M15-2 N-2 desligado: anúncio de imagem nova recebe a anterior", IM, "const nova = !imgs.length && pedeImagemNova(r.texto);", "const nova = false;"],
  ["M15-3 N-2 detector sem 'segue/vai'", IM, "/\\b(segue|seguem|vai|vao)\\s+", "/\\b(xsegue|xseguem)\\s+"],
  ["M15-4 continuidade sem o aviso de que não é nova", IM, " Não as trate como imagem nova.", ""],
  ["M15-5 ignora anexos_mensagens do D4 v5.5", SQL, "if to_regclass('estudio_joana.anexos_mensagens') is not null then\n    return query", "if false then\n    return query"],
  ["M15-6 respondida sem a caixa do D4 v5.5", SQL, "if caixa then execute", "if false then execute"],
  ["M15-7 v0.2 conta anexos só pela 1ª mensagem", SQL, "novo constant text := '(select count(*) from joana_memoria._anexos_da_mensagem(ev.protocolo, ev.seq))';", "novo constant text := '(select count(*) from estudio_joana.anexos x where x.protocolo = ev.protocolo and x.seq_evento = ev.seq)';"],
  ["M15-8 N-1 na função: anteriores de antes da ciência entram na fila", IM, "ant.filter((a) => img(a) && !a.antes_da_ciencia)", "ant.filter((a) => img(a))"],
];
const orig = Object.fromEntries([IM, SQL].map((f) => [f, fs.readFileSync(f, "utf8")]));
let pegas = 0;
try {
  for (const [nome, arq, de, para] of M) {
    if (!orig[arq].includes(de)) { console.log(`${nome}: TRECHO NÃO ENCONTRADO`); continue; }
    fs.writeFileSync(arq, orig[arq].replace(de, para));
    execSync(`${PSQL} -c "drop database if exists jim" -c "create database jim template ji14" && ${PSQL} -d jim -v ON_ERROR_STOP=1 -f ${SQL}`, { stdio: "ignore" });
    let n = 0;
    for (const t of ["v15/testes/v15.test.mjs", "v15/testes/cenarios-v15.test.mjs"]) {
      const r = spawnSync("node", ["--test", "--test-timeout=60000", t], { cwd: RAIZ, encoding: "utf8", timeout: 300000, env: { ...process.env, ALVO: "v55", JIDB: "jim" } });
      n += (r.stdout.match(/^not ok \d+ - .*/gm) || []).length;
    }
    pegas += n > 0; console.log(`${n ? "pega " : "VIVA "} ${nome}${n ? " ← " + n + " teste(s)" : ""}`);
    fs.writeFileSync(arq, orig[arq]);
  }
} finally { for (const [a, t] of Object.entries(orig)) fs.writeFileSync(a, t); execSync(`${PSQL} -c "drop database if exists jim"`, { stdio: "ignore" }); }
console.log(`# mutações pegas: ${pegas}/${M.length}`); process.exit(pegas === M.length ? 0 : 1);
