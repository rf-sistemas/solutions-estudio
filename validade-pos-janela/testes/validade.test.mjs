// (anexado ao cabeçalho do ordem.test.mjs da v29 pelo rodar.sh: Edge inteira em Deno contra a Central real.) O banco já tem a P-1, o ritmo e o conjunto. FASE=antes → v29 sem o validade.sql; FASE=depois → v30.1 com ele.
const DEPOIS = process.env.FASE === "depois", { passkey, deleg } = A, MIN = 60e3;
const fimJanela = () => Date.parse(b.run("select fim from pts_hml.janelas where encerrada_em is null order by id desc limit 1"));
const expira = (cod) => Date.parse(b.run(`select expira_em from pts_hml.ordens where ordem_id = '${cod}'`));
const avancar = (min) => b.run(`set session_replication_role = replica; update pts_hml.janelas set inicio = inicio - interval '${min} min', fim = fim - interval '${min} min';
  update pts_hml.ordens set expira_em = expira_em - interval '${min} min', criada_em = criada_em - interval '${min} min', atualizada_em = atualizada_em - interval '${min} min';
  update pts_hml.acionamentos_central set em = em - interval '${min} min', concluido_em = concluido_em - interval '${min} min'; update pts_hml.ordem_atividade set em = em - interval '${min} min'`);
const fase = async (cod, f, det = "") => { try { return (await b.central("fase", { emissor: D1, codigo: cod, fase: f, detalhe: det, sessao: "run/1" })).status; } catch (e) { return String(e.message).slice(0, 160); } };
const entrega = (cod) => `feito\nENTREGA: repo=rf-sistemas/solutions-estudio ramo=entrega/${cod.toLowerCase()} commit=${"a".repeat(40)}`;
const acion = () => n(`pts_hml.acionamentos_central where agente = '${D1}'`);
const diz = (k, o) => console.log(`${k} ${process.env.FASE} ${JSON.stringify(o)}`);
const emitida = async () => { const r = await usar("ordem_emitir", O()); assert.ok(r.codigo, JSON.stringify(r)); return r; };

test("VP-01 emissão com janela aberta: validade = fim da janela + 2 h (antes: = fim); a ordem confere com a delegação vigente (48 h) e é acionada uma vez", async () => {
  await bancada(); const r = await emitida(), dif = (expira(r.codigo) - fimJanela()) / MIN, o = JSON.parse(b.run(`select row_to_json(x) from (select ord, assinatura from pts_hml.ordens where ordem_id = '${r.codigo}') x`));
  const conf = await K.conferirOrdem(o.ord, o.assinatura, await C.contexto()); diz("VP-01", { min_apos_fim: dif, assinada_igual_ao_banco: Date.parse(o.ord.expira_em) === expira(r.codigo), confere: conf.ok, acionada: r.acionamento?.acionado, fires: fires.length });
  assert.equal(dif, DEPOIS ? 120 : 0); assert.equal(conf.ok, true); assert.equal(Date.parse(o.ord.expira_em), expira(r.codigo)); assert.equal(r.acionamento?.acionado, true); assert.equal(fires.length, 1);
});
test("VP-02 delegação menor que fim + 2 h: a validade fica no máximo da delegação (nunca acima) e a ordem confere", async () => {
  const salvo = A.arquivos["chaves-ordens.json"], d = structuredClone(deleg); d.delegacoes.joana.validade_max_horas = 5;   // janela do laboratório: fim = agora + 4 h
  A.arquivos["chaves-ordens.json"] = { ...d, autorizacao: await passkey(K.corpoAutorizacao(d)) };
  try { const porta = await subir(); await bancada(); const r = await usar("ordem_emitir", O(), { porta }); const em = Date.parse(b.run(`select ord->>'emitida_em' from pts_hml.ordens where ordem_id = '${r.codigo}'`));
    const horas = (expira(r.codigo) - em) / 3600e3; diz("VP-02", { horas_de_validade: horas, emitida: !!r.codigo, acionada: r.acionamento?.acionado });
    assert.ok(r.codigo, JSON.stringify(r)); assert.ok(horas <= 5); if (DEPOIS) assert.equal(horas, 5); assert.equal(r.acionamento?.acionado, true);
  } finally { A.arquivos["chaves-ordens.json"] = salvo; }
});
async function emCurso() { await bancada(); const r = await emitida(); for (const f of ["recebida", "sessao_iniciada", "execucao"]) assert.equal(await fase(r.codigo, f), 201); return r; }
test("VP-03 conclusão dentro do prazo adicional: a janela fecha, a sessão em curso conclui 1 h depois do fim (antes: vencida, a P-1 recusa)", async () => {
  const r = await emCurso(), fim = fimJanela(); avancar((fim - Date.now()) / MIN + 60); await b.jan("ciclo");
  const fechada = b.run("select count(*) from pts_hml.janelas where encerrada_em is null"), vencida = expira(r.codigo) <= Date.now(), st = await fase(r.codigo, "conclusao", entrega(r.codigo));
  diz("VP-03", { janela_aberta: fechada, vencida, conclusao: st, estado: b.run(`select estado from pts_hml.ordens where ordem_id = '${r.codigo}'`) });
  assert.equal(fechada, "0"); assert.equal(vencida, !DEPOIS); if (DEPOIS) assert.equal(st, 201); else assert.match(String(st), /P-1/);
});
const linhas = (cod) => n(`pts_hml.ordem_atividade a join pts_hml.ordens o on o.id = a.ordem where o.ordem_id = '${cod}'`), situ = (cod) => b.run(`select estado from pts_hml.ordens where ordem_id = '${cod}'`);
test("VP-04 depois do vencimento (2 h e 1 min após o fim): a P-1 recusa a conclusão; recebida, sessão e execução são recusadas; nada é gravado; as fases da Central seguem", async () => {
  const r = await emCurso(), fim = fimJanela(); avancar((fim - Date.now()) / MIN + 121); await b.jan("ciclo"); const antes = linhas(r.codigo);
  const st = { conclusao: await fase(r.codigo, "conclusao", entrega(r.codigo)) }; if (DEPOIS) for (const f of ["recebida", "sessao_iniciada", "execucao"]) st[f] = await fase(r.codigo, f);
  const gravadas = linhas(r.codigo) - antes; let central = "ok"; try { b.run(`select pts_hml._fase(id, para, 'impedimento', 'vencida (lab)', null, 'central') from pts_hml.ordens where ordem_id = '${r.codigo}'`); } catch { central = "recusada"; }
  diz("VP-04", { ...st, gravadas, fase_da_central: central }); const { conclusao, ...outras } = st;
  assert.match(String(conclusao), /P-1.*venceu às/); for (const v of Object.values(outras)) assert.match(String(v), /central: ordem vencida/); assert.equal(gravadas, 0); assert.equal(central, "ok");
});
test("VP-07 (VJ-1) impedimento depois do vencimento: entra uma vez, com o commit salvo; a ordem não revive e nenhuma outra fase passa", async () => {
  const r = await emCurso(), fim = fimJanela(); avancar((fim - Date.now()) / MIN + 121); await b.jan("ciclo"); const antes = linhas(r.codigo), salvo = `SALVO: repo=rf-sistemas/solutions-estudio ramo=entrega/x commit=${"b".repeat(40)}`;
  const imp = await fase(r.codigo, "impedimento", "venceu; falta a parte 2\n" + salvo), estado = situ(r.codigo), det = b.run(`select a.detalhe from pts_hml.ordem_atividade a join pts_hml.ordens o on o.id = a.ordem where o.ordem_id = '${r.codigo}' and a.fase = 'impedimento'`);
  const depois = {}; for (const f of DEPOIS ? ["recebida", "sessao_iniciada", "execucao", "conclusao"] : ["conclusao"]) depois[f] = await fase(r.codigo, f, f === "conclusao" ? entrega(r.codigo) : "");
  const a0 = acion(), f0 = fires.length; b.run("select pts_hml.central_ciclo()"); await A.ciclo(b); diz("VP-07", { impedimento: imp, estado, depois, gravadas: linhas(r.codigo) - antes, acionamentos_novos: acion() - a0 });
  assert.equal(imp, 201); assert.equal(estado, "impedida"); assert.ok(det.includes(salvo)); for (const v of Object.values(depois)) assert.match(String(v), /vencida|P-1/); assert.equal(linhas(r.codigo) - antes, 1); assert.equal(situ(r.codigo), "impedida"); assert.equal(acion() - a0, 0); assert.equal(fires.length, f0);
});
test("VP-05 janela continua exigida para ACIONAR: com a janela fechada e a ordem ainda válida, a retomada automática e uma ordem nova não acionam (antes e depois iguais)", async () => {
  await bancada(); const r = await emitida(), fim = fimJanela(); avancar((fim - Date.now()) / MIN + 30); await b.jan("ciclo");   // 30 min depois do fim; a ordem ficou acionada sem sessão
  const valida = expira(r.codigo) > Date.now(), a0 = acion(), f0 = fires.length; b.run("select pts_hml.central_ciclo()"); const re = await A.ciclo(b);
  const nova = await usar("ordem_emitir", O({ texto: "[finalidade: outra-coisa] pedido depois da janela" }));
  diz("VP-05", { ordem_valida: valida, retomada: re.map((x) => x?.acionado ?? x?.status ?? null), nova_acionada: nova.acionamento?.acionado ?? null, acionamentos_novos: acion() - a0, fires_novos: fires.length - f0 });
  assert.equal(valida, DEPOIS); assert.equal(acion() - a0, 0); assert.equal(fires.length - f0, 0); assert.notEqual(nova.acionamento?.acionado, true);
});
test("VP-06 emissão com 10 min de janela: antes impedida por validade insuficiente (vence com a janela); depois acionada, com 2 h 10 min para concluir", async () => {
  await bancada(); avancar((fimJanela() - Date.now()) / MIN - 10); const r = await usar("ordem_emitir", O());
  diz("VP-06", { acionada: r.acionamento?.acionado ?? null, motivo: r.acionamento?.motivo ?? r.motivo ?? null, estado: b.run(`select estado from pts_hml.ordens where ordem_id = '${r.codigo}'`), min_validade: Math.round((expira(r.codigo) - Date.now()) / MIN) });
  if (DEPOIS) assert.equal(r.acionamento?.acionado, true); else assert.notEqual(r.acionamento?.acionado, true);
});
const consulta = async (x = {}, porta) => { const r = await usar("central_janela", { agente: D1, tarefa: TSK, finalidade: "corrigir-foco", ...x }, porta && { porta }), a = r.agentes?.[D1]; assert.ok(a, JSON.stringify(r)); return { aceita: r.janela.aceita_ordem_nova, aberta: r.janela.aberta, pode: a.pode_emitir_agora, motivo: a.elegibilidade_motivo, proximo: a.proximo_elegivel_em }; };
test("VP-08 (VJ-2) consulta igual à emissão, no começo e no fim da janela: o que a central_janela responde é o que acontece ao emitir", async () => {
  const saiu = {}; for (const min of [200, 26, 24, 10, 2]) { await bancada(); avancar((fimJanela() - Date.now()) / MIN - min); const c = await consulta(), r = await usar("ordem_emitir", O()); saiu[min] = { ...c, acionada: r.acionamento?.acionado === true };
    assert.equal(c.pode, saiu[min].acionada, `${min} min: ${JSON.stringify(saiu[min])}`); assert.equal(c.aceita, c.pode); assert.equal(c.pode, DEPOIS || min > 25); assert.equal(c.motivo, c.pode ? null : "validade"); }
  diz("VP-08", saiu);
});
test("VP-09 (VJ-2) fora da janela nada muda: no prazo adicional a consulta diz sem_janela, a emissão não aciona, e fora do escopo continua nova_janela", async () => {
  await bancada(); const escopo = await consulta({ tarefa: "TSK-20261224-OUTROP" }); avancar((fimJanela() - Date.now()) / MIN + 1); const vencida = await consulta(), a0 = acion(), r1 = await usar("ordem_emitir", O()); await b.jan("ciclo"); const fechada = await consulta(), r2 = await usar("ordem_emitir", O({ texto: "[finalidade: outra-coisa] depois da janela" }));
  diz("VP-09", { escopo, vencida, fechada, emitidas: [r1.acionamento?.acionado ?? null, r2.acionamento?.acionado ?? null], acionamentos_novos: acion() - a0 });
  assert.equal(escopo.pode, false); assert.equal(escopo.motivo, "nova_janela"); for (const c of [vencida, fechada]) { assert.equal(c.pode, false); assert.equal(c.aceita, false); assert.equal(c.motivo, "sem_janela"); } assert.equal(acion() - a0, 0); assert.equal(fires.length, 0);
});
test("VP-10 (VJ-2) a conta da consulta: sem prazo é a de antes; com prazo, respeita a delegação, o intervalo e o fim da janela", { skip: !DEPOIS && "só na v30.1" }, async () => {
  const L = await import(process.env.V30 + "/janela-leitura.ts"), Z = await import(process.env.V30 + "/validade.ts"), h = 3600e3, t0 = Date.parse("2026-12-25T12:00:00Z"), iso = (x) => new Date(x).toISOString();
  const ctx = (horas) => ({ arquivo: { delegacoes: { joana: { validade_max_horas: horas } } } });
  const ver = (falta, { ultimo = null, horas = 48, prazo = true, libera = null } = {}) => { const fim = t0 + falta * MIN, sit = { aberta: { janela: "x", inicio: iso(t0 - h), fim: iso(fim), agentes: { [D1]: 6 }, escopo: [TSK] }, saldos: { [D1]: { pode: true, saldo_24h: libera ? 0 : 5, saldo_orcamento: 5, saldo_janela: 5, libera_em: libera && iso(t0 + libera * MIN) } } };
    const r = L.resumoJanela(sit, { validade_min_min: 25, canais: [{ agente: D1, ativo: true, tipo: "claude_code_api", intervalo_min: 10, limite_dia: 12, acionamentos_na_janela: 1, ultimo_acionamento_na_janela_em: ultimo === null ? null : iso(t0 - ultimo * MIN) }] }, { ordens: [] }, new Date(t0), { tarefa: TSK }, prazo ? Z.prazoDaJanela(iso(fim), ctx(horas)) : null).agentes[D1];
    return [r.pode_emitir_agora, r.elegibilidade_motivo, r.proximo_elegivel_em && (Date.parse(r.proximo_elegivel_em) - t0) / MIN]; };
  const eq = assert.deepEqual; eq(ver(24, { prazo: false }), [false, "validade", null]); eq(ver(25, { prazo: false }), [true, null, 0]); eq(ver(30, { prazo: false, ultimo: 4 }), [false, "validade", null]); eq(ver(31, { prazo: false, ultimo: 4 }), [false, "intervalo", 6]);
  eq(ver(24), [true, null, 0]); eq(ver(1), [true, null, 0]); eq(ver(0), [false, "sem_janela", null]); eq(ver(8, { ultimo: 4 }), [false, "intervalo", 6]);   // libera em 6 min, ainda com a janela aberta
  eq(ver(6, { ultimo: 4 }), [false, "validade", null], "libera no instante em que a janela fecha: não promete"); eq(ver(5, { ultimo: 4 }), [false, "validade", null]); eq(ver(60, { libera: 61 }), [false, "validade", null], "o prazo adicional não vira hora de acionar");
  eq(ver(200, { horas: 0.25 }), [false, "validade", null], "a delegação curta vale também na consulta"); assert.equal(Z.prazoDaJanela(iso(t0), {}), null); assert.equal(Z.prazoDaJanela(null, ctx(48)), null);
});
