# Correção de largura das telas de gestão (achado A-1) — ramo isolado

Ramo `claude/d6-correcao-largura-gestao`, criado a partir da candidata **SOL v16** do D7 (`claude/d7-sol-v16` @ 272b2e9).
Pedido do Renato: "testar a correção de largura em ramo isolado". **Sem merge, sem implantação, sem banco.**
Este ramo é só para teste e decisão: o arquivo é do D7, e quem integra é o D7, depois da aprovação do Renato.

## O problema (achado A-1)
Na SOL v15 e na v16, em telas com 761 px ou mais, todas as telas do menu **Gestão** (Painel geral, Projetos,
Conversas, IAs, Desenvolvimento, Auditoria, Testes, Aprovações, Infraestrutura, Equipe, Custos, Configurações)
ficam com **largura 0**: `paineis/estudio-paineis.js` → `visiveis()` só reconhece `.chatcol` (a conversa) como
área central; nas telas de gestão não existe `.chatcol`, e `calcular()` dá toda a largura ao menu lateral.

## A correção (1 linha, `paineis/estudio-paineis.js`)
`conv: !!el.conv() && !estado.oculto.conv` → `conv: el.conv() ? !estado.oculto.conv : !!doc.querySelector("#conteudo > .vista")`
— igual a `aprovacao-visual/acompanhamento/integracao/proposta-d7-gestao-largura.patch` (ramo `claude/d6-acompanhamento-devs`).
O patch deste ramo: `correcao-largura-gestao.patch` (+1/−1). Reversão: `git apply -R correcao-largura-gestao.patch`.

## O que foi testado (`teste/largura-gestao.test.mjs`, navegador real, modo demonstração, sem rede)
Para cada aparelho, a mesma página com a linha ANTIGA (reconstruída só no teste) e com a NOVA:
| Aparelho | Antes (12 telas de gestão) | Depois | Conversa (projeto aberto) |
|---|---|---|---|
| Dell 2 em 1 notebook 1280×800 | 0 px | 1016 px | idêntica |
| Galaxy Tab deitado 1138×712 | 0 px | 874 px | idêntica |
| Tela 1920×1080 | 0 px | 1656 px | idêntica |
| Dell 2 em 1 tablet 800×1280 | 0 px | 728 px | idêntica |
| Galaxy Tab retrato 712×1138 | 712 px | 712 px (nada muda abaixo de 761) | idêntica |

Resultado: 10/10 (`saidas/largura-gestao.txt`). Suítes do D7 neste ramo, sem falha: paineis 14/14, modos 10/10,
integração visual 7/7, preparação etapa 7 6/6 (`saidas/suites-d7.txt`).
Com o painel de acompanhamento D1–D8 (patch `sol-v16-acompanhamento.patch`) por cima deste ramo: navegador 10/10,
e os 8 cartões cabem no Estúdio do Galaxy Tab deitado (quadro 838×616) sem troca de arquivo nenhuma.
Imagens: `saidas/dell-notebook-painel-{antes,depois}.png`, `saidas/galaxy-tab-paisagem-painel-{antes,depois}.png`.

Uso: `node --test aprovacao-visual/correcao-largura/teste/largura-gestao.test.mjs` (`SALVAR_IMAGENS=1` grava as telas).
Pendência: conferir no Galaxy Tab e no Dell reais (junto da P-09).
