-- Volta da v1.2: a comunicação rápida volta a ser só texto (v1.1). Nada mais muda.
begin;
drop function if exists public.joana_integral_imagens(jsonb);
delete from joana_memoria.config where chave in ('imagens_max', 'imagem_bytes_max', 'imagem_detalhe');
commit;
