-- Volta do vínculo da r9.1: encaminhar_login vazio de novo (o encaminhamento volta a ser recusado com 409 login_joana). login_mcp não é tocado.
update joana_memoria.config set valor = 'null'::jsonb, por = 'vinculo-r9.1-volta', em = clock_timestamp() where chave = 'encaminhar_login' and por = 'vinculo-r9.1';
