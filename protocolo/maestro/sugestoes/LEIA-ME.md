# Maestro · fase 2 · `maestro_sugestoes` (D1, 21/12/2026) — ferramenta só de leitura

**Situação:** desenvolvida e testada. **Não implantada.** Nada acionado. Permissões e HML sem alteração. Sem despesas.

A v18 não muda. A ferramenta entra só **depois** da v18, por um patch de 2 linhas (`PATCH-POS-V18-index.diff`). A comunicação automática (v0.2) também não foi tocada.

## O que ela lê (e nada mais)

| Leitura | Função já existente | Escreve? |
|---|---|---|
| ordens e atividade (14 dias) e canais | `pts_central('painel')` | não (o ramo `painel` só faz `select`) |
| janela aberta e saldo por agente | `pts_central_janela('situacao')` | não (`_central_saldo` é STABLE) |
| tarefas PTS | `pts_hml_joana('listar')` | não |
| decisões pendentes do Renato | `pts_hml_joana('decisoes')` | não |
| Registro de Agentes | D7 `da249c4`, importado do commit fixado (sem cópia) com SHA-256 conferido no teste | — |

Fica de fora `pts_central_janela('avaliar')`: ele grava impedimento.

Se uma fonte falhar, ela aparece em `fontes_nao_lidas`. Nada que dependa dessa fonte vira "disponível".

## Os seis estados

A precedência é: Sem cadastro → Trabalhando → Aguardando decisão → Canal inativo → Situação desconhecida → Disponível.

| Estado | Quando |
|---|---|
| **Sem cadastro** | não está no Registro **e** não tem canal na Central, com as duas fontes lidas |
| **Trabalhando** | tem ordem em andamento na fila do D4, ou ordem pendente válida já destinada a ele |
| **Aguardando decisão** | tem ordem impedida, ou decisão pendente do Renato numa tarefa que ele executa (o revisor não fica preso) |
| **Canal inativo** | canal da Central desligado ou ausente, agente bloqueado, situação fora de "ativo", Registro diz que não aciona, ou a Central recusa agora (sem janela, intervalo, teto) |
| **Situação desconhecida** | falta fonte, leitura com mais de 10 min, Registro "desconhecido", ou cadastro só numa das fontes |
| **Disponível para acionamento** | só com **prova positiva de todas as fontes**: Registro ativo e acionável, canal ligado, Central "pode", leitura recente e nada vivo na fila |

**Regra-mãe:** um agente nunca fica disponível só por não ter atividade registrada. Duas travas independentes garantem isso.

A sugestão de atividade (fase 1) também tem duas travas: o distribuidor recebe janela só para os disponíveis, e a lista final passa de novo pelo filtro.

Cada agente sai com:
- os **fatos**, cada um com a fonte (registro, central, fila, pts);
- as **próximas ações**, dizendo de quem é a vez (Joana, Renato ou D7) e por quê.

## Resultado com os dados reais (HML, 21/12 03:40 UTC)

| Estado | Agentes | Motivo principal |
|---|---|---|
| Aguardando decisão | D1 | 5 ordens impedidas, 8 decisões pendentes, canal da Central desligado e sem janela |
| Aguardando decisão | D2 | 1 ordem impedida, 2 decisões pendentes, suspenso no Registro e bloqueado na Central |
| Canal inativo | D3 | bloqueado: só pelo canal segregado, depois da autorização |
| Canal inativo | D5, D7 | "proposto" no Registro, sem canal na Central |
| Sem cadastro | D4, D6, D8 | — |
| Disponível ou trabalhando | ninguém | — |

**Sugestões:** nenhuma, porque ninguém tem prova positiva de disponibilidade.

**Observação real:** as 14 conclusões de "executar" do período estão sem a linha `ENTREGA: repo= ramo= commit=`. Por isso a abertura automática de auditoria não dispara.

O relatório completo, com ações por agente, está no solutions-tests (privado). Os dados do HML não entram neste repositório, que é público.

## Provas

- **Testes:** `sugestoes.test.mjs`, **12/12** (MS-1 a MS-12).
  - Rodam com `REGISTRO=<git archive da249c4 registro-agentes> LEITURA=<retrato do solutions-tests> node --test sugestoes.test.mjs`.
  - A fase 1 continua com 15/15.
- **Contraprova:** 12 regras desligadas, **12 pegas** (`saida-mutacoes.txt`).
  - Nas duas regras com trava dupla, desliguei as duas travas juntas: cada trava sozinha é coberta pela outra.
- **Deno** (`saida-deno.txt`):
  - `deno check ferramenta.ts`: 0 erro.
  - A ferramenta, rodando com o retrato real, chama só as 4 leituras e é registrada sem escrita (`readOnlyHint`).
  - `deno check` do index da v21 da v18 com o patch aplicado, numa árvore temporária que foi descartada: 0 erro.
- **Projeção fechada:** a ferramenta não devolve texto livre do banco (detalhe de impedimento, motivo de bloqueio). O teste MS-9 confere isso com o retrato real.

## Para usar (decisões; nada feito)

1. Implantar primeiro a v18, na ordem já combinada com o SQL v5.1 do D4.
2. Depois, uma versão seguinte com `PATCH-POS-V18-index.diff`: +1 ferramenta só de leitura. A implantação depende de autorização.
3. **D7:** campo `especialidades` no Registro (hoje é proposta do D1 em `../distribuicao/cenarios.mjs`) e cadastro de D4, D6 e D8.
4. **Joana:** pedir a linha `ENTREGA:` nas conclusões, para a auditoria automática funcionar.
