-- D4 · pts_central_leitura passa a informar o MESMO intervalo do painel (25/12/2026). PREPARADO, NÃO APLICADO.
-- Causa: ritmo.sql (D1, ad4908c) trocou o intervalo informado em pts_central('painel'), mas o central_janela do MCP lê o de pts_central_leitura('janela').
-- Só muda o NÚMERO INFORMADO. Quem decide o acionamento (pts_central, pts_central_d4), canais, tetos, travas, política e permissões não são tocados.
-- Pode entrar com janela aberta: a função só lê. Volta: leitura_ritmo_volta.sql. Conferência (antes e depois): conferir.sql.
begin;
set local lock_timeout = '3s';
do $$ begin
  if to_regprocedure('public.pts_central_leitura(text,jsonb)') is null then raise exception 'PARAR: falta pts_central_leitura'; end if;
  if to_regprocedure('pts_hml.d1_sessao_encerrada(text)') is null then raise exception 'PARAR: o ritmo não está instalado'; end if;
  if position($a$'intervalo_min',case when pts_hml.d1_sessao_encerrada(cc.agente) then 0 else cc.intervalo_min end$a$ in pg_get_functiondef('public.pts_central(text,jsonb)'::regprocedure)) = 0 then
    raise exception 'PARAR: o painel não informa o intervalo pela regra do ritmo'; end if;
  if (select md5(prosrc) from pg_proc where oid = 'public.pts_central_leitura(text,jsonb)'::regprocedure) <> '504edc64057902560cc95b385a5586bd' then
    raise exception 'PARAR: pts_central_leitura não é a conferida (já corrigida ou alterada)'; end if;
end $$;

-- A regra é a do painel, sem cópia: d1_sessao_encerrada (D1). Em qualquer dúvida ela responde false e vale o intervalo do canal.
-- Sem o ritmo (ritmo_volta.sql antes desta volta), a leitura volta sozinha ao intervalo do canal, em vez de falhar.
create or replace function pts_hml.d4_intervalo_informado(p_agente text, p_min int) returns int language plpgsql volatile set search_path = pts_hml, pg_temp as $$
begin
  if to_regprocedure('pts_hml.d1_sessao_encerrada(text)') is null then return p_min; end if;
  return case when pts_hml.d1_sessao_encerrada(p_agente) then 0 else p_min end;
end $$;
revoke all on function pts_hml.d4_intervalo_informado(text, int) from public, anon, authenticated, service_role;

do $$ begin
  execute replace(pg_get_functiondef('public.pts_central_leitura(text,jsonb)'::regprocedure),
    $a$'intervalo_min', c.intervalo_min,$a$, $b$'intervalo_min', pts_hml.d4_intervalo_informado(c.agente, c.intervalo_min),$b$);
  if (select md5(prosrc) from pg_proc where oid = 'public.pts_central_leitura(text,jsonb)'::regprocedure) <> 'c72f384a4850baec3b717daf244393af' then
    raise exception 'PARAR: resultado diferente do testado; nada foi aplicado'; end if;
end $$;
commit;
