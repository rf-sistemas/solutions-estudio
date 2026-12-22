-- D4 · Demanda 20 · VOLTA do banco (ordem inversa; ver ROTEIRO §3). Antes: exportar a cadeia, se quiser guardar a trilha:
--   copy (select * from estudio_joana.eventos order by seq) to stdout with csv header;
-- 1. o canal (schema estudio_joana + função) — o arquivo oficial da volta:
\ir ../sql/d4_joana_estudio_volta.sql
-- 2. as linhas em public.demandas / demanda_eventos de origem 'estudio' FICAM (B-4, por desenho). Para apagar, ver o fim do arquivo acima.
-- 3. bucket: ver 03-bucket-privado.sql (só vazio). 4. projeto 'teste': ver 01-projeto-teste.sql.
