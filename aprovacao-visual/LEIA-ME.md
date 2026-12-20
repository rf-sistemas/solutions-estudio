# Prévia e aprovação visual · Demanda nº 20 (D6, 20/12/2026)

**Etapas 1 a 4 e complemento APROVADOS pelo Renato em 20/12/2026 para integração e testes. Código definitivo: commit `1922bd5`.** Instruções de integração para D7 e D8: **`INTEGRACAO.md`** (guia único; substitui `ENTREGA-D7.md`). Testes reais pendentes: **`PENDENCIAS.md`** (P-01, P-02 e P-03). O D6 não altera o `index.html`.

**Delta posterior: privacidade do ditado** (apontamento do D4 `49e7e84`): `ditado/` + `integracao/sol-v11-ditado.patch`, aplicado pelo D7 depois dos dois patches anteriores. Ver `INTEGRACAO.md`, seção 10.

Protótipo navegável para ver, marcar, pedir ajustes e aprovar telas dentro do Solutions Estúdio. **Só dados fictícios. Nada aplicado, implantado, publicado ou gravado no banco.** Aprovação visual não autoriza publicação.

- `prototipo/index.html` — abra no navegador (Chrome, Edge, Samsung Internet, Safari). Funciona por `file://`, sem servidor e sem rede.
  Parâmetros: `?novo=1` (recomeça), `como=ana|bruno|carla`, `rev=REV-0001..3`, `modo=marcar|lado|alternar`, `embutido=1`.
- `prototipo/aprovacao-core.js` — regras (também roda no Node).
- `prototipo/dados-ficticios.js` — 3 pessoas e 3 telas fictícias (SVG gerado no próprio arquivo).
- `prototipo/painel-d7-simulado.html` — o D6 dentro de um painel móvel (simulação; não é componente do D7).
- `previa-integrada/index.html` — **prévia integrada**: o Estúdio SOL v11 (main, com os painéis móveis do D7) com a aba “Marcar alterações” abrindo o D6 no painel de prévia. É gerada: `node aprovacao-visual/integracao/gerar-previa-integrada.mjs`.
- `integracao/d6-no-estudio.js` — ponte do D6 no Estúdio (aba, quadro e mensagem na conversa). `integracao/adaptador-d8.js` — D6 → D8.
- `INTEGRACAO.md` — **guia único de integração** para D7 e D8 (passo a passo, protocolos, formatos, testes, reversão).
- `teste/` — `node --test aprovacao-visual/teste/aprovacao.test.cjs` (24), `node --test aprovacao-visual/teste/integracao.test.cjs` (8, usa o núcleo real do D8), `bash aprovacao-visual/teste/mutacoes.sh` (25), `node aprovacao-visual/teste/tela-e2e.mjs [--imagens]` (27, precisa de Chrome), `bash aprovacao-visual/integracao/ensaiar-sol-v11.sh` (integração na SOL v11).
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

## Etapa 3 · entrega para integração

- Compatível com a **SOL v11** (main @418354e): ensaio automático aplica 1 linha no `index.html` de uma cópia descartável, sem conflito, e os testes do D7 (painéis 14/14, conta 29/29) e do D6 passam (ver `saidas/saida-ensaio-sol-v11.txt`).
- `postMessage` com origem fixa (pendência do D7 resolvida no lado do D6).
- Layout compacto para o painel na largura mínima do D7 (300 px).
- Teste da S Pen no Galaxy Tab real **registrado como pendente** em `PENDENCIAS.md` (P-01).

## Etapa 4 · Navegar e capturar (aprovada, com o complemento de tablet e 2 em 1)

Protótipo em `captura/` (ver `captura/LEIA-ME.md`): abre o sistema dentro do Estúdio, alterna navegar/desenhar, captura a tela ou uma região,
manda direto para a marcação, monta o pedido com imagem, texto e áudio, detecta projeto e versão e cai no print quando o navegador bloqueia.
Testes: `node --test teste/captura.test.cjs` e `node teste/captura-e2e.mjs`.

## Delta · ditado com privacidade (apontamento do D4)

`ditado/ditado-privado.js` substitui o ditado direto do microfone da conversa: desligado por padrão, reconhecimento no próprio aparelho
primeiro, aviso e consentimento antes de qualquer envio da voz ao serviço do navegador. A gravação de áudio não muda.
Demonstração com navegador simulado: `ditado/demonstracao.html?sim=available|downloadable|unavailable|nenhum`. Testes: `teste/ditado.test.cjs`,
`teste/ditado-e2e.mjs`, mutações M39–M46. Integração: `INTEGRACAO.md`, seção 10.

## Etapa 6 · Integridade de imagens, áudios e anexos (ramo `claude/d6-integridade-anexos`; contrato `anexos/CONTRATO-ANEXOS-D6.md`; integração `INTEGRACAO.md`, seção 12)

`anexos/integridade-anexos.js`: SHA-256 dos bytes (G-10), pacote conjunto `sol.anexos-d6/1` com original, recorte, marcada, áudio, texto,
projeto e versão (G-3), sem descarte silencioso, e conversão para os adaptadores que o D4 e o D8 já têm. Testes: `teste/anexos.test.mjs`,
`teste/anexos-e2e.mjs`, mutações M63–M78.

## Etapa 7 · Produtividade no tablet e notebook (APROVADA · pacote definitivo no ramo `claude/d6-produtividade`; integração: `INTEGRACAO.md`, seção 13)

Proposta e inventário em `produtividade/PROPOSTA-PRODUTIVIDADE.md`; uso em `produtividade/GUIA-PRODUTIVIDADE.md`; auditoria em
`produtividade/AUDITORIA-ETAPA7.md`. Palma com S Pen reforçada, atalhos personalizáveis, desfazer/refazer com 2 e 3 dedos, lupa 3×,
observações numeradas com comentário e áudio por marcação, navegação ◀ ▶ / N B e relatório visual consolidado. Liga com
`?produtividade=1` (no Estúdio: `data-produtividade="1"` na ponte). Patch para a SOL v14: `integracao/sol-v14-produtividade.patch`.
Testes: `teste/produtividade.test.cjs`, `teste/produtividade-e2e.mjs`, `teste/produtividade-sol.test.mjs`, mutações M79–M100.
Pendência P-06. Proposta futura (IA própria): `produtividade/PROPOSTA-IA-AUDIO.md`.

## Etapa 5 · Comparação visual de versões (APROVADA · pacote definitivo no ramo `claude/d6-comparacao-visual`; integração: `INTEGRACAO.md`, seção 11)

`comparacao/`: detecção automática (adicionado, removido, alterado, deslocado), divisória deslizante, decisão por alteração,
comentários presos à região, histórico das correções por rodada e relatório antes e depois. Detalhes, reaproveitamento e limitações:
`comparacao/LEIA-ME.md`. Testes: `teste/comparacao.test.cjs`, `teste/comparacao-e2e.mjs`, mutações M47–M60.

