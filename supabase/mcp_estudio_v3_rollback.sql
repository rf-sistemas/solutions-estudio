-- SOL · ROLLBACK do mcp-estudio v3 (OD 011; corrigido na OD 013 — D5-06.4). Volta a ESTRUTURA ao estado de antes do mcp_estudio_v3.sql
-- sem ampliar permissão de ninguém: o código antigo (v2) só olha 'ativo' e daria as 23 ferramentas, inclusive as de escrita,
-- a quem estava restrito no v3. Por isso, ANTES de apagar as colunas, quem tinha nível 'leitura' ou lista de ferramentas
-- é DESATIVADO (ativo = false) e a lista dos desativados é gravada em mcp_log (ferramenta 'rollback_v3'), para religar à mão.
-- Ordem da volta (OD 013): (1) aplicar ESTE arquivo — o v3 ainda no ar passa a recusar todos (falha fechada);
-- (2) republicar o código ativo salvo em functions/mcp-estudio-ativo/index.ts.
do $$
declare r record;
begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'mcp_acessos' and column_name = 'nivel') then
    for r in execute $q$select user_id, nome, nivel, ferramentas from public.mcp_acessos
                        where ativo and (nivel is distinct from 'total' or ferramentas is not null)$q$ loop
      update public.mcp_acessos set ativo = false where user_id = r.user_id;
      insert into public.mcp_log (user_id, ferramenta, ok, erro)
        values (r.user_id, 'rollback_v3', true, left('desativado na volta do v3 (estava restrito: nível ' || coalesce(r.nivel,'?') || ', ferramentas ' || coalesce(array_to_string(r.ferramentas, ','), 'todas') || ')', 300));
    end loop;
  end if;
end $$;
drop function if exists public.mcp_reservar(uuid, int, int, int, int);
drop table if exists public.mcp_taxa;
alter table public.mcp_acessos drop constraint if exists mcp_acessos_nivel_check;
alter table public.mcp_acessos drop column if exists ferramentas;
alter table public.mcp_acessos drop column if exists nivel;
