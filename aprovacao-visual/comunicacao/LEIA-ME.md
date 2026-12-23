# Comunicação da Joana: monitoramento (D6, 21/12/2026)

Situação: **versão consolidada 1.2.0, para aprovação do Renato** (1.0.0 = `e178b70`, 1.1.0 = `82309e9`). Ramo isolado `claude/d6-monitoramento-joana`, a partir do main `b5d3d7d` (SOL v18). Nada integrado, implantado ou gravado no banco.

## O que faz
Item novo "Comunicação da Joana" no menu de gestão. Para cada mensagem enviada à Joana, mostra:

| Medida | Como sai | Relógio |
|---|---|---|
| Do toque até aparecer | medição do D7 (toque em Enviar → resposta inteira visível) | aparelho |
| Servidor | mensagem gravada → resposta definitiva gravada (rota do D4) | servidor |
| Tela e rede | a diferença entre as duas | nenhum relógio é comparado com outro |

| Situação | Regra | Alerta no menu |
|---|---|---|
| Dentro da meta | até 15 s | não |
| Respondida com atraso | mais de 15 s; diz se a causa foi o servidor, a tela ou os dois | não |
| Aguardando | aberta há até 15 s | não |
| Atrasada agora | aberta de 15 s a 120 s | sim |
| Sem resposta | aberta há mais de 120 s (o prazo em que a função do D1 devolve o pedido) | sim |
| Sem resposta própria | a Joana respondeu a uma mensagem posterior, não a esta | não |
| Fechada sem resposta própria | o servidor deu a mensagem como respondida, mas a resposta é de outra, anterior (C-3b) | sim |
| Vínculo não comprovado, indeterminada; falta resposta | mensagens seguidas com menos respostas que mensagens, sem prova de qual ficou sem | sim, um por conjunto, depois de 120 s e até a conversa seguir |
| Vínculo não comprovado, indeterminada | duas ou mais mensagens possíveis para a resposta | não |
| Vínculo não comprovado, estimada por ordem | só uma mensagem possível, sem prova | não |
| Tratada sem resposta | o servidor registrou assim | não |
| Falha | impedimento na cadeia ou erro da função (este só com a função proposta ao D1) | sim |
| Gravada, não exibida | a resposta está no servidor e não apareceu em 10 s na conversa aberta | sim |
| Não enviada | guardada no aparelho, sem protocolo | sim |
| Rota fora do ar | duas leituras seguidas sem resposta | sim |

Recebimento, trecho e resposta parcial não contam como resposta (regra do D5). Sem medição no aparelho, "Tela" fica vazio e a meta é conferida só pelo servidor. Se a pessoa sai da conversa durante a espera, esse tempo não vira atraso de tela.

## Sem vínculo comprovado (item 6, 1.2.0)
| Grupo | O que é | Meta oficial |
|---|---|---|
| Comprovadas | a resposta é desta mensagem, com prova | conta |
| Estimadas | só havia esta mensagem à espera; associação por ordem | não conta |
| Indeterminadas | duas ou mais mensagens possíveis | não conta |
| Sem resposta confirmada | nenhuma resposta ligada a ela | não conta |

- Cada mensagem está em um só grupo e os quatro somam o total. Os quadros do painel também filtram a lista.
- Meta, respondidas, atrasadas e todos os tempos usam só as comprovadas. O tempo estimado fica no quadro das estimadas e na linha, com "≈".
- A estimativa não encerra uma falha registrada nem conta como resposta.
- **Hoje, no HML, a rota não traz prova nenhuma:** sem o D4 v5.4 ou a consulta proposta ao D1, a meta oficial aparece "sem cálculo".

## De qual mensagem é cada resposta (1.1.0; achados C-3, C-3b e C-5 do D8, `dbdacd9`)
| Vínculo | Fonte | Comprovado |
|---|---|---|
| `responde_a` | a resposta indica a mensagem | sim |
| `funcao` | a função proposta ao D1 informa a resposta gravada | sim |
| `acompanhamento` | `acompanhamento.resposta` da mensagem (D4 v5.4), quando só ela aponta essa resposta | sim |
| `ordem` | só havia uma mensagem à espera | não; vira estimativa, à parte |
| `incerto` | duas ou mais mensagens possíveis | não; nenhuma recebe a resposta, nem tempo, nem entra na meta |

- `acompanhamento.resposta` sozinho não basta quando duas mensagens apontam a mesma resposta: sem a correção C-3b, o servidor fecha a 2ª mensagem com a resposta da 1ª.
- O acompanhamento muda na mensagem depois de lida. A ponte relê a mensagem enquanto ela não fecha.
- Resposta repetida com o mesmo `responde_a`: vale a primeira, a outra é contada. Resposta que aponta mensagem ausente não é dada a outra.
- C-5: a medição da tela só é usada se for comprovadamente desta resposta (`seq_resposta` igual ou mensagem que esperava sozinha).
- **Situação hoje:** o HML ainda não projeta nenhum dos dois campos. O D4 v5.4 projeta `acompanhamento`; `responde_a` é gravado em `dados`, mas `_para_tela` não o mostra. Pedido ao D4: incluir `'responde_a', e.dados->'responde_a'` em `_para_tela` (sugestão que o D8 já fez no C-5). Até lá, a ponte já lê os dois e usa o que houver.

## Servidor, processamento e exibição
| Parte | Evidência exigida |
|---|---|
| Processamento | tempo do modelo informado pela função, com vínculo comprovado e tentativa única |
| Servidor (espera, preparo, gravação) | total do servidor − processamento |
| Exibição no aparelho | sai como faixa: o registro aconteceu em algum momento do envio, e os relógios não são comparados |

Sem a evidência, a parte fica vazia e a linha diz o motivo. Anexos: só a quantidade é lida; o envio deles entra em "Toque em Enviar → registro confirmado".

## Conversa limpa
- O monitoramento não escreve nada na conversa; o teste S-02 compara o fio com e sem ele.
- O texto das mensagens é descartado na leitura; o painel nunca recebe texto nem token.
- A linha do patch traz `data-conversa-limpa="1"`: a linha técnica do D7 "Neste aparelho: toque em Enviar → …" sai da conversa e o número fica só no painel. Nenhum arquivo do D7 muda; sem o atributo, ela volta.

## Integração (D7)
1. Copiar a pasta `aprovacao-visual/comunicacao/`.
2. `git apply aprovacao-visual/comunicacao/integracao/sol-v18-comunicacao.patch` (uma linha no `index.html`, depois de `estudio-joana-rapida.js`). Aplica no main `b5d3d7d` e na correção 1.1.0 do D7 (`ee266bf`) e no PR 19 (`e5c3a06`).

Volta: tirar a linha, ou `git apply -R`.

## Proposta ao D1 e ao D4 (não aplicada)
`sql/joana_comunicacao_v1.sql`: função só de leitura `public.joana_comunicacao(horas)`, com metadados das mensagens da própria pessoa. Ela traz o vínculo exato (por `responde_a` ou pelo idem do D1), a espera até a função começar, o tempo do modelo, as tentativas e o motivo da falha já classificado. Depois de aplicada, ligar com `data-servidor="rpc/joana_comunicacao"`.
Sem ela, um erro interno da função aparece como "Sem resposta", sem o motivo.

## Limites
- A medição de tela fica no aparelho que enviou (30 dias, no máximo 500) e é apagada no Sair. Um histórico único entre Galaxy Tab e Dell exige gravar a medição no servidor.
- Com o Estúdio fechado ou a aba oculta não há leitura nem alerta.
- Só aparecem as mensagens da pessoa logada.
- **P-10:** teste no Galaxy Tab e no Dell reais.

## Testes
- `bash teste/rodar.sh`: 57 de 57 (núcleo 40; navegador 17, com o `index.html` real da SOL e rota simulada, em Galaxy Tab, Dell e celular).
- `node teste/mutacoes.mjs`: 49 de 49. `bash teste/sql.sh`: 7 de 7, em Postgres descartável.
- PR 19 do D7 (`e5c3a06`), sem alterar arquivo dele: S-01 a S-10 deste pacote passam; com o patch e a pasta aplicados em cópia, passam painéis 15, modos 10, prévia da Joana rápida 7, conversa do D5 2, monitoramento 8, Hoje 5 e autores 12 verificações.

## Prévia
`bash montar-previa.sh <saida> [instantaneo-real.js]`. As respostas da prévia são simuladas e marcadas; nela, "Sem resposta" vale a partir de 40 s, para dar tempo de ver. O instantâneo real (só horários e protocolos) não entra no repositório.
