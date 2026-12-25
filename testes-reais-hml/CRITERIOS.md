# Critérios dos testes reais em HML

D8, 25/12/2026. Só leitura: nada foi instalado, ligado ou alterado. As consultas estão em `conferencias.sql` (A8, A9 e A15). O roteiro completo, com o estado do HML, não fica neste repositório porque ele é público.

## Como contar acionamento, sessão, retomada, reabertura e ordem duplicada

Esta versão corrige C-1, C-2 e C-3 do parecer do D5 (`f6afb8d`) sobre a `07ce70f`.

| Termo | O que é | Reprova quando | Não reprova |
| --- | --- | --- | --- |
| Acionamento | A Central pede ao agente para começar. É aceito quando a resposta é 2xx | Aceitos passam de 1 mais as retomadas e as reaberturas | Pedido que falhou e foi refeito |
| Sessão real | A sessão que registrou a fase, pelo identificador dela, nunca pela execução do GitHub | Duas sessões registram qualquer fase da mesma ordem, sem impedimento e reabertura entre elas | A mesma sessão registrando duas vezes |
| Retomada | A Central devolve a ordem à fila sozinha, porque ninguém a recebeu. Libera mais um acionamento, e não mais uma sessão | As duas sessões acionadas trabalham | Só uma das sessões trabalha |
| Reabertura | Retomada assinada, depois de um impedimento. Libera mais um acionamento e outra sessão | A sessão antiga e a nova trabalham depois da reabertura | Outra sessão conclui a ordem reaberta |
| Ordem duplicada | Dois códigos para o mesmo desenvolvedor, tarefa e finalidade, sem a segunda citar a primeira | Qualquer linha na A9 | Continuação que cita a anterior, ou a mesma ordem acionada de novo |

### Vereditos da A8

| Veredito | Efeito no teste |
| --- | --- |
| `ok` | Aprova |
| `ACIONADA A MAIS`, `SESSÃO A MAIS` | Reprova e para o bloco |
| `conferir: sessão não identificada`, `conferir: sessão sem acionamento registrado` | Inconclusivo. Não aprova nem reprova: repetir com a sessão identificada |
| `aceita sem sessão` | Investigar: o agente não começou em 20 min |
| `acionada, aguardando a sessão`, `sem acionamento aceito` | O teste ainda não aconteceu, ou o canal falhou |

A A8 lista todas as ordens. No fechamento da instalação, o que se confere é não haver `ACIONADA A MAIS` nem `SESSÃO A MAIS`. As que precisam voltar sem linhas são a A9 e a A12.

## De onde vem a sessão: alinhamento com a nova ponte do D1 (`7f3291a`)

A ordem de leitura é a mesma da função `d1_sessao_chave` da guarda PN-10:

1. O campo sessão, quando ele traz uma sessão. É o que a nova ponte grava em todas as fases.
2. Se o campo traz a execução do GitHub, a “sessão <código>” escrita no detalhe.
3. Se nenhum dos dois traz, a fase fica sem sessão e o veredito é `conferir`.

A reabertura também segue a PN-10: é a retomada feita por quem não é a Central, depois de um impedimento.

Duas diferenças, para o D1 avaliar na PN-10. Nada dele foi alterado:

- **`session_X` e `cse_X` são a mesma sessão.** Aqui contam como uma. Na PN-10 contam como duas, e a segunda fase seria recusada se os dois formatos aparecessem na mesma ordem.
- **Só o número da execução (`49339969067` ou `gha-49339969067`) não é sessão.** Só apareceu em registros antigos. Na PN-10 esse valor seria aceito como sessão.

Sugestão ao D1: a Central guarda o identificador `cse_…` da sessão que ela acordou, e a ponte envia outro, o de `CLAUDE_CODE_SESSION_ID`. Se a ponte enviasse `CLAUDE_CODE_REMOTE_SESSION_ID`, que usa o mesmo formato, daria para provar que a sessão acordada é a que trabalhou. O formato já é aceito por `sessao.mjs`.

## Diferenças para a `a8-corrigida.sql` do D5

A regra é a do parecer. A consulta é mais rígida em quatro pontos, cada um com uma situação em `testes/casos.sql`:

- Conta a sessão em todas as fases do agente, não só no início (N5, N7).
- O ciclo novo começa na reabertura, não no impedimento (N6).
- Uma única fase sem sessão já dá `conferir` (H3, H4). Na H4, uma recebida sem sessão depois de uma retomada deixa o mesmo registro quer uma ou duas sessões tenham trabalhado. Por isso o CR-02 do D5, com a ponte de hoje, passa de `ok` a `conferir`; com a nova ponte, dá `ok`.
- Sessão sem acionamento registrado não passa como `ok` (A6).

## Prova

`bash testes/rodar.sh` cria um PostgreSQL 16 descartável, planta as situações e apaga tudo. Não acessa o HML.

- Situações: 22 de 22. Contraprovas, com o defeito posto de volta na consulta: 11 de 11 (`testes/resultado.txt`).
- Nas mesmas 22 situações, a A8 da `07ce70f` acerta 10 e a `a8-corrigida.sql` acerta 12 (`testes/comparacao.txt`). Parte da diferença é só de texto do veredito (A3, A5).
- Bancada do D5, sem alterar os testes dele, no banco que imita a Central de hoje, com esta A8 no lugar da antiga: 15 de 15, e a A8 não erra em nenhum caso do placar.
- Mesma bancada, com a Central completa e a sessão gerada pela `sessao.mjs` do D1: 4 de 4 em cada um dos quatro bancos, com e sem as guardas. Com a PN-10, a segunda sessão é recusada na gravação; sem ela, a A8 acusa `SESSÃO A MAIS`.

## Limites

- Com a ponte atual, quase toda ordem do D1 dá `conferir`, porque a fase recebida não traz a sessão. A aprovação dos testes com o D1 depende da nova ponte no ar.
- A rotina do D3 às vezes escreve um nome próprio com data e hora, até o minuto. Duas sessões no mesmo minuto teriam o mesmo nome.
- Uma sessão que trabalhe sem registrar nenhuma fase não aparece em consulta nenhuma.

## Alertas da vigia

Antes de ligar a vigia, a A15 mostra os alertas que sairiam naquele momento, com as mesmas regras da `ef74a75` e sem gravar nada. Todo alerta que chegar precisa estar nessa lista ou ter um fato novo que o explique. Alerta sem fato reprova.
