-- D4 · liga a delegação de janelas. Só com autorização do Renato. Sem delegação assinada, ligado não abre nada.
update pts_hml.config set valor = valor || '{"ligado": true}' where chave = 'jd_delegacao' returning valor;
