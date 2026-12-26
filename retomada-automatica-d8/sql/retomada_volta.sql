-- D8 · remove a retomada automática. Em prova_eventos ficam os envios já feitos (histórico do canal, não se apaga). Pode instalar de novo: os códigos não se repetem.
begin;
do $$ begin
  if to_regnamespace('retomada_d8') is null then raise exception 'PARAR: retomada automática não está instalada'; end if;
  if exists (select 1 from cron.job where jobname = 'd8-retomada') or pts_hml.cfg('d8_retomada') is not null then raise exception 'PARAR: desligue antes com retomada_desligar.sql'; end if;
end $$;
drop schema retomada_d8 cascade;
commit;
