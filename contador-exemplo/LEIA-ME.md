# Página de contador
ORD-20270101-K2WLPSAV · TSK-20270101-7DQWZM · missão MIS-20270101-323308. **LABORATÓRIO: nada publicado, implantado ou mesclado.**

O número no meio, um botão **Somar** (mais 1) e um botão **Zerar** (volta a 0). É um arquivo só: abra `index.html` no navegador.

## Como se comporta
- Começa em 0. Fechar ou recarregar a página volta a 0: nada é guardado, porque o pedido não fala em guardar.
- Zerar age na hora, sem perguntar e sem desfazer.
- O conjunto número e botões fica no centro da tela; por isso o número fica um pouco acima do centro exato na vertical.
- Funciona com mouse, dedo e teclado. Não usa rede, banco nem dependência.
- Testado até 5 algarismos na tela de 320 px de largura; números muito maiores podem não caber em tela estreita.

## Testar
Na raiz do repositório: `bash contador-exemplo/testes/rodar.sh` (Node 22 e Playwright com Chromium).

São 10 testes no Chromium e 12 defeitos plantados. Resultado em `evidencias/rodar.txt`; capturas de tela na mesma pasta. Não foi testado em Safari, Firefox nem aparelho físico.
