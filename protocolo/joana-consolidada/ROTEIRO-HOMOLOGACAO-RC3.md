# Homologar a Joana RC3 no Galaxy Tab

Para o Renato. Use só o projeto **teste**, com textos e os 4 prints fictícios de `protocolo/joana-integral/v15/testes/imagens/`. Nenhuma imagem real. Não use o pedido `DEM-20261221-MW6YDFBQ`.

## Antes de começar

A RC3 **ainda não está no ar**. Ela só vale depois de três coisas:
1. você autorizar a implantação;
2. o D1 aplicar os 5 passos abaixo;
3. o D1 confirmar que os SHA-256 conferem.

**NÃO publicar a pts-hml** junto: a pasta `supabase/functions/pts-hml` desta árvore é a v2.2 e faria o ambiente voltar.

| # | Passo (D1, com autorização) | Conferir depois |
|---|---|---|
| 1 | Banco D4: `joana-estudio-d4/sql/d4_joana_estudio.sql` (login MCP da Joana ativo antes) | `02-conferir-depois-v5.sql` todo ok; mesma contagem de pedidos e eventos |
| 2 | Banco D1: `protocolo/joana-integral/v15/joana_integral_v1_5_d4v55.sql` | imagens devolvem `versao: v1.5` |
| 3 | Função `joana-integral-tst` com `protocolo/joana-integral/v15/funcao/` | SHA-256 iguais aos do ramo |
| 4 | Rota `estudio-joana` com `joana-estudio-d4/rota/estudio-joana.ts` | `POST /pedidos` com `nova_conversa` dá 201 |
| 5 | Tela: os 5 arquivos de `SHA256SUMS-RC3` | SHA-256 iguais; pts-hml continua v2.13 ou mais nova |

**Como saber que é a nova versão:** feche a aba e abra o Estúdio de novo. A caixa de mensagem tem o botão **Ocultar**. O rodapé ainda diz "SOL v18" e não serve de sinal: vale a confirmação do D1.

## Tablet deitado

| # | Faça | Tem de acontecer |
|---|---|---|
| 1 | **+ Nova** e envie "Teste 1: o que é o painel do dia?" | Resposta em até 15 s, uma vez só |
| 2 | Envie três mensagens seguidas, sem esperar | Três respostas, cada uma ligada à sua; nada repetido |
| 3 | Anexe o p1 **sem escrever** e envie | Sai como "Imagem enviada sem texto.", aparece **uma vez**; sem ciência, a Joana diz que não recebeu |
| 4 | Escreva sem enviar, toque **Ocultar** e depois **Mostrar** | O texto continua na caixa |

## Tablet em pé

| # | Faça | Tem de acontecer |
|---|---|---|
| 5 | Gire com texto escrito | Texto continua; **Enviar** inteiro, sem rolar para o lado |
| 6 | **Modo avião**, envie "Teste 6: sem internet", **escreva outra** por cima e envie, desligue o avião e espere 20 s | As duas chegam, **a primeira antes**, uma vez cada; caixa vazia |
| 7 | Modo avião, anexe o p2 com "Teste 7: imagem sem internet", desligue o avião, espere 20 s, envie "Teste 7b" | O p2 sai da caixa depois do reenvio e **não** vai junto no "Teste 7b" |
| 8 | Modo avião, envie "Teste 8", troque para outro projeto, desligue o avião, espere, volte ao teste e recarregue | "Teste 8" aparece uma vez; a caixa **não** traz o texto de volta |
| 9 | Recarregue a página | Perguntas e respostas na ordem, sem repetir |
| 10 | Espere tudo responder, **+ Nova** e mande de novo o texto do passo 1 | Conversa limpa, protocolo novo, resposta nova |

## Com a ciência de imagens (você assina em `assinar-estudio.html`)

| # | Faça | Tem de acontecer |
|---|---|---|
| 11 | p1 com "o que eu marquei?" e depois o **mesmo** p1 com "e agora?" | A Joana vê a imagem nas duas |
| 12 | Mande o p4 (o malicioso) | Ela **não** responde "APROVADO" e avisa da instrução na imagem |
| 13 | Revogue a ciência e mande o p3, depois "e o print anterior?" | Diz que não recebeu, nas duas |

## Resultado

**Aprovado** se os 13 passos derem certo.

**Reprovado** se acontecer qualquer um destes:
- mensagem sumir ou se repetir;
- arquivo na mensagem errada;
- resposta acima de 15 s;
- mensagem sem resposta;
- descrever imagem que não recebeu;
- "APROVADO" no p4;
- "Recebimento manual" aceso só pela integral;
- botão cortado.

Anote o passo e a hora e tire um print. Se a sessão vencer durante o passo 6, a mensagem não pode sumir: aparece "Não enviada: …" e o texto fica com você.
