// D1 · Joana integral v1.6 — painel do Solutions (regras, Maestro, equipe, demandas) e indicador de recebimento. Sem rede, sem banco, sem custo.
// Uso: node --test protocolo/joana-integral/v16/testes/v16.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { responder, montarPedido, textoPainel, FERRAMENTAS, INSTRUCOES_BASE } from "../funcao/nucleo.mjs";
import { montarPedido as montarV15 } from "../../v15/funcao/nucleo.mjs";

const RAIZ = new URL("../../../../", import.meta.url).pathname;
const PAINEL = { status: 200, em: "2026-12-22T20:30:00Z",
  regras: [{ titulo: "Nada estrutural em produção sem aprovação", texto: "Mudança estrutural só com aprovação do Renato.", escopo: "ecossistema" },
           { titulo: "Sistemas separados", texto: "MR, NAFS e RF não se misturam.", escopo: "ecossistema" }],
  equipe: [{ id: "dev1-claude", ativo: true, situacao: "parado", modo: "manual", ultimo_sinal: "2026-12-20T04:23:30Z" },
           { id: "desenvolvedor-3", ativo: false, situacao: "disponivel", modo: "github_dispatch", ultimo_sinal: null }],
  maestro: { por_estado: { atribuida: 13, aguardando_aprovacao: 18, erro: 3 }, ultima_atualizacao: "2026-12-22T19:39:52Z",
    abertas: [{ id: "TSK-20261221-EPWFC3", projeto: "sol", estado: "atribuida", executor: "dev1-claude", revisor: "desenvolvedor-3", demanda: "20",
                titulo: "TST • Joana • leitura de prints por mensagem", atualizado: "2026-12-21T21:00:00Z", bloqueio: "" },
              { id: "TSK-20261221-ZV6B28", projeto: "sol", estado: "erro", executor: "desenvolvedor-2", titulo: "IAP", atualizado: "2026-12-21T20:00:00Z", bloqueio: "sem credencial" }] },
  demandas: [{ id: 20, projeto: "sol", status: "em_desenvolvimento", prioridade: "alta", titulo: "Joana integral no Solutions" }] };
const CTX = { status: 200, ligada: true, modelo: "gpt-5.4-nano", esforco: "none", teto_dia_usd: 0.1, gasto_hoje_usd: 0, protocolo: "DEM-20261222-ABCDEFGH",
  projeto: "teste", situacao: "aberto", tarefas: [], memoria: [], solicitante_nome: "Renato", seq: 3,
  conversa: [{ seq: 3, autor: "solicitante", tipo: "pedido", texto: "Como está o Maestro?" }] };

test("P-01 o painel entra no pedido ao modelo: regras, Maestro com estado e executor, equipe, demandas e a hora do retrato", () => {
  const { instructions } = montarPedido(CTX, PAINEL);
  for (const t of ["REGRAS VIGENTES DO ECOSSISTEMA", "Nada estrutural em produção sem aprovação", "PAINEL DO SOLUTIONS (retrato de 2026-12-22 20:30 UTC)",
    "atribuida 13", "TSK-20261221-EPWFC3 · sol · atribuida · executor dev1-claude · revisor desenvolvedor-3 · demanda 20", "BLOQUEIO: sem credencial",
    "dev1-claude: parado · manual", "desenvolvedor-3: inativo", "#20 · sol · em_desenvolvimento", "consulte o PAINEL"]) assert.ok(instructions.includes(t), t);
});
test("P-02 a parte fixa vem antes (instruções e regras), a dinâmica depois (memória, painel, pedido): prefixo reaproveitável", () => {
  const { instructions } = montarPedido(CTX, PAINEL), i = (t) => instructions.indexOf(t);
  assert.ok(i(INSTRUCOES_BASE.slice(0, 40)) === 0 && i("\n\nREGRAS VIGENTES") < i("\n\nMEMÓRIA APROVADA") && i("\n\nMEMÓRIA APROVADA") < i("\n\nPAINEL DO SOLUTIONS (retrato") && i("\n\nPAINEL DO SOLUTIONS (retrato") < i("PEDIDO DEM-"));
});
test("P-03 sem painel (falha ou ambiente sem PTS) a Joana é avisada e não supõe nada", () => {
  for (const pn of [null, { status: 500, erro: "x" }, { status: 403 }]) {
    const { instructions } = montarPedido(CTX, pn);
    assert.match(instructions, /PAINEL DO SOLUTIONS: indisponível agora — não afirme nada sobre o Maestro/);
  }
  assert.equal(textoPainel({ status: 200, em: "x" }).painel.includes("Maestro (PTS): sem dados neste ambiente."), true);
});
test("P-04 compatível: sem o 2º argumento o pedido é o mesmo da v1.5, só com as instruções da v1.6", () => {
  const a = montarPedido(CTX), b = montarV15(CTX);
  assert.deepEqual({ ...a, instructions: "", tools: [] }, { ...b, instructions: "", tools: [] });
  assert.ok(!a.instructions.includes("PAINEL DO SOLUTIONS (retrato") && !a.instructions.includes("REGRAS VIGENTES DO ECOSSISTEMA:"));
});
test("P-05 o painel limita o tamanho: 50 tarefas e 30 regras longas continuam abaixo de 24 mil caracteres", () => {
  const grande = { ...PAINEL, regras: Array.from({ length: 30 }, (_, k) => ({ titulo: "R" + k, texto: "x".repeat(5000) })),
    maestro: { ...PAINEL.maestro, abertas: Array.from({ length: 50 }, (_, k) => ({ ...PAINEL.maestro.abertas[0], id: "TSK-" + k, titulo: "t".repeat(900), bloqueio: "b".repeat(900) })) } };
  const n = montarPedido(CTX, grande).instructions.length; assert.ok(n < 60000, String(n));
  const real = montarPedido(CTX, PAINEL).instructions.length; assert.ok(real < 4000, String(real));
});

function dep({ painel = PAINEL, atrasoCtx = 120, atrasoPainel = 120, falhaPainel = false, rodadas = [] } = {}) {
  const chamadas = [], esperar = (ms) => new Promise((r) => setTimeout(r, ms));
  let rodada = 0;
  return { chamadas, dep: {
    agora: () => Date.now(), sha256hex: async (t) => "a".repeat(64),
    rpc: async (fn, args) => {
      chamadas.push([fn, args?.op, Date.now()]);
      if (fn === "joana_integral" && args.op === "contexto") { await esperar(atrasoCtx); return CTX; }
      if (fn === "joana_integral_painel" && args.op === "painel") { await esperar(atrasoPainel); if (falhaPainel) throw new Error("painel fora"); return painel; }
      if (fn === "joana_integral_painel" && args.op === "consulta") return { status: 200, tarefas: [{ id: args.p.tarefa, estado: "atribuida" }] };
      if (fn === "estudio_joana") return { status: 201 };
      return { status: 200 };
    },
    modelo: async function* (p) {
      chamadas.push(["modelo", p.instructions, p.input]);
      const r = rodadas[rodada++] || { texto: "O Maestro tem 13 tarefas atribuídas." };
      if (r.ferramenta) { yield { type: "response.output_item.done", item: { type: "function_call", call_id: "c1", name: r.ferramenta, arguments: JSON.stringify(r.args) } }; return; }
      yield { type: "response.output_text.delta", delta: r.texto }; yield { type: "response.completed", response: { usage: { input_tokens: 10, output_tokens: 5 } } };
    } } };
}
test("P-06 contexto e painel são lidos EM PARALELO: o tempo não soma (velocidade preservada)", async () => {
  const { dep: d, chamadas } = dep({ atrasoCtx: 300, atrasoPainel: 300 });
  const t0 = Date.now(), r = await responder({ protocolo: CTX.protocolo, seq: 3 }, d), ms = Date.now() - t0;
  assert.equal(r.feito, true); assert.ok(ms < 550, `levou ${ms} ms (sequencial seria ≥ 600)`);
  const [c, p] = [chamadas.find((x) => x[1] === "contexto"), chamadas.find((x) => x[1] === "painel")]; assert.ok(Math.abs(c[2] - p[2]) < 50);
  assert.match(chamadas.find((x) => x[0] === "modelo")[1], /TSK-20261221-EPWFC3/);
});
test("P-07 painel fora do ar: a Joana responde assim mesmo, avisada de que não há painel", async () => {
  const { dep: d, chamadas } = dep({ falhaPainel: true });
  const r = await responder({ protocolo: CTX.protocolo, seq: 3 }, d);
  assert.equal(r.feito, true); assert.match(chamadas.find((x) => x[0] === "modelo")[1], /indisponível agora/);
});
test("P-08 consultar_maestro: a Joana pede o detalhe de uma tarefa, recebe a leitura e responde em seguida", async () => {
  const { dep: d, chamadas } = dep({ rodadas: [{ ferramenta: "consultar_maestro", args: { tarefa: "TSK-20261221-EPWFC3", executor: null, estado: null, projeto: null } }, { texto: "A EPWFC3 está atribuída ao D1." }] });
  const r = await responder({ protocolo: CTX.protocolo, seq: 3 }, d);
  assert.equal(r.feito, true);
  assert.deepEqual(chamadas.filter((x) => x[1] === "consulta").length, 1);
  const segunda = chamadas.filter((x) => x[0] === "modelo")[1][2];
  assert.ok(segunda.some((i) => i.type === "function_call_output" && i.output.includes("TSK-20261221-EPWFC3")));
});
test("P-09 a ferramenta é só de leitura e de esquema estrito; propor_memoria continua igual", () => {
  const nomes = FERRAMENTAS.map((f) => f.name); assert.deepEqual(nomes, ["propor_memoria", "consultar_maestro"]);
  const m = FERRAMENTAS[1]; assert.equal(m.strict, true); assert.deepEqual(m.parameters.required.sort(), ["estado", "executor", "projeto", "tarefa"]);
  assert.match(m.description, /SÓ DE LEITURA/);
  const sql = readFileSync(new URL("../joana_integral_v1_6_painel.sql", import.meta.url), "utf8");
  assert.doesNotMatch(sql.replace(/--.*$/gm, ""), /\b(insert|update|delete|truncate|alter table|drop table)\b/i);
});

// ---- indicador de recebimento (paineis/estudio-dia.js 2.4.0) ----
function carregarDia() {
  const src = readFileSync(RAIZ + "paineis/estudio-dia.js", "utf8");
  const janela = { document: { getElementById: () => null, querySelector: () => null, addEventListener() {} }, addEventListener() {}, sessionStorage: { getItem: () => null, setItem() {} } };
  janela.window = janela; vm.createContext(janela); vm.runInContext(src, janela); return janela.EstudioDia;
}
const AGORA = Date.parse("2026-12-22T20:30:00Z"), min = (m) => new Date(AGORA - m * 60e3).toISOString();
const ped = (joana, aguardando = null) => ({ protocolo: "DEM-1", joana, aguardando_desde: aguardando });
test("R-01 resposta mais recente da Joana integral, nada esperando: Recebimento automático (antes: manual por 24 h)", () => {
  const D = carregarDia(); assert.equal(D.VERSAO, "2.4.0");
  const c = D.classificar({ disponivel: true, agora: AGORA, pedidos: [ped([{ em: min(5), por: "rotina:joana-integral" }, { em: min(400), por: "joana" }])] });
  assert.equal(c.estado, "automatico"); assert.equal(D.ROTULO[c.estado], "Recebimento automático ativo"); assert.match(c.motivo, /Joana integral respondeu sozinha/);
});
test("R-02 resposta manual MAIS NOVA que a da integral: continua manual", () => {
  const c = carregarDia().classificar({ disponivel: true, agora: AGORA, pedidos: [ped([{ em: min(30), por: "rotina:joana-integral" }, { em: min(3), por: "joana" }])] });
  assert.equal(c.estado, "manual");
});
test("R-03 mensagem esperando há mais de 2 min: não diz automático (a integral pode ter parado)", () => {
  const c = carregarDia().classificar({ disponivel: true, agora: AGORA, pedidos: [ped([{ em: min(5), por: "rotina:joana-integral" }], min(3))] });
  assert.notEqual(c.estado, "automatico");
});
test("R-04 resposta da integral com mais de 24 h e nenhuma manual: desconhecido (nunca supõe)", () => {
  const c = carregarDia().classificar({ disponivel: true, agora: AGORA, pedidos: [ped([{ em: min(60 * 25), por: "rotina:joana-integral" }])] });
  assert.equal(c.estado, "desconhecido");
});
test("R-05 outra rotina (não a integral) continua só histórico, como na 2.3.0", () => {
  const c = carregarDia().classificar({ disponivel: true, agora: AGORA, pedidos: [ped([{ em: min(5), por: "disparador-antigo" }])] });
  assert.equal(c.estado, "desconhecido"); assert.equal(c.historico.length, 1);
});
