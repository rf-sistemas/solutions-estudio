# Etapa 5 · Comparação visual de versões (D6, Demanda nº 20) — APROVADA · pacote definitivo para o D7

Aprovada integralmente pelo Renato em 20/12/2026. Ramo `claude/d6-comparacao-visual` (sai de `cc9c9d4`, a última entrega ao D7):
nenhum código das etapas 1–4 nem do ditado foi alterado, e nenhum arquivo do D7/D8 foi tocado. Integração: `../INTEGRACAO.md`,
seção 11 (tela cheia, Alt+C, modo real sem dados fictícios, aprovação presa ao hash da versão analisada, reversão).
Sem publicação, merge ou implantação.

Abrir sozinha: `comparacao/index.html` (demonstração) ou `comparacao/index.html?modo=real` (sem dados fictícios).
No Estúdio: aba “Comparar versões” ou **Alt+C**.

## 1. O que já existia e foi reaproveitado

| Já existia (etapa) | Onde | Uso na etapa 5 |
|---|---|---|
| Versões com hash, proposta 1, 2… e “voltar versão” (1–3) | `prototipo/aprovacao-core.js` | cada proposta vira uma **rodada**; hash SHA-256 de cada imagem |
| Lado a lado e alternar, com o mesmo zoom (1–3) | `prototipo/index.html` | modo **Lado a lado** com as duas versões andando juntas |
| Papéis revisor / desenvolvedor / leitura e recusa registrada (1–3) | `aprovacao-core.js` (`Recusa`, mesmos papéis) | quem decide, quem comenta, quem só vê |
| Registro encadeado (autoria e histórico) (1–3) | `aprovacao-core.js` (`fnv`) | cada decisão, comentário e rodada entra na cadeia; adulteração é recusada ao reabrir |
| Telas e pessoas fictícias (1–3) | `prototipo/dados-ficticios.js` | as 3 revisões da marcação aparecem como comparações prontas |
| Palma × S Pen, alvos que crescem com dedo/caneta (4 + complemento) | `captura/captura-core.js` (`tocarRisca`) | desenhar a região do comentário com a S Pen sem a palma riscar |
| Prints, colar e importar (4 + complemento) | captura | “Importar duas imagens”: escolher, colar (Ctrl+V) ou arrastar |
| `publicacao_autorizada: false` (todas) | todas | decisões e relatório nunca autorizam publicação |

## 2. O que é novo

| Pedido | Como ficou |
|---|---|
| 1. Comparar a atual com a proposta | cada caso abre na rodada 1 (atual × proposta 1); seletor de rodada |
| 2. Destacar automaticamente | diferença de pixels → regiões → caixa colorida com rótulo (botão **Destacar**, tecla D) |
| 3. Adicionado, removido, deslocado | classificação por região: **adicionado** (verde), **removido** (vermelho), **alterado** (laranja), **deslocado** (azul, com seta e dx/dy). Blocos que andam em partes viram uma alteração só. O que não for detectado pode ser **Apontado** à mão (roxo) |
| 4. Divisória deslizante | modo **Divisória**: antes à esquerda, depois à direita; arrastar com mouse, dedo ou S Pen, ou ← → (Shift = 10%) |
| 5. Aprovar ou pedir ajuste por alteração | cada alteração tem **Aprovar** e **Pedir ajuste** (o ajuste exige dizer o quê). Só a revisora decide |
| 6. Histórico visual das correções | nova proposta = nova rodada. Aprovado que não mudou **continua aprovado**; aprovado que mudou volta a pendente; cada ajuste pedido é conferido: “mudou, conferir”, “voltou a ficar igual à atual” ou “não mudou”, com miniaturas rodada a rodada |
| 7. Comentários presos à região | ferramenta **Comentar**: desenhar um retângulo; o comentário guarda a região e se liga à alteração que ela cobre |
| 8. Relatório antes e depois | botão **Relatório**: tela inteira antes/depois, recorte antes/depois de cada alteração, decisões, comentários, histórico e integridade do registro. Baixar (.html), imprimir ou baixar os dados (.json). Gerado no próprio aparelho |
| 9. Mouse, toque e S Pen | eventos de ponteiro únicos; pinça para zoom; palma ignorada logo depois da caneta; alvos de 46 px com dedo/caneta; tablet 1280×800 e tela estreita (painel vira gaveta) |

Atalhos (Dell/teclado): 1 Divisória · 2 Diferenças · 3 Lado a lado · D destacar · J/K próxima/anterior · A aprovar · S pedir ajuste ·
C comentar · P apontar · H mover · F ajustar · R relatório · + − zoom.

## 3. Arquivos

`comparacao-core.js` (núcleo, Node e navegador) · `index.html` (tela) · `comparacao-no-estudio.js` (ponte, tela cheia, Alt+C) ·
`telas-ficticias.js` (agenda em 3 versões com gabarito; **só** no modo demonstração) ·
testes em `teste/comparacao.test.cjs` (20), `teste/comparacao-e2e.mjs` (13) e mutações M47–M60 em `teste/mutacoes.sh`.

## 4. Limitações (objetivas)

- A detecção é por pixels: compara imagens do **mesmo tamanho de tela e zoom**. Print de outro aparelho ou com outra escala vira
  “tudo mudou” (o percentual aparece no histórico). Rolagem diferente também.
- “Deslocado” é reconhecido quando o bloco mantém a aparência (até ~8% de variação de tamanho). Se mudou de lugar **e** de aparência,
  aparece como removido + adicionado.
- Texto que muda de tamanho empurra o que vem depois: a detecção mostra as regiões, não o motivo.
- Telas com animação, relógio ou dados ao vivo geram alterações “verdadeiras” que não interessam: a revisora aprova ou ignora.
- Guardado só neste navegador (como nas etapas anteriores). Para virar produto: armazenamento no Supabase, que depende de autorização.

## 5. Integração

Ver `../INTEGRACAO.md`, seção 11. Ponte: `comparacao-no-estudio.js` (1 linha, `integracao/sol-v11-comparacao.patch`).
Mensagens do Estúdio para o quadro (mesma origem): `{ para: "sol-comparacao", tipo: "contexto" | "comparar" | "importar", … }`.
Do quadro para o Estúdio (origem fixa): `{ fonte: "sol-comparacao", tipo: "pronto" | "decisao" | "comentario" | "rodada" | "relatorio" | "divisoria" | "fechar" | "tela_cheia", … }`.
Para o D8, o relatório `.json` (`sol.comparacao/1`) tem alterações, decisões (com os hashes da versão analisada), comentários e rodadas.
