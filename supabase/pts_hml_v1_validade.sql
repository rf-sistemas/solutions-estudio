-- PTS 1.2 · registro de homologação — validade e revogação das credenciais (OD 006, migration pts_hml_validade_credenciais)
-- E-N4 (OD 008): versionado na OD 009. Antes existia só no banco implantado; pts_hml_v2_seguranca.sql depende de pts_hml.revogar.
-- Ordem de aplicação: depois de pts_hml_joana.sql e antes de pts_hml_v2_seguranca.sql (ver supabase/ORDEM.md).

-- credencial exclusiva do D3 (OD 006): só projeto teste, só o ator desenvolvedor-3. O token e a chave são gerados no
-- próprio banco por pts_hml.gerar_credencial (pts_hml_v3.sql); aqui só o cadastro, sem nenhum segredo.
insert into pts_hml.emissores (id, nome, agentes, projetos, pode_humano, pode_orquestrar)
values ('d3-hml', 'Desenvolvedor 3 — homologação independente OD 006 (expira 19/12/2026 23:59 BRT)', array['desenvolvedor-3'], array['teste'], false, false)
on conflict (id) do nothing;

alter table pts_hml.emissores add column if not exists expira_em timestamptz;
update pts_hml.emissores set expira_em = '2026-12-19 23:59:00-03' where id = 'd3-hml';
-- revoga: desativa o emissor e a chave (o token deixa de autenticar na hora)
create or replace function pts_hml.revogar(p_emissor text, p_motivo text default 'revogado') returns jsonb
language plpgsql set search_path = pts_hml, pg_catalog as $$
declare n int;
begin
  update pts_hml.emissores set ativo = false, nome = nome || ' · ' || p_motivo || ' em ' || to_char(now() at time zone 'America/Bahia','DD/MM/YYYY HH24:MI')
   where id = p_emissor and ativo;
  get diagnostics n = row_count;
  update pts_hml.chaves set ativa = false where emissor = p_emissor and ativa;
  return jsonb_build_object('emissor', p_emissor, 'revogado', n > 0);
end $$;
-- revoga tudo que passou da validade
create or replace function pts_hml.revogar_vencidos() returns jsonb language sql set search_path = pts_hml, pg_catalog as $$
  select coalesce(jsonb_agg(pts_hml.revogar(id, 'validade vencida')), '[]'::jsonb)
    from pts_hml.emissores where ativo and expira_em is not null and expira_em < now() $$;
-- trava de segurança: qualquer chamada registrada depois da validade desliga o emissor
create or replace function pts_hml.vencimento_no_log() returns trigger language plpgsql set search_path = pts_hml, pg_catalog as $$
begin
  if new.emissor is not null then
    perform pts_hml.revogar(e.id, 'validade vencida') from pts_hml.emissores e
     where e.id = new.emissor and e.ativo and e.expira_em is not null and e.expira_em < now();
  end if;
  return new;
end $$;
drop trigger if exists vencimento_no_log on pts_hml.api_log;
create trigger vencimento_no_log after insert on pts_hml.api_log for each row execute function pts_hml.vencimento_no_log();
revoke all on all functions in schema pts_hml from public, anon, authenticated;
