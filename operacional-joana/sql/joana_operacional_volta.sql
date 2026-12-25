-- Volta de joana_operacional.sql: tira só a função. Nada mais foi criado ou mudado por ela.
begin;
drop function if exists public.joana_operacional(jsonb);
commit;
