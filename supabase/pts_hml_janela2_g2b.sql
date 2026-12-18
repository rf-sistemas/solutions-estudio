-- G-2b (parecer D3 cfd43ba, D3-D09/D3-D10) · delta sobre pts_hml_janela2_g1eb1t.sql (0011b75, já aplicada no HML em 18/12)
-- Problema (só com v5.11/v5.12+ instaladas; na v5.10 nada consome menos): quem tem UPDATE devolvia saldo em dois passos —
--   D09: 'aceito' → 'pendente' → 'falhou' 400;   D10: concluido_em regravado para now() e depois estorno, na mesma transação.
-- Correção (uma regra para cada caminho, mais a prova de "mesma transação" sem depender da hora):
--   R1 resultado nunca volta a 'pendente';
--   R2 concluido_em, uma vez gravado, não muda;
--   R3 concluido_em só é gravado junto com a saída de 'pendente' (é o que todas as v5.10..v5.15 fazem);
--   R4 reduzir o consumo só com o acionamento ainda pendente OU na MESMA transação que o concluiu: concluido_em = now() E a
--      versão atual da linha escrita por esta transação (xmin em andamento — vale também dentro de bloco EXCEPTION/subtransação).
-- Caminhos legítimos preservados: v5.12 recusa comprovada (_central_resultado_v511 e depois estorno, mesma transação),
-- v5.12/v5.15 'falhou'+estorno num UPDATE só, v5.14 T3, v5.10 acionamento_resultado. Idempotente. Volta: procedimentos/g2b_volta.sql.
begin;

-- prova de "esta transação": a versão visível da linha foi escrita por uma transação ainda em andamento. Só a nossa pode ser
-- (UPDATE nunca alcança versão não confirmada de outra transação: espera por ela). Monta o xid8 com a época atual; se o
-- resultado cair no futuro (linha de outra época) ou o status for desconhecido, responde false (falha fechada).
create or replace function pts_hml._acionamento_desta_transacao(p_id bigint) returns boolean language plpgsql stable security definer
set search_path = pts_hml, pg_temp as $$
declare x xid; cur bigint := pg_current_xact_id()::text::bigint; c bigint;
begin
  select a.xmin into x from pts_hml.acionamentos_central a where a.id = p_id;
  if x is null then return false; end if;
  c := ((cur >> 32) << 32) | x::text::bigint;
  return coalesce(pg_xact_status(c::text::xid8) = 'in progress', false);
exception when others then return false;   -- xid fora do alcance (outra época/futuro): não é desta transação
end $$;
revoke all on function pts_hml._acionamento_desta_transacao(bigint) from public, anon, authenticated;
grant execute on function pts_hml._acionamento_desta_transacao(bigint) to public;   -- só responde sim/não; o gatilho roda com quem escreve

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
  -- G-2b R1
  if old.resultado is distinct from 'pendente' and new.resultado = 'pendente' then
    raise exception 'central: resultado do acionamento não volta a pendente' using errcode = 'P0001'; end if;
  -- G-2b R2
  if old.concluido_em is not null and new.concluido_em is distinct from old.concluido_em then
    raise exception 'central: concluido_em do acionamento não muda depois de gravado' using errcode = 'P0001'; end if;
  -- G-2b R3
  if old.concluido_em is null and new.concluido_em is not null and old.resultado is distinct from 'pendente' then
    raise exception 'central: concluido_em só é gravado ao concluir um acionamento pendente' using errcode = 'P0001'; end if;
  -- G-2b R4 (substitui "old.concluido_em = now()" sozinho, que valia depois de regravar a hora)
  if pts_hml._janela_consome(old) and not pts_hml._janela_consome(new)
     and not (old.resultado = 'pendente'
              or (old.concluido_em = now() and pts_hml._acionamento_desta_transacao(old.id))) then
    raise exception 'central: devolver saldo só com o acionamento pendente ou na mesma transação do resultado' using errcode = 'P0001'; end if;
  return new;
end $$;
-- os gatilhos acionamento_imutavel e acionamento_sem_truncate já apontam para esta função (criados pela janela2); nada a recriar.
revoke all on function pts_hml._acionamento_imutavel() from public, anon, authenticated;
commit;
