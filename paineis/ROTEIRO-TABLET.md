# Roteiro do teste físico no tablet do Renato (Galaxy Tab + S Pen)

Preparado pelo D7 em 20/12/2026, com base na candidata v14 `27e5e70` e no ramo de preparação `claude/d7-etapa7-integracao`.
Leva cerca de 25 minutos. Anote o número do passo, ✓ ou ✗ e, quando der ✗, tire um print.
Mande tudo numa mensagem só ("Tablet: 3 ✗, 7 ✗ + prints").
Nada neste roteiro publica, grava no banco ou gera despesa.

## Antes de começar
- Chrome atualizado, ou Samsung Internet; o Chrome é o preferido.
- Tablet deitado, depois em pé, quando o passo pedir.
- **Parte A** usa as prévias (modo demonstração) e funciona hoje.
- **Parte B** precisa do Estúdio publicado com login real. Ela só vale depois que a versão for publicada.

## Parte A — hoje, pelas prévias

Prévia v14: https://claude.ai/artifact/85wxA9CfoHLpxsnF2jM8Ti
Prévia de preparação (etapa 7 + Aprovar/Publicar): https://claude.ai/artifact/9TBGRH7PUrVSjH73ZWFhiD

| # | Onde | Passo | Esperado |
|---|---|---|---|
| A1 | v14 | Tocar em "Ampliar" (canto do painel do sistema) e depois em "Voltar ao Estúdio" | O sistema ocupa a tela toda e volta igual. Nada se perde. |
| A2 | v14 | "Modos": testar Estúdio completo, 30/70 e tela cheia, deitado e em pé | Os botões têm no mínimo um dedo de largura; nada fica cortado. |
| A3 | v14 | Aba "Comparar versões", e também o botão "Comparar" da faixa na tela cheia | Abre por cima de tudo; o "Fechar" volta para onde estava. |
| A4 | v14 | Na comparação: pinça com 2 dedos, arrastar a divisória com a S Pen | Zoom e divisória respondem sem riscar a tela. |
| A5 | v14 | Marcar alterações: desenhar com a S Pen apoiando a mão na tela | Só a caneta risca. |
| A6 | v14 | Escrever um texto na caixa; ver um aviso aparecer (ex.: tocar em Publicar sem aprovar, na prévia de preparação) | O aviso fica **acima** da caixa e não cobre microfone nem Enviar. |
| A7 | preparação | Marcar alterações: fazer 3 marcações | Cada uma recebe um número (1, 2, 3). |
| A8 | preparação | Tecla L ou o botão da lupa; pairar a S Pen sem encostar | A lupa acompanha a ponta da caneta. |
| A9 | preparação | Toque rápido com 2 dedos, depois com 3 dedos | O de 2 desfaz e o de 3 refaz; a pinça continua dando zoom. |
| A10 | preparação | "Anotar" numa marcação: escrever e gravar 5 s de áudio | A anotação fica presa àquela marcação. |
| A11 | preparação | Navegar ◀ ▶ entre as observações | Centraliza e amplia cada marcação. |
| A12 | preparação | "Relatório" | Abre o relatório com os números, os recortes e as anotações. Na prévia o download pode não funcionar (limite da prévia). |
| A13 | preparação | Aba "Prévia": tocar em **Publicar** antes de aprovar | Não publica e mostra "Publicar só depois de aprovar". |
| A14 | preparação | Tocar em **✓ Aprovar** e confirmar | Aparece "Aprovada por … · ainda não publicada". |
| A15 | preparação | Tocar em **Publicar** | No modo demonstração aparece "publicada (demonstração)". Nada real é publicado. |

## Parte B — depois da publicação, com login real

| # | Passo | Esperado |
|---|---|---|
| B1 | Entrar com o login real; abrir o Sistema MR | A versão aparece no rodapé (SOL v14 ou a que estiver publicada). |
| B2 | Ditado (microfone da conversa): ligar, ditar uma frase, sair e entrar de novo | O ditado volta ligado, mas pede a autorização de novo. |
| B3 | Com o Estúdio aberto e conectado, compartilhar um print pelo Android ("Compartilhar → Solutions") | Abre em "Navegar e capturar". |
| B4 | Compartilhar um print com o Estúdio fechado | É descartado e aparece um aviso depois do login (regra D-2). Anote se o Android abriu uma aba nova. |
| B5 | Marcar algo e "Enviar para a conversa", sem enviar; recarregar a página | O rascunho volta para a caixa de texto. |
| B6 | Tocar de novo no mesmo projeto | O rascunho continua na caixa. |
| B7 | Enviar o pedido com anexo | O pedido segue para o Motor e o rascunho sai. |

## O que já está coberto por outros roteiros (não repetir)
P-01 (S Pen), P-02 (captura), P-03 (ditado), P-04 (comparação), P-05 (anexos) e P-06 (produtividade) do D6 estão em
`aprovacao-visual/PENDENCIAS.md`. Os passos A4, A5, A8, A9 e B2 a B4 correspondem a eles: um resultado aqui vale para os dois.
