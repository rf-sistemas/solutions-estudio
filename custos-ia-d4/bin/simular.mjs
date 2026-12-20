#!/usr/bin/env node
// Roda as simulações 1/5/10 funcionários × variantes e grava simulacao/resultados/{SIMULACAO.md, simulacao.json}.
// Uso: node bin/simular.mjs [--semente 20]
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { simular, DIA, CAMBIO_REFERENCIA, REGRAS_REFERENCIA } from "../simulacao/cenarios.mjs";

const aqui = dirname(fileURLToPath(import.meta.url));
const i = process.argv.indexOf("--semente");
const semente = i > 0 ? Number(process.argv[i + 1]) : 20;
const VARIANTES = ["Z_so_sonnet", "A_sem_iap", "B_iap_hipotese", "C_sem_pago"];
const DIAS_UTEIS = 22;
const r$ = (m) => (m / 1e6).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const res = [];
for (const v of VARIANTES) for (const n of [1, 5, 10]) { const r = simular({ funcionarios: n, variante: v, semente }); delete r.painel; res.push(r); }
const pega = (v, n) => res.find((r) => r.variante === v && r.funcionarios === n);

let md = `# Simulação de consumo de IA · 1, 5 e 10 funcionários simultâneos\n\n`;
md += `Dia útil fictício ${DIA} (09h–17h, Bahia), 24 tarefas por funcionário, semente ${semente}, câmbio de referência US$ 1 = R$ ${CAMBIO_REFERENCIA.toFixed(2).replace(".", ",")}. `;
md += `Nada foi chamado: tokens sorteados abaixo do pior caso. Projeção mensal = dia × ${DIAS_UTEIS} dias úteis.\n\n`;
md += `Limites usados: ${REGRAS_REFERENCIA.map((r) => `${r.id} R$ ${r.limite_brl}/${r.periodo}`).join(", ")}.\n\n`;
md += `| Variante | Func. | Tarefas | IA própria | Paga | Impedidas | API (R$/dia) | Energia+infra (R$/dia) | Total (R$/dia) | Total (R$/mês) | Economia estimada (R$/dia) | Economia comprovada | Espera local máx. (s) | Alertas | Bloqueios | Estouros | Painel |\n|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|\n`;
for (const r of res) md += `| ${r.variante} | ${r.funcionarios} | ${r.tarefas} | ${r.propria} | ${r.paga} | ${r.impedimentos} | ${r$(r.api_brl_micro)} | ${r$(r.energia_brl_micro + r.infra_brl_micro)} | ${r$(r.total_brl_micro)} | ${r$(r.total_brl_micro * DIAS_UTEIS)} | ${r$(r.economia_estimada_micro)} | ${r$(r.economia_comprovada_micro)} | ${r.espera_local_max_s} | ${r.alertas} | ${r.bloqueios_por_limite} | ${r.estouros.length} | ${r.painel_valido.length ? "ERRO" : "ok"} |\n`;

md += `\n## Leitura\n\n`;
md += `Comparação de seleção feita SEM limites (as mesmas tarefas atendidas nas duas colunas; com limites, o "só Sonnet" bloqueia mais e parece mais barato do que é).\n\n`;
for (const n of [1, 5, 10]) {
  const z = simular({ funcionarios: n, variante: "Z_so_sonnet", semente, regras: [] }), a = simular({ funcionarios: n, variante: "A_sem_iap", semente, regras: [] }), b = pega("B_iap_hipotese", n);
  md += `- **${n} funcionário(s):** sem limites, só Sonnet R$ ${r$(z.api_brl_micro)}/dia (${z.paga} tarefas) → com seleção por complexidade R$ ${r$(a.api_brl_micro)}/dia (${a.paga} tarefas, ` +
    `−${Math.round((1 - a.api_brl_micro / z.api_brl_micro) * 100)}%). Com a IA própria homologada (hipótese): API R$ ${r$(b.api_brl_micro)}/dia, ` +
    `economia estimada líquida R$ ${r$(b.economia_estimada_micro)}/dia (marginal, só energia: R$ ${r$(b.economia_marginal_micro)}/dia); comprovada R$ ${r$(b.economia_comprovada_micro)} (nenhuma execução real aprovada).\n`;
}
md += `\nImpedimentos por motivo (10 funcionários):\n\n`;
for (const v of VARIANTES) { const r = pega(v, 10); md += `- ${v}: ${Object.entries(r.motivos_impedimento).map(([k, n]) => `${n}× ${k}`).join("; ") || "nenhum"}\n`; }
md += `\nGasto por IA (10 funcionários, R$/dia):\n\n`;
for (const v of VARIANTES) { const r = pega(v, 10); md += `- ${v}: ${r.por_ia.map((g) => `${g.ia} ${g.chamadas} chamadas R$ ${r$(g.total_brl_micro)}`).join("; ")}\n`; }

const dir = join(aqui, "..", "simulacao", "resultados");
mkdirSync(dir, { recursive: true });
writeFileSync(join(dir, "SIMULACAO.md"), md);
writeFileSync(join(dir, "simulacao.json"), JSON.stringify({ semente, dia: DIA, cambio: CAMBIO_REFERENCIA, resultados: res }, null, 1) + "\n");
// exemplo do contrato do painel: variante B, 5 funcionários (dados fictícios)
const ex = simular({ funcionarios: 5, variante: "B_iap_hipotese", semente }).painel;
writeFileSync(join(aqui, "..", "contrato", "exemplo-painel-financeiro-ia-1.0.json"), JSON.stringify(ex, null, 1) + "\n");
console.log(md);
const ruins = res.filter((r) => r.estouros.length || r.painel_valido.length || !r.livro_ok);
if (ruins.length) { console.error("FALHA: estouro de limite, painel inválido ou livro quebrado em", ruins.map((r) => `${r.variante}/${r.funcionarios}`)); process.exit(1); }
