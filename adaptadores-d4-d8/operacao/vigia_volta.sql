-- D7 · remove a vigia. Os avisos já gravados ficam: a tabela da Central não apaga histórico.
begin;
do $$ begin
  if to_regclass('pts_hml.d7_vigia_estado') is null then raise exception 'PARAR: vigia não está instalada'; end if;
  if exists (select 1 from cron.job where jobname = 'pts-hml-d7-vigia') then raise exception 'PARAR: desligue antes com vigia_desligar.sql'; end if;
end $$;
drop function pts_hml.d7_vigia(); drop function pts_hml.d7_situacao(); drop function pts_hml.d7_uso_conector(); drop function pts_hml.d7_conector(); drop function pts_hml.d7_orcamento(jsonb); drop function pts_hml.d7_nao_iniciadas(); drop function pts_hml.d7_abrir_para_demandas(); drop function pts_hml.d7_sem_janela(text); drop function pts_hml.d7_delegacao();
delete from pts_hml.config where chave = 'd7_orcamento_conector';
drop table pts_hml.d7_vigia_estado;
commit;
