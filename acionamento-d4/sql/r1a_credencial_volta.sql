-- D4 · R1-A · volta só da conferência da credencial: a regra passa a responder "vale" e tudo se comporta como na ffbd1d7.
-- Não apaga nem muda ordem, demanda, assinatura, emissor ou aviso. Para ligar de novo: reaplicar d4_acionamento.sql.
-- Para tirar o acionamento e a coordenação inteiros, a volta é a de coordenacao-d4/ORDEM-HML.txt.
begin;
do $$ begin if to_regprocedure('pts_hml.d4_ac_credencial(text)') is null then raise exception 'R1-A não está instalado: nada a desfazer'; end if; end $$;
create or replace function pts_hml.d4_ac_credencial(p_agente text) returns text language sql stable security definer set search_path = pts_hml, pg_temp as $$ select null::text $$;
commit;
