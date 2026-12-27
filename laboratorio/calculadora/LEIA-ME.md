# Calculadora simples (laboratório)

Prévia da ordem ORD-20261227-17Z976Y7 (tarefa TSK-20261227-SM7CNM), corrigida na ORD-20261227-V95FHELA. Um arquivo só, sem rede e sem dependências.

- **Ver:** abrir `index.html` no navegador.
- **Usar:** pelos botões ou pelo teclado (números, vírgula ou ponto, `+ - * /`, Enter ou `=`, Backspace apaga, Esc limpa).
- **Contas em sequência:** resolvidas na ordem em que são digitadas, como em calculadora de mesa: `2 + 3 × 4 =` dá 20.
- **Contas exatas:** os valores são guardados como frações, sem sobra de arredondamento: `0,3 − 0,2 − 0,1 =` dá 0 e `1 ÷ 3 × 3 =` dá 1.
- **Limites:** 12 algarismos por número; o resultado aparece com até 12 algarismos significativos.
- **Testar:** `node --test laboratorio/calculadora/teste/calculadora.test.cjs` (precisa do Playwright com Chromium).

Não está ligada à página do Estúdio. Publicar depende da auditoria do D3 e da decisão do Renato.
