-- Volta de c9_rt4_custodia.sql: reaplique a função pts_custodia de supabase/pts_hml_v5_3_custodia.sql (só o bloco dela), que é a versão de hoje.
-- Rodar ANTES de d4_coordenacao_volta.sql, porque a listagem proposta chama pts_hml.d4_co_custodia.
do $$ begin if position('d4_co_custodia' in pg_get_functiondef('public.pts_custodia(text,jsonb)'::regprocedure)) > 0 then
  raise exception 'reaplique antes a pts_custodia de hoje (supabase/pts_hml_v5_3_custodia.sql)'; end if; end $$;
