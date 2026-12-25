-- Volta de pts_hml_joana_d4_d8.sql (F-3 do parecer D3 0f007b9): o PTS deixa de aceitar D4 a D8 como executor em tarefa NOVA. Tarefas já criadas ficam.
-- Repetida ou sem o que desfazer, não muda nada.
do $$ declare d text := pg_get_functiondef('public.pts_hml_joana(text,jsonb)'::regprocedure);
  a text := $a$exec_ok text[] := array['motor-solutions','ia-propria','desenvolvedor-2','dev1-claude'];$a$;
  b text := $b$exec_ok text[] := array['motor-solutions','ia-propria','desenvolvedor-2','dev1-claude','desenvolvedor-4','desenvolvedor-5','desenvolvedor-6','desenvolvedor-7','desenvolvedor-8'];$b$;
begin
  if position(a in d) > 0 then return; end if;
  if position(b in d) = 0 then raise exception 'NÃO DESFEITO: pts_hml_joana não é a versão esperada'; end if;
  execute replace(d, b, a);
end $$;
