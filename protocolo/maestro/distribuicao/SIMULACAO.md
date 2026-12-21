# Simulação do Maestro — distribuição entre D1–D8

Dados fictícios de tarefas e ordens. Nada foi acionado, emitido ou gravado.

## Cenário A — Registro de Agentes REAL (D7 `da249c4`), janela aberta para todos

### Rodada única

| Dev | Estado | Motivo |
|---|---|---|
| D1 | livre | acionável pelo canal ponte-v2; carga 24 h: 1/12 |
| D2 | indisponivel | Registro: situação suspenso |
| D3 | indisponivel | canal com estado desconhecido; bloqueado na JANELA/2 |
| D4 | fora_do_registro | não está no Registro de Agentes: sem identidade, alcance e tipos de ordem cadastrados |
| D5 | indisponivel | Registro: situação proposto |
| D6 | fora_do_registro | não está no Registro de Agentes: sem identidade, alcance e tipos de ordem cadastrados |
| D7 | indisponivel | Registro: situação proposto |
| D8 | fora_do_registro | não está no Registro de Agentes: sem identidade, alcance e tipos de ordem cadastrados |

**Sugestões (a Joana emite; nada é acionado aqui):**

| Dev | Demanda | Tipo | Por quê |
|---|---|---|---|
| D1 | DM-01 — MCP v18 — conferir loginMcp | executar | prioridade 4; especialidade secundária (mcp); livre (acionável pelo canal ponte-v2; carga 24 h: 1/12); tipo "executar" permitido no Registro (papel executor) |

**Aguardando (não duplicar / respeitar andamento / dependência):**

- DM-02: já há ordem viva ORD-20261221-SIM00001 (em_andamento) para desenvolvedor-2: não duplicar
- DM-07: depende de DM-01
- DM-08: já há ordem viva ORD-20261221-SIM00001 (em_andamento) para desenvolvedor-2: não duplicar

**Impedimentos → Joana:**

- [especialista_indisponivel] D4, D8: DM-03 — D4: não está no Registro de Agentes: sem identidade, alcance e tipos de ordem cadastrados | D8: não está no Registro de Agentes: sem identidade, alcance e tipos de ordem cadastrados
- [especialista_indisponivel] D8: DM-05 — D8: não está no Registro de Agentes: sem identidade, alcance e tipos de ordem cadastrados
- [especialista_indisponivel] D6: DM-04 — D6: não está no Registro de Agentes: sem identidade, alcance e tipos de ordem cadastrados
- [especialista_indisponivel] D8: DM-06 — D8: não está no Registro de Agentes: sem identidade, alcance e tipos de ordem cadastrados
- [sem_especialista] DM-10 — nenhum desenvolvedor com validacao e tipo auditar no Registro
- [sem_especialista] DM-09 — nenhum desenvolvedor com dados-cliente e tipo executar no Registro
- [fora_do_registro] D4: não está no Registro de Agentes: sem identidade, alcance e tipos de ordem cadastrados — cadastrar (D7) e autorizar (Renato) antes de receber ordens
- [fora_do_registro] D6: não está no Registro de Agentes: sem identidade, alcance e tipos de ordem cadastrados — cadastrar (D7) e autorizar (Renato) antes de receber ordens
- [fora_do_registro] D8: não está no Registro de Agentes: sem identidade, alcance e tipos de ordem cadastrados — cadastrar (D7) e autorizar (Renato) antes de receber ordens
- [ordem_impedida] D8: TSK-20261221-SIM099 — impedimento: sem detalhe — retomada assinada, nova ordem ou decisão

## Cenário B — Registro completo (D2–D8 SIMULADOS como ativos), 3 rodadas

D3 fica fora da JANELA/2 (no HML o canal dele está inativo). D2 já trabalha na DM-02. D8 tem uma ordem impedida antiga.

### Rodada 1 (07:00 UTC)

| Dev | Estado | Motivo |
|---|---|---|
| D1 | livre | acionável pelo canal ponte-v2; carga 24 h: 1/12 |
| D2 | ocupado | trabalhando em TSK-20261221-SIM002 (execucao, em andamento) |
| D3 | indisponivel | janela fechada ou sem o agente |
| D4 | livre | acionável pelo canal ponte-v2; carga 24 h: 0/6 |
| D5 | livre | acionável pelo canal ponte-v2; carga 24 h: 0/6 |
| D6 | livre | acionável pelo canal ponte-v2; carga 24 h: 0/6 |
| D7 | livre | acionável pelo canal ponte-v2; carga 24 h: 0/6 |
| D8 | livre | acionável pelo canal ponte-v2; carga 24 h: 1/6 |

**Sugestões (a Joana emite; nada é acionado aqui):**

| Dev | Demanda | Tipo | Por quê |
|---|---|---|---|
| D1 | DM-01 — MCP v18 — conferir loginMcp | executar | prioridade 4; especialidade secundária (mcp); livre (acionável pelo canal ponte-v2; carga 24 h: 1/12); tipo "executar" permitido no Registro (papel executor) |
| D4 | DM-03 — Canal Joana — SQL v5.1 no HML | executar | prioridade 4; especialidade secundária (canal); livre (acionável pelo canal ponte-v2; carga 24 h: 0/6); tipo "executar" permitido no Registro (papel executor); preferido a D8: carga 1 |
| D7 | DM-05 — SOL v15 — juntar ramo da Joana | executar | prioridade 3; especialidade principal (frontend); livre (acionável pelo canal ponte-v2; carga 24 h: 0/6); tipo "executar" permitido no Registro (papel executor); preferido a D8: carga 1 |
| D6 | DM-04 — Painel visual — aprovação por demanda | executar | prioridade 2; especialidade principal (visual); livre (acionável pelo canal ponte-v2; carga 24 h: 0/6); tipo "executar" permitido no Registro (papel executor) |
| D8 | DM-06 — Função estudio-joana — fixar supabase-js | executar | prioridade 2; especialidade principal (funcoes); livre (acionável pelo canal ponte-v2; carga 24 h: 1/6); tipo "executar" permitido no Registro (papel executor) |
| D5 | DM-10 — Validar parecer do canal (DV) | auditar | prioridade 2; especialidade secundária (validacao); livre (acionável pelo canal ponte-v2; carga 24 h: 0/6); tipo "auditar" permitido no Registro (papel revisor); não é o autor da entrega (D4) |

**Aguardando (não duplicar / respeitar andamento / dependência):**

- DM-02: já há ordem viva ORD-20261221-SIM00001 (em_andamento) para desenvolvedor-2: não duplicar
- DM-07: depende de DM-01
- DM-08: já há ordem viva ORD-20261221-SIM00001 (em_andamento) para desenvolvedor-2: não duplicar

**Impedimentos → Joana:**

- [sem_especialista] DM-09 — nenhum desenvolvedor com dados-cliente e tipo executar no Registro
- [ordem_impedida] D8: TSK-20261221-SIM099 — impedimento: sem detalhe — retomada assinada, nova ordem ou decisão

### Rodada 2 (09:00 UTC) — entregas de D1 e D4; D7 conclui sem ENTREGA

| Dev | Estado | Motivo |
|---|---|---|
| D1 | livre | acionável pelo canal ponte-v2; carga 24 h: 2/12 |
| D2 | ocupado | trabalhando em TSK-20261221-SIM002 (execucao, em andamento) |
| D3 | indisponivel | janela fechada ou sem o agente |
| D4 | livre | acionável pelo canal ponte-v2; carga 24 h: 1/6 |
| D5 | ocupado | trabalhando em TSK-20261221-SIM010 (auditoria-1, em andamento) |
| D6 | ocupado | trabalhando em TSK-20261221-SIM004 (execucao, em andamento) |
| D7 | livre | acionável pelo canal ponte-v2; carga 24 h: 1/6 |
| D8 | ocupado | trabalhando em TSK-20261221-SIM006 (execucao, em andamento) |

**Andamento recebido:**

- DM-01: entregue por dev1-claude — rf-sistemas/solutions-estudio@aaaaaaa (claude/d1-mcp-v18)
- DM-01-AUD: aberta — entrega de D1 precisa de auditoria independente
- DM-03: entregue por desenvolvedor-4 — rf-sistemas/solutions-estudio@bbbbbbb (claude/d4-v51)
- DM-03-AUD: aberta — entrega de D4 precisa de auditoria independente
- DM-05: em_decisao por desenvolvedor-7 — concluída sem a linha ENTREGA

**Sugestões (a Joana emite; nada é acionado aqui):**

| Dev | Demanda | Tipo | Por quê |
|---|---|---|---|
| D4 | DM-07 — Recebimento automático — passo 4 (agenda) | executar | prioridade 3; especialidade secundária (sql); livre (acionável pelo canal ponte-v2; carga 24 h: 1/6); tipo "executar" permitido no Registro (papel executor); preferido a D1: carga 2 |

**Aguardando (não duplicar / respeitar andamento / dependência):**

- DM-02: já há ordem viva ORD-20261221-SIM00001 (em_andamento) para desenvolvedor-2: não duplicar
- DM-04: já há ordem viva ORD-20261221-SIM00014 (em_andamento) para desenvolvedor-6: não duplicar
- DM-06: já há ordem viva ORD-20261221-SIM00015 (em_andamento) para desenvolvedor-8: não duplicar
- DM-08: já há ordem viva ORD-20261221-SIM00001 (em_andamento) para desenvolvedor-2: não duplicar
- DM-10: já há ordem viva ORD-20261221-SIM00016 (em_andamento) para desenvolvedor-5: não duplicar
- DM-01-AUD: especialista ocupado: D5 (respeitar o trabalho em andamento)
- DM-03-AUD: especialista ocupado: D5 (respeitar o trabalho em andamento)

**Impedimentos → Joana:**

- [conclusao_sem_entrega] desenvolvedor-7: DM-05 — conclusão de desenvolvedor-7 sem a linha ENTREGA: repo= ramo= commit= — a demanda fica em decisão (não é reatribuída)
- [sem_especialista] DM-09 — nenhum desenvolvedor com dados-cliente e tipo executar no Registro
- [ordem_impedida] D8: TSK-20261221-SIM099 — impedimento: sem detalhe — retomada assinada, nova ordem ou decisão

**Livres sem atividade:**

- D1: livre, sem demanda elegível nas especialidades backend, mcp, sql
- D7: livre, sem demanda elegível nas especialidades frontend, visual

### Rodada 3 (11:00 UTC) — D2 entrega a DM-02; D3 volta à janela

| Dev | Estado | Motivo |
|---|---|---|
| D1 | livre | acionável pelo canal ponte-v2; carga 24 h: 2/12 |
| D2 | livre | acionável pelo canal ponte-v2; carga 24 h: 1/6 |
| D3 | livre | acionável pelo canal ponte-v2; carga 24 h: 0/6 |
| D4 | ocupado | trabalhando em TSK-20261221-SIM007 (execucao, em andamento) |
| D5 | ocupado | trabalhando em TSK-20261221-SIM010 (auditoria-1, em andamento) |
| D6 | ocupado | trabalhando em TSK-20261221-SIM004 (execucao, em andamento) |
| D7 | livre | acionável pelo canal ponte-v2; carga 24 h: 1/6 |
| D8 | ocupado | trabalhando em TSK-20261221-SIM006 (execucao, em andamento) |

**Andamento recebido:**

- DM-02: entregue por desenvolvedor-2 — rf-sistemas/ia-propria-solutions@ccccccc (claude/d2-m7)
- DM-02-AUD: aberta — entrega de D2 precisa de auditoria independente

**Sugestões (a Joana emite; nada é acionado aqui):**

| Dev | Demanda | Tipo | Por quê |
|---|---|---|---|
| D3 | DM-01-AUD — Auditoria de MCP v18 — conferir loginMcp | auditar | prioridade 4; especialidade principal (auditoria); livre (acionável pelo canal ponte-v2; carga 24 h: 0/6); tipo "auditar" permitido no Registro (papel auditor); não é o autor da entrega (D1) |

**Aguardando (não duplicar / respeitar andamento / dependência):**

- DM-04: já há ordem viva ORD-20261221-SIM00014 (em_andamento) para desenvolvedor-6: não duplicar
- DM-06: já há ordem viva ORD-20261221-SIM00015 (em_andamento) para desenvolvedor-8: não duplicar
- DM-07: já há ordem viva ORD-20261221-SIM00017 (em_andamento) para desenvolvedor-4: não duplicar
- DM-08: duplicada de DM-02 (mesma tarefa e finalidade): não gerar outra ordem
- DM-10: já há ordem viva ORD-20261221-SIM00016 (em_andamento) para desenvolvedor-5: não duplicar
- DM-03-AUD: especialista ocupado: D3, D5 (respeitar o trabalho em andamento)
- DM-02-AUD: especialista ocupado: D3, D5 (respeitar o trabalho em andamento)

**Impedimentos → Joana:**

- [sem_especialista] DM-09 — nenhum desenvolvedor com dados-cliente e tipo executar no Registro
- [ordem_impedida] D8: TSK-20261221-SIM099 — impedimento: sem detalhe — retomada assinada, nova ordem ou decisão

**Livres sem atividade:**

- D1: livre, sem demanda elegível nas especialidades backend, mcp, sql
- D2: livre, sem demanda elegível nas especialidades ia, backend
- D7: livre, sem demanda elegível nas especialidades frontend, visual

