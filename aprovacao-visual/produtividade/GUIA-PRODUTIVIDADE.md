# Guia de utilização · Produtividade na marcação (etapa 7)

Para quem revisa telas no Solutions Estúdio: Galaxy Tab com S Pen e Dell Inspiron 2 em 1 (teclado, touchpad, dedo e caneta).
Tudo acontece na aba **Marcar alterações**. Nada aqui publica, implanta ou envia sozinho.

## Onde fica cada coisa

| O quê | Onde | Atalho padrão |
|---|---|---|
| Lupa de precisão (3×) | botão 🔍 na barra de ferramentas | L |
| Atalhos das ferramentas | botão ⌨ na barra de ferramentas | — |
| Observações numeradas | cartão **Observações**, abaixo de Decisão | — |
| Próxima / anterior observação | ◀ ▶ no cartão, ou toque na lista | N / B |
| Comentário e áudio da observação | botão **Anotar** em cada observação | O (observação em foco) |
| Relatório visual consolidado | botão **Relatório** no cartão | — |
| Desfazer / refazer | botões ↶ ↷ (o número mostra quantos passos há) | Ctrl+Z / Ctrl+Y |

Ferramentas: Caneta P · Seta A · Retângulo R · Círculo C · Texto T · Borracha E · Mover H.

## No Galaxy Tab (S Pen)

1. **Escreva com a mão apoiada.** Com a S Pen encostada ou pairando perto da tela, toques da mão são ignorados. Isso vale também por meio
   segundo depois de levantar a caneta. Um contato largo (lado da mão) é tratado como palma.
2. **Se a mão encostou primeiro** e a tela começou a andar, é só encostar a caneta: ela desenha e a vista volta ao lugar.
3. **Zoom e movimento:** pinça com dois dedos e arrasto, como antes.
4. **Desfazer rápido:** um toque leve com **dois dedos** desfaz; com **três dedos** refaz. O toque precisa ser curto e sem arrastar
   (arrastar continua sendo zoom e movimento).
5. **Lupa:** ligue com o botão 🔍. Ela segue a ponta da S Pen pairando, acima e à esquerda (a mão não cobre). Toque no botão de novo para desligar.

## No Dell 2 em 1

- Teclado: as letras da tabela acima. Para trocar, abra **Atalhos**, toque no campo e aperte a nova tecla. Teclas repetidas e as que a
  marcação já usa (Ctrl+Z/Y, espaço, M, F, V, 0–3, + e −) são recusadas com aviso. **Voltar ao padrão** desfaz tudo.
- Os atalhos ficam guardados **para a pessoa logada, neste aparelho, até Sair**. Ao Sair, o Estúdio apaga do aparelho o que a
  marcação guardou (regra de privacidade da v13); na próxima entrada valem os atalhos padrão até a pessoa trocar de novo.
- Touchpad e mouse: a lupa segue o ponteiro; a roda com Ctrl dá zoom, como antes.

## Observações, comentários e áudio

- Cada marcação ganha um número na ordem em que foi feita. Se uma marcação sair (desfazer, borracha ou apagar), os números se refazem.
- **Anotar** prende o texto e/ou o áudio (até 5 minutos) à marcação, não ao número: se a numeração mudar, o comentário continua no lugar certo.
- Toda anotação entra no histórico da revisão, com hash, e vai junto no pacote enviado pelo canal (etapa 6).
- O áudio usa o microfone do aparelho. Na primeira vez o navegador pede permissão.

## Relatório visual consolidado

**Relatório** gera um arquivo HTML único com todas as versões da revisão: a imagem com os números, um recorte de cada observação, os
comentários e áudios, os hashes, as decisões e a situação do histórico. Abre sem internet e pode ser impresso.
O relatório **não autoriza publicação, implantação nem merge**. Isso está escrito no próprio arquivo.

## Se algo atrapalhar (neste aparelho)

Para desligar só neste aparelho, sem mexer na SOL: no console do navegador, `localStorage.setItem("sol-d6-produtividade", "0")` e recarregar.
Para religar: `localStorage.removeItem("sol-d6-produtividade")`. A marcação aprovada (etapas 1 a 6) continua igual.
A reversão para todos está em `INTEGRACAO.md`, seção 13.
