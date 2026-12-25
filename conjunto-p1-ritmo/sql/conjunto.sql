-- Correções do conjunto P-1 + ritmo (D1, ORD-20261225-3QP635YM) · LABORATÓRIO, NÃO APLICADO.
-- Sequência obrigatória: P-1 (96d00c1) → ritmo.sql (ad4908c) → este arquivo → ligar.sql. A P-1 recusa instalar depois do ritmo (I-1). Volta: conjunto_volta.sql, ANTES da volta do ritmo.
--  A-1 (CJ-16) ordem do D1 vencida em recebida/em_execucao vira impedimento registrado, uma vez, e o agente fica livre. Nunca vira conclusão.
--  A-2 (CJ-18) d3_parada_ciclo pega tarefa → ordem, como a guarda da conclusão, e nunca espera: acaba o deadlock parada × conclusão.
--  A-3 (CJ-19) a) ordem que teve impedimento não dispensa mais o intervalo; b) receber ordem impedida sem reabertura é recusado, com interruptor que NASCE DESLIGADO (decisão do Renato).
begin;
set local lock_timeout = '3s';
do $$ begin
  if exists (select 1 from pts_hml.janelas where encerrada_em is null) then raise exception 'PARAR: há janela aberta; encerre antes'; end if;
  if to_regprocedure('pts_hml.d1_vencida_ciclo()') is not null then raise exception 'PARAR: já instalado'; end if;
  if not exists (select 1 from pg_trigger where tgrelid = 'pts_hml.ordem_atividade'::regclass and tgname = 'guarda_conclusao_p1' and tgenabled = 'O') then raise exception 'PARAR: falta a P-1; ela vem antes do ritmo e desta peça'; end if;
  if (select md5(prosrc) from pg_proc where oid = to_regprocedure('pts_hml.d1_sessao_encerrada(text)')) is distinct from '179167edfba6801085ac47f2edfd1c73' then raise exception 'PARAR: falta o ritmo (ad4908c) ou d1_sessao_encerrada mudou'; end if;
  if (select md5(prosrc) from pg_proc where oid = to_regprocedure('pts_hml.d3_parada_ciclo()')) is distinct from '7d69c7f6c052ec35d181fcf327e9e61d' then raise exception 'PARAR: d3_parada_ciclo não é a conferida (76db4fc)'; end if;
end $$;

-- A-1. Só D1, só sessão em curso (acionada vencida já é tratada pelo ciclo da Central). A espera depois do vencimento é o intervalo do canal: dá tempo de a sessão registrar o próprio
-- impedimento e não solta a próxima no mesmo instante. Validade = a menor entre a coluna e a do texto assinado, como na P-1; ordem sem validade não é tocada.
create function pts_hml.d1_vencida_ciclo() returns int language plpgsql security definer set search_path = pts_hml, pg_temp as $$
declare o pts_hml.ordens; n int := 0; det text; espera int := coalesce((select intervalo_min from pts_hml.canais where agente = 'dev1-claude'), 10);
begin
  for o in select x.* from pts_hml.ordens x where x.para = 'dev1-claude' and x.tipo <> 'controle' and x.estado in ('recebida', 'em_execucao')
             and least(x.expira_em, (x.ord->>'expira_em')::timestamptz) <= now() - make_interval(mins => espera) order by x.id for update of x skip locked loop
    det := 'ordem ' || o.ordem_id || ' venceu em "' || o.estado || '" sem conclusão; o agente foi liberado e nada foi concluído. Para seguir: cancelar esta (assinado) e emitir outra';
    perform pts_hml._fase(o.id, o.para, 'impedimento', 'central: ' || det, null, 'central');
    insert into pts_hml.alertas (chave, tipo, agente, ordem, detalhe) values ('d1vencida:' || o.id, 'd1_ordem_vencida', o.para, o.id, det) on conflict (chave) do nothing;
    n := n + 1;
  end loop;
  return n;
end $$;
select cron.schedule('pts-hml-d1-vencida', '*/2 * * * *', $c$select pts_hml.d1_vencida_ciclo()$c$);

-- A-2. Mesmas condições, textos e prazo de antes. Muda só a trava: a tarefa primeiro (a mesma que a FK de decisoes pede no fim), depois a ordem, relida; o que estiver ocupado fica para o próximo ciclo (2 min).
create or replace function pts_hml.d3_parada_ciclo() returns int language plpgsql security definer set search_path = pts_hml, pg_temp as $$
declare c record; o pts_hml.ordens; n int := 0; prazo int := coalesce((pts_hml.cfg('d3_parada_min'))::text::int, 45); det text; ciclo int;
begin
  for c in select x.id, x.tarefa from pts_hml.ordens x where x.para = 'desenvolvedor-3' and x.tipo <> 'controle' and (x.estado in ('recebida', 'em_execucao') or (x.estado = 'pendente' and not x.reacionar))
             and x.atualizada_em < now() - make_interval(mins => prazo) and exists (select 1 from pts_hml.acionamentos_central a where a.ordem = x.id) order by x.id loop
    perform 1 from pts_hml.tarefas t where t.id = c.tarefa for key share skip locked;
    continue when not found;
    select x.* into o from pts_hml.ordens x where x.id = c.id and (x.estado in ('recebida', 'em_execucao') or (x.estado = 'pendente' and not x.reacionar)) and x.atualizada_em < now() - make_interval(mins => prazo) for update skip locked;
    continue when not found;
    det := 'ordem ' || o.ordem_id || ' parada em "' || o.estado || '" há mais de ' || prazo || ' min; não foi disparada de novo. Para retomar: ordem assinada da classe reabrir';
    select count(*) into ciclo from pts_hml.ordem_atividade a where a.ordem = o.id and a.fase = 'retomada';
    perform pts_hml._fase(o.id, o.para, 'impedimento', 'central: ' || det, null, 'central');
    insert into pts_hml.alertas (chave, tipo, agente, ordem, detalhe) values ('d3parada:' || o.id || ':' || ciclo, 'd3_ordem_parada', o.para, o.id, det) on conflict (chave) do nothing;
    if not exists (select 1 from pts_hml.decisoes where tarefa = o.tarefa and motivo = 'agente_parado' and decidido_em is null) then
      insert into pts_hml.decisoes (tarefa, motivo, detalhe) values (o.tarefa, 'agente_parado', det); end if;
    n := n + 1;
  end loop;
  return n;
end $$;

-- A-3a. Vale já, com ou sem o interruptor abaixo: impedimento é falha, e falha espera o intervalo.
do $$ declare d text := pg_get_functiondef('pts_hml.d1_sessao_encerrada(text)'::regprocedure); a text := '  if exists (select 1 from ordens x where x.para = p_agente'; begin
  if (length(d) - length(replace(d, a, ''))) / length(a) <> 1 then raise exception 'PARAR: d1_sessao_encerrada sem o trecho esperado'; end if;
  execute replace(d, a, '  if exists (select 1 from ordem_atividade x where x.ordem = o.id and x.fase = ''impedimento'') then return false; end if;   -- A-3: houve impedimento nesta ordem' || chr(10) || a);
end $$;

-- A-3b. Só D1 (o canal direto do D3 já recusa ordem impedida). Sai de impedida por 'retomada' (reabrir assinado ou a Central), nunca pelo próprio agente.
insert into pts_hml.config (chave, valor) values ('d1_impedida_exige_reabertura', 'false'::jsonb);
create function pts_hml.d1_recebimento_guarda() returns trigger language plpgsql security definer set search_path = pts_hml, pg_temp as $$
declare o pts_hml.ordens;
begin
  if pts_hml.cfg('d1_impedida_exige_reabertura') is distinct from 'true'::jsonb then return new; end if;
  select * into o from pts_hml.ordens where id = new.ordem for no key update;   -- impedimento gravado ao mesmo tempo: um espera o outro
  if o.estado = 'impedida' then raise exception 'RECEBIMENTO RECUSADO (A-3): a ordem % está impedida; precisa de reabertura assinada', o.ordem_id using errcode = 'P0001'; end if;
  return new;
end $$;
create trigger guarda_recebimento_a3 before insert on pts_hml.ordem_atividade for each row when (new.agente = 'dev1-claude' and new.fase in ('recebida', 'sessao_iniciada', 'execucao')) execute function pts_hml.d1_recebimento_guarda();
revoke all on function pts_hml.d1_vencida_ciclo(), pts_hml.d3_parada_ciclo(), pts_hml.d1_recebimento_guarda() from public, anon, authenticated, service_role;
commit;
