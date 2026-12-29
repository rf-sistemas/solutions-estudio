# Prontidão e recuperação

## Pronto para a auditoria do D3
Conferido na entrega (evidência em `evidencias/rodar.txt`):
- [x] 13 testes passam e os 13 defeitos plantados são pegos: `bash escala-exemplo/testes/rodar.sh`
- [x] Arquivos íntegros: `cd escala-exemplo && sha256sum -c SHA256SUMS`
- [x] Só a pasta `escala-exemplo/` muda: `git diff --stat origin/main...HEAD`
- [x] Sem dado real, segredo, rede, banco ou dependência

## Falta, e de quem
- [ ] D3: auditar o commit entregue e emitir o parecer (APTO ou CORRIGIR)
- [ ] Renato: confirmar que "escala" é escala de trabalho
- [ ] Renato: decidir se mescla. Nenhuma página do Estúdio usa o módulo

## Antes de um uso real (fora desta entrega)
- [ ] Regras de descanso e horas confirmadas por quem responde por elas
- [ ] Ligação com os turnos do período anterior
- [ ] Onde guardar a escala, quem pode ver e quem pode alterar

## Recuperação
| Sinal | O que fazer |
|---|---|
| Saída 1 (`conferir`) | Não usar a escala. Corrigir o que está em `problemas` ou gerar de novo com a mesma configuração |
| Saída 2 | Corrigir a entrada; a mensagem diz o campo |
| Saída 3 | Escala válida com vaga aberta: incluir pessoas, rever ausências ou preencher à mão e rodar `conferir` |
| Escala perdida | Gerar de novo: a mesma configuração dá a mesma escala. **Trocas feitas depois não voltam**: guarde a escala trocada |
| `sha256sum -c` falha | Voltar aos arquivos do commit auditado |
| Desistir do módulo | Antes da mescla: descartar o ramo. Depois: `git revert` do commit. Não há dado nem serviço a desfazer |
