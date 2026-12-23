-- PROPOSTA AO D1 (dono de public.pts_hml_joana) — NÃO APLICADA. Aceita D4 a D8 como executor de tarefa; nada mais muda.
-- Sem isto, a coordenação só consegue criar tarefa para D1 e D2: para D4–D8 o PTS recusa e a proposta espera, sem efeito parcial.
do $$ declare d text := pg_get_functiondef('public.pts_hml_joana(text,jsonb)'::regprocedure);
  a text := $a$exec_ok text[] := array['motor-solutions','ia-propria','desenvolvedor-2','dev1-claude'];$a$;
  b text := $b$exec_ok text[] := array['motor-solutions','ia-propria','desenvolvedor-2','dev1-claude','desenvolvedor-4','desenvolvedor-5','desenvolvedor-6','desenvolvedor-7','desenvolvedor-8'];$b$;
begin
  if position(b in d) > 0 then return; end if;
  if position(a in d) = 0 then raise exception 'NÃO APLICADO: pts_hml_joana não é a versão esperada'; end if;
  execute replace(d, a, b);
end $$;
