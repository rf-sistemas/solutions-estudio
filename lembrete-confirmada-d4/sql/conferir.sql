-- SÓ LEITURA. Depois do passo 20 (CN-2): "t". Gerado por testes/rodar.sh. Com o passo 20, a linha prova_eventos_canal de integracao-comunicacao-d4/sql/conferir_conjunto.sql
-- passa a dar "f": é a única que pode, e quem vale para ela é esta conferência.
select 'prova_eventos_canal(text,jsonb) com o CN-2' as funcao, coalesce((select md5(prosrc) = '78b23dcf74206d5d8265774c098d1258' from pg_proc where oid = to_regprocedure('public.prova_eventos_canal(text,jsonb)')), false) as ok;
