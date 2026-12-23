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

## Ajustes do teste no Galaxy Tab S9 e da validação do D5 (22/12)

| Achado | O que mudou |
|---|---|
| Sinal negativo perdido (`-318,00` virava `318,00`) | `limpo()` guarda o sinal em todos os feitios (`-318,00`, `− 318,00`, `R$ -318,00`, `318,00-`, `(318,00)`). O traço também é procurado nos pontos da imagem: se está lá e o leitor não o disse, vira pergunta com as duas formas |
| Comparador que escondia o defeito | `medicao/comparar.js` não usa mais nada do produto; sinal, vírgula e símbolo contam |
| Menu ao lado contado como coluna | o que continua fora da tabela, em outro passo ou depois de uma divisa, não é coluna |
| Valores alinhados à direita | as colunas saem dos valores e cada título é ligado a uma só |
| Um círculo virava várias marcas | pedaços do traço e da borda do campo são juntados: uma marca, um lugar |
| Nome dos botões | o elemento é reconhecido como botão (fundo pintado ou texto centrado) e chamado pelo nome; nome fora do vocabulário vale se cinco leituras em tamanhos diferentes derem o mesmo, senão é perguntado |
| Opções falsas de bordas e divisórias | restos de borda não são oferecidos; borda colorida, etiqueta de situação e menu escuro não são marcas |
| Imagem de 12 MP | acima de 4,2 MP o trabalho é feito numa cópia menor, com a letra ainda legível; o resultado volta em pontos da original |
| Afirmação arriscada | códigos com sinais que se confundem (0/O, 7/T, 8/B) e imagem com letra menor que 5,2 pontos passam a perguntar |

## Medição (`saidas/`)

As telas são desenhadas por programa, com dados fictícios, e cada marca tem resposta certa conhecida. **As fotos de monitor são simuladas** (perspectiva, trama, reflexo, desfoque, ruído). “Errado” quer dizer que afirmou algo errado sem perguntar. Os dois códigos foram medidos com o mesmo comparador novo.

| Medição | Código | Marcas | Certo | Perguntou | Parcial | Não achou | Errado |
|---|---|---|---|---|---|---|---|
| **3ª, desenhos nunca vistos** (15 telas) | eb72241 | 436 | 46,6% | 37,6% | 4,6% | 3,7% | 7,6% |
| | **este** | 436 | **58,7%** | 30,0% | 3,4% | 3,7% | **4,1%** |
| 3ª, fotos de 12 MP (5 telas) | eb72241 | 35 | 0% | 42,9% | 2,9% | 0% | 54,3% |
| | **este** | 35 | **85,7%** | 11,4% | 2,9% | 0% | **0%** |
| Telas que reproduzem os achados do D5 (não inéditas) | eb72241 | 344 | 40,1% | 27,9% | 4,9% | 3,8% | 23,3% |
| | **este** | 344 | **53,2%** | 36,0% | 3,8% | 4,9% | **2,0%** |
| Conferidor do D5, sem alteração (72 marcas) | eb72241 | 72 | 47 | 12 | 3 | – | 3 e mais 7 com número de linha errado |
| | **este** | 72 | **52** | 14 (8 são divisas) | 5 | – | **0** e 1 com número de linha errado |

As telas da 3ª medição foram escritas depois do código congelado (`f1adece`) e medidas uma vez. Ela mostrou uma falha: menus escuros, botões e etiquetas coloridas tomados por marcas (83 vezes; 100 no eb72241). Isso foi corrigido depois, e nas mesmas telas caiu para 35, com todos os outros números iguais. Esse 35 não é medição inédita. As fotos de 12 MP foram medidas só no código congelado.

Na 3ª medição, do eb72241 para este código:

- coluna e valor certos: de 32,0% para 42,0%; errados: de 13,8% para 6,6%;
- nome do botão certo: de 43,2% para 64,9%; perguntado: de 51,4% para 31,5%;
- opções falsas ou repetidas: de 33 em 210 para 10 em 179; textos com resto de borda: de 10 para 0;
- sinal perdido numa resposta afirmada: de 2 para 0;
- tela nítida: de 5 erros para nenhum em 109 marcas; foto: 7,3%; inclinada: 3,7%; baixa resolução: 5,5%;
- **piorou:** seta na divisa afirmada numa linha só, de 0 para 3 em 80, todas em foto da mesma tela.

Medições anteriores, feitas com o comparador antigo, que escondia a perda do sinal: 1ª 19,9% e 2ª 4,7% de erro. Não servem para comparar com as de cima.

### Tempo com 12 MP (4000 × 3000, as três imagens do D5)

| | eb72241 | este |
|---|---|---|
| Preparar, uma por vez | 11,7 a 13,2 s | **3,4 a 4,6 s** |
| Preparar, três ao mesmo tempo | 12,0 a 14,5 s | **4,1 a 5,5 s** |
| Tabelas reconhecidas | 1 de 3 | **3 de 3** |

No computador de teste. Medir três ao mesmo tempo mudou pouco: a demora era do código. Em imagem comum, a leitura ficou mais lenta (mediana de 1,7 s para 2,8 s), porque agora confere mais. Na demonstração, que já reduz a foto para 2000 px, abrir e ler foi de 4,0 s para 5,7 s. Falta o tempo no Galaxy Tab.

Repetir, nesta pasta: `node medicao/medir.mjs ineditas3 --n 15 --semente 71`, `node medicao/medir.mjs ineditas3 --n 5 --semente 72 --so foto12` e `node medicao/medir.mjs d5 --n 12 --semente 5`.

## Testes (em `aprovacao-visual/`)

| Comando | Resultado |
|---|---|
| `node --test precisao/teste/interpretacao.test.cjs` | 27/27 |
| `node precisao/teste/interpretacao-tela.mjs` | 12/12 no Chrome |
| `node precisao/teste/imagem-certa.mjs` (U17) | 7/7; na main `4e078b9`, 1/7; na main com a correção, 7/7 |
| `node precisao/teste/mutacoes.mjs` | 50/50 pegas |

## Limites

- Demonstração usada no Galaxy Tab S9 físico em 22/12 e aprovada com ressalvas. Fotos reais de monitor, S Pen e Dell ainda não foram medidos: P-12 em `../../PENDENCIAS.md`.
- Em foto e em baixa resolução, cerca de 4 em cada 10 marcas viram pergunta. É proposital.
- Erros que ainda acontecem: palavra pouco comum com uma letra trocada (“Lilás” como “Litás”); valor com dígito a menos em foto; divisa afirmada numa linha só em foto muito inclinada.
- Marca da mesma cor da borda do campo, encostada nela, pode não ser achada.
- Em tabela com linhas de grupo ou subtotal, o número da linha pode divergir da contagem da pessoa; o nome da linha sai certo.
- Escrita à mão é localizada e ligada à marca, mas não é lida.
- O modelo do D1 não foi mexido: recebe a leitura como texto da mensagem.

## Teste físico de 23/12 (base 69a2785): o que mudou

- **O que é da tela e o que é da pessoa** (`tela-ou-marca.js`). Ícones em fileira, compromissos de agenda e pedaços de degradê saem da leitura. O que só *parece* da tela vira **possível marca**: aparece no fim da lista, com “É marca”, e nunca gera pergunta.
- **Botão na ponta da seta**. O botão é procurado nos pixels em volta da ponta, antes das tabelas e dos textos. Vale também quando a seta para antes de encostar. Se ela sai de um botão na direção do vizinho, pergunta com os dois.
- **Opções**. Leitura que não se parece com a melhor (“ÇA” ao lado de “vêr os textos e i”) e pedaços de uma ou duas letras não são oferecidos.
- **Janela de dúvidas**. “Nenhuma das opções” deixa valer só o ponto marcado. “Não é marca” tira a marca e as dúvidas dela; “É marca”, na lista, desfaz. Na dúvida entre duas marcas ou dois pedidos não há “Não é marca”, e “Nenhuma” mantém a dúvida aberta até a pessoa corrigir. Na conferência da inclinação, “Nenhuma” abre os quatro cantos. Um pedido escrito numa marca tirada continua no texto que segue.

Setas em botões, 3 formas de marcar por tela, prints fictícios de tablet:

| Conjunto | | certo | perguntou | errado | elementos da tela tomados por marca | opções falsas |
|---|---|---|---|---|---|---|
| Telas usadas para corrigir, seta encostada (48) | 69a2785 | 27,1% | 45,8% | 25,0% | 176 | 16 de 20 |
| | agora | 97,9% | 2,1% | 0 | 0 | 0 |
| As mesmas, metade das setas parando antes (72) | 69a2785 | 18,1% | 61,1% | 16,7% | 282 | 84 de 92 |
| | agora | 76,4% | 20,8% | 0 | 0 | 13 de 27 |
| **Desenhos nunca usados** (72) | 69a2785 | 86,1% | 11,1% | 0 | 48 | 4 de 8 |
| | 1ª medição | 83,3% | 12,5% | 1,4% (1) | 6 | 0 de 16 |
| | após corrigir esse erro | 83,3% | 13,9% | 0 | 6 | 0 de 18 |

Nos desenhos novos o acerto das setas **não melhorou** (dois a menos, que viraram pergunta); o ganho ali foi em marcas e opções falsas. Regressão igual ou melhor nas medições antigas: ineditas3 4,1% de erro, ineditas2 2,9%, ineditas 2,2%, d5 2,0%; validador do D5 com 52 certas e 0 erradas.

Limites conhecidos: seta da mesma cor do botão ou da borda dele; miniaturas muito coloridas (galeria) ainda podem virar marca; texto “Permitir” sem fundo em cima de uma tabela pode gerar pergunta de linha; em FOTO de um tablet sobra cerca de 1 elemento da tela por foto já marcada (23 em 24 fotos); na versão comprimida só a contagem de marcas foi medida.

Repetir: `node medicao/medir.mjs tablet --n 16 --semente 6 --so limpa --opcoes`, `… tablet --perto --n 24 --semente 21 …` e `… tablet2 --perto --n 24 --semente 401 …`.

## Parecer do D5 sobre o a33c9da (23/12): o que mudou

- **Nenhuma marca some calada.** Tudo o que a separação tira da leitura vai para a lista “Fora da leitura”, com um aviso fixo na tela e uma linha “Atenção” no texto enviado. Retângulos iguais da pessoa voltaram a ser lidos. Imagem que já chega marcada: antes de anexar, pergunta uma vez se é para ler as marcas.
- **Demanda só com leitura registrada e atual.** `aprovacao-core.js` guarda uma assinatura do que está marcado e respondido; marca nova, ajuste ou resposta vencem a leitura na hora. A tela de demandas não cria nem envia sem ela, e oferece “Ler as marcações agora” ali mesmo. Só arquivos do D6 foram mexidos; nada do D1. O `integracao/sol-v15-demandas.patch` **não** foi gerado de novo.
- **Divisória não é alvo nem opção**, e **ponta entre dois lugares pergunta com os dois** (`entreDois`): fio entre ações, vão entre botões, botões colados, escolhas empilhadas.
- **Várias ações numa moldura** (`acaoDaBarra`), **janela de escolhas e cartão com ações** (`semTabelasFalsas`): deixam de ser lidos como um botão só ou como tabela.
- **Letra no lugar de número** (O/0, I/1): confirma em vez de afirmar. Print sem linhas não pergunta mais se está reto.
- **Imagem comprimida** (JPG, como a que passa por aplicativo de mensagem). Seta pequena ou desbotada demais para ser lida sozinha fica em “Fora da leitura”, com aviso e “É marca” (`apagadas`). Palavra amarela em aviso escuro não é mais tomada por destacador.

Ferramentas do próprio D5, nas telas dele:

| | a33c9da | agora |
|---|---|---|
| Validador, 90 marcas | 55 certas, 20 perguntas, 1 parcial, 14 erradas | 67 certas, 22 perguntas, 1 parcial, **0 erradas** |
| Marcas que sumiam sem aviso | 15 | 0 |
| Marcas falsas em 16 telas limpas | 6 | 0 |
| Ponta entre dois elementos (392 posições) | não perguntava sempre pelos dois | 392 perguntam com os dois |

Setas em telas de tablet, 72 marcas por conjunto:

| Conjunto | | certo | perguntou | não achou | errado |
|---|---|---|---|---|---|
| Desenhos nunca usados, 1ª leva (`tablet3`) | a33c9da | 36,1% | 25,0% | 4,2% | 34,7% |
| | **1ª medição** | 30,6% | | | **34,7%** |
| | após corrigir | 55,6% | 40,3% | 4,2% | 0 |
| Desenhos nunca usados, 2ª leva (`tablet4`) | a33c9da | 61,1% | 13,9% | 0 | 25,0% |
| | **1ª medição** | 51,4% | 26,4% | 0 | **22,2%** |
| | após corrigir | 73,6% | 26,4% | 0 | 0 |
| Telas já conhecidas (`tablet --perto`) | a33c9da | 76,4% | 20,8% | 2,8% | 0 |
| | agora | 72,2% | 25,0% | 2,8% | 0 |
| Telas já conhecidas (`tablet2`) | a33c9da | 83,3% | 13,9% | 2,8% | 0 |
| | agora | 75,0% | 22,2% | 2,8% | 0 |

**Como ler estes números.** O que vale para uma tela nova é a linha “1ª medição”: em desenho nunca visto, cerca de 1 seta em cada 4 ou 5 ainda pode apontar o lugar errado. O zero depois de corrigir só diz que aqueles desenhos foram resolvidos. Nas telas conhecidas há mais perguntas que antes, porque o vão entre dois botões agora pergunta de propósito.

O comparador foi corrigido depois da 1ª medição da 2ª leva: ele contava como erro a resposta “linha de Luva, valor Remover” para o botão Remover da Luva. Os arquivos `medicao-tablet4-inedita*.txt` guardam a saída original (37,5% no a33c9da e 30,6% no novo); a tabela acima usa a contagem corrigida nas duas versões, com 9 e 6 marcas reclassificadas.

Em JPG de qualidade 80 (`medicao-tablet-jpeg.txt`, 96 telas com uma marca): 13 marcas sumiam caladas no a33c9da e agora nenhuma; 15 ainda dependem de a pessoa tocar em “É marca”. Coisas da tela tomadas por marca: 21 antes, 10 agora, todas no mapa de rota.

Limites: seta que encosta num traço da tela da mesma cor (rota de um mapa) se junta a ele, e a leitura mostra o traço, não a seta; fio entre ações só é visto quando há contraste; moldura muito larga (mais de 40 letras de altura) com ações sem fio não é dividida; a troca O/0 não é percebida em fonte de largura fixa. Nenhum print real do aparelho foi recebido.

Repetir: `node medicao/medir.mjs tablet3 --perto --n 24 --semente 733 --so limpa --opcoes` e `… tablet4 --perto --n 24 --semente 912 …`.
