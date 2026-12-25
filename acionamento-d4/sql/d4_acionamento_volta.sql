-- D4 · SOL20-BOTAO-01 — volta: a Central fica como antes da proposta. Recusa se houver execução de D4–D8 em curso.
begin;
do $$ begin
  if to_regclass('pts_hml.d4_ac_execucoes') is not null and exists (select 1 from pts_hml.d4_ac_execucoes where estado in ('aguardando','em_curso')) then
    raise exception 'há execução de D4–D8 em curso: conclua, cancele ou espere antes de voltar'; end if; end $$;
drop trigger if exists d4_ac_guarda_acionamento on pts_hml.acionamentos_central;
drop trigger if exists d4_ac_abrir_execucao on pts_hml.acionamentos_central;
drop trigger if exists d4_ac_guarda_fase on pts_hml.ordem_atividade;
drop function if exists public.pts_d4_acionamento(text, jsonb);
drop function if exists pts_hml.d4_ac_guarda_acionamento();
drop function if exists pts_hml.d4_ac_abrir_execucao();
drop function if exists pts_hml.d4_ac_guarda_fase();
drop function if exists pts_hml.d4_ac_bloqueio(text, text, text, boolean);
drop function if exists pts_hml.d4_ac_credencial(text);
drop function if exists pts_hml.d4_ac_ligado();
drop function if exists pts_hml.d4_ac_evento(bigint, text, text, int, text, text);
drop function if exists pts_hml.d4_ac_janela(pts_hml.d4_ac_perfis, timestamptz);
drop table if exists pts_hml.d4_ac_estado, pts_hml.d4_ac_vez, pts_hml.d4_ac_eventos, pts_hml.d4_ac_execucoes, pts_hml.d4_ac_demandas, pts_hml.d4_ac_perfis;
delete from pts_hml.config where chave = 'd4_acionamento';
commit;
