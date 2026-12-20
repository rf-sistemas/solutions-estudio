# D4 · DEV102 (terceira missão) · itens 4, 5 e 6 — D3 automático, laboratório do D8 e recuperação

## Item 4 · D3 acionado pela Central sem o Renato a cada rodada (N-1)
Hoje cada rodada do D3 precisa do Renato porque a política do D3 está bloqueada de propósito (nota 385) e cada janela pede passkey.
A proposta troca "uma intervenção por rodada" por **uma autorização por noite**, dada antes:
1. Renato abre uma JANELA/2 (≤ 24 h) com quantidades por agente (ex.: D1 8, D3 6) e escopo fechado (as tarefas da noite);
2. Renato libera a política do D3 **só para essa janela** (hoje não existe "liberar por janela": é a decisão nº 2 da lista de impedimentos);
3. o canal é o que o banco já lista como ativo para o D3 (`d3_direto`); `claude_code_api` segue inativo.
Daí em diante só o laço (`coordenacao/laco.mjs`) age: N-1 leva duas tarefas até `levar_ao_renato` com 4 acionamentos do D3 pela
Central, 8 ordens, zero duplicata, zero ordem esquecida, dentro da quantidade autorizada. **No banco descartável**: a liberação é simulada.
Com o D3 bloqueado (estado real, N-2), nada vira impedimento: as auditorias esperam pendentes e visíveis, e a rotina externa do D3
(T2-7) as conclui com **zero** acionamentos do D3 pela Central.

## Item 5 · Laboratório do D8 (`laboratorio/adaptador-d8.mjs`, `testes/d8.sh`)
Sem copiar o laboratório: `d8.sh` usa `D8_LAB` ou extrai `a97f7e4` do solutions-tests num diretório temporário. Os estados do laboratório
são mapeados para os da Central (entregue/em_revisao → em_execucao). D8-1: os 15 cenários passam pelos invariantes do D4 (nada encerrado
como necessário, nada vencido na fila real, uma principal por chave). D8-3: o dia de 24 h do D8 reproduz o defeito (29 vencidas que o
laboratório ainda conta como pendentes); o classificador do D4 as tira da fila real.

## Item 6 · Recuperação após interrupção
O laço **não guarda estado**: cada tique relê painel, situação e retomáveis da Central. Reiniciar a coordenação = rodar o próximo tique.
| Teste | Interrupção | Resultado |
|---|---|---|
| R-1 | coordenação cai entre emitir e acionar | reiniciada, **retoma a mesma ordem** (`acionar_retomada`), não emite outra |
| R-2 | queda no meio do acionamento | `central_ciclo` marca a falha e reaciona 1 vez; o laço não aciona em dobro |
| R-3 | sessão do agente cai depois de `recebida` | o classificador marca `parada` (120 min sem fase); o laço pede decisão. A Central não tem vigia para isso |
| R-4 | coordenação reiniciada a **cada** passo | mesmo resultado da coordenação contínua |
| X-3 | duas coordenações retomando ao mesmo tempo | só uma aciona (trava de linha) |

**4ª missão:** o laço agora lê o histórico inteiro por tarefa (H-2), confere o vínculo V-1..V-6 e roda dentro do disparador de referência
(`DISPARADOR-JOANA.md`). Nos testes N-*/R-* o V-5 está no modo de transição (até o T3), explícito; o modo estrito está em V5-1/V5-2/L-1.
