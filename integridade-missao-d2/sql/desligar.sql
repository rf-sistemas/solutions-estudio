-- desliga na hora. Vetos já gravados continuam valendo; etapa já adotada continua acompanhada; nada novo é adotado nem parado por aqui
update joana_memoria.config set valor = 'false', por = 'renato' where chave = 'missao_integridade' returning chave, valor;
