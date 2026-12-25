-- Volta de ligar.sql: configuração exatamente como antes (max_janela 2, ritmo desligado). Recusa com janela aberta.
-- PARAR NA HORA, com janela aberta: update pts_hml.config set valor = 'false'::jsonb where chave = 'd1_intervalo_por_conclusao';
begin;
do $$ declare pl jsonb := pts_hml._central_politica('desenvolvedor-3'); begin
  perform pg_advisory_xact_lock(hashtext('central-janela'));
  if exists (select 1 from pts_hml.janelas where encerrada_em is null) then raise exception 'PARAR: há janela aberta; encerre antes'; end if;
  if pts_hml.cfg('d1_intervalo_por_conclusao') is null then raise exception 'PARAR: ritmo.sql não está instalado'; end if;
  if pl is null or (pl->>'bloqueado')::boolean or (pl->>'max_janela')::int <> 6 then raise exception 'PARAR: a política do D3 mudou depois de ligar.sql: %', pl; end if;
end $$;
update pts_hml.config set valor = jsonb_set(valor, '{desenvolvedor-3,max_janela}', '2') where chave = 'central_politica';
update pts_hml.config set valor = 'false'::jsonb where chave = 'd1_intervalo_por_conclusao';
commit;
