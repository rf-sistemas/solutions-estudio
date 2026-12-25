// (anexado pelo rodar.sh ao cabeçalho do ordem.test.mjs da v29 e ao validade.test.mjs da v30.1, só lidos.) Só o que nasce da SOMA v30.1 + D8: a Edge v31 inteira em Deno contra a Central real, chave fictícia.
const perde = (op, quando, proxima) => ({ fn: "pts_central_d4", op, quando, proxima }), reserva = () => b.run("select reserva from joana_op.operacao order by id limit 1");
const imped = () => n("pts_hml.ordem_atividade where fase = 'impedimento'"), restam = (min) => avancar((fimJanela() - Date.now()) / MIN - min), NP = (x = {}) => ({ tarefa: TSK, texto: "Revisar o acesso do painel", para: D1, ...x });
const retomar = (codigo) => usar("operacao_retomar", { codigo }), conta = (k, o) => console.log(`${k} ${JSON.stringify(o)}`);
/** a Edge morre depois de o banco gravar a ordem: sem resposta, sem acionamento e sem registro da falha */
const gravadaSemAcionar = async (min) => { await bancada(); if (min) restam(min); falha = perde("emitir_unico", "depois", { fn: "joana_operacao", op: "falhar", quando: "antes" }); assert.ok((await usar("ordem_emitir", O())).erro); envelhecer(); assert.equal(ordens(), 1); assert.equal(fires.length, 0); assert.equal(situ(reserva()), "pendente"); return b.run("select codigo from joana_op.operacao"); };
const passarDoFim = async (min) => { avancar((fimJanela() - Date.now()) / MIN + min); await b.jan("ciclo"); };

test("CX-01 resposta da emissão perdida a 10 min do fim da janela, na ordem e na nota para agente: volta a MESMA ordem, com 2 h depois da janela, assinatura válida e um acionamento", async () => {
  for (const [f, a] of [["ordem_emitir", O()], ["pts_comentar", NP()]]) {
    await bancada(); restam(10); falha = perde("emitir_unico", "depois"); const r = await usar(f, a); assert.equal(r.recuperada, true, JSON.stringify(r)); assert.equal(r.ordem.codigo, reserva()); assert.equal(r.ordem.acionamento.acionado, true, JSON.stringify(r.ordem));
    const o = JSON.parse(b.run(`select row_to_json(x) from (select ord, assinatura from pts_hml.ordens) x`)), conf = await K.conferirOrdem(o.ord, o.assinatura, await C.contexto()), dif = (expira(reserva()) - fimJanela()) / MIN;
    conta("CX-01", { ferramenta: f, min_apos_fim: dif, confere: conf.ok, ordens: ordens(), fires: fires.length }); assert.ok(dif <= 120 && 120 - dif < 1 / 60, "fim + 2 h, em segundos inteiros (a assinatura não leva milissegundos): " + dif); assert.equal(conf.ok, true); assert.equal(Date.parse(r.ordem.expira_em), expira(reserva())); assert.equal(ordens(), 1); assert.equal(fires.length, 1); assert.equal(acion(), 1); }
});
test("CX-02 ordem gravada sem acionamento e janela fechada, ainda no prazo de 2 h: retomar não aciona, não impede e não duplica; aberta outra janela, segue a MESMA ordem, uma vez, e conclui", async () => {
  const cod = await gravadaSemAcionar(); await passarDoFim(30); const r = await retomar(cod);
  assert.equal(r.ordem.vencida, false); assert.equal(r.ordem.acionamento.acionado, false); assert.equal(r.ordem.acionamento.pendente, true); assert.match(r.ordem.acionamento.motivo, /sem janela/); assert.equal(fires.length, 0); assert.equal(ordens(), 1); assert.equal(imped(), 0); assert.equal(situ(reserva()), "pendente");
  assert.equal((await A.abrir(b, { [D1]: 6 }, [TSK, TSK2])).status, 201); const Q = await Promise.all([1, 2, 3].map(() => retomar(cod))); assert.ok(Q.every((x) => x.ordem.codigo === reserva())); assert.equal(fires.length, 1, JSON.stringify(Q).slice(0, 500)); assert.equal(acion(), 1); assert.equal(ordens(), 1);
  for (const f of ["recebida", "sessao_iniciada", "execucao"]) assert.equal(await fase(reserva(), f), 201); assert.equal(await fase(reserva(), "conclusao", entrega(reserva())), 201); const t = await retomar(cod); assert.equal(t.ordem.estado, "concluida"); assert.equal(fires.length, 1); conta("CX-02", { no_prazo: r.ordem.acionamento, fires: fires.length, ordens: ordens(), final: t.ordem.estado });
});
test("CX-03 ordem gravada sem acionamento e já vencida: nem janela nova a revive; a resposta diz vencida, sem prometer acionamento, e nenhuma outra nasce", async () => {
  const cod = await gravadaSemAcionar(); await passarDoFim(121); assert.equal((await A.abrir(b, { [D1]: 6 }, [TSK, TSK2])).status, 201); const r = await retomar(cod); assert.equal(r.ordem.vencida, true, JSON.stringify(r)); assert.equal(r.ordem.acionamento.acionado, false); assert.equal(r.ordem.acionamento.pendente, undefined);
  const rec = await fase(reserva(), "recebida"); assert.match(String(rec), /vencida|venceu/); const v = await usar("ordem_emitir", O({ texto: "[finalidade: refeita] acessibilidade da entrada" })); assert.equal(v.executada, false); assert.equal(v.operacoes[0].ordem.vencida, true); assert.equal(ordens(), 1); assert.equal(fires.length, 0); assert.equal(acion(), 0); conta("CX-03", { ordem: r.ordem, recebida: rec });
});
test("CX-04 ordem recuperada e em curso: conclui 1 h depois do fim da janela; vencida, a P-1 recusa a conclusão e o impedimento com o commit salvo entra; retomar mostra o estado e não reaciona", async () => {
  const curso = async () => { await bancada(); falha = perde("emitir_unico", "depois"); const r = await usar("ordem_emitir", O()); assert.equal(r.recuperada, true); for (const f of ["recebida", "sessao_iniciada", "execucao"]) assert.equal(await fase(r.codigo, f), 201); return r; };
  let r = await curso(); await passarDoFim(60); assert.equal(await fase(r.codigo, "conclusao", entrega(r.codigo)), 201); assert.equal((await retomar(r.operacao)).ordem.estado, "concluida");
  r = await curso(); await passarDoFim(121); const k = linhas(r.codigo), c = await fase(r.codigo, "conclusao", entrega(r.codigo)); assert.match(String(c), /P-1.*venceu às/); assert.equal(linhas(r.codigo), k);
  const salvo = `SALVO: repo=rf-sistemas/solutions-estudio ramo=entrega/x commit=${"b".repeat(40)}`, i = await fase(r.codigo, "impedimento", "venceu\n" + salvo); assert.equal(i, 201); assert.equal(situ(r.codigo), "impedida"); assert.equal(n(`pts_hml.ordem_atividade where fase = 'impedimento' and detalhe like '%${salvo}%'`), 1);
  const t = await retomar(r.operacao); assert.equal(t.ordem.estado, "impedida"); assert.equal(t.ordem.vencida, true); assert.equal(t.ordem.acionamento.pendente, undefined); assert.equal(ordens(), 1); assert.equal(fires.length, 1); conta("CX-04", { conclusao: c, impedimento: i, retomar: t.ordem });
});
test("CX-05 consulta, emissão com resposta perdida e retomada dizem o mesmo a 200, 26, 24, 10 e 2 min do fim da janela", async () => {
  const saiu = {}; for (const min of [200, 26, 24, 10, 2]) { await bancada(); restam(min); const c = await consulta(); falha = perde("emitir_unico", "depois"); const e = (await usar("ordem_emitir", O())).acionamento?.acionado, cod = await gravadaSemAcionar(min), t = (await retomar(cod)).ordem.acionamento.acionado; saiu[min] = [c.pode, e, t]; assert.equal(fires.length, 1); assert.equal(ordens(), 1); }
  conta("CX-05", saiu); for (const [m, v] of Object.entries(saiu)) assert.deepEqual(v, [true, true, true], m);
});

// ---- OI-04, OI-10 e OI-14 da v29 com os mesmos passos e o esperado novo (CO-02, CO-01 e CO-05 do D8)
test("OI-04 (critério CO-02) retorno perdido: volta a ordem gravada, agora com codigo e acionada; refazer sem código ou com código antigo é segurado; sem segunda", async () => {
  await bancada(); falha = perde("emitir_unico", "depois"); const r = await usar("ordem_emitir", O()), res = reserva(); assert.equal(r.codigo, res, JSON.stringify(r)); assert.equal(estado(r.operacao), "concluida"); assert.equal(r.acionamento.acionado, true); assert.equal(fires.length, 1); assert.equal(situ(res), "acionada");
  for (const apos of [undefined, [], ["ordem_emitir.AAAAAAAAAA"]]) { const v = await usar("ordem_emitir", O({ texto: "[finalidade: outra] acessibilidade da entrada", apos })); assert.equal(v.executada, false); assert.equal(v.operacoes[0].ordem.codigo, res); } const t = await retomar(r.operacao); assert.equal(t.executada, false); assert.equal(t.ordem.codigo, res); assert.equal(ordens(), 1); assert.equal(fires.length, 1);
});
test("OI-10 (critério CO-01) nota para agente com a resposta da emissão perdida: devolve a ordem que existe, acionada, sem 'NÃO desperta'; repetir é segurado pela fila e, com a mesma finalidade, pelo S20", async () => {
  await bancada(); const k = notas(); falha = perde("emitir_unico", "depois"); const r = await usar("pts_comentar", NP()); assert.equal(r.ordem?.codigo, reserva(), JSON.stringify(r)); assert.doesNotMatch(r.aviso, /NÃO desperta/); assert.equal(r.ordem.acionamento.acionado, true); assert.equal(ordens(), 1); assert.equal(notas(), k + 1); assert.equal(estado(r.operacao), "concluida");
  assert.equal((await usar("pts_comentar", NP({ texto: "Olhar o painel" }))).executada, false); const v = await usar("ordem_emitir", O({ tipo: "informar", texto: "Revisar o acesso do painel", apos: [r.operacao] })); assert.match(v.erro, /duplicata/); assert.equal(ordens(), 1); assert.equal(fires.length, 1);
});
test("OI-14 (critério CO-05) duas escritas parecidas: quem segue ao pé da letra passa no primeiro reenvio, sem alternar e sem duplicata", async () => {
  await bancada(); const N = (i, x = {}) => usar("pts_comentar", { tarefa: TSK, texto: "Janela de teste combinada para o painel, versão " + i, ...x }), a = await N(1), c = await N(2, { apos: [a.operacao], distinta_de: [a.operacao] }), k = notas(), v = await N(3, { apos: [c.operacao], distinta_de: [c.operacao] });
  assert.equal(v.executada, false); assert.deepEqual(v.parecidas, [c.operacao, a.operacao]); assert.equal(notas(), k); assert.ok((await N(3, { apos: v.ultima, distinta_de: v.parecidas })).operacao); assert.equal(notas(), k + 1);
});
