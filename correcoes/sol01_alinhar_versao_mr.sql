-- SOL-01 (CRÍTICO) · alinha a versão do MR no cadastro do Estúdio com a versão real publicada.
-- PREPARADO em 12/12/2026 — NÃO APLICADO. Aplicar só com OK do Renato.
-- Antes: conferir a versão real (meta rf-versao do index.html no main de rf-sistemas/contas-por-empresa). Em 12/12, 13h58: v494.
-- Efeito: só 1 linha da tabela projetos do banco solutions-estudio. Não toca o MR.
begin;
update public.projetos set versao = 494 where id = 'mr' and versao = 473;   -- a condição impede aplicar em cima de outro valor
select id, codigo, versao from public.projetos where id = 'mr';            -- esperado: 494
commit;
-- REVERSÃO: update public.projetos set versao = 473 where id = 'mr' and versao = 494;
