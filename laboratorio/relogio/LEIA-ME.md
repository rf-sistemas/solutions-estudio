# Relógio — prévia de laboratório

ORD-20261228-BA7WLD26 · TSK-20261227-PMZM6W · pedido DEM-20261227-P3YNH5JQ.
**Só laboratório: nada implantado, publicado ou ligado ao Estúdio.**

- **Ver:** baixe `index.html` e abra no navegador. É um arquivo só, sem instalação e sem internet.
- **O que mostra:** relógio de ponteiros, hora digital com segundos, data por extenso e fuso. A hora é a do aparelho.
- **Rede:** nenhuma. A política da página (CSP) bloqueia qualquer carga ou envio externo.
- **Testar:** `node --test laboratorio/relogio/relogio.test.mjs` (precisa do Playwright com Chromium). Com `EVIDENCIAS=1`, refaz as imagens de `evidencias/`.
