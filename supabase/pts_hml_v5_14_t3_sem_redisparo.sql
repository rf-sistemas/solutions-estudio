-- PTS registro v5.14 — PROPOSTA T3 (OD 016 · ORD-20261216-RYEKW9NL, notas 151/152). SÓ HOMOLOGAÇÃO, SÓ PG16 LOCAL.
-- NÃO faz parte do pacote A4 por padrão: é a solução proposta para a DECISÃO D3/Renato sobre o redisparo da v5.11 depois de retorno
-- incerto (T3). Aplicar só com essa decisão e com autorização própria (P-5). Migração isolada sobre a v5.12 (com A-01).
-- NÃO liga canal, NÃO concede permissão, NÃO mexe em segredo, janela ou função de borda.
--
-- Problema (T3, notas 108/118/150/151): fora da fila A1, a v5.11 trata QUALQUER falha do /fire (status 0, 408, 500, 502, 504…) como
-- "não chegou" e agenda nova tentativa (até 3, com espera exponencial). Se o /fire tinha chegado, a nova tentativa abre uma SEGUNDA
-- sessão do agente para a mesma ordem. Com a v5.12, essas tentativas ao menos contam no teto (A-02); mas a duplicidade continua possível.
--
-- Proposta (sem redisparo automático em retorno incerto; nada mais muda):
--  * 2xx, ou sessão do agente já chegou, ou ordem já fora de 'acionada' → a v5.11 de sempre (aceito / registra sem nova tentativa);
--  * RECUSA COMPROVADA (pts_hml._recusa_comprovada: 4xx exceto 408, 503, 529) → a v5.11 de sempre: nova tentativa limitada é SEGURA,
--    porque o canal disse que não aceitou (e a recusa não consome teto);
--  * SEM RETORNO ou RETORNO AMBÍGUO (0, 408, 500, 502, 504, outros) → NÃO redispara: o acionamento fica 'falhou' com o status
--    (consome teto), a fase acionamento_falhou e o IMPEDIMENTO 'sem_retorno' são gravados na mesma transação, a trava é solta pelo
--    gatilho de sempre e o Renato recebe alerta para conferir se a sessão abriu. Retomar = nova ordem assinada (regra de sempre).
--  * A fila A1 (v5.12) não muda: ela já faz exatamente isso para os disparos dela.
-- Volta: supabase/procedimentos/od016_v5_14_volta.sql (devolve o _central_resultado da v5.12; nada é apagado).

begin;

do $$ begin
  if to_regprocedure('public.pts_central_v512(text,jsonb)') is null or to_regprocedure('pts_hml._recusa_comprovada(integer)') is null then
    raise exception 'v5.14 exige a v5.12 com a correção A-01 (pts_central_v512 e pts_hml._recusa_comprovada)'; end if;
  if to_regprocedure('pts_hml._central_resultado_v512(bigint,integer,text)') is null then
    alter function pts_hml._central_resultado(bigint, int, text) rename to _central_resultado_v512; end if;
end $$;

create or replace function pts_hml._central_resultado(p_acionamento bigint, p_status int, p_resposta text) returns jsonb
language plpgsql security definer set search_path = pts_hml, pg_temp as $$
declare a pts_hml.acionamentos_central; o pts_hml.ordens; r jsonb; rot text;
begin
  -- disparo da fila A1: a v5.12 já decide (A-01, R-02)
  if exists (select 1 from pts_hml.fila_intervalo where acionamento = p_acionamento and estado = 'disparando') then
    return pts_hml._central_resultado_v512(p_acionamento, p_status, p_resposta); end if;
  -- aceito ou recusa comprovada: caminho de sempre (a nova tentativa depois de recusa comprovada é segura)
  if p_status between 200 and 299 or pts_hml._recusa_comprovada(p_status) then
    return pts_hml._central_resultado_v512(p_acionamento, p_status, p_resposta); end if;
  select * into a from pts_hml.acionamentos_central where id = p_acionamento and resultado = 'pendente' for update;
  if a.id is null then return pts_hml._central_resultado_v512(p_acionamento, p_status, p_resposta); end if;   -- 409 de sempre
  select * into o from pts_hml.ordens where id = a.ordem for update;
  if o.estado <> 'acionada' or exists (select 1 from pts_hml.ordem_atividade x where x.ordem = o.id and x.por <> 'central'
       and x.fase in ('recebida','sessao_iniciada','execucao','conclusao','impedimento','trava') and x.em >= a.em) then
    return pts_hml._central_resultado_v512(p_acionamento, p_status, p_resposta); end if;   -- a sessão chegou ou a ordem já andou
  -- T3: retorno incerto → sem redisparo
  rot := case when coalesce(p_status, 0) = 0 then 'sem retorno' else 'retorno ambíguo ' || p_status end;
  update pts_hml.acionamentos_central set status_http = nullif(p_status, 0), resultado = 'falhou', concluido_em = now(),
    resposta = left(rot || ' do canal (T3, sem nova tentativa): ' || coalesce(p_resposta, ''), 300) where id = p_acionamento;
  perform pts_hml._fase(o.id, o.para, 'acionamento_falhou', 'canal: ' || rot || ' — o /fire pode ter chegado; SEM nova tentativa automática (T3)', null, 'central');
  r := pts_hml._central_impedir(o, 'sem_retorno', 'acionamento ' || p_acionamento || ' com ' || rot ||
    ' do canal; não redisparado porque pode ter chegado (T3); o teto continua consumido; decisão do Renato');
  insert into pts_hml.alertas (chave, tipo, agente, ordem, detalhe) values ('t3_sem_retorno:' || p_acionamento, 'ordem_impedida', o.para, o.id,
    'T3: ordem ' || o.ordem_id || ' com ' || rot || ' do canal; NÃO redisparada (pode ter chegado). Conferir a sessão do agente.')
    on conflict (chave) do nothing;
  return r || jsonb_build_object('status', 200, 'aceito', false, 't3', 'sem_retorno', 'estorno', false, 'status_http', nullif(p_status, 0));
end $$;

revoke all on function pts_hml._central_resultado(bigint, int, text), pts_hml._central_resultado_v512(bigint, int, text) from public, anon, authenticated;
commit;
