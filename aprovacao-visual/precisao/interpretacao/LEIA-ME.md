# Interpretação de imagens · Demanda 20 · etapa seguinte à SOL20-BOTAO-01

Módulo do D6. Ramo `claude/d6-interpretacao-imagens`, a partir de `42b8116`. Desligado por padrão. Só dados fictícios. Sem IA paga, sem rede.

## O que faz

1. **Endireita** a imagem inclinada ou a foto em perspectiva antes de ler. As coordenadas voltam sempre na imagem original.
2. **Acha** tabelas (com ou sem divisas), linhas, colunas, campos, botões, e onde cai a ponta da seta ou o contorno.
3. **Lê o texto** do lugar marcado no próprio aparelho (Tesseract em WebAssembly, 5,3 MB no repositório). Cada texto é lido três vezes (cinco, se for pequeno) e só é afirmado quando as leituras concordam.
4. **Pergunta** quando há dúvida: mostra o recorte ampliado, as opções desenhadas na imagem e um campo para escrever o certo. Com dúvida aberta, nada é anexado nem vira demanda.
5. **Quatro cantos:** em foto difícil, a pessoa marca os cantos da tela com o dedo, a caneta, o mouse ou o teclado.

## Como ligar e desligar

- Protótipo: `prototipo/index.html?precisao=2`. `?precisao=1` continua só com posições, como na entrega anterior.
- Demonstração: `node precisao/interpretacao/gerar-demonstracao.mjs <destino.html>` (arquivo único, abre sem internet; não vai para o repositório pelo tamanho).
- A demonstração tem uma faixa de guia embaixo (exemplos, “Ler marcas”, “Usar minha foto”). Ela só existe na demonstração. A foto do aparelho é reduzida para 2000 px no maior lado.
- Estúdio: `../integracao/ligar-interpretacao-no-estudio.patch` (1 linha do `index.html` da raiz, que é do D7). **Não aplicado**, e só depois do ramo.
- Desligar num aparelho: `localStorage` `sol-d6-precisao` = `0`.
- Sem os arquivos do leitor, ou sem suporte do navegador, a tela segue sozinha pelas posições.

## Medição (`saidas/`)

As telas são desenhadas por programa, com dados fictícios, e cada marca tem resposta certa conhecida. **As fotos de monitor são simuladas** (perspectiva, trama, reflexo, desfoque, ruído). “Errado” quer dizer que afirmou algo errado sem perguntar.

| Medição | Marcas | Certo | Perguntou | Parcial | Não achou | Errado |
|---|---|---|---|---|---|---|
| 1ª, desenhos nunca vistos (18 telas) | 537 | 38,7% | 30,4% | 9,7% | 1,3% | **19,9%** |
| 2ª, outros desenhos nunca vistos (24 telas) | 681 | 43,5% | 41,9% | 7,2% | 2,8% | **4,7%** |
| Final a, dados novos nos desenhos da 2ª (18 telas) | 521 | 39,7% | 44,1% | 9,6% | 1,7% | **4,8%** |
| Final b, dados novos nos desenhos da 1ª (12 telas) | 359 | 52,1% | 34,5% | 9,2% | 3,1% | **1,1%** |

As duas primeiras são o primeiro contato do código com aqueles desenhos; depois delas o código foi corrigido, por isso não se repetem.
As duas finais usam o código desta entrega; depois delas só entrou a correção do botão contado duas vezes, que não mudou a leitura em nenhuma das 36 imagens conferidas. Somadas: 880 marcas, 29 erradas (3,3%). Por tipo de imagem: nítida 0 de 219, inclinada 8 de 223, foto 18 de 220, baixa resolução 3 de 218.
Para um desenho de tela novo, a referência honesta é a 2ª medição: 4,7%.

- Seta na divisa entre duas linhas: nas finais, 144 setas, nenhuma afirmada errada; 141 viraram pergunta e 3 não foram achadas.
- Ponta da seta já desenhada no print: erro mediano de 2 px, 90% até 6 px, com casos isolados bem piores (69 px).
- Coisa da tela tomada por marca: 109 vezes nas finais. “Não é marca” tira na hora.
- Tempo: cerca de 1 s para preparar e 1 s para ler, no computador de teste sem outra carga. Não medido no Galaxy Tab.

Repetir: `node medicao/medir.mjs ineditas2 --n 18 --semente 51` e `node medicao/medir.mjs ineditas --n 12 --semente 52`, nesta pasta.

## Testes (em `aprovacao-visual/`)

| Comando | Resultado |
|---|---|
| `node --test precisao/teste/interpretacao.test.cjs` | 14/14 |
| `node precisao/teste/interpretacao-tela.mjs` | 12/12 no Chrome |
| `node precisao/teste/imagem-certa.mjs` (U17) | 7/7; na main `4e078b9`, 1/7; na main com a correção, 7/7 |
| `node precisao/teste/mutacoes.mjs` | 37/37 pegas |

## Limites

- Fotos reais de monitor, Galaxy Tab, S Pen e Dell ainda não foram testados: P-12 em `../../PENDENCIAS.md`.
- Quase metade das marcas em foto e em baixa resolução vira pergunta. É proposital.
- Erros que ainda acontecem: valor lido sem a pontuação (“44.787,42” como “4478742”); linha contada com um a menos quando a primeira linha não é reconhecida; coluna vizinha; letra trocada em código curto (“S21” como “ses”).
- Escrita à mão é localizada e ligada à marca, mas não é lida.
- O modelo do D1 não foi mexido: recebe a leitura como texto da mensagem.
