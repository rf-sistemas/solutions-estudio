// Regressão: a suíte da v1.8.2-r2 contra o núcleo da v1.8.3, sem encaminhador. Gerado por cópia, só o caminho muda.
// D1 · Joana integral v1.8.2 (TSK-20261225-DKWANV): estado operacional real antes do modelo, também sem ferramentas; nada de pedir autorização para ler.
// Sem rede, sem banco, sem custo: o modelo é simulado. Uso: node --test protocolo/joana-integral/v182/testes/v182.test.mjs
import { test } from "node:test"; import assert from "node:assert/strict";
import { montarPedido, responder, textoEstado, validade, instrucoes, RE_PEDE_LEITURA, SEM_FERRAMENTAS, INSTRUCOES_BASE } from "../../v183/funcao/nucleo.mjs";
import { atender } from "../../v183/funcao/atender.mjs";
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
// ---- r2 (ORD-20261225-A6992TN3; M-1 e M-2 do parecer D3 ORD-20261225-88HV5US6)
const comCurso = (x) => ({ ...EST, em_curso: [{ ...EST.em_curso[0], ...x }] });
const aberta = (i, x = {}) => ({ codigo: "ORD-20261225-AB" + String(i).padStart(3, "0"), para: "dev1-claude", tarefa: "TSK-20261223-PYGHAP", estado: "pendente", vencida: false, criada_em: new Date(Date.parse("2026-12-25T10:00:00Z") + i * 60e3).toISOString(), expira_em: "2026-12-25T23:00:00Z", ultima_fase: { fase: "emitida", em: "2026-12-25T10:00:00Z" }, ...x });
test("JN-10 M-2: ordem em curso vigente, vencida, sem prazo e sem informação de validade têm textos diferentes; a fase real fica em todos", () => {
  const vig = textoEstado(comCurso({ expira_em: "2026-12-25T20:00:00Z", vencida: false })), ven = textoEstado(comCurso({ expira_em: "2026-12-25T18:00:00Z", vencida: true }));
  console.log("JN-10 " + ven.split("\n")[1]);
  assert.match(vig, /ORDEM ATUAL ORD-20261225-85V8U8X5 .*válida até 25\/12\/2026 17:00 \(Bahia\)/); assert.doesNotMatch(vig, /VENCIDA/);
  assert.match(ven, /ORDEM VENCIDA ORD-20261225-85V8U8X5 \(venceu em 25\/12\/2026 15:00 \(Bahia\); não é ordem vigente, mas não foi encerrada na Central\) · fase real registrada: estado em_execucao · última fase execucao às 25\/12\/2026 14:57/); assert.doesNotMatch(ven, /ORDEM ATUAL/);
  assert.match(textoEstado(comCurso({ expira_em: null, vencida: false })), /ORDEM ATUAL .*sem prazo de validade registrado/); assert.match(textoEstado(EST), /ORDEM ATUAL .*validade não informada pela leitura/);
  // sem o campo vencida, ou com ele atrasado, vale a comparação com a hora da leitura (o limite exato já é vencida, como na Central)
  assert.equal(validade({ expira_em: EST.lido_em }, EST.lido_em), "vencida"); assert.equal(validade({ expira_em: "2026-12-25T18:00:00Z", vencida: false }, EST.lido_em), "vencida"); assert.equal(validade({}, EST.lido_em), "desconhecida");
});
test("JN-11 M-2: com uma vencida e uma vigente do mesmo desenvolvedor, a vigente vem primeiro e só ela é ATUAL", () => {
  const t = textoEstado({ ...EST, em_curso: [{ ...EST.em_curso[0], vencida: true, expira_em: "2026-12-25T18:00:00Z" }, { ...EST.em_curso[0], codigo: "ORD-20261225-VIGENTE1", vencida: false, expira_em: "2026-12-25T20:00:00Z" }] });
  assert.ok(t.indexOf("ORDEM ATUAL ORD-20261225-VIGENTE1") < t.indexOf("ORDEM VENCIDA ORD-20261225-85V8U8X5")); assert.ok(t.includes("ORDEM ATUAL ORD-20261225-VIGENTE1")); assert.equal(t.match(/ORDEM ATUAL/g).length, 1);
});
test("JN-12 M-2 no caminho rápido (ferramentas = false): o modelo recebe VENCIDA e a regra fase × validade antes de escrever", async () => {
  const m = respondeCom("A ORD-20261225-85V8U8X5 está em execução, mas venceu às 15:00."), d = dep(m, { estado: comCurso({ expira_em: "2026-12-25T18:00:00Z", vencida: true }) });
  const r = await atender({ protocolo: CTX.protocolo, seq: 144 }, d); assert.equal(r.feito, true); assert.deepEqual(m.vistos[0].tools, []);
  assert.match(m.vistos[0].instructions, /ORDEM VENCIDA ORD-20261225-85V8U8X5/); assert.match(m.vistos[0].instructions, /Fase e validade são coisas diferentes/);
});
test("JN-13 M-1: 20 abertas recentes, em qualquer ordem de chegada → as 8 vigentes mais novas e o aviso com o total; até 8, sem aviso", () => {
  const l = Array.from({ length: 20 }, (_, i) => aberta(i + 1)); l[19] = aberta(20, { vencida: true, expira_em: "2026-12-25T12:00:00Z" });
  const t = textoEstado({ ...EST, abertas_recentes: l, abertas_recentes_total: 20, abertas_recentes_vigentes: 19 }), cod = [...t.matchAll(/^- aberta (ORD-\S+)/gm)].map((x) => x[1]);
  assert.deepEqual(cod, [19, 18, 17, 16, 15, 14, 13, 12].map((i) => aberta(i).codigo)); assert.match(t, /LISTA DE ABERTAS INCOMPLETA: 8 de 20 .*, 19 delas não vencidas/);
  const c = textoEstado({ ...EST, abertas_recentes: l.slice(0, 8), abertas_recentes_total: 8, abertas_recentes_vigentes: 8 }); assert.doesNotMatch(c, /INCOMPLETA/); assert.equal(c.match(/^- aberta /gm).length, 8);
  assert.doesNotMatch(textoEstado({ ...EST, abertas_recentes_total: 0 }), /INCOMPLETA/);
});
test("JN-14 M-1: banco cortou (5 itens de 63) ou não informou o total (SQL anterior) → aviso; leitura falha → nenhum estado afirmado", () => {
  assert.match(textoEstado({ ...EST, abertas_recentes: [1, 2, 3, 4, 5].map((i) => aberta(i)), abertas_recentes_total: 63 }), /INCOMPLETA: 5 de 63/);
  assert.match(textoEstado(EST), /POSSIVELMENTE INCOMPLETA: a leitura não informou o total/);
  for (const x of [null, { status: 500, erro: "x" }, { ...EST, status: 503 }]) { const t = textoEstado(x); assert.match(t, /indisponível agora/); assert.doesNotMatch(t, /ORD-|ORDEM|nenhuma ordem|VENCIDA/); }
});
