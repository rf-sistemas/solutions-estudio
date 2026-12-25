# Monitoramento D1–D8 × estado_operacional (D6, 25/12/2026)

**Situação: laboratório, para aprovação, desligado.** Ramo `claude/d6-estado-operacional`, a partir do `main` 9c1c9fe.
Lê o contrato real do D1, `JOANA-OPERACIONAL/2` (`e8b99c1`, ainda não instalado no HML). Nada do D1 ou do D7 foi alterado.

## Classificação
| Situação | Quando |
|---|---|
| 🟢 Trabalhando | ordem em curso com registro próprio, ou sessão manual aberta (até 12 h) |
| 🔴 Impedido | impedimento **geral**: bloqueio da política da Central, ou sessão manual impedida |
| 🔵 Disponível | a Central confirma `pode_emitir_agora`, sem ordem à espera nem sessão manual aberta |
| 🟡 Aguardando | a Central segura (cota, intervalo, sem janela), ordem à espera, ou aprovação pendente sem confirmação da Central |
| ⚪ Sem informação | o resto. D4 a D8 não têm canal na Central: o documento não os cobre |

- **Ordem impedida trava só a finalidade dela.** Não torna o desenvolvedor impedido. Com a confirmação da Central, aparece 🔵 "para outras finalidades".
- O que segue pendente (impedimento, entrega aguardando aprovação) continua no cartão, sem esconder a disponibilidade.
- Sem a resposta da Central (atributo desligado ou leitura com mais de 15 min), vale a regra anterior: ordem impedida = 🔴.

## Ordem impedida: três respostas separadas
| Pergunta | De onde vem | Respostas |
|---|---|---|
| Validade | `vencida`, `expira_em` | no prazo até…, vencida em…, não informada |
| Impedimento | registro da ordem + regras V1 a V3 | em aberto; causa encerrada com evidência, sem baixa na Central |
| Novo acionamento | `chaves_ocupadas` + `pode_emitir_agora` | mesma finalidade: só depois da baixa, já não ocupada, ou conferir; outra finalidade: pode, não agora, não informado |

Vencer não encerra impedimento nem libera a finalidade. Só sai da espera a ordem vencida que ninguém recebeu.

## Espera de recebimento, retomada e falta de resposta (P-1 a P-6 do D5, 25/12)
Vale nas duas leituras, com e sem o atributo. Sem esses fatos na Central, o painel dá exatamente o mesmo resultado do 857bb3a.

| Achado | O que o painel mostra |
|---|---|
| P-1 | Última fase `retomada`, ou ordem acionada sem recebimento: nunca "pode agora", mesmo que a Central responda `pode_emitir_agora = true`. O detalhe avisa quando a Central ainda diz que pode |
| P-2 | Segunda tentativa sem recebimento: 🔴 "precisa da decisão do Renato". Volta à regra por finalidade quando o desenvolvedor registra algo depois. Decisão `agente_parado` não conta como entrega |
| P-3 | Tempo desde o **primeiro** acionamento (não zera no redisparo), tentativa 1 ou 2 de 2, previsão da Central e ⚠ depois de 5 min |
| P-4 | Leitura antiga: 🟡 Aguardando, também quando há impedimento mais velho de outra finalidade |
| P-5 | `acionamento_falhou` ou `ultimo_resultado = falhou`: "acionamento falhou (o canal respondeu 503)", com ⚠ na hora |
| P-6 | ⚠ duas sessões. Com identificador de sessão diferente é certeza; dois recebimentos sem ele são "possíveis 2 sessões". Reabertura assinada no meio não alerta |

- Vencer não libera: ordem acionada que venceu sem recebimento segue 🟡 até o desenvolvedor registrar algo depois. Ordem que nunca foi acionada segue a regra já aprovada.
- Vencida (V-1 do D5): o painel informa que a Central registrará o impedimento e não prevê novo acionamento. No prazo, os textos são os do `50f8962`.
- Validade mínima (OBS-1 do D5): a Central recusa acionar ordem que vence antes do mínimo dela. O painel faz essa conta para a hora prevista do novo acionamento e, se não couber, informa o impedimento em vez da próxima tentativa.
- "Esquecida?": passaram 10 min da hora de a Central agir e não há registro.
- Prazo de retomada, número de retomadas, validade mínima e ciclo vêm da Central no campo `limites` (**`CONTRATO-LIMITES.md`**, a fornecer pelo D1). O painel não tem valor de reserva: sem eles, diz "novo acionamento não confirmado" e não prevê nada. O alerta de 5 min é regra do painel, para todos.
- Leitura com mais de 15 min pelo relógio da tela: "pode agora" vira "Disponibilidade não confirmada" no cartão, no detalhe e no Resumo, e o desenvolvedor deixa de aparecer 🔵 por essa permissão. Uma recusa da Central, os impedimentos e o que está em curso não mudam. Quando chega leitura válida, tudo volta sozinho, sem clique.
- Com o modo operacional desligado (ou a rota fora do ar), o mesmo limite de 15 min vale para a leitura atual (R-1 do D5): nenhum 🔵 continua, venha da Central, de sessão manual ou do Maestro; aparece "Disponibilidade não confirmada". As outras situações não mudam.
- Ordem sem data de validade, ou limites ausentes: nenhum acionamento previsto e nenhum valor vazio no texto.
- O painel só mostra. Impedir de fato o segundo acionamento ou a segunda sessão é da Central (D1).

## Leitura
- `GET /pts/v1/painel/operacional?cursor=…&tarefas=TSK-…,TSK-…`. O cursor é opaco, volta igual e só avança depois que a página foi somada. Resposta perdida repete do mesmo ponto.
- `tarefas` leva até 5 tarefas (limite do D1) das ordens impedidas mais recentes, na **mesma** leitura. Acima disso, "conferir na Central".
- `ha_mais`: no máximo 4 páginas por atualização; o resto segue na próxima. Repetição sai pelo `id`.
- As abertas vêm de 40 em 40, no prazo primeiro. Se a página chegou às vencidas, as que ficaram fora também estão vencidas; a data delas não é informada.
- Uma leitura completa só na abertura, a cada 30 min (`data-base-min`), no "Atualizar agora", ou quando o documento não basta: ordem que some sem encerramento, decisões que mudaram, cursor à frente do banco ou parado.

Consultas medidas no navegador, 1 hora com atualização a cada 5 min: **52 hoje, 25 com o atributo** (12 completas + 13 operacionais).

## Para ligar
1. **D1:** instalar `public.joana_operacional` (roteiro dele) e publicar na Edge da Central a rota acima (pronta em laboratório no `180bdae`, não publicada): mesma conferência de operador de `/pts/v1/painel/central`,
   repassa `cursor` e `tarefas` (lista) e devolve o documento sem mudança. O e8b99c1 só tem a porta do MCP; **a rota ainda não está no ar**. Cursor recusado: responder 400.
2. **D7:** aplicar `integracao/estado-operacional.patch` (acrescenta `data-operacional` à linha que já existe).

Sem a rota (404, 401, 403): o painel avisa, segue com as leituras de hoje e não insiste até o "Atualizar agora". Volta: tirar o atributo.

## Testes
- `node --test operacional/teste-operacional.cjs` (23).
- `node --test operacional/teste-espera.cjs`: PN-01 a PN-13, V-1 e OBS-1. `node --test operacional/teste-limites.cjs`: LM-01 a LM-08, LV-T3, FP-01, FP-02 e R-1. No navegador, LV-T3 e FP-03 (as duas leituras) e R-1: `--test-name-pattern="LV-T3|FP-03|R-1"`. `teste/acompanhamento-e2e.mjs --test-name-pattern="TL-0|PN-14"`: TL-01 a TL-04 e PN-14. Linha do tempo fictícia em `operacional/exemplo-espera.js`.
- `bash operacional/contrato-d1.sh` (3): função real do D1 num PostgreSQL 16 descartável, com a Central da bancada dele. A Central aceita outra finalidade e recusa a mesma,
  como o painel diz; 155 fases e 60 abertas antigas, seguindo o cursor, deixam o painel igual ao banco.
- `teste/acompanhamento-e2e.mjs`, casos E-OP (7), rota simulada. `teste/mutacoes.mjs`: 96 defeitos plantados nesta parte (42 + 24 da espera + 30 dos limites e da validade da leitura).

## Também corrigido
Os envios da `ponte-agentes` escondiam os ramos do D4 ao D8 no sinal do GitHub. Agora lê a lista de ramos e só pede a data do que mudou. Vale mesmo sem o atributo.

## Limites
- A rota do painel foi simulada; os dados reais da prévia vieram de SELECT com as mesmas contas da função do D1.
- O resumo automático (`automatico/`, não instalado) só avisa impedimento geral; os de finalidade saem no resumo da Joana, por ordem.
- Os casos PN e TL foram escritos pelo D6 a partir da lista de aceite; não são os arquivos de teste do D5.
- Não testado em Galaxy Tab nem Dell reais.
