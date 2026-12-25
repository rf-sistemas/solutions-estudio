-- Volta de joana_operacional.sql: tira a função e as três auxiliares. Nada mais foi criado ou mudado por ela.
begin;
drop function if exists public.joana_operacional(jsonb);
drop function if exists pts_hml._joana_nome(text), pts_hml._joana_limpar(text, int), pts_hml._joana_xid(xid, bigint);
commit;
