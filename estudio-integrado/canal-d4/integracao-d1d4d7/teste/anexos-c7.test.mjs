// D8 · continuidade da C-7 (ordem 21/12 21:52Z): recuperação de mensagens COM ANEXOS depois de falha de conexão, só no encaixe do D8.
// Mesmo laboratório do integrado (lab-integrado.mjs): página do D7 @ee266bf SEM troca, a não ser o encaixe do D8 deste ramo
// (D8_ENCAIXE=novo), rota e banco do D4 v5.4. A Joana integral fica DESLIGADA aqui: o assunto é o envio. Dados e imagens fictícios.
// Regra conferida em todo cenário: nenhuma mensagem chega ao servidor SEM o anexo dela; nenhuma chega duas vezes; os bytes da
// imagem nunca ficam no aparelho (localStorage, sessionStorage, IndexedDB, Cache Storage).
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { montar } from "../lab-integrado.mjs";

if (process.env.D8_ENCAIXE !== "novo") throw new Error("rode com D8_ENCAIXE=novo (bin/rodar-integrado.sh com D8_TESTE=anexos-c7)");
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const marca = () => Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 5).toUpperCase();
// PNGs fictícios diferentes (2×2, cores diferentes)
const PNG = {
  a: "iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFklEQVR4nGP8z8Dwn4GBgYGJgYGBAQAh9gIDXb5NAQAAAABJRU5ErkJggg==",
  b: "iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAEklEQVR4nGNgYGD4z8DAwMDAAAAPAAH4l6Q1AAAAAElFTkSuQmCC",
};
const arq = (k, nome) => ({ name: nome, mimeType: "image/png", buffer: Buffer.from(PNG[k], "base64") });
const sha = (k) => createHash("sha256").update(Buffer.from(PNG[k], "base64")).digest("hex");
let L; const evid = {};
before(async () => { L = await montar(); await L.ligarIntegral(false); });
after(async () => { await L?.fechar(); writeFileSync(join(process.env.SAIDA_BANCO, "..", "evidencias-anexos-c7.json"), JSON.stringify(evid, null, 2) + "\n"); });

async function aguardar(cond, ms = 10000, passo = 200) { const fim = Date.now() + ms; for (;;) { const v = await cond(); if (v) return v; if (Date.now() > fim) return v; await espera(passo); } }
// no servidor: cada mensagem com esse texto e os anexos (sha256) dela
async function noServidor(texto) {
  return L.sql(`select e.seq::int, e.protocolo, e.tipo, e.dados->>'solicitante' as s, p.solicitante::text as dono,
      coalesce((select array_agg(a.sha256 order by a.sha256) from estudio_joana.anexos a where a.protocolo = e.protocolo and a.seq_evento = e.seq), '{}') as anexos
    from estudio_joana.eventos e join estudio_joana.pedidos p on p.protocolo = e.protocolo where e.autor = 'solicitante' and e.texto = $1 order by e.seq`, [texto]);
}
// nada de bytes de imagem guardados no aparelho
async function privacidade(p) {
  const r = await p.evaluate(async (pngs) => {
    const ls = Object.keys(localStorage).map((k) => k + "=" + localStorage.getItem(k)).join("\n"), ss = Object.keys(sessionStorage).map((k) => k + "=" + sessionStorage.getItem(k)).join("\n");
    const idb = indexedDB.databases ? (await indexedDB.databases()).map((d) => d.name) : [];
    const cache = typeof caches !== "undefined" ? await caches.keys() : [];
    return { bytesNoLocal: pngs.some((b) => ls.includes(b.slice(0, 40))), bytesNoSession: pngs.some((b) => ss.includes(b.slice(0, 40))), idb, cache, envios: localStorage.getItem("sol_joana:envios") };
  }, Object.values(PNG));
  assert.equal(r.bytesNoLocal, false, "bytes da imagem no localStorage"); assert.equal(r.bytesNoSession, false, "bytes da imagem no sessionStorage");
  assert.deepEqual(r.idb, [], "IndexedDB usado"); assert.deepEqual(r.cache, [], "Cache Storage usado");
  return r;
}
const envios = (p) => p.evaluate(() => JSON.parse(localStorage.getItem("sol_joana:envios") || "[]"));
const aviso = (p) => p.evaluate(() => document.getElementById("aviso")?.textContent || "");
const faixa = (p) => p.evaluate(() => document.getElementById("solJoanaReanexar")?.textContent || "");
async function tocar(p, texto, arquivo) {   // a pessoa escreve, anexa e toca Enviar (sem esperar o "Registrado")
  if (arquivo) await p.setInputFiles("#fArquivo", arquivo);
  await p.evaluate(() => { E.ia = "joana"; }); await p.fill("#txt", texto); await p.click("#btEnv");
}
async function semRede(pg, sim) { L.rede.fora(sim); await pg.ctx.setOffline(sim); }

test("E-00 base: com rede, texto + imagem chegam juntos (a mensagem tem o anexo com o mesmo SHA-256) e nada fica guardado", async () => {
  const pg = await L.pagina("ana");
  const t = `Joana, abrindo o pedido do teste de anexos (E-00, ${marca()}).`;
  await L.enviar(pg.p, t, { arquivo: arq("a", "tela-e00.png") });
  const s = await noServidor(t); assert.equal(s.length, 1); assert.deepEqual(s[0].anexos, [sha("a")]);
  assert.deepEqual(await envios(pg.p), []); await privacidade(pg.p);
  evid["E-00"] = { mensagem: s[0] }; await pg.sair();
});

test("E-01 queda de internet DURANTE o envio de imagem: nada chega sem o anexo; aviso claro; quando a rede volta, texto + imagem chegam UMA vez", async () => {
  const pg = await L.pagina("ana"); await L.enviar(pg.p, `Joana, pedido do E-01 (${marca()}).`);
  const t = `Joana, segue a tela com o erro (E-01, ${marca()}).`;
  await semRede(pg, true); await tocar(pg.p, t, arq("a", "tela-e01.png")); await espera(1500);
  const av = await aviso(pg.p);
  assert.match(av, /Sem conexão agora: o pedido ficou guardado/); assert.match(av, /tela-e01\.png/); assert.match(av, /anexar de novo/);
  assert.deepEqual(await noServidor(t), [], "chegou algo ao servidor sem rede");
  const g = await envios(pg.p); assert.equal(g.length, 1); assert.deepEqual(g[0].anexos.map((a) => a.sha256), [sha("a")]);
  assert.ok(!("b64" in g[0].anexos[0]) && !("dados" in g[0].anexos[0]), "bytes no registro guardado");
  await privacidade(pg.p);
  await semRede(pg, false);   // evento "online" → reenvio automático
  const s = await aguardar(async () => { const x = await noServidor(t); return x.length ? x : null; }, 10000);
  assert.ok(s, "não voltou sozinho"); assert.equal(s.length, 1); assert.deepEqual(s[0].anexos, [sha("a")], "a mensagem chegou sem o anexo");
  await espera(1500); assert.equal((await noServidor(t)).length, 1, "duplicou");
  assert.deepEqual(await envios(pg.p), []); await privacidade(pg.p);
  evid["E-01"] = { aviso: av, guardado: g, servidor: s }; await pg.sair();
});

test("E-02 queda DEPOIS de subir o anexo e ANTES do texto: a mensagem não é dada como enviada; o reenvio leva texto + anexo, uma vez — também quando o servidor gravou e a resposta se perdeu", async () => {
  const pg = await L.pagina("ana"); await L.enviar(pg.p, `Joana, pedido do E-02 (${marca()}).`);
  // (a) o anexo sobe, a mensagem cai no caminho
  const t1 = `Joana, imagem subiu e o texto caiu (E-02a, ${marca()}).`; let n = 0;
  L.rede.regra(({ metodo, cam }) => (metodo === "POST" && /\/mensagens$|\/pedidos$/.test(cam.split("?")[0]) && n++ === 0 ? "abortar" : null));
  await tocar(pg.p, t1, arq("a", "tela-e02a.png")); await espera(1500);
  const subiu = L.chamadasRota.filter((c) => c.metodo === "POST" && /anexos/.test(c.cam) && !c.abortada).length;
  assert.ok(subiu >= 1, "o anexo não subiu (o cenário não aconteceu)");
  assert.deepEqual(await noServidor(t1), [], "a mensagem chegou mesmo com a queda");
  assert.equal((await envios(pg.p)).length, 1, "não ficou guardada");
  L.rede.regra(null);
  const s1 = await aguardar(async () => { const x = await noServidor(t1); return x.length ? x : null; }, 25000, 500);   // novidades/15 s
  assert.ok(s1, "não voltou sozinho"); assert.equal(s1.length, 1); assert.deepEqual(s1[0].anexos, [sha("a")]);
  // (b) o servidor grava a mensagem, mas a resposta não volta ao aparelho
  const t2 = `Joana, gravou e a resposta se perdeu (E-02b, ${marca()}).`; let m = 0;
  L.rede.regra(({ metodo, cam }) => (metodo === "POST" && /\/mensagens$/.test(cam.split("?")[0]) && m++ === 0 ? "perder_resposta" : null));
  await tocar(pg.p, t2, arq("b", "tela-e02b.png")); await espera(1500);
  assert.equal((await noServidor(t2)).length, 1, "o servidor gravou");
  assert.equal((await envios(pg.p)).length, 1, "o aparelho não sabe que chegou: fica guardada");
  L.rede.regra(null);
  await aguardar(async () => (await envios(pg.p)).length === 0, 25000, 500);
  const s2 = await noServidor(t2); assert.equal(s2.length, 1, "o reenvio duplicou"); assert.deepEqual(s2[0].anexos, [sha("b")]);
  await privacidade(pg.p);
  evid["E-02"] = { a: s1, b: s2, anexos_subidos_antes_da_queda: subiu }; await pg.sair();
});

test("E-03 FECHAR e REABRIR o navegador: o texto puro volta sozinho; a mensagem com imagem NÃO vai sem a imagem — aviso fixo pede para anexar de novo; anexado o mesmo arquivo, chega uma vez", async () => {
  const pg = await L.pagina("ana"); await L.enviar(pg.p, `Joana, pedido do E-03 (${marca()}).`);
  const tT = `Joana, só texto antes de fechar (E-03, ${marca()}).`, tI = `Joana, com imagem antes de fechar (E-03, ${marca()}).`;
  await semRede(pg, true);
  await tocar(pg.p, tT); await espera(800); await tocar(pg.p, tI, arq("a", "tela-e03.png")); await espera(1200);
  assert.equal((await envios(pg.p)).length, 2);
  const estado = await pg.ctx.storageState(); L.rede.fora(false); await pg.sair();   // fecha o navegador (o que estava na memória some)
  const pg2 = await L.pagina("ana", { estado });   // reabre com o mesmo armazenamento do aparelho, com rede
  const sT = await aguardar(async () => { const x = await noServidor(tT); return x.length ? x : null; }, 30000, 500);
  assert.ok(sT, "o texto puro não voltou sozinho"); assert.equal(sT.length, 1); assert.deepEqual(sT[0].anexos, []);
  await pg2.p.waitForFunction(() => /falta anexar de novo/.test(document.getElementById("solJoanaReanexar")?.textContent || ""), null, { timeout: 25000 });
  const fx = await faixa(pg2.p); assert.match(fx, /tela-e03\.png/); assert.match(fx, /não fica guardada no aparelho/);
  await espera(3000); assert.deepEqual(await noServidor(tI), [], "a mensagem foi SEM a imagem");
  // o botão "Reenviar agora" do D5/D7 chama retomar(): também não manda sem a imagem
  const ret = await pg2.p.evaluate(async () => SolCanalJoana.retomar({ projeto: E.projeto.id, token: sessao.access_token, func: FUNC, anon: CONFIG.anon }));
  const rI = ret.find((r) => /com imagem antes de fechar/.test(r.texto)); assert.equal(rI.ok, false); assert.equal(rI.precisa_anexar, true); assert.deepEqual(rI.faltam, ["tela-e03.png"]);
  assert.deepEqual(await noServidor(tI), []);
  const pend = await pg2.p.evaluate(() => SolCanalJoana.pendentes()); assert.equal(pend.length, 1); assert.equal(pend[0].precisa_anexar, true);
  await privacidade(pg2.p);
  // a pessoa anexa o MESMO arquivo e toca Enviar com o mesmo texto
  await tocar(pg2.p, tI, arq("a", "tela-e03.png"));
  const sI = await aguardar(async () => { const x = await noServidor(tI); return x.length ? x : null; }, 10000);
  assert.equal(sI.length, 1); assert.deepEqual(sI[0].anexos, [sha("a")]);
  await aguardar(async () => !(await faixa(pg2.p)), 5000); assert.equal(await faixa(pg2.p), "", "o aviso ficou");
  assert.deepEqual(await envios(pg2.p), []); await privacidade(pg2.p);
  evid["E-03"] = { texto_puro: sT, aviso_fixo: fx, retomar: rI, com_imagem: sI }; await pg2.sair();
});

test("E-04 ATUALIZAÇÃO da página durante o envio: a imagem estava subindo; depois de atualizar, nada vai sem ela; aviso pede o arquivo; outro arquivo com o mesmo texto substitui (não ficam dois)", async () => {
  const pg = await L.pagina("ana"); await L.enviar(pg.p, `Joana, pedido do E-04 (${marca()}).`);
  const t = `Joana, atualizei a página no meio (E-04, ${marca()}).`;
  L.rede.regra(({ metodo, cam }) => (metodo === "POST" && /anexos/.test(cam) ? { atrasar: 3000 } : null));
  await tocar(pg.p, t, arq("a", "tela-e04.png")); await espera(400);
  await pg.p.reload(); await pg.p.waitForFunction(() => typeof E !== "undefined" && E.projeto && document.getElementById("txt"), null, { timeout: 20000 });
  L.rede.regra(null);
  await pg.p.waitForFunction(() => /falta anexar de novo/.test(document.getElementById("solJoanaReanexar")?.textContent || ""), null, { timeout: 25000 });
  assert.match(await faixa(pg.p), /tela-e04\.png/);
  await espera(2500); assert.deepEqual(await noServidor(t), [], "foi sem a imagem depois de atualizar");
  await privacidade(pg.p);
  // a pessoa anexa OUTRO arquivo (a tela nova) com o mesmo texto: vai uma mensagem só, com o arquivo novo; o guardado antigo sai
  await tocar(pg.p, t, arq("b", "tela-e04-nova.png"));
  const s = await aguardar(async () => { const x = await noServidor(t); return x.length ? x : null; }, 10000);
  assert.equal(s.length, 1); assert.deepEqual(s[0].anexos, [sha("b")]);
  assert.deepEqual(await envios(pg.p), [], "o envio antigo ficou guardado"); assert.equal(await faixa(pg.p), "");
  evid["E-04"] = { servidor: s }; await pg.sair();
});

test("E-05 volta da conexão com VÁRIAS mensagens pendentes (texto, texto + imagem, texto): todas chegam, cada uma uma vez, na ordem, a do meio com a imagem", async () => {
  const pg = await L.pagina("ana"); await L.enviar(pg.p, `Joana, pedido do E-05 (${marca()}).`);
  const ts = [`Joana, pendente 1 (E-05, ${marca()}).`, `Joana, pendente 2 com imagem (E-05, ${marca()}).`, `Joana, pendente 3 (E-05, ${marca()}).`];
  await semRede(pg, true);
  await tocar(pg.p, ts[0]); await espera(700);
  await tocar(pg.p, ts[1], arq("b", "tela-e05.png")); await espera(700);
  await pg.p.fill("#txt", ""); await pg.p.evaluate(() => { E.pendentes = []; });   // a pessoa limpa a caixa e escreve a 3ª
  await tocar(pg.p, ts[2]); await espera(700);
  assert.equal((await envios(pg.p)).length, 3);
  await semRede(pg, false);
  const todas = await aguardar(async () => { const x = await Promise.all(ts.map(noServidor)); return x.every((y) => y.length) ? x : null; }, 15000);
  assert.ok(todas, "nem todas voltaram");
  todas.forEach((x, i) => assert.equal(x.length, 1, `pendente ${i + 1} duplicou`));
  assert.deepEqual(todas.map((x) => x[0].anexos), [[], [sha("b")], []]);
  assert.ok(todas[0][0].seq < todas[1][0].seq && todas[1][0].seq < todas[2][0].seq, "fora de ordem");
  assert.equal(new Set(todas.map((x) => x[0].protocolo)).size, 1, "mesma conversa");
  assert.deepEqual(await envios(pg.p), []); await privacidade(pg.p);
  evid["E-05"] = { servidor: todas.map((x) => x[0]) }; await pg.sair();
});

test("E-06 TROCA DE USUÁRIO no mesmo aparelho: o Bruno não vê nem reenvia o que a Ana deixou guardado; nada sai com o login dele; a Ana, de volta, recebe o aviso do anexo e o texto dela segue com o login dela", async () => {
  const pg = await L.pagina("ana"); await L.enviar(pg.p, `Joana, pedido do E-06 da Ana (${marca()}).`);
  const tT = `Joana, texto da Ana guardado (E-06, ${marca()}).`, tI = `Joana, imagem da Ana guardada (E-06, ${marca()}).`;
  await semRede(pg, true); await tocar(pg.p, tT); await espera(700); await tocar(pg.p, tI, arq("a", "tela-e06.png")); await espera(1000);
  L.rede.fora(false); await pg.ctx.setOffline(false);
  // a Ana sai (a aba fecha) e o Bruno entra no MESMO navegador antes do reenvio automático
  const ctx = pg.ctx; await pg.p.close();
  const pb = await L.pagina("bruno", { contexto: ctx });
  await pb.p.evaluate(() => EstudioJoana && EstudioJoana.buscar && EstudioJoana.buscar()).catch(() => {});
  await espera(6000);
  assert.deepEqual(await pb.p.evaluate(() => SolCanalJoana.pendentes()), [], "o Bruno vê os envios da Ana");
  assert.equal(await faixa(pb.p), "", "aviso da Ana na tela do Bruno");
  const r = await pb.p.evaluate(async () => SolCanalJoana.retomar({ projeto: E.projeto.id, token: sessao.access_token, func: FUNC, anon: CONFIG.anon }));
  assert.deepEqual(r, [], "o Bruno reenviou envios da Ana");
  assert.deepEqual(await noServidor(tT), [], "o texto da Ana saiu com o login do Bruno"); assert.deepEqual(await noServidor(tI), []);
  assert.equal((await envios(pb.p)).length, 2, "os guardados da Ana continuam no aparelho, para ela");
  await privacidade(pb.p); await pb.p.close();
  // a Ana volta
  const pa = await L.pagina("ana", { contexto: ctx });
  const sT = await aguardar(async () => { const x = await noServidor(tT); return x.length ? x : null; }, 30000, 500);
  assert.ok(sT, "o texto da Ana não voltou"); assert.equal(sT.length, 1); assert.equal(sT[0].dono, L.apoio.ANA, "saiu com outro login");
  await pa.p.waitForFunction(() => /tela-e06\.png/.test(document.getElementById("solJoanaReanexar")?.textContent || ""), null, { timeout: 25000 });
  assert.deepEqual(await noServidor(tI), []);
  // a Ana descarta a mensagem com imagem pelo aviso
  await pa.p.click("#solJoanaReanexar [data-descartar]");
  assert.deepEqual(await envios(pa.p), []); assert.equal(await faixa(pa.p), "");
  evid["E-06"] = { texto_da_ana: sT, bruno_retomar: r }; await pa.p.close(); await ctx.close();
});

test("E-07 PREVENÇÃO DE DUPLICIDADE no reenvio: rede volta + vários avisos 'online' + a pessoa toca Enviar de novo ao mesmo tempo → uma mensagem, com a imagem", async () => {
  const pg = await L.pagina("ana"); await L.enviar(pg.p, `Joana, pedido do E-07 (${marca()}).`);
  const t = `Joana, não pode chegar duas vezes (E-07, ${marca()}).`;
  await semRede(pg, true); await tocar(pg.p, t, arq("a", "tela-e07.png")); await espera(1200);
  L.rede.fora(false); await pg.ctx.setOffline(false);
  // a caixa ainda tem o texto e o arquivo (a SOL não limpa quando falha): o toque e os avisos competem com o reenvio automático
  await Promise.all([pg.p.click("#btEnv"), pg.p.evaluate(() => { for (let i = 0; i < 3; i++) dispatchEvent(new Event("online")); })]);
  await pg.p.evaluate(() => { for (let i = 0; i < 2; i++) dispatchEvent(new Event("online")); });
  await aguardar(async () => (await noServidor(t)).length, 10000); await espera(3000);
  await pg.p.click("#btEnv").catch(() => {}); await espera(2000);   // e mais um toque depois de entregue
  const s = await noServidor(t);
  assert.equal(s.length, 1, "duplicou: " + JSON.stringify(s)); assert.deepEqual(s[0].anexos, [sha("a")]);
  assert.deepEqual(await envios(pg.p), []); await privacidade(pg.p);
  evid["E-07"] = { servidor: s, chamadas_post: L.chamadasRota.filter((c) => c.metodo === "POST").length }; await pg.sair();
});
