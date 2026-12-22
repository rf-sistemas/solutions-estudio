-- D4 · Demanda 20 · pacote da 1ª utilização assistida — PASSO 0: só LEITURA (SELECT). Rodar no HML antes de qualquer passo.
-- Nada aqui altera o banco. Guardar a saída junto com a autorização do Renato.
select 'estudio_joana ainda não aplicado' as conferencia, to_regnamespace('estudio_joana') is null as ok;
select 'projeto teste existe (I-2)' as conferencia, exists (select 1 from public.projetos where id = 'teste' and ativo) as ok;
select 'bucket estudio-joana ainda não existe (I-4)' as conferencia, not exists (select 1 from storage.buckets where id = 'estudio-joana') as ok;
select 'bucket estudio-anexos (SOL v4) NÃO será usado' as conferencia, true as ok;
select 'chave da IA no cofre (I-1: Motor hoje ATIVO se true; v4: a chave FICA — decisão da coordenação; a barreira é a guarda)' as conferencia, exists (select 1 from vault.secrets where name = 'anthropic_api_key') as presente;
select 'operadores ativos' as conferencia, count(*) from public.operadores where ativo;
select 'pedidos do Motor nos últimos 7 dias' as conferencia, count(*) from public.pedidos where criado_em > now() - interval '7 days';
