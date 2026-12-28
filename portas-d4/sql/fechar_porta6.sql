-- PORTAS/1 · fecha a PORTA 6: nenhum vínculo novo entre projetos. Os já feitos não mudam.
update pts_hml.config set valor = valor - 'vinculos' where chave = 'd4_portas';
