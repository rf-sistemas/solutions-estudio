# Ponte do D1: busca do git travada (D4, laboratório, 27/12/2026)

**Causa.** No GitHub, a ponte baixa o repositório com `git fetch` antes de ler o pedido. Às vezes essa conexão fica muda. O git não tem limite de tempo próprio e espera até a conexão voltar ou até o limite de 15 min do job.
Na ORD-20261227-QSRUX0G1 a busca parou às 16:59:41Z e voltou às 17:12:03Z (12 min 22 s). O pedido `fases` já estava no ramo desde 16:59:14Z.

| ORD-20261227-QSRUX0G1 | desde o acionamento |
|---|---|
| recebida | 1min05 |
| sessao_iniciada | 14min08 |
| execucao | 14min10 |

A ORD-20261227-NXBW5F92 teve a mesma trava na outra ida (`iniciar`): recebida em 12min23.
Por que a conexão emudece não dá para ver daqui: o registro do GitHub só mostra o silêncio entre o pedido e a resposta. A trava já apareceu nos dois downloads (o completo e o raso), então baixar menos não a elimina.

**Correção** (`.github/workflows/ponte-agentes.yml`, 2 variáveis no job): `GIT_HTTP_LOW_SPEED_LIMIT=1000` e `GIT_HTTP_LOW_SPEED_TIME=10`. Menos de 1000 bytes/s por 10 s seguidos: o git desiste, e o `actions/checkout` já tenta de novo sozinho (3 tentativas, com 10 a 20 s entre elas). Vale também para o envio das respostas, que já tinha 3 tentativas.
Em 998 buscas, a maior sem trava levou 9 s no passo inteiro.

**Não muda:** código da ponte, assinatura, cifra, permissões, segredos, fila única, rotina do D1, Central. A desistência acontece antes de o pedido ser lido, ou depois de já processado (no envio das respostas); nenhum pedido é processado de novo por causa dela.

## Provas
`CHECKOUT=<clone de actions/checkout em 11d5960a326750d5838078e36cf38b85af677262> node --test ponte-rede-d4/rede.test.mjs` (cerca de 70 s)
O teste roda o `actions/checkout` da mesma versão que o GitHub usou e o passo real de envio, contra um servidor git local que trava de propósito. `WORKFLOW=<arquivo>` testa outro workflow.
- com a correção: `evidencias/testes-com-a-correcao.txt`
- workflow atual (tem de falhar): `evidencias/contraprova-workflow-atual.txt`
- frequência da trava: `node ponte-rede-d4/medir.mjs 500` → `evidencias/buscas-500-execucoes.txt`

## Limites
- A trava deixa de custar até 15 min e passa a custar cerca de 30 s; ela não deixa de existir.
- Se a rede ficar muda nas 3 tentativas, a execução falha em cerca de 1 min, e o pedido espera a próxima execução (outro pedido do D1 ou a agenda), como hoje quando o job estoura os 15 min.
- Laboratório com git 2.43; o GitHub usa 2.56. Falta ver no GitHub real.

## Publicação (só com autorização do Renato, depois do D3) e volta
Merge no `main`, sem execução da ponte em andamento. Vale a partir da execução seguinte. Volta: `git revert -m 1 <merge>`.
