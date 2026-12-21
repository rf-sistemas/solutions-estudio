# Demonstração · integração ponta a ponta (Joana × Estúdio × Maestro) — laboratório isolado

Gerado em 2026-12-21T18:30:11Z, em 2.8 s. Maestro do D1 @040253f (MAESTRO-CICLO/2), Registro do D7 @da249c4, canal do D4 v4 @9835cf8, ponte D8-PONTE-MAESTRO/2 (banco estudio_joana/4 no Postgres 16 descartável).
**Simulado:** autorização do D1 e do D3 (Registro ativo, canal ligado, janela aberta), assinatura da ordem, o trabalho dos agentes, os commits e o "git remoto" (evidência E-7), e a linha da decisão na PTS (no real só a rota de decisão com o login do Renato a grava). Nada sai da máquina; Motor não chamado.

| Passo | Quem | O que aconteceu | Evidência | s |
|---|---|---|---|---|
| 1 | Renato | envia a demanda pela conversa do Estúdio (destino Joana) | protocolo DEM-20261221-CBJZSG7S pela rota do D4 v4; Motor: 0 pedidos | 0.2 |
| 2 | Joana | recebe na caixa (estudio_caixa) e identifica a demanda | área sql (palavra-chave "relatório"); título "Preciso de um relatório semanal de entregas do projeto de teste, com o total …" | 0.7 |
| 3 | Joana → Maestro | consulta a disponibilidade (estadoDosAgentes do D1 sobre painel, janela, tarefas, decisões e Registro D7) | D1: Disponível para acionamento · D2: Canal inativo · D3: Disponível para acionamento · D4: Sem cadastro · D5: Canal inativo · D6: Sem cadastro · D7: Canal inativo · D8: Sem cadastro | 0.7 |
| 4 | Maestro | identifica o desenvolvedor habilitado e disponível | D1: prioridade 3; especialidade secundária (sql); livre (acionável pelo canal ponte-v2; carga 24 h: 0/6); tipo "executar" permitido no Registro (papel executor) | 0.7 |
| 5 | Maestro → Joana | encaminha a atividade (simulação: emissão da ordem proposta pelo Maestro) | tarefa TSK-20261221-YZEP38 ligada ao pedido (estudio_encaminhar) · ordem ORD-20261221-X76Z44PC (executar) para dev1-claude | 0.7 |
| 6 | D1 (simulado) | registra início (recebida, sessão, execução) e conclusão com a linha ENTREGA | ENTREGA: repo=rf-sistemas/solutions-estudio ramo=entrega/ord-20261221-x76z44pc commit=842cf31b53038fcddc71ba047d71e86cd1e1b422 | 1.0 |
| 7 | Maestro → D3 (simulado) | reconhece a entrega, abre a auditoria independente; o D3 aprova vinculado à ordem e ao commit | entrega 842cf31 de D1 precisa de auditoria independente (rodada 1) · ordem ORD-20261221-XBTDJ0CK · demanda aprovada_pelo_auditor | 1.8 |
| 8a | Renato | escreve APROVO <versão> na conversa | não encerra (FS-9): demanda aprovada_pelo_auditor; a Joana explica que a aprovação é na Central (PTS) | 2.3 |
| 8b | Renato | recebe o resultado e aprova a tarefa na Central (PTS) — SIMULADO: a linha que pts_hml.decidir grava | aviso: "Pronto para a sua aprovação: a entrega (versão 842cf31) foi aprovada pela auditoria independente de D3 (ORD-20261221-XBTDJ0CK). Para encerrar, aprove a tarefa TSK-20261221-YZEP38 na Central (PTS) com o seu login: é essa aprovação que fica como prova. Para pedir ajuste, use "Pedir correção"." → decisão PTS 1 (renato.couto, motivo aprovacao) conferida pelo verificarDecisaoPTS do D1 → encerrada (ordem ORD-20261221-XBTDJ0CK, commit 842cf31) | 2.7 |

## O que o Renato viu na conversa (textos do D4 + avisos da ponte)

- Renato (pedido): Preciso de um relatório semanal de entregas do projeto de teste, com o total por agente.
- Joana (resposta_joana): Recebi o seu pedido DEM-20261221-CBJZSG7S e identifiquei como demanda de sql: "Preciso de um relatório semanal de entregas do projeto de teste, com o total …". Estou consultando a disponibilidade dos desenvolvedores no Maestro.
- Joana (encaminhado): Pedido encaminhado ao Maestro como tarefa TSK-20261221-YZEP38.
- maestro (andamento): Ordem emitida.
- Joana (resposta_joana): O Maestro encaminhou o seu pedido a D1 (prioridade 3; especialidade secundária (sql)). Você acompanha aqui o início, a entrega e a auditoria.
- maestro (andamento): O agente recebeu a ordem.
- maestro (andamento): O agente começou a sessão.
- maestro (andamento): Em execução.
- maestro (entrega): Entrega registrada (versão 842cf31). Confira e, se precisar, peça correção.
- revisor (revisao): A entrega está em revisão.
- revisor (revisao): A entrega está em revisão.
- revisor (aprovado): A revisão aprovou a entrega.
- Joana (resposta_joana): Pronto para a sua aprovação: a entrega (versão 842cf31) foi aprovada pela auditoria independente de D3 (ORD-20261221-XBTDJ0CK). Para encerrar, aprove a tarefa TSK-20261221-YZEP38 na Central (PTS) com o seu login: é essa aprovação que fica como prova. Para pedir ajuste, use "Pedir correção".
- Renato (mensagem_solicitante): APROVO 842cf31
- Joana (resposta_joana): A mensagem "APROVO" na conversa não encerra a demanda: o encerramento exige a sua aprovação registrada na Central (PTS), tarefa TSK-20261221-YZEP38, com o seu login. A entrega aprovada pela auditoria é a versão 842cf31 (ORD-20261221-XBTDJ0CK).
- Joana (resposta_joana): Encerrado: aprovado pela auditoria (ORD-20261221-XBTDJ0CK) e por você na Central em 2026-12-21 18:30 UTC. Versão 842cf31.

## Ordens na Central do laboratório

- ORD-20261221-XBTDJ0CK · auditar · desenvolvedor-3 · concluida · [finalidade: auditoria-1] Auditoria 1 de Preciso de um relatório semanal de entregas do projeto de teste, com o total …
- ORD-20261221-X76Z44PC · executar · dev1-claude · concluida · [finalidade: execucao] Preciso de um relatório semanal de entregas do projeto de teste, com o total …

Estado do Maestro salvo pela ponte (JSON + sha256 do D1): rodada 5, 2 demandas (DM-DEM-20261221-CBJZSG7S=encerrada, DM-DEM-20261221-CBJZSG7S-AUD1=concluida).
