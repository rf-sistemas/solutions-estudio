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

## Leitura
- `GET /pts/v1/painel/operacional?cursor=…&tarefas=TSK-…,TSK-…`. O cursor é opaco, volta igual e só avança depois que a página foi somada. Resposta perdida repete do mesmo ponto.
- `tarefas` leva até 5 tarefas (limite do D1) das ordens impedidas mais recentes, na **mesma** leitura. Acima disso, "conferir na Central".
- `ha_mais`: no máximo 4 páginas por atualização; o resto segue na próxima. Repetição sai pelo `id`.
- As abertas vêm de 40 em 40, no prazo primeiro. Se a página chegou às vencidas, as que ficaram fora também estão vencidas; a data delas não é informada.
- Uma leitura completa só na abertura, a cada 30 min (`data-base-min`), no "Atualizar agora", ou quando o documento não basta: ordem que some sem encerramento, decisões que mudaram, cursor à frente do banco ou parado.

Consultas medidas no navegador, 1 hora com atualização a cada 5 min: **52 hoje, 25 com o atributo** (12 completas + 13 operacionais).

## Para ligar
1. **D1:** instalar `public.joana_operacional` (roteiro dele) e publicar na Edge da Central a rota acima: mesma conferência de operador de `/pts/v1/painel/central`,
   repassa `cursor` e `tarefas` (lista) e devolve o documento sem mudança. O e8b99c1 só tem a porta do MCP; **esta rota falta**. Cursor recusado: responder 400.
2. **D7:** aplicar `integracao/estado-operacional.patch` (acrescenta `data-operacional` à linha que já existe).

Sem a rota (404, 401, 403): o painel avisa, segue com as leituras de hoje e não insiste até o "Atualizar agora". Volta: tirar o atributo.

## Testes
- `node --test operacional/teste-operacional.cjs` (23).
- `bash operacional/contrato-d1.sh` (3): função real do D1 num PostgreSQL 16 descartável, com a Central da bancada dele. A Central aceita outra finalidade e recusa a mesma,
  como o painel diz; 155 fases e 60 abertas antigas, seguindo o cursor, deixam o painel igual ao banco.
- `teste/acompanhamento-e2e.mjs`, casos E-OP (7), rota simulada. `teste/mutacoes.mjs`: 42 defeitos plantados nesta parte.

## Também corrigido
Os envios da `ponte-agentes` escondiam os ramos do D4 ao D8 no sinal do GitHub. Agora lê a lista de ramos e só pede a data do que mudou. Vale mesmo sem o atributo.

## Limites
- A rota do painel foi simulada; os dados reais da prévia vieram de SELECT com as mesmas contas da função do D1.
- O resumo automático (`automatico/`, não instalado) só avisa impedimento geral; os de finalidade saem no resumo da Joana, por ordem.
- Não testado em Galaxy Tab nem Dell reais.
