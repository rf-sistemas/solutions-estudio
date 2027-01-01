# Prontidão e recuperação

## Pronto para a auditoria do D3
- [x] 12 testes passam e os 17 defeitos plantados são pegos: `bash lista-compras-exemplo/testes/rodar.sh`
- [x] Arquivos íntegros: `cd lista-compras-exemplo && sha256sum -c SHA256SUMS`
- [x] Só a pasta `lista-compras-exemplo/` muda: `git diff --stat origin/main...HEAD`
- [x] Sem dado real, segredo, rede, banco ou dependência

## Falta, e de quem
- [ ] D3: auditar o commit entregue e emitir o parecer
- [ ] Renato: ver a página e decidir se mescla e publica. Nenhuma página do Estúdio aponta para ela
- [ ] Renato: dizer se quer que a lista fique guardada no aparelho (hoje some ao recarregar) e um jeito de apagar itens

## Recuperação
| Sinal | O que fazer |
|---|---|
| Lista sumiu ao recarregar | É o esperado: nada é guardado e não há como recuperar |
| Botão não responde | Recarregar. Se continuar, conferir se o navegador permite JavaScript |
| `sha256sum -c` falha | Voltar aos arquivos do commit auditado |
| Desistir da página | Antes da mescla: descartar o ramo. Depois: `git revert` do commit. Não há dado nem serviço a desfazer |
