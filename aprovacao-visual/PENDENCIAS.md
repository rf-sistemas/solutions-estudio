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

## P-03 · Ditado com privacidade no aparelho real (delta do D4) — PENDENTE

**Situação:** aberto em 20/12/2026. Depende do D7 aplicar `integracao/sol-v11-ditado.patch`. Enquanto isso, dá para ver em `ditado/demonstracao.html`.
**Por que está pendente:** o Chrome headless não tem reconhecimento de voz; os testes simulam o navegador e conferem o que o Estúdio pede a ele
(`processLocally`, `available`, `install`) e quando cada aviso aparece. O que cada navegador real responde só se vê no aparelho.

| # | Passo | Esperado | Resultado |
|---|---|---|---|
| 1 | Dell, Chrome: tocar no microfone da conversa | “Ligar o ditado?”; nada é ouvido antes de escolher | ☐ |
| 2 | Dell, Chrome: “Ligar o ditado” | dita no aparelho, **ou** pergunta para baixar o pacote, **ou** avisa “a sua voz pode sair do aparelho” (anotar qual) | ☐ |
| 3 | Dell, Edge: o mesmo do passo 2 | idem, o aviso cita Microsoft (anotar qual caminho) | ☐ |
| 4 | Se pediu para baixar: “Baixar e ditar no aparelho” | baixa uma vez e dita sem aviso de serviço externo | ☐ |
| 5 | No aviso externo: “Não usar” | nada é ditado, aviso “Nada foi enviado” | ☐ |
| 6 | “Só desta vez”, fechar e reabrir o Estúdio, tocar de novo | pergunta de novo | ☐ |
| 7 | Botão direito (Dell) ou tocar e segurar (tablet) no microfone → “Desligar o ditado” | volta ao “Ligar o ditado?” | ☐ |
| 8 | Galaxy Tab, Chrome e Samsung Internet: passos 1, 2 e 5 | anotar o caminho de cada navegador | ☐ |
| 9 | Com o ditado desligado: gravar áudio nas abas de marcação e de captura | grava normalmente, sem aviso do ditado | ☐ |

Registrar: aparelho, sistema, navegador e versão, e qual caminho apareceu (local, baixar, externo).

## P-04 · Comparação visual no aparelho real (etapa 5) — PENDENTE

**Situação:** aberto em 20/12/2026. Etapa 5 aprovada; o teste real acontece com o pacote integrado pelo D7.
**Por que está pendente:** caneta e toque foram testados com os eventos reais do Chrome (pen, touch), mas não numa S Pen nem no touch do Dell.

| # | Passo | Esperado | Resultado |
|---|---|---|---|
| 1 | Galaxy Tab, S Pen: arrastar a divisória | acompanha a caneta, sem rolar a página | ☐ |
| 2 | S Pen: Comentar → desenhar um retângulo apoiando a palma | só a caneta desenha; o comentário fica na região | ☐ |
| 3 | Dedo: pinça para zoom e arrastar para mover | as duas versões andam juntas no Lado a lado | ☐ |
| 4 | Aprovar e pedir ajuste com o dedo | botões grandes, sem toque errado | ☐ |
| 5 | Dell 2 em 1: mouse, touchpad, dedo e caneta na divisória e nos atalhos (1, 2, 3, ← →, A, S) | todos funcionam | ☐ |
| 6 | Comparar dois prints reais do mesmo sistema (mesmo aparelho e zoom) | só o que mudou aparece destacado | ☐ |
| 7 | Relatório → Baixar e abrir no aparelho; Imprimir | antes/depois de cada alteração legíveis | ☐ |
| 8 | Estúdio integrado, Dell: Alt+C abre e fecha; Esc fecha; botão Tela cheia | cobre a tela toda; os painéis voltam como estavam | ☐ |
| 9 | Estúdio com login (modo real) | nenhuma tela ou pessoa fictícia; a decisão mostra os hashes da versão analisada no relatório | ☐ |

## P-05 · Anexos pelo canal real e no aparelho (etapa 6) — PENDENTE

**Situação:** aberto em 20/12/2026. Os adaptadores do D4 e do D8 foram testados como estão no código (D4 `be0b5be`, D8 `d65ff96`), com a
rota e o armazenamento simulados; o canal real ainda não está ligado na SOL (G-1/G-2, D7/D4).

| # | Passo | Esperado | Resultado |
|---|---|---|---|
| 1 | Com a rota do D4 no HML: enviar pela marcação imagem marcada + áudio + texto | a Joana vê a imagem, a transcrição e o texto; SHA-256 do servidor = `sha256` do pacote | ☐ |
| 2 | Captura com original + recorte + áudio no Dell e no Galaxy Tab | 3 anexos no pedido, recorte ligado à original | ☐ |
| 3 | Áudio gravado no Galaxy Tab (Chrome Android) e no Dell (Edge/Chrome) | tipo reconhecido (webm/mp4), duração certa | ☐ |
| 4 | Texto longo (mais de 4 000 caracteres) | mensagem + anexo `texto-completo.txt` com o texto inteiro | ☐ |
| 5 | Print grande (perto de 25 MB) e um acima | o primeiro vai; o segundo fica preservado com aviso | ☐ |

## P-06 · Produtividade no aparelho real (etapa 7) — PENDENTE

**Situação:** aberto em 20/12/2026; etapa aprovada e pacote definitivo pronto. Toque, caneta e pairar foram simulados no Chromium.
Os limites da palma (600 ms, 44 px, 1600 px², desde a correção E7-6) e do toque de 2/3 dedos (280 ms, 14 px de movimento, 10 px de
abertura da pinça, dedos até 260 px um do outro) precisam de calibragem nos aparelhos do Renato. Calibragem por aparelho, sem mexer no
código: `localStorage.setItem("sol-d6-palma", JSON.stringify({ LARGURA_PX: 40, AREA_PX2: 1400, JANELA_MS: 700 }))` e recarregar
(valores fora da faixa segura são ignorados).

**Preparação (antes do teste):**
- Galaxy Tab: Chrome atualizado; S Pen carregada; “Ações aéreas/pairar” da S Pen ligadas nas configurações do Android.
- Dell 2 em 1: Edge ou Chrome atualizado; caneta (se houver) pareada; modo tablet e modo notebook.
- Abrir: SOL com o patch (ambiente de teste do D7) → projeto → aba **Marcar alterações**; ou a cópia do ramo em
  `aprovacao-visual/prototipo/index.html?produtividade=1` (dados fictícios).
- Para medir: no console, `SolProdutividade.st` mostra `palmas` (toques ignorados) e `gestosFeitos` (desfazer/refazer por dedos).

| # | Aparelho | Passo | Esperado | Resultado |
|---|---|---|---|---|
| 1 | Galaxy Tab | Escrever uma frase com a S Pen apoiando a mão | só a caneta risca; a tela não anda | ☐ |
| 2 | Galaxy Tab | Apoiar a mão primeiro e depois encostar a caneta | a caneta desenha; a vista volta | ☐ |
| 3 | Galaxy Tab | Levantar a caneta e tocar com o dedo logo depois (< 1 s) | o toque é ignorado; depois de 1 s, o dedo move | ☐ |
| 4 | Galaxy Tab | Lupa (🔍) e pairar a S Pen sobre um botão pequeno | a lupa segue a ponta sem encostar | ☐ |
| 5 | Galaxy Tab | Toque rápido com 2 dedos, depois com 3 | desfaz, depois refaz; os números dos botões mudam | ☐ |
| 6 | Galaxy Tab | Pinça e arrasto com 2 dedos | zoom e movimento, sem desfazer nada | ☐ |
| 7 | Dell | Trocar Lupa para K em Atalhos; usar K; tentar L | K liga a lupa; L não faz nada | ☐ |
| 8 | Dell | Tentar a mesma tecla em duas ações e a tecla M | os dois são recusados com aviso | ☐ |
| 9 | os dois | Marcar 3 itens; N/B ou ◀ ▶; apagar o 2º | navega e centraliza; a numeração vira 1–2 | ☐ |
| 10 | os dois | Anotar com texto e áudio (aceitar o microfone) | áudio toca na lista; fica depois de recarregar | ☐ |
| 11 | os dois | Relatório → abrir o arquivo e imprimir | números, recortes, comentários e áudio legíveis; “não autoriza publicação” | ☐ |
| 12 | os dois | Sair e entrar com outra pessoa | os atalhos da primeira pessoa não aparecem (o Sair apaga) | ☐ |
| 13 | os dois | `localStorage.setItem("sol-d6-produtividade","0")` e recarregar | marcação das etapas 1–6, sem a camada | ☐ |
| 14 | Galaxy Tab | Sem a S Pen: pinça curta e rápida; mão apoiada + 1 dedo | nada é desfeito (E7-4, E7-5) | ☐ |
| 15 | os dois | Dedo normal depois de usar a S Pen (passado 1 s) | o dedo move/marca, não é tratado como palma (E7-6) | ☐ |
| 16 | os dois | Gravar várias anotações com áudio longo; recarregar | tudo volta; se faltar espaço, aviso antes de gravar (E7-2) | ☐ |
| 17 | os dois | Entrar com um login fora de `data-revisores` | marca e comenta, mas não aprova (C-1) | ☐ |

**Calibragem:** se houver palma que risca (item 1) ou dedo ignorado sem caneta perto, anotar o aparelho, o passo e o valor de
`SolProdutividade.st.palmas`; os limites ficam em `produtividade-core.js` (`PALMA`, `GESTO`) e o ajuste volta como delta.

## P-07 · Etapa 8 (marcações e voz viram demandas) no aparelho real — e o que ainda é simulado

Protótipo: `aprovacao-visual/demandas/index.html` (simulação, dados fictícios, nada é enviado). Roteiro em `demandas/PROPOSTA-ETAPA8.md`.

| # | Aparelho | Passo | Esperado | Resultado |
|---|---|---|---|---|
| 1 | os dois | Nova demanda com 1 observação; arrastar na tela para marcar outra | a nova região vira a observação seguinte | ☐ |
| 2 | os dois | Orientação de voz de verdade: 🎙 Gravar (se o microfone for liberado) ou 📁 Áudio do aparelho (gravador do tablet) | o áudio entra; trocar o áudio apaga a transcrição; a IA simulada devolve um texto genérico | ☐ |
| 3 | os dois | Consentimento “Agora não” | nada vai à IA; a orientação escrita segue | ☐ |
| 4 | os dois | “Só desta vez” e transcrever duas demandas | a segunda pede consentimento de novo | ☐ |
| 5 | os dois | Organizar, mudar a prioridade depois de aprovar | a aprovação cai; o Maestro não encaminha | ☐ |
| 6 | os dois | Fluxo até a entrega; Antes × depois; Pedir correção sem nota | pede a nota; com nota volta como rodada 2 | ☐ |
| 7 | Galaxy Tab | Tudo com o dedo e com a S Pen | botões alcançáveis, nada cortado no painel | ☐ |
| 8 | os dois | Trocar para Carla (leitura) e Bruno (desenvolvedor) | Carla não cria; Bruno não aprova | ☐ |

**Ainda simulado (depende de decisão da coordenação e do D4):** IAP real, Joana e Maestro reais, servidor C-2 (rota, tabelas e
chave de assinatura) e os dois pontos de compatibilidade do canal D4 descritos em `demandas/c2/CONTRATO-C2-APROVACOES.md`.
