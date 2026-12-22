// D8 · SOL20-BOTAO-01 · CONTRATO DAS PORTAS do fluxo autônomo (Renato → Joana → Maestro → Desenvolvedor → Auditor → Prévia → Renato).
// Cada etapa é uma PORTA com funções fixas. Hoje cada porta tem um SIMULADOR LOCAL; quando o componente real ficar pronto, troca-se só
// o objeto passado ao fluxo (nada no fluxo muda). Toda porta declara a sua ORIGEM, que vai para cada evento do diário:
//   "simulado"                     → código do D8 que imita o componente (dados e repositórios fictícios)
//   "componente_real_laboratorio"  → código REAL de outro dev, do commit dele, sem alteração, rodando só no laboratório
//   "real"                         → componente real em operação (NENHUM nesta entrega)
export const ORIGENS = ["simulado", "componente_real_laboratorio", "real"];
export const PORTAS = {
  joana:       { etapa: 2, funcoes: ["interpretar"],                      dono_real: "Joana (ChatGPT) via canal do D4 / Joana integral do D1" },
  maestro:     { etapa: 3, funcoes: ["rodada", "conferirEntrega"],        dono_real: "Maestro do D1 (distribuir, conferirConclusao, verificarDecisaoPTS)" },
  central:     { etapa: 3, funcoes: ["emitir", "fase", "painel"],         dono_real: "Central/PTS (pts_central, ordem_emitir) — D4/D1" },
  desenvolvedor: { etapa: 4, funcoes: ["executar"],                       dono_real: "agente executor (D7 frontend, via ponte-v2)" },
  auditor:     { etapa: 5, funcoes: ["auditar"],                          dono_real: "auditor independente (D3)" },
  previa:      { etapa: 6, funcoes: ["gerar"],                            dono_real: "prévia do Solutions (D6 aprovação visual / D7 SOL)" },
  decisao:     { etapa: 7, funcoes: ["registrar", "linhas"],              dono_real: "decisão do Renato na PTS (pts_hml.decisoes, FS-9)" },
};
/** confere que cada porta tem as funções do contrato e uma origem válida (falha fechada: porta incompleta não entra no fluxo) */
export function validarPortas(portas) {
  const erros = [];
  for (const [nome, c] of Object.entries(PORTAS)) {
    const p = portas?.[nome];
    if (!p) { erros.push(`porta ${nome} ausente`); continue; }
    if (!ORIGENS.includes(p.origem)) erros.push(`porta ${nome}: origem "${p.origem}" inválida`);
    for (const f of c.funcoes) if (typeof p[f] !== "function") erros.push(`porta ${nome}: falta ${f}()`);
  }
  if (erros.length) throw new Error("portas fora do contrato: " + erros.join("; "));
  return Object.fromEntries(Object.keys(PORTAS).map((n) => [n, { origem: portas[n].origem, componente: portas[n].componente || n }]));
}
