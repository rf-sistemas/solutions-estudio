# Prontidão e recuperação

## Pronto para a auditoria do D3
- [x] 10 testes passam e os 15 defeitos plantados são pegos: `bash cores-frases-exemplo/testes/rodar.sh`
- [x] Ritmo conferido em tempo real: `evidencias/tempo-real.txt`
- [x] Arquivos íntegros: `cd cores-frases-exemplo && sha256sum -c SHA256SUMS`
- [x] Só a pasta `cores-frases-exemplo/` muda: `git diff --stat origin/main...HEAD`
- [x] Sem dado real, segredo, rede, banco ou dependência

## Falta, e de quem
- [ ] D3: auditar o commit entregue e emitir o parecer
- [ ] Renato: ver a tela, dizer se quer outros nomes ou frases e decidir se mescla e publica. Nenhuma página do Estúdio aponta para ela

## Recuperação
| Sinal | O que fazer |
|---|---|
| A cor não muda | Ver se está pausada (botão Continuar) ou se já fez as 7 mudanças. Senão, conferir se o navegador permite JavaScript |
| `sha256sum -c` falha | Voltar aos arquivos do commit auditado |
| Desistir da página | Antes da mescla: descartar o ramo. Depois: `git revert` do commit. Não há dado nem serviço a desfazer |
