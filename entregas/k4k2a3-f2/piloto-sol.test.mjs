// K4K2A3 (F2) · testes do núcleo endurecido (supabase/functions/pts-hml/piloto-sol.mjs). P01–P10 = os 10 do ef7ae54, ajustados só
// onde o parecer D3 mudou a regra (P-2, P-4, P-5, P-7, P-10); P11–P20 = negativos novos (sondas A1–A15 e D18 do D3).
import assert from "node:assert/strict";
import test from "node:test";
import { SOL, rotaDoPedido, tarefaDoPedido, regrasPiloto, conferirEscopo, propostaEscopo, entregaParaTela, podePublicar, conferirPublicacao, PUBLICACAO_SOL_LIGADA } from "../../supabase/functions/pts-hml/piloto-sol.mjs";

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
  const r = tarefaDoPedido({ projeto: "sol", texto: "Mostrar saldo da janela no painel\ndetalhes", pedido_id: "ped-00000042" }, { id: ID, agora: AGORA });
  assert.equal(r.ok, true);
  const e = r.envelope;
  assert.equal(e.projeto.id, "sol"); assert.equal(e.projeto.ambiente, "homologacao"); assert.equal(e.projeto.dados_sensiveis, false);
  assert.equal(e.autoria.agente_responsavel.id, "dev1-claude"); assert.equal(e.autoria.revisor.id, "revisor-auto");
  assert.equal(e.permissoes.nivel, "executar_homologacao");
  assert.equal(e.tarefa.chave_idempotencia, "sol-pedido-ped-00000042");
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
  const base = tarefaDoPedido({ projeto: "sol", texto: "x", pedido_id: "ped-00000001" }, { id: ID, agora: AGORA }).envelope;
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
  assert.equal(propostaEscopo({ "dev1-claude": { projetos: ["teste", "sol"], agentes: ["dev1-claude"] } })[0].acao, "nenhuma");
  assert.equal(propostaEscopo({ "dev1-claude": { projetos: ["teste", "mr"], agentes: ["dev1-claude"] } })[0].acao, "recusar");
  assert.equal(propostaEscopo({ "dev1-claude": { projetos: ["teste"], pode_humano: true } })[0].acao, "recusar");
  assert.equal(propostaEscopo({})[0].acao, "nenhuma");
});

test("P08 entrega para a tela: válida fica aguardando auditoria, sem botão de aprovar", () => {
  const r = entregaParaTela(ENT, ORD);
  assert.equal(r.ok, true);
  assert.equal(r.tela.estado, "aguardando_auditoria");
  assert.equal(r.tela.botao_aprovar, false);
  assert.equal(r.tela.previa, `https://github.com/${SOL.repo}/compare/main...entrega/ord-20261218-802lwdaq`);
  assert.equal(entregaParaTela({ ...ENT, testes: { passou: false, total: 3 } }, ORD).tela.estado, "testes_falharam");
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

const REM = { lido_pelo_servidor: true, ramo: ENT.ramo, commit: COMMIT };
const PAR = { origem: "registro", emissor: "d3-hml", por: "desenvolvedor-3", resultado: "aprovado", commit: COMMIT };
const APR = { tipo: "humano", por: "renato.couto", commit: COMMIT, passkey: { verificada_pelo_servidor: true, commit: COMMIT } };
test("P10 (P-2) publicar: condições só com prova do servidor; MESMO com todas cumpridas, a publicação fica BLOQUEADA nesta fase", () => {
  assert.deepEqual(conferirPublicacao({ entrega: ENT, remoto: REM, parecer: PAR, aprovacao: APR }), []);
  const r = podePublicar({ entrega: ENT, remoto: REM, parecer: PAR, aprovacao: APR });
  assert.equal(PUBLICACAO_SOL_LIGADA, false); assert.equal(r.ok, false); assert.equal(r.condicoes_cumpridas, true); assert.match(r.motivo, /bloqueada nesta fase/);
  assert.equal(podePublicar.length, 0, "podePublicar não aceita parâmetro que ligue a publicação");
  const neg = [
    [{ entrega: { ...ENT, testes: { passou: false, total: 1 } } }, "testes"],
    [{ entrega: { ...ENT, commit: undefined } }, "40 hex"],                                 // A8: commits ausentes
    [{ entrega: { ...ENT, ramo: "main" } }, "padrão"],                                       // A10: ramo main
    [{ remoto: undefined }, "GitHub"], [{ remoto: { ...REM, lido_pelo_servidor: false } }, "GitHub"], [{ remoto: { ...REM, commit: "b".repeat(40) } }, "GitHub"],
    [{ parecer: undefined }, "parecer"], [{ parecer: { ...PAR, emissor: "dev1-claude" } }, "d3-hml"], [{ parecer: { ...PAR, origem: "declarado" } }, "d3-hml"],
    [{ parecer: { ...PAR, por: "revisor-auto" } }, "d3-hml"], [{ parecer: { ...PAR, resultado: "reprovado" } }, "não aprova"], [{ parecer: { ...PAR, commit: "b".repeat(40) } }, "outro commit"],
    [{ aprovacao: undefined }, "Renato"], [{ aprovacao: { ...APR, tipo: "agente" } }, "Renato"], [{ aprovacao: { ...APR, por: "joana" } }, "Renato"],
    [{ aprovacao: { ...APR, passkey: true } }, "não verificada"],                            // A9: passkey "qualquer valor verdadeiro"
    [{ aprovacao: { ...APR, passkey: { verificada_pelo_servidor: true, commit: "c".repeat(40) } } }, "outro commit"],
    [{ aprovacao: { ...APR, commit: "c".repeat(40) } }, "outro commit"],
  ];
  for (const [mud, trecho] of neg) {
    const f = conferirPublicacao({ entrega: ENT, remoto: REM, parecer: PAR, aprovacao: APR, ...mud });
    assert.ok(f.some((x) => x.includes(trecho)), `${trecho} ⊄ ${f} (${JSON.stringify(mud).slice(0, 60)})`);
  }
  assert.equal(podePublicar().ok, false);
});

test("P11 (P-4) escopo fecha quando falta campo: nível desconhecido/ausente, entregar sem ramo/ordem/ator, ativo indefinido", () => {
  const casos = [
    [D1, { acao: "entregar", projeto: "sol", nivel: "admin", ramo: "entrega/ord-20261218-802lwdaq", ordem: ORD, por: "dev1-claude" }, "desconhecido"],
    [D1, { acao: "entregar", projeto: "sol", nivel: "PUBLICAR", ramo: "entrega/ord-20261218-802lwdaq", ordem: ORD, por: "dev1-claude" }, "desconhecido"],
    [D1, { acao: "entregar", projeto: "sol", ramo: "entrega/ord-20261218-802lwdaq", ordem: ORD, por: "dev1-claude" }, "exige"],
    [D1, { acao: "entregar", projeto: "sol", nivel: "executar_homologacao", ordem: ORD, por: "dev1-claude" }, "exige"],
    [D1, { acao: "entregar", projeto: "sol", nivel: "executar_homologacao", ramo: "entrega/ord-20261218-802lwdaq", por: "dev1-claude" }, "exige"],
    [D1, { acao: "entregar", projeto: "sol", nivel: "executar_homologacao", ramo: "entrega/ord-20261218-802lwdaq", ordem: ORD }, "exige"],
    [D1, { acao: "entregar", projeto: "sol", nivel: "executar_homologacao", ramo: "entrega/ord-20261218-802lwdaq", ordem: "ord-20261218-802lwdaq", por: "dev1-claude" }, "ordem inválida"],
    [D1, { projeto: "sol" }, "desconhecida"],
    [{ ...D1, ativo: undefined }, { acao: "ler", projeto: "sol" }, "inativo"],
    [{ ...D1, ativo: "sim" }, { acao: "ler", projeto: "sol" }, "inativo"],
    [D1, { acao: "ler", projeto: "sol", ambiente: "" }, "proibido"],
  ];
  for (const [e, op, trecho] of casos) { const r = conferirEscopo(e, op); assert.equal(r.ok, false, JSON.stringify(op)); assert.ok(r.motivo.includes(trecho), `${trecho} ⊄ ${r.motivo}`); }
});

test("P12 (P-4 + D18) regras: nível desconhecido, executor ≠ dev1-claude, revisor ≠ revisor-auto, executor humano", () => {
  const base = tarefaDoPedido({ projeto: "sol", texto: "x", pedido_id: "ped-00000001" }, { id: ID, agora: AGORA }).envelope;
  const m = (f) => { const e = structuredClone(base); f(e); return regrasPiloto(e); };
  assert.ok(m((e) => (e.permissoes.nivel = "admin")).some((x) => x.includes("desconhecido")));
  assert.ok(m((e) => delete e.permissoes.nivel).some((x) => x.includes("desconhecido")));
  assert.ok(m((e) => (e.autoria.agente_responsavel.id = "desenvolvedor-2")).some((x) => x.includes("executor deve ser dev1-claude")));   // D18
  assert.ok(m((e) => (e.autoria.revisor.id = "desenvolvedor-3")).some((x) => x.includes("revisor deve ser revisor-auto")));
  assert.ok(m((e) => (e.autoria.agente_responsavel.tipo = "humano")).some((x) => x.includes("tem de ser agente")));
  assert.ok(m((e) => delete e.projeto.ambiente).some((x) => x.includes("homologacao")));
});

test("P13 (P-5) entrega: sem commit_remoto, testes.total 0/ausente, caminho com .. ou absoluto → recusada", () => {
  for (const [mud, trecho] of [
    [{ commit_remoto: undefined }, "commit_remoto ausente"], [{ testes: { passou: true, total: 0 } }, "total"], [{ testes: { passou: true } }, "total"],
    [{ arquivos: ["../x"] }, "inválido"], [{ arquivos: ["/etc/x"] }, "inválido"], [{ arquivos: ["a/../../b"] }, "inválido"], [{ arquivos: [""] }, "inválido"],
  ]) { const r = entregaParaTela({ ...ENT, ...mud }, ORD); assert.equal(r.ok, false, JSON.stringify(mud)); assert.ok(r.erros.some((x) => x.includes(trecho)), `${trecho} ⊄ ${r.erros}`); }
});

test("P14 (P-5) caminhos sensíveis marcam auditoria de segurança; a tela nunca liga aprovar nem publicar", () => {
  for (const arq of [".github/workflows/x.yml", "supabase/functions/pts-hml/index.ts", "protocolo/x.md", "ponte/agente.mjs", "supabase/procedimentos/v.sql", "custodia/k.json"]) {
    const r = entregaParaTela({ ...ENT, arquivos: ["index.html", arq] }, ORD);
    assert.equal(r.tela.estado, "aguardando_auditoria_seguranca", arq); assert.deepEqual(r.tela.sensiveis, [arq]);
    assert.equal(r.tela.botao_aprovar, false); assert.equal(r.tela.publicacao_bloqueada, true);
  }
  const r = entregaParaTela({ ...ENT, arquivos: ["index.html", "github/x", "supabase/functionsX/y"] }, ORD);
  assert.equal(r.tela.estado, "aguardando_auditoria"); assert.equal(r.tela.auditoria_seguranca, false);
});

test("P15 (P-7) proposta JS = SQL: agentes extras, {iap}, {teste,iap}, inativo-poder → recusar", () => {
  assert.equal(propostaEscopo({ "dev1-claude": { projetos: ["teste"], agentes: ["dev1-claude", "desenvolvedor-3"] } })[0].acao, "recusar");   // A13
  assert.equal(propostaEscopo({ "dev1-claude": { projetos: ["iap"], agentes: ["dev1-claude"] } })[0].acao, "recusar");                      // A14
  assert.equal(propostaEscopo({ "dev1-claude": { projetos: ["teste", "iap"], agentes: ["dev1-claude"] } })[0].acao, "recusar");
  assert.equal(propostaEscopo({ "dev1-claude": { projetos: ["teste"] } })[0].acao, "recusar");
});

test("P16 (P-10) pedido_id: ausente, curto, longo, com espaço ou barra → recusado; válido cabe em 80 no schema", () => {
  for (const pid of [undefined, "", "abc", "x".repeat(65), "ped 0001aa", "ped/00001a", "pedido-ç0001"]) {
    const r = tarefaDoPedido({ projeto: "sol", texto: "x", pedido_id: pid }, { id: ID, agora: AGORA });
    assert.equal(r.ok, false, String(pid)); assert.ok(r.erros.some((x) => x.includes("pedido_id")));
  }
  const r = tarefaDoPedido({ projeto: "sol", texto: "x", pedido_id: "a".repeat(64) }, { id: ID, agora: AGORA });
  assert.ok(r.ok && r.envelope.tarefa.chave_idempotencia.length <= 80);
});
