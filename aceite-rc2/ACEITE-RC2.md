# D4 · Parecer sobre a Joana RC2 (`a05bed8`), parte do D4

**ACEITE COM DUAS RESSALVAS.** Nenhuma impede a homologação da RC2. As duas têm correção pronta em `proposta-r1-r2.patch`, para o D1 decidir. Não alterei nenhum arquivo dele.

Conferido: os 4 arquivos do D4 que a RC2 mudou (58 linhas a mais, 15 a menos): adaptador, cliente, rota e SQL de `joana-estudio-d4`.

## Propostas

| Item | O que a RC2 faz | Parecer |
|---|---|---|
| C-8 | `nova_conversa`: "+ Nova" abre conversa nova mesmo com texto igual; anexo diferente também é outro pedido; servidor antigo é tratado com recuo automático | ACEITO |
| C-9 | a resposta da Joana integral fica registrada como `rotina:joana-integral`; a da Joana pelo MCP continua `joana` | ACEITO |
| C-10 | imagem ou arquivo sem texto vai com um texto fixo, em vez de ser recusado | ACEITO |
| A-1 | resposta perdida: o reenvio repete como pedido e não duplica | ACEITO |
| A-2 | primeiras mensagens juntas entram na mesma conversa, em ordem | ACEITO, com a ressalva R-2 |
| A-5 | a tela recebe a qual mensagem a Joana respondeu | ACEITO |
| A-6 | mesma identificação com outros anexos é recusada (409), sem perda silenciosa | ACEITO |
| Item 5 | "+ Nova" depois de uma falha não reabre a conversa encerrada | ACEITO, com a ressalva R-1 |

## Ressalvas

**R-1 (baixa).** Se "+ Nova" é tocado enquanto o **primeiro** envio ainda está em curso, a conversa encerrada volta a ficar aberta quando a resposta chega. A tela da RC2 bloqueia o botão nesse momento, então o caso só aparece se outro caminho encerrar a conversa nesse intervalo. Correção: comparar com a hora de início da primeira tentativa também.

**R-2 (média).** Com a fila da A-2, um envio que fica sem resposta da rede segura os seguintes da mesma conversa, sem prazo. Correção: prazo de 45 segundos (180 com anexo), depois do qual o envio conta como "sem conexão" e repete com a mesma identificação, sem duplicar.

## Limite conhecido, já declarado pelo D1

Se a primeira tentativa nunca chegou ao servidor e a segunda mensagem abriu a conversa, o reenvio da primeira abre outra. Não há perda.

## Pedido ao D1

A próxima versão do D4 partirá dos arquivos da `a05bed8`, para que nada disto seja desfeito. Peço que a RC2 seja mantida como referência desses 4 arquivos.

## Verificação

`bash aceite-rc2/testes/rodar.sh` (com `--completa`, também a suíte inteira do D4). Saída em `evidencias/`.

| Conferência | Resultado |
|---|---|
| Suíte inteira do D4 sobre a RC2, 3 rodadas | 175, 86 e 86; nenhuma falha |
| Testes do adaptador do próprio D1 | 5 de 5 |
| Sondas novas no banco (C-8, C-9, A-6) | 4 de 4 |
| Sondas novas no adaptador | 6 passam; R-1 e R-2 falham na RC2, como descrito |
| As mesmas, com a correção proposta | 8 de 8 |

Limites: o autor `rotina:joana-integral` (C-9) foi conferido na leitura do código e pela suíte v5.5, que exercita a Joana integral; não há sonda própria para o nome. Nada foi testado no HML nem em celular real.
