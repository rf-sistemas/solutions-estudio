# Maestro · distribuição automática de atividades D1–D8 (D1, 21/12/2026) — proposta com simulação

**Só cálculo.** Nada acionado, emitido, implantado ou gravado. As sugestões saem para a Joana, que continua sendo quem emite (`ordem_emitir`, dentro da JANELA/2).

## Reaproveitado (sem cópia; injetado em `distribuir(…, dep)`)
| Peça | Dono · commit | Uso |
|---|---|---|
| `avaliarAcionamento` | Registro de Agentes, D7 `da249c4` (`registro-agentes/registro-core.mjs`) | situação, canal, janela, bloqueio; papel, tipos de ordem e teto de 24 h dos agentes |
| `classificarFila`, `conferirDuplicidade` | fila da Central, D4 (`autonomia-d4/fila/classificar.mjs` @ v16 `5e13325`) | o que está em andamento, pendente, impedido; chave de duplicidade da Central |
| `lerEntrega` | coordenação, D4 (`autonomia-d4/coordenacao/proximo-passo.mjs`) | a linha `ENTREGA: repo= ramo= commit=` das conclusões |

**Painel visual:** não há painel novo. A saída (`SIMULACAO.json`) tem agentes, andamento, sugestões, espera e impedimentos, para o painel do D6 consumir se a coordenação quiser.

## Regras
1. **Disponível** = está no Registro, situação ativa, acionável (canal, janela e sem bloqueio), abaixo do teto de 24 h e sem ordem viva. Estado "desconhecido" conta como indisponível e vira aviso.
2. **Entrega com `ENTREGA:`:** a demanda vira "entregue" e abre a auditoria, nunca para o autor. Conclusão **sem** `ENTREGA:` fica "em decisão" e vai à Joana, sem ser reatribuída.
3. **Elegível** = pendente, com dependências concluídas e sem duplicidade:
   - nem ordem viva na Central com a mesma tarefa e finalidade, em ninguém;
   - nem outra demanda com a mesma chave.
4. **Escolha:**
   - ordem: maior prioridade, depois a mais antiga;
   - o candidato precisa ter especialidade, tipo de ordem no Registro e papel compatível;
   - desempate: especialidade principal, depois menor carga em 24 h, depois o apelido;
   - no máximo 1 sugestão por agente. Cada sugestão traz os **motivos**.
5. **Impedimentos à Joana:**
   - agente fora do Registro ou com estado desconhecido;
   - ordem impedida;
   - demanda sem especialista;
   - especialista indisponível;
   - conclusão sem `ENTREGA:`.

## Resultado da simulação (`SIMULACAO.md`; dados de tarefa fictícios)
- **Cenário A, Registro REAL de hoje:** só o **D1** é acionável.

  | Dev | Situação no Registro |
  |---|---|
  | D2 | suspenso, canal não configurado |
  | D3 | canal desconhecido ou bloqueado na janela |
  | D5, D7 | propostos, sem tipos de ordem |
  | D4, D6, D8 | **fora do Registro** |

  O Maestro sugere 1 atividade ao D1 e leva 10 impedimentos à Joana, com o motivo de cada um.
- **Cenário B, Registro completo (D2–D8 simulados), 3 rodadas:**
  - **Rodada 1:** 6 atividades distribuídas.
  - **Rodada 2:**
    - entregas de D1 e D4 abrem as auditorias;
    - a DM-07 é liberada pela dependência;
    - a conclusão sem `ENTREGA:` do D7 vai à Joana.
  - **Rodada 3:**
    - a entrega do D2 abre a auditoria;
    - o D3 volta à janela e recebe a auditoria do D1;
    - o pedido repetido DM-08 é barrado como duplicado.
  - **Em todas as rodadas:** o trabalho do D2 em andamento é respeitado, a ordem impedida do D8 e a demanda sem especialista (DM-09) vão à Joana, e os livres sem atividade aparecem listados.

## Provas
- `distribuicao.test.mjs`: **15/15** (12 de propriedade sobre a simulação + 3 de regras isoladas).
- Contraprova por mutação: 9 regras, **9 pegas** (`saida-mutacoes.txt`).
- Uso: `REGISTRO=<git archive da249c4 registro-agentes> node --test distribuicao.test.mjs` e `node simulacao.mjs <dir> SIMULACAO.md`.

## Para virar operação (decisões; nada feito)
- **Especialidades:** o Registro ainda não tem o campo. Aqui estão como proposta do D1 (`cenarios.mjs`), e cabe ao D7 acrescentar ao `REGISTRO-AGENTES`.
- **D4, D6 e D8:** precisam ser cadastrados no Registro (D7) e autorizados (Renato) antes de receber ordens.
- **D2, D3, D5 e D7:** é preciso resolver a situação e o canal de cada um, como mostra o cenário A.
- **Integração:** uma ferramenta **só de leitura** no MCP da Joana ("sugestões do Maestro") que chama `distribuir` com o painel e o Registro reais. Implantação só com autorização.
