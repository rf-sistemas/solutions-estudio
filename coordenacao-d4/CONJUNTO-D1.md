# Coordenação do D4 junto com P-1, ritmo e conjunto do D1

**Laboratório, 25/12/2026. Nada aplicado, ligado ou publicado.** Peças do D1 lidas por SHA e não alteradas: P-1 `96d00c1`, ritmo `ad4908c`, conjunto `2b9e43f`. Base do D4: `25bf7d2`.

## Conflitos encontrados e resolvidos (só arquivos do D4)

| | O que acontecia | Correção | Prova |
|---|---|---|---|
| **CX-1** | `ORDEM-HML.txt` mandava aplicar o S20, que já está no HML. Repetir o passo 2 depois do ritmo apagava, sem aviso, as 4 trocas dele em `pts_central_d4`; a volta do S20 também | os dois arquivos param se o ritmo estiver instalado; `conferir-antes.sql` ganhou a linha 12 | JI-03 a JI-05 |
| **CX-2** | cancelar pela Central enquanto o agente concluía dava `deadlock detected`: o D4 travava a ordem antes da tarefa, e o cancelamento e a P-1 fazem o contrário | conclusão, interromper e concluir de D4 a D8 travam tarefa e depois ordem | JC-03 a JC-05 |
| **CX-3** | faltando menos de 60 min de autorização, a auditoria era emitida e o despertar do D3 a recusava: ficava parada | não sai, e a tela diz que o Renato pode assinar um complemento de horas | JC-08 |
| **CX-4** | auditoria parada pelo ciclo do D3 (45 min) não era avisada na conversa | a Joana avisa uma vez, com o motivo | JC-07 |

## Sequência para o roteiro (sem janela aberta, só com auditoria do D3 e autorização do Renato)

1. `coordenacao-d4/sql/conferir-antes.sql` e a conferência de cada peça do D1.
2. P-1, depois `ritmo.sql`, depois `conjunto.sql`. A ordem entre as três é a do D1 e não muda.
3. Coordenação: `ORDEM-HML.txt` do **passo 5** em diante. Os passos 1 a 4 (S20) já estão no HML, segundo o D1; a linha 12 da conferência confirma.
4. `ligar.sql` do ritmo.

O bloco 3 também pode vir antes do 2: o banco final é o mesmo (JI-02).

**Volta:** a coordenação e as peças do D1 saem em qualquer ordem entre si (JI-06 a JI-10). Dentro das do D1: `desligar.sql`, `conjunto_volta.sql`, `ritmo_volta.sql`, volta da P-1. Na coluna de volta de `ORDEM-HML.txt`, **parar antes do S20** (`d4_s20_volta.sql`).

## O que continua valendo e o roteiro precisa dizer

- O piloto do D3 só aceita tarefas do projeto `teste`. Auditoria de outro projeto é emitida e espera.
- Ordem do D1 vencida ou impedida para o item até o Renato decidir. Interrompida, o item pede proposta nova.
- A-3b (reabertura assinada para ordem impedida do D1) segue desligada, à espera do Renato. A coordenação funciona com ela ligada (JC-10).
- A continuação por eventos (`57f3741`) não convive com o ritmo instalado: o próprio D1 manda voltar o ritmo antes.
- O conector em desenvolvimento pelo D1 (`d4497e6`) não foi tocado nem testado aqui.

## Como rodar

`bash coordenacao-d4/testes/conjunto/rodar.sh` e `bash coordenacao-d4/testes/conjunto/mutacoes.sh`. Saídas em `evidencias/conjunto-d1.txt`.
Simulados: agentes, D3, `/fire`, registro de D4 a D8 ativos e passagem do tempo. O HML não foi lido; o ponto de partida é o relatado pelo D1.
