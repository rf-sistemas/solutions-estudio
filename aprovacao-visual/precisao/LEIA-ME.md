# Leitura precisa das marcações · Demanda 20 · SOL20-BOTAO-01

Módulo do D6. Ramo `claude/d6-precisao-marcacoes`, a partir da main `4e078b9`. Desligado por padrão. Dados só fictícios.

## O que faz

- **Seta:** coordenada exata da ponta e do início, direção, e a linha e a coluna da tabela (ou o botão) onde a ponta caiu.
- **Círculo, retângulo e destacador:** caixa, centro, e quais linhas ou elementos eles cobrem.
- **Texto:** é ligado à marca mais próxima. Na seta, conta principalmente o início dela, onde se costuma escrever.
- **Caneta:** seta desenhada em vários traços é lida como uma seta só; volta fechada é lida como círculo ou retângulo.
- **Print que já veio marcado:** o botão “Ler marcas do print” acha as marcas pela cor. “Não é marca” tira o que não for.
- **Destacador:** ferramenta nova (tecla D), transparente. **Ajuste fino:** move a ponta 1 px por toque, pelas setas do teclado ou pelos botões.

A leitura é feita pelos pixels, no próprio aparelho: sem IA, sem rede e sem custo.

## Quando pergunta

Com dúvida aberta, “Enviar imagem marcada”, “Imagem marcada”, “Enviar” (com imagem) e “Solicitar ajustes” esperam a resposta, e a observação não vira demanda.
A resposta fica no registro com autor e hora. Mexer na marca faz a pergunta voltar.

| Tipo | Quando |
|---|---|
| `entre_linhas` / `entre_colunas` | a ponta está perto da divisa (20% da altura da linha, de 3 a 14 px, mais a incerteza da marca); a divisa de coluna só é perguntada quando a seta vem na vertical |
| `alvo_parcial` | a marca pega parte de mais de um lugar |
| `seta_ou_marca` | a seta parou num lugar, mas segue na direção de outra marca |
| `sem_ponta` | traço reto sem ponta clara |
| `sem_alvo` / `fora` | a ponta não encosta em nada, ou saiu da imagem |
| `texto_dividido` | o texto está à mesma distância de duas marcas |
| `texto_diverge` | o texto cita uma linha e a marca está em outra |
| `pedidos_opostos` | “remover” e “manter” no mesmo lugar, por exemplo |

## Como ligar e desligar

- Demonstração: abrir `demonstracao.html` (arquivo único, funciona sem internet).
- Protótipo: `prototipo/index.html?precisao=1`.
- Estúdio: `integracao/ligar-no-estudio.patch` (1 linha do `index.html`, que é do D7). **Não aplicado.**
- Desligar num aparelho: `localStorage` `sol-d6-precisao` = `0`. Desligar para todos: tirar `data-precisao="1"`.
- Voltar atrás por completo: `git revert` do commit do ramo. As revisões salvas continuam abrindo; o destacador só é entendido por esta versão ou por uma mais nova.

## O que sai para quem executa

A mensagem leva a leitura em texto, à vista. A ponte emite `d6:leitura` (formato `sol.leitura-marcacoes/1`) com `itens`, `conflitos`, `esclarecidos` e `pronto`.
Só `pronto: true` pode ser executado. `publicacao_autorizada` é sempre `false`. O modelo do D1 não foi mexido: hoje ele recebe a leitura como texto da mensagem.

## Correção separada: imagem trocada na main

Na main `4e078b9`, a tela guarda as imagens pelo número da versão (`V-0001`), que se repete em cada revisão. Com duas capturas seguidas, a segunda
mostra e **anexa a imagem da primeira**. A correção está em `integracao/correcao-imagem-trocada.patch` (só `prototipo/index.html`, do D6) e aplica sozinha na main, sem o resto do ramo.
Desde a etapa de interpretação ela cobre também: trocar de tela no instante de anexar, anexo e áudio que iam para a tela errada, e duas capturas ao mesmo tempo.
Prova: capturas vermelha e azul seguidas; na main a segunda anexa vermelho, com a correção anexa azul. Teste U17.

## Testes (`saidas/`)

| Comando (dentro de `aprovacao-visual/`) | Resultado |
|---|---|
| `node --test precisao/teste/leitura.test.cjs` | 23/23 |
| `node precisao/teste/tela.mjs` | 18/18 no Chrome |
| `node precisao/teste/bateria.mjs` | 73/73 leituras; 2.087 posições de seta, 0 linhas erradas; 240/240 telas variadas |
| `node precisao/teste/prints-d1.mjs` | 4/4 prints fictícios do D1, só lidos |
| `node precisao/teste/mutacoes.mjs` | 37/37 pegas |

`bateria.html` mostra as cenas desenhadas com o resultado de cada uma.

`node precisao/teste/imagem-certa.mjs` prova a correção: 7/7 no ramo, 1/7 na main, 7/7 na main com o patch.

Leitura de textos, imagens inclinadas e fotos: `interpretacao/LEIA-ME.md`.

## Limites

- Em `?precisao=1`, não lê o que está escrito na tela. Diz o número da linha e as coordenadas, nunca o nome que está nela.
- Escrita à mão é localizada e ligada à marca, mas o conteúdo não é lido.
- No print já marcado, a ponta da seta sai com erro de até 2,4 px na bateria. Marca reta muito fina (menos de 2,6 px) é tomada por parte da tela. Marcas da mesma cor que se tocam podem virar “traço livre”.
- Pedidos opostos são reconhecidos por uma lista de verbos; uma contradição escrita de outro jeito pode passar.
- A tela “Navegar e capturar” ainda não tem o destacador na barra dela.
- A bateria usa imagens fictícias. Galaxy Tab, S Pen e Dell foram só simulados no tamanho de tela: P-11 em `../PENDENCIAS.md`.
