# Tela da coordenação automática: integração (D7 e D8, 0d811bc)

Ramo `claude/d4-tela-d7` = `b01541d` (F-1 a F-6) + `0d811bc` + `vence_em`. Laboratório, tela desligada (`data-ligado="0"`). Fora do commit consolidado de propósito, para não ampliar a conferência em curso.

- **Junção:** sem conflito, porque a `b01541d` já tem o main. `index.html` é, byte a byte, o do D7.
- **`vence_em`:** entrou na resposta de `/ordens`. É a única mudança no SQL. CO-21 compara com o banco.
- **Módulos copiados** em `coordenacao-estudio/contrato-d4/`: iguais aos do D4.
- **Um arquivo do D7 mudou:** `testes/coordenacao-estudio/rodar.sh` passou a testar contra a versão nova do D4.
- **Testes:** tela 30/30, defeitos plantados da tela 18 de 18 como esperado (17 defeitos e o controle), coordenação 48/48. Assinatura real e tablet físico: não testados.
- **Falta:** o D8 confirmar a versão única, o Renato aprovar o visual e o D3 auditar.

Saídas em `evidencias/tela-d7.txt`.

## Lacuna: parar uma ordem em andamento (levantada pelo D7, NÃO construída)

A Central já tem o meio: a ordem assinada da classe `cancelar`, do D1. Com ela a ordem fica encerrada, D4 a D8 recebem `ordem cancelada: pare` no sinal seguinte, e a conclusão deixa de ser aceita. O que faltaria:

1. **D4:** uma rota na conversa que confira se a ordem é daquela proposta, receba o cancelamento assinado pelo Renato e o entregue à Central.
2. **D7 e D8:** o botão em cada ordem em aberto, com o motivo e a passkey.
3. **Testes:** ordem concluída no mesmo instante, resposta perdida e repetição.

Limites: o agente só para quando dá o próximo sinal, e o que já tiver enviado ao ramo dele permanece. Execução cancelada não volta sozinha: pede proposta nova.
