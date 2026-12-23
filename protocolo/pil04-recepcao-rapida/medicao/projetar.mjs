// PROJEÇÃO (não é medição): aplica às mesmas 6 ordens reais o que muda em cada etapa. node projetar.mjs tempos-reais.json
import fs from "node:fs"; const { ordens } = JSON.parse(fs.readFileSync(process.argv[2]));
const LER = 3;        // s para a ponte ler as ordens antes de gravar (passo "Processar" com ordens: 2–3 s medidos)
const DISPARO = 4;    // s SUPOSTOS entre o repository_dispatch e o início da ponte (igual ao push → sinal medido); a medir
const med = (v) => { v = [...v].sort((a, b) => a - b); const n = v.length; return { min: v[0], mediana: n % 2 ? v[n >> 1] : (v[n / 2 - 1] + v[n / 2]) / 2, max: v[n - 1] }; };
const c1 = (o) => o.detalhe[0];   // o 1º ciclo da sessão é o que passa a levar o "receber"
console.log(JSON.stringify({ unidade: "segundos, emissão → recebida", atual_medido: med(ordens.map((o) => o.total)),
  etapa_A_receber: med(ordens.map((o) => o.inicio_sessao + c1(o).push_ate_sinal + c1(o).sinal_ate_ponte + c1(o).ponte_ate_processar + LER)),
  etapa_B_sem_o_sinal: med(ordens.map((o) => o.inicio_sessao + DISPARO + c1(o).ponte_ate_processar + LER)),
  canal_direto_https: med(ordens.map((o) => o.inicio_sessao + LER)), so_o_inicio_da_sessao_medido: med(ordens.map((o) => o.inicio_sessao)) }, null, 1));
