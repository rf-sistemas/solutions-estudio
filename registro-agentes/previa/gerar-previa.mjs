#!/usr/bin/env node
// Prévia visual do Registro de Agentes (bloco operacao, 22/12/2026). Gera UM arquivo HTML estático com os dados do Registro deste ramo.
// Só lê o Registro (e, se informado, o resultado da validação contra as entregas do D1, D2 e D4). Nada é ligado, emitido ou gravado.
// Uso (raiz do solutions-estudio): node registro-agentes/previa/gerar-previa.mjs <saida.html> [validacao.json] [--agora ISO]
import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";
import * as R from "../registro-core.mjs";
import { carregar } from "../registro.mjs";

const DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const [saida, valArq] = process.argv.slice(2).filter((x, i, l) => !x.startsWith("--") && l[i - 1] !== "--agora");
const iAg = process.argv.indexOf("--agora"), agora = iAg > 0 ? process.argv[iAg + 1] : new Date().toISOString();
if (!saida) { console.error("uso: gerar-previa.mjs <saida.html> [validacao.json] [--agora ISO]"); process.exit(2); }
const { escopo, agentes } = carregar(DIR);
const ORD = "ORD-20261222-EXEMPLO1";
const dados = {
  agora, gerado_de: "registro-agentes (ramo claude/d7-registro-evolucao)",
  especialidades: Object.fromEntries(Object.entries(escopo.especialidades).filter(([k]) => !k.startsWith("_"))),
  agentes: R.gerarOperacao(agentes, agora).map((o) => {
    const a = agentes.find((x) => x.id === o.id);
    return { ...o, ramos_compat: (o.ramos?.repositorios_entrega || []).map((r) => R.compatibilidadeRamo(a, r, ORD)), tipos_funcao: o.funcao ? R.TIPOS_DA_FUNCAO[o.funcao] : [] };
  }),
  validacao: valArq ? JSON.parse(fs.readFileSync(valArq, "utf8")) : null,
};
const json = JSON.stringify(dados).replace(/</g, "\\u003c");
const html = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "modelo.html"), "utf8").replace("/*DADOS*/null", json);
fs.writeFileSync(saida, html);
console.log(`prévia gravada em ${saida} (${dados.agentes.length} agentes, agora=${agora})`);
