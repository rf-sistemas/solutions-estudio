# Prontidão e recuperação

## Pronto para a auditoria do D3
- [x] 10 testes passam e os 12 defeitos plantados são pegos: `bash contador-exemplo/testes/rodar.sh`
- [x] Arquivos íntegros: `cd contador-exemplo && sha256sum -c SHA256SUMS`
- [x] Só a pasta `contador-exemplo/` muda: `git diff --stat origin/main...HEAD`
- [x] Sem dado real, segredo, rede, banco ou dependência

## Falta, e de quem
- [ ] D3: auditar o commit entregue e emitir o parecer
- [ ] Renato: ver a página e decidir se mescla e publica. Nenhuma página do Estúdio aponta para ela

## Recuperação
| Sinal | O que fazer |
|---|---|
| Número perdido ao recarregar ou zerar | É o esperado: nada é guardado e não há como recuperar |
| Botões não respondem | Recarregar. Se continuar, conferir se o navegador permite JavaScript |
| `sha256sum -c` falha | Voltar aos arquivos do commit auditado |
| Desistir da página | Antes da mescla: descartar o ramo. Depois: `git revert` do commit. Não há dado nem serviço a desfazer |
