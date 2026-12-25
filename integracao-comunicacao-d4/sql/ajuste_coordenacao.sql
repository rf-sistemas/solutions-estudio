-- AJUSTE DA COORDENAÇÃO NO CONJUNTO (D4, 25/12/2026) — LABORATÓRIO, NÃO APLICADO NO HML.
--   IC-3  o Renato escrevia no mesmo instante em que a coordenação publicava um aviso: os dois pegavam as mesmas duas travas em ordem contrária, o
--         banco derrubava um deles e a tela podia receber 503 ("tente de novo"). O aviso passa a usar só a trava por onde toda mensagem já passa.
-- Troca uma linha de pts_d4_coordenacao (D4, 3e2fb8c). Nada do D1 muda. Aplicar DEPOIS de d4_coordenacao.sql; reaplicar aquele arquivo desfaz este.
-- Volta: ajuste_coordenacao_volta.sql.
begin;
set local lock_timeout = '3s';
do $$
declare d text; de text := $a$      perform pg_advisory_xact_lock(hashtext('estudio_joana.msg:' || f.protocolo));   -- a mesma trava da mensagem que chega
$a$; para text := $b$      perform pg_advisory_xact_lock(hashtext('estudio_joana.cadeia'));   -- IC-3: a trava por onde toda mensagem passa, tomada na mesma ordem que ela
$b$;
begin
  if to_regprocedure('public.pts_d4_coordenacao(text, jsonb)') is null then raise exception 'falta a coordenação (d4_coordenacao.sql)'; end if;
  d := pg_get_functiondef('public.pts_d4_coordenacao(text, jsonb)'::regprocedure);
  if (length(d) - length(replace(d, de, ''))) / length(de) <> 1 then raise exception 'ajuste da coordenação: trecho não encontrado exatamente uma vez (já instalado, ou outra versão): nada mudou'; end if;
  execute replace(d, de, para);
end $$;
commit;
