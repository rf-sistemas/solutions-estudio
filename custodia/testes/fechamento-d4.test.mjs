// D1 · L-1 — fechamento dos limites LM-04, LM-05 e do reacionamento na versão integrada D4 + D1, com a passkey conferida NO BANCO.
// O mesmo laboratório do D4 (coordenacao-d4/testes/lab.mjs), sem mudar nada dele. Rodar: bash custodia/testes/rodar-fechamento-d4.sh
import test from "node:test"; import assert from "node:assert/strict";
import { novo as criar, item, D, ANA, assinarPasskey, outraChave, CHAVE_TESTE } from "../../coordenacao-d4/testes/lab.mjs";
import { montarAutorizacao, montarComplemento } from "../../coordenacao-d4/cliente/coordenacao-cliente.mjs";
const { conferirTodas } = await import(process.env.D4_PECAS + "/custodia/conferir.mjs"), J = JSON.stringify;
const caso = (nome, f) => test(nome, async (t) => { const l = await criar({ base: "cobase_d1" }); t.after(() => l.rot.fechar()); await f(l); });
const tela = async (l, c) => (await l.http("GET", `/${c.prot}/ordens`)).propostas[0], suspender = (l, c) => l.http("POST", `/${c.prot}/ordens/suspender`, { proposta: c.prp, motivo: "parar agora" });
const custodia = async (l) => { const d = await l.rpc("pts_custodia", "listar", { emissor: "d3-hml" }); return conferirTodas({ ...CHAVE_TESTE, desde: null }, d.decisoes, null, d); };
const falsa = (corpo) => assinarPasskey(corpo, { chave: outraChave() }), recusa = async (p) => { try { const r = await p; assert.notEqual(r.status, 201, J(r)); return J(r); } catch (e) { return String(e.message); } };
const custo = (l, n, v) => l.run(`update pts_hml.config set valor = jsonb_set(jsonb_set(valor, '{${D(n)},custo_brl_acionamento}', '${v}'), '{${D(n)},orcamento_brl_24h}', '100') where chave = 'central_politica'`);
const suspensa = async (l) => { const c = await l.pronto(); await l.rodar(); await l.janela(c.prp); assert.equal((await suspender(l, c)).status, 200); return c; };

caso("LF-04 (era LM-04) autorização falsa gravada com a chave de serviço depois da suspensão: o BANCO recusa a gravação e a porta direta não emite", async (l) => {
  const c = await suspensa(l), a = await montarAutorizacao(await tela(l, c));
  assert.match(await recusa(l.co("autorizar", { protocolo: c.prot, pessoa: ANA, ...a, conferida: true, assinatura: falsa(a.corpo) })), /inválida|passkey/);
  assert.equal(await l.conta(`pts_hml.d4_co_assinaturas where proposta = '${c.prp}' and ato > 1`), 0, "nada gravado");
  assert.notEqual((await l.emitirDireto(c.prp)).status, 201); assert.equal((await l.ordens(c.prp)).length, 0); assert.equal((await custodia(l)).integra, true); });
caso("LF-05 (era LM-05/RJ-11) complemento falso com a chave de serviço: recusado no banco, e o acionamento direto continua barrado", async (l) => {
  await custo(l, 1, 2); const c = await l.pronto([item(1, "Ajuste do Estúdio na tela")], { teto_ordens: 2 }); await l.rodar(); await l.janela(c.prp); await l.emitirDireto(c.prp); await custo(l, 1, 5);
  const id = (await l.ordens(c.prp))[0].id; assert.equal((await l.co("acionar", { id })).acionar, false, "controle: sem saldo");
  const { resumo, ...m } = await montarComplemento(await tela(l, c), { ordens: 9, custo_brl: 50, horas: 8 });
  assert.match(await recusa(l.co("complementar", { protocolo: c.prot, pessoa: ANA, ...m, conferida: true, assinatura: falsa(m.corpo) })), /inválida|passkey/);
  assert.equal((await l.co("acionar", { id })).acionar, false, "a porta direta não aciona"); assert.equal((await custodia(l)).integra, true); });
caso("LF-06 linha adulterada POR BAIXO (gatilhos desligados) depois de ligada: porta direta, acionamento e reacionamento param; a custódia acusa", async (l) => {
  const c = await l.pronto([item(1, "Ajuste do Estúdio na tela")], { teto_ordens: 3 }); await l.rodar(); await l.janela(c.prp); assert.equal((await l.emitirDireto(c.prp)).status, 201);
  const id = (await l.ordens(c.prp))[0].id;
  await l.run(`set session_replication_role = replica; update pts_hml.d4_co_assinaturas set assinatura = ${"'" + J(falsa("x")).replace(/'/g, "''") + "'"}::jsonb where proposta = '${c.prp}'`);
  assert.notEqual((await l.emitirDireto(c.prp, "-2").catch((e) => ({ status: 0, erro: e.message }))).status, 201, "porta direta");
  assert.equal((await l.co("acionar", { id })).acionar, false, "acionamento e reacionamento passam por aqui");
  const k = await custodia(l); assert.equal(k.integra, false); assert.match(J(k.linhas), /NÃO CUSTODIADA/); });
caso("LF-07 sem regressão: a autorização verdadeira continua valendo pela porta direta e pelo acionamento", async (l) => {
  const c = await l.pronto([item(1, "Ajuste do Estúdio na tela")]); await l.rodar(); await l.janela(c.prp); assert.equal((await l.emitirDireto(c.prp)).status, 201);
  const ac = await l.co("acionar", { id: (await l.ordens(c.prp))[0].id }); assert.equal(ac.acionar, true, J(ac)); assert.equal((await custodia(l)).integra, true); });
