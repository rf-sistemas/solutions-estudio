# Prévia e aprovação visual · Demanda nº 20 (D6, 20/12/2026)

Protótipo navegável para ver, marcar, pedir ajustes e aprovar telas dentro do Solutions Estúdio. **Só dados fictícios. Nada aplicado, implantado, publicado ou gravado no banco.** Aprovação visual não autoriza publicação.

- `prototipo/index.html` — abra no navegador (Chrome, Edge, Samsung Internet, Safari). Funciona por `file://`, sem servidor e sem rede.
  Parâmetros: `?novo=1` (recomeça), `como=ana|bruno|carla`, `rev=REV-0001..3`, `modo=marcar|lado|alternar`, `embutido=1`.
- `prototipo/aprovacao-core.js` — regras (também roda no Node).
- `prototipo/dados-ficticios.js` — 3 pessoas e 3 telas fictícias (SVG gerado no próprio arquivo).
- `prototipo/painel-d7-simulado.html` — o D6 dentro de um painel móvel (simulação; não é componente do D7).
- `INTEGRACAO.md` — interfaces para D7 e D8 e o que falta para a integração.
- `teste/` — `node --test aprovacao-visual/teste/aprovacao.test.cjs` (22), `bash aprovacao-visual/teste/mutacoes.sh` (18), `node aprovacao-visual/teste/tela-e2e.mjs [--imagens]` (20, precisa de Chrome).
- `imagens/` — prévias (computador, tablet Samsung paisagem e retrato, painel D7). `saidas/` — saídas reais dos testes.

## Funcionalidades

| Item da demanda | Como está |
|---|---|
| Importar prints e imagens | botão, arrastar e soltar, ou colar (Ctrl+V); escolhe "nova proposta" ou "versão atual"; até 25 MB |
| Caneta livre | com pressão da S Pen (largura varia) e traço suavizado (eventos agrupados) |
| Setas, círculos, retângulos | arrastar do início ao fim |
| Texto | toque/clique no ponto, escreve, Enter |
| Cores e espessura | 6 cores Solutions + seletor livre; espessura 1–24, mantida igual na tela em qualquer zoom |
| Borracha | ferramenta, ponta de borracha da S Pen ou botão lateral; apaga o que toca, em uma ação desfazível |
| Desfazer e refazer | botões, Ctrl+Z, Ctrl+Shift+Z, Ctrl+Y; separado por versão; vale também para a borracha |
| Zoom e movimentação | roda do mouse, + / − / ajustar, pinça com dois dedos, mão (H) ou segurar espaço |
| Marcar a prévia do desenvolvedor | modo "Proposta"; no lado a lado dá para marcar as duas versões |
| Comparação | lado a lado (zoom sincronizado), alternar no mesmo enquadramento (tecla V), tela cheia (F) |
| Aprovar / Solicitar ajustes / Rejeitar | ajustes e rejeição exigem motivo; confirmação antes; uma decisão por proposta |
| Enviar imagem marcada | gera PNG (original + marcações) com SHA-256, guarda no histórico, permite baixar; o envio ao D8 é simulado |
| Voltar à versão anterior | troca a proposta em revisão sem apagar nada; botão para voltar à mais nova |
| Preservar original, marcações, comentários, histórico e autoria | original congelado com SHA-256; marcações em camada; registro encadeado; adulteração é recusada |
| Tablet Samsung, S Pen, mouse, toque, computador | Pointer Events; com caneta detectada o dedo passa a mover (palma ignorada); botões de 46 px em tela de toque; menu e painel viram gavetas |
| Interfaces D7 e D8 | ver `INTEGRACAO.md` |

Papéis fictícios: **Ana** (revisora: marca, comenta e decide), **Bruno** (desenvolvedor: importa, marca, comenta, não decide), **Carla** (só leitura: vê e move a imagem).
