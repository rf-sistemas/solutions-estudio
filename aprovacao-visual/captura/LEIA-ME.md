# Navegar e capturar · D6, Demanda nº 20, etapa 4

Protótipo navegável de **captura e manipulação de telas**. Reaproveita integralmente a etapa 3 (@e94c52e):
a marcação continua sendo a ferramenta do D6 (`../prototipo/`), e os painéis do D7 não foram refeitos.
**Dados fictícios. Não publica. Nada foi integrado no arquivo principal:** isso continua com o D7, depois da aprovação do Renato.

Abrir: `captura/index.html` (por http, ou pela prévia integrada `previa-integrada/index.html?aba=previa`).

## 1. O estudo: por que hoje “Abrir o sistema publicado” abre outra aba

No `index.html` da SOL v11 (função `desenharAba`, aba Prévia), quando ainda não há prévia pronta, o Estúdio mostra
`<a href="${p.site}" target="_blank">Abrir o sistema publicado</a>`. O `target="_blank"` manda o sistema para outra aba.
Lá o Estúdio não enxerga a tela, não sabe a versão e não consegue capturar nada.

O que o navegador permite, de verdade:

| Situação | Abrir dentro do Estúdio | Copiar a tela sem pedir | Capturar a aba | Print |
|---|---|---|---|---|
| Tela do próprio Estúdio (prévia do pedido, mesma origem) | sim | **sim** | sim | sim |
| Outro sistema no **mesmo site** (ex.: `rf-sistemas.github.io/contas-por-empresa`) | sim, **isolado** | não (por decisão de isolamento) | sim (Chrome/Edge no computador, pede permissão) | sim |
| Sistema em outro site | sim, isolado (se o site permitir quadro) | não (o navegador proíbe) | sim (computador) | sim |
| Site que proíbe quadro (X-Frame-Options / frame-ancestors) | não: tela em branco | não | não | sim (“Nova aba” + print) |
| Tablet (Chrome/Samsung Internet no Android) | sim | só tela do Estúdio | **não existe no Android** | **sim** (S Pen, botões, colar) |

**Decisão de isolamento (regra da etapa):** o Sistema MR fica no mesmo site do Estúdio. Se ele abrisse com a mesma
origem, o código do MR poderia ler a sessão e o armazenamento do Estúdio, e o Estúdio leria o MR. Por isso todo sistema que
não é tela do próprio Estúdio abre **isolado** (`sandbox` sem `allow-same-origin`). Consequência: a cópia direta da tela fica
bloqueada para ele, e a captura usa a permissão do navegador (computador) ou o print (tablet). Ver P-02 em `../PENDENCIAS.md`.

## 2. O que o protótipo faz (os 10 itens)

| # | Pedido | Como ficou |
|---|---|---|
| 1 | Navegar dentro do Estúdio | Barra de endereço com voltar/avançar/recarregar; o link “Abrir o sistema publicado” abre na aba “Navegar e capturar”. “Nova aba” continua disponível. Endereços `javascript:`, `data:` e http externo são barrados. |
| 2 | Capturar tela atual ou região | “Capturar” pega o que está à vista; “Região” abre a captura congelada para arrastar o retângulo (dedo, S Pen ou mouse), em pixels reais. |
| 3 | Mandar direto para a marcação | “Enviar para marcação” abre a ferramenta do D6 numa revisão nova `CAP-0001…` com a captura como imagem original. O D6 **confere o SHA-256** (não confia no remetente) e recusa quem é só leitura. |
| 4 | Alternar navegar e desenhar | Botões Navegar/Desenhar (teclas N/D). Desenhar é uma camada por cima: o sistema não recebe clique nem muda. Voltar a navegar com traços pergunta: capturar, descartar ou continuar. |
| 5 | Anexar imagem, texto e áudio | Gaveta “Pedido”: capturas, regiões, prints, imagem marcada que volta do D6, imagem do aparelho, áudio gravado (até 5 min), texto. Cada anexo com SHA-256. No Estúdio, o pedido entra na conversa do projeto. |
| 6 | Barra móvel e ocultável | Arrasta pela alça (gruda na borda, nunca sai da área); duplo toque na alça deixa vertical; “–” esconde e vira um botão redondo (também arrastável); tecla H. Posição guardada. Fica só com ícones quando a área é estreita. |
| 7 | Tablet, S Pen e computador | Pointer Events com pressão da S Pen; palma ignorada depois da caneta; botões de 46 px no toque; densidade 2 nas capturas; gaveta do pedido por cima no tablet. |
| 8 | Preservar a tela original | A captura é guardada sem alteração (SHA-256). A barra e os traços **não entram** na imagem: os traços vão como marcação separada. O recorte guarda a tela inteira nos anexos e se liga a ela pelo hash. |
| 9 | Projeto e versão automáticos | Só com fonte confiável: (a) meta `sol-projeto`/`sol-versao` da própria página (quando legível), (b) projeto aberto no Estúdio e versão publicada, (c) “Endereço publicado” do cadastro. Fontes que discordam viram **divergente** e o envio exige confirmação. Sem fonte: “não identificado”. |
| 10 | Print quando o navegador bloquear | Se a captura falha ou não existe, o aviso explica e o seletor de arquivo abre; também dá para colar (Ctrl+V) ou arrastar o print. |

## 2b. Complemento: Dell 2 em 1 (equipamento principal) e Galaxy Tab

**Captura direta no Android: o que existe de verdade (pesquisa de 20/12/2026)**
- O Chrome do Android **não tem** captura de tela pelo navegador (`getDisplayMedia`): consta como “não suportado” no
  web-features (bug Chromium 40418135). Firefox Android também não. Nenhum código da página contorna isso.
- Alternativas permitidas e adotadas, da mais curta para a mais longa:
  1. **Compartilhar → Solutions** (Web Share Target): tirar o print (botões ou S Pen → Captura inteligente), tocar em
     Compartilhar e escolher “Solutions”. O print abre direto no recorte/marcação. Exige o Estúdio **adicionado à tela
     inicial** uma vez (exigência do Android/Chrome). Arquivos: `manifest.webmanifest` (share_target) e `sw-compartilhar.js`.
  2. **Copiar e colar**: na Captura inteligente da S Pen, “Copiar”; aqui, botão **Colar** (pede permissão da área de
     transferência uma vez) ou tocar e segurar na área de colar → Colar.
  3. **Galeria**: “Print” → Escolher da galeria (pasta Capturas de tela).
- Telas do próprio Estúdio (prévia do pedido) continuam sendo copiadas direto, também no tablet, sem print.
- Captura de verdade no Android só com **aplicativo instalado** (Android nativo/TWA com MediaProjection): fora do escopo
  (exige app na loja/assinatura e manutenção). Fica registrado como alternativa futura, não implementada.

**Dell Inspiron 2 em 1 (Windows 11, toque)**: Chrome/Edge capturam a aba direto (“Capturar”, uma permissão) e recortam só o
sistema. Para outra janela/programa: **Win + Shift + S** e **Ctrl + V** aqui. Os alvos crescem quando se usa dedo ou caneta e
voltam ao normal com mouse/touchpad (o último ponteiro manda). Teclado: N navegar, D desenhar, C capturar, R região, P print,
A áudio, H barra, Ctrl+Z desfaz traço, Ctrl+V cola print, Esc fecha.

**Menos etapas**: print colado/compartilhado já abre no recorte → arrastar → “Recortar e marcar” (ou “Marcar a imagem
inteira”). A barra ganhou **Colar**, **Áudio** (um toque grava, outro para e anexa) e **Pedido** (com contador, abre para enviar).
Palma: depois da caneta, o toque não risca por 2 s; depois disso o dedo volta a desenhar (útil no 2 em 1).

**Limitações que permanecem (objetivas)**
1. Android: sem captura direta pelo navegador; o mínimo é 1 print + Compartilhar (2 toques).
2. Compartilhar → Solutions só aparece com o Estúdio adicionado à tela inicial; no Samsung Internet o suporte não é documentado pelo Google: testar (P-02).
3. Botão Colar depende da permissão do navegador; se negada, a área “tocar e segurar → Colar” resolve.
4. Captura da aba no Windows pede confirmação a cada captura (regra do navegador, não dá para dispensar).
5. Sistema isolado (MR, clientes): sem cópia direta; no computador vale “Capturar”, no tablet vale o print.
6. Site que proíbe abrir em quadro: só “Nova aba” + print.
7. Cópia direta da tela do Estúdio não reproduz vídeo, quadros internos nem fontes externas.
8. Na integração, o share_target precisa estar no manifest **do Estúdio** (escopo da raiz) — decisão do D7.

## 3. Arquivos

- `captura-core.js`: regras sem tela (endereço/isolamento, métodos, região, projeto/versão, navegar×desenhar, barra, pedido). Node e navegador.
- `captura-tela.js`: cópia da tela (mesma origem), captura da aba com recorte (getDisplayMedia + CropTarget quando houver), recorte, leitura de print.
- `index.html`: o protótipo. `?embutido=1` para rodar dentro do Estúdio.
- `captura-no-estudio.js`: ponte para a prévia integrada (aba “Navegar e capturar”, link do sistema publicado, captura → aba “Marcar alterações”, pedido → conversa).
- `manifest.webmanifest`, `sw-compartilhar.js`, `icones/`: receber o print pelo Compartilhar do Android (share target).
- `sistema-exemplo/`: sistema **fictício** (não é o MR nem cliente) com 3 páginas, uma sem meta de versão.
- No D6 (`../prototipo/index.html`): só foi **acrescentada** a mensagem `importar` (captura → revisão `CAP-…`). Nada do que foi aprovado mudou (27/27 testes de tela da etapa 3 continuam passando).

## 4. Integração (só depois da aprovação)

`../integracao/sol-v11-captura.patch`: +1 linha no `index.html`, logo depois da linha da etapa 3. O ensaio
`../integracao/ensaiar-sol-v11.sh` aplica as duas linhas numa cópia descartável do main e roda os testes do D7, da conta, do D6 e da captura.

## 5. Limites conhecidos

- O Chrome headless não tem tela: a captura da aba foi testada com um vídeo simulado (recorte conferido pixel a pixel). Falta o teste no Chrome real do computador (P-02).
- O Android não tem captura de tela pelo navegador: no tablet o caminho é o print (S Pen “Captura inteligente”, botões, ou colar).
- A cópia direta da tela não reproduz vídeos, quadros internos nem fontes externas: aparecem como áreas lisas.
- O Sistema MR isolado pode estranhar não ter acesso ao armazenamento do navegador. Precisa ser verificado sem alterar o MR (P-02).
