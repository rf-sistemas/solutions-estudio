# Prévia e aprovação visual · Demanda nº 20 (D6, 20/12/2026)

**Etapa 1:** prévia aprovada pelo Renato em 20/12/2026. **Etapa 2 (esta):** complementos e prévia integrada ao Estúdio com os painéis do D7, para nova aprovação. Nada integrado de forma definitiva.

Protótipo navegável para ver, marcar, pedir ajustes e aprovar telas dentro do Solutions Estúdio. **Só dados fictícios. Nada aplicado, implantado, publicado ou gravado no banco.** Aprovação visual não autoriza publicação.

- `prototipo/index.html` — abra no navegador (Chrome, Edge, Samsung Internet, Safari). Funciona por `file://`, sem servidor e sem rede.
  Parâmetros: `?novo=1` (recomeça), `como=ana|bruno|carla`, `rev=REV-0001..3`, `modo=marcar|lado|alternar`, `embutido=1`.
- `prototipo/aprovacao-core.js` — regras (também roda no Node).
- `prototipo/dados-ficticios.js` — 3 pessoas e 3 telas fictícias (SVG gerado no próprio arquivo).
- `prototipo/painel-d7-simulado.html` — o D6 dentro de um painel móvel (simulação; não é componente do D7).
- `previa-integrada/index.html` — **prévia integrada**: o Estúdio SOL v10 (ramo do D7, com os painéis móveis) com a aba “Marcar alterações” abrindo o D6 no painel de prévia. É gerada: `node aprovacao-visual/integracao/gerar-previa-integrada.mjs`.
- `integracao/d6-no-estudio.js` — ponte do D6 no Estúdio (aba, quadro e mensagem na conversa). `integracao/adaptador-d8.js` — D6 → D8.
- `INTEGRACAO.md` — interfaces para D7 e D8 e o que falta para a integração.
- `teste/` — `node --test aprovacao-visual/teste/aprovacao.test.cjs` (24), `node --test aprovacao-visual/teste/integracao.test.cjs` (8, usa o núcleo real do D8), `bash aprovacao-visual/teste/mutacoes.sh` (25), `node aprovacao-visual/teste/tela-e2e.mjs [--imagens]` (27, precisa de Chrome).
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

## Etapa 2 · complementos

| Pedido | Como está |
|---|---|
| 1. Ferramentas ocultáveis pelo botão “Marcar alterações” | começam ocultas; o botão (ou tecla M) mostra e oculta. Ocultas, arrastar só move a imagem. Zoom fica num bloco flutuante |
| 2. Marcar a tela atual e a proposta | seletor “Marcar em: Tela atual / Proposta”, além do lado a lado e do alternar; a decisão guarda as marcações das duas |
| 3. Imagem marcada com texto ou áudio na conversa | “Enviar imagem marcada” anexa a imagem na conversa; junta texto e/ou áudio gravado (até 5 min, com SHA-256). Na prévia integrada a mensagem aparece na conversa do Estúdio |
| 4. Preservar marcações e rascunhos automaticamente | marcações salvas a cada traço; rascunhos (nota, mensagem, imagem e áudio anexados, texto sendo escrito, ferramenta, cor, modo, painel) salvos sozinhos por pessoa e por tela, inclusive ao fechar a aba |
| 5. Painéis móveis, redimensionáveis e ocultáveis | no Estúdio: o D6 roda dentro do painel do D7 (arrastar, ocultar, maximizar), sem recarregar. No D6: painel lateral com largura arrastável, botão para ocultar e cartões que recolhem, tudo lembrado |
| 6. Textos cortados e tablet | teste T26 confere que nenhum texto do D6 fica cortado em 1440×900, 1280×800, 800×1280, 1024×768 e 720×900; botões só com ícone abaixo de 1300 px; zoom flutuante |
| 7. Aprovação separada da publicação | cartão próprio “Publicação · bloqueada aqui”; o adaptador D8 só pode pedir correção ou registrar teste (nunca aprovar/publicar) |
