-- D7 · PROPOSTA, NÃO APLICADA. Vigia da operação 24 horas: recupera sessão caída e avisa antes de a operação parar. Nasce DESLIGADA (vigia_ligar.sql).
-- Depois de d4_acionamento.sql, cadastro.sql e despertar_joana_v03.sql. ADITIVO: não redefine função, tabela ou gatilho de ninguém.
-- Recuperação: chama a op "vigiar" do D4 e entrega a retomada ao ciclo que a Central já tem (reacionar), SÓ quando ela pode ser acionada agora.
--   Motivo: a Central transforma em impedimento toda retomada que chega sem janela aberta (regra C1 da v5.10). Aqui a ordem espera a janela nova.
-- Avisos: linhas em pts_hml.alertas, uma por fato. A Joana já lê essa lista (central_avisos). Nenhum texto livre de agente entra aqui.
-- Volta: vigia_desligar.sql e vigia_volta.sql.
begin;
do $$ begin
  if to_regclass('pts_hml.d4_ac_execucoes') is null then raise exception 'PARAR: falta d4_acionamento.sql'; end if;
  if to_regclass('prova_eventos.dev_fila') is null then raise exception 'PARAR: falta o despertar da Joana v0.3'; end if;
  if to_regclass('pts_hml.d7_vigia_estado') is not null then raise exception 'PARAR: vigia já instalada'; end if;
end $$;

create table pts_hml.d7_vigia_estado (id int primary key check (id = 1), rodou_em timestamptz, resultado jsonb);
insert into pts_hml.d7_vigia_estado (id) values (1);
alter table pts_hml.d7_vigia_estado enable row level security;
revoke all on pts_hml.d7_vigia_estado from public, anon, authenticated, service_role;

-- a maior quantidade de chamadas de um mesmo login ao conector na última hora (o mcp_log não existe em todo laboratório)
create function pts_hml.d7_uso_conector() returns int language plpgsql stable security definer set search_path = pts_hml, pg_temp as $$
declare n int; begin
  if to_regclass('public.mcp_log') is null then return null; end if;
  execute $q$ select coalesce(max(c), 0) from (select count(*) c from public.mcp_log where quando > now() - interval '1 hour' and ferramenta not in ('estado_operacional', '_conexao') group by user_id) x $q$ into n;
  return n; end $$;

-- retrato para quem opera: o que está aberto, o que vence e se dá para trocar a janela sem perder ordem. Só leitura.
create function pts_hml.d7_situacao() returns jsonb language sql stable security definer set search_path = pts_hml, pg_temp as $$
  with j as (select * from janelas where encerrada_em is null order by id desc limit 1),
       em_transito as (select ordem_id, para, estado from ordens where tipo <> 'controle' and (estado = 'acionada' or (estado = 'pendente' and reacionar))),
       cred as (select distinct c.agente, e.expira_em from canais c join emissores e on e.id in (c.emissor, case when c.agente = 'desenvolvedor-3' then cfg('d3_direto')->>'emissor' end)
                 where e.expira_em is not null and not coalesce((_central_politica(c.agente)->>'bloqueado')::boolean, true))
  select jsonb_build_object('lido_em', now(),
    'janela', (select jsonb_build_object('codigo', j.ordem_id, 'fim', j.fim, 'min_restantes', floor(extract(epoch from j.fim - now()) / 60), 'agentes', j.agentes) from j),
    'pode_trocar_janela', not exists (select 1 from em_transito), 'esperar_antes_de_trocar', coalesce((select jsonb_agg(ordem_id order by ordem_id) from em_transito), '[]'::jsonb),
    'em_curso', coalesce((select jsonb_agg(jsonb_build_object('agente', x.agente, 'ordem', o.ordem_id, 'ultimo_sinal', x.ultimo_sinal)) from d4_ac_execucoes x join ordens o on o.id = x.ordem where x.estado = 'em_curso'), '[]'::jsonb),
    'esperando_retomada', (select count(*) from d4_ac_execucoes x join ordens o on o.id = x.ordem where x.estado = 'aguardando' and x.geracao > 0 and o.estado = 'pendente'),
    -- ordem que venceu depois de recebida: nada foi concluído, a Central não aceita mais conclusão e ela segura a finalidade até ser cancelada.
    -- commit = o que a sessão deixou salvo (linha SALVO do impedimento ou o último ponto de retomada); só entra se for um commit
    'a_recuperar', coalesce((select jsonb_agg(jsonb_build_object('ordem', o.ordem_id, 'agente', o.para, 'estado', o.estado, 'venceu_em', o.expira_em, 'agente_livre', o.estado = 'impedida', 'commit',
        coalesce(substring((select a.detalhe from ordem_atividade a where a.ordem = o.id and a.fase = 'impedimento' and a.detalhe ~ '\nSALVO: ' order by a.id desc limit 1) from '\nSALVO: repo=\S+ ramo=\S+ commit=([0-9a-f]{40})$'),
          substring((select x.ponto->>'commit' from d4_ac_execucoes x where x.ordem = o.id) from '^[0-9a-f]{40}$'))) order by o.id)
      from ordens o where o.tipo <> 'controle' and o.estado in ('pendente', 'recebida', 'em_execucao', 'impedida') and o.expira_em between now() - interval '7 days' and now()
        and exists (select 1 from ordem_atividade a where a.ordem = o.id and a.fase = 'recebida')), '[]'::jsonb),
    'credenciais', coalesce((select jsonb_agg(jsonb_build_object('agente', agente, 'vence', expira_em) order by expira_em) from cred), '[]'::jsonb),
    'avisos_sem_confirmacao', (select count(*) from prova_eventos.dev_fila where tratada_em is null and entrou_em between now() - interval '48 hours' and now() - interval '1 hour'),
    'saldos', coalesce((select jsonb_object_agg(k.agente, jsonb_build_object('saldo_24h', (s->>'saldo_24h')::int, 'proximo_libera_em', s->>'proximo_libera_em')) from canais k cross join lateral (select _central_saldo(k.agente) s) z where s ? 'saldo_24h'), '{}'::jsonb),
    -- true = há perfil de dia inteiro e a função do D4 voltou a fechar à meia-noite (d4_acionamento.sql reaplicado sem dia_inteiro.sql depois)
    'parada_da_meia_noite', exists (select 1 from d4_ac_perfis f where f.ativo and f.hora_ini = time '00:00' and f.hora_fim = time '24:00' and cardinality(f.dias) = 7
        and d4_ac_janela(f, (current_date + time '23:50') at time zone f.fuso) < (current_date + 1 + time '12:00') at time zone f.fuso),
    'uso_conector_1h', d7_uso_conector(), 'vigia', (select jsonb_build_object('ligada', coalesce(cfg('d7_vigia')->'ligado' = 'true'::jsonb, false), 'rodou_em', rodou_em, 'atrasada', rodou_em is null or rodou_em < now() - interval '15 minutes') from d7_vigia_estado)) $$;

create function pts_hml.d7_vigia() returns jsonb language plpgsql security definer set search_path = pts_hml, pg_temp as $$
declare c jsonb := cfg('d7_vigia'); j janelas; r jsonb; x record; soltas int := 0; antes bigint; n int; cota int; uso int; folga int := coalesce((cfg('central_validade_min_min'))::text::int, 25);
begin
  if c->'ligado' is distinct from 'true'::jsonb then return jsonb_build_object('ligada', false); end if;
  if not pg_try_advisory_xact_lock(hashtext('d7-vigia')) then return jsonb_build_object('ligada', true, 'ocupada', true); end if;
  select coalesce(max(id), 0) into antes from alertas; cota := coalesce((c->>'cota_hora')::int, 60);

  -- 1. recuperação
  if d4_ac_ligado() then
    begin
      r := public.pts_d4_acionamento('vigiar', '{}'::jsonb);
      for x in select o.id, o.para, o.tipo, o.tarefa from d4_ac_execucoes e join ordens o on o.id = e.ordem join canais k on k.agente = o.para
                where e.estado = 'aguardando' and e.geracao > 0 and o.estado = 'pendente' and not o.reacionar and o.expira_em > now() + make_interval(mins => folga + 5)
                  and not exists (select 1 from acionamentos_central a where a.agente = o.para and a.em > now() - make_interval(mins => k.intervalo_min))
                  and not exists (select 1 from ordens o2 where o2.para = o.para and o2.id <> o.id and (o2.estado in ('acionada', 'recebida', 'em_execucao') or (o2.estado = 'pendente' and o2.reacionar)))
                order by o.id for update of o skip locked loop
        if d4_ac_bloqueio(x.para, x.tipo, x.tarefa, true) is null and exists (select 1 from janelas w where w.encerrada_em is null and w.agentes ? x.para and w.fim > now() + interval '10 minutes')
           and not exists (select 1 from ordens o3 where o3.para = x.para and o3.estado = 'pendente' and o3.reacionar) then
          update ordens set reacionar = true where id = x.id; soltas := soltas + 1; end if;
      end loop;
    exception when others then
      r := jsonb_build_object('erro', sqlstate);
      insert into alertas (chave, tipo, detalhe) values ('d7:falha:' || to_char(now(), 'YYYYMMDDHH24'), 'vigia_falhou', 'a recuperação automática falhou (' || sqlstate || '); os avisos seguem') on conflict (chave) do nothing;
    end;
  end if;

  -- 2. janela: avisa uma vez a 60 e a 30 min do fim, e quando fica sem janela por mais de 10 min
  select * into j from janelas where encerrada_em is null and fim > now() order by id desc limit 1;
  if j.id is not null then
    for n in select m from unnest(array[60, 30]) m where j.fim <= now() + make_interval(mins => m) loop
      insert into alertas (chave, tipo, detalhe) values ('d7:janela:' || j.id || ':' || n, 'janela_vencendo', 'a janela assinada termina em menos de ' || n || ' min: assinar a próxima') on conflict (chave) do nothing; end loop;
  else
    select * into j from janelas order by coalesce(encerrada_em, fim) desc limit 1;
    if j.id is not null and least(coalesce(j.encerrada_em, j.fim), j.fim) < now() - interval '10 minutes' then
      insert into alertas (chave, tipo, detalhe) values ('d7:semjanela:' || j.id, 'sem_janela', 'operação parada: sem janela assinada há mais de 10 min') on conflict (chave) do nothing; end if;
  end if;

  -- 2b. ordem em andamento que vence em até 30 min: depois disso não há conclusão (P-1), nem com janela nova
  insert into alertas (chave, tipo, agente, ordem, detalhe) select 'd7:vence:' || o.id, 'ordem_vencendo', o.para, o.id, 'a ordem ' || o.ordem_id || ' está em andamento e vence em menos de 30 min; depois disso não aceita conclusão'
    from ordens o where o.tipo <> 'controle' and o.estado in ('recebida', 'em_execucao') and o.expira_em > now() and o.expira_em <= now() + interval '30 minutes' on conflict (chave) do nothing;

  -- 3. credenciais de quem está liberado: 7 dias, 3 dias, 1 dia e vencida
  for x in select z->>'agente' agente, (z->>'vence')::timestamptz vence from jsonb_array_elements(d7_situacao()->'credenciais') z loop
    for n in select m from unnest(array[7, 3, 1, 0]) m where x.vence <= now() + make_interval(days => m) loop
      insert into alertas (chave, tipo, agente, detalhe) values ('d7:cred:' || x.agente || ':' || extract(epoch from x.vence)::bigint || ':' || n, case n when 0 then 'credencial_vencida' else 'credencial_vencendo' end, x.agente,
        case n when 0 then 'credencial vencida: o agente não responde mais' else 'credencial vence em até ' || n || ' dia(s)' end) on conflict (chave) do nothing; end loop; end loop;

  -- 4. a Joana parou de confirmar: conclusão ou impedimento sem tratamento há mais de 1 h (um aviso por atividade)
  insert into alertas (chave, tipo, agente, ordem, detalhe) select 'd7:semtratar:' || q.atividade, 'aviso_sem_tratamento', q.agente, q.ordem, 'a Joana não confirmou este aviso em 1 h'
    from prova_eventos.dev_fila q where q.tratada_em is null and q.entrou_em between now() - interval '48 hours' and now() - interval '1 hour' on conflict (chave) do nothing;

  -- 5. a regra do dia inteiro sumiu: um aviso por dia
  if (d7_situacao()->>'parada_da_meia_noite')::boolean then
    insert into alertas (chave, tipo, detalhe) values ('d7:meianoite:' || current_date, 'dia_inteiro_ausente', 'a parada de 25 min antes da meia-noite voltou: reaplicar dia_inteiro.sql') on conflict (chave) do nothing; end if;

  -- 6. conector: critério do D8 (70% segura a entrada do próximo; 85% é parada)
  uso := d7_uso_conector();
  for n in select m from unnest(array[70, 85]) m where uso * 100 >= cota * m loop
    insert into alertas (chave, tipo, detalhe) values ('d7:cota:' || to_char(now(), 'YYYYMMDDHH24') || ':' || n, 'conector_cota', uso || ' de ' || cota || ' chamadas do conector na última hora (' || n || '% ou mais)') on conflict (chave) do nothing; end loop;

  select count(*) into n from alertas where id > antes and chave like 'd7:%';
  r := jsonb_build_object('ligada', true, 'recuperacao', r, 'retomadas_liberadas', soltas, 'avisos_novos', n);
  update d7_vigia_estado set rodou_em = now(), resultado = r where id = 1;
  return r;
end $$;
revoke all on function pts_hml.d7_uso_conector(), pts_hml.d7_situacao(), pts_hml.d7_vigia() from public, anon, authenticated, service_role;
commit;
