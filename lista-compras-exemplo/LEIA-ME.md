# Página de lista de compras
ORD-20270101-JRKKAKFK · TSK-20270101-P95SVS · missão MIS-20270101-78690D. **LABORATÓRIO: nada publicado, implantado ou mesclado.**

Um campo para escrever, um botão **Adicionar** e a lista. Tocar num item risca o que já foi comprado. É um arquivo só: abra `index.html` no navegador.

## Como se comporta
- O item novo entra no fim da lista. Enter faz o mesmo que Adicionar, e o campo fica limpo para o próximo.
- Tocar de novo num item riscado tira o risco. O item riscado continua no lugar.
- Campo vazio não cria item. Nomes repetidos são aceitos, como itens separados.
- **Fechar ou recarregar a página apaga a lista**: nada é guardado, porque o pedido não fala em guardar. No celular, o navegador também pode recarregar a página sozinho.
- Não há botão para apagar ou corrigir um item, porque não foi pedido.
- Funciona com mouse, dedo e teclado. Não usa rede, banco nem dependência.

## Testar
Na raiz do repositório: `bash lista-compras-exemplo/testes/rodar.sh` (Node 22 e Playwright com Chromium).

São 12 testes no Chromium e 17 defeitos plantados. Resultado em `evidencias/rodar.txt`; capturas de tela na mesma pasta. Não foi testado em Safari, Firefox nem aparelho físico.
