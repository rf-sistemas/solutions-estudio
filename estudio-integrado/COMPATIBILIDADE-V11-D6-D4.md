# Compatibilidade da versão integrada com a SOL v11, o D6 e o D4 (Demanda nº 20, aprovação visual, D8)

Base conferida: SOL v11 publicada no `main` @**418354e** · D6 @**e94c52e**, atualizado para a etapa 4 @**1505aae** (seção 5) e para o código definitivo @**1922bd5** com o guia @**a8471a0** (seção 6) (`claude/d6-aprovacao-visual`) · D4 @**c047563** (`claude/d4-joana-estudio-maestro`). Não há commit do D4 posterior ao c047563 em nenhum ramo do repositório (conferido em 20/12/2026, 17:40 UTC).
Nenhum arquivo do D4, D6 ou D7 foi alterado. Sem merge, implantação ou despesa.

## 1. SOL v11 @418354e

| Conferência | Resultado |
|---|---|
| Estilo (`<style>`) da v11 × v10 (ec0bc55) × `sol-v10.css` | **idênticos byte a byte** (SHA-256 f0b13bcd…; teste E01) |
| Painéis do D7 publicados na v11 × 57d6a35 | **mesmos bytes** (`paineis/estudio-paineis.js/.css`; conferido pelo blob do git na montagem da prévia) |
| Estrutura de tela que o D7 espera (`.app`, `#lado`, `.chatcol`, `#devp`, `#btDev`) | presente (E09) |
| O que a v11 não tem da v10 do D1 | a rota SOL → PTS e a trava `SOL_PUBLICACAO_LIGADA=false`. A versão integrada não depende delas: nela **publicar não existe** |

**Adaptação feita:** os painéis do D7 ficam **ligados por padrão**, como na v11 (antes só com `?paineis=d7`). `?paineis=0` mostra o leiaute sem painéis. Rodapé e versão passam a "SOL v11 · versão integrada".

## 2. D6 @e94c52e

| Conferência | Resultado |
|---|---|
| Teste de integração do D6 contra o núcleo atual do D8 (2bace24) | **8/8** (`saidas/d6-integracao-contra-d8.txt`) |
| Ponte do D6 (`d6-no-estudio.js`) dentro da versão integrada | aba "Marcar alterações" do próprio D6 no painel `#devp`, junto com os painéis do D7 (E12, imagem 08) |
| Repetição de componente | **havia uma**: a tradução dos eventos do D6 em `encaixe-d6.js` repetia o `adaptador-d8.js` do D6. **Retirada.** |
| Conflito de nome | a ponte do D6 chama `window.bolha("cliente", texto)`; a função interna de mesmo nome da versão integrada foi renomeada (`bolhaHtml`) |

**Adaptações feitas (só do lado do D8):**
1. `encaixe-d6.js` só carrega os arquivos do D6 (`?d6=1`) e converte as intenções do `AdaptadorD8.planoD8` do D6 em ações da fila de saída do D8 (`paraFila`). Só `pedirCorrecao` e `registrarTeste` passam; `aprovar`/`publicar` são recusados. **Desligado** (`LIGADO=false`): o plano é mostrado, nunca executado.
2. Mensagem com imagem marcada vinda do D6 vira mensagem da fila de saída (com chave: não duplica, sobrevive a queda e recarga).
3. A prévia leva os arquivos do D6 do commit e94c52e, sem mudança (blob conferido).

Pendências do D6 já atendidas no núcleo do D8: campo de anexos no trabalho (`anexar`, SHA-256). Continua pendente (D6/D8, depende de autorização): armazenamento real das imagens.

## 3. Contratos `sol.canal-joana/1` (D8) × `estudio.joana/1` (D4)

O `sol.canal-joana/1` foi só um contrato **visual** provisório. O `estudio.joana/1` do D4 é o contrato do canal. **Prevalece o do D4**; o do D8 passa a ser a camada de tela sobre ele.

| Ponto | `sol.canal-joana/1` (D8) | `estudio.joana/1` (D4) | Adaptação no D8 |
|---|---|---|---|
| Forma | adaptador `estado()`, `enviar()`, `novidades()` | rota HTTP `/estudio/v1/pedidos…` + cliente `criarCliente` (`enviarPedido`, `retomar`, `enviarMensagem`, `pedirCorrecao`, `acompanhar`) | usar o cliente do D4 como está |
| Unidade da conversa | pessoa + projeto; a demanda nasce depois | o **pedido** (com protocolo) nasce na 1ª mensagem; a conversa fica dentro dele | 1ª mensagem do projeto = `enviarPedido`; as seguintes = `enviarMensagem(protocolo)` |
| Protocolo | `AGD-20261221-0001` (sigla + sequência, do núcleo) e `JOA-…` por mensagem | `DEM-AAAAMMDD-XXXXXXXX` (determinístico pelo `pedido_id`) | mostrar o `DEM-…` do D4; o número do núcleo fica interno |
| `pedido_id` | `ped-` + 6 a 40 [a-z0-9] | `ped-` + 24 hex | **feito**: a tela gera `ped-` + 24 hex (aleatório ou derivado da proposta) |
| Chave das mensagens | `[A-Za-z0-9_-]{8,80}` por ação | `idem` = `msg-`/`cor-` + 24 hex; mesmo texto em 2 min = mesma mensagem | o cliente do D4 gera; a fila do D8 continua para ordem, teste e aprovação |
| Anexos e prints | na mensagem (`anexos[]` com SHA-256) | corpo fechado `{idem, texto}`: **sem anexo** (L8 do D4) | até haver armazenamento por demanda: o hash vai no texto. Pedido ao D4/Renato |
| Proposta da Joana | `sugestao {titulo, descricao, criterios[]}` → botão "Transformar em demanda" | resposta só em texto | critérios de aceite ficam no formulário da pessoa. Campo `sugestao` opcional: pedido ao D4 |
| Situação | canal `ao_vivo`/`assincrono`/`indisponivel`; mensagem `na_fila`/`recebida`/`respondida` | por pedido: `recebido` → `aguardando_joana` → `em_conversa` → `encaminhado` → `em_execucao` → `impedido`/`entregue` → `correcao_solicitada` | adotar a tabela de estados do §3 do contrato do D4; o canal real é sempre assíncrono |
| Novidades | `novidades({desde})` | `GET …/{protocolo}?desde=seq`, a cada 15 s | igual (cursor por `seq`) |
| Teste humano | `registrarTeste` no núcleo | mensagem `[TESTE HUMANO] …` | o resultado vai às duas: núcleo (D8) e canal (texto) |
| Painel do D7 | não previsto | `postMessage` `sol-d4-joana`, origem fixa | sem mudança: a conversa já mora no painel `.chatcol` |
| Aprovar / publicar | fora do canal | fora do canal | igual |

## 4. Adaptações que aguardam a aprovação visual do Renato

1. Ligar o cliente do D4 (`nucleo/cliente-estudio.mjs`, sem cópia) na conversa da tela: 1ª mensagem cria o pedido, as seguintes vão para o protocolo.
2. Ligar o plano do D6 (`LIGADO=true` em `encaixe-d6.js`).
3. Integração definitiva na SOL (arquivo principal do D7; linha do D6 em `sol-v11-d6.patch`, aplicada pelo D7).

Pedidos aos responsáveis (não feitos pelo D8): anexo por demanda no canal (D4, L8) e `sugestao` estruturada opcional na resposta da Joana (D4).

## 5. Complemento: D6 etapa 4 @1505aae (navegar e capturar)

Conferido em 20/12/2026. Os topos dos ramos continuam: `main` 418354e, D6 1505aae, D4 c047563.

**O que o D6 mudou em relação ao e94c52e:** pasta nova `aprovacao-visual/captura/` (`captura-core.js`, `captura-tela.js`, `index.html`, `captura-no-estudio.js` e um sistema fictício em `sistema-exemplo/`); `prototipo/index.html` passa a aceitar a mensagem `importar` (cria a revisão `CAP-xxxx` e confere o SHA-256 da imagem); `integracao/sol-v11-captura.patch` propõe uma linha de script na SOL. `adaptador-d8.js` e `d6-no-estudio.js` não mudaram.

**Compatibilidade com a interface integrada:** compatível, sem alterar arquivo do D6.

| Ponto | Resultado | Prova |
|---|---|---|
| Ponte da captura carrega junto com a do D6 (`?d6=1`) | aba “Navegar e capturar” depois de “Marcar alterações” | E13 |
| Contexto do projeto (`E.projeto`, `E.projetos`) que a ponte lê da SOL v11 | o D8 fornece só leitura, a partir do projeto aberto | E13 |
| “Abrir o sistema publicado” abre dentro do Estúdio | sim, em quadro isolado (sem `allow-same-origin`) | E13, foto 09 |
| Captura vai para a marcação do D6 | revisão CAP-0001 criada, SHA-256 conferido pelo D6 | E13, foto 10 |
| Pedido com imagem vira mensagem da fila do D8 | imagem guardada como anexo (SHA-256 igual), sem duplicar, nada aprova nem publica | E13 |
| Testes do próprio D6 contra o núcleo do D8 | integração 8/8, núcleo e captura 41/41, e2e da captura 17/17 | `saidas/d6-1505aae-*.txt` |
| Suítes do D8 | e2e 13/13, integrado 15/15, fluxo 22/22, mutações 16/16 e 14/14, simulação 100/100, e2e da missão 1 10/10 | `saidas/` |

**Adaptações feitas só do lado do D8:** `encaixe-d6.js` carrega também `captura-no-estudio.js` (opcional, ainda com `?d6=1`); `estudio-integrado.js` fornece o `E` de leitura, mostra o link “Abrir o sistema publicado” (aponta para o sistema fictício do D6) e transforma as imagens do pedido em anexos reais; `bin/montar-previa.mjs` monta a prévia com os arquivos do D6 em 1505aae, conferindo o hash de cada um.

**Limites (do próprio D6):** Chrome sem interface não captura a aba de verdade (o teste usa imagem sintética); Android não tem captura de aba, então no tablet vale o print; o áudio do pedido fica no D6 até haver armazenamento por demanda (pedido ao D4, L8). Na integração definitiva, o `E` passa a ser o da própria SOL e a linha do `sol-v11-captura.patch` é aplicada pelo D7, depois da aprovação visual.

## 6. Compatibilidade final: D6 1505aae → 1922bd5 (guia consolidado a8471a0)

Conferido em 20/12/2026. Topos: `main` 418354e, D6 a8471a0 (código igual ao 1922bd5; o a8471a0 só muda documentos e saídas), D4 c047563.

**Delta do D6:** só a pasta `captura/`. Novos `manifest.webmanifest` (share_target), `sw-compartilhar.js` e `icones/`; `index.html` ganhou a folha “Trazer o print”, os botões Colar, Áudio e Pedido na barra, “Marcar a imagem inteira” e “Recortar e marcar”, perfil do aparelho (computador, 2 em 1, tablet) e palma por 2 s; `captura-core.js` ganhou `perfilEquipamento`, `tocarRisca` e `desfez`; `captura-no-estudio.js` só acrescenta `clipboard-read; clipboard-write` no quadro. Marcação, ponte da marcação e adaptador do D8 não mudaram.

| Ponto pedido | Resultado na interface integrada | Prova |
|---|---|---|
| 1. Print compartilhado no Android | rota do D6 funciona servida pela prévia: o print chega por `Compartilhar → Solutions`, abre no recorte, com o texto, e não sai do aparelho. **No Estúdio instalado** o share_target precisa ir para o manifest e o service worker da raiz, decisão do D7 (`ENTREGA-D7.md` do D6); o D8 não cria manifest nem service worker para não repetir. Até lá, o print compartilhado abre na página da captura, fora da conversa. | E16, foto 15 |
| 2. Colagem e importação | folha “Trazer o print” com as rotas do aparelho; print colado abre no recorte; “Marcar a imagem inteira” cria a revisão CAP na marcação do D6 com o SHA-256 do print | E14, fotos 11 e 12 |
| 3. Barra móvel e ferramentas | Colar, Áudio e Pedido presentes; a barra fica inteira dentro da área do sistema, oculta e volta; compacta no painel estreito | E14, E15 |
| 4. Pedido e anexos | pedido com print e áudio vira UMA mensagem da fila: print como anexo (SHA-256 igual), áudio indicado no texto; limites iguais (10 anexos, 25 MB); nada aprova nem publica | E14, foto 13 |
| 5. Painéis existentes (D7) | com os painéis (padrão) em tablet 800×1280 com toque e sem painéis (`?paineis=0`) no computador: aba ativa, sistema isolado, quadro e barra inteiros | E09, E10, E15, foto 14 |

**Testes:** D8 e2e 16/16 (E14–E16 novos), integrado 15/15, fluxo 22/22, mutações 16/16 e 14/14, simulação 100/100, e2e da missão 1 10/10. D6 em 1922bd5 contra o núcleo do D8: integração 8/8, núcleo e captura 43/43, e2e da captura 22/22 (`saidas/d6-1922bd5-*.txt`).

**Ajustes só do D8:** prévia montada com os arquivos do D6 em 1922bd5 (conferido igual ao a8471a0), incluindo manifest, service worker e ícones; hashes longos quebram dentro do balão da conversa; topo cabe no tablet de 800 px; nome do anexo sem extensão duplicada.

**Continua aberto:** share_target no manifest da raiz (D7); áudio guardado por demanda (D4, L8); testes reais P-01 e P-02 com o Renato (Galaxy Tab e Dell 2 em 1); integração definitiva depois da aprovação.
