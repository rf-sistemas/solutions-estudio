// Simulação de um dia útil com 1, 5 e 10 funcionários trabalhando AO MESMO TEMPO (item 10 da Demanda 20).
// Tudo fictício e determinístico (semente fixa): nenhuma IA é chamada; os tokens "reais" são sorteados abaixo do pior caso.
// Variantes:
//   A_sem_iap      — sem IA própria: tudo vai para API paga (com autorização e limites).
//   B_iap_hipotese — IA própria HOMOLOGADA (hipótese) para classificação, resumo e ficha de triagem até complexidade 1.
//                    HOJE ela não está homologada para nada; B mostra o efeito SE a homologação acontecer.
//   Z_so_sonnet    — como o Motor do Estúdio hoje: um único modelo (Claude Sonnet 5.5) para tudo, sem seleção.
//   C_sem_pago     — IA própria homologada (como B), mas SEM autorização de serviço pago: mostra os impedimentos.

import { CATALOGO_REFERENCIA, validarCatalogo } from "../nucleo/catalogo.mjs";
import { Orcamento } from "../nucleo/orcamento.mjs";
import { Autorizacoes } from "../nucleo/autorizacao.mjs";
import { Controlador } from "../nucleo/controlador.mjs";
import { economia } from "../nucleo/economia.mjs";
import { montarPainel, validarPainel } from "../nucleo/painel.mjs";
import { Livro } from "../nucleo/livro.mjs";

export const CAMBIO_REFERENCIA = 5.70;   // o mesmo da IAP (docs/implantacao.md); no uso real vem da PTAX (cotacao_dolar)
export const DIA = "2027-01-11";         // segunda-feira fictícia

export const REGRAS_REFERENCIA = [
  { id: "G-DIA", dimensao: "global", periodo: "dia", limite_brl: 60 },
  { id: "G-MES", dimensao: "global", periodo: "mes", limite_brl: 1000 },
  { id: "F-DIA", dimensao: "funcionario", valor: "*", periodo: "dia", limite_brl: 15 },
  { id: "P-MES", dimensao: "projeto", valor: "*", periodo: "mes", limite_brl: 400 },
  { id: "C-MES", dimensao: "cliente", valor: "*", periodo: "mes", limite_brl: 500 },
  { id: "D-TOT", dimensao: "demanda", valor: "*", periodo: "total", limite_brl: 12 },
  { id: "O-TOT", dimensao: "ordem", valor: "*", periodo: "total", limite_brl: 10 },
  { id: "IA-SONNET-DIA", dimensao: "ia", valor: "claude-sonnet-5-5", periodo: "dia", limite_brl: 45 },
];

export const HOMOLOGACAO_HIPOTESE = {
  classificacao: { nivel_max: 1, evidencia: "HIPÓTESE — não existe homologação real" },
  resumo: { nivel_max: 1, evidencia: "HIPÓTESE — não existe homologação real" },
  ficha_triagem: { nivel_max: 1, evidencia: "HIPÓTESE — não existe homologação real" },
};

// mistura de tarefas de um funcionário num dia (pesos somam 100)
const MISTURA = [
  { p: 28, t: { tipo: "classificacao", tokens_entrada_estimados: 800 } },
  { p: 24, t: { tipo: "resumo", tokens_entrada_estimados: 3000 } },
  { p: 8, t: { tipo: "ficha_triagem", tokens_entrada_estimados: 1200 } },
  { p: 12, t: { tipo: "conteudo", tokens_entrada_estimados: 2000 } },
  { p: 12, t: { tipo: "analise", tokens_entrada_estimados: 9000 } },
  { p: 6, t: { tipo: "revisao", tokens_entrada_estimados: 15000 } },
  { p: 3, t: { tipo: "teste", tokens_entrada_estimados: 6000, requer_codigo: true } },
  { p: 7, t: { tipo: "desenvolvimento", tokens_entrada_estimados: 20000, requer_codigo: true, requer_ferramentas: true, voltas_max: 12, max_tokens_saida: 4000 } },
];
const PROJETOS = [["sol", "rf-sistemas"], ["mr", "cliente-mr"], ["iap", "rf-sistemas"]];

function prng(semente) {   // mulberry32
  let a = semente >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export function simular({ funcionarios = 1, variante = "B_iap_hipotese", semente = 20, tarefasPorFuncionario = 24, regras = REGRAS_REFERENCIA } = {}) {
  const rnd = prng(semente * 1000 + funcionarios);
  const catalogo = validarCatalogo(CATALOGO_REFERENCIA.map((m) => {
    if (variante === "Z_so_sonnet") return { ...m, ativo: m.id === "claude-sonnet-5-5" };   // como o Motor do Estúdio hoje: um modelo só
    if (m.id !== "iap-qwen2.5-1.5b") return { ...m };
    return { ...m, ativo: variante !== "A_sem_iap", homologacao: variante === "A_sem_iap" ? {} : { ...HOMOLOGACAO_HIPOTESE } };
  }));
  let relogio = new Date(`${DIA}T12:00:00Z`);              // 09:00 na Bahia
  const agora = () => relogio;
  const orcamento = new Orcamento({ regras, livro: new Livro(), agora });
  const autorizacoes = new Autorizacoes({ verificar: () => true, orcamento, agora });   // simulação: assinatura já conferida
  const nomes = Array.from({ length: funcionarios }, (_, i) => `func-${String(i + 1).padStart(2, "0")}`);
  if (variante !== "C_sem_pago") {
    const r = autorizacoes.registrar({ id: "AUT-20270111-SIM1", emissor: "renato", emitida_em: `${DIA}T00:00:00Z`, valida_ate: "2027-02-10T00:00:00Z",
      funcionarios: nomes, projetos: PROJETOS.map((p) => p[0]), modelos: ["gpt-5.4-mini", "claude-sonnet-5-5"], teto_brl: 900,
      finalidade: "simulação de 1 dia útil (Demanda 20)" }, "simulada");
    if (!r.ok) throw new Error(r.motivo);
  }
  const ctl = new Controlador({ catalogo, orcamento, autorizacoes, cambio: CAMBIO_REFERENCIA, agora });

  // eventos: chegada de tarefas espalhadas em 8 h, para cada funcionário
  const eventos = [];
  let nTarefa = 0;
  for (const f of nomes) for (let i = 0; i < tarefasPorFuncionario; i++) {
    let x = rnd() * 100, esc = MISTURA[0];
    for (const m of MISTURA) { if (x < m.p) { esc = m; break; } x -= m.p; }
    const [projeto, cliente] = PROJETOS[Math.floor(rnd() * PROJETOS.length)];
    const sensivel = (esc.t.tipo === "resumo" || esc.t.tipo === "classificacao") && rnd() < 0.15;
    const t = Math.floor(rnd() * 8 * 3600);
    nTarefa++;
    const sorteio = { fv: rnd(), fs: rnd(), fe: rnd() };   // tokens "reais" sorteados AQUI: a mesma tarefa custa igual em todas as variantes
    eventos.push({ t, tipo: "chega", sorteio, tarefa: { ...esc.t, sensivel, espera_max_s: 180 },
      quem: { funcionario: f, projeto, cliente, demanda: `DEM-${projeto}-${1 + Math.floor(rnd() * 6)}`, ordem: `ORD-SIM-${String(nTarefa).padStart(4, "0")}` } });
  }
  const pend = [...eventos].sort((a, b) => a.t - b.t);
  const m = { tarefas: 0, propria: 0, paga: 0, impedimentos: 0, motivos_impedimento: {}, espera_local_s: [], pico_simultaneo: 0 };
  const emAndamento = [];
  const base = new Date(`${DIA}T12:00:00Z`).getTime();
  const livreLocal = { t: 0 };   // fila FIFO da IA própria (1 vaga)
  while (pend.length) {
    const ev = pend.shift();
    relogio = new Date(base + ev.t * 1000);
    if (ev.tipo === "fim") { ctl.concluir(ev.d, ev.real); emAndamento.splice(emAndamento.indexOf(ev), 1); continue; }
    m.tarefas++;
    const d = ctl.solicitar(ev.tarefa, ev.quem);
    if (!d.ok) {
      m.impedimentos++;
      const ult = d.tentativas.filter((x) => x.etapa !== "seleção").at(-1) ?? d.tentativas.at(-1);
      const k = `${ult?.etapa}: ${String(ult?.motivo).replace(/\d+[\d.,]*/g, "#").slice(0, 90)}`;
      m.motivos_impedimento[k] = (m.motivos_impedimento[k] || 0) + 1;
      continue;
    }
    const tar = ev.tarefa, voltas = tar.requer_ferramentas ? Math.max(1, Math.round(tar.voltas_max * (0.3 + ev.sorteio.fv * 0.5))) : 1;
    const saidaMax = tar.max_tokens_saida ?? { classificacao: 200, ficha_triagem: 400, resumo: 800, conteudo: 1500, analise: 2000, teste: 3000, revisao: 3000, desenvolvimento: 8000 }[tar.tipo];
    const saida = Math.max(1, Math.floor(saidaMax * (0.3 + ev.sorteio.fs * 0.6))) * voltas;
    const entrada = Math.floor(tar.tokens_entrada_estimados * (0.8 + ev.sorteio.fe * 0.2)) * voltas;
    let dur, inicio = ev.t;
    if (d.tipo === "propria") {
      m.propria++;
      dur = Math.ceil(saida / d.modelo.vazao_tokens_s + entrada / (d.modelo.vazao_tokens_s * 10));
      inicio = Math.max(ev.t, livreLocal.t); m.espera_local_s.push(inicio - ev.t); livreLocal.t = inicio + dur;
    } else { m.paga++; dur = Math.ceil(3 + saida / 80); }
    const fim = { t: inicio + dur, tipo: "fim", d, real: { tokens_entrada: entrada, tokens_saida: saida, duracao_s: dur, situacao: "ok" } };
    emAndamento.push(fim); m.pico_simultaneo = Math.max(m.pico_simultaneo, emAndamento.length);
    const pos = pend.findIndex((x) => x.t > fim.t);
    pend.splice(pos < 0 ? pend.length : pos, 0, fim);
  }
  relogio = new Date(`${DIA}T23:00:00Z`);
  // invariante: nenhuma regra passou do limite (o real nunca passa do pior caso reservado nesta simulação)
  const estouros = [];
  for (const l of orcamento.livro.linhas) for (const s of orcamento.situacao(l, new Date(l.em))) if (s.gasto_micro > s.limite_micro) estouros.push(`${s.regra}|${s.chave}`);
  const eco = economia(orcamento.livro);
  const painel = montarPainel({ orcamento, autorizacoes, ini: DIA, fim: DIA, agora: relogio, cambio: CAMBIO_REFERENCIA });
  const esp = m.espera_local_s.sort((a, b) => a - b);
  return {
    funcionarios, variante, semente, ...m, espera_local_s: undefined,
    espera_local_p50_s: esp.length ? esp[Math.floor(esp.length / 2)] : 0, espera_local_max_s: esp.at(-1) ?? 0,
    api_brl_micro: painel.totais.brl_micro, energia_brl_micro: painel.totais.energia_brl_micro, infra_brl_micro: painel.totais.infra_brl_micro,
    total_brl_micro: painel.totais.total_brl_micro, economia_estimada_micro: eco.estimada_micro, economia_comprovada_micro: eco.comprovada_micro, economia_marginal_micro: eco.marginal_micro,
    alertas: painel.alertas.filter((a) => a.tipo !== "bloqueio").length, bloqueios_por_limite: painel.alertas.filter((a) => a.tipo === "bloqueio").length,
    estouros: [...new Set(estouros)], painel_valido: validarPainel(painel), livro_ok: painel.integridade.livro_ok,
    por_ia: painel.por_dimensao.ia.map((g) => ({ ia: g.valor, chamadas: g.chamadas, total_brl_micro: g.total_brl_micro })),
    painel,
  };
}
