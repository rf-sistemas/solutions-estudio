-- Reversão do registro v5.3 (custódia M-01). Depois: reimplantar a pts-hml v2.5 (stub no commit b8b3fdf).
-- Só faça se a chave ainda NÃO estiver fixada no GitHub (com a chave fixada, a v2.5 aceitaria decisão sem passkey).
drop function if exists public.pts_custodia(text, jsonb);
drop table if exists pts_hml.custodia;
drop table if exists pts_hml.custodia_cadastro;
delete from pts_hml.config where chave = 'ver_custodia';
