-- Volta de conjunto.sql: funções, gatilhos, agenda e configuração iguais às de P-1 + ritmo. Rodar ANTES de ritmo_volta.sql e da volta da P-1. Histórico e alertas ficam.
begin;
set local lock_timeout = '3s';
do $$ declare d text; t text := '  if exists (select 1 from ordem_atividade x where x.ordem = o.id and x.fase = ''impedimento'') then return false; end if;   -- A-3: houve impedimento nesta ordem' || chr(10); begin
  if exists (select 1 from pts_hml.janelas where encerrada_em is null) then raise exception 'PARAR: há janela aberta; encerre antes'; end if;
  if to_regprocedure('pts_hml.d1_vencida_ciclo()') is null then raise exception 'PARAR: não está instalado'; end if;
  d := pg_get_functiondef('pts_hml.d1_sessao_encerrada(text)'::regprocedure);
  if position(t in d) = 0 then raise exception 'PARAR: d1_sessao_encerrada mudou depois da instalação; nada foi desfeito'; end if;
  execute replace(d, t, '');
end $$;
drop trigger guarda_recebimento_a3 on pts_hml.ordem_atividade;
drop function pts_hml.d1_recebimento_guarda();
delete from pts_hml.config where chave = 'd1_impedida_exige_reabertura';
select cron.unschedule(jobid) from cron.job where jobname = 'pts-hml-d1-vencida';
drop function pts_hml.d1_vencida_ciclo();
-- d3_parada_ciclo de 76db4fc, sem mudança
create or replace function pts_hml.d3_parada_ciclo() returns int language plpgsql security definer set search_path = pts_hml, pg_temp as $$
declare o pts_hml.ordens; n int := 0; prazo int := coalesce((pts_hml.cfg('d3_parada_min'))::text::int, 45); det text; ciclo int;
begin
  for o in select x.* from pts_hml.ordens x where x.para = 'desenvolvedor-3' and x.tipo <> 'controle' and (x.estado in ('recebida', 'em_execucao') or (x.estado = 'pendente' and not x.reacionar))
             and x.atualizada_em < now() - make_interval(mins => prazo) and exists (select 1 from pts_hml.acionamentos_central a where a.ordem = x.id) for update of x skip locked loop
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
do $$ begin
  if (select md5(prosrc) from pg_proc where oid = 'pts_hml.d1_sessao_encerrada(text)'::regprocedure) <> '179167edfba6801085ac47f2edfd1c73' or (select md5(prosrc) from pg_proc where oid = 'pts_hml.d3_parada_ciclo()'::regprocedure) <> '7d69c7f6c052ec35d181fcf327e9e61d' then
    raise exception 'PARAR: a volta não devolveu as funções conferidas; nada foi desfeito'; end if;
end $$;
commit;
