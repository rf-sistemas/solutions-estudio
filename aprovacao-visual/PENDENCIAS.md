# Pendências do D6 · Demanda nº 20

## P-01 · Teste da S Pen num Galaxy Tab real — PENDENTE

**Situação:** aberto desde 20/12/2026. Não bloqueia a integração, mas precisa ser feito antes de considerar o uso com S Pen homologado.
**Por que está pendente:** o Chrome headless simula caneta com pressão (testado: T06), mas **não simula** a ponta de borracha nem o botão lateral da S Pen, nem a rejeição de palma real.
**Quem faz:** um humano com um Galaxy Tab (S9 ou similar) e S Pen. **Onde:** a SOL v11 integrada (ou `aprovacao-visual/prototipo/index.html`) no Samsung Internet e no Chrome do tablet.

| # | Passo | Esperado | Resultado |
|---|---|---|---|
| 1 | Abrir a tela, tocar “Marcar alterações” | ferramentas aparecem; botões com 46 px | ☐ |
| 2 | Escrever com a S Pen variando a força | traço mais fino com pouca força e mais grosso com muita | ☐ |
| 3 | Apoiar a palma na tela enquanto escreve | a palma não risca nem move a imagem | ☐ |
| 4 | Depois de usar a caneta, arrastar com 1 dedo | a imagem se move (aviso “S Pen detectada”) | ☐ |
| 5 | Pinça com 2 dedos | amplia e reduz sem riscar | ☐ |
| 6 | Segurar o botão lateral e passar sobre um traço | apaga o traço (borracha) | ☐ |
| 7 | Ponta de borracha (se a caneta tiver) | apaga o traço | ☐ |
| 8 | Desfazer e refazer pelos botões | volta e refaz o traço/borracha | ☐ |
| 9 | Texto com o teclado da tela | o texto aparece no ponto tocado | ☐ |
| 10 | Gravar áudio na conversa | pede o microfone, grava, toca na conversa | ☐ |
| 11 | Girar para retrato | lado a lado fica um em cima do outro; painel vira gaveta | ☐ |
| 12 | Fechar e reabrir a aba no meio de um texto | o rascunho volta | ☐ |

Registrar: modelo do tablet, versão do Android/One UI, navegador e versão, e uma foto ou gravação de tela de cada falha.

## P-02 · Captura no aparelho real e Sistema MR isolado (etapa 4) — PENDENTE

**Situação:** aberto em 20/12/2026, depende da aprovação da etapa 4. Não altera o Sistema MR: só abre e observa.
**Por que está pendente:** no Chrome headless não há tela; a captura da aba foi testada com um vídeo simulado (recorte conferido pixel a pixel). O MR isolado (sem acesso ao armazenamento do Estúdio) não foi aberto nos testes.

| # | Passo | Esperado | Resultado |
|---|---|---|---|
| 1 | Computador, Chrome: Prévia de um projeto → “Abrir o sistema publicado” | abre na aba “Navegar e capturar”, selo “isolado” | ☐ |
| 2 | “Capturar” | o Chrome pede para compartilhar esta aba; a imagem é só o sistema, sem a barra | ☐ |
| 3 | Sistema MR aberto isolado: entrar e navegar 3 telas | o MR funciona (se não, anotar a mensagem: o caminho vira “Nova aba” + print) | ☐ |
| 4 | Galaxy Tab: “Capturar” | aviso “use Importar print”; o seletor abre | ☐ |
| 5 | Galaxy Tab: S Pen “Captura inteligente” de uma região e colar/escolher | o print entra com projeto e versão do Estúdio | ☐ |
| 6 | Galaxy Tab: Desenhar com a S Pen apoiando a palma | só a caneta risca | ☐ |
| 7 | Enviar para marcação e enviar o pedido com áudio | revisão CAP na aba “Marcar alterações”; pedido na conversa | ☐ |
| 8 | Galaxy Tab: adicionar à tela inicial; print → Compartilhar → Solutions (Chrome e Samsung Internet) | abre no recorte, com o print | ☐ |
| 9 | Galaxy Tab: Captura inteligente → Copiar → botão Colar | pede permissão uma vez; abre no recorte | ☐ |
| 10 | Dell 2 em 1: Capturar (Chrome e Edge), Win+Shift+S → Ctrl+V, desenhar com dedo e com caneta | captura recortada; alvos grandes no toque, normais no touchpad | ☐ |
