-- D4 · S20-1 (parecer D3 98d7424) — PROPOSTA, NÃO APLICADA. Depende de d4_central_seguro.sql (pts_hml.d4_repos_do_projeto).
-- A entrega de uma tarefa só é aceita em repositório do PROJETO da tarefa. O passo (proximo-passo.mjs) já leva a divergência à decisão;
-- estes gatilhos fecham o mesmo ponto no banco, para qualquer rota (agente, MCP, acionamento D4–D8, canal da Joana, RPC direta):
--   d4_projeto_entrega   conclusão de ordem "executar" com linha ENTREGA de repositório de outro projeto = recusada; a ordem continua
--                        aberta e o agente pode concluir de novo com a linha certa;
--   d4_projeto_auditar   ordem com "AUDITAR ENTREGA: repo=…" de outro projeto = não entra na Central.
-- Lê TODAS as linhas ENTREGA do texto, sem diferenciar maiúsculas. Conclusão sem linha ENTREGA não é julgada aqui (o passo já a barra).
-- Recusa = exceção P0001 (a Edge responde 422 com o motivo). Aditivo: 2 funções + 2 gatilhos. Volta: sql/d4_projeto_repositorio_volta.sql.
begin;
create or replace function pts_hml.d4_repo_incompativel(p_tarefa text, p_texto text) returns text
language plpgsql stable security definer set search_path = pts_hml, pg_temp as $$
declare pj text; aceitos text[]; ruim text;
begin
  select projeto into pj from pts_hml.tarefas where id = p_tarefa;
  aceitos := pts_hml.d4_repos_do_projeto(pj);
  select m[1] into ruim from regexp_matches(coalesce(p_texto, ''), 'ENTREGA[^=]{0,200}repo[[:space:]]*=[[:space:]]*([^[:space:]]+)', 'gi') m where not (m[1] = any(aceitos)) limit 1;
  if ruim is null then return null; end if;
  return 'repositório ' || left(ruim, 80) || ' não é do projeto ' || coalesce(pj, '?') || ' (aceito: ' || coalesce(nullif(array_to_string(aceitos, ', '), ''), 'nenhum') || ')';
end $$;
create or replace function pts_hml.d4_projeto_guarda() returns trigger language plpgsql security definer set search_path = pts_hml, pg_temp as $$
declare m text; o pts_hml.ordens;
begin
  if to_regprocedure('pts_hml.d4_repos_do_projeto(text)') is null then return new; end if;   -- volta parcial: não derruba a Central
  if tg_table_name = 'ordens' then
    if new.tipo = 'controle' or new.texto !~* 'AUDITAR[[:space:]]+ENTREGA' then return new; end if;
    m := pts_hml.d4_repo_incompativel(new.tarefa, new.texto);
    if m is not null then raise exception 'NÃO EMITIR (S20-1): auditoria de entrega fora do projeto: %', m using errcode = 'P0001'; end if;
  elsif new.fase = 'conclusao' then
    select * into o from pts_hml.ordens where id = new.ordem;
    if o.tipo is distinct from 'executar' then return new; end if;
    m := pts_hml.d4_repo_incompativel(o.tarefa, new.detalhe);
    if m is not null then raise exception 'ENTREGA RECUSADA (S20-1): %', m using errcode = 'P0001'; end if;
  end if;
  return new;
end $$;
revoke all on function pts_hml.d4_repo_incompativel(text, text), pts_hml.d4_projeto_guarda() from public, anon, authenticated;
drop trigger if exists d4_projeto_auditar on pts_hml.ordens;
create trigger d4_projeto_auditar before insert on pts_hml.ordens for each row execute function pts_hml.d4_projeto_guarda();
drop trigger if exists d4_projeto_entrega on pts_hml.ordem_atividade;
create trigger d4_projeto_entrega before insert on pts_hml.ordem_atividade for each row execute function pts_hml.d4_projeto_guarda();
commit;
