-- PTS registro v5.3 (OD 016 · M-01): custódia da autoridade humana.
-- Guarda, ao lado de cada decisão, a assinatura da passkey do Renato (WebAuthn) feita sobre a decisão inteira.
-- A CHAVE PÚBLICA NÃO fica aqui: ela é fixada no GitHub (custodia/renato-passkey.json, main). Este banco só guarda
-- a assinatura e o cadastro pendente (para o D1 fixar no GitHub, com a impressão conferida pelo Renato na tela).
-- Quem administra o Supabase pode apagar ou forjar linhas aqui, mas não consegue produzir assinatura válida:
-- a conferência independente (custodia/conferir.mjs) acusa decisão sem assinatura depois da data de início.
create table if not exists pts_hml.custodia (
  decisao bigint primary key references pts_hml.decisoes(id),
  tarefa text not null, resultado text not null, por text not null, motivo text not null default '',
  em text not null,                 -- data/hora que entrou no corpo assinado (texto exato)
  impressao text,                   -- impressão da chave fixada usada (null = sem chave fixada ainda)
  passkey jsonb,                    -- {credencial, autenticador, cliente, assinatura} (null = decisão sem passkey)
  gravado_em timestamptz not null default now());
create table if not exists pts_hml.custodia_cadastro (
  id bigserial primary key, humano text not null, dados jsonb not null, em timestamptz not null default now());
alter table pts_hml.custodia enable row level security;
alter table pts_hml.custodia_cadastro enable row level security;
revoke all on pts_hml.custodia, pts_hml.custodia_cadastro from public, anon, authenticated;

insert into pts_hml.config (chave, valor) values ('ver_custodia', '["d3-hml","auditoria"]'::jsonb) on conflict (chave) do nothing;

create or replace function public.pts_custodia(op text, p jsonb) returns jsonb
language plpgsql security definer set search_path = pts_hml, pg_temp as $$
declare d pts_hml.decisoes;
begin
  if op = 'gravar' then
    select * into d from pts_hml.decisoes where id = (p->>'decisao')::bigint;
    if d.id is null or d.decidido_em is null then return jsonb_build_object('status',409,'erro','decisão não tomada'); end if;
    if d.decisao is distinct from p->>'resultado' or d.por is distinct from p->>'por' then
      return jsonb_build_object('status',409,'erro','a assinatura não corresponde à decisão gravada'); end if;
    insert into pts_hml.custodia (decisao, tarefa, resultado, por, motivo, em, impressao, passkey)
      values (d.id, d.tarefa, d.decisao, d.por, coalesce(p->>'motivo',''), p->>'em', p->>'impressao', p->'passkey')
      on conflict (decisao) do nothing;
    return jsonb_build_object('status',201);
  elsif op = 'cadastro' then
    if coalesce(p->>'humano','') = '' or jsonb_typeof(p->'dados') <> 'object' or length((p->'dados')::text) > 4000 then
      return jsonb_build_object('status',422,'erro','cadastro inválido'); end if;
    insert into pts_hml.custodia_cadastro (humano, dados) values (p->>'humano', p->'dados');
    return jsonb_build_object('status',201);
  elsif op = 'cadastro_ultimo' then
    return coalesce((select jsonb_build_object('humano', humano, 'dados', dados, 'em', em) from pts_hml.custodia_cadastro order by id desc limit 1), '{}'::jsonb);
  elsif op = 'listar' then
    -- decisões tomadas desde a data pedida, com a assinatura (ou a falta dela). Só para a conferência independente.
    if not (coalesce(pts_hml.cfg('ver_custodia'), '[]'::jsonb) ? coalesce(p->>'emissor','-')) then
      return jsonb_build_object('status',403,'erro','só a auditoria independente lê a custódia'); end if;
    return jsonb_build_object('decisoes', coalesce((select jsonb_agg(x order by x.id) from (
      select dd.id, dd.tarefa, dd.motivo, dd.decisao, dd.por, dd.decidido_em, cc.motivo motivo_assinado, cc.em, cc.impressao, cc.passkey
        from pts_hml.decisoes dd left join pts_hml.custodia cc on cc.decisao = dd.id
       where dd.decidido_em is not null and dd.decidido_em >= coalesce((p->>'desde')::timestamptz, now() - interval '30 days')
       order by dd.id limit 1000) x), '[]'::jsonb));
  end if;
  return jsonb_build_object('status',400,'erro','operação desconhecida');
end $$;
revoke all on function public.pts_custodia(text, jsonb) from public, anon, authenticated;
grant execute on function public.pts_custodia(text, jsonb) to service_role;
