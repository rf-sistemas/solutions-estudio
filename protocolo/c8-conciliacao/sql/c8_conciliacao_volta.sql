-- Volta de c8_conciliacao.sql: tira as três funções. Os estados já registrados ficam: são eventos da cadeia, e a cadeia não se apaga.
-- Sem CASCADE. Se outra função passou a usar a regra ou o diagnóstico (C-8 completo do D1/D4), para sem mudar nada.
begin;
do $c8$ declare q text; begin
  select string_agg(p.oid::regprocedure::text, ', ') into q from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname in ('pts_hml', 'public') and p.prosrc ~ '(d1_fato_estado|diagnostico_central_pts)' and p.proname not in ('c8_conciliar', 'd1_fato_estado', 'diagnostico_central_pts');
  if q is not null then raise exception 'C-8: em uso por %. Volte essa peça antes. Nada mudou', q; end if;
end $c8$;
drop function if exists pts_hml.c8_conciliar(text, boolean, boolean);
drop function if exists pts_hml.d1_fato_estado(text, text);
drop function if exists pts_hml.diagnostico_central_pts(timestamptz, text);
delete from pts_hml.config where chave = 'c8_estados_central';
commit;
