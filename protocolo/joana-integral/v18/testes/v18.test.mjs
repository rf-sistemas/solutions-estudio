// D1 · Joana integral v1.8 — memória de longo prazo no núcleo da Joana do Estúdio. Sem rede, sem banco, sem custo.
// Uso: node --test protocolo/joana-integral/v18/testes/v18.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { montarPedido, responder, consultaDe, textoRecuperado, FERRAMENTAS, INSTRUCOES_BASE } from "../funcao/nucleo.mjs";
import { montarPedido as montarV17 } from "../../v17/funcao/nucleo.mjs";

const CTX = { status: 200, ligada: true, modelo: "gpt-5.4-nano", esforco: "none", teto_dia_usd: 0.1, gasto_hoje_usd: 0, protocolo: "DEM-20261222-ABCDEFGH",
  projeto: "mr", situacao: "aberto", tarefas: [], memoria: [{ escopo: "global", tipo: "regra", texto: "Toda despesa nova precisa da aprovação do Renato." }],
  solicitante_nome: "Renato", seq: 3, conversa: [{ seq: 3, autor: "solicitante", tipo: "pedido", texto: "O que combinamos sobre as fotos do Dr Valdemir em 2024?" }] };
const PAINEL = { status: 200, em: "2026-12-22T20:30:00Z", regras: [], maestro: { por_estado: {}, abertas: [] }, equipe: [], demandas: [], memoria_pendente: 0,
  modelos: { rapido: "gpt-5.4-nano", profundo: null } };
const REC = { status: 200, total: 3, suficiente: true, itens: [
  { fonte: "memoria", ref: "5", projeto: "global", vigente: true, situacao: "ativa", origem: "memória #5 · manual", em: "2024-05-02T00:00:00Z",
    trecho: "Combinado com o Dr Valdemir: fotos do exame ficam guardadas no PC da sala por 90 dias." },
  { fonte: "conversa", ref: "DEM-20240502-AAAA1111#4", projeto: "mr", vigente: false, situacao: "historico", origem: "canal do Estúdio · DEM-20240502-AAAA1111 · solicitante",
    em: "2024-05-02T10:00:00Z", trecho: "Renato: guardar as fotos do Valdemir no PC por 90 dias." },
  { fonte: "memoria", ref: "1", projeto: "global", vigente: true, situacao: "ativa", origem: "memória #1", em: "2026-01-01", trecho: "Toda despesa nova precisa da aprovação do Renato." }] };

test("N-01 consulta: cumprimento e mensagem curta não buscam; pergunta de verdade busca (até 300 caracteres)", () => {
  for (const t of ["Oi", "Bom dia!", "obrigado", "ok", "Recebi."]) assert.equal(consultaDe({ conversa: [{ autor: "solicitante", texto: t }] }), null, t);
  assert.equal(consultaDe(CTX), "O que combinamos sobre as fotos do Dr Valdemir em 2024?");
  assert.equal(consultaDe({ conversa: [{ autor: "solicitante", texto: "x ".repeat(400) }] }).length, 300);
  assert.equal(consultaDe({ conversa: [{ autor: "joana", texto: "Pergunta longa da própria Joana sobre algo" }] }), null);
});
test("N-02 seção recuperada: rótulo VIGENTE/HISTORICO, origem e data; não repete a memória que já está no contexto", () => {
  const t = textoRecuperado(REC, CTX);
  assert.match(t, /^RECUPERADO DA MEMÓRIA DE LONGO PRAZO/);
  assert.match(t, /\[VIGENTE\] memoria · memória #5 · manual · 2024-05-02 · global: Combinado com o Dr Valdemir/);
  assert.match(t, /\[HISTORICO\] conversa · canal do Estúdio · DEM-20240502-AAAA1111 · solicitante · 2024-05-02 · mr/);
  assert.ok(!t.includes("Toda despesa nova"), "não repete o item já presente na memória do contexto");
});
test("N-03 sem resultado e busca fora do ar: a Joana é avisada para não supor", () => {
  assert.match(textoRecuperado({ status: 200, total: 0, itens: [] }, CTX), /nada encontrado.*não há registro/);
  assert.match(textoRecuperado({ status: 500, erro: "x" }, CTX), /indisponível agora — não afirme nada antigo/);
  assert.equal(textoRecuperado(undefined, CTX), null);
});
test("N-04 sem busca o pedido é idêntico ao da v1.7; com busca, a seção entra antes do PEDIDO", () => {
  const a = montarPedido(CTX, PAINEL), b = montarV17(CTX, PAINEL);
  assert.equal(a.instructions.replace(/\n  ?A seção RECUPERADO[^\n]*/, "").replace(/\nA seção RECUPERADO[^\n]*/, ""), b.instructions);
  const c = montarPedido(CTX, PAINEL, REC).instructions;
  assert.ok(c.indexOf("RECUPERADO DA MEMÓRIA DE LONGO PRAZO (achado") < c.indexOf("\n\nPEDIDO "));
  assert.match(INSTRUCOES_BASE, /Vigente prevalece sobre histórico/);
});
test("N-05 ferramenta buscar_memoria: estrita, só leitura, sem campo de projeto (a permissão vem do pedido)", () => {
  const f = FERRAMENTAS.find((x) => x.name === "buscar_memoria");
  assert.equal(f.strict, true); assert.deepEqual(f.parameters.required, ["consulta", "desde", "ate", "pessoa"]);
  assert.ok(!("projeto" in f.parameters.properties));
});

function dep(opcoes = {}) {
  const chamadas = []; let n = 0;
  return { chamadas, agora: () => (n += 5), sha256hex: async () => "a".repeat(64),
    rpc: async (fn, args) => {
      chamadas.push({ fn, ...args, t: n });
      if (fn === "joana_integral" && args.op === "contexto") return opcoes.ctx || CTX;
      if (fn === "joana_integral_painel") return PAINEL;
      if (fn === "joana_memoria_busca") { if (opcoes.buscaFalha) throw new Error("fora do ar"); return REC; }
      if (fn === "estudio_joana") return { status: 201 };
      return { status: 200 };
    },
    modelo: opcoes.modelo || (async function* (pedido) { dep.ultimo = pedido; yield { type: "response.output_text.delta", delta: "Combinado: 90 dias no PC da sala (memória #5, 2024)." }; yield { type: "response.completed", response: { usage: { input_tokens: 10, output_tokens: 5 } } }; }) };
}

test("N-06 responder: busca pelo assunto da última mensagem, só no projeto do pedido; a resposta sai e o pedido leva a seção", async () => {
  const d = dep(); let pedidoVisto;
  d.modelo = async function* (p) { pedidoVisto = p; yield { type: "response.output_text.delta", delta: "Resposta com origem." }; };
  const r = await responder({ protocolo: CTX.protocolo, seq: 3 }, d);
  assert.equal(r.feito, true);
  const b = d.chamadas.filter((c) => c.fn === "joana_memoria_busca");
  assert.equal(b.length, 1); assert.equal(b[0].op, "buscar");
  assert.deepEqual(b[0].p.projetos_permitidos, ["mr"]); assert.equal(b[0].p.consulta, CTX.conversa[0].texto); assert.ok(!("login_mcp" in b[0].p));
  assert.match(pedidoVisto.instructions, /\[VIGENTE\] memoria · memória #5/);
});
test("N-07 cumprimento não busca nada (sem custo extra) e a resposta segue igual", async () => {
  const d = dep({ ctx: { ...CTX, conversa: [{ autor: "solicitante", texto: "Bom dia!" }] } });
  const r = await responder({ protocolo: CTX.protocolo, seq: 3 }, d);
  assert.equal(r.feito, true); assert.equal(d.chamadas.filter((c) => c.fn === "joana_memoria_busca").length, 0);
});
test("N-08 busca fora do ar não impede a resposta: vira aviso no pedido", async () => {
  const d = dep({ buscaFalha: true }); let pedidoVisto;
  d.modelo = async function* (p) { pedidoVisto = p; yield { type: "response.output_text.delta", delta: "Sem registro antigo agora." }; };
  const r = await responder({ protocolo: CTX.protocolo, seq: 3 }, d);
  assert.equal(r.feito, true); assert.match(pedidoVisto.instructions, /busca indisponível agora/);
});
test("N-09 buscar_memoria chamada pelo modelo: mesma porta, mesmo projeto, consulta limitada; resultado volta ao modelo", async () => {
  const d = dep(); let rodada = 0, entradas;
  d.modelo = async function* (p) {
    rodada++;
    if (rodada === 1) { yield { type: "response.output_item.done", item: { type: "function_call", call_id: "c1", name: "buscar_memoria", arguments: JSON.stringify({ consulta: "y".repeat(500), desde: "2024-01-01", ate: null, pessoa: "Valdemir" }) } }; return; }
    entradas = p.input; yield { type: "response.output_text.delta", delta: "Achei o registro de 2024." };
  };
  const r = await responder({ protocolo: CTX.protocolo, seq: 3 }, d);
  assert.equal(r.feito, true);
  const b = d.chamadas.filter((c) => c.fn === "joana_memoria_busca");
  assert.equal(b.length, 2); assert.deepEqual(b[1].p.projetos_permitidos, ["mr"]); assert.equal(b[1].p.consulta.length, 300); assert.equal(b[1].p.pessoa, "Valdemir");
  assert.ok(entradas.some((e) => e.type === "function_call_output" && e.output.includes("Dr Valdemir")));
});
