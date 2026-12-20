# Etapa 7 · Produtividade no tablet e notebook (PROPOSTA + PRÉVIA ISOLADA)

Demanda nº 20, etapa 7 · D6 · 20/12/2026 · ramo `claude/d6-produtividade` (a partir de `a5df514`, etapa 6).
**Situação: APROVADA pelo Renato em 20/12/2026. Pacote definitivo pronto para auditoria (`AUDITORIA-ETAPA7.md`); integração só pelo D7,
depois da autorização da coordenação. Sem merge, publicação, ativação ou despesas.**

## 1. O que foi conferido antes de desenvolver

| Referência | Commit | O que interessa para esta etapa |
|---|---|---|
| SOL em uso (`main`) | `9619f73` (v13) | Tem a marcação das etapas 3–4 e o ditado, com os ajustes do D7. Não tem comparação (5) nem anexos (6). |
| Trabalho atual do D7 (`claude/d7-sol-v14`) | `9ba1214` | Só leitura. D-1 ditado por pessoa e Sair recarrega; D-2 print sem dono descartado; D-3 sessão vencida guarda rascunho 30 min; D-4 anexo não sobe duas vezes. Mexe só em `index.html` e `paineis/*`. **Nada sobre ferramentas de desenho**, então não há sobreposição com esta etapa. |
| Etapas 1–6 do D6 | `1922bd5`, `a8471a0`, `cc9c9d4`, `ee38cdb`, `a5df514` | Todas as suítes anteriores passam neste ramo (ver seção 5). |

## 2. Inventário: o que já existe e o que é novo

| # | Pedido | Já existia (etapas 1–6) | Novo nesta prévia |
|---|---|---|---|
| 1 | Zoom e movimento com 2 dedos | Sim: pinça e arrasto na marcação (`Visor.iniciarPinca`), Ctrl+roda, pinça na comparação | Nada a refazer. A pinça continua igual e convive com os toques de 2 e 3 dedos do item 4 (teste P07). |
| 2 | Rejeição de palma com S Pen | Parcial: depois que a S Pen aparece, o dedo só move (não risca) | Caneta encostada **ou pairando** ⇒ nenhum toque conta; 600 ms depois da caneta, também não; contato largo (≥ 30 px ou ≥ 700 px²) é palma; a caneta ganha da palma que chegou antes (cancela o movimento e devolve a vista). |
| 3 | Atalhos personalizáveis | Não: atalhos fixos P A R C T E H | Tela “Atalhos” para trocar a tecla de cada ferramenta, lupa, navegação e anotar. Recusa tecla repetida ou reservada (Ctrl+Z/Y, espaço, M, F, V, 0–3, +/−). Guardado por pessoa e aparelho. “Voltar ao padrão”. |
| 4 | Desfazer e refazer com facilidade | Botões e Ctrl+Z / Ctrl+Y | Toque rápido com 2 dedos desfaz, com 3 dedos refaz; contador de passos nos botões. |
| 5 | Lupa de precisão | Não existia | Lupa 3×, 160 px, acima e à esquerda do ponto (a mão não cobre); segue a S Pen pairando, o mouse e o dedo. Tecla L ou botão. |
| 6 | Numeração automática | Não existia | Cada marcação ganha um número na tela, na ordem em que foi feita; refaz a numeração ao desfazer ou apagar. |
| 7 | Comentário e áudio por marcação | Comentário preso a uma região (x, y) e áudio só na conversa | “Anotar” em cada observação: texto e/ou áudio (até 5 min) presos ao id da marcação, no histórico com hash. |
| 8 | Navegar entre observações | Não existia | ◀ ▶, teclas N e B, ou toque na lista: centraliza e amplia a marcação; dá a volta no fim. |
| 9 | Relatório visual consolidado | Só o pacote JSON (a comparação tem relatório próprio) | Um arquivo HTML com todas as versões: imagem com os números, recorte de cada observação, comentários, áudios, hashes, decisões e situação do histórico. Imprime e abre offline; diz “não autoriza publicação”. |

## 3. Como abrir a prévia

- No ramo: `aprovacao-visual/prototipo/index.html?produtividade=1` (sem `?produtividade=1` a marcação aprovada abre exatamente como era).
- Prévia privada (artifact): só arquivos do D6, com dados fictícios. Uma faixa avisa “Prévia · etapa 7 (produtividade) · não integrada”.
- Roteiro rápido: desenhe 2–3 marcações → veja os números → “Anotar” (texto e áudio) → ◀ ▶ ou N/B → L para a lupa → “Atalhos” → toque com 2 e 3 dedos → “Relatório”.

## 4. Arquivos

| Arquivo | Papel |
|---|---|
| `produtividade/produtividade-core.js` | Regras puras: atalhos, palma, gestos, navegação, lupa, relatório. Sem tela. |
| `produtividade/produtividade-marcacao.js` | Camada na marcação, carregada só com `?produtividade=1`. Não altera o desenho aprovado. |
| `prototipo/aprovacao-core.js` | Aditivo: `anotarMarcacao`, `observacoes`; `anotacoes` no pacote. Revisões salvas antes abrem normalmente. |
| `prototipo/index.html` | Aditivo: expõe ao add-on funções que já existiam e carrega a camada com a flag. |

Nenhum arquivo do D7, D8 ou D4 foi tocado. Painéis, navegação geral, canal e fila ficam de fora.

## 5. Testes

- Núcleo: `node --test aprovacao-visual/teste/produtividade.test.cjs` → 9/9.
- Tela (Chromium, mouse, toque e caneta simulados por CDP): `node aprovacao-visual/teste/produtividade-e2e.mjs` → 12/12 (P00–P10 + sem erro de JS).
- Mutações: `bash aprovacao-visual/teste/mutacoes.sh` → 100/100 (M79–M100 novas).
- Etapas 1–6 preservadas: aprovação 24, captura 19, integração 8, ditado 12, comparação 21, anexos 12, tela 27, captura 22, comparação 14, anexos 6, ditado 12. Tudo passando.
- Capturas: `imagens/27` a `30`.

## 6. Limites conhecidos

- Pairar da S Pen (hover) depende do aparelho e do navegador. Sem hover, valem a janela de 600 ms e o contato largo.
- Os limites da palma (600 ms, 30 px, 700 px²) foram ajustados em simulação. Precisam de calibragem no Galaxy Tab e no Dell reais (P-06).
- O áudio usa o gravador do navegador (`MediaRecorder`); no protótipo fica no próprio arquivo da revisão.

## 7. Pacote definitivo (feito depois da aprovação)

- Ponte: `integracao/d6-no-estudio.js` com `data-produtividade="1"`; modo Estúdio sem fictícios; desliga por aparelho.
- Patch para o D7: `integracao/sol-v14-produtividade.patch` (SOL v14 `3525978`; `index.html` com 1 linha trocada).
- Guia: `produtividade/GUIA-PRODUTIVIDADE.md`. Integração e reversão: `INTEGRACAO.md`, seção 13.
- Regressão completa: `integracao/ensaiar-sol-v14-produtividade.sh`. Teste físico: P-06.
- Proposta futura (só documento): `produtividade/PROPOSTA-IA-AUDIO.md`.
