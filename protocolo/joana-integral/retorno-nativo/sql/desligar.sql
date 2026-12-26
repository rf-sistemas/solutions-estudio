-- Para o ciclo na hora: nada entra, nada é emitido nem acionado. Ordem já na Central segue as regras dela. O que ficou na fila não volta sozinho ao religar.
update joana_memoria.config set valor = 'false', por = 'desligar', em = clock_timestamp() where chave = 'retorno_nativo';
