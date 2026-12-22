// Regras da assinatura (sem tela). Uso: node --test testes/assinatura-maestro/fluxo.test.mjs
// D4_WT=<cópia do solutions-estudio em 825bd24> liga o A-08, que passa os envios pela rota verdadeira do D4.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { criarFluxo } from "../../assinatura-maestro/fluxo.mjs";
import { criarSimulacao, LARGURA } from "../../assinatura-maestro/simulacao.mjs";
function novo(m = {}) {
  const s = criarSimulacao(); s.rapido = true; const envios = [], porta = { ...s.porta, decidir: async (b) => { envios.push(structuredClone(b)); return s.porta.decidir(b); }, ...m.porta?.(s) };
  const f = criarFluxo({ porta, assinar: m.assinar ?? s.assinar, tarefa: s.tarefa, demanda: s.demanda, tela: s.tela, largura: LARGURA, agora: s.agora }); return { s, f, envios };
}
const recusar = (nome) => async () => { throw Object.assign(new Error("x"), { name: nome }); };

test("A-00 o módulo do D4 é a cópia exata do 825bd24", () => assert.equal(createHash("sha256").update(readFileSync(new URL("../../assinatura-maestro/contrato-d4/decisao-cliente.mjs", import.meta.url))).digest("hex"), "a7bccd80c71d70c10e235c860b9c5a1c8b484b711a4eb462020e715ed5744803"));
test("A-01 aprovar e autorizar são duas assinaturas, com selos e chaves diferentes; autorizada não é concluída", async () => {
  const { s, f, envios } = novo(); await f.abrir(); await f.decidir("autorizar_publicacao"); assert.equal(envios.length, 0, "não autoriza antes de aprovar");
  await f.decidir("aprovar"); let e = f.resumo(); assert.deepEqual([e.aprovada, e.autorizada, e.concluida, envios.length], [true, false, false, 1]);
  await f.decidir("autorizar_publicacao"); e = f.resumo(); assert.deepEqual([e.autorizada, e.concluida, envios.length], [true, false, 2]);
  for (const k of ["apresentacao", "chave", "conteudo_sha256"]) assert.notEqual(envios[0][k], envios[1][k], k); assert.notEqual(envios[0].passkey.assinatura, envios[1].passkey.assinatura);
  s.publicar(); await f.abrir(); assert.equal(f.resumo().concluida, true);
});
test("A-02 publicação de outra versão não fecha a última etapa", async () => {
  const { f } = novo({ porta: () => ({ publicacao: async () => ({ commit: "f".repeat(40), em: new Date().toISOString() }) }) }); await f.abrir(); await f.decidir("aprovar"); await f.decidir("autorizar_publicacao");
  const e = f.resumo(); assert.equal(e.concluida, false); assert.ok(e.outraNoAr);
});
test("A-03 cancelar no tablet não envia nada; a prévia continua valendo", async () => {
  const { f, envios } = novo({ assinar: recusar("NotAllowedError") }); await f.abrir(); await f.decidir("aprovar");
  assert.equal(f.estado.evento.tipo, "cancelada"); assert.equal(envios.length, 0); assert.ok(f.estado.ap);
});
test("A-04 prazo vencido: fecha sozinho com a tela aberta e também se vencer durante a assinatura", async () => {
  const a = novo(); await a.f.abrir(); a.s.vencer(); a.f.relogio(); assert.equal(a.f.estado.evento.tipo, "vencida"); await a.f.decidir("aprovar"); assert.equal(a.envios.length, 0); await a.f.abrir(); assert.ok(a.f.estado.ap);
  let s; const c = novo({ assinar: async (...x) => { s.vencer(); return s.assinar(...x); } }); s = c.s; await c.f.abrir(); await c.f.decidir("aprovar"); assert.equal(c.f.estado.evento.tipo, "vencida"); assert.equal(c.f.resumo().aprovada, false);
});
test("A-05 recusada pela Central: nada registrado, e assinar de novo usa outra chave", async () => {
  const { s, f, envios } = novo(); await f.abrir(); s.proxima = "recusada"; await f.decidir("aprovar"); assert.equal(f.estado.evento.tipo, "recusada"); assert.equal(f.resumo().aprovada, false);
  await f.decidir("aprovar"); assert.equal(f.resumo().aprovada, true); assert.notEqual(envios[0].chave, envios[1].chave);
});
test("A-06 versão nova derruba: antes de aprovar, antes de autorizar e depois de autorizada", async () => {
  const a = novo(); await a.f.abrir(); a.s.versaoNova(); await a.f.decidir("aprovar"); assert.equal(a.f.estado.evento.tipo, "invalidada"); assert.equal(a.f.estado.evento.caiu, false); assert.equal(a.f.resumo().aprovada, false);
  const b = novo(); await b.f.abrir(); await b.f.decidir("aprovar"); b.s.versaoNova(); await b.f.decidir("autorizar_publicacao"); assert.equal(b.f.estado.evento.tipo, "invalidada"); assert.equal(b.f.estado.evento.caiu, true); assert.equal(b.envios.length, 1, "nem chega a pedir a segunda assinatura");
  await b.f.abrir(); assert.equal(b.f.estado.ap.conteudo.finalidade, "aprovacao"); assert.equal(b.f.estado.evento, null);
  const c = novo(); await c.f.abrir(); await c.f.decidir("aprovar"); await c.f.decidir("autorizar_publicacao"); c.s.versaoNova(); await c.f.abrir(); const e = c.f.resumo(); assert.deepEqual([e.aprovada, e.autorizada, c.f.estado.evento.tipo], [false, false, "invalidada"]);
  await c.f.abrir(); assert.ok(c.f.estado.ap, "o aviso aparece uma vez e depois abre a versão nova");
});
test("A-07 sem resposta: repete o MESMO envio e não registra duas vezes; toque duplo envia uma vez; cancelada na Central", async () => {
  for (const caso of ["sem_rede", "resposta_perdida"]) { const { s, f, envios } = novo(); await f.abrir(); s.proxima = caso; await f.decidir("aprovar"); assert.equal(f.estado.evento.tipo, "sem_resposta"); assert.equal(f.resumo().aprovada, false, "sem resposta não é aprovação");
    await f.decidir("aprovar"); assert.equal(envios.length, 1, "não assina outra enquanto há envio em dúvida"); await f.tentarDeNovo(); assert.deepEqual(envios[0], envios[1]); assert.equal(f.resumo().aprovada, true); }
  const d = novo(); await d.f.abrir(); await Promise.all([d.f.decidir("aprovar"), d.f.decidir("aprovar")]); assert.equal(d.envios.length, 1);
  const c = novo(); await c.f.abrir(); await c.f.decidir("aprovar"); c.s.cancelarNaCentral(); await c.f.decidir("autorizar_publicacao"); assert.equal(c.f.estado.evento.tipo, "cancelada_central"); assert.equal(c.f.resumo().autorizada, false);
  const t = novo({ porta: (s) => ({ apresentar: async (p) => { const r = await s.porta.apresentar(p); r.corpo.telas.proposta += " "; return r; } }) }); await t.f.abrir(); assert.equal(t.f.estado.ap, null, "tela trocada no caminho não abre");
});
test("A-08 a rota verdadeira do D4 (825bd24) aceita os três envios e recusa assinatura de outro texto", { skip: !process.env.D4_WT && "defina D4_WT" }, async () => {
  globalThis.Deno ??= { env: { get: () => undefined } };   // a rota é da Edge; aqui roda em Node
  const wt = process.env.D4_WT, { rotaMaestro } = await import(wt + "/decisao-segura-d4/edge/decisao-maestro.ts"), { conferirAssinatura, corpoDecisao } = await import(wt + "/supabase/functions/pts-hml/custodia.ts");
  const aceitos = []; let adulterar = false, vistos = 0;
  const { s, f } = novo({ porta: (s) => { const selos = new Map(); return {
    apresentar: async (p) => { const r = await s.porta.apresentar(p); if (r.status === 201) selos.set(r.corpo.apresentacao, r.corpo); return r; },
    decidir: async (b) => {
      vistos++; const a = selos.get(b.apresentacao), c = a.conteudo; if (adulterar) b = { ...b, passkey_em: new Date(Date.parse(b.passkey_em) + 1000).toISOString() };
      const github = async (u) => { u = decodeURIComponent(String(u)); const ok = (x) => new Response(typeof x === "string" ? x : JSON.stringify(x));
        return u.includes("/git/ref/") ? ok({ ref: "refs/heads/" + c.ramo, object: { sha: c.commit } }) : u.includes(c.previa.base) ? ok(a.telas.anterior) : u.includes("/contents/" + c.previa.tela) ? ok(a.telas.proposta) : ok("parecer"); };
      const r = await rotaMaestro(new Request("https://x/pts/v1/maestro/decisoes", { method: "POST", body: JSON.stringify(b) }), "/pts/v1/maestro/decisoes", { fetch: github, token: "ficticio", login: async () => ({ humano: "renato.couto" }), corpoDecisao, conferirAssinatura, tarefaIntegra: async () => true, ancora: async () => ({}), assinarMensagem: async () => ({}),
        chaveFixada: async () => ({ credencial: a.passkey.credencial, rp: a.passkey.rp, origem: "https://" + a.passkey.rp, spki: await s.chavePublica(), alg: -7, impressao: "x" }),
        rpc: async (op, p) => { if (op === "apresentacao") return { status: 200, decisao: a.decisao, tarefa: c.tarefa, conteudo: c, conteudo_sha256: a.conteudo_sha256, executor: "exemplo" }; assert.equal(p.observado.sha256, c.previa.sha256); assert.equal(p.observado.anterior_sha256, c.previa.anterior_sha256); const x = await s.porta.decidir(b); return { status: x.status, ...x.corpo }; } });
      if (r.status === 201) aceitos.push(b.tipo); return { status: r.status, corpo: r.corpo };
    } }; } });
  await f.abrir(); adulterar = true; await f.decidir("aprovar"); assert.equal(f.estado.evento.tipo, "recusada"); assert.match(f.estado.evento.texto, /passkey recusada/); adulterar = false;
  await f.decidir("aprovar"); assert.deepEqual([f.estado.evento, f.resumo().aprovada], [null, true]); await f.decidir("autorizar_publicacao"); assert.equal(f.resumo().autorizada, true);
  s.versaoNova(); await f.abrir(); await f.abrir(); await f.decidir("pedir_ajuste", { texto: "Mais baixo, com acento é ç", valores: { altura: 44 } }); assert.ok(f.resumo().ajuste);
  assert.deepEqual(aceitos, ["aprovar", "autorizar_publicacao", "pedir_ajuste"]); assert.equal(vistos, 4);
});
