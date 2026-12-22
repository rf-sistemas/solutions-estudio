-- D4 · S20-6 — volta de d4_motor_publicacao.sql. Tira as funções; a tabela só sai se estiver VAZIA (prova de publicação nunca é apagada).
-- EFEITO: com a guarda nova no ar e sem esta função, o Motor não publica nada (503, falha fechada). Voltar o código para 9835cf8 reabre o
-- S20-6 (publicar só com a sessão aberta) e exige decisão do Renato.
begin;
drop function if exists public.motor_publicacao(text, jsonb);
do $$ declare n bigint; begin
  if to_regclass('public.motor_publicacoes') is null then return; end if;
  execute 'select count(*) from public.motor_publicacoes' into n;
  if n = 0 then drop table public.motor_publicacoes; drop function if exists public.motor_publicacoes_imutavel();
  else raise notice 'motor_publicacoes tem % prova(s): tabela e proteção mantidas', n; end if;
end $$;
commit;
