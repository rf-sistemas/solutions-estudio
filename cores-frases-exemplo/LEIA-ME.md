# Cores e frases
ORD-20270102-4ZN13PDK · TSK-20270101-Z0YYD1 · missão MIS-20270101-BA629C. **LABORATÓRIO: nada publicado, implantado ou mesclado.**

Tela que muda de cor a cada 5 segundos, 7 vezes. Em cada mudança aparecem um nome e uma frase motivacional. É um arquivo só: abra `index.html` no navegador.

## Como se comporta
- Começa sozinha, numa tela escura de espera. A primeira cor chega aos 5 segundos e a sétima aos 35; depois a tela fica parada na última.
- **Pausar** segura a tela; **Continuar** usa só o tempo que faltava. **Recomeçar** volta ao início a qualquer momento.
- As bolinhas mostram quantas das 7 mudanças já aconteceram.
- Não usa rede, banco nem dependência, e não guarda nada.

## Escolhas onde o pedido não dizia
- **Nomes:** o pedido não diz quais. Usei sete nomes inventados: Ana, Bruno, Clara, Davi, Elisa, Felipe e Gabriela.
- **Frases:** "multivacional" foi lido como "motivacional". As sete frases foram escritas para esta página.
- **Interativa:** são os botões Pausar e Recomeçar.
- Para trocar nomes, frases ou cores, mude só a lista `MUDANCAS` no `index.html`.

## Testar
Na raiz do repositório:
- `bash cores-frases-exemplo/testes/rodar.sh`: 10 testes no Chromium e 15 defeitos plantados;
- `PLAYWRIGHT=$(npm root -g)/playwright node cores-frases-exemplo/testes/tempo-real.mjs`: cronometra as 7 mudanças sem relógio controlado (37 s).

Precisa de Node 22 e Playwright com Chromium. Resultados e capturas em `evidencias/`. Não foi testado em Safari, Firefox nem aparelho físico. Com a aba em segundo plano, o navegador pode atrasar as mudanças.
