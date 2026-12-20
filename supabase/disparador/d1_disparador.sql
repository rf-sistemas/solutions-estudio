-- DEV102 · Disparador periódico da Joana — peças do BANCO (D1, 20/12/2026). PREPARADO EM LABORATÓRIO, NÃO APLICADO.
-- Especificação: autonomia-d4/DISPARADOR-JOANA.md (D4) §4 e §6. Base: v16 implantada (5e13325) + SQL do D4 (d4_central_seguro, d4_fila_classificada).
--   vez        tabela de 1 linha com arrendamento (dono único por invocação, prazo 30..900 s). Toma só se LIVRE ou VENCIDA — nem o
--              mesmo dono toma duas vezes (G-1); solta só quem é o dono. Sem advisory lock: pelo PostgREST cada chamada é uma transação.
--   interruptor config.d4_disparador = {"ligado": false} de fábrica; só o valor booleano true liga (G-2: ausente/ilegível = desligado).
--   avisar     o que pede gente (pedir_decisao, levar_ao_renato, resolver_impedimento) vai para pts_hml.alertas (histórico imutável,
--              um alerta por chave): o mesmo aviso não se repete a cada rodada de 5 min.
-- Só service_role chama (a Edge joana-disparador). Nenhuma tabela, gatilho, política ou função existente muda.
-- Volta: supabase/disparador/d1_disparador_volta.sql.
begin;
create table if not exists pts_hml.disparador_vez (id int primary key check (id = 1), dono text, ate timestamptz not null default '-infinity');
alter table pts_hml.disparador_vez enable row level security;
revoke all on pts_hml.disparador_vez from public, anon, authenticated;
insert into pts_hml.config (chave, valor) values ('d4_disparador', '{"ligado": false}'::jsonb) on conflict (chave) do nothing;

create or replace function public.pts_disparador(op text, p jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path = pts_hml, pg_temp as $$
declare d text := p->>'dono'; r text; n int; ttl int;
begin
  if op = 'interruptor' then
    return jsonb_build_object('ligado', coalesce((select jsonb_typeof(valor->'ligado') = 'boolean' and (valor->>'ligado')::boolean
                                                  from pts_hml.config where chave = 'd4_disparador'), false));
  elsif op = 'tomar' then
    if d is null or d !~ '^[a-z_]{3,30}:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
      return jsonb_build_object('status', 422, 'vez', false, 'erro', 'dono fora do formato <nome>:<uuid>'); end if;
    ttl := least(greatest(coalesce(case when p->>'ttl' ~ '^[0-9]{1,4}$' then (p->>'ttl')::int end, 300), 30), 900);
    insert into pts_hml.disparador_vez as v (id, dono, ate) values (1, d, now() + make_interval(secs => ttl))
      on conflict (id) do update set dono = excluded.dono, ate = excluded.ate where v.ate < now()   -- G-1: sem "or dono = excluded.dono"
      returning dono into r;
    return jsonb_build_object('vez', r is not distinct from d and r is not null);
  elsif op = 'soltar' then
    update pts_hml.disparador_vez set dono = null, ate = '-infinity' where id = 1 and dono = d;
    get diagnostics n = row_count;
    return jsonb_build_object('soltou', n = 1);
  elsif op = 'avisar' then
    if jsonb_typeof(p->'itens') <> 'array' then return jsonb_build_object('status', 422, 'erro', 'itens'); end if;
    insert into pts_hml.alertas (chave, tipo, detalhe)
      select 'disparador:' || md5(x::text), 'disparador', left(x::text, 2000) from jsonb_array_elements(p->'itens') x
      on conflict (chave) do nothing;
    get diagnostics n = row_count;
    return jsonb_build_object('novos', n);
  end if;
  return jsonb_build_object('status', 400, 'erro', 'op desconhecida');
end $$;
revoke all on function public.pts_disparador(text, jsonb) from public, anon, authenticated;
commit;
