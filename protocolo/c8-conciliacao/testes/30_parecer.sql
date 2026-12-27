-- Com a leitura de entrega e parecer do D4 presente (d4_conteudo_central, extraída sem mudança do 4b4bd02): o conciliador continua parando em executada,
-- e a regra única distingue parecer aprovado, antigo e de reprovação no campo "proximo".
\set ON_ERROR_STOP 1
\pset format unaligned
\pset tuples_only on
insert into pts_hml.config values ('c8_estados_central', 'true');
call lab.caso('PARAPR', 'a'); call lab.outra('PARAPR', 'B', 'auditar', 'desenvolvedor-3', 'd3-hml', lab.parecer('PARAPR', 'B', 'APROVADO', 'a'));
call lab.caso('PARANT', 'a'); call lab.outra('PARANT', 'B', 'auditar', 'desenvolvedor-3', 'd3-hml', lab.parecer('PARANT', 'B', 'APROVADO', 'a')); call lab.feita('PARANT', 'C', 'b');
call lab.caso('PARDIV', 'a'); call lab.outra('PARDIV', 'B', 'auditar', 'desenvolvedor-3', 'd3-hml', lab.parecer('PARDIV', 'B', 'APROVADO', 'c'));
call lab.caso('PARCOR', 'a'); call lab.outra('PARCOR', 'B', 'auditar', 'desenvolvedor-3', 'd3-hml', lab.parecer('PARCOR', 'B', 'CORRIGIR', 'a'));
select lab.autoriza() \g /dev/null
create temp table r as select c, lab.gr(c) g from unnest(array['PILOTO', 'PARAPR', 'PARANT', 'PARDIV', 'PARCOR']) c;
select lab.ok('Q0' || row_number() over (order by i), nome, r.g->>'status' = '201' and lab.est(c) ~ '^executada' and (r.g#>>'{proximo,regra}') ~ re and lab.tipos(c) !~ 'em_teste|aguardando|teste|evidencia')
  from r join (values (1, 'PILOTO', 'não está vinculado', 'CONFORME de outro escopo: não vale como parecer'), (2, 'PARAPR', '"fato".*"parecer"', 'APROVADO do mesmo commit: é informado, não gravado'),
    (3, 'PARANT', 'outra versão', 'parecer antigo, de antes da última entrega'), (4, 'PARDIV', 'outra versão', 'parecer de commit divergente'), (5, 'PARCOR', 'pede correção', 'parecer que pede correção')) v(i, k, re, nome) on v.k = r.c;
