-- Volta da v1.8 (memória de longo prazo): retira a porta de busca e o índice. As FONTES (memória, regras, demandas,
-- conversas, documentos, propostas, tarefas) não são tocadas: o índice só apontava para elas. Nada gravado se perde.
begin;
drop function if exists public.joana_memoria_busca(text, jsonb);
drop function if exists joana_memoria.indexar(boolean);
drop function if exists joana_memoria._coletar(jsonb);
drop function if exists joana_memoria._trecho(text, text, text[], int);
drop table if exists joana_memoria.indice;
drop function if exists joana_memoria._norm(text);
delete from joana_memoria.config where chave = 'indice_marca';
commit;
