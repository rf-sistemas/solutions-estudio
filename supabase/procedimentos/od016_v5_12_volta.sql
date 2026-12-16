-- VOLTA da v5.12 (ORD-20261216-9B25S04M · A1 fila por intervalo). Só homologação. UMA transação: se algo falhar, nada muda.
-- P-3 (nota 145): SEM drop da fila e SEM perda de pendência.
--  * recusa se houver disparo em voo ('disparando'): primeiro o resultado do /fire (ou o ciclo, que fecha em 2 min como sem_retorno);
--  * as linhas 'pendente' viram 'devolvida' (motivo e hora ficam); a ORDEM continua pendente com reacionar = true,
--    proxima_em = liberada_em e aviso_espera = 'intervalo:…' — o estado de espera da própria v5.11, que a dispara pela reacionar_lista
--    quando o intervalo vence (sem nova assinatura). Nada é apagado;
--  * as cascas pts_central / pts_central_v57 voltam ao texto exato da v5.11; _central_resultado volta a ser o da v5.11;
--  * ficam (inertes, para auditoria): a tabela fila_intervalo (com as linhas), a coluna acionamentos_central.estorno, as fases gravadas.
begin;
do $$ begin
  if to_regprocedure('pts_hml._central_resultado_v512(bigint,integer,text)') is not null then
    raise exception 'a v5.14 (T3) está aplicada; volte a v5.14 antes (procedimentos/od016_v5_14_volta.sql)'; end if;
  if exists (select 1 from pts_hml.fila_intervalo where estado = 'disparando') then
    raise exception 'há disparo da fila A1 em voo (disparando); registre o resultado do /fire ou espere o ciclo antes da volta'; end if;
end $$;

-- pendências devolvidas à espera da v5.11 (sem perda)
update pts_hml.ordens o set reacionar = true, proxima_em = q.liberada_em, aviso_espera = 'intervalo:' || q.liberada_em
  from pts_hml.fila_intervalo q where q.ordem_ref = o.id and q.estado = 'pendente' and o.estado = 'pendente';
update pts_hml.fila_intervalo set estado = 'devolvida', motivo = 'volta da v5.12 em ' || to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') ||
  ': a ordem segue na espera da v5.11 (reacionar_lista)' where estado = 'pendente';

-- cascas: texto exato da v5.11
create or replace function public.pts_central(op text, p jsonb) returns jsonb
language plpgsql security definer set search_path = pts_hml, pg_temp as $$
begin
  if op in ('acionar_checar','acionamento_resultado','fase') then return public.pts_central_v511(op, p); end if;
  return public.pts_central_v510(op, p);
end $$;
create or replace function public.pts_central_v57(op text, p jsonb) returns jsonb
language plpgsql security definer set search_path = pts_hml, pg_temp as $$
begin
  if op = 'reacionar_lista' then return public.pts_central_v511(op, p); end if;
  return public.pts_central_v57_base(op, p);
end $$;
revoke all on function public.pts_central(text, jsonb), public.pts_central_v57(text, jsonb) from public, anon, authenticated;
grant execute on function public.pts_central(text, jsonb), public.pts_central_v57(text, jsonb) to service_role;

-- resultado do /fire: o da v5.11 de volta ao nome original
do $$ begin
  if to_regprocedure('pts_hml._central_resultado_v511(bigint,integer,text)') is not null then
    drop function pts_hml._central_resultado(bigint, int, text);
    alter function pts_hml._central_resultado_v511(bigint, int, text) rename to _central_resultado; end if;
end $$;
revoke all on function pts_hml._central_resultado(bigint, int, text) from public, anon, authenticated;

drop function if exists public.pts_central_v512(text, jsonb);
drop trigger if exists ordens_fila_intervalo on pts_hml.ordens;
drop function if exists pts_hml._fila_ordem_saiu();
drop function if exists pts_hml._fila_avaliar(pts_hml.ordens, pts_hml.canais);
drop function if exists pts_hml._fila_consumo(text, timestamptz);
drop function if exists pts_hml._recusa_comprovada(int);
-- a guarda da tabela e a recusa de TRUNCATE (A-03) FICAM (a fila continua imutável depois da volta)
notify pgrst, 'reload schema';
commit;
