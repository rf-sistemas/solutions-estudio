-- D8 · laboratório do canal da Joana: o banco que vai para a PRÉVIA NAVEGÁVEL (PGlite no navegador) leva só dados fictícios.
-- Roda numa CÓPIA descartável (d8previa) depois da semente. Tira do arquivo o que veio das fixtures do repositório e não é fictício
-- ou não é necessário: endereço do projeto Supabase, e-mail de operador, projeto real, rotinas agendadas e segredos de teste.
delete from cron.job;
update pts_hml.agentes set endpoint = null where endpoint ~ 'supabase\.co';
update public.operadores set email = 'operador@laboratorio.invalid', nome = 'Operador (fictício)';
delete from public.projetos where id = 'mr';
update vault.secrets set secret = encode(extensions.gen_random_bytes(32), 'hex');
update pts_hml.emissores set token_sha256 = encode(extensions.digest(extensions.gen_random_bytes(32), 'sha256'), 'hex') where token_sha256 is not null;
update pts_hml.config set valor = '"https://exemplo.invalid/functions/v1/pts-hml"' where chave = 'motor_base_pts';
update pts_hml.config set valor = '{"renato.couto": "operador@laboratorio.invalid"}' where chave = 'humanos_email';
