-- Validade das ordens até 2 h depois da janela (D1, sobre a v29 2229d99). LABORATÓRIO, NÃO APLICADO. Par da Edge v30 (gerar-v30.mjs).
-- Hoje a Central aceita fase de agente (recebida, sessão, execução, impedimento, conclusão) mesmo com a ordem VENCIDA: nada confere expira_em na fase.
-- Com a validade passando do fim da janela, a fase passa a respeitar a validade: até o vencimento vale (inclusive com a janela já fechada);
-- depois dele, recusa com "central: ordem vencida …" e nada é gravado. Fases da própria Central (por = 'central') não mudam.
-- Acionar continua exigindo janela aberta: isso já está no banco (_central_saldo, janela_fechar desliga o canal) e não é tocado aqui.
-- Aditivo: 1 função + 1 gatilho. Não altera pts_central, pts_central_d4 (S20), guardas, canal do D3, C-8 nem a v29. Volta: validade_volta.sql.
begin;
do $$ begin
  if to_regprocedure('pts_hml.d1_fase_na_validade()') is not null then raise exception 'PARAR: já instalada'; end if;
  if to_regclass('pts_hml.ordem_atividade') is null or to_regclass('pts_hml.ordens') is null then raise exception 'PARAR: Central ausente'; end if;
end $$;
create function pts_hml.d1_fase_na_validade() returns trigger language plpgsql security definer set search_path = pts_hml, pg_temp as $$
declare v timestamptz;
begin
  if new.por = 'central' or new.fase not in ('recebida', 'sessao_iniciada', 'execucao', 'conclusao', 'impedimento') then return new; end if;
  select expira_em into v from ordens where id = new.ordem;
  if v is not null and v <= now() then
    raise exception 'central: ordem vencida às % (validade = fim da janela + 2 h); fase % recusada, nada foi gravado', to_char(v at time zone 'UTC', 'YYYY-MM-DD HH24:MI"Z"'), new.fase using errcode = 'P0001'; end if;
  return new;
end $$;
revoke all on function pts_hml.d1_fase_na_validade() from public, anon, authenticated;
create trigger d1_fase_na_validade before insert on pts_hml.ordem_atividade for each row execute function pts_hml.d1_fase_na_validade();
commit;
