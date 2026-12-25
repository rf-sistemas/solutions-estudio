-- D4 · volta de d4_canal_varias_tarefas.sql: devolve o texto exato da função anterior.
do $$ declare d text := pg_get_functiondef('estudio_joana._sincronizar(text)'::regprocedure);
  a text := $a$where e.protocolo = pd.protocolo and e.tipo = 'entrega' and e.dados->>'tarefa' = r.tarefa order by$a$; b text := $b$where e.protocolo = pd.protocolo and e.tipo = 'entrega' order by$b$;
begin if position(a in d) > 0 then execute replace(d, a, b); end if; end $$;
