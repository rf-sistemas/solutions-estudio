// Troca um trecho único (DE → POR, por variável de ambiente) no arquivo indicado. Só do mutacoes.sh, sobre cópia.
import fs from "node:fs";
const f = process.argv[2], s = fs.readFileSync(f, "utf8"), { DE, POR } = process.env;
if (s.split(DE).length !== 2) { console.error("âncora não única: " + DE); process.exit(1); }
fs.writeFileSync(f, s.replace(DE, () => POR));
