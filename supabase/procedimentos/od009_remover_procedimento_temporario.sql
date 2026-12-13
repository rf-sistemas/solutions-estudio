-- OD 009 · remoção do procedimento temporário de credenciais (aplicado em 13/12/2026 00:16 UTC, depois da revogação do token
-- pessoal comprovada com HTTP 401 nos dois projetos e da exclusão do segredo 'sb_pat_od009' do Vault).
drop function if exists pts_hml.od009_configurar_iap();
drop function if exists pts_hml.od009_conferir_pat(text);
drop function if exists pts_hml.od009_apagar_pat();
