// D1 · Joana integral v1.7 — continuidade: núcleo (painel ampliado, camada profunda), ferramentas do MCP e a tela "Memória da Joana".
// Sem rede, sem banco, sem custo. Uso: node --test protocolo/joana-integral/v17/testes/v17.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import vm from "node:vm";
import { montarPedido, textoPainel, escolherModelo, responder, INSTRUCOES_BASE } from "../funcao/nucleo.mjs";
import { montarPedido as montarV16 } from "../../v16/funcao/nucleo.mjs";

const RAIZ = new URL("../../../../", import.meta.url).pathname;
const CTX = { status: 200, ligada: true, modelo: "gpt-5.4-nano", esforco: "none", teto_dia_usd: 0.1, gasto_hoje_usd: 0, protocolo: "DEM-20261222-ABCDEFGH",
  projeto: "teste", situacao: "aberto", tarefas: [], memoria: [{ escopo: "global", tipo: "regra", texto: "Toda despesa nova precisa da aprovação do Renato." }],
  solicitante_nome: "Renato", seq: 3, conversa: [{ seq: 3, autor: "solicitante", tipo: "pedido", texto: "Oi Joana" }] };
const PAINEL = { status: 200, em: "2026-12-22T20:30:00Z", regras: [{ titulo: "Sistemas separados", texto: "MR, NAFS e RF não se misturam." }],
  maestro: { por_estado: { atribuida: 2 }, abertas: [], ultima_atualizacao: "2026-12-22T19:00:00Z" }, equipe: [], demandas: [],
  documentos: { lista: [{ chave: "arquitetura-atual", versao: 1, atualizado: "2026-12-12T16:35:00Z" }], arquitetura_atual: "Estúdio SOL v2: Motor, Joana por MCP, PTS." },
  projetos: [{ id: "mr", nome: "Sistema MR", versao: 473, ativo: true }, { id: "sol", nome: "Solutions Estúdio", versao: 5, ativo: true }],
  historico: [{ fonte: "maestro", ref: "ordem 12", tipo: "concluida", quem: "dev1-claude", texto: "RC5 implantada", em: "2026-12-22T20:05:00Z" }],
  memoria_pendente: 3, modelos: { rapido: "gpt-5.4-nano", profundo: null, esforco_profundo: "low" } };

test("V-01 a Joana do Estúdio sabe que é a mesma do ChatGPT e não finge lembrar o que não está na memória", () => {
  assert.match(INSTRUCOES_BASE, /MESMA Joana que atende o Renato no ChatGPT/); assert.match(INSTRUCOES_BASE, /sem fingir lembrar/);
});
test("V-02 painel ampliado: projetos, documentos (com aviso de data), linha do tempo e memória pendente entram no pedido", () => {
  const { instructions } = montarPedido(CTX, PAINEL);
  for (const t of ["Projetos: mr (Sistema MR v473); sol (Solutions Estúdio v5).", "arquitetura-atual (v1, 2026-12-12 16:35 UTC)", "pode estar desatualizado",
    "Estúdio SOL v2: Motor, Joana por MCP, PTS.", "Linha do tempo (14 dias", "maestro · ordem 12 · concluida · dev1-claude · RC5 implantada",
    "Memória pendente de aprovação do Renato: 3 itens (não valem até ele aprovar).", "Toda despesa nova precisa da aprovação do Renato."]) assert.ok(instructions.includes(t), t);
});
test("V-03 camada profunda DESLIGADA (padrão): tudo continua no modelo rápido, como na v1.6", () => {
  const ped = montarPedido({ ...CTX, conversa: [{ autor: "solicitante", texto: "Como o Maestro vai distribuir as tarefas do D3?" }] }, PAINEL);
  assert.equal(ped.model, "gpt-5.4-nano"); assert.equal(ped.reasoning.effort, "none");
});
test("V-04 camada profunda LIGADA: coordenação/estratégia ou pedido longo vai ao modelo maior; conversa simples fica no rápido", () => {
  const pn = { ...PAINEL, modelos: { rapido: "gpt-5.4-nano", profundo: "gpt-5.4-mini", esforco_profundo: "low" } };
  const c = (texto) => escolherModelo({ ...CTX, conversa: [{ autor: "solicitante", texto }] }, pn);
  for (const t of ["Como o Maestro vai distribuir as tarefas?", "Qual a prioridade do D3 amanhã?", "Me dá a estratégia para a NAFS", "x".repeat(401)]) assert.equal(c(t).camada, "profunda", t);
  for (const t of ["Oi Joana", "Obrigado!", "Recebeu o print?"]) assert.equal(c(t).camada, "rapida", t);
  assert.equal(montarPedido({ ...CTX, conversa: [{ autor: "solicitante", texto: "Qual a prioridade do D3?" }] }, pn).model, "gpt-5.4-mini");
});
test("V-05 compatível: sem painel o pedido é o da v1.6 (mesmo modelo, mesma entrada)", () => {
  const a = montarPedido(CTX), b = montarV16(CTX);
  assert.deepEqual({ ...a, instructions: "" }, { ...b, instructions: "" });
});
test("V-06 o custo é registrado com o modelo que REALMENTE respondeu (o teto diário continua valendo na camada profunda)", async () => {
  const usos = [];
  const pn = { ...PAINEL, modelos: { profundo: "gpt-5.4-mini", esforco_profundo: "low" } };
  const dep = { agora: () => Date.now(), sha256hex: async () => "a".repeat(64),
    rpc: async (fn, a) => { if (a?.op === "contexto") return { ...CTX, conversa: [{ autor: "solicitante", texto: "Como está o Maestro?" }] };
      if (fn === "joana_integral_painel") return pn; if (a?.op === "uso") usos.push(a.p.modelo); if (fn === "estudio_joana") return { status: 201 }; return { status: 200 }; },
    modelo: async function* (p) { yield { type: "response.output_text.delta", delta: "ok, " + p.model }; yield { type: "response.completed", response: { usage: { input_tokens: 1, output_tokens: 1 } } }; } };
  const r = await responder({ protocolo: CTX.protocolo, seq: 3 }, dep);
  assert.equal(r.feito, true); assert.deepEqual(usos, ["gpt-5.4-mini"]);
});
test("V-07 tamanho: com o painel ampliado o pedido continua pequeno (menos de 7 mil caracteres)", () => {
  assert.ok(montarPedido(CTX, PAINEL).instructions.length < 7000);
});

// ---- ferramentas do MCP (Joana do ChatGPT) ----
const ZOD = ["/opt/node-tools/node_modules/zod/index.js", "/opt/npm-tools/node_modules/zod/index.js", "/home/claude/joana-integral/node_modules/zod/index.js"].find(existsSync);
async function carregarContinuidade() {
  const src = readFileSync(RAIZ + "protocolo/joana-integral/v17/mcp-estudio-v22/joana-continuidade.ts", "utf8")
    .replace(/^type [^\n]+\n/gm, "").replace(/\(reg: Reg, z: any, memoria: Porta, painel: Porta\)/, "(reg, z, memoria, painel)")
    .replace(/ as const/g, "").replace(/\(r: any\)/g, "(r)").replace(/\(a\)/g, "(a)");
  return import("data:text/javascript;base64," + Buffer.from(src).toString("base64"));
}
const zFalso = new Proxy({}, { get: () => (..._a) => new Proxy({}, { get: (_t, k) => (k === "then" ? undefined : (..._b) => zFalso.string()) }) });
test("M-01 o servidor MCP ganha 5 ferramentas: ler, propor, transferir, pendentes e o mesmo painel; escrita só em propor e transferir", async () => {
  const { registrarContinuidade, FERRAMENTAS_CONTINUIDADE } = await carregarContinuidade();
  const regs = []; registrarContinuidade((nome, desc, schema, fn, escrita) => regs.push({ nome, desc, escrita: !!escrita, fn }), zFalso, async () => ({ status: 200 }), async () => ({ status: 200 }));
  assert.deepEqual(regs.map((r) => r.nome), [...FERRAMENTAS_CONTINUIDADE]);
  assert.deepEqual(regs.filter((r) => r.escrita).map((r) => r.nome), ["memoria_propor", "memoria_transferir"]);
  assert.match(regs[0].desc, /LEIA NO INÍCIO DE CADA CONVERSA/); assert.match(regs[1].desc, /PENDENTE até o Renato aprovar/);
});
test("M-02 cada ferramenta chama a porta certa e uma recusa do banco vira erro (nunca um sucesso falso)", async () => {
  const { registrarContinuidade } = await carregarContinuidade();
  const regs = {}, chamadas = [];
  registrarContinuidade((nome, _d, _s, fn) => (regs[nome] = fn), zFalso,
    async (op, p) => { chamadas.push(["memoria", op, p]); return op === "transferir" ? { status: 429, erro: "limite de 5 lotes por dia" } : { status: 200, itens: [] }; },
    async (op, p) => { chamadas.push(["painel", op, p]); return { status: 200, em: "x" }; });
  await regs.memoria_joana({ escopo: "projeto:mr" }); await regs.memoria_propor({ escopo: "global", tipo: "regra", texto: "abc" }); await regs.painel_solutions({});
  await assert.rejects(() => regs.memoria_transferir({ texto: "[global] fato: x" }), /limite de 5 lotes/);
  assert.deepEqual(chamadas.map((c) => c[0] + ":" + c[1]), ["memoria:ler", "memoria:propor", "painel:painel", "memoria:transferir"]);
  assert.deepEqual(chamadas[0][2], { escopo: "projeto:mr" });
});
test("M-03 a v22 é a v17 no ar + só a continuidade: o login MCP (uid) vai junto e os módulos da v17 ficam fixados no commit 916b55f", () => {
  const s = readFileSync(RAIZ + "protocolo/joana-integral/v17/mcp-estudio-v22/index.ts", "utf8");
  assert.match(s, /registrarContinuidade\(reg as any, z,/); assert.match(s, /joana_memoria_mcp", \{ op, p: \{ \.\.\.p, login_mcp: uid \} \}/);
  assert.equal((s.match(/raw\.githubusercontent\.com\/rf-sistemas\/solutions-estudio\/916b55facd3a19de0a9e8828d993780d8db20876\//g) || []).length, 11);
  assert.doesNotMatch(s, /from "\.\.\//); assert.equal((s.match(/from "\.\//g) || []).length, 1);
});

// ---- tela "Memória da Joana" ----
function carregarTela(respostas, chamadas) {
  const src = readFileSync(RAIZ + "paineis/estudio-memoria.js", "utf8");
  const janela = { document: { readyState: "complete", addEventListener() {} }, setTimeout: (f) => f(),
    fetch: async (url, o) => { const corpo = JSON.parse(o.body); chamadas.push({ url, h: o.headers, ...corpo }); const r = respostas(corpo.op, corpo.p); return { ok: true, status: 200, json: async () => r }; } };
  janela.window = janela; vm.createContext(janela);
  vm.runInContext("const MENU = [['painel','Painel'],['aprovacoes','Aprovações'],['equipe','Equipe']]; const I = {}; const VISTAS = {}; const CONFIG = { url: 'https://x.supabase.co', anon: 'anon-x' }; const sessao = { access_token: 'tok' }; let avisos = []; function aviso(t) { avisos.push(t); }", janela);
  vm.runInContext(src, janela); return janela;
}
test("T-01 a tela entra no menu logo depois de Aprovações e só fala com a porta do Renato, com o login dele", async () => {
  const ch = [], w = carregarTela(() => ({ status: 200, itens: [] }), ch);
  assert.deepEqual(JSON.parse(vm.runInContext("JSON.stringify(MENU.map((m) => m[0]))", w)), ["painel", "aprovacoes", "memoria", "equipe"]);
  assert.equal(vm.runInContext("typeof VISTAS.memoria", w), "function");
  await w.EstudioMemoria.porta("pendentes");
  assert.equal(ch[0].url, "https://x.supabase.co/rest/v1/rpc/joana_memoria_renato"); assert.equal(ch[0].h.Authorization, "Bearer tok"); assert.equal(ch[0].h.apikey, "anon-x");
});
test("T-02 recusa do banco (outro login) aparece como erro, nunca como sucesso", async () => {
  const w = carregarTela(() => ({ status: 403, erro: "só o Renato" }), []);
  await assert.rejects(() => w.EstudioMemoria.porta("pendentes"), /só o Renato/);
});
