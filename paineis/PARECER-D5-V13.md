# SOL v13 — pendências do parecer D5 (@80c063d) sobre a SOL v12

Ramo `claude/d7-sol-v13-final`, sobre `claude/d7-sol-v13-modos` (1781d41, modos aprovados visualmente pelo Renato).
A interface aprovada dos quatro modos não foi alterada. Cada correção está em um commit próprio.

| Item | Commit | O que mudou |
|---|---|---|
| A-1 | a9265ea | Ditado privado do D6 (6a40b24, arquivos de cc9c9d4) incorporado; `ligarVoz()` delega a `DitadoPrivado.ligar`. Sem o módulo, o microfone fica desativado. |
| I-1 | 1813930 | `sair()` chama `EstudioVisual.aoSair()`: descarrega as ferramentas do D6, apaga do aparelho as chaves `sol-d6-*`, `sol-comparacao-*`, `sol_rascunho_v1:*`, o print pendente e o cache `sol-compartilhado-v1`. |
| I-2 | f8a3aa5 | Chaves do D6 no modo Estúdio passam a ser `…:<usuario>:<projeto>`; troca de projeto recarrega as ferramentas; nada é gravado se a pessoa da janela não for a pessoa logada. |
| I-3 | f38caa2 | O print compartilhado guarda o dono. Dono diferente: descartado. Sem dono conhecido: cartão "Ele é seu?" antes de abrir. Expira em 10 min. |
| F-1 | 2191117 | O que vem do D6 vira **rascunho** no campo da conversa (salvo no aparelho), com aviso "Ainda NÃO foi enviado". Só some quando o Motor confirma o pedido; falha devolve o rascunho. Usa o mesmo envio do Estúdio; não cria canal novo (nada do D4/D8 duplicado). |
| F-2 | d9b33e6 | No endereço oficial, protótipo e captura fora do Estúdio não mostram dados fictícios (só com `?demo=1`); no Estúdio, a captura usa o endereço real do projeto e cadastro vazio. |
| R-1 | 890c9a3 | `paineis/reverter.sh` (v12 ou v11, só simula sem `--executar`, nunca faz push) e `REVERSAO.md`; `sw-desligar.js` também recarrega as abas abertas. |
| Etapa 5 | ba0973c | Compatível com a comparação visual do D6 (3bbfb27) sem incorporá-la: a limpeza do I-1 já cobre `sol-comparacao-*`. |

## Testes
- testes/parecer-d5 8/8, modos 10/10, paineis 14/14, integracao-visual 7/7, conta 29/29.
- D6: ditado 12/12, ditado-e2e 12/12 (e 14/14 sobre a v13), aprovacao 24/24, captura 19/19, tela-e2e 27/27, captura-e2e 22/22, mutações 46/46.
- Etapa 5 sobreposta em cópia temporária: 20/20, 13/13, mutações 60/60.
- Sondas do D5: 7/8. **S-06 falha por desenho**: ela espera um balão PEDIDO na conversa, e o F-1 pediu exatamente o contrário (não mostrar como enviado sem confirmação). O equivalente novo está em testes/parecer-d5 (rascunho no campo, sobrevive à recarga, volta após falha, some após confirmação).

## Alterações visuais (somente estas)
1. Cartão "Print compartilhado… Ele é seu?" (I-3), só quando o dono é desconhecido.
2. Mensagem do D6 aparece no campo da conversa como rascunho, com aviso, em vez de balão PEDIDO (F-1).
3. Na captura, o botão passa a dizer "Levar para a conversa" (F-1).

## Delta para revisão do D6
`paineis/d6-modo-estudio.patch` (diferença contra cc9c9d4) nos arquivos prototipo/index.html e captura/index.html.

## Limites
- Login real e aparelhos físicos (Galaxy Tab) não são testáveis daqui; testes com login simulado.
- O "sistema-exemplo" continua publicado como demonstração identificada.
- Ao sair com rascunho pendente, o primeiro clique só avisa; o segundo sai e apaga o rascunho do aparelho.
