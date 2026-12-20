-- D4 · Demanda 20 · PASSO 3 (I-4) — bucket PRIVADO e EXCLUSIVO do canal Joana (não reaproveitar estudio-anexos da SOL v4).
-- Sem política nenhuma em storage.objects para este bucket: só a chave de serviço (rota do Estúdio e MCP) lê e grava.
-- Caminho dos arquivos (B-1): estudio-joana/<projeto>/<id do login do solicitante>/<sha256>.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('estudio-joana', 'estudio-joana', false, 26214400,
        array['image/png','image/jpeg','image/webp','image/gif','application/pdf','text/plain','audio/webm','audio/ogg','audio/mp4','audio/mpeg','audio/wav'])
on conflict (id) do nothing;
-- conferir: público = false e nenhuma política citando o bucket
select id, public, file_size_limit from storage.buckets where id = 'estudio-joana';
select count(*) as politicas_do_bucket from pg_policies where schemaname = 'storage' and (qual like '%estudio-joana%' or with_check like '%estudio-joana%');
-- Volta (só com o bucket vazio, depois de exportar o que deva ficar):
--   delete from storage.buckets where id = 'estudio-joana';
