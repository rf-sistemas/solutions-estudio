// node --test protocolo/pil04-recepcao-rapida/testes/receber.test.mjs   (executor e agente REAIS do ramo; Central e chaves fictícias)
import { test as t0 } from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs"; import path from "node:path";
import { lab, AG, SESSAO, RAIZ } from "./lab.mjs";
const { assinarPedido, cifrar } = await import(path.join(RAIZ, "ponte/v2/cripto.mjs"));
const test = (nome, fn, op) => t0(nome, { concurrency: true }, async () => { const L = await lab(op); try { await fn(L); } finally { L.fim(); } });
const fases = (L) => L.posts.map((p) => p.fase).join(",");
const ciclo = async (L, cod) => { const id = await L.pedir(cod); await L.executor(); return { id, r: await L.abrir(id) }; };
const cru = (L, extra, id = "20990101000000-abcdef-receber") => { const p = assinarPedido({ v: 2, id, agente: AG, em: new Date().toISOString(), acao: "receber", sessao_agente: SESSAO, ...extra }, L.assPriv); fs.writeFileSync(path.join(L.dados, "ponte/pedidos", id + ".json"), JSON.stringify(p)); return id; };

test("ordem válida: uma ida e volta grava recebida e sessao_iniciada, nesta ordem, e libera a execução", async (L) => {
  const o = await L.nova(), { r } = await ciclo(L, o.codigo);
  assert.equal(fases(L), "recebida,sessao_iniciada"); assert.equal(r.rc, 0); assert.equal(r.codigo, o.codigo);
  assert.ok(L.posts.every((p) => p.detalhe.includes(SESSAO))); assert.equal(o.estado, "recebida", "execucao não é antecipada");
});
test("a chave dos pedidos vem junto e o pedido cifrado seguinte (fase execucao) funciona", async (L) => {
  const o = await L.nova(); await ciclo(L, o.codigo);
  const x = await L.agente("pedir", L.dados, AG, JSON.stringify({ acao: "fase", codigo: o.codigo, fase: "execucao" })); assert.equal(x.rc, 0, x.e);
  assert.ok(JSON.parse(fs.readFileSync(x.s.trim())).cifra); await L.executor(); assert.equal(o.estado, "em_execucao");
});
for (const [nome, o, op, motivo] of [
  ["texto adulterado depois de assinada", {}, { adulterar: (x) => { x.texto = "outra coisa"; } }, /assinatura/],
  ["vencida", { emitida_em: "2020-01-01T00:00:00Z", expira_em: "2020-01-01T01:00:00Z" }, {}, /vencida/],
  ["classe fora da delegação", { classe: "hml_alteracao" }, {}, /só do Renato/],
  ["de outro agente", { para: "desenvolvedor-3" }, {}, null],
  ["sem destino", { para: undefined }, {}, null],
]) test(`nada é gravado: ordem ${nome}`, async (L) => {
  const x = await L.nova(o, op), { r } = await ciclo(L, x.codigo); assert.equal(fases(L), ""); assert.equal(r.rc, 3); assert.equal(r.registro.motivo, "sem ordem válida");
  if (motivo) assert.match(r.outras[0].motivo, motivo);
});
test("nada é gravado: código do banco diferente do código assinado", async (L) => {
  const x = await L.nova(); x.codigo = "ORD-20990101-TROCADA0"; const { r } = await ciclo(L); assert.equal(fases(L), ""); assert.equal(r.rc, 3);
});
for (const estado of ["recebida", "em_execucao"]) test(`ordem já ${estado}: não regrava (o estado não volta) e não libera segunda execução`, async (L) => {
  const x = await L.nova({}, { estado }), { r } = await ciclo(L, x.codigo); assert.equal(fases(L), ""); assert.equal(x.estado, estado); assert.equal(r.rc, 3); assert.match(r.motivo, /já recebida/);
});
test("ordem vencida ao lado não atrapalha a válida; sem alvo também funciona", async (L) => {
  await L.nova({ emitida_em: "2020-01-01T00:00:00Z", expira_em: "2020-01-01T01:00:00Z" }); const o = await L.nova(), { r } = await ciclo(L); assert.equal(r.codigo, o.codigo); assert.equal(L.posts.length, 2);
});
test("duas novas sem alvo: nada é gravado; com alvo, só a do aviso", async (L) => {
  const a = await L.nova(), b = await L.nova(); let { r } = await ciclo(L); assert.equal(fases(L), ""); assert.equal(r.rc, 3);
  ({ r } = await ciclo(L, b.codigo)); assert.equal(r.codigo, b.codigo); assert.equal(a.estado, "acionada"); assert.equal(L.posts.length, 2);
});
test("aviso com código que não existe: nada é gravado", async (L) => { await L.nova(); const { r } = await ciclo(L, "ORD-20990101-NAOEXIST"); assert.equal(fases(L), ""); assert.equal(r.rc, 3); });
test("replay: mesmo pedido não roda de novo, nem com a resposta apagada; livro perdido não duplica fase", async (L) => {
  const o = await L.nova(), { id } = await ciclo(L, o.codigo); const resp = path.join(L.dados, "ponte/respostas", id + ".json");
  o.estado = "acionada"; fs.rmSync(resp); await L.executor(); assert.equal(L.posts.length, 2); assert.ok(!fs.existsSync(resp));
  o.estado = "recebida"; fs.rmSync(path.join(L.dados, "ponte/processados.txt")); await L.executor(); assert.equal(L.posts.length, 2);
});
test("pedido vencido (31 min) ou com assinatura alterada: recusado", async (L) => {
  await L.nova(); const a = cru(L, { em: new Date(Date.now() - 31 * 60e3).toISOString() }, "20990101000000-aaaaaa-receber"), b = cru(L, {}, "20990101000000-bbbbbb-receber");
  const f = path.join(L.dados, "ponte/pedidos", b + ".json"), p = JSON.parse(fs.readFileSync(f)); p.sessao_agente = SESSAO.replace("0", "1"); fs.writeFileSync(f, JSON.stringify(p));
  await L.executor(); assert.match(L.bruta(a).motivo, /vencido/); assert.match(L.bruta(b).motivo, /assinatura/); assert.equal(fases(L), "");
});
test("em claro só passam os campos previstos (nada de texto ou código aberto)", async (L) => {
  await L.nova(); const id = cru(L, { codigo: "ORD-20990101-ABERTO00" }); await L.executor(); assert.equal(L.bruta(id).situacao, "erro"); assert.equal(fases(L), "");
});
test("sessão ausente: nada é gravado", async (L) => { await L.nova(); const id = cru(L, { sessao_agente: undefined }); await L.executor(); assert.equal(L.bruta(id).situacao, "erro"); assert.equal(fases(L), ""); });
test("outras ações continuam exigindo pedido cifrado", async (L) => {
  const o = await L.nova(); const id = cru(L, { acao: "fase", sessao_agente: undefined, codigo: o.codigo, fase: "recebida" }); await L.executor(); assert.match(L.bruta(id).motivo, /cifrado/); assert.equal(fases(L), "");
});
test("o ramo público não mostra o código, o texto nem a chave", async (L) => {
  const o = await L.nova(), { id } = await ciclo(L, o.codigo); const abertos = fs.readFileSync(path.join(L.dados, "ponte/pedidos", id + ".json"), "utf8") + JSON.stringify(L.bruta(id));
  for (const x of [o.codigo, o.ord.texto, fs.readFileSync(path.join(L.chaves, "pedido.key"), "utf8").trim()]) assert.ok(!abertos.includes(x));
});
test("desligada por padrão: identidade sem recepcao_rapida não grava nada; fluxo antigo segue", async (L) => {
  const o = await L.nova(), { r } = await ciclo(L, o.codigo); assert.equal(r.rc, 3); assert.match(r.motivo, /não liberada/); assert.equal(fases(L), "");
  const p = async (j) => { const x = await L.agente("pedir", L.dados, AG, JSON.stringify(j)); await L.executor(); return path.join(L.dados, "ponte/respostas", path.basename(x.s.trim())); };
  assert.equal((await L.agente("guardar-chave", await p({ acao: "chave_pedido" }), AG)).rc, 0);
  const lida = JSON.parse((await L.agente("ler", await p({ acao: "ordens" }), AG)).s); assert.equal(lida.conteudo.resultado.d.ordens[0].pode_executar, true);
  await p({ acao: "fase", codigo: o.codigo, fase: "recebida" }); assert.equal(o.estado, "recebida");
}, { rapida: false });
test("Central fora do ar ou recusando recebida: sessao_iniciada não é gravada e não libera", async (L) => {
  const o = await L.nova(); L.c.fora = true; let { r } = await ciclo(L, o.codigo); assert.equal(r.rc, 3); L.c.fora = false; L.c.recusar = { recebida: 409 };
  ({ r } = await ciclo(L, o.codigo)); assert.equal(r.rc, 3); assert.equal(fases(L), "");
});
test("Central recusa sessao_iniciada: recebida fica, execução não é liberada", async (L) => { const o = await L.nova(); L.c.recusar = { sessao_iniciada: 409 }; const { r } = await ciclo(L, o.codigo); assert.equal(fases(L), "recebida"); assert.equal(r.rc, 3); });
test("conferência local: resposta forjada (cifrada para a chave pública) dizendo pode_executar não libera", async (L) => {
  for (const [i, adulterar] of [(x) => { x.texto = "forjada"; }, null].entries()) {
    const o = await L.nova(i ? { para: "desenvolvedor-3" } : {}, { adulterar }); Object.assign(o, { conferida: true, pode_executar: true });
    const id = `20990101000000-fffff${i}-receber`, registro = { gravado: true, codigo: o.codigo, recebida: 201, sessao_iniciada: 201 };
    fs.writeFileSync(path.join(L.dados, "ponte/respostas", id + ".json"), JSON.stringify({ pedido: id, situacao: "ok", cifra: cifrar({ resultado: { d: { ordens: [o] }, registro } }, L.cifPub) }));
    const r = await L.abrir(id); assert.equal(r.rc, 3); assert.match(r.motivo, /conferência local/);
  }
});
