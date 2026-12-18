-- VOLTA do G-2b (pts_hml_janela2_g2b.sql): devolve o _acionamento_imutavel EXATO da janela2 0011b75 (aplicada no HML em 18/12;
-- md5 de pg_get_functiondef no ar antes do G-2b: 3f49c3db0a907388ac9f7d44e507b0a8) e remove o auxiliar _acionamento_desta_transacao.
-- Os gatilhos continuam os mesmos (apontam para a função). Pode rodar com janela aberta: não mexe em contadores nem na janela.
-- Para voltar também a janela2, rode ESTA volta antes de g1eb1t_volta_janela2.sql.
begin;
create or replace function pts_hml._acionamento_imutavel() returns trigger language plpgsql
set search_path = pts_hml, pg_temp as $$
begin
  if pts_hml._fixture_local() then return case when tg_op = 'DELETE' then old else new end; end if;   -- 3c: só teste local
  if tg_op = 'DELETE' then raise exception 'central: acionamento não se apaga (contador das 24 h e da janela)' using errcode = 'P0001'; end if;
  if tg_op = 'TRUNCATE' then raise exception 'central: acionamentos_central não se apaga (TRUNCATE recusado)' using errcode = 'P0001'; end if;
  if new.ordem is distinct from old.ordem or new.agente is distinct from old.agente or new.em is distinct from old.em then
    raise exception 'central: ordem, agente e hora do acionamento não mudam' using errcode = 'P0001'; end if;
  if (to_jsonb(old)->>'estorno') is not null and (to_jsonb(new)->>'estorno') is distinct from (to_jsonb(old)->>'estorno') then
    raise exception 'central: estorno é definitivo' using errcode = 'P0001'; end if;
  if pts_hml._janela_consome(old) and not pts_hml._janela_consome(new)
     and not (old.resultado = 'pendente' or old.concluido_em = now()) then
    raise exception 'central: devolver saldo só com o acionamento pendente ou na mesma transação do resultado' using errcode = 'P0001'; end if;
  return new;
end $$;
revoke all on function pts_hml._acionamento_imutavel() from public, anon, authenticated;
drop function if exists pts_hml._acionamento_desta_transacao(bigint);
commit;
