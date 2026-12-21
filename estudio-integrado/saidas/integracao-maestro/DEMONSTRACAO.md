# Demonstração · integração ponta a ponta (Joana × Estúdio × Maestro) — laboratório isolado

Gerado em 2026-12-21T17:28:09Z, em 2.1 s. Maestro do D1 @82592d5, Registro do D7 @da249c4, canal do D4 v4 @9835cf8 (banco estudio_joana/4 no Postgres 16 descartável).
**Simulado:** autorização do D1 e do D3 (Registro ativo, canal ligado, janela aberta), assinatura da ordem, o trabalho dos agentes e os commits. Nada sai da máquina; Motor não chamado.

| Passo | Quem | O que aconteceu | Evidência | s |
|---|---|---|---|---|
| 1 | Renato | envia a demanda pela conversa do Estúdio (destino Joana) | protocolo DEM-20261221-ZTG9ZXQP pela rota do D4 v4; Motor: 0 pedidos | 0.1 |
| 2 | Joana | recebe na caixa (estudio_caixa) e identifica a demanda | área sql (palavra-chave "relatório"); título "Preciso de um relatório semanal de entregas do projeto de teste, com o total …" | 0.6 |
| 3 | Joana → Maestro | consulta a disponibilidade (estadoDosAgentes do D1 sobre painel, janela, tarefas, decisões e Registro D7) | D1: Disponível para acionamento · D2: Canal inativo · D3: Disponível para acionamento · D4: Sem cadastro · D5: Canal inativo · D6: Sem cadastro · D7: Canal inativo · D8: Sem cadastro | 0.6 |
| 4 | Maestro | identifica o desenvolvedor habilitado e disponível | D1: prioridade 3; especialidade secundária (sql); livre (acionável pelo canal ponte-v2; carga 24 h: 0/6); tipo "executar" permitido no Registro (papel executor) | 0.6 |
| 5 | Maestro → Joana | encaminha a atividade (simulação: emissão da ordem proposta pelo Maestro) | tarefa TSK-20261221-071VXK ligada ao pedido (estudio_encaminhar) · ordem ORD-20261221-7DKW2Z00 (executar) para dev1-claude | 0.6 |
| 6 | D1 (simulado) | registra início (recebida, sessão, execução) e conclusão com a linha ENTREGA | ENTREGA: repo=rf-sistemas/solutions-estudio ramo=claude/dev1-claude-tsk-20261221-071vxk commit=6b0e440b51b2f88ccf789a214bceabbf1cc3a61d | 0.9 |
| 7 | Maestro → D3 (simulado) | reconhece a entrega, abre a auditoria independente; o D3 aprova vinculado à ordem e ao commit | entrega 6b0e440 de D1 precisa de auditoria independente (rodada 1) · ordem ORD-20261221-TVEBMX90 · demanda aprovada_pelo_auditor | 1.5 |
| 8 | Renato | recebe o resultado na mesma conversa e aprova (APROVO <versão>) | aviso: "Pronto para a sua aprovação: a entrega (versão 6b0e440) foi aprovada pela auditoria independente de D3 (ORD-20261221-TVEBMX90). Para aprovar, responda exatamente: APROVO 6b0e440. Para pedir ajuste, use "Pedir correção"." → decisão aprovar → demanda encerrada | 2.0 |

## O que o Renato viu na conversa (textos do D4 + avisos da ponte)

- Renato (pedido): Preciso de um relatório semanal de entregas do projeto de teste, com o total por agente.
- Joana (resposta_joana): Recebi o seu pedido DEM-20261221-ZTG9ZXQP e identifiquei como demanda de sql: "Preciso de um relatório semanal de entregas do projeto de teste, com o total …". Estou consultando a disponibilidade dos desenvolvedores no Maestro.
- Joana (encaminhado): Pedido encaminhado ao Maestro como tarefa TSK-20261221-071VXK.
- maestro (andamento): Ordem emitida.
- Joana (resposta_joana): O Maestro encaminhou o seu pedido a D1 (prioridade 3; especialidade secundária (sql)). Você acompanha aqui o início, a entrega e a auditoria.
- maestro (andamento): O agente recebeu a ordem.
- maestro (andamento): O agente começou a sessão.
- maestro (andamento): Em execução.
- maestro (entrega): Entrega registrada (versão 6b0e440). Confira e, se precisar, peça correção.
- revisor (revisao): A entrega está em revisão.
- revisor (revisao): A entrega está em revisão.
- revisor (aprovado): A revisão aprovou a entrega.
- Joana (resposta_joana): Pronto para a sua aprovação: a entrega (versão 6b0e440) foi aprovada pela auditoria independente de D3 (ORD-20261221-TVEBMX90). Para aprovar, responda exatamente: APROVO 6b0e440. Para pedir ajuste, use "Pedir correção".
- Renato (mensagem_solicitante): APROVO 6b0e440
- Joana (resposta_joana): Encerrado: aprovado pela auditoria (ORD-20261221-TVEBMX90) e por você em 2026-12-21 17:28 UTC. Versão 6b0e440.

## Ordens na Central do laboratório

- ORD-20261221-TVEBMX90 · auditar · desenvolvedor-3 · concluida · [finalidade: auditoria-1] Auditoria 1 de Preciso de um relatório semanal de entregas do projeto de teste, com o total …
- ORD-20261221-7DKW2Z00 · executar · dev1-claude · concluida · [finalidade: execucao] Preciso de um relatório semanal de entregas do projeto de teste, com o total …

Estado do Maestro salvo pela ponte (JSON + sha256 do D1): rodada 4, 2 demandas (DM-DEM-20261221-ZTG9ZXQP=encerrada, DM-DEM-20261221-ZTG9ZXQP-AUD1=concluida).
