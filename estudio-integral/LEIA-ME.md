# Estúdio integral · Demanda nº 20 (D8, 20/12/2026)

Protótipo e plano do desenvolvimento integral pelo Solutions Estúdio. **Só dados fictícios. Nada aplicado, implantado ou publicado.**

- `PLANO-ESTUDIO-INTEGRAL.md` — levantamento tela por tela, fluxo, lacunas, interface, arquitetura para 10 pessoas, cronograma e distribuição.
- `prototipo/index.html` — abra no navegador (Chrome/Edge/Safari). Escolha uma pessoa fictícia. O botão "Simulação" (canto inferior esquerdo) faz o papel da Joana, do agente e do D3.
  Atalho de demonstração: `index.html?novo=1&como=func02&vista=projeto&projeto=agenda`.
- `prototipo/fluxo-core.js` — regras do fluxo (também roda no Node).
- `teste/` — `node --test estudio-integral/teste/fluxo.test.cjs` (22), `bash estudio-integral/teste/mutacoes.sh` (16), `node estudio-integral/teste/tela-e2e.mjs` (10, precisa de Chrome).
- `imagens/` — computador e tablet. `saidas/` — saídas reais dos testes.
