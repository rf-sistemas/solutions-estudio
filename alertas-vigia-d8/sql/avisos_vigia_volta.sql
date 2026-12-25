-- D8 · remove os avisos da vigia. Os alertas da vigia ficam. Em prova_eventos ficam os envios já feitos à Joana (histórico do D1, não se apaga).
begin;
do $$ begin
  if to_regnamespace('vigia_d8') is null then raise exception 'PARAR: avisos da vigia não estão instalados'; end if;
  if exists (select 1 from cron.job where jobname = 'd8-avisos-vigia') then raise exception 'PARAR: desligue antes com avisos_vigia_desligar.sql'; end if;
end $$;
drop function public.avisos_vigia(text, jsonb); drop function public.avisos_vigia_borda(text, jsonb); drop schema vigia_d8 cascade;
commit;
