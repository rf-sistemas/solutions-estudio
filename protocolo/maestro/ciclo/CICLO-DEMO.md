# Maestro · ciclo completo de uma demanda (demonstração)

Só cálculo. Commits das entregas **reais** (`31e9626`, `e22bd68` em rf-sistemas/solutions-estudio). **Simulados:** ordens, sessões, canais, arquivo do parecer, autenticidade Ed25519, porta de autoria e decisão do Renato.

| Hora (UTC) | Evento | Passo do D4 | Ação | Demanda (D4) | Demanda (Maestro) | Sugestão do Maestro | D1 | D3 |
|---|---|---|---|---|---|---|---|---|
| 06:00 | demanda nova | 1-emitir-d1 | emitir | pendente | pendente | D1: DM-CICLO | disponivel | disponivel |
| 07:06 | Joana emitiu ORD-20261221-CICLO001 ao D1; D1 recebeu | 2-aguardar-d1 | aguardar | em_execucao | pendente | — | trabalhando | disponivel |
| 08:00 | D1 concluiu ORD-20261221-CICLO001 com ENTREGA | 3-encaminhar-d3 | emitir | entregue_aguardando_auditoria | entregue | D3: DM-CICLO-AUD1 | disponivel | disponivel |
| 09:06 | Joana emitiu ORD-20261221-CICLO002 ao D3 (rodada 1); D3 recebeu | 4-aguardar-d3 | aguardar | em_auditoria | entregue | — | disponivel | trabalhando |
| 10:00 | D3 concluiu ORD-20261221-CICLO002: CORRIGIR | 5-devolver-d1 | emitir | em_correcao | em_correcao | D1: DM-CICLO-COR1 | disponivel | disponivel |
| 12:00 | D1 concluiu a correção ORD-20261221-CICLO003 com nova ENTREGA | 3-encaminhar-d3 | emitir | entregue_aguardando_auditoria | entregue | D3: DM-CICLO-AUD2 | disponivel | disponivel |
| 14:00 | D3 concluiu ORD-20261221-CICLO004: APROVADO | fim-aprovado | levar_ao_renato | aprovada_pelo_auditor | aprovada_pelo_auditor | — | disponivel | disponivel |
| 15:00 | decisão do Renato (SIMULADA) | encerramento | encerrada | encerrada | encerrada | — | disponivel | disponivel |

## Detalhes

- **demanda nova** — tarefa sem ordem de execução
  - sugestões do Maestro: D1: DM-CICLO (prioridade 3; especialidade principal (backend); livre (acionável pelo canal ponte-v2; carga 24 h: 0/6); tipo "executar" permitido no Registro (papel executor))
- **Joana emitiu ORD-20261221-CICLO001 ao D1; D1 recebeu** — D1 com a ordem ORD-20261221-CICLO001 (em_andamento)
- **D1 concluiu ORD-20261221-CICLO001 com ENTREGA** — D1 concluiu ORD-20261221-CICLO001: encaminhar ao D3 (rodada 1)
  - sugestões do Maestro: D3: DM-CICLO-AUD1
  - reconhecimento da ENTREGA: ok → rf-sistemas/solutions-estudio@31e9626 (claude/d1-maestro-distribuicao)
  - andamento: DM-CICLO entregue · DM-CICLO-AUD1 aberta (entrega 31e9626 de D1 precisa de auditoria independente (rodada 1))
- **Joana emitiu ORD-20261221-CICLO002 ao D3 (rodada 1); D3 recebeu** — D3 com a ordem ORD-20261221-CICLO002 (em_andamento)
- **D3 concluiu ORD-20261221-CICLO002: CORRIGIR** — D3 pediu correção em ORD-20261221-CICLO002: devolver ao D1
- **D1 concluiu a correção ORD-20261221-CICLO003 com nova ENTREGA** — D1 concluiu ORD-20261221-CICLO003: encaminhar ao D3 (rodada 2)
  - reconhecimento da ENTREGA: ok → rf-sistemas/solutions-estudio@e22bd68 (claude/d1-maestro-sugestoes)
- **D3 concluiu ORD-20261221-CICLO004: APROVADO** — D3 aprovou em ORD-20261221-CICLO004: a decisão final é do Renato
- **decisão do Renato (SIMULADA)** — aprovada pelo D3 em ORD-20261221-CICLO004 e pelo Renato em 2026-12-21T15:00:00.000Z

Antes da decisão do Renato: **aguardando_renato** — D3 aprovou em ORD-20261221-CICLO004; falta a decisão do Renato
Depois: **encerrada** — aprovada pelo D3 em ORD-20261221-CICLO004 e pelo Renato em 2026-12-21T15:00:00.000Z
Recalcular depois do encerramento, reenviando as 4 conclusões e a decisão: 4 conclusões ignoradas (já processadas), 0 sugestões, demanda continua "encerrada"; passo do D4 continua em "fim-aprovado".

O estado do Maestro passou de um passo ao outro salvo em texto (JSON canônico + sha256) e recarregado — sem memória escondida entre as rodadas.
