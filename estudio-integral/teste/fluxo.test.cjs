// node --test estudio-integral/teste/   (Node 20+, sem dependências, sem rede)
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const F = require("../prototipo/fluxo-core.js");
const { SEMENTE, commitFicticio } = require("../prototipo/dados-ficticios.js");

const novo = () => { const e = F.criarEstudio(SEMENTE); ["renato", "func01", "func02", "func03", "func04", "func05", "func06"].forEach((u) => e.entrar(u)); return e; };
const recusa = (fn, codigo) => assert.throws(fn, (e) => e instanceof F.Recusa && e.codigo === codigo);
const demanda = (e, u = "func02", p = "agenda", id = "ped-aaaaaa01") =>
  e.criarDemanda(u, p, { pedido_id: id, titulo: "Lembrete por WhatsApp", descricao: "Enviar lembrete 24 h antes", criterios: ["envia 24 h antes", "não envia para cancelada"] }).trabalho;
function ateEntrega(e, t, ciclo = 1) {
  if (t.estado === "rascunho") e.enviarDemanda("func02", t.id);
  if (t.estado === "enviada") { e.joanaAnalisa(t.id); e.joanaConclui(t.id, { ok: true, nota: "ok" }); }
  const o = e.emitirOrdem("renato", t.id, { agente: "dev1-claude", acionamentos: 1, assinatura: "passkey-ok" });
  e.agenteInicia("dev1-claude");
  const commit = commitFicticio(t.id + ciclo);
  e.agenteEntrega("dev1-claude", o.id, { commit, arquivos: ["src/lembrete.js"], testes: { total: 4, passou: true } });
  return { o, commit };
}

test("F01 fluxo completo: demanda → Joana → ordem → execução → entrega → D3 → teste → aprovação", () => {
  const e = novo(); const t = demanda(e);
  const { commit } = ateEntrega(e, t);
  assert.equal(t.estado, "em_revisao");
  e.parecerD3("desenvolvedor-3", t.id, { resultado: "aprovado", commit });
  e.registrarTeste("func04", t.id, { commit, itens: [{ criterio: "envia 24 h antes", ok: true }, { criterio: "não envia para cancelada", ok: true }] });
  e.aprovar("renato", t.id, { commit, assinatura: "passkey-ok" });
  assert.equal(t.estado, "aprovada");
  assert.equal(t.custo.acionamentos, 1); assert.equal(t.custo.revisoes, 1);
  assert.equal(e.conferirCadeia().ok, true);
});
test("F02 publicar fica sempre bloqueado (423), mesmo aprovado", () => {
  const e = novo(); const t = demanda(e); const { commit } = ateEntrega(e, t);
  e.parecerD3("desenvolvedor-3", t.id, { resultado: "aprovado", commit });
  e.registrarTeste("func04", t.id, { commit, itens: [{ criterio: "x", ok: true }] });
  e.aprovar("renato", t.id, { commit, assinatura: "passkey-ok" });
  recusa(() => e.publicar("renato", t.id), 423);
  assert.equal(F.PUBLICACAO_LIGADA, false);
});
test("F03 correção abre novo ciclo com nova ordem, novo ramo e novo commit", () => {
  const e = novo(); const t = demanda(e); const c1 = ateEntrega(e, t);
  e.parecerD3("desenvolvedor-3", t.id, { resultado: "aprovado", commit: c1.commit });
  e.registrarTeste("func04", t.id, { commit: c1.commit, itens: [{ criterio: "não envia para cancelada", ok: false, obs: "enviou" }] });
  assert.equal(t.estado, "correcao_solicitada");
  e.prepararNovoCiclo("func01", t.id);
  const c2 = ateEntrega(e, t, 2);
  assert.notEqual(c1.o.ramo, c2.o.ramo); assert.notEqual(c1.commit, c2.commit); assert.equal(t.ciclo, 2);
  recusa(() => e.parecerD3("desenvolvedor-3", t.id, { resultado: "aprovado", commit: c1.commit }), 409); // parecer do commit antigo
});
test("F04 isolamento: funcionário não vê nem age em projeto sem permissão", () => {
  const e = novo(); demanda(e);
  assert.equal(e.trabalhosDe("func05").length, 0);                         // func05 só tem frete
  recusa(() => e.criarDemanda("func05", "agenda", { pedido_id: "ped-bbbbbb01", titulo: "x", descricao: "y" }), 403);
  recusa(() => e.conversaDe("func03", "agenda"), 403);
  assert.deepEqual(e.projetosDe("func05").map((p) => p.id), ["frete"]);
});
test("F05 conversa com a Joana é isolada por usuário e projeto", () => {
  const e = novo(); e.conversar("func02", "agenda", "oi Joana"); e.conversar("func01", "agenda", "outra conversa");
  assert.equal(e.conversaDe("func02", "agenda").length, 1);
  assert.equal(e.conversaDe("func01", "agenda").length, 1);
});
test("F06 só o Renato emite ordem, e só com a passkey", () => {
  const e = novo(); const t = demanda(e); e.enviarDemanda("func02", t.id); e.joanaAnalisa(t.id); e.joanaConclui(t.id, { ok: true });
  recusa(() => e.emitirOrdem("func01", t.id, { agente: "dev1-claude", assinatura: "passkey-ok" }), 403);
  recusa(() => e.emitirOrdem("renato", t.id, { agente: "dev1-claude", assinatura: "" }), 403);
});
test("F07 aprovação exige D3 e teste do MESMO commit; passkey obrigatória", () => {
  const e = novo(); const t = demanda(e); const { commit } = ateEntrega(e, t);
  recusa(() => e.aprovar("renato", t.id, { commit, assinatura: "passkey-ok" }), 409);       // sem parecer/teste
  e.parecerD3("desenvolvedor-3", t.id, { resultado: "aprovado", commit });
  recusa(() => e.aprovar("renato", t.id, { commit, assinatura: "passkey-ok" }), 409);       // sem teste
  e.registrarTeste("func04", t.id, { commit, itens: [{ criterio: "x", ok: true }] });
  recusa(() => e.aprovar("func01", t.id, { commit, assinatura: "passkey-ok" }), 403);       // coordenação não aprova
  recusa(() => e.aprovar("renato", t.id, { commit: "f".repeat(40), assinatura: "passkey-ok" }), 409);
  recusa(() => e.aprovar("renato", t.id, { commit, assinatura: "x" }), 403);
});
test("F08 parecer só do D3; agente executor não se autoaprova", () => {
  const e = novo(); const t = demanda(e); const { commit } = ateEntrega(e, t);
  recusa(() => e.parecerD3("dev1-claude", t.id, { resultado: "aprovado", commit }), 403);
  recusa(() => e.parecerD3("func04", t.id, { resultado: "aprovado", commit }), 403);
});
test("F09 idempotência do envio: mesmo pedido_id = mesma demanda; conteúdo diferente = 409", () => {
  const e = novo(); const t = demanda(e);
  const r = e.criarDemanda("func02", "agenda", { pedido_id: "ped-aaaaaa01", titulo: "Lembrete por WhatsApp", descricao: "Enviar lembrete 24 h antes" });
  assert.equal(r.ja_existia, true); assert.equal(r.trabalho, t); assert.equal(e.trabalhosDe("renato").length, 1);
  recusa(() => e.criarDemanda("func02", "agenda", { pedido_id: "ped-aaaaaa01", titulo: "outro", descricao: "outro" }), 409);
});
test("F10 fila por agente: uma sessão por vez; a segunda ordem espera", () => {
  const e = novo();
  const t1 = demanda(e, "func02", "agenda", "ped-fila0001"), t2 = demanda(e, "func03", "estoque", "ped-fila0002");
  for (const [t, u] of [[t1, "func02"], [t2, "func03"]]) { e.enviarDemanda(u, t.id); e.joanaAnalisa(t.id); e.joanaConclui(t.id, { ok: true }); }
  const o1 = e.emitirOrdem("renato", t1.id, { agente: "dev1-claude", assinatura: "passkey-ok" });
  const o2 = e.emitirOrdem("renato", t2.id, { agente: "dev1-claude", assinatura: "passkey-ok" });
  assert.equal(e.agenteInicia("dev1-claude").id, o1.id);
  assert.equal(e.agenteInicia("dev1-claude"), null);                    // ocupado
  e.agenteEntrega("dev1-claude", o1.id, { commit: commitFicticio("a"), arquivos: ["a.js"], testes: { total: 1, passou: true } });
  assert.equal(e.agenteInicia("dev1-claude").id, o2.id);
});
test("F11 teto de acionamentos por projeto (custo) recusa a ordem que estoura", () => {
  const e = novo(); e.entrar("func09"); const t = demanda(e, "func09", "rh", "ped-teto0001");
  e.enviarDemanda("func09", t.id); e.joanaAnalisa(t.id); e.joanaConclui(t.id, { ok: true });
  recusa(() => e.emitirOrdem("renato", t.id, { agente: "dev1-claude", acionamentos: 7, assinatura: "passkey-ok" }), 422);
  e.estado.projetos.find((p) => p.id === "rh").teto_acionamentos = 0;
  recusa(() => e.emitirOrdem("renato", t.id, { agente: "dev1-claude", acionamentos: 1, assinatura: "passkey-ok" }), 402);
});
test("F12 agente sem escopo no projeto é recusado", () => {
  const e = novo(); const t = demanda(e); e.enviarDemanda("func02", t.id); e.joanaAnalisa(t.id); e.joanaConclui(t.id, { ok: true });
  recusa(() => e.emitirOrdem("renato", t.id, { agente: "dev-b", assinatura: "passkey-ok" }), 403);   // dev-b só frete/rh
  recusa(() => e.emitirOrdem("renato", t.id, { agente: "desenvolvedor-3", assinatura: "passkey-ok" }), 422); // auditor não executa
});
test("F13 entrega inválida é recusada: commit curto, sem testes, caminho com ..; caminho sensível vai à auditoria", () => {
  const e = novo(); const t = demanda(e); e.enviarDemanda("func02", t.id); e.joanaAnalisa(t.id); e.joanaConclui(t.id, { ok: true });
  const o = e.emitirOrdem("renato", t.id, { agente: "dev1-claude", assinatura: "passkey-ok" }); e.agenteInicia("dev1-claude");
  recusa(() => e.agenteEntrega("dev1-claude", o.id, { commit: "abc", testes: { total: 1 } }), 422);
  recusa(() => e.agenteEntrega("dev1-claude", o.id, { commit: commitFicticio("x"), testes: { total: 0 } }), 422);
  recusa(() => e.agenteEntrega("dev1-claude", o.id, { commit: commitFicticio("x"), arquivos: ["../x"], testes: { total: 1 } }), 422);
  recusa(() => e.agenteEntrega("dev-b", o.id, { commit: commitFicticio("x"), testes: { total: 1 } }), 403);
  const en = e.agenteEntrega("dev1-claude", o.id, { commit: commitFicticio("x"), arquivos: [".github/workflows/x.yml"], testes: { total: 1, passou: true } });
  assert.equal(en.auditoria_seguranca, true);
});
test("F14 leitura não cria, não envia, não testa; usuário desativado e sem sessão são recusados", () => {
  const e = novo(); e.entrar("func07");
  recusa(() => e.criarDemanda("func07", "agenda", { pedido_id: "ped-leit0001", titulo: "x", descricao: "y" }), 403);
  recusa(() => e.conversar("func07", "agenda", "oi"), 403);
  recusa(() => e.entrar("func10"), 403);
  recusa(() => e.criarDemanda("func09", "rh", { pedido_id: "ped-sems0001", titulo: "x", descricao: "y" }), 401);
});
test("F15 limite de 10 funcionários + o Renato conectados ao mesmo tempo", () => {
  const e = F.criarEstudio(SEMENTE);
  e.estado.usuarios.push({ id: "func11", nome: "Extra", ativo: true }, { id: "func12", nome: "Extra 2", ativo: true });
  ["renato", "func01", "func02", "func03", "func04", "func05", "func06", "func07", "func08", "func09", "func11"].forEach((u) => e.entrar(u));
  e.sair("func09"); e.entrar("func09");                                 // sair libera a vaga
  assert.equal(F.MAX_USUARIOS_ATIVOS, 11);
  recusa(() => e.entrar("func12"), 429);
});
test("F16 transições impossíveis são recusadas (não pula etapa)", () => {
  const e = novo(); const t = demanda(e);
  recusa(() => e.emitirOrdem("renato", t.id, { agente: "dev1-claude", assinatura: "passkey-ok" }), 409);   // rascunho → ordem
  recusa(() => e.pedirCorrecao("func02", t.id, "x"), 409);
  recusa(() => e.registrarTeste("func04", t.id, { commit: "a".repeat(40), itens: [{ ok: true }] }), 409);
});
test("F17 Joana pode devolver a demanda para rascunho pedindo detalhes", () => {
  const e = novo(); const t = demanda(e); e.enviarDemanda("func02", t.id); e.joanaAnalisa(t.id);
  e.joanaConclui(t.id, { ok: false, nota: "faltou o horário" }); assert.equal(t.estado, "rascunho");
  e.enviarDemanda("func02", t.id); assert.equal(t.estado, "enviada");
});
test("F18 custos por projeto e por pessoa, só para quem pode ver custos", () => {
  const e = novo(); const t = demanda(e); ateEntrega(e, t);
  const c = e.custos("renato").find((x) => x.projeto === "agenda");
  assert.equal(c.acionamentos, 1); assert.equal(c.porPessoa.func02, 1);
  assert.equal(e.custos("func02").length, 0);                            // desenvolvimento não vê custos
  assert.deepEqual(e.custos("func01").map((x) => x.projeto).sort(), ["agenda", "estoque"]);
});
test("F19 toda recusa fica registrada; cadeia de eventos detecta adulteração", () => {
  const e = novo(); demanda(e);
  try { e.criarDemanda("func05", "agenda", { pedido_id: "ped-recu0001", titulo: "x", descricao: "y" }); } catch (_) { /* esperado */ }
  assert.ok(e.estado.eventos.some((ev) => ev.tipo === "recusa" && ev.por === "func05"));
  assert.equal(e.conferirCadeia().ok, true);
  e.estado.eventos[2].por = "outro";
  assert.equal(e.conferirCadeia().ok, false);
});
test("F20 impedimento do agente volta para nova ordem sem perder histórico", () => {
  const e = novo(); const t = demanda(e); e.enviarDemanda("func02", t.id); e.joanaAnalisa(t.id); e.joanaConclui(t.id, { ok: true });
  const o = e.emitirOrdem("renato", t.id, { agente: "dev1-claude", assinatura: "passkey-ok" }); e.agenteInicia("dev1-claude");
  e.agenteImpede("dev1-claude", o.id, "falta acesso ao repositório de teste");
  assert.equal(t.estado, "impedida"); e.prepararNovoCiclo("func01", t.id); assert.equal(t.estado, "pronta_para_ordem");
  assert.ok(t.historico.some((h) => h.para === "impedida"));
});
test("F21 aprovação não confia no estado: estado 'testada' forçado sem parecer ou sem teste do mesmo commit é recusado", () => {
  const e = novo(); const t = demanda(e); const { commit } = ateEntrega(e, t);
  t.estado = "testada";                                                     // estado adulterado, sem parecer e sem teste
  recusa(() => e.aprovar("renato", t.id, { commit, assinatura: "passkey-ok" }), 409);
  t.pareceres.push({ resultado: "aprovado", commit, em: "x" });             // parecer ok, mas sem teste humano
  recusa(() => e.aprovar("renato", t.id, { commit, assinatura: "passkey-ok" }), 409);
  t.testes.push({ por: "func04", commit, itens: [{ ok: true }], passou: true });
  t.pareceres[0].commit = "e".repeat(40);                                   // teste ok, parecer de outro commit
  recusa(() => e.aprovar("renato", t.id, { commit, assinatura: "passkey-ok" }), 409);
  t.pareceres[0].commit = commit; t.testes[0].commit = "e".repeat(40);      // parecer ok, teste de outro commit
  recusa(() => e.aprovar("renato", t.id, { commit, assinatura: "passkey-ok" }), 409);
});
test("F22 a recusa por falta de acesso diz o motivo certo e fica registrada como tal", () => {
  const e = novo();
  assert.throws(() => e.criarDemanda("func05", "agenda", { pedido_id: "ped-moti0001", titulo: "x", descricao: "y" }), /sem acesso ao projeto agenda/);
  assert.equal(e.estado.eventos.filter((ev) => ev.tipo === "recusa").pop().dados.motivo, "sem acesso ao projeto");
});
