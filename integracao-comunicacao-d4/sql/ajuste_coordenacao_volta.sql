-- VOLTA do ajuste da coordenação (D4): a função fica idêntica à de 3e2fb8c. Nenhum dado muda. Rodar ANTES da volta da coordenação.
begin;
set local lock_timeout = '3s';
do $$
declare d text; de text := $a$      perform pg_advisory_xact_lock(hashtext('estudio_joana.cadeia'));   -- IC-3: a trava por onde toda mensagem passa, tomada na mesma ordem que ela
$a$; para text := $b$      perform pg_advisory_xact_lock(hashtext('estudio_joana.msg:' || f.protocolo));   -- a mesma trava da mensagem que chega
$b$;
begin
  if to_regprocedure('public.pts_d4_coordenacao(text, jsonb)') is null then raise exception 'a coordenação não está instalada: nada a desfazer'; end if;
  d := pg_get_functiondef('public.pts_d4_coordenacao(text, jsonb)'::regprocedure);
  if (length(d) - length(replace(d, de, ''))) / length(de) <> 1 then raise exception 'volta do ajuste: trecho não encontrado exatamente uma vez: nada mudou'; end if;
  execute replace(d, de, para);
end $$;
commit;
