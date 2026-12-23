# Joana RC5 no Galaxy Tab S9: acesso e teste físico

Para o Renato. Use só o projeto **teste**, com textos e os 4 prints fictícios de `protocolo/joana-integral/v15/testes/imagens/`. Nenhuma imagem real. Não use o pedido `DEM-20261221-MW6YDFBQ`. **Não assine a ciência de imagens:** a interpretação de imagens fica desligada neste teste. Tempo previsto: 20 minutos.

## 1. Acesso

**Hoje o endereço do Estúdio serve a main `ca90787`**, que tem a U17 mas ainda não tem a RC5. O teste físico só vale depois de três coisas:

1. você autorizar a implantação da RC5;
2. o D1 aplicar os 5 passos abaixo;
3. o D1 confirmar os SHA-256 de `SHA256SUMS-RC5`.

| # | Passo (D1, com autorização) | Conferir |
|---|---|---|
| 1 | Banco D4: `joana-estudio-d4/sql/d4_joana_estudio.sql` (login MCP da Joana ativo antes) | `02-conferir-depois-v5.sql` todo ok |
| 2 | Banco D1: `protocolo/joana-integral/v15/joana_integral_v1_5_d4v55.sql` | imagens devolvem `versao: v1.5` |
| 3 | Função `joana-integral-tst` com `protocolo/joana-integral/v15/funcao/` | SHA-256 iguais aos do ramo |
| 4 | Rota `estudio-joana` com `joana-estudio-d4/rota/estudio-joana.ts` | `POST /pedidos` com `nova_conversa` dá 201 |
| 5 | Tela: os 7 arquivos da tela listados em `SHA256SUMS-RC5` | SHA-256 iguais; a pts-hml continua v2.13 ou mais nova |

**NÃO publicar a pts-hml** junto: a da árvore é a v2.2.

**No tablet:**
- Abra o Chrome em `https://rf-sistemas.github.io/solutions-estudio/` e entre com o seu login.
- Feche as outras abas do Estúdio. Para garantir a versão nova, feche e abra o Chrome.
- Deixe a tela sem desligar durante o teste e copie os prints p1 e p2 para o tablet.
- **Sinal de que é a RC5:** uma mensagem enviada em modo avião fica **na conversa** com o selo **Pendente**, e não volta para a caixa. O rodapé "SOL v18" não serve de sinal.

Anote a hora de início e, em cada passo, ✔ ou ✖ com a hora.

## 2. Tablet deitado

| # | Faça | Tem de acontecer |
|---|---|---|
| 1 | **+ Nova**, envie "Teste 1: o que é o painel do dia?" | Resposta em até 15 s, uma vez só |
| 2 | Envie três mensagens seguidas, sem esperar | Três respostas, cada uma ligada à sua; nada repetido |
| 3 | Anexe o p1 **sem escrever** e envie | Sai como "Imagem enviada sem texto.", aparece **uma vez**; a Joana diz que **não recebeu** a imagem |
| 4 | Escreva sem enviar, toque em **Ocultar** e depois em **Mostrar** | O texto continua na caixa |
| 5 | Abra o teclado na caixa | Enviar e a caixa ficam inteiros; dá para ler a última mensagem |

## 3. Tablet em pé, com a internet de verdade

| # | Faça | Tem de acontecer |
|---|---|---|
| 6 | Gire com texto escrito | O texto continua; **Enviar** inteiro, sem rolar para o lado |
| 7 | **Modo avião**. Envie "Teste 7: sem internet" | Fica **na conversa** como **Pendente**; a caixa fica vazia |
| 8 | Ainda em modo avião, envie "Teste 8: depois da 7" | Também Pendente, **abaixo** da 7 |
| 9 | Desligue o modo avião e espere 20 s | As duas viram **Entregue**, a 7 antes da 8, uma vez cada; chegam as duas respostas |
| 10 | Modo avião, anexe o p2 com "Teste 10: imagem", desligue o avião, espere 20 s; depois envie "Teste 10b" | O p2 sai da caixa; o "Teste 10b" vai **sem** o p2 |
| 11 | Modo avião, envie "Teste 11", troque para outro projeto, desligue o avião, espere 20 s e volte ao teste | "Teste 11" aparece uma vez, **só** no projeto teste; a caixa **não** traz o texto de volta |
| 12 | Recarregue a página e toque em **Enviar** com a caixa vazia | Nada é enviado de novo; perguntas e respostas na ordem, sem repetir |
| 13 | Espere tudo responder, **+ Nova** e mande de novo o texto do passo 1 | Conversa limpa, protocolo novo, resposta nova |

## 4. U17: captura de tela na aprovação visual

| # | Faça | Tem de acontecer |
|---|---|---|
| 14 | Abra `https://rf-sistemas.github.io/solutions-estudio/aprovacao-visual/prototipo/index.html` (já está no ar com a U17) e faça **três capturas seguidas**, de telas diferentes, indo e voltando entre elas | Cada captura mostra e anexa **a sua própria** imagem |
| 15 | Feche e abra a aprovação visual de novo | Cada captura continua com a sua imagem; **não** aparece o botão "Ler marcas do print" |

## Se aparecer "Não enviada"

Acontece se a sessão vencer durante um teste sem internet. A mensagem fica na conversa com **Enviar de novo**, **Editar** e **Descartar**. Toque em **Enviar de novo**: ela tem de chegar uma vez. Isso **não** reprova. Reprova se a mensagem sumir.

## Resultado

**Aprovado** se os 15 passos derem certo.

**Reprovado** se acontecer qualquer um destes:
- mensagem sumir ou se repetir;
- arquivo na mensagem errada;
- mensagem em outro projeto;
- resposta acima de 15 s;
- mensagem sem resposta;
- a Joana descrever uma imagem;
- captura com a imagem de outra;
- botão cortado.

Mande ao D1 a lista ✔/✖ com as horas e o print do passo que falhar.
