# Qual versão da fila fica (28/12/2026)

**Fica a mudança na função `pts_hml.d4_fila_classificada`, que já está no HML. Não aplicar nem `fila-rapida.proposta.sql` (D6) nem `fila_200.sql` (D8).**

A migração `hml_d4_classificador_ultimas_concluidas_sem_timeout` (27/12) fez no HML a mesma troca proposta pelo D6: calcula uma vez a última concluída de cada chave. Função atual, md5 do corpo com espaços normalizados: `d81242df8fecd23f3f2de915d3a8ef3e`. No HML, com 303 ordens, a leitura levou 33 ms (só leitura).

Tempo da fila no laboratório, em ms (PostgreSQL 16, dados fictícios, mediana de 5):

| Ordens | Antiga | Antiga + índice D8 | Proposta D6 | Atual do HML | Atual + índice D8 |
|---|---|---|---|---|---|
| 303 | 602 | 24 | 16 | 15 | 16 |
| 700 | 2969 | 54 | 35 | 36 | 34 |
| 1400 | não medida | 107 | 69 | 78 | 88 |
| 6000 | não medida | 504 | 298 | 329 | 307 |
| 20000 | não medida | 2306 | 1271 | 1365 | 1761 |

As versões medidas deram a mesma resposta em todos os tamanhos.

- **Índice do D8:** corrige a função antiga, mas não traz ganho consistente sobre a atual. Seria mais uma estrutura para manter a cada gravação, presa ao resultado de `d4_finalidade`.
- **Proposta do D6:** já cumprida. Se alguém a rodar hoje, ela para com `PARAR: a função não é a esperada` e não muda nada.
- **Cuidado:** reaplicar um SQL antigo que recrie a função traz a lentidão de volta. A fonte do D4 precisa conter a versão do HML.
