# Comunicação da Joana: monitoramento (D6, 21/12/2026)

Situação: **prévia para aprovação do Renato.** Ramo isolado `claude/d6-monitoramento-joana`, a partir do main `b5d3d7d` (SOL v18). Nada integrado, implantado ou gravado no banco.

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
| Sem resposta própria | a pessoa mandou outra mensagem antes de a Joana responder a esta | não |
| Falha | impedimento na cadeia ou erro da função (este só com a função proposta ao D1) | sim |
| Gravada, não exibida | a resposta está no servidor e não apareceu em 10 s na conversa aberta | sim |
| Não enviada | guardada no aparelho, sem protocolo | sim |
| Rota fora do ar | duas leituras seguidas sem resposta | sim |

Recebimento, trecho e resposta parcial não contam como resposta (regra do D5). Sem medição no aparelho, "Tela" fica vazio e a meta é conferida só pelo servidor. Se a pessoa sai da conversa durante a espera, esse tempo não vira atraso de tela.

## Conversa limpa
- O monitoramento não escreve nada na conversa; o teste S-02 compara o fio com e sem ele.
- O texto das mensagens é descartado na leitura; o painel nunca recebe texto nem token.
- Opcional, desligado: `data-conversa-limpa="1"` esconde da conversa a linha técnica do D7 "Neste aparelho: toque em Enviar → …". O número continua no painel.

## Integração (D7)
1. Copiar a pasta `aprovacao-visual/comunicacao/`.
2. `git apply aprovacao-visual/comunicacao/integracao/sol-v18-comunicacao.patch` (uma linha no `index.html`, depois de `estudio-joana-rapida.js`). Aplica no main `b5d3d7d` e na correção 1.1.0 do D7 (`ee266bf`).

Volta: tirar a linha, ou `git apply -R`.

## Proposta ao D1 e ao D4 (não aplicada)
`sql/joana_comunicacao_v1.sql`: função só de leitura `public.joana_comunicacao(horas)`, com metadados das mensagens da própria pessoa. Ela traz a espera até a função começar, o tempo do modelo, as tentativas e o motivo da falha já classificado. Depois de aplicada, ligar com `data-servidor="rpc/joana_comunicacao"`.
Sem ela, um erro interno da função aparece como "Sem resposta", sem o motivo.

## Limites
- A medição de tela fica no aparelho que enviou (30 dias, no máximo 500) e é apagada no Sair. Um histórico único entre Galaxy Tab e Dell exige gravar a medição no servidor.
- Com o Estúdio fechado ou a aba oculta não há leitura nem alerta.
- Só aparecem as mensagens da pessoa logada.
- **P-10:** teste no Galaxy Tab e no Dell reais.

## Testes
- `bash teste/rodar.sh`: 32 de 32 (núcleo 19; navegador 13, com o `index.html` real da SOL e rota simulada, em Galaxy Tab, Dell e celular).
- `node teste/mutacoes.mjs`: 17 de 17. `bash teste/sql.sh`: 6 de 6, em Postgres descartável.
- Com o patch, no main: painéis 15, modos 10, e conversa do D5, monitoramento e Hoje da v18 somam 15, sem falhas. Com a correção 1.1.0 do D7: S-01 a S-04.

## Prévia
`bash montar-previa.sh <saida> [instantaneo-real.js]`. As respostas da prévia são simuladas e marcadas; nela, "Sem resposta" vale a partir de 40 s, para dar tempo de ver. O instantâneo real (só horários e protocolos) não entra no repositório.
