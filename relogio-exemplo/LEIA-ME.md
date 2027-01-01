# Relógio de ponteiro
ORD-20270101-5DJB6EH0 · TSK-20270101-EBQPK7 · missão MIS-20270101-5C8889. **LABORATÓRIO: nada publicado, implantado ou mesclado.**

Relógio de ponteiro com o centro branco e azul, o ponteiro das horas vermelho e o dos minutos verde cana. É um arquivo só: abra `index.html` no navegador.

## Como se comporta
- Mostra a hora do aparelho e anda sozinho. Se o relógio do aparelho estiver errado, este também estará.
- O ponteiro das horas avança aos poucos entre um número e outro, como num relógio de parede.
- Não usa rede, banco nem dependência, e não guarda nada.

## Escolhas onde o pedido não dizia
- **Centro branco e azul:** o miolo onde os ponteiros se prendem é branco com anel azul, e o mostrador segue as mesmas cores (fundo branco, borda e marcas azuis).
- **Verde cana:** `#9bc53d`, com contorno verde escuro fino para aparecer bem no fundo branco.
- **Sem ponteiro de segundos:** o pedido fala só em horas e minutos.

## Testar
Na raiz do repositório: `bash relogio-exemplo/testes/rodar.sh` (Node 22 e Playwright com Chromium).

São 16 testes no Chromium e 15 defeitos plantados. Resultado em `evidencias/rodar.txt`; capturas de tela, às 10:10, na mesma pasta. Não foi testado em Safari, Firefox nem aparelho físico.
