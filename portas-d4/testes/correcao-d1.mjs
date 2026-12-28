// Correção proposta ao D1 em sql/c1_c3_encaixe_missao.sql (de5fe8c), aplicada só na cópia da bancada: chamar a 1ª etapa sem bloco de exceção.
// Nada se perde: _missao_caminho já confere a restrição do executor (porta 2) antes de criar qualquer coisa.
import fs from "node:fs";
const f = process.argv[2], s = fs.readFileSync(f, "utf8");
const re = /\$b\$begin v_id := joana_memoria\._missao_etapa\(m\.id, 1\);[^\n]*\n[^\n]*exception when check_violation[^\n]*end;\$b\$/g;
if ((s.match(re) || []).length !== 1) throw new Error("PARAR: o trecho do D1 não casou uma vez");
fs.writeFileSync(f, s.replace(re, () => "$b$v_id := joana_memoria._missao_etapa(m.id, 1);$b$"));
