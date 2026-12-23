-- SOL · mcp-estudio v3 (OD 009) — E-B3 e E-B4 da OD 006. Só tabelas do MCP da Joana (public.mcp_*). Nada do Motor.
-- E-B4: permissão por ferramenta em mcp_acessos. Quem JÁ está liberado continua 'total' (a Joana não muda).
-- OD 013 (D5-06.6, acesso mínimo por padrão): cadastro NOVO nasce 'leitura'; escrita só com liberação explícita.
alter table public.mcp_acessos add column if not exists nivel text not null default 'total';
alter table public.mcp_acessos alter column nivel set default 'leitura';
alter table public.mcp_acessos drop constraint if exists mcp_acessos_nivel_check;
alter table public.mcp_acessos add constraint mcp_acessos_nivel_check check (nivel in ('leitura','total'));
alter table public.mcp_acessos add column if not exists ferramentas text[];          -- null = todas as do nível

-- E-B3: reserva ATÔMICA antes de executar. Conta cada item de lote JSON-RPC. Duas cotas por hora:
--   chamadas de ferramenta (tools/call)        → limite 60
--   demais métodos (initialize, tools/list…)   → limite 240
create table if not exists public.mcp_taxa (user_id uuid not null, hora timestamptz not null, classe text not null check (classe in ('ferramenta','protocolo')),
  n int not null default 0, primary key (user_id, hora, classe));
alter table public.mcp_taxa enable row level security;
create or replace function public.mcp_reservar(p_user uuid, p_ferramentas int, p_outros int, p_lim_ferramentas int default 60, p_lim_outros int default 240)
returns jsonb language plpgsql security definer set search_path = public, pg_catalog as $$
declare h timestamptz := date_trunc('hour', now()); nf int; no int;
begin
  -- janela deslizante aproximada: hora atual + a anterior proporcional ao que falta da hora
  insert into public.mcp_taxa (user_id, hora, classe, n) values (p_user, h, 'ferramenta', p_ferramentas)
    on conflict (user_id, hora, classe) do update set n = mcp_taxa.n + excluded.n returning n into nf;
  insert into public.mcp_taxa (user_id, hora, classe, n) values (p_user, h, 'protocolo', p_outros)
    on conflict (user_id, hora, classe) do update set n = mcp_taxa.n + excluded.n returning n into no;
  nf := nf + floor(coalesce((select n from public.mcp_taxa where user_id = p_user and hora = h - interval '1 hour' and classe = 'ferramenta'), 0)
                   * (1 - extract(epoch from now() - h) / 3600))::int;
  no := no + floor(coalesce((select n from public.mcp_taxa where user_id = p_user and hora = h - interval '1 hour' and classe = 'protocolo'), 0)
                   * (1 - extract(epoch from now() - h) / 3600))::int;
  if nf > p_lim_ferramentas or no > p_lim_outros then
    -- a reserva recusada não consome cota
    update public.mcp_taxa set n = n - p_ferramentas where user_id = p_user and hora = h and classe = 'ferramenta';
    update public.mcp_taxa set n = n - p_outros where user_id = p_user and hora = h and classe = 'protocolo';
    return jsonb_build_object('ok', false, 'ferramentas', nf, 'outros', no);
  end if;
  return jsonb_build_object('ok', true, 'ferramentas', nf, 'outros', no);
end $$;
revoke all on function public.mcp_reservar(uuid, int, int, int, int) from public, anon, authenticated;
grant execute on function public.mcp_reservar(uuid, int, int, int, int) to service_role;
