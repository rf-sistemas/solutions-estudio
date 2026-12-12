-- SOL-14 / SOL-15 (OD 005) — PREPARADO, NÃO APLICADO. Aplicar só com aprovação do Renato.
-- SOL-14: histórico do Estúdio passa a ser só-acrescentar (como já é o pts_hml).
create or replace function public.historico_imutavel() returns trigger language plpgsql set search_path = pg_catalog as $$
begin raise exception 'histórico protegido: % não permitido em %', tg_op, tg_table_name; end $$;
drop trigger if exists imutavel on public.mcp_log;
create trigger imutavel before update or delete on public.mcp_log for each row execute function public.historico_imutavel();
drop trigger if exists imutavel on public.demanda_eventos;
create trigger imutavel before update or delete on public.demanda_eventos for each row execute function public.historico_imutavel();
drop trigger if exists imutavel_trunc on public.mcp_log;
create trigger imutavel_trunc before truncate on public.mcp_log for each statement execute function public.historico_imutavel();
drop trigger if exists imutavel_trunc on public.demanda_eventos;
create trigger imutavel_trunc before truncate on public.demanda_eventos for each statement execute function public.historico_imutavel();
-- (auditorias muda de status ao longo da correção: fica fora; o histórico dela vai para demanda_eventos)

-- SOL-15: anon sem nenhum acesso direto às tabelas do Estúdio (a RLS já bloqueia; isto é defesa em profundidade).
revoke all on all tables in schema public from anon;

-- Rollback:
-- drop trigger imutavel on public.mcp_log; drop trigger imutavel on public.demanda_eventos;
-- drop trigger imutavel_trunc on public.mcp_log; drop trigger imutavel_trunc on public.demanda_eventos;
-- grant select, insert, update, delete on all tables in schema public to anon;
