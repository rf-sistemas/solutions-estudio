// D8 · integração ponta a ponta (Joana × Estúdio v17 × Maestro). Componentes de OUTROS desenvolvedores usados pela ponte, SEM CÓPIA:
// cada arquivo é lido do commit do dono (git show), conferido pelo blob (git hash-object = rev-parse) e escrito num diretório de
// trabalho fora do controle de versão (.alheios-maestro/). As árvores mantêm os caminhos originais, para os imports relativos do D1
// (../../../autonomia-d4/...) continuarem valendo sem nenhuma edição.
//   D1  Maestro @040253f (claude/d1-maestro-piloto; antes @82592d5): protocolo/maestro/{distribuicao,sugestoes,ciclo} + autonomia-d4 que ele importa
//   D7  Registro de Agentes @da249c4: registro-agentes/ (core, agentes, escopo) — o mesmo commit fixado pelo D1
// Uso: node alheios-maestro.mjs [destino]   (MAESTRO_COMMIT / REGISTRO_COMMIT trocam a versão para um ensaio posterior)
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = dirname(fileURLToPath(import.meta.url));
export const RAIZ = resolve(AQUI, "../../..");
export const DESTINO_PADRAO = resolve(AQUI, "../.alheios-maestro");
export const MAESTRO = { dono: "D1 (Maestro: distribuição, sugestões, ciclo e estado)", commit: process.env.MAESTRO_COMMIT || "040253f", ramo: "claude/d1-maestro-piloto",
  pastas: ["protocolo/maestro/distribuicao", "protocolo/maestro/sugestoes", "protocolo/maestro/ciclo", "autonomia-d4/fila", "autonomia-d4/coordenacao"],
  filtro: (f) => f.endsWith(".mjs") && !f.endsWith(".test.mjs") };
export const REGISTRO = { dono: "D7 (Registro de Agentes)", commit: process.env.REGISTRO_COMMIT || "da249c4", ramo: "claude/d7-registro-agentes",
  pastas: ["registro-agentes"], filtro: (f) => /registro-core\.mjs$|escopo\.json$|\/agentes\/[^/]+\.json$/.test(f) };
const git = (...a) => execFileSync("git", ["-C", RAIZ, ...a], { maxBuffer: 64 << 20 });
const sha256 = (b) => createHash("sha256").update(b).digest("hex");

export function extrair(destino = DESTINO_PADRAO) {
  const procedencia = [];
  for (const c of [MAESTRO, REGISTRO]) {
    const completo = git("rev-parse", c.commit).toString().trim();
    const arquivos = git("ls-tree", "-r", "--name-only", c.commit, "--", ...c.pastas).toString().trim().split("\n").filter(c.filtro);
    for (const rel of arquivos) {
      const conteudo = git("show", `${c.commit}:${rel}`), blob = git("rev-parse", `${c.commit}:${rel}`).toString().trim();
      const confere = execFileSync("git", ["-C", RAIZ, "hash-object", "--stdin"], { input: conteudo }).toString().trim();
      if (confere !== blob) throw new Error(`conteúdo diferente do commit ${c.commit}: ${rel}`);
      const alvo = join(destino, c.commit, rel); mkdirSync(dirname(alvo), { recursive: true }); writeFileSync(alvo, conteudo);
      procedencia.push({ dono: c.dono, commit: completo, arquivo: rel, blob, sha256: sha256(conteudo) });
    }
  }
  writeFileSync(join(destino, "PROCEDENCIA.json"), JSON.stringify(procedencia, null, 1));
  return procedencia;
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const p = extrair(process.argv[2] ? resolve(process.argv[2]) : DESTINO_PADRAO);
  console.log(`${p.length} arquivos de ${MAESTRO.commit} (D1) e ${REGISTRO.commit} (D7) conferidos pelo blob`);
}
