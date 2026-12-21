// Mutações da v1.2 (imagens): cada uma quebra UMA proteção; algum teste tem de cair. Uso: node v12/testes/mutacoes.mjs
import fs from "node:fs"; import { spawnSync } from "node:child_process"; import path from "node:path"; import { fileURLToPath } from "node:url";
const V12 = path.join(path.dirname(fileURLToPath(import.meta.url)), ".."), RAIZ = path.join(V12, "..");
const SQL = path.join(V12, "joana_integral_v1_2_imagens.sql"), IM = path.join(V12, "funcao/imagens.mjs");
const SO = process.env.SO ? new RegExp(process.env.SO) : null;
const M0 = [
  ["MI-1 imagem sai sem a ciência do Renato", SQL, "ciente := exists (", "ciente := true or exists ("],
  ["MI-2 imagens de outra mensagem do pedido entram", SQL, "where a.protocolo = pd.protocolo and a.seq_evento = sq", "where a.protocolo = pd.protocolo"],
  ["MI-3 caminho sem o solicitante do pedido", SQL, "pd.projeto || '/' || pd.solicitante || '/' || a.sha256", "pd.projeto || '/' || a.sha256"],
  ["MI-4 aceita mensagem que não é do solicitante", SQL, "ev.autor <> 'solicitante' or ", ""],
  ["MI-5 bytes sem conferir o SHA-256", IM, "if (hex(await crypto.subtle.digest(\"SHA-256\", bytes)) !== a.sha256)", "if (false)"],
  ["MI-6 sem limite de imagens por mensagem", IM, "const escolhidas = imgs.slice(0, r.max);", "const escolhidas = imgs;"],
  ["MI-7 sem espera pelo arquivo que está subindo", IM, "for (let t = 0; t < 3 && !bytes; t++) {", "for (let t = 0; t < 1 && !bytes; t++) {"],
  ["MI-8 notas não chegam ao modelo (Joana pode adivinhar)", IM, "+ (carga.notas.length ? \"\\n\\n[Notas do sistema sobre os anexos]\\n- \" + carga.notas.join(\"\\n- \") : \"\")", ""],
  ["MI-9 imagens vão na mensagem errada (a primeira do histórico)", IM, "it.role === \"user\" && it.content.includes(m)", "it.role === \"user\" && it === p.input.find((x) => x.role === \"user\")"],
  ["MI-10 sem as regras de leitura de marcações", IM, "instructions: p.instructions + \"\\n\\n\" + REGRAS,", "instructions: p.instructions,"],
];
const M = SO ? M0.filter((m) => SO.test(m[0])) : M0;
const orig = Object.fromEntries([SQL, IM].map((f) => [f, fs.readFileSync(f, "utf8")]));
let pegas = 0;
try {
  for (const [nome, arq, de, para] of M) {
    if (!orig[arq].includes(de)) { console.log(`${nome}: TRECHO NÃO ENCONTRADO`); continue; }
    fs.writeFileSync(arq, orig[arq].replace(de, para));
    const r = spawnSync("node", ["--test", "--test-timeout=60000", "v12/testes/v12.test.mjs"], { cwd: RAIZ, encoding: "utf8", timeout: 240000 });
    const falhou = r.status !== 0; pegas += falhou;
    console.log(`${falhou ? "pega " : "VIVA "} ${nome}${falhou ? " ← " + ((r.stdout.match(/^not ok \d+ - ([A-Z]+-\d+)/gm) || []).map((x) => x.replace(/^not ok \d+ - /, "")).join(", ")) : ""}`);
    fs.writeFileSync(arq, orig[arq]);
  }
} finally { for (const [a, t] of Object.entries(orig)) fs.writeFileSync(a, t); }
console.log(`# mutações pegas: ${pegas}/${M.length}`); process.exit(pegas === M.length ? 0 : 1);
