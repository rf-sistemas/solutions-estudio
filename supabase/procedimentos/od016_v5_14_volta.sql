-- VOLTA da v5.14 (proposta T3, ORD-20261216-RYEKW9NL). Só homologação. UMA transação. Nada é apagado: os acionamentos, fases,
-- impedimentos e alertas gravados ficam. Só o _central_resultado volta a ser o da v5.12 (e com ele a nova tentativa da v5.11 fora da fila).
-- Ordem de volta com tudo aplicado: função (deixa de chamar fila_*) → v5.14 → v5.13 → v5.12.
begin;
do $$ begin
  if to_regprocedure('pts_hml._central_resultado_v512(bigint,integer,text)') is not null then
    drop function pts_hml._central_resultado(bigint, int, text);
    alter function pts_hml._central_resultado_v512(bigint, int, text) rename to _central_resultado; end if;
end $$;
revoke all on function pts_hml._central_resultado(bigint, int, text) from public, anon, authenticated;
commit;
