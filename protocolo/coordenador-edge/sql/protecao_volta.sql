-- Volta de protecao.sql. Antes: agendar_volta.sql e apagar a função joana-coordenador (sem esta peça ela recusa tudo, com 503).
begin;
do $$ begin if exists (select 1 from cron.job where jobname = 'joana-coordenador-agenda') then raise exception 'tire a agenda antes (agendar_volta.sql)'; end if; end $$;
drop function if exists public.pts_d1_coordenador(text, jsonb);
drop function if exists pts_hml.d1_co_pedir(text);
drop table if exists pts_hml.d1_co_fichas;
commit;
