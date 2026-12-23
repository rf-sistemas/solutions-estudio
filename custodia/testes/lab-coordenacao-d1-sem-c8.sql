-- D1 · SÓ TESTE: coordenação + SQL do D1 com o C-8 neutralizado, para provar o RT-4 no caminho antigo (estados antes do parecer, CJ-21).
\ir ../../coordenacao-d4/sql/d4_coordenacao.sql
\ir ../sql/d1_custodia_estados.sql
create or replace function pts_hml.d1_fato_estado(p_tarefa text, p_para text) returns jsonb language sql stable as $$ select '{}'::jsonb $$;
