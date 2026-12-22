// D8 · Demanda 20 · SOL20-BOTAO-01 — teste executável do fluxo completo (7 etapas), com falhas, recuperação e duplicidades.
// Tudo local: repositórios git temporários, Chromium do Playwright, Maestro REAL do D1 @040253f só no laboratório; o resto SIMULADO.
// Uso: node --test --test-concurrency=1 teste/sol20.test.mjs   (ou bin/rodar.sh)
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, existsSync, mkdtempSync } from "node:fs";
import { join, dirname } from "node:path";
import { tmpdir } from "node:os";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { montarLaboratorio, fecharNavegador } from "../laboratorio.mjs";
import { git } from "../portas/git-lab.mjs";
import { Interrupcao } from "../fluxo.mjs";
import { criarMaestroSimulado } from "../portas/maestro-simulado.mjs";

const AQUI = dirname(fileURLToPath(import.meta.url)), sh = promisify(execFile);
const PEDIDO = "Joana, alterar o botão Consultar de cinza para azul #1D4ED8 e aumentar sua altura de 40 para 48 px.";
const evid = {}; const SAIDA = process.env.SOL20_SAIDA;
after(async () => { await fecharNavegador(); if (SAIDA) writeFileSync(join(SAIDA, "evidencias.json"), JSON.stringify(evid, null, 1) + "\n"); });

/** caminho completo até a prévia; devolve { L, f, ped, dm, r } */
async function ateAPrevia(opc = {}, texto = PEDIDO) {
  const L = await montarLaboratorio(opc), f = L.fluxo(opc.fluxo || {});
  const { pedido } = await f.solicitar({ texto, chave: opc.chave || "SOL20-BOTAO-01" });
  const r = await f.ciclo();
  return { L, f, ped: pedido, dm: "DM-" + pedido.codigo, r };
}
const aprovar = async (f, dm, r) => f.decidir({ demanda: dm, resultado: "aprovar", previa_sha256: r.previas[dm].manifesto_sha256 });
const ramos = (L) => git(L.lab.dir, ["--git-dir", L.lab.bare("laboratorio/app-ficticio"), "for-each-ref", "--format=%(refname:short) %(objectname)", "refs/heads/"]).split("\n");
const commitsNoRamo = (L, ramo) => Number(git(L.lab.dir, ["--git-dir", L.lab.bare("laboratorio/app-ficticio"), "rev-list", "--count", `main..${ramo}`]));
const linhasPTS = (L) => JSON.parse(existsSync(join(L.dir, "estado", "decisoes-pts.json")) ? readFileSync(join(L.dir, "estado", "decisoes-pts.json"), "utf8") : "[]");
const porFinalidade = (r) => r.ordens.reduce((m, o) => ((m[o.tarefa + "|" + o.finalidade] = (m[o.tarefa + "|" + o.finalidade] || 0) + 1), m), {});
function semDuplicidade(r, L) {
  for (const [k, n] of Object.entries(porFinalidade(r))) assert.equal(n, 1, `${n} ordens para ${k}`);
  for (const o of r.ordens.filter((x) => x.tipo === "executar")) assert.equal(commitsNoRamo(L, "entrega/" + o.codigo.toLowerCase()), 1, "mais de um commit no ramo de " + o.codigo);
}

test("F-01 caminho completo: Renato solicita → Joana interpreta → Maestro (D1 real) distribui → dev executa → auditor verifica → prévia → Renato aprova → encerrada", async () => {
  const t0 = Date.now(), { L, f, ped, dm, r } = await ateAPrevia(), t1 = Date.now();
  assert.equal(r.pedidos[0].situacao, "interpretado");
  assert.deepEqual(r.demandas.map((d) => [d.id, d.situacao]), [[dm, "aprovada_pelo_auditor"], [dm + "-AUD1", "concluida"]]);
  const ex = r.ordens.find((o) => o.tipo === "executar"), au = r.ordens.find((o) => o.tipo === "auditar");
  assert.equal(ex.para, "desenvolvedor-7", "o Maestro do D1 escolhe o D7 (frontend principal)"); assert.notEqual(au.para, ex.para, "auditor ≠ executor");
  // a mudança no repositório: só as duas propriedades do botão
  const ramo = "entrega/" + ex.codigo.toLowerCase(), diff = git(L.lab.dir, ["--git-dir", L.lab.bare("laboratorio/app-ficticio"), "diff", "-U0", "main", ramo]);
  assert.deepEqual(diff.split("\n").filter((l) => /^[-+] /.test(l)).sort(), ["+  background-color: #1d4ed8;", "+  height: 48px;", "-  background-color: #6b7280;", "-  height: 40px;"]);
  // auditoria com evidência
  const par = r.eventos.find((e) => e.tipo === "parecer"); assert.ok(par.dados.achados.every((a) => a.ok)); assert.equal(par.dados.medidas.depois["background-color"], "rgb(29, 78, 216)"); assert.equal(par.dados.medidas.depois.height, "48px");
  assert.equal(par.dados.medidas.antes["background-color"], "rgb(107, 114, 128)"); assert.equal(par.dados.medidas.antes.height, "40px");
  // prévia
  const pv = r.previas[dm], man = readFileSync(join(pv.dir, "manifesto.json")); assert.equal(createHash("sha256").update(man).digest("hex"), pv.manifesto_sha256);
  for (const [k, v] of Object.entries(JSON.parse(man).arquivos)) assert.equal(createHash("sha256").update(readFileSync(join(pv.dir, k))).digest("hex"), v, k);
  assert.ok(r.avisos[`previa|${dm}|${pv.commit}`], "Renato avisado da prévia");
  const t2 = Date.now(), d = await aprovar(f, dm, r); assert.equal(d.ok, true);
  const r2 = await f.ciclo(), t3 = Date.now();
  assert.equal(r2.pedidos[0].situacao, "encerrado"); assert.equal(r2.demandas[0].situacao, "encerrada"); semDuplicidade(r2, L);
  assert.equal(linhasPTS(L).length, 1);
  assert.deepEqual([...new Set(r2.eventos.map((e) => e.etapa))].sort(), [1, 2, 3, 4, 5, 6, 7], "as 7 etapas aparecem no diário");
  evid["F-01"] = { pedido: ped.codigo, ordens: r2.ordens, diff: diff.split("\n").filter((l) => /^[-+] /.test(l)), auditoria: par.dados, previa: { manifesto_sha256: pv.manifesto_sha256, medidas: pv.medidas },
    decisao: d.decisao, tempos_ms: { ate_a_previa: t1 - t0, da_decisao_ao_encerramento: t3 - t2 }, diario: r2.eventos.map((e) => `${e.n} [etapa ${e.etapa}] [${e.origem}] ${e.tipo}: ${e.texto}`) };
});

test("F-02 duplicidade no pedido: mesma chave duas vezes e o mesmo texto sem chave → um pedido, uma demanda, uma ordem", async () => {
  const L = await montarLaboratorio(), f = L.fluxo();
  const a = await f.solicitar({ texto: PEDIDO, chave: "SOL20-BOTAO-01" }), b = await f.solicitar({ texto: PEDIDO, chave: "SOL20-BOTAO-01" }), c = await f.solicitar({ texto: "  " + PEDIDO.replace(/\.$/, "") + "  " });
  assert.equal(a.novo, true); assert.equal(b.novo, false); assert.equal(c.novo, false); assert.equal(b.pedido.codigo, a.pedido.codigo); assert.equal(c.pedido.codigo, a.pedido.codigo);
  const r = await f.ciclo(); assert.equal(r.pedidos.length, 1); assert.equal(r.demandas.filter((d) => !d.id.includes("-AUD")).length, 1); semDuplicidade(r, L); assert.equal(r.repetidos.pedidos, 2);
  evid["F-02"] = { pedidos: r.pedidos, repetidos: r.repetidos };
});

test("F-03 pedido ambíguo: a Joana pergunta em vez de adivinhar; nada é distribuído; com a resposta, segue até a prévia", async () => {
  const L = await montarLaboratorio(), f = L.fluxo();
  const { pedido } = await f.solicitar({ texto: "Joana, deixa o botão Consultar mais destacado e maior.", chave: "AMBIGUO" });
  let r = await f.ciclo(); assert.equal(r.pedidos[0].situacao, "aguardando_esclarecimento"); assert.deepEqual(r.ordens, []); assert.deepEqual(r.demandas, []);
  const perg = Object.values(r.avisos).find((a) => a.para === "renato").texto; assert.match(perg, /cor nova em hexadecimal/); assert.match(perg, /altura/);
  await f.responder({ pedido: pedido.codigo, texto: "Azul #1D4ED8 e altura de 40 para 48 px." });
  r = await f.ciclo(); assert.equal(r.demandas[0].situacao, "aprovada_pelo_auditor"); assert.ok(r.previas["DM-" + pedido.codigo]);
  evid["F-03"] = { pergunta: perg, depois: r.demandas };
});

test("F-04 Joana indisponível duas vezes: o pedido fica guardado e é interpretado quando ela volta", async () => {
  const { L, r } = await ateAPrevia({ falhas: { joana: { indisponivel: 2 } } });
  assert.equal(r.eventos.filter((e) => e.tipo === "falha_transitoria" && e.etapa === 2).length, 2); assert.equal(r.demandas[0].situacao, "aprovada_pelo_auditor"); semDuplicidade(r, L);
});

test("F-05 ninguém disponível: o Maestro não emite ordem e avisa a Joana; quando a janela abre, distribui uma vez", async () => {
  const L = await montarLaboratorio(), fechado = { "desenvolvedor-7": false, "desenvolvedor-8": false, "desenvolvedor-3": true, "desenvolvedor-5": true };
  const f = L.fluxo({ janela: fechado }); await f.solicitar({ texto: PEDIDO, chave: "SOL20-BOTAO-01" });
  let r = await f.ciclo(); assert.deepEqual(r.ordens, []);
  const av = Object.values(r.avisos).find((a) => a.para === "joana" && /D7|D8/.test(a.texto)); assert.ok(av, "aviso à Joana"); assert.match(av.texto, /janela|indispon/i);
  r = await f.ciclo(); assert.deepEqual(r.ordens, [], "repetir o ciclo não emite nada");
  r = await L.fluxo().ciclo(); assert.equal(r.demandas[0].situacao, "aprovada_pelo_auditor"); semDuplicidade(r, L);
  evid["F-05"] = { aviso_joana: av.texto };
});

test("F-06 o desenvolvedor cai antes do commit: retomada no MESMO ramo, um commit só; caindo 3 vezes, a ordem fica impedida e a Joana é avisada", async () => {
  const a = await ateAPrevia({ falhas: { dev: { "desenvolvedor-7": { falhas: { cair_antes_do_commit: 1 } } } } });
  assert.equal(a.r.eventos.filter((e) => e.tipo === "falha_transitoria" && e.etapa === 4).length, 1); assert.equal(a.r.demandas[0].situacao, "aprovada_pelo_auditor"); semDuplicidade(a.r, a.L);
  const b = await ateAPrevia({ falhas: { dev: { "desenvolvedor-7": { falhas: { cair_antes_do_commit: 9 } } } } });
  const o = b.r.ordens.find((x) => x.tipo === "executar"); assert.equal(o.estado, "impedida"); assert.ok(Object.values(b.r.avisos).some((x) => x.para === "joana" && /impedida/.test(x.texto)));
  assert.equal(b.r.ordens.length, 1, "não reemite para outro dev por conta própria (decisão da Joana)"); assert.equal(Object.keys(b.r.previas).length, 0);
  evid["F-06"] = { retomada: a.r.ordens, impedida: o };
});

test("F-07 entrega com a cor errada: o auditor reprova (A-3), a correção volta ao autor, a 2ª auditoria aprova e a prévia é só do commit aprovado", async () => {
  const { L, r, dm } = await ateAPrevia({ falhas: { dev: { "desenvolvedor-7": { falhas: { cor_errada: true, so_em: "execucao" } } } } });
  const pareceres = r.eventos.filter((e) => e.tipo === "parecer"); assert.deepEqual(pareceres.map((p) => p.texto.split(" ")[1]), ["CORRIGIR", "APROVADO"]);
  assert.ok(pareceres[0].dados.achados.some((a) => a.id === "A-3" && !a.ok && /rgb\(29, 78, 217\)/.test(a.txt)));
  const cor = r.ordens.find((o) => o.finalidade === "correcao-1"); assert.equal(cor.para, "desenvolvedor-7", "a correção vai ao autor");
  assert.notEqual(r.ordens.find((o) => o.finalidade === "auditoria-2").para, "desenvolvedor-7");
  const aprovado = r.demandas.find((d) => d.id === dm); assert.equal(aprovado.situacao, "aprovada_pelo_auditor");
  assert.equal(r.previas[dm].medidas.depois.cor, "rgb(29, 78, 216)"); semDuplicidade(r, L);
  evid["F-07"] = { pareceres: pareceres.map((p) => ({ texto: p.texto, falhas: p.dados.achados.filter((a) => !a.ok) })), ordens: r.ordens };
});

test("F-08 entrega que mexe em outro elemento (título): o auditor reprova por A-2 e A-4 (diferença fora do botão)", async () => {
  const { r } = await ateAPrevia({ falhas: { dev: { "desenvolvedor-7": { falhas: { altera_outro: true, so_em: "execucao" } } } } });
  const p = r.eventos.find((e) => e.tipo === "parecer"); assert.match(p.texto, /CORRIGIR/);
  const f = p.dados.achados.filter((a) => !a.ok).map((a) => a.id); assert.ok(f.includes("A-2") && f.includes("A-4"), f.join());
  assert.equal(r.demandas[0].situacao, "aprovada_pelo_auditor", "corrigida na rodada 2");
  evid["F-08"] = { falhas: p.dados.achados.filter((a) => !a.ok) };
});

test("F-09 conclusão sem a linha ENTREGA: o Maestro (E-1 do D1) segura em decisão, não abre auditoria e avisa a Joana", async () => {
  const { r } = await ateAPrevia({ falhas: { dev: { "desenvolvedor-7": { falhas: { sem_entrega: true } } } } });
  assert.equal(r.demandas[0].situacao, "em_decisao"); assert.match(r.demandas[0].motivo, /E-1/); assert.ok(!r.ordens.some((o) => o.tipo === "auditar"));
  assert.ok(Object.values(r.avisos).some((a) => a.para === "joana" && /E-1/.test(a.texto))); assert.deepEqual(r.previas, {});
});

test("F-10 o auditor cai durante a auditoria: a ordem é retomada e o parecer sai uma vez", async () => {
  const { L, r } = await ateAPrevia({ falhas: { auditor: { "desenvolvedor-3": { falhas: { cair: 1 } } } } });
  assert.equal(r.eventos.filter((e) => e.tipo === "parecer").length, 1); assert.equal(r.demandas[0].situacao, "aprovada_pelo_auditor"); semDuplicidade(r, L);
});

test("F-11 a prévia falha: nada é apresentado e nenhuma decisão é aceita até a prévia sair; depois sai uma vez", async () => {
  const { L, f, dm, r } = await ateAPrevia({ falhas: { previa: { cair: 1 } } });
  assert.ok(r.previas[dm], "saiu na 2ª tentativa do mesmo ciclo"); assert.equal(r.eventos.filter((e) => e.tipo === "previa").length, 1);
  const L2 = await montarLaboratorio({ falhas: { previa: { cair: 99 } } }), f2 = L2.fluxo(); const { pedido } = await f2.solicitar({ texto: PEDIDO, chave: "X" });
  const r2 = await f2.ciclo(); assert.deepEqual(r2.previas, {}); assert.ok(Object.values(r2.avisos).some((a) => a.para === "joana" && /prévia/.test(a.texto))); assert.ok(!Object.keys(r2.avisos).some((k) => k.startsWith("previa|")));
  const d = await f2.decidir({ demanda: "DM-" + pedido.codigo, resultado: "aprovar", previa_sha256: "0".repeat(64) }); assert.equal(d.ok, false); assert.match(d.motivo, /prévia/);
});

test("F-12 decisão do Renato só vale vinculada: APROVO escrito, outra prévia, outra pessoa e decisão forjada não encerram; a válida encerra uma vez", async () => {
  const { L, f, dm, r } = await ateAPrevia();
  assert.deepEqual(await f.mensagem({ texto: "APROVO" }), { decisao: false });
  assert.match((await f.decidir({ demanda: dm, resultado: "aprovar", previa_sha256: "a".repeat(64) })).motivo, /outra prévia/);
  assert.match((await f.decidir({ demanda: dm, resultado: "aprovar", previa_sha256: r.previas[dm].manifesto_sha256, por: "joana" })).motivo, /só o Renato/);
  // forjada direto no estado: prova PTS inexistente → o D1 (FS-9) não encerra
  const est = JSON.parse(readFileSync(f.arquivo, "utf8")); const ap = JSON.parse(est.maestro).estado.demandas[0].aprovacao;
  est.decisoes.push({ demanda: dm, referencia: ap.ordem, commit: ap.commit, resultado: "aprovar", por: "renato", em: new Date().toISOString(), prova: { tipo: "pts_decisao", id: 12345 } });
  writeFileSync(f.arquivo, JSON.stringify(est));
  let r2 = await f.ciclo(); assert.equal(r2.demandas[0].situacao, "aprovada_pelo_auditor"); assert.equal(r2.pedidos[0].situacao, "interpretado");
  const est2 = JSON.parse(readFileSync(f.arquivo, "utf8")); est2.decisoes = []; writeFileSync(f.arquivo, JSON.stringify(est2));
  const a = await aprovar(f, dm, r), b = await aprovar(f, dm, r); assert.equal(a.ok, true); assert.equal(b.repetida, true);
  r2 = await f.ciclo(); assert.equal(r2.demandas[0].situacao, "encerrada"); assert.equal(linhasPTS(L).length, 1);
  // forjada com OUTRO commit (laboratório separado): o D1 (F-3) põe em decisão, não encerra
  const x = await ateAPrevia({ chave: "Y" }), ex = JSON.parse(readFileSync(x.f.arquivo, "utf8")), apx = JSON.parse(ex.maestro).estado.demandas[0].aprovacao;
  const lx = x.L.fluxo(); const linha = JSON.parse(JSON.stringify(apx));
  ex.decisoes.push({ demanda: x.dm, referencia: apx.ordem, commit: "1".repeat(40), resultado: "aprovar", por: "renato", em: new Date().toISOString(), prova: { tipo: "pts_decisao", id: 9001 } });
  writeFileSync(x.f.arquivo, JSON.stringify(ex)); const rx = await lx.ciclo();
  assert.equal(rx.demandas[0].situacao, "em_decisao"); assert.match(rx.demandas[0].motivo, /não corresponde/); assert.notEqual(rx.pedidos[0].situacao, "encerrado");
  evid["F-12"] = { aprovo_texto: r2.eventos.find((e) => e.tipo === "aprovo_texto_ignorado").texto, recusas: r2.eventos.filter((e) => e.tipo === "decisao_recusada").map((e) => e.texto), forjada_outro_commit: rx.demandas[0].motivo, aprovacao: linha.ordem };
});

test("F-13 Renato rejeita pela prévia: a demanda vai para decisão da Joana e NÃO encerra", async () => {
  const { f, dm, r } = await ateAPrevia();
  const d = await f.decidir({ demanda: dm, resultado: "rejeitar", previa_sha256: r.previas[dm].manifesto_sha256, motivo: "prefiro outro tom de azul" }); assert.equal(d.ok, true);
  const r2 = await f.ciclo(); assert.equal(r2.demandas[0].situacao, "em_decisao"); assert.match(r2.demandas[0].motivo, /rejeitar/); assert.notEqual(r2.pedidos[0].situacao, "encerrado");
  assert.ok(Object.values(r2.avisos).some((a) => a.para === "joana" && /rejeitar/.test(a.texto)));
});

for (const p of ["apos_interpretar", "apos_rodada", "apos_emitir", "apos_dev", "apos_auditor", "apos_previa", "apos_decisao_pts"]) {
  test(`F-14 queda do orquestrador ${p.replace("_", " ")}: outro orquestrador retoma do estado gravado e termina sem duplicar nada`, async () => {
    const L = await montarLaboratorio(), f1 = L.fluxo({ interromperEm: p });
    const { pedido } = await f1.solicitar({ texto: PEDIDO, chave: "SOL20-BOTAO-01" }), dm = "DM-" + pedido.codigo;
    let caiu = false;
    try { const r = await f1.ciclo(); await f1.decidir({ demanda: dm, resultado: "aprovar", previa_sha256: r.previas[dm].manifesto_sha256 }); await f1.ciclo(); } catch (e) { if (!(e instanceof Interrupcao)) throw e; caiu = true; }
    assert.ok(caiu, "a queda aconteceu");
    const f2 = L.fluxo(); let r = await f2.ciclo();
    if (r.pedidos[0].situacao !== "encerrado") { if (!r.decisoes.length) await f2.decidir({ demanda: dm, resultado: "aprovar", previa_sha256: r.previas[dm].manifesto_sha256 }); r = await f2.ciclo(); }
    assert.equal(r.pedidos[0].situacao, "encerrado"); semDuplicidade(r, L); assert.equal(linhasPTS(L).length, 1); assert.equal(r.decisoes.length, 1);
    assert.equal(r.eventos.filter((e) => e.tipo === "previa").length, 1, "uma prévia apresentada");
    (evid["F-14"] ??= {})[p] = { ordens: r.ordens.length, emissoes_repetidas: r.eventos.filter((e) => e.tipo === "ordem_repetida").length, entrega_retomada: r.eventos.some((e) => /retomada/.test(e.texto)) };
  });
}

test("F-15 execuções simultâneas (3 processos): a trava deixa um orquestrador por vez; o mesmo pedido de 3 processos vira um só", async () => {
  const L = await montarLaboratorio(), P = join(AQUI, "..", "bin", "processo.mjs"), run = (...a) => sh(process.execPath, [P, L.dir, ...a]).then((x) => JSON.parse(x.stdout.trim().split("\n").pop()));
  const sol = await Promise.all([1, 2, 3].map(() => run("solicitar", JSON.stringify({ texto: PEDIDO, chave: "SOL20-BOTAO-01" }))));
  assert.equal(sol.filter((x) => x.novo).length, 1); assert.equal(new Set(sol.map((x) => x.pedido)).size, 1);
  const sem = await Promise.all([1, 2, 3].map(() => run("ciclo")));   // sem espera: quem não pega a trava sai "ocupado"
  assert.ok(sem.some((x) => !x.ocupado));
  const com = await Promise.all([1, 2, 3].map(() => run("ciclo-esperando")));   // com espera: um depois do outro
  assert.ok(com.every((x) => !x.ocupado));
  const r = await L.fluxo().ciclo(); assert.equal(r.demandas[0].situacao, "aprovada_pelo_auditor"); semDuplicidade(r, L); assert.equal(r.pedidos.length, 1);
  evid["F-15"] = { solicitar: sol, ciclo_sem_espera: sem, ciclo_com_espera: com };
});

test("F-16 duas mensagens diferentes ao mesmo tempo (Consultar e Limpar): duas demandas independentes, executores diferentes, ambas encerradas", async () => {
  const L = await montarLaboratorio(), f = L.fluxo();
  const [a, b] = await Promise.all([f.solicitar({ texto: PEDIDO, chave: "SOL20-BOTAO-01" }), f.solicitar({ texto: "Joana, mudar o botão Limpar para cinza-claro #E5E7EB e a altura de 40 para 48 px.", chave: "SOL20-BOTAO-02" })]);
  let r = await f.ciclo(); const ex = r.ordens.filter((o) => o.tipo === "executar");
  assert.equal(ex.length, 2); assert.notEqual(ex[0].para, ex[1].para, "cada executor pega uma"); semDuplicidade(r, L);
  for (const p of [a, b]) assert.equal((await aprovar(f, "DM-" + p.pedido.codigo, r)).ok, true);
  r = await f.ciclo(); assert.deepEqual(r.pedidos.map((p) => p.situacao), ["encerrado", "encerrado"]);
  const pv = Object.values(r.previas).map((p) => p.medidas.depois); assert.deepEqual(pv.map((x) => x.altura), ["48px", "48px"]);
  evid["F-16"] = { ordens: r.ordens };
});

test("F-17 portas substituíveis: o mesmo caminho com o Maestro SIMULADO no lugar do real; porta fora do contrato é recusada", async () => {
  const { f, dm, r } = await ateAPrevia({ maestro: "simulado" });
  assert.equal(f.origens.maestro.origem, "simulado"); assert.equal(r.demandas[0].situacao, "aprovada_pelo_auditor");
  await aprovar(f, dm, r); assert.equal((await f.ciclo()).pedidos[0].situacao, "encerrado");
  const L = await montarLaboratorio(); assert.throws(() => L.fluxo({ portas: { auditor: { origem: "simulado" } } }), /porta auditor: falta auditar/);
  assert.throws(() => L.fluxo({ portas: { joana: { origem: "talvez", interpretar() {} } } }), /origem "talvez" inválida/);
});

test("F-18 separação simulado × real: todo evento diz a origem; o Maestro é componente real do D1 no laboratório; nenhum componente real em operação", async () => {
  const { f, dm, r } = await ateAPrevia(); await aprovar(f, dm, r); const r2 = await f.ciclo();
  const orig = Object.fromEntries(Object.entries(f.origens).map(([k, v]) => [k, v.origem]));
  assert.deepEqual(orig, { joana: "simulado", maestro: "componente_real_laboratorio", central: "simulado", desenvolvedor: "simulado", auditor: "simulado", previa: "simulado", decisao: "simulado" });
  assert.ok(r2.eventos.every((e) => ["simulado", "componente_real_laboratorio", "orquestrador"].includes(e.origem)));
  assert.ok(!r2.eventos.some((e) => e.origem === "real"));
  evid["F-18"] = { portas: f.origens, eventos_por_origem: r2.eventos.reduce((m, e) => ((m[e.origem] = (m[e.origem] || 0) + 1), m), {}) };
});

test("F-19 falha definitiva do desenvolvedor (botão que não existe): a ordem fica impedida na hora, nada é entregue e a Joana é avisada", async () => {
  const { r } = await ateAPrevia({}, "Joana, alterar o botão Exportar para azul #1D4ED8 e a altura de 40 para 48 px.");
  const o = r.ordens.find((x) => x.tipo === "executar"); assert.equal(o.estado, "impedida");
  assert.ok(Object.values(r.avisos).some((a) => a.para === "joana" && /Exportar/.test(a.texto))); assert.ok(!r.ordens.some((x) => x.tipo === "auditar")); assert.deepEqual(r.previas, {});
  evid["F-19"] = { aviso: Object.values(r.avisos).find((a) => a.para === "joana" && /Exportar/.test(a.texto)).texto };
});

test("F-20 a Joana lê \"de #AAAAAA para #BBBBBB\" (piloto oficial 22/12): a cor nova é a de depois do \"para\"; cores sem de/para ou iguais viram pergunta", async () => {
  const { criarJoanaSimulada } = await import("../portas/joana-simulada.mjs"), j = criarJoanaSimulada();
  const a = await j.interpretar("Joana, alterar o botão Consultar de cinza #6B7280 para azul #1D4ED8 e aumentar sua altura de 40 para 48 px.");
  assert.deepEqual([a.especificacao.mudancas[0].de, a.especificacao.mudancas[0].para], ["#6b7280", "#1d4ed8"]);
  assert.match((await j.interpretar("botão Consultar #6B7280 #1D4ED8, altura de 40 para 48 px")).pergunta, /qual das cores/);
  assert.match((await j.interpretar("botão Consultar de #1D4ED8 para #1D4ED8, altura de 40 para 48 px")).pergunta, /diferente da atual/);
});
