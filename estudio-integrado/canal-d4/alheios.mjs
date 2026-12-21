// Componentes de OUTROS desenvolvedores que o canal da Joana usa (Demanda nº 20 · integração do canal da Joana · D8).
// Nada é copiado para o repositório nem alterado: cada arquivo é lido do commit do dono (git show), conferido pelo blob e escrito
// num diretório de trabalho (fora do controle de versão). Os .ts do D4 só perdem as anotações de tipo (node:module
// stripTypeScriptTypes, que troca cada anotação por espaços: as linhas e o código continuam os mesmos) para rodar no navegador.
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { stripTypeScriptTypes } from "node:module";

export const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
export const D4 = {
  dono: "D4 (canal da Joana v4: contrato estudio.joana/2 2.2.0 + banco estudio_joana/4)", commit: process.env.D8_D4_MODULOS || "9835cf8",   // D8_D4_MODULOS: ensaio de compatibilidade com outra versão do D4 (ex.: v5.1 fe1f0a3) ramo: "claude/d4-joana-estudio-maestro",
  arquivos: ["joana-estudio-d4/adaptador/canal-joana-d4.mjs", "joana-estudio-d4/nucleo/cliente-estudio.mjs",
    "joana-estudio-d4/rota/estudio-joana.ts", "joana-estudio-d4/mcp/joana-estudio.ts",
    // v4 (B-1): a rota exige a conferência da passkey do cadastro; ela usa a guarda do Motor (só a chave) e o núcleo da custódia
    "joana-estudio-d4/rota/conferir-cadastro.ts", "joana-estudio-d4/motor/guarda-motor.ts", "custodia/ordens-core.mjs",
    // v5 (C-2): a rota importa rota/aprovacoes.ts — só existe a partir do 4040970
    ...(process.env.D8_D4_MODULOS && process.env.D8_D4_MODULOS !== "9835cf8" ? ["joana-estudio-d4/rota/aprovacoes.ts"] : [])],
};
export const D6 = {
  dono: "D6 (integridade de imagens, áudios e anexos · sol.anexos-d6/1)", commit: "a5df514", ramo: "claude/d6-integridade-anexos",
  arquivos: ["aprovacao-visual/anexos/integridade-anexos.js"],
};
const sha = (b) => createHash("sha256").update(b).digest("hex");
const git = (...a) => execFileSync("git", ["-C", RAIZ, ...a]);

/** lê um arquivo do commit do dono e confere que é exatamente o blob registrado */
export function lerDoDono(commit, rel) {
  const conteudo = git("show", `${commit}:${rel}`);
  const blob = git("rev-parse", `${commit}:${rel}`).toString().trim();
  const confere = execFileSync("git", ["-C", RAIZ, "hash-object", "--stdin"], { input: conteudo }).toString().trim();
  if (blob !== confere) throw new Error(`conteúdo diferente do commit ${commit}: ${rel}`);
  return { conteudo, blob };
}

/** .ts → .mjs só sem os tipos; o import "../x.ts" vira "../x.mjs" (único ajuste de texto, registrado na procedência) */
export function paraNavegador(rel, conteudo) {
  if (!rel.endsWith(".ts")) return { rel, conteudo };
  const js = stripTypeScriptTypes(conteudo.toString(), { mode: "strip" }).replace(/(from\s+"[^"]+)\.ts"/g, '$1.mjs"');
  return { rel: rel.replace(/\.ts$/, ".mjs"), conteudo: Buffer.from(js) };
}

/** escreve os arquivos do D4 e do D6 em `destino` (mesmos caminhos do repositório) e devolve a procedência */
export function extrair(destino) {
  const proc = [];
  for (const C of [D4, D6]) for (const rel of C.arquivos) {
    const { conteudo, blob } = lerDoDono(C.commit, rel);
    const n = paraNavegador(rel, conteudo);
    const para = join(destino, n.rel); mkdirSync(dirname(para), { recursive: true }); writeFileSync(para, n.conteudo);
    proc.push({ caminho: n.rel, origem: `${C.dono} @ ${C.commit} (blob ${blob})`, sha256_original: sha(conteudo),
      ...(n.rel !== rel ? { transformacao: "tipos TypeScript removidos (node:module stripTypeScriptTypes, modo strip)", sha256: sha(n.conteudo) } : { sha256: sha(conteudo) }) });
  }
  return proc;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const destino = resolve(process.argv[2] || join(RAIZ, "estudio-integrado/canal-d4/.alheios"));
  const p = extrair(destino);
  writeFileSync(join(destino, "PROCEDENCIA.json"), JSON.stringify(p, null, 1) + "\n");
  console.log(`${p.length} arquivos de outros desenvolvedores em ${destino}`);
}
