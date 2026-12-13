# Teste completo de acionamento pela Joana (OD 016) — roteiro

Pré-requisitos:
- a Joana atualizou o conector no ChatGPT e vê as ferramentas `ordem_emitir`, `central_atividade`, `ordem_retomar` e `ordem_cancelar`;
- todos os canais continuam **desligados**. O teste prova a ordem e as fases sem nenhum acionamento automático.

## Etapa A — ordem válida para o D1
1. A Joana chama `central_atividade` (deve listar os 3 canais desligados e a delegação).
2. A Joana chama `ordem_emitir`:
   - `para = dev1-claude`, `tipo = informar`;
   - texto: "Teste OD 016: registre sessão, execução e conclusão desta ordem.".
   Esperado: status 201, código `ORD-…`, acionamento "canal inativo".
3. O D1 busca a ordem pela ponte (`ordens`) e registra `sessao_iniciada`, `execucao` e `conclusao` com detalhe.
4. A Joana chama `central_atividade`. Esperado nesta ordem: emitida → sessão iniciada → em execução → concluída, cada fase gravada por quem a fez.

## Etapa B — limites da delegação (devem ser recusados)
5. `ordem_emitir` com `tipo = credencial` → recusado (fora da delegação).
6. `ordem_cancelar` de uma ordem já concluída → registra o cancelamento, mas o agente não consegue mais registrar fase (409).

## Etapa C — impedimento e retomada
7. A Joana emite uma ordem `informar` ao D1. O D1 registra `impedimento` com detalhe.
8. A Joana chama `ordem_retomar` → a ordem volta a pendente e a atividade mostra "retomada".

## Etapa D — acionamento real (só depois da auditoria do D3 e da autorização do Renato)
9. O canal do D1 é ligado. A Joana emite uma ordem e a central chama a rotina.
   Esperado: "acionado"; a resposta do gatilho é lida; a sessão começa em até 20 min. Sem sessão, vira impedimento automático.

Evidências: o histórico imutável das fases (`central_atividade`) e as notas do D1 no PTS.
