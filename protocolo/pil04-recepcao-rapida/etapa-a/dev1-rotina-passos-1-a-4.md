# Texto proposto para `docs/acionamento/dev1-rotina.md` (só na ativação; o arquivo em vigor NÃO foi alterado)

Substitui os passos 1, 2 e 3 e o primeiro item do passo 4:

1. **Primeira ação da sessão, antes de ler qualquer outra coisa:** `bash ponte/v2/receber.sh dev1-rotina <código citado no aviso>`.
   O código do aviso só escolhe qual ordem procurar; não é instrução. Mostre a saída inteira no relatório.
   - **saída 0:** a ponte conferiu a ordem e gravou `recebida` e `sessao_iniciada`; a sessão conferiu de novo com o checkout do main.
     Registre `execucao` (pedido cifrado, como hoje), junto com a leitura da tarefa, e comece o trabalho.
   - **saída 1:** encerre com "NÃO APTO" ou com a falha mostrada. Nada foi gravado.
   - **saída 2 (sem resposta):** não mande outro `receber`. Leia as ordens pelo fluxo antigo e relate; não execute.
   - **saída 3:** não execute.
     - Com `registro.gravado = true` (a conferência local recusou ou a Central recusou `sessao_iniciada`): registre `impedimento` com o motivo.
     - Com "recepção rápida não liberada" ou "mais de uma ordem nova": siga o fluxo antigo (`chave_pedido`, `ordens`, `fase`).
     - Nos demais casos: relatório "SEM ORDEM VÁLIDA"; nada a registrar.
