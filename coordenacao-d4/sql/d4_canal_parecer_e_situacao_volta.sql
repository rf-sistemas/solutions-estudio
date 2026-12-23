-- D4 · volta de d4_canal_parecer_e_situacao.sql: devolve o texto exato das duas funções. Rodar antes de d4_canal_varias_tarefas_volta.sql.
begin;
do $$ declare d text := pg_get_functiondef('estudio_joana._sincronizar(text)'::regprocedure); k int;
  b text[] := array[$a$'(?n)^PARECER: (APROVADO|CORRIGIR) ordem=([^ \t]+) commit=([0-9a-f]{40}) parecer=([^ \t@]+@[0-9a-f]{40}/[^ \t]+) sha256=([0-9a-f]{64})[ \t]*$'$a$,
    $a$vin := case when r.para is distinct from 'desenvolvedor-3' and$a$];
  a text[] := array[$b$'^\s*PARECER:\s*(APROVADO|CORRIGIR)\s+ordem=(\S+)\s+commit=([0-9a-f]{40})\s+parecer=([\w.-]+/[\w.-]+@[0-9a-f]{40}/\S+)\s+sha256=([0-9a-f]{64})(?:\s|$)'$b$,
    $b$vin := case when r.para = 'desenvolvedor-3' and estudio_joana._parecer_sem_prova(r.ordem_id) is not null then estudio_joana._parecer_sem_prova(r.ordem_id) when r.para is distinct from 'desenvolvedor-3' and$b$];
begin
  for k in 1..2 loop d := replace(d, a[k], b[k]); end loop;
  execute d;
  if to_regprocedure('estudio_joana._situacao_ultima(text)') is not null then
    execute replace(pg_get_functiondef('estudio_joana._situacao_ultima(text)'::regprocedure), 'FUNCTION estudio_joana._situacao_ultima(', 'FUNCTION estudio_joana._situacao('); end if;
end $$;
drop function if exists estudio_joana._situacao_ultima(text), estudio_joana._parecer_sem_prova(text);
commit;
