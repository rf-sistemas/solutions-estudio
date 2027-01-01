# Prontidão e recuperação

## Pronto para a auditoria do D3
- [x] 16 testes passam e os 15 defeitos plantados são pegos: `bash relogio-exemplo/testes/rodar.sh`
- [x] Arquivos íntegros: `cd relogio-exemplo && sha256sum -c SHA256SUMS`
- [x] Só a pasta `relogio-exemplo/` muda: `git diff --stat origin/main...HEAD`
- [x] Sem dado real, segredo, rede, banco ou dependência

## Falta, e de quem
- [ ] D3: auditar o commit entregue e emitir o parecer
- [ ] Renato: ver o relógio e decidir se mescla e publica. Nenhuma página do Estúdio aponta para ele

## Recuperação
| Sinal | O que fazer |
|---|---|
| Hora errada | Conferir a hora e o fuso do aparelho |
| Ponteiros parados ou mostrador sem números | Recarregar. Se continuar, conferir se o navegador permite JavaScript |
| `sha256sum -c` falha | Voltar aos arquivos do commit auditado |
| Desistir da página | Antes da mescla: descartar o ramo. Depois: `git revert` do commit. Não há dado nem serviço a desfazer |
