-- D8 · remove os avisos da vigia. Os alertas da vigia ficam. Em prova_eventos ficam os envios à Joana, entregues ou encerrados (histórico do D1, não se apaga).
-- Pode instalar de novo depois: os códigos dos avisos não se repetem. Problema ainda aberto é avisado outra vez, com código novo.
begin;
do $$ begin
  if to_regnamespace('vigia_d8') is null then raise exception 'PARAR: avisos da vigia não estão instalados'; end if;
  if exists (select 1 from cron.job where jobname = 'd8-avisos-vigia') then raise exception 'PARAR: desligue antes com avisos_vigia_desligar.sql'; end if;
end $$;
select vigia_d8.encerrar_envios();   -- de novo aqui: depois de remover, ninguém mais sabe quais envios eram desta pasta
drop function public.avisos_vigia(text, jsonb); drop function public.avisos_vigia_borda(text, jsonb); drop schema vigia_d8 cascade;
commit;
