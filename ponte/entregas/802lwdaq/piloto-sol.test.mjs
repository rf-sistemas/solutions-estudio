// ORD-20261218-802LWDAQ · testes do núcleo do piloto SOL (node --test localmente; deno test no runner da ponte).
import assert from "node:assert/strict";
import test from "node:test";
import { SOL, rotaDoPedido, tarefaDoPedido, regrasPiloto, conferirEscopo, propostaEscopo, entregaParaTela, podePublicar } from "./piloto-sol.mjs";

const AGORA = "2026-12-18T03:00:00Z";
const ID = "TSK-20261218-SOL001";
const D1 = { id: "dev1-claude", projetos: ["teste", "sol"], agentes: ["dev1-claude"], pode_humano: false, pode_orquestrar: false, ativo: true };
const ORD = "ORD-20261218-802LWDAQ";
const COMMIT = "a".repeat(40);
const ENT = { ramo: "entrega/ord-20261218-802lwdaq", commit: COMMIT, commit_remoto: COMMIT, arquivos: ["entregas/x/piloto-sol.mjs"], testes: { passou: true, total: 1 } };

test("P01 rota: SOL vai ao registro (D1), demais seguem o Motor", () => {
  assert.equal(rotaDoPedido({ id: "sol" }).rota, "registro");
  assert.equal(rotaDoPedido({ id: "mr" }).rota, "motor");
  assert.equal(rotaDoPedido(null).rota, "motor");
});

test("P02 pedido SOL vira envelope PTS 1.2 com escopo mínimo e sem selo", () => {
  const r = tarefaDoPedido({ projeto: "sol", texto: "Mostrar saldo da janela no painel\ndetalhes", pedido_id: 42 }, { id: ID, agora: AGORA });
  assert.equal(r.ok, true);
  const e = r.envelope;
  assert.equal(e.projeto.id, "sol"); assert.equal(e.projeto.ambiente, "homologacao"); assert.equal(e.projeto.dados_sensiveis, false);
  assert.equal(e.autoria.agente_responsavel.id, "dev1-claude"); assert.equal(e.autoria.revisor.id, "revisor-auto");
  assert.equal(e.permissoes.nivel, "executar_homologacao");
  assert.equal(e.tarefa.chave_idempotencia, "sol-pedido-42");
  assert.equal(e.tarefa.titulo, "SOL — Mostrar saldo da janela no painel");
  assert.equal(e.integridade, undefined);
  assert.deepEqual(regrasPiloto(e), []);
});

test("P03 negativos do pedido: outro projeto, vazio, longo, sensível, produção, id ruim", () => {
  for (const [p, opt, trecho] of [
    [{ projeto: "mr", texto: "x" }, { id: ID }, "fora do piloto"],
    [{ projeto: "iap", texto: "x" }, { id: ID }, "fora do piloto"],
    [{ projeto: "teste", texto: "x" }, { id: ID }, "fora do piloto"],
    [{ projeto: "sol", texto: "   " }, { id: ID }, "vazio"],
    [{ projeto: "sol", texto: "x".repeat(4001) }, { id: ID }, "4000"],
    [{ projeto: "sol", texto: "x", dados_sensiveis: true }, { id: ID }, "R-PTS-04"],
    [{ projeto: "sol", texto: "x", ambiente: "producao" }, { id: ID }, "homologação"],
    [{ projeto: "sol", texto: "x" }, { id: "TSK-1" }, "id de tarefa"],
  ]) {
    const r = tarefaDoPedido(p, opt);
    assert.equal(r.ok, false, JSON.stringify(p));
    assert.ok(r.erros.some((x) => x.includes(trecho)), `${trecho} em ${r.erros}`);
  }
  assert.equal(tarefaDoPedido(null).ok, false);
});

test("P04 regras: publicar para agente, revisor=executor, produção e outro projeto são recusados", () => {
  const base = tarefaDoPedido({ projeto: "sol", texto: "x" }, { id: ID, agora: AGORA }).envelope;
  const m = (f) => { const e = structuredClone(base); f(e); return regrasPiloto(e); };
  assert.ok(m((e) => (e.permissoes.nivel = "publicar")).some((x) => x.startsWith("R-PTS-01")));
  assert.ok(m((e) => (e.autoria.revisor.id = "dev1-claude")).some((x) => x.startsWith("R-PTS-02")));
  assert.ok(m((e) => (e.projeto.ambiente = "producao")).some((x) => x.includes("produção")));
  assert.ok(m((e) => (e.projeto.id = "mr")).some((x) => x.includes("projeto diferente")));
  assert.ok(m((e) => (e.complexidade.peso = 2)).some((x) => x.startsWith("R-PTS-11")));
});

test("P05 escopo: D1 com sol pode ler/nota/fase/entregar no ramo da ordem", () => {
  assert.deepEqual(conferirEscopo(D1, { acao: "ler", projeto: "sol" }), { ok: true });
  assert.deepEqual(conferirEscopo(D1, { acao: "entregar", projeto: "sol", ambiente: "homologacao", nivel: "executar_homologacao", ramo: "entrega/ord-20261218-802lwdaq", ordem: ORD, por: "dev1-claude" }), { ok: true });
});

test("P06 escopo NEGATIVO: outros projetos, cliente, produção, ações humanas, ramos proibidos, outro ator", () => {
  const casos = [
    [D1, { acao: "ler", projeto: "mr" }, "fora da homologação"],
    [D1, { acao: "ler", projeto: "iap" }, "fora do escopo"],
    [{ ...D1, projetos: ["teste"] }, { acao: "ler", projeto: "sol" }, "fora do escopo"],   // escopo de hoje (só teste) recusa sol
    [D1, { acao: "ler", projeto: "sol", ambiente: "producao" }, "proibido"],
    [D1, { acao: "publicar", projeto: "sol" }, "só humana"],
    [D1, { acao: "merge", projeto: "sol" }, "só humana"],
    [D1, { acao: "decidir", projeto: "sol" }, "só humana"],
    [D1, { acao: "mudar_permissao", projeto: "sol" }, "só humana"],
    [D1, { acao: "entregar", projeto: "sol", nivel: "publicar" }, "acima"],
    [D1, { acao: "entregar", projeto: "sol", ramo: "main" }, "proibido"],
    [D1, { acao: "entregar", projeto: "sol", ramo: "ponte-agentes" }, "proibido"],
    [D1, { acao: "entregar", projeto: "sol", ramo: "od015" }, "proibido"],
    [D1, { acao: "entregar", projeto: "sol", ramo: "estudio/p12" }, "padrão"],
    [D1, { acao: "entregar", projeto: "sol", ramo: "entrega/ord-20261218-aaaaaaaa", ordem: ORD }, "outra ordem"],
    [D1, { acao: "nota", projeto: "sol", por: "desenvolvedor-3" }, "não pertence"],
    [D1, { acao: "apagar", projeto: "sol" }, "desconhecida"],
    [{ ...D1, pode_humano: true }, { acao: "ler", projeto: "sol" }, "poder humano"],
    [{ ...D1, pode_orquestrar: true }, { acao: "ler", projeto: "sol" }, "orquestrar"],
    [{ ...D1, ativo: false }, { acao: "ler", projeto: "sol" }, "inativo"],
    [null, { acao: "ler", projeto: "sol" }, "inativo"],
  ];
  for (const [e, op, trecho] of casos) {
    const r = conferirEscopo(e, op);
    assert.equal(r.ok, false, JSON.stringify(op));
    assert.ok(r.motivo.includes(trecho), `${trecho} ⊄ ${r.motivo}`);
  }
});

test("P07 proposta de escopo: só acrescenta sol; recusa estado inesperado; idempotente", () => {
  const p = propostaEscopo({ "dev1-claude": { projetos: ["teste"], agentes: ["dev1-claude"] }, "revisor-auto": { projetos: ["teste"], agentes: ["revisor-auto"] } });
  assert.deepEqual(p.map((x) => [x.id, x.acao, x.projetos_depois]), [["dev1-claude", "acrescentar", ["teste", "sol"]], ["revisor-auto", "acrescentar", ["teste", "sol"]]]);
  assert.deepEqual(p[0].agentes, ["dev1-claude"]);
  assert.equal(propostaEscopo({ "dev1-claude": { projetos: ["teste", "sol"] } })[0].acao, "nenhuma");
  assert.equal(propostaEscopo({ "dev1-claude": { projetos: ["teste", "mr"] } })[0].acao, "recusar");
  assert.equal(propostaEscopo({ "dev1-claude": { projetos: ["teste"], pode_humano: true } })[0].acao, "recusar");
  assert.equal(propostaEscopo({})[0].acao, "nenhuma");
});

test("P08 entrega para a tela: válida fica aguardando auditoria, sem botão de aprovar", () => {
  const r = entregaParaTela(ENT, ORD);
  assert.equal(r.ok, true);
  assert.equal(r.tela.estado, "aguardando_auditoria");
  assert.equal(r.tela.botao_aprovar, false);
  assert.equal(r.tela.previa, `https://github.com/${SOL.repo}/compare/main...entrega/ord-20261218-802lwdaq`);
  assert.equal(entregaParaTela({ ...ENT, testes: { passou: false } }, ORD).tela.estado, "testes_falharam");
});

test("P09 entrega NEGATIVA: ramo de outra ordem, commit curto, GitHub divergente, sem testes, publicado", () => {
  for (const [mud, trecho] of [
    [{ ramo: "main" }, "ramo"], [{ commit: "abc1234", commit_remoto: "abc1234" }, "40"], [{ commit_remoto: "b".repeat(40) }, "diferente"],
    [{ arquivos: [] }, "arquivos"], [{ testes: undefined }, "testes"], [{ publicado: true }, "publica"], [{ merge: true }, "merge"],
  ]) {
    const r = entregaParaTela({ ...ENT, ...mud }, ORD);
    assert.equal(r.ok, false, JSON.stringify(mud));
    assert.ok(r.erros.some((x) => x.includes(trecho)), `${trecho} ⊄ ${r.erros}`);
  }
  assert.equal(entregaParaTela(ENT, "ORD-x").ok, false);
});

test("P10 publicar exige testes + parecer D3 do mesmo commit + Renato com passkey do mesmo commit", () => {
  const parecer = { por: "desenvolvedor-3", resultado: "aprovado", commit: COMMIT };
  const aprovacao = { tipo: "humano", por: "renato.couto", passkey: true, commit: COMMIT };
  assert.deepEqual(podePublicar({ entrega: ENT, parecer, aprovacao }), { ok: true });
  const neg = [
    [{ entrega: { ...ENT, testes: { passou: false } }, parecer, aprovacao }, "testes"],
    [{ entrega: ENT, aprovacao }, "parecer"],
    [{ entrega: ENT, parecer: { ...parecer, por: "revisor-auto" }, aprovacao }, "parecer"],
    [{ entrega: ENT, parecer: { ...parecer, commit: "b".repeat(40) }, aprovacao }, "outro commit"],
    [{ entrega: ENT, parecer }, "Renato"],
    [{ entrega: ENT, parecer, aprovacao: { ...aprovacao, tipo: "agente", por: "dev1-claude" } }, "Renato"],
    [{ entrega: ENT, parecer, aprovacao: { ...aprovacao, tipo: "agente" } }, "Renato"],   // agente usando o nome do Renato
    [{ entrega: ENT, parecer, aprovacao: { ...aprovacao, por: "joana" } }, "Renato"],
    [{ entrega: ENT, parecer, aprovacao: { ...aprovacao, passkey: false } }, "passkey"],
    [{ entrega: ENT, parecer, aprovacao: { ...aprovacao, commit: "c".repeat(40) } }, "outro commit"],
  ];
  for (const [arg, trecho] of neg) { const r = podePublicar(arg); assert.equal(r.ok, false); assert.ok(r.motivo.includes(trecho), `${trecho} ⊄ ${r.motivo}`); }
  assert.equal(podePublicar().ok, false);
});
