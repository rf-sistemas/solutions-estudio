// D1 · Joana integral v1.8.2 (TSK-20261225-DKWANV): estado operacional real antes do modelo, também sem ferramentas; nada de pedir autorização para ler.
// Sem rede, sem banco, sem custo: o modelo é simulado. Uso: node --test protocolo/joana-integral/v182/testes/v182.test.mjs
import { test } from "node:test"; import assert from "node:assert/strict";
import { montarPedido, responder, textoEstado, instrucoes, RE_PEDE_LEITURA, SEM_FERRAMENTAS, INSTRUCOES_BASE } from "../funcao/nucleo.mjs";
import { atender } from "../funcao/atender.mjs";
const CTX = { status: 200, ligada: true, modelo: "gpt-5.4-nano", esforco: "none", teto_dia_usd: 0.1, gasto_hoje_usd: 0, protocolo: "DEM-20261222-P13X34WJ", projeto: "teste", situacao: "aberto",
  tarefas: [], memoria: [{ escopo: "global", tipo: "regra", texto: "Toda despesa nova precisa da aprovação do Renato." }], solicitante_nome: "Renato", seq: 144,
  conversa: [{ seq: 144, autor: "solicitante", tipo: "mensagem_solicitante", texto: "Joana, qual é a ordem atual do D1 e qual foi a minha determinação sobre sua autonomia?" }] };
const PAINEL = { status: 200, em: "2026-12-25T18:00:00Z", regras: [], maestro: { por_estado: { teste: 1 }, abertas: [{ id: "TSK-20261223-PYGHAP", projeto: "teste", estado: "teste", executor: "dev1-claude", atualizado: "2026-12-25T18:00:00Z", titulo: "Coordenação autônoma" }] }, equipe: [], demandas: [], memoria_pendente: 1, modelos: {} };
const EST = { status: 200, autorizado: true, papel: "titular", projeto: "teste", lido_em: "2026-12-25T18:07:46Z", fonte: "Central (pts_hml) pela porta joana_operacional, mesma da Joana do ChatGPT",
  janela: { ordem: "ORD-20261225-9Z0GW6KL", fim: "2026-12-25T19:51:48Z", minutos_restantes: 104, agentes: { "dev1-claude": 2, "desenvolvedor-3": 6 } },
  agentes: [{ agente: "dev1-claude", pode_emitir_agora: false, motivo: "agente com ordem em curso: ORD-20261225-85V8U8X5" }, { agente: "desenvolvedor-3", pode_emitir_agora: true, motivo: "livre" }],
  em_curso: [{ codigo: "ORD-20261225-85V8U8X5", para: "dev1-claude", tarefa: "TSK-20261223-PYGHAP", estado: "em_execucao", ultima_fase: { fase: "execucao", em: "2026-12-25T17:57:52Z" } }],
  ultimas_concluidas: [{ codigo: "ORD-20261225-0T6EDG6T", para: "dev1-claude", tarefa: "TSK-20261223-PYGHAP", concluida_em: "2026-12-25T17:35:02Z" }],
  abertas_recentes: [], abertas_antigas: 30,
  memoria_pendente: [{ id: 107, escopo: "global", tipo: "regra", texto: "PRIORIDADE OPERACIONAL: Joana deve coordenar autonomamente os desenvolvimentos, sem exigir autorizações intermediárias de Renato para ações já delegadas.", proposto_por: "joana-chatgpt", em: "2026-12-25T18:01:00Z" }] };
const respondeCom = (...textos) => { let i = 0; const vistos = []; const f = async function* (p) { vistos.push(p); const t = textos[Math.min(i++, textos.length - 1)];
  yield { type: "response.output_text.delta", delta: t }; yield { type: "response.completed", response: { usage: { input_tokens: 10, output_tokens: 5 } } }; }; f.vistos = vistos; return f; };
const dep = (modelo, extra = {}) => { const chamadas = []; const rpc = async (fn, a) => { chamadas.push(fn + (a?.op ? ":" + a.op : ""));
  if (fn === "joana_integral") return a.op === "contexto" ? CTX : a.op === "uso" ? { status: 201 } : { status: 200 };
  if (fn === "joana_integral_painel") return PAINEL; if (fn === "joana_integral_estado") return extra.estado ?? EST; if (fn === "joana_memoria_busca") return { status: 200, total: 0, itens: [] };
  if (fn === "estudio_joana") return { status: 201 }; if (fn === "joana_integral_trava") return { status: 200, pode: true, ferramentas: extra.ferramentas ?? false, tentativa: 1 }; return { status: 200 }; };
  return { rpc, chamadas, modelo, sha256hex: async (t) => "a".repeat(64), agora: () => Date.now(), segredo: "s", baixar: async () => null, ...extra.dep }; };

test("JN-01 ordem ≠ tarefa: o pedido traz a ORDEM ATUAL da Central (ORD, estado, fase, horário da Bahia) separada da tarefa TSK do painel", () => {
  const t = textoEstado(EST); console.log("JN-01\n" + t);
  assert.match(t, /^ESTADO OPERACIONAL DA CENTRAL \(lido em 25\/12\/2026 15:07 \(Bahia\); fonte: Central \(pts_hml\)/);
  assert.match(t, /- D1 \(dev1-claude\): ORDEM ATUAL ORD-20261225-85V8U8X5 · estado em_execucao · última fase execucao às 25\/12\/2026 14:57 \(Bahia\) · tarefa TSK-20261223-PYGHAP/);
  assert.match(t, /- D3 \(desenvolvedor-3\): nenhuma ordem em curso agora · pode receber ordem agora: sim/); assert.match(t, /30 ordens pendentes\/impedidas com mais de 48 h: antigas, não são a ordem atual/);
  const p = montarPedido(CTX, PAINEL, undefined, EST, { ferramentas: false }); assert.ok(p.instructions.indexOf("ESTADO OPERACIONAL DA CENTRAL (lido") < p.instructions.indexOf("PAINEL DO SOLUTIONS (retrato"));
  assert.match(p.instructions, /ORDEM \(ORD-…\) é da Central/);
});
test("JN-02 diretriz do Renato recuperada: a proposta pendente vem com #id, data e PENDENTE, separada da memória aprovada", () => {
  const p = montarPedido(CTX, PAINEL, undefined, EST, { ferramentas: false }).instructions;
  assert.match(p, /PROPOSTAS DE MEMÓRIA PENDENTES \(ainda NÃO valem; cite #id, data e PENDENTE\):\n- #107 \[global\] regra · proposta por joana-chatgpt em 25\/12\/2026 15:01 \(Bahia\) · PENDENTE: PRIORIDADE OPERACIONAL/);
  assert.ok(p.indexOf("MEMÓRIA APROVADA PELO RENATO") < p.indexOf("#107")); assert.match(p, /- \[global\] regra: Toda despesa nova/);
});
test("JN-03 caminho rápido sem ferramentas: nenhuma instrução manda usar ferramenta, tools vazio e a regra de não consultar", () => {
  const p = montarPedido(CTX, PAINEL, undefined, EST, { ferramentas: false });
  assert.deepEqual(p.tools, []); assert.doesNotMatch(p.instructions, /consultar_maestro|buscar_memoria|propor_memoria|ferramenta consultar/); assert.ok(p.instructions.includes(SEM_FERRAMENTAS));
  const c = montarPedido(CTX, PAINEL, undefined, EST); assert.equal(c.tools.length, 3); assert.ok(c.instructions.startsWith(INSTRUCOES_BASE));
});
test("JN-04 quem não é o titular não recebe ordens; estado indisponível vira aviso explícito (sem inventar fase)", () => {
  const o = textoEstado({ status: 200, autorizado: false }), x = textoEstado({ status: 500, erro: "x" });
  assert.match(o, /não disponível para quem abriu este pedido/); assert.doesNotMatch(o, /ORD-/); assert.match(x, /indisponível agora — não afirme ordem nem fase/); assert.equal(textoEstado(undefined), null);
});
test("JN-05 o estado é lido em paralelo, ANTES do modelo, e chega ao modelo mesmo no caminho rápido (atender com ferramentas = false)", async () => {
  const m = respondeCom("A ordem atual do D1 é ORD-20261225-85V8U8X5, em execução (fase execucao às 14:57). Sua determinação: #107, ainda PENDENTE de aprovação."), d = dep(m);
  const r = await atender({ protocolo: CTX.protocolo, seq: 144 }, d); console.log("JN-05 " + JSON.stringify({ feito: r.feito, estado: r.estado, ordem: d.chamadas.slice(0, 5) }));
  assert.equal(r.feito, true); assert.equal(r.estado, "titular"); assert.ok(d.chamadas.indexOf("joana_integral_estado") < d.chamadas.indexOf("estudio_joana:responder"));
  assert.match(m.vistos[0].instructions, /ORDEM ATUAL ORD-20261225-85V8U8X5/); assert.match(m.vistos[0].instructions, /#107/); assert.deepEqual(m.vistos[0].tools, []); assert.equal(m.vistos[0].max_output_tokens, 512);
});
test("JN-06 resposta que pede autorização para LER é refeita uma vez; a final não pergunta; um segundo pedido não entra em laço", async () => {
  const m = respondeCom("No painel vejo a TSK. Posso consultar o Maestro para confirmar a ordem?", "A ordem atual do D1 é ORD-20261225-85V8U8X5 (em execução)."), d = dep(m);
  const r = await responder({ protocolo: CTX.protocolo, seq: 144 }, { ...d, ferramentas: false }); assert.equal(r.feito, true); assert.equal(r.refeita, true); assert.equal(m.vistos.length, 2);
  assert.match(JSON.stringify(m.vistos[1].input.at(-1)), /pediu autorização para uma LEITURA/);
  const m2 = respondeCom("Quer que eu verifique?", "Quer que eu verifique de novo?"), d2 = dep(m2); const r2 = await responder({ protocolo: CTX.protocolo, seq: 144 }, { ...d2, ferramentas: false });
  assert.equal(m2.vistos.length, 2); assert.equal(r2.feito, true);
});
test("JN-07 detector: pedidos de leitura sim; pedido de AÇÃO ou oferta de ajuda não", () => {
  for (const t of ["Posso consultar o Maestro?", "Quer que eu verifique a ordem?", "Me autoriza a ler o painel?", "Deseja que eu busque na memória?", "Com sua autorização, eu consulto o Maestro.", "posso checar no Maestro"]) assert.ok(RE_PEDE_LEITURA.test(t), t);
  for (const t of ["Posso ajudar em algo mais?", "Quer que eu emita a ordem ao D1?", "Confirma que posso implantar?", "Consultei o Maestro: ORD-x em execução.", "A ordem foi verificada às 15:07."]) assert.ok(!RE_PEDE_LEITURA.test(t), t);
});
test("JN-08 conversa no limite de 30 mensagens: o pedido avisa onde ela começa (nada some calado)", () => {
  const conv = Array.from({ length: 30 }, (_, i) => ({ seq: 115 + i, autor: i % 2 ? "joana" : "solicitante", tipo: "x", texto: "m" + i }));
  assert.match(montarPedido({ ...CTX, conversa: conv }, PAINEL, undefined, EST).instructions, /A conversa acima começa na mensagem 115/);
  assert.doesNotMatch(montarPedido(CTX, PAINEL, undefined, EST).instructions, /A conversa acima começa/);
});
test("JN-09 sem o estado (função do banco ausente ou falha), a v1.8.2 continua respondendo como a v1.8.1, com o aviso", async () => {
  const m = respondeCom("Não consegui ler a ordem agora: a leitura da Central falhou."), d = dep(m, { estado: { status: 500, erro: "function public.joana_integral_estado does not exist" } });
  const r = await atender({ protocolo: CTX.protocolo, seq: 144 }, d); assert.equal(r.feito, true); assert.equal(r.estado, "indisponivel"); assert.match(m.vistos[0].instructions, /indisponível agora — não afirme ordem nem fase/);
});
