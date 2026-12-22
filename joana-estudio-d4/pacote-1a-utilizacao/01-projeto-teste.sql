-- D4 · Demanda 20 · PASSO 1 (I-2) — OPCIONAL, decisão do Renato (alteração real). Só se o passo 0 mostrar que 'teste' não existe.
-- Projeto INTERNO de teste. Não usar 'sol' nem projeto de cliente na 1ª vez. Volta: delete from public.projetos where id = 'teste';
--   (só se nada tiver sido criado nele; se houver pedidos, arquivar: update public.projetos set ativo = false where id = 'teste';)
insert into public.projetos (id, sigla, nome, codigo, repo, ativo)
values ('teste', 'TST', 'Projeto interno de teste do canal Joana', 'TST', 'rf-sistemas/solutions-tests', true)
on conflict (id) do nothing;
