# Trava por tarefa: D1 e D2 nunca na mesma tarefa ao mesmo tempo

Pacote do D6, pronto para revisão. **Nada foi aplicado.** A instalação é um passo de banco: revisão do D3, ordem do Renato e só então o D1 aplica.

## O que muda
- `sql/instalar.sql` acrescenta uma função e dois gatilhos em `pts_hml.ordens`. Não altera função existente, ordem gravada, correção da fila, janela, limites nem a rotina do D8.
- Se o D1 (`dev1-claude`) está com uma tarefa em ordem `executar`, a emissão de outra ordem `executar` da mesma tarefa para o D2 (`desenvolvedor-2`) é recusada, e vice-versa. Resposta: `NÃO EMITIR: TAREFA OCUPADA (tarefa) pela ordem …` (erro 422 da Central).
- Reabrir uma ordem parada, ou a sessão antiga dela voltar, também é recusado enquanto o outro trabalha (`NÃO REATIVAR …`).

| Situação da ordem | Segura a tarefa? |
|---|---|
| pendente ou acionada, dentro da validade | sim |
| recebida ou em execução, mesmo vencida (a sessão pode estar viva) | sim |
| pendente ou acionada vencida, impedida, concluída, cancelada, recusada | não |

Continua permitido: duas ordens do mesmo desenvolvedor na tarefa, `informar`, `revisar` e `auditar`, e qualquer ordem do D3.

## Instalar (no banco de homologação)
1. `psql "$BANCO" -v ON_ERROR_STOP=1 -f sql/conferir.sql`: itens 1 e 2 "NAO", item 3 "sim".
2. `psql "$BANCO" -v ON_ERROR_STOP=1 -f sql/instalar.sql`
3. Repetir o passo 1: os três itens "sim".

Os arquivos também servem no editor SQL do Supabase, um por vez e inteiros. É uma transação só: se algo impedir (já instalada, D1 e D2 já na mesma tarefa, tabela ocupada por mais de 5 s), para com `PARAR: …` ou erro de tempo e nada fica gravado.

## Reverter
`psql "$BANCO" -v ON_ERROR_STOP=1 -f sql/reverter.sql`. Retira só o que foi instalado, sem mexer em ordens. A Central volta a aceitar a mesma tarefa para os dois. Pode ser feito a qualquer momento e reinstalado depois.

A trava é independente da correção da fila: pode entrar antes ou depois dela.

## Diferenças para a versão testada na simulação de capacidade
1. Vale só entre D1 e D2. A do laboratório recusava qualquer segunda ordem, até do mesmo desenvolvedor.
2. Ordem vencida com sessão aberta continua segurando.
3. Cobre a reabertura, que a do laboratório não cobria.

## Condição C-1 do D3 (parecer 1447642), incorporada
O SQL corrigido pelo D3 entrou sem mudança: são duas linhas da função, e `conferir.sql` traz o novo hash `dd95105581a270c09bfb800ce1d5c428` (antes `60793333529fec9dfa0ba50b2eb587fa`). `reverter.sql` não mudou.
- **R-1, impasse no banco:** a emissão agora segura primeiro a linha da tarefa e só depois a trava, na mesma ordem usada pela conclusão.
- **R-2, virada da validade:** receber ou prorrogar uma ordem da fila agora passa pela trava. Antes, um recebimento aberto antes do vencimento e gravado depois podia deixar D1 e D2 juntos.

## Limites
- Sessão que cai já recebida segura a tarefa até ser encerrada. No D1 a Central faz isso sozinha depois do vencimento; no D2 não há essa liberação automática, então é preciso cancelar a ordem.
- A trava olha o código da tarefa. O mesmo trabalho cadastrado em duas tarefas não é percebido.
- Um terceiro desenvolvedor em paralelo precisa ser acrescentado à lista.

## Testes
`testes/rodar.sh` monta um PostgreSQL 16 descartável com a Central fictícia e roda os três arquivos SQL. Resultado em `evidencias/`: 18 de 18 casos (3 novos para a C-1), e 5 defeitos plantados, todos acusados; dois deles são a retirada de cada linha da C-1 (os "FALHOU" em `defeito-*.txt` são o esperado). As 14 sondas do D3 também foram repetidas contra esta versão: 14 de 14, e a carga misturada de 25 s passou duas vezes, sem impasse (PostgreSQL 16; no 17 quem rodou foi o D3, com a mesma função). O laboratório não tem o gatilho `joana_retorno_unica`, que existe no HML; a convivência com ele foi conferida por leitura do código (roda depois da trava, e as travas dele só são tomadas ali, sem cruzamento).
