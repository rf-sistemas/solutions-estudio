# Integração visual do Solutions — SOL v12 (Demanda 20, D7)

Pedido do Renato, por meio da Joana, em 20/12/2026: integrar as funcionalidades visuais aprovadas.
Ramo exclusivo `claude/d7-integracao-visual`, criado a partir do main atual (`418354e`, SOL v11 publicada).
**Situação: PRONTO NO RAMO, PARA TESTE DO RENATO.** Não houve merge, publicação, ativação nem despesa. Publicar é decisão do Renato.

## Referências conferidas

| Referência | Commit | Como entrou |
|---|---|---|
| SOL v11 (painéis do D7), main | `418354e` | base do ramo |
| D6, código definitivo | `1922bd5` (guia `a8471a0`) | pasta `aprovacao-visual/` inteira, com o mesmo conteúdo do ramo do D6, exceto os 2 arquivos do modo Estúdio (abaixo) |
| D8 | `d65ff96` | não incorporado; compatibilidade conferida (abaixo) |
| Entrega 5 do D7 | `6e2cadf` | intocada (ramo `claude/d7-entrega5`), preservada para a auditoria do D5 |

## O que muda para quem usa

| # | Pedido | Como ficou |
|---|---|---|
| 2 | Navegação, captura, recorte, marcação, imagens e áudio do D6 | O painel de prévia ganha as abas **Marcar alterações** e **Navegar e capturar**, com as pontes do próprio D6 (`d6-no-estudio.js`, `captura-no-estudio.js`), aplicadas como o guia do D6 manda. |
| 2a | Sem dados fictícios no Estúdio real | Escolha do Renato: "D7 faz o modo Estúdio no ramo". Com login real, as ferramentas do D6 usam **a pessoa logada e o projeto aberto**: nada de pessoas, revisões ou clientes de exemplo. O contexto vem de `paineis/estudio-visual.js` (`window.SOL_VISUAL`, só leitura). No modo demonstração e fora do Estúdio, o D6 continua exatamente como o D6 entregou. |
| 3 | Painéis móveis e ocultáveis | Preservados. Arrastar, ocultar, maximizar e reabrir não recarregam a marcação nem a captura (teste I-05). A prévia agora tem no mínimo 388 px (era 300), que é o mínimo das ferramentas do D6 (360) com margem; 72 + 340 + 388 = 800 px cabem inteiros. |
| 4 | Compartilhar prints no Android | `manifest.webmanifest` na raiz, com `share_target` (POST `./compartilhar`), e `sw.js` na raiz, que só trata esse POST: guarda o print no cache do aparelho e abre o Estúdio. Depois do login, a aba "Navegar e capturar" abre com o print pronto para recortar e marcar. O service worker do D6 (`aprovacao-visual/captura/sw-compartilhar.js`) só vale quando a captura é aberta sozinha; os dois não se cruzam. |
| 5 | Cortes de textos e abas | Em painel estreito, as abas da prévia quebram em linhas inteiras (sem rolagem escondida) e as etapas do pedido não partem no meio. O título da conversa usa reticências. Teste I-02 em 1400, 1280 (toque), 1100 e 900 px (toque). |
| 6 | Tablet, computador, mouse, toque e caneta | Testes P-04 a P-06, I-02 e I-05, e os testes de tela do D6 (T26, C23 Galaxy Tab). |
| 7 | D8 | Nenhum arquivo do D8 entra no Estúdio; nenhum componente foi duplicado (o D8 já lê `paineis/estudio-paineis.js` e as ferramentas do D6 no lugar). A tela do D8 passou 16/16 com os arquivos desta versão no lugar dos da v11. |
| 8 | Login, senha, projetos, conversas, anexos | Nada disso foi alterado. Suíte da conta 29/29. I-07: sem sessão aparece a tela de entrada e nada do D6 abre antes do login (um print compartilhado espera o login). |

## Arquivos

| Arquivo | Situação |
|---|---|
| `index.html` | +1 `<link rel="manifest">`, +1 `<meta theme-color>`, +4 `<script>` (contexto, D6 marcação, D6 captura, compartilhar) e identificação SOL v11 → **v12** |
| `paineis/estudio-visual.js` | novo: contexto real para o D6 (modo, pessoa, projeto), só leitura |
| `paineis/estudio-compartilhar.js` | novo: registra o `sw.js` (só no `index.html` oficial) e entrega o print compartilhado à captura depois do login |
| `sw.js`, `manifest.webmanifest` | novos, na raiz |
| `paineis/sw-desligar.js` | novo: service worker de reversão |
| `paineis/estudio-paineis.js` / `.css` | mínimo da prévia 388 px; abas e etapas sem corte |
| `aprovacao-visual/` | do D6 (`1922bd5`); só `prototipo/index.html` e `captura/index.html` têm o modo Estúdio: delta em `paineis/d6-modo-estudio.patch` (35+ / 13−), para revisão do D6 |
| `paineis/gerar-previa.mjs`, `paineis/previa.html` | a prévia leva as ferramentas do D6 e não registra service worker |
| `testes/integracao-visual/integracao.test.mjs` | novo: 7 testes (I-01 a I-07) |
| `testes/paineis/paineis.test.mjs`, `testes/conta/conta.test.mjs` | identificação SOL v12 |
| Maestro, Central, Sistema MR, clientes, Registro de Agentes, D8 | **não alterados** |

## Testes (20/12/2026, neste ramo)

```
node paineis/gerar-previa.mjs && node --test testes/paineis/paineis.test.mjs     # 14/14
SDK_JS=<supabase.js> node --test testes/conta/conta.test.mjs                     # 29/29
node --test testes/integracao-visual/integracao.test.mjs                         # 7/7
node --test aprovacao-visual/teste/aprovacao.test.cjs                            # 24/24
node --test aprovacao-visual/teste/captura.test.cjs                              # 19/19
D8_REF=<ramo do D8> node --test aprovacao-visual/teste/integracao.test.cjs        # 8/8
node aprovacao-visual/teste/tela-e2e.mjs                                         # 27/27
node aprovacao-visual/teste/captura-e2e.mjs                                      # 22/22
bash aprovacao-visual/teste/mutacoes.sh                                          # 38/38 mutações pegas
D8 (d65ff96): estudio-integrado/teste/tela-e2e.mjs com os arquivos da v12        # 16/16; integrado.test.cjs 15/15
```

O login real não pode ser testado deste ambiente (a rede bloqueia o Supabase). Os testes com login usam o Supabase simulado; o Renato confirma com o login real na prévia ou depois da publicação.

## Pendências conhecidas (não bloqueiam)

- Do D6: P-01 (S Pen no Galaxy Tab real) e P-02 (captura em aparelho real) continuam abertas.
- Imagens, áudios e marcações do D6 ficam no navegador da pessoa (`localStorage`), por usuário. Ainda não vão para o banco; isso exige uma decisão e mudança de banco que não fazem parte desta entrega.
- O compartilhamento do Android só aparece depois que o Estúdio é instalado ("Adicionar à tela inicial") a partir do endereço oficial publicado.
- O adaptador D6 → D8 continua desligado.

## Reversão

1. **Tudo:** `git revert <commit da v12>` (depois de um merge, `git revert -m 1 <merge>`). Volta a SOL v11 publicada.
2. **Service worker já instalado nos aparelhos:** antes ou junto da reversão, publique `paineis/sw-desligar.js` no lugar de `sw.js` (`cp paineis/sw-desligar.js sw.js`). Ele apaga o cache dos prints e se desregistra. Depois de uma semana, o `sw.js` pode sair.
3. **Só as ferramentas do D6:** tire as 2 linhas `<script>` do D6 no `index.html` (ou `git apply -R` dos patches do D6). Os painéis continuam.
4. **Só o compartilhar:** tire a linha do `estudio-compartilhar.js` e o `<link rel="manifest">`, e faça o passo 2.
5. **Descartar sem publicar:** apague o ramo `claude/d7-integracao-visual`.
