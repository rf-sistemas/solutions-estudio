-- Volta: tira a função. A página volta a usar o conta.js anterior (logout scope=others) junto com a volta do site.
drop function if exists public.sol_encerrar_outras_sessoes(jsonb);
