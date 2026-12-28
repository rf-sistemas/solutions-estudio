-- PORTAS/1 · fecha a PORTA 3: nenhuma tarefa nova com o D3 como executor. As já criadas não mudam.
update pts_hml.config set valor = valor - 'executores' where chave = 'd4_portas';
