-- D8 · liga a retomada automática: um ciclo por minuto no próprio banco. É ATIVAÇÃO: só com ordem do Renato, depois de publicar o evento e de a Joana assiná-lo.
\set ON_ERROR_STOP on
begin;
do $$ begin
  if to_regprocedure('retomada_d8.ciclo()') is null then raise exception 'PARAR: falta retomada.sql'; end if;
  if not exists (select 1 from prova_eventos.assinaturas where nome = 'solutions.estudio.retomada' and cancelada_em is null and verificada_em is not null and refresh_before > now()) then
    raise exception 'PARAR: a Joana ainda não assinou solutions.estudio.retomada'; end if; end $$;
insert into pts_hml.config (chave, valor) values ('d8_retomada', '{"ligado": true, "funcoes": "https://lxotkjkthjviuectamtl.supabase.co/functions/v1", "agentes": ["dev1-claude", "desenvolvedor-3"]}')
  on conflict (chave) do update set valor = excluded.valor;
select cron.schedule('d8-retomada', '* * * * *', 'select retomada_d8.ciclo()');
commit;
