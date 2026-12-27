import sys
sup, d = sys.argv[1:3]; s = open(sup + "/sql/supervisao.sql").read(); f = open(sup + "/funcao/supervisao.mjs").read()
M = [
("nasce ligada", "('supervisao', '\"desligado\"',", "('supervisao', '\"agir\"',", "^SA-19"),
("observar age", "if joana_memoria._sup_modo() <> 'agir' then return jsonb_build_object('status', 409", "if false then return jsonb_build_object('status', 409", "^SA-19"),
("silêncio avisa a cada rodada", "if found then caladas := caladas + 1; perform joana_memoria._sup_avisar(x.protocolo, 'silencio:' || x.ativ,", "if true then caladas := caladas + 1; perform joana_memoria._sup_avisar(x.protocolo, 'silencio:' || clock_timestamp(),", "^SA-06"),
("ato do titular vira investigação", "return '{\"causa\":\"depende_do_titular\",\"classe\":\"titular\"}'", "return '{\"causa\":\"tecnica\",\"classe\":\"tecnica\"}'", "^SA-04"),
("validade ignorada", "if o.expira_em is null or o.expira_em <= now() + make_interval(mins => vmin) or s.causa = 'validade' then", "if false then", "^SA-05"),
("investiga sem tempo de reabrir", "_sup_num('investigar_folga_min', 90, 30, 1440)", "_sup_num('nada', 30, 30, 1440)", "^SA-05"),
("veto ignorado", "nl := case when i.suspensa_em is not null then i.suspensa_msg else joana_memoria._ret_veto(i) end;", "nl := null;", "^SA-08|^SA-09"),
("mensagem não lida ignorada", "nl := joana_memoria._enc_nao_lida(i.protocolo, i.autorizada_seq);", "nl := null;", "^SA-08"),
("não relê antes de emitir", "if v->>'acao' not in ('reabrir', 'investigar') then return jsonb_build_object('status', 409, 'codigo', v->>'codigo'", "if false then return jsonb_build_object('status', 409, 'codigo', v->>'codigo'", "^SA-09"),
("aceita ordem diferente da reservada", "if s.emissao is null or x->>'emissor' is distinct from 'joana' or (x - array['versao', 'emissor', 'chave_id', 'emitida_em']) is distinct from s.emissao", "if s.emissao is null or x->>'emissor' is distinct from 'joana' or false", "^SA-10"),
("porta sem segredo", "y.decrypted_secret = coalesce(p->>'segredo', '')", "true", "^SA-10"),
("reserva vencida vale", "(op <> 'concluir' and s.reserva_ate <= clock_timestamp())", "false", "^SA-10"),
("reserva dupla", "if s.reserva_ate > clock_timestamp() then return jsonb_build_object('status', 409, 'codigo', 'em_andamento'); end if;", "", "^SA-10"),
("agente desligado é chamado", "or not joana_memoria._sup_habilitado(ag) or exists", "or exists", "^SA-11"),
("autor da entrega investiga a auditoria", "or exists (select 1 from pts_hml.ordens y where y.tarefa = o.tarefa and y.para = ag and y.tipo = 'executar');", ";", "^SA-18"),
("diagnóstico de outra ordem vale", "if m is null or m[1] <> o.ordem_id then", "if m is null then", "^SA-12"),
("diagnóstico 'titular' reabre", "if s.diagnostico->>'resultado' = 'titular' then", "if false then", "^SA-12"),
("duas linhas de diagnóstico valem", "array_length(string_to_array(c.detalhe, 'DIAGNOSTICO:'), 1) = 2", "true", "^SA-12"),
("decisão aberta ignorada", "if dc.id is not null then return jsonb_build_object('acao', 'aguardar', 'codigo', 'decisao_aberta'", "if false then return jsonb_build_object('acao', 'aguardar', 'codigo', 'decisao_aberta'", "^SA-13"),
("chave do agente parado não funciona", "not (x2.motivo = 'agente_parado' and", "not (false and", "^SA-13"),
("sem limite de recuperações", "if k >= joana_memoria._sup_num('max_recuperacoes', 2, 0, 3) then", "if false then", "^SA-14"),
("investiga de novo a mesma ordem", "if exists (select 1 from joana_memoria.supervisao y where y.ordem = o.id and y.id <> s.id and y.investigacao_ordem is not null) then", "if false then", "^SA-14"),
("sem limite diário", "joana_memoria._sup_num('max_acoes_24h', 6, 0, 20) and s.investigacao_ordem is null then", "999 then", "^SA-14"),
("reabre com outra ordem na tarefa", "if outra is not null then", "if false then", "^SA-15"),
("reaberta esquecida fica calada", "'retomada_parada', 'retomada', 'reaberta', a.id", "'retomada_parada', 'retomada', 'encerrada', a.id", "^SA-16"),
("missão fica parada", "if m.estado = 'parada' and joana_memoria._sup_missao_deste(m.id, a.id)", "if false and joana_memoria._sup_missao_deste(m.id, a.id)", "^SA-17"),
("texto do agente com colchetes", "coalesce(pts_hml._joana_limpar(translate(a.detalhe, '[]', '()'), 1000), 'sem detalhe')", "coalesce(a.detalhe, 'sem detalhe')", "^SA-22"),
("investigação na tarefa original", "'tarefa', s.investigacao_tarefa, 'texto', tx", "'tarefa', o.tarefa, 'texto', tx", "^SA-01"),
("reabre sem espera", "if lib > now() then", "if false then", "^SA-03"),
]
J = [
("não abre a janela de quem investiga", "if (s?.abrir_janela) {", "if (false) {", "^SA-01"),
]
n = 0
for t, a, b, q in M:
    assert s.count(a) == 1, (t, s.count(a)); open(f"{d}/sm{n}.sql", "w").write(s.replace(a, b)); print(f"{n}#sql#{t}#{q}".replace("|", "¦").replace("#", "|")); n += 1
for t, a, b, q in J:
    assert f.count(a) == 1, (t, f.count(a)); open(f"{d}/sm{n}.mjs", "w").write(f.replace(a, b)); print(f"{n}|js|{t}|{q}"); n += 1
