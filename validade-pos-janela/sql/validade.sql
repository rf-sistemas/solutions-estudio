-- Validade das ordens até 2 h depois da janela (D1, sobre a v29 2229d99). LABORATÓRIO, NÃO APLICADO. Par da Edge v30.1 (gerar-v30.mjs).
-- Ordem vencida não anda: 'recebida', 'sessao_iniciada' e 'execucao' de agente são recusadas depois do vencimento, com "central: ordem vencida …", e nada é gravado.
-- VJ-1 (D3, ORD-20261225-XUFV75BE): esta guarda NÃO julga mais 'conclusao' nem 'impedimento'.
--   conclusao    quem recusa a vencida é a P-1 (96d00c1), que por isso é PRÉ-REQUISITO: sem ela, ligada e com a função conferida, este arquivo não instala.
--   impedimento  tem de entrar depois do vencimento: é o que guarda o commit salvo, libera o agente e acorda a Joana. Não reabre a ordem: as três fases acima seguem recusadas.
-- Fases da própria Central (por = 'central') não mudam. Acionar continua exigindo janela aberta: isso já está no banco (_central_saldo, janela_fechar) e não é tocado aqui.
-- Aditivo: 1 função + 1 gatilho. Não altera pts_central, pts_central_d4 (S20), a P-1, o canal do D3 nem o C-8. Volta: validade_volta.sql, ANTES da volta da P-1.
begin;
do $$ begin
  if to_regprocedure('pts_hml.d1_fase_na_validade()') is not null then raise exception 'PARAR: já instalada'; end if;
  if to_regclass('pts_hml.ordem_atividade') is null or to_regclass('pts_hml.ordens') is null then raise exception 'PARAR: Central ausente'; end if;
  if not exists (select 1 from pg_trigger where tgrelid = 'pts_hml.ordem_atividade'::regclass and tgname = 'guarda_conclusao_p1' and tgenabled = 'O' and tgfoid = to_regprocedure('pts_hml.d1_conclusao_guarda()'))
     or (select md5(prosrc) from pg_proc where oid = to_regprocedure('pts_hml.d1_conclusao_guarda()')) is distinct from '5e40aee5e06e97b4a46db2c298d1acdc' then
    raise exception 'PARAR: falta a P-1 (96d00c1) ligada e conferida; sem ela a conclusão de ordem vencida seria aceita'; end if;
end $$;
create function pts_hml.d1_fase_na_validade() returns trigger language plpgsql security definer set search_path = pts_hml, pg_temp as $$
declare v timestamptz;
begin
  if new.por = 'central' or new.fase not in ('recebida', 'sessao_iniciada', 'execucao') then return new; end if;
  select expira_em into v from ordens where id = new.ordem;
  if v is not null and v <= now() then
    raise exception 'central: ordem vencida às % (validade = fim da janela + 2 h); fase % recusada, nada foi gravado', to_char(v at time zone 'UTC', 'YYYY-MM-DD HH24:MI"Z"'), new.fase using errcode = 'P0001'; end if;
  return new;
end $$;
revoke all on function pts_hml.d1_fase_na_validade() from public, anon, authenticated;
create trigger d1_fase_na_validade before insert on pts_hml.ordem_atividade for each row execute function pts_hml.d1_fase_na_validade();
commit;
