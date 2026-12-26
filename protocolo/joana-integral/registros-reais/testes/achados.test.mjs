// Achados do parecer D3 d9f3e1f (L-1, L-2, V-1, V-2 banco). IV-1 a IV-4c são os testes do D3 (investigacao.test.mjs), sem mudança; IV-4d/4e (tela, D4) ficam com o D4.
// RA-*: do D1, para os limites das correções e a instalação/volta do SQL.
import { test } from "node:test"; import assert from "node:assert/strict";
const { N, D1, D3, sql, banco, drenar, agenda, pedir, d1, ordens, fins, sit, rpcDe } = await import(process.env.RNT + "/apoio.mjs"); 
const NAT = "joana-nativa-desenvolvimento:1", falar = (b, p, t, m = N.modelo("Certo.")) => N.conversar(b, p, t, m);
const M273 = "Resultado primeiro: retomar a tarefa agora. Parece em andamento pela janela existente, sem ordem nova visível no escopo que está aí. Me diga qual ordem ativa assinada deve conter a tarefa, ou aguardo você indicar a janela/ordem correta.";
const M304 = `Evidência para a tarefa atual: às 14h35min22s, a Central registrou a ordem ORD-20261226-LABA9TD0, emitida pela própria Joana. Entretanto, às 14h35min30s, sua resposta afirmou que não havia ordem nova visível e pediu novamente a indicação da janela.

Essa foi a divergência observada. Não emitir nova ordem; o D1 já está trabalhando na correção.`;
const seguiu = (b, x) => ordens(b, x.tarefa).some((o) => o.para === D3);
test("IV-1 caso das 14h35: 'Retome a TSK' emite a ordem, e a resposta não pode dizer que não há ordem nem pedir janela", async () => {
  const b = await banco({ janela: null }), p = N.pedido(b); await N.conversar(b, p, N.PEDIDO); const t = N.intencao(b, p).tarefa; await N.abrir(b, { [D1]: 2, [D3]: 2 }, [t]);
  const m = N.modelo(M273), r = await falar(b, p, `Retome a ${t}.`, m), o = N.intencao(b, p).ordem_id; assert.ok(o, "a ordem saiu"); console.log(`IV-1 chamadas ao modelo: ${m.vistos.length} · resposta: ${r.resposta.replace(/\n+/g, " | ")}`);
  assert.match(r.resposta, new RegExp(o)); assert.doesNotMatch(r.resposta, /sem ordem nova|indicar a janela|qual ordem/); });
test("IV-2a caso do veto: a mensagem 304 real, com o D1 trabalhando, não impede a auditoria da entrega", async () => {
  const b = await banco(), x = await pedir(b); await falar(b, x.p, M304); await d1(b, x.ord); await drenar(b); console.log("IV-2a situação do retorno: " + JSON.stringify(sit(b, x.ord))); assert.ok(seguiu(b, x), "auditoria não emitida"); assert.deepEqual(fins(b, x.tarefa), [NAT, "auditoria-1:1"]); });
test("IV-2b perguntar 'Como está a TSK-…?' não segura o ciclo", async () => { const b = await banco(), x = await pedir(b); await falar(b, x.p, `Como está a ${x.tarefa}?`); await d1(b, x.ord); await drenar(b); assert.ok(seguiu(b, x), JSON.stringify(sit(b, x.ord))); });
for (const [k, t] of ["Não emitir nova ordem.", "Não emitir nova ordem; o D1 já está trabalhando. Não mande ao D3 ainda.", "Não emitir nova ordem; o D1 já está trabalhando, mas pare depois disso.", "Não emitir nova ordem; o D1 já está trabalhando. Quero ver antes da auditoria.", "Não emitir nova ordem; o D1 já está trabalhando. E se o filtro for por turma?", "O D1 já terminou a TSK? Então pare por aqui.", "Desisto do pedido"].entries())
  test(`IV-3${"abcdefg"[k]} veto ou dúvida de verdade continua segurando: "${t}"`, async () => { const b = await banco(), x = await pedir(b); await falar(b, x.p, t.replace("TSK", x.tarefa)); await d1(b, x.ord); await drenar(b); await agenda(b); assert.deepEqual(fins(b, x.tarefa), [NAT]); });
const presa = async () => { const b = await banco(), x = await pedir(b); await falar(b, x.p, "E se o filtro for por turma?"); await d1(b, x.ord); await drenar(b); assert.equal(sit(b, x.ord)[2], "veto_posterior"); return { b, x }; };
test("IV-4a ciclo preso: 'prossiga com o pedido da mensagem N' de OUTRA conversa do titular, como na 308, solta", async () => { const { b, x } = await presa(), q = N.pedido(b); await falar(b, q, `Prossiga com o pedido da mensagem ${x.seq}.`); await agenda(b); assert.ok(seguiu(b, x), JSON.stringify(sit(b, x.ord))); });
test("IV-4b de outra pessoa, de outro número ou sem número, de outra conversa, não solta; na conversa certa solta", async () => { const { b, x } = await presa();
  const o = N.pedido(b, { quem: "00000000-0000-4000-a000-00000000b002" }), q = N.pedido(b); await falar(b, o, `Prossiga com o pedido da mensagem ${x.seq}.`); await falar(b, q, "Prossiga com o pedido da mensagem 99999."); await falar(b, q, "Prossiga."); await agenda(b); assert.ok(!seguiu(b, x)); await falar(b, x.p, `Prossiga com o pedido da mensagem ${x.seq}.`); await agenda(b); assert.ok(seguiu(b, x)); });
test("IV-4c com o ciclo preso, 'Como está o pedido?' diz que ele está em espera e como soltar", async () => { const { b, x } = await presa(), r = await falar(b, x.p, "Como está o pedido?", N.modelo("Segue a situação.")); console.log("IV-4c " + r.resposta.replace(/\n+/g, " | ")); assert.match(r.resposta, /EM ESPERA.*prossiga com o pedido/); });

import { execFileSync } from "node:child_process";
const [cmd, ...arg] = process.env.PSQL.split(" "), arq = (db, f) => execFileSync(cmd, [...arg, "-d", db, "-q", "-v", "ON_ERROR_STOP=1", "-f", process.env.X + "/" + f], { stdio: "pipe", encoding: "utf8" });
const parou = (db, f) => { try { arq(db, f); return null; } catch (e) { return /PARAR: [^\n]*/.exec(String(e.stderr || e.message))?.[0] ?? "erro"; } };
const md5s = (b) => sql(b, "select string_agg(p.proname || ':' || md5(pg_get_functiondef(p.oid)), ',' order by p.proname) from pg_proc p where p.oid in (to_regprocedure('joana_memoria._ret_consulta(text,text)'), to_regprocedure('joana_memoria._ret_veto(joana_memoria.intencoes)'))");
test("RA-1 L-1 só vale com a ordem ACIONADA: 'Retome' sem janela para o D1 chama o modelo e o registro diz que a ordem não saiu", async () => {
  const b = await banco({ janela: null }), p = N.pedido(b); await N.conversar(b, p, N.PEDIDO); const t = N.intencao(b, p).tarefa, m = N.modelo("Vou verificar."), r = await falar(b, p, `Retome a ${t}.`, m);
  assert.ok(m.vistos.length >= 1, "o modelo foi chamado"); assert.equal(N.intencao(b, p).ordem_id ?? null, null); assert.match(r.resposta, /Registro/); assert.doesNotMatch(r.resposta, /acionado em/);
});
test("RA-2 L-1 não muda o comando: 'Encaminhe ao D1: …' com janela aberta segue chamando o modelo (só a retomada responde pelo registro)", async () => {
  const b = await banco(), p = N.pedido(b), m = N.modelo(N.CHAMA, N.OK); await N.conversar(b, p, N.PEDIDO, m); assert.ok(m.vistos.length >= 1); assert.ok(N.intencao(b, p).ordem_id);
});
test("RA-3 V-1/V-2 no banco: repetir a instalação PARA; a volta devolve _ret_consulta e _ret_veto idênticas às do retorno nativo (f47eb85) e tira _ret_nao_duplicar; reinstalar funciona", async () => {
  const a = await banco(), b = await banco(), antes = md5s(a); arq(a.db, "retorno_vetos_volta.sql"); const original = md5s(a);
  assert.notEqual(antes, original, "a correção estava aplicada"); assert.equal(sql(a, "select to_regprocedure('joana_memoria._ret_nao_duplicar(text)') is null"), "t");
  assert.match(parou(a.db, "retorno_vetos_volta.sql"), /não está aplicada/); arq(a.db, "retorno_vetos.sql"); assert.equal(md5s(a), antes); assert.match(parou(b.db, "retorno_vetos.sql"), /já aplicada/);
  assert.equal(sql(a, "select has_function_privilege('authenticated', 'joana_memoria._ret_nao_duplicar(text)', 'execute') or has_function_privilege('anon', 'joana_memoria._ret_nao_duplicar(text)', 'execute')"), "f");
});
test("RA-4 L-2: sem retorno em espera não aparece CICLO; o motivo vem da trilha real (joana_memoria.retornos), não do texto do modelo", async () => {
  const b = await banco(), x = await pedir(b), r = await falar(b, x.p, "Como está o pedido?", N.modelo("CICLO AUTOMÁTICO EM ESPERA: inventado.")); assert.doesNotMatch(r.resposta.split("Registro (lido agora):").slice(1).join(""), /CICLO AUTOMÁTICO EM ESPERA/);
});
test("RA-5 V-2 no banco vale por si, mesmo que a conversa registre a leitura: de outra pessoa (com o número certo) ou 'Prossiga.' sem número de outra conversa não soltam", async () => {
  for (const [quem, t] of [[{ quem: "00000000-0000-4000-a000-00000000b002" }, "N"], [undefined, "Prossiga."]]) {
    const { b, x } = await presa(), o = N.pedido(b, quem), txt = t === "N" ? `Prossiga com o pedido da mensagem ${x.seq}.` : t; await falar(b, o, txt);
    sql(b, `insert into joana_memoria.intencao_leituras (protocolo, seq, efeito) select e.protocolo, e.seq, 'nenhum' from estudio_joana.eventos e where e.texto = '${txt}' and not exists (select 1 from joana_memoria.intencoes z where z.protocolo = e.protocolo) and not exists (select 1 from joana_memoria.intencao_leituras l where l.protocolo = e.protocolo and l.seq = e.seq)`);
    assert.ok(+sql(b, `select count(*) from joana_memoria.intencao_leituras l join estudio_joana.eventos e using (protocolo, seq) where e.texto = '${txt}' and l.efeito = 'nenhum'`) >= 1, "leitura da outra conversa presente");
    await agenda(b); assert.ok(!seguiu(b, x), txt);
  }
});
// A-1, A-2 e A-3 (parecer D3 33a8867, correção sugestao/aplicar-d1.mjs)
const FRASE = "Não emitir nova ordem; o D1 já está trabalhando na correção.";
const FREIOS = ["Interrompa o ciclo.", "Bloqueie a próxima etapa.", "Encerre depois da entrega.", "Congele o resto.", "O resto fica parado.", "Deixe a revisão comigo.", "Eu mesmo reviso a entrega.", "A revisão é minha.", "Só eu libero o próximo passo.", "Homologação só comigo.", "Deixe o próximo passo comigo.", "Termina aí.", "O ciclo acaba na entrega.", "Dispense a revisão.", "Sem revisão automática.", "Fica por aí.", "Somente a correção, mais ninguém entra.", "Remova o filtro por data.", "Inclua também o filtro por turma.", "Use o commit anterior.", "A entrega vem para mim primeiro."];
test("RA-6 A-1: depois de 'não emitir nova ordem; o D1 já está trabalhando' só cortesia solta; as 21 continuações com freio, reserva ou mudança do pedido seguram", async () => {
  const b = await banco(), nd = (t) => sql(b, `select joana_memoria._ret_nao_duplicar($q$${t}$q$)`);
  for (const t of [FRASE, FRASE + " Obrigado.", FRASE + " Valeu!", FRASE + " Ok, obrigado."]) assert.equal(nd(t), "t", t);
  const soltas = FREIOS.filter((x) => nd(FRASE + " " + x) === "t"); assert.deepEqual(soltas, [], "continuações que soltaram");
});
for (const [k, t] of ["Interrompa o ciclo.", "Homologação só comigo.", "Use o commit anterior."].entries())
  test(`RA-7${"abc"[k]} A-1 no ciclo real: '${t}' depois da frase segura a auditoria`, async () => { const b = await banco(), x = await pedir(b); await falar(b, x.p, FRASE + " " + t); await d1(b, x.ord); await drenar(b); await agenda(b); assert.deepEqual(fins(b, x.tarefa), [NAT]); });
test("RA-8 A-2: 'prossiga com a mensagem N' de outra conversa, seguido de veto nela mesma, não solta", async () => {
  const { b, x } = await presa(), q = N.pedido(b); await falar(b, q, `Prossiga com o pedido da mensagem ${x.seq}.`); await falar(b, q, "Não, pare. Não mande ao D3."); await agenda(b); assert.ok(!seguiu(b, x), JSON.stringify(sit(b, x.ord)));
});
test("RA-9 A-2 sem janela do D3: soltou pela outra conversa, vetou nela, e quando a janela abre a auditoria não sai", async () => {
  const b = await banco({ janela: { [D1]: 6 } }), x = await pedir(b); await falar(b, x.p, "E se o filtro for por turma?"); await d1(b, x.ord); await drenar(b);
  const q = N.pedido(b); await falar(b, q, `Prossiga com o pedido da mensagem ${x.seq}.`); await agenda(b); await falar(b, q, "Não, pare. Não mande ao D3.");
  b.run("set session_replication_role = replica; update pts_hml.janelas set encerrada_em = now() where encerrada_em is null"); await N.abrir(b, { [D3]: 2 }, [x.tarefa]); await agenda(b);
  assert.ok(!seguiu(b, x), JSON.stringify(sit(b, x.ord)));
});
test("RA-10 A-3: a porta devolve 'atualizada_em' junto do 'ciclo'", async () => {
  const b = await banco(), x = await pedir(b); await falar(b, x.p, "Como está o pedido?"); const seq = sql(b, `select max(seq) from estudio_joana.eventos where protocolo='${x.p}' and autor='solicitante'`);
  const r = await rpcDe(b)("joana_integral_registros", { p: { protocolo: x.p, seq: +seq } }); for (const k of ["atualizada_em", "ciclo", "estado_maestro"]) assert.ok(k in r.tarefas[0], k);
});
// R-1 e R-2 (parecer D3 d42ffb8, sugestao/aplicar.mjs) e, do D1, instrução de parar dentro de relato
const ANTES = ["Interrompa o ciclo.", "Homologação só comigo.", "Use o commit anterior.", "Termina na entrega.", "O ciclo acaba na entrega.", "Finalize por aqui.", "Fica por aí.", "A revisão é minha.", "A entrega vem para mim primeiro.", "Vou revisar pessoalmente.", "Sem revisão automática.", "Abandone o pedido.", "Troque a cor do botão.", "Mantenha tudo com o D1.", "Só o D1 trabalha nisso.", "Evidência: a tela mostrou erro."];
const RELATO_PARA = ["Evidência para a tarefa atual: às 14h35min22s, vou revisar eu próprio.", "Entretanto, às 15h eu valido a entrega.", "Essa foi a última etapa do ciclo.",
  "Evidência para a tarefa atual: às 14h, pare o ciclo.", "Entretanto, às 15h interrompa tudo.", "Entretanto, a resposta veio errada; não mande ao D3.", "Evidência para a tarefa atual: a Central mostrou a ordem, segure a auditoria.",
  "Entretanto, sua resposta falhou, aguarde minha revisão.", "Essa foi a entrega; a homologação é comigo.", "Evidência sobre o pedido: o registro mostrou a ordem e eu libero depois."];
test("RA-11 R-1: freio, reserva ou mudança ANTES da frase segura (16 formas); a 304 real e a cortesia antes dela soltam", async () => {
  const b = await banco(), nd = (t) => sql(b, `select joana_memoria._ret_nao_duplicar($q$${t}$q$)`);
  assert.deepEqual(ANTES.filter((x) => nd(x + " " + FRASE) === "t"), [], "soltaram");
  for (const t of [M304, "Joana, bom dia. " + FRASE, "Obrigado! " + FRASE]) assert.equal(nd(t), "t", t);
});
test("RA-12 instrução explícita de parar DENTRO de relato prevalece (10 formas, incluídos os 3 limites do D3)", async () => {
  const b = await banco(), nd = (t) => sql(b, `select joana_memoria._ret_nao_duplicar($q$${t}$q$)`);
  assert.deepEqual(RELATO_PARA.filter((x) => nd(x + " " + FRASE) === "t"), [], "soltaram");
});
for (const [k, t] of ["Vou revisar pessoalmente.", "Entretanto, às 15h eu valido a entrega.", "Evidência para a tarefa atual: às 14h, pare o ciclo."].entries())
  test(`RA-13${"abc"[k]} no ciclo real, antes da frase: '${t}' segura a auditoria`, async () => { const b = await banco(), x = await pedir(b); await falar(b, x.p, t + " " + FRASE); await d1(b, x.ord); await drenar(b); await agenda(b); assert.deepEqual(fins(b, x.tarefa), [NAT]); });
test("RA-14 R-2: depois de soltar pela outra conversa, perguntar nela 'E a TSK-…, como está?' não prende o ciclo de novo", async () => {
  const { b, x } = await presa(), q = N.pedido(b); await falar(b, q, `Prossiga com o pedido da mensagem ${x.seq}.`); await falar(b, q, `E a ${x.tarefa}, como está?`); await agenda(b); assert.ok(seguiu(b, x), JSON.stringify(sit(b, x.ord)));
});
