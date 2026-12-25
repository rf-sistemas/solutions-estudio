// (anexado ao cabeçalho do ordem.test.mjs da v29 pelo rodar.sh: Edge inteira em Deno contra a Central real.) FASE=antes → v29 + banco sem o SQL; FASE=depois → v30 + validade.sql.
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
test("VP-03 conclusão dentro do prazo adicional: a janela fecha, a sessão em curso conclui 1 h depois do fim (antes: a ordem já estava vencida e mesmo assim aceitava)", async () => {
  const r = await emCurso(), fim = fimJanela(); avancar((fim - Date.now()) / MIN + 60); await b.jan("ciclo");
  const fechada = b.run("select count(*) from pts_hml.janelas where encerrada_em is null"), vencida = expira(r.codigo) <= Date.now(), st = await fase(r.codigo, "conclusao", entrega(r.codigo));
  diz("VP-03", { janela_aberta: fechada, vencida, conclusao: st, estado: b.run(`select estado from pts_hml.ordens where ordem_id = '${r.codigo}'`) });
  assert.equal(fechada, "0"); assert.equal(vencida, !DEPOIS); assert.equal(st, 201);
});
test("VP-04 recusa após o vencimento: 2 h e 1 min depois do fim, conclusão, execução e impedimento do agente são recusados e nada é gravado; as fases da Central seguem (antes: tudo aceito)", async () => {
  const r = await emCurso(), fim = fimJanela(); avancar((fim - Date.now()) / MIN + 121); await b.jan("ciclo"); const antes = n(`pts_hml.ordem_atividade a join pts_hml.ordens o on o.id = a.ordem where o.ordem_id = '${r.codigo}'`);
  const st = { conclusao: await fase(r.codigo, "conclusao", entrega(r.codigo)) }; if (DEPOIS) { st.execucao = await fase(r.codigo, "execucao"); st.impedimento = await fase(r.codigo, "impedimento", "tarde"); }
  const gravadas = n(`pts_hml.ordem_atividade a join pts_hml.ordens o on o.id = a.ordem where o.ordem_id = '${r.codigo}'`) - antes;
  let central = "ok"; try { b.run(`select pts_hml._fase(id, para, 'impedimento', 'vencida (lab)', null, 'central') from pts_hml.ordens where ordem_id = '${r.codigo}'`); } catch (e) { central = "recusada"; }
  diz("VP-04", { ...st, gravadas, fase_da_central: central });
  if (DEPOIS) { for (const v of Object.values(st)) assert.match(String(v), /central: ordem vencida/); assert.equal(gravadas, 0); } else assert.equal(st.conclusao, 201, "antes: a vencida era aceita");
  assert.equal(central, "ok");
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
