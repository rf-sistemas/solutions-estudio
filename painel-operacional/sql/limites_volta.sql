-- Volta de limites.sql: tira só o que ele criou. Antes, a Edge tem de voltar (180bdae ou v2.13); sem a função a rota responde 501 e o painel usa as leituras de hoje.
begin;
drop function if exists public.painel_operacional(jsonb);
drop function if exists pts_hml._central_limites(), pts_hml._limite_int(text, int, int), pts_hml._limite_corpo(text), pts_hml._limite_no_corpo(text, text), pts_hml._limite_agenda(text);
delete from pts_hml.config where chave = 'central_limites';
commit;
