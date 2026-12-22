// D4 · unidade do coordenador proximoPasso (sem banco): cada etapa do ciclo, retomada, vencimento, limite de rodadas e parecer.
// 4ª missão: histórico completo da tarefa (H-2), vínculo verificável V-1..V-6 e APROVADO só ao Renato (H-6), com contraprovas.
import { test } from "node:test";
import assert from "node:assert/strict";
import { proximoPasso, lerParecer, lerEntrega, lerParecerVinculado, D1, D3 } from "../coordenacao/proximo-passo.mjs";
import { tique } from "../coordenacao/laco.mjs";
import { entrega, parecer, sha40, AUTORIA_OK, REPO, RAMO } from "./apoio/vinculo.mjs";

const AGORA = new Date("2026-12-20T15:00:00Z"), TSK = "TSK-20261220-CICLO1";
const h = (n) => new Date(AGORA.getTime() + n * 3600e3).toISOString();
let id = 0;
const o = (para, tipo, fin, estado, det = null, extra = {}) => ({ id: ++id, codigo: "ORD-" + id, para, tipo, tarefa: TSK, texto: `[finalidade: ${fin}] x`, estado,
  criada_em: h(-3 + id * 0.1), expira_em: h(5), atividade: det === null ? [] : [{ fase: "conclusao", detalhe: det, em: h(-1) }], ...extra });
const comHistorico = (ordens, t = TSK, completo = true) => ({ ordens, canais: [], historico: { projeto: "sol", repositorios: ["rf-sistemas/solutions-estudio"], tarefa: t, completo, total: ordens.length } });
const passo = (ordens, opc) => proximoPasso(comHistorico(ordens), TSK, AGORA, { autoria: AUTORIA_OK, aceitarSemEd25519: true, ...opc });
// uma rodada vinculada: D1 entrega o commit 'marca'; o D3 audita ESSA entrega e dá o veredito
const d1 = (fin, marca, estado = "concluida") => o(D1, "executar", fin, estado, estado === "concluida" ? entrega(marca) : null);
const d3 = (n, exec, marca, veredito = null, opcP = {}) => {
  const x = o(D3, "auditar", `auditoria-${n}`, veredito ? "concluida" : "recebida", null,
    { texto: `[finalidade: auditoria-${n}] AUDITAR ENTREGA: repo=${REPO} ramo=${RAMO} commit=${sha40(marca)} execucao=${exec.codigo} — x` });
  if (veredito) x.atividade = [{ fase: "conclusao", detalhe: parecer(veredito, x.codigo, x.texto, opcP), em: h(-1) }];
  else x.atividade = [{ fase: "recebida", em: h(-0.5) }];
  return x;
};

test("K-1 sem ordem → emitir executar ao D1 com a marca de finalidade", () => {
  const p = passo([]); assert.equal(p.acao, "emitir"); assert.deepEqual(p.ordem, { para: D1, tipo: "executar", tarefa: TSK, texto: "[finalidade: execucao] " });
});
test("K-2 cada etapa do ciclo até o fim (com vínculo)", () => {
  const e1 = o(D1, "executar", "execucao", "acionada"); const L = [e1];
  assert.equal(passo(L).etapa, "2-aguardar-d1");
  L[0] = { ...e1, estado: "concluida", atividade: [{ fase: "conclusao", detalhe: entrega("v1"), em: h(-1) }] };
  let p = passo(L); assert.equal(p.etapa, "3-encaminhar-d3"); assert.match(p.ordem.texto, new RegExp(`AUDITAR ENTREGA: repo=${REPO} ramo=\\S+ commit=${sha40("v1")} execucao=${e1.codigo}`), "V-2");
  const a1 = d3(1, L[0], "v1"); L.push(a1); assert.equal(passo(L).etapa, "4-aguardar-d3");
  assert.equal(passo([L[0], { ...a1, atividade: [{ fase: "recebida", em: h(-3) }] }]).etapa, "sessao-parada", "recebida sem fase há 3 h = sessão parada");
  L[1] = d3(1, L[0], "v1", "CORRIGIR");
  p = passo(L); assert.equal(p.etapa, "5-devolver-d1"); assert.equal(p.ordem.texto, "[finalidade: correcao-1] "); assert.equal(p.referencia, L[1].codigo);
  L.push(d1("correcao-1", "v2"));
  p = passo(L); assert.equal(p.etapa, "3-encaminhar-d3"); assert.equal(p.rodada, 2); assert.match(p.ordem.texto, /^\[finalidade: auditoria-2\] AUDITAR ENTREGA/);
  L.push(d3(2, L[2], "v2", "APROVADO"));
  p = passo(L); assert.equal(p.acao, "levar_ao_renato"); assert.equal(p.historico.length, 4);
});
test("K-3 vencida não anda o ciclo: a Joana reemite (uma vez)", () => {
  const L = [o(D1, "executar", "execucao", "pendente", null, { expira_em: h(-1) })];
  const p = passo(L); assert.equal(p.acao, "emitir"); assert.match(p.motivo, /venceu/);
  L.push(o(D1, "executar", "execucao", "pendente")); assert.equal(passo(L).acao, "aguardar");
});
test("K-4 impedida → resolver (retomar ou decisão); retomada volta a aguardar", () => {
  const L = [o(D1, "executar", "execucao", "impedida", null, { atividade: [{ fase: "impedimento", detalhe: "sem acesso", em: h(-1) }] })];
  const p = passo(L); assert.equal(p.acao, "resolver_impedimento"); assert.match(p.motivo, /sem acesso/); assert.equal(p.opcoes.length, 2);
  L[0] = { ...L[0], estado: "pendente" }; assert.equal(passo(L).acao, "aguardar");
});
test("K-5 limite de rodadas → decisão do Renato", () => {
  const L = []; for (let r = 1; r <= 3; r++) { const x = d1(r === 1 ? "execucao" : `correcao-${r - 1}`, "r" + r); L.push(x); L.push(d3(r, x, "r" + r, "CORRIGIR")); }
  assert.equal(passo(L).acao, "pedir_decisao");
  assert.equal(passo(L.slice(0, 4)).etapa, "5-devolver-d1");
  L.push(d1("correcao-3", "r4")); assert.equal(passo(L).acao, "pedir_decisao");
  assert.equal(passo(L.slice(0, 5), { maxRodadas: 5 }).etapa, "3-encaminhar-d3");
});
test("K-6 parecer ilegível → decisão; leitura do parecer é estrita no início", () => {
  assert.equal(passo([d1("execucao", "a"), o(D3, "auditar", "auditoria-1", "concluida", "aprovo")]).acao, "pedir_decisao");
  assert.equal(lerParecer("  PARECER: corrigir — itens"), "CORRIGIR"); assert.equal(lerParecer("ver PARECER: APROVADO"), null); assert.equal(lerParecer(null), null);
});
test("K-7 ordens de outra tarefa, informar/parar e controle não confundem o ciclo", () => {
  const L = [d1("execucao", "k7"), { ...o(D1, "executar", "execucao", "pendente"), tarefa: "TSK-20261220-OUTRA1" },
    o(D1, "informar", "informar", "pendente"), { ...o(D1, "controle", "controle", "concluida"), classe: "reabrir" }];
  assert.equal(passo(L).etapa, "3-encaminhar-d3");
});
test("K-8 recuperação: pendente válida retomável → 'retomar' a mesma ordem (nunca emitir outra); sem retomável → aguardar", () => {
  const L = [o(D1, "executar", "execucao", "pendente")];
  const p = passo(L, { retomaveis: [{ codigo: L[0].codigo, id: 77, pode_retomar: true }] });
  assert.equal(p.acao, "retomar"); assert.equal(p.id, 77); assert.equal(p.referencia, L[0].codigo);
  assert.equal(passo(L, { retomaveis: [{ codigo: L[0].codigo, id: 77, pode_retomar: false, motivo: "intervalo" }] }).acao, "aguardar");
});

// ---------------- 4ª missão ----------------
test("H2-1 histórico: sem a marca de histórico completo DA MESMA tarefa, falha fechado (nunca manda reexecutar); contraprova com a marca", () => {
  const L = [d1("execucao", "h"), d3(1, { codigo: "ORD-1" }, "h", "CORRIGIR")];
  L[1] = d3(1, L[0], "h", "CORRIGIR");
  const ok = passo(L); assert.equal(ok.etapa, "5-devolver-d1");
  for (const [painel, nome] of [[{ ordens: L }, "painel sem marca (o painel de 3 dias)"], [comHistorico(L, "TSK-20261220-OUTRA1"), "histórico de outra tarefa"], [comHistorico(L, TSK, false), "histórico truncado"]]) {
    const p = proximoPasso(painel, TSK, AGORA, { autoria: AUTORIA_OK, aceitarSemEd25519: true });
    assert.equal(p.etapa, "historico-incompleto", nome); assert.equal(p.acao, "pedir_decisao", nome);
  }
  // contraprova do defeito S-2 do D3: o MESMO ciclo sem as ordens antigas (como o painel de 3 dias devolve) recomeçaria do zero
  assert.equal(proximoPasso({ ordens: [] }, TSK, AGORA, { exigirHistorico: false }).etapa, "1-emitir-d1", "contraprova: sem a trava, o ciclo antigo some e manda reexecutar");
});
test("V1-1 conclusão do D1 sem a linha ENTREGA → decisão; com a linha → auditar leva repo/ramo/commit/execução (V-2)", () => {
  assert.equal(passo([o(D1, "executar", "execucao", "concluida", "ENTREGA: commit abc123")]).etapa, "entrega-sem-vinculo", "formato antigo (sem repo/ramo/sha40) não vale");
  assert.equal(lerEntrega("x\nENTREGA: repo=a/b ramo=r commit=" + sha40(1) + "\ny").commit, sha40(1));
  assert.equal(lerEntrega("ENTREGA: repo=a/b ramo=r commit=abc"), null, "commit precisa de 40 hex");
  const e = d1("execucao", "v1"), p = passo([e]);
  assert.equal(p.etapa, "3-encaminhar-d3"); assert.deepEqual(p.entrega, { repo: REPO, ramo: RAMO, commit: sha40("v1") });
  assert.match(p.ordem.texto, new RegExp(`execucao=${e.codigo}`));
});
test("V4-1 nenhum parecer aprova entrega diferente da auditada (o S-3 do D3) — e contraprova", () => {
  const e = d1("execucao", "1111111");
  const base = (pv) => [e, pv];
  // S-3: a ordem manda auditar o commit da entrega, o D3 conclui APROVADO sobre OUTRO commit
  const outro = d3(1, e, "1111111", "APROVADO", { commit: sha40("9999999") });
  let p = passo(base(outro)); assert.equal(p.etapa, "parecer-divergente"); assert.match(p.motivo, /nenhum parecer aprova entrega diferente/);
  // parecer que cita outra ordem
  const a = d3(1, e, "1111111"); a.estado = "concluida"; a.atividade = [{ fase: "conclusao", detalhe: parecer("APROVADO", "ORD-999", a.texto) }];
  assert.equal(passo(base(a)).etapa, "parecer-divergente");
  // parecer no formato antigo (só o prefixo)
  const v = d3(1, e, "1111111"); v.estado = "concluida"; v.atividade = [{ fase: "conclusao", detalhe: "PARECER: APROVADO (auditei o commit 9999999 de outro ramo)" }];
  assert.equal(passo(base(v)).etapa, "parecer-divergente");
  // ordem auditar que aponta commit que NÃO é a entrega mais recente do D1
  const velha = d3(1, e, "commit-antigo", "APROVADO");
  assert.match(passo(base(velha)).motivo, /não é a entrega mais recente/);
  // ordem auditar sem a linha AUDITAR ENTREGA
  const sem = o(D3, "auditar", "auditoria-1", "concluida"); sem.atividade = [{ fase: "conclusao", detalhe: parecer("APROVADO", sem.codigo, "", { commit: sha40("1111111") }) }];
  assert.match(passo(base(sem)).motivo, /AUDITAR ENTREGA/);
  // contraprova: tudo casando → leva ao Renato
  assert.equal(passo(base(d3(1, e, "1111111", "APROVADO"))).acao, "levar_ao_renato");
  assert.equal(lerParecerVinculado("PARECER: APROVADO ordem=ORD-1 commit=" + sha40(1)), null, "V-3 exige parecer=…@sha40/caminho e sha256");
});
test("V5-1 autenticidade Ed25519: sem conferência → 'conferir'; não autenticado → decisão; autenticado → Renato; transição explícita (até o T3)", () => {
  const e = d1("execucao", "a5"), a = d3(1, e, "a5", "APROVADO"), L = [e, a];
  const estrito = (aut) => passo(L, { aceitarSemEd25519: false, autenticidade: aut });
  assert.equal(estrito(undefined).acao, "conferir"); assert.equal(estrito(undefined).conferir.codigo, a.codigo);
  assert.equal(estrito({ [a.codigo]: { autenticado: false, motivo: "sem registro" } }).etapa, "parecer-nao-autenticado");
  const ok = estrito({ [a.codigo]: { autenticado: true } }); assert.equal(ok.acao, "levar_ao_renato"); assert.equal(ok.autenticado, true);
  const tr = passo(L); assert.equal(tr.acao, "levar_ao_renato"); assert.equal(tr.autenticado, false, "na transição fica marcado como NÃO autenticado");
  const c = [e, d3(1, e, "a5", "CORRIGIR")];
  assert.equal(passo(c, { aceitarSemEd25519: false, autenticidade: { [c[1].codigo]: { autenticado: false } } }).acao, "pedir_decisao", "CORRIGIR não autenticado também não move o ciclo no modo estrito");
});
test("V6-1 conflito de interesse: entrega com commit do D3 não vai ao D3; autoria não verificada → decisão; sem porta → 'conferir'", () => {
  const L = [d1("execucao", "a6")];
  assert.equal(passo(L, { autoria: {} }).acao, "conferir");
  assert.equal(passo(L, { autoria: { [sha40("a6")]: { verificado: true, d3: true, commits: ["0316ba8"] } } }).etapa, "conflito-de-interesse");
  assert.equal(passo(L, { autoria: { [sha40("a6")]: { verificado: false, motivo: "repositório inacessível" } } }).etapa, "autoria-nao-verificada");
  assert.equal(passo(L, { autoria: { [sha40("a6")]: { verificado: true, d3: false } } }).etapa, "3-encaminhar-d3", "contraprova");
});
test("H6-1 APROVADO nunca tem consequência automática: só leva ao Renato, em qualquer modo", () => {
  const e = d1("execucao", "h6"), a = d3(1, e, "h6", "APROVADO");
  for (const opc of [{}, { aceitarSemEd25519: false, autenticidade: { [a.codigo]: { autenticado: true } } }]) {
    const p = passo([e, a], opc); assert.equal(p.acao, "levar_ao_renato"); assert.equal(p.consequencia_automatica, false);
  }
});
test("L-1 laço: resolve 'conferir' pelas portas e recalcula; sem porta, vai ao humano (nunca segue sozinho)", async () => {
  const e = d1("execucao", "l1"), a = d3(1, e, "l1", "APROVADO");
  const base = { historico: () => comHistorico([e, a]), situacao: () => ({}), retomaveis: () => [], emitir: () => assert.fail("não emite"), retomar: () => assert.fail("não retoma") };
  const com = await tique({ ...base, autenticidade: async () => ({ autenticado: true }), autoria: async () => ({ verificado: true, d3: false }) }, [TSK], { agora: () => AGORA });
  assert.equal(com.paraHumano[0].acao, "levar_ao_renato");
  const sem = await tique(base, [TSK], { agora: () => AGORA });
  assert.equal(sem.paraHumano[0].acao, "pedir_decisao"); assert.match(sem.paraHumano[0].motivo, /sem porta/);
  const falsa = await tique({ ...base, autenticidade: async () => ({ autenticado: false }) }, [TSK], { agora: () => AGORA });
  assert.equal(falsa.paraHumano[0].etapa, "parecer-nao-autenticado");
  const so = await tique({ ...base, historico: undefined, painel: () => ({ ordens: [e, a] }) }, [TSK], { agora: () => AGORA, aceitarSemEd25519: true });
  assert.equal(so.paraHumano[0].etapa, "historico-incompleto", "sem a porta do histórico, o laço não decide sobre o painel de 3 dias");
});
