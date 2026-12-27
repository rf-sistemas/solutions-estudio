// node --test laboratorio/integracao-d2-d8/teste/nucleo.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { criarLaboratorio, delegacaoReal, EQUIPE } from "../nucleo.mjs";
import { b64u, canonicoOrdem, conferirOrdem } from "../../../custodia/ordens-core.mjs";
const Painel = createRequire(import.meta.url)("../../../aprovacao-visual/acompanhamento/acompanhamento-core.js");
const json = (f) => JSON.parse(readFileSync(new URL("../../../custodia/" + f, import.meta.url), "utf8"));
const D4 = "desenvolvedor-4", D5 = "desenvolvedor-5";
const nova = (l, x = {}) => l.central.emitir({ para: D4, tipo: "executar", texto: "ordem de teste", ...x });
const recebida = async (l, x) => { const p = await nova(l, x), c = p.ordem.ordem_id; assert.equal((await l.central.registrar(p)).status, 201); assert.equal((await l.central.acionar(c)).status, 201); return c; };
const recusa = (r, status, trecho) => { assert.equal(r.status, status, JSON.stringify(r)); assert.match(r.erro, trecho); };

test("a equipe é D2 a D8, com os mesmos identificadores do quadro do Estúdio", () => {
  assert.deepEqual(EQUIPE.map((d) => [d.apelido, d.id]), Painel.EQUIPE.filter((d) => d.apelido !== "D1").map((d) => [d.apelido, d.ids[0]]));
});
for (const d of EQUIPE) for (const tipo of d.tipos) test(`${d.apelido}: ciclo inteiro de uma ordem ${tipo}`, async () => {
  const l = await criarLaboratorio(), r = await l.ciclo(d.id, tipo);
  assert.equal(r.status, 201); assert.equal(r.fase, "conclusao");
  const o = l.central.ordem(r.codigo);
  assert.deepEqual(o.atividade.map((a) => [a.fase, a.por]), [["emitida", "joana"], ["acionamento", "central"], ...["recebida", "sessao_iniciada", "execucao", "conclusao"].map((f) => [f, d.id])]);
  assert.match(o.atividade.at(-1).detalhe, /simulado/);
  assert.equal(/ENTREGA:/.test(o.atividade.at(-1).detalhe), tipo === "executar");
});
test("os sete juntos aparecem no quadro real como concluídos; o D1 não ganha dado nenhum", async () => {
  const l = await criarLaboratorio(); await Promise.all(EQUIPE.map((d) => l.ciclo(d.id)));
  const p = Painel.montar(l.central.entrada());
  assert.equal(p.resumo.ordensConcluidas, 7);
  assert.deepEqual(p.resumo.situacoes.disponivel, EQUIPE.map((d) => d.apelido));
  assert.deepEqual(p.resumo.situacoes.sem_info, ["D1"]);
});
test("quadro real: em execução, impedido e canal desligado", async () => {
  const l = await criarLaboratorio(), a = await recebida(l), b = await recebida(l, { para: D5, tipo: "revisar" });
  await l.agente(D4).avancar(a); await l.agente(D4).avancar(a); await l.agente(D5).impedir(b, "falta o ambiente simulado");
  l.central.ligarCanal("desenvolvedor-6", false);
  const p = await nova(l, { para: "desenvolvedor-6" }); await l.central.registrar(p); recusa(await l.central.acionar(p.ordem.ordem_id), 503, /canal desligado/);
  assert.equal(l.central.ordem(p.ordem.ordem_id).atividade.length, 1, "nenhuma fase além da emissão");
  const s = Painel.montar(l.central.entrada()).resumo.situacoes;
  assert.deepEqual([s.trabalhando, s.impedido, s.aguardando], [["D4"], ["D5"], ["D6"]]);
  l.central.ligarCanal("desenvolvedor-6", true); assert.equal((await l.central.acionar(p.ordem.ordem_id)).status, 201);
});
test("recusa ordem adulterada, vencida, sem assinatura ou para quem não faz aquele tipo", async () => {
  const l = await criarLaboratorio();
  for (const campo of ["texto", "para", "tipo", "tarefa", "expira_em"]) {
    const p = await nova(l); p.ordem[campo] = { texto: "outra", para: "desenvolvedor-7", tipo: "informar", tarefa: "TSK-20261227-LAB999", expira_em: p.ordem.expira_em.replace(/\d\dZ$/, (s) => (s === "00Z" ? "01Z" : "00Z")) }[campo];
    recusa(await l.central.registrar(p), 422, /assinatura não confere/);
  }
  recusa(await l.central.registrar(await nova(l, { minutos: -1 })), 422, /vencida/);
  recusa(await l.central.registrar({ ...(await nova(l)), assinatura: undefined }), 422, /assinatura/);
  recusa(await l.central.registrar(await nova(l, { para: "desenvolvedor-3" })), 422, /não permitido/);
  recusa(await l.central.registrar(await nova(l, { para: "dev1-claude" })), 422, /fora da delegação/);
  assert.equal(l.central.ordens().length, 0);
});
test("o agente confere por conta própria: ordem alheia, adulterada ou vencida no caminho não vira fase", async () => {
  let t = Date.parse("2027-01-10T12:00:00Z"); const l = await criarLaboratorio({ agora: () => new Date(t) }), p = await nova(l); await l.central.registrar(p);
  recusa(await l.agente(D5).receber(p), 403, /não de desenvolvedor-5/);
  recusa(await l.agente(D4).receber({ ...p, ordem: { ...p.ordem, texto: "outra" } }), 422, /não confere/);
  t += 61 * 60e3; recusa(await l.central.acionar(p.ordem.ordem_id), 422, /vencida/);
  assert.deepEqual(l.central.ordem(p.ordem.ordem_id).atividade.map((a) => a.fase), ["emitida", "acionamento"]);
});
test("ordem de um laboratório não vale em outro (chaves próprias)", async () => {
  const [a, b] = await Promise.all([criarLaboratorio(), criarLaboratorio()]);
  recusa(await b.central.registrar(await nova(a)), 422, /não confere/);
});
test("fases: assinatura do dono, sequência, uma ordem por vez, repetição sem duplicar", async () => {
  const l = await criarLaboratorio(), c = await recebida(l), c2 = await recebida(l);
  const ev = { v: "LAB-FASE/1", agente: D4, codigo: c, fase: "execucao", sessao: l.central.ordem(c).sessao, detalhe: "" };
  recusa(await l.central.fase(ev, "A".repeat(86)), 401, /não confere/);
  recusa(await l.central.fase({ ...ev, agente: "intruso" }, "A".repeat(86)), 401, /não confere/);
  recusa(await l.agente(D5).impedir(c, "não é minha"), 403, /outro agente/);
  await l.agente(D4).avancar(c); recusa(await l.agente(D4).avancar(c2), 409, /ordem em curso/);
  const antes = l.central.ordem(c).atividade.length, r = await l.agente(D4).receber({ ordem: l.central.ordem(c).ord, assinatura: l.central.ordem(c).assinatura });
  assert.equal(r.status, 200); assert.equal(l.central.ordem(c).atividade.length, antes);
  recusa(await l.agente(D4).impedir(c, " "), 422, /sem motivo/);
  await l.agente(D4).impedir(c, "falta dado"); recusa(await l.agente(D4).avancar(c), 409, /próxima fase/);
  assert.equal((await l.agente(D4).avancar(c2)).status, 201, "impedida a primeira, a segunda pode começar");
});
test("agente com a chave certa também não pula fase, não troca de sessão e não conclui sem a linha ENTREGA", async () => {
  const par = await crypto.subtle.generateKey({ name: "Ed25519" }, false, ["sign", "verify"]), l = await criarLaboratorio({ chaves: { [D4]: par } }), c = await recebida(l);
  const sessao = l.central.ordem(c).sessao, passo = () => l.central.ordem(c).passo;
  const mandar = async (x) => { const e = { v: "LAB-FASE/1", agente: D4, codigo: c, sessao, detalhe: "", ...x }; return l.central.fase(e, b64u.enc(await crypto.subtle.sign("Ed25519", par.privateKey, new TextEncoder().encode(canonicoOrdem(e))))); };
  recusa(await mandar({ fase: "execucao" }), 409, /fora da sequência/);
  recusa(await mandar({ fase: "sessao_iniciada", sessao: "outra" }), 409, /sessão diferente/);
  recusa(await mandar({ fase: "toString" }), 422, /desconhecida/);
  assert.equal(passo(), "recebida");
  for (const fase of ["sessao_iniciada", "execucao"]) assert.equal((await mandar({ fase })).status, 201);
  const linha = (ramo, sha) => `feito\nENTREGA: repo=laboratorio/simulado ramo=entrega/${ramo} commit=${sha}`, sha = "a".repeat(40);
  for (const detalhe of ["feito", linha("outra-ordem", sha), linha(c.toLowerCase(), "abc1234"), linha(c.toLowerCase(), sha) + "\nmais texto"]) recusa(await mandar({ fase: "conclusao", detalhe }), 422, /ENTREGA/);
  assert.equal(passo(), "execucao");
  assert.equal((await mandar({ fase: "conclusao", detalhe: linha(c.toLowerCase(), sha) })).status, 201);
});
test("a mesma ordem não entra nem é acionada duas vezes", async () => {
  const l = await criarLaboratorio(), p = await nova(l); await l.central.registrar(p); await l.central.acionar(p.ordem.ordem_id);
  recusa(await l.central.registrar(p), 409, /já registrada/); recusa(await l.central.acionar(p.ordem.ordem_id), 409, /já acionada/);
  assert.equal(l.central.ordem(p.ordem.ordem_id).passo, "recebida");
});
test("a chave de laboratório não vale na conferência com as chaves reais do repositório", async () => {
  const l = await criarLaboratorio(), p = await nova(l), r = await conferirOrdem(p.ordem, p.assinatura, { passkey: json("renato-passkey.json"), arquivo: json("chaves-ordens.json") });
  assert.equal(r.ok, false); assert.match(r.motivo, /sem delegação/);
});
test("retrato da delegação real: D2 e D3 dentro, D4 a D8 fora", () => {
  const r = delegacaoReal(json("chaves-ordens.json"));
  assert.deepEqual(r.filter((x) => x.na_delegacao).map((x) => x.apelido), ["D2", "D3"]);
  assert.ok(r.filter((x) => x.na_delegacao).every((x) => x.tipos_faltando.length === 0));
});
