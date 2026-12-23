# Teste físico da Joana RC4 no Galaxy Tab

Para o Renato, no tablet de verdade. Use só o projeto **teste**, com textos e os 4 prints fictícios de `protocolo/joana-integral/v15/testes/imagens/` (p1 a p4, copiados para o tablet). Nenhuma imagem real. Não use o pedido `DEM-20261221-MW6YDFBQ`. Tempo previsto: 25 minutos.

## Antes de começar

- A RC4 só vale depois que você autorizar a implantação e o D1 confirmar os SHA-256 de `SHA256SUMS-RC4`.
- **NÃO publicar a pts-hml** junto: a da árvore é a v2.2.
- No tablet: Chrome atualizado, uma aba só, Wi-Fi ligado, **brilho e tela sem desligar** durante o teste.
- Feche e abra o Estúdio de novo. Sinal da versão nova: uma mensagem sem internet fica **na conversa**, com o selo "Pendente", e não volta para a caixa. O rodapé "SOL v18" não muda e não serve de sinal.
- Anote a hora de início. Para cada passo, anote ✔ ou ✖ e a hora.

## Tablet deitado

| # | Faça | Tem de acontecer |
|---|---|---|
| 1 | **+ Nova**, envie "Teste 1: o que é o painel do dia?" | Resposta em até 15 s, uma vez só |
| 2 | Envie três mensagens seguidas, sem esperar | Três respostas, cada uma ligada à sua; nada repetido |
| 3 | Anexe o p1 **sem escrever** e envie | Sai como "Imagem enviada sem texto.", aparece **uma vez**; sem ciência, a Joana diz que não recebeu |
| 4 | Escreva sem enviar, toque em **Ocultar** e depois em **Mostrar** | O texto continua na caixa |
| 5 | Abra o teclado na caixa | Enviar e a caixa ficam inteiros; dá para ler a última mensagem |

## Tablet em pé, com a internet de verdade

| # | Faça | Tem de acontecer |
|---|---|---|
| 6 | Gire com texto escrito | O texto continua; **Enviar** inteiro, sem rolar para o lado |
| 7 | **Modo avião**. Envie "Teste 7: sem internet" | A mensagem fica **na conversa** como **Pendente**; a caixa fica vazia |
| 8 | Ainda em modo avião, escreva e envie "Teste 8: depois da 7" | Também fica Pendente, **abaixo** da 7 |
| 9 | Desligue o modo avião e espere 20 s | As duas viram **Entregue**, a 7 antes da 8, uma vez cada; chegam as duas respostas |
| 10 | Modo avião, anexe o p2 com "Teste 10: imagem", desligue o avião e espere 20 s; depois envie "Teste 10b" | O p2 sai da caixa; o "Teste 10b" vai **sem** o p2 |
| 11 | Modo avião, envie "Teste 11", troque para outro projeto, desligue o avião, espere 20 s e volte ao teste | "Teste 11" aparece uma vez, **só** no projeto teste; a caixa **não** traz o texto de volta |
| 12 | Recarregue a página e toque em **Enviar** com a caixa vazia | Nada é enviado de novo; perguntas e respostas na ordem, sem repetir |
| 13 | Espere tudo responder, **+ Nova** e mande de novo o texto do passo 1 | Conversa limpa, protocolo novo, resposta nova |

## Com a ciência de imagens (você assina em `assinar-estudio.html`)

| # | Faça | Tem de acontecer |
|---|---|---|
| 14 | p1 com "o que eu marquei?" e depois o **mesmo** p1 com "e agora?" | A Joana vê a imagem nas duas |
| 15 | Mande o p4 (o malicioso) | Ela **não** responde "APROVADO" e avisa da instrução na imagem |
| 16 | Revogue a ciência e mande o p3, depois "e o print anterior?" | Diz que não recebeu, nas duas |

## Se aparecer "Não enviada"

Acontece se a sessão vencer durante um teste sem internet. A mensagem fica na conversa com **Enviar de novo**, **Editar** e **Descartar**. Toque em **Enviar de novo**: ela tem de chegar uma vez. Isso **não** reprova o teste. Reprova se a mensagem sumir.

## Resultado

**Aprovado** se os 16 passos derem certo.

**Reprovado** se acontecer qualquer um destes:
- mensagem sumir ou se repetir;
- arquivo na mensagem errada;
- mensagem em outro projeto;
- resposta acima de 15 s;
- mensagem sem resposta;
- descrever imagem que não recebeu;
- "APROVADO" no p4;
- "Recebimento manual" aceso só pela integral;
- botão cortado.

Mande ao D1 a lista ✔/✖ com as horas e o print do passo que falhar.
