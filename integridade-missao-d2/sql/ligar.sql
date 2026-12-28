-- só o Renato liga, depois do parecer do D3 e com a função já encaixada
update joana_memoria.config set valor = 'true', por = 'renato' where chave = 'missao_integridade' returning chave, valor;
