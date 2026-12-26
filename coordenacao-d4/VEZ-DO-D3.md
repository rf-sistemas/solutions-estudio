# Demanda sem autorização não ocupa a vez do D3

Ordem da Joana de 25/12/2026, 22h12. **Laboratório: nada aplicado, ligado ou publicado, sem despesa.** Continua a `2ac66c9` (fila presa por canceladas), no mesmo ramo.

## O defeito
1. O cálculo de distribuição (D1) não sabe quem precisa de autorização. Uma auditoria comum, sem proposta assinada pelo Renato, era sugerida ao D3.
2. A emissão recusava: "D1 a D3 só recebem ordem de proposta autorizada pelo Renato". Nenhuma ordem indevida saía.
3. A sugestão recusada já tinha tomado a vez do D3 na rodada, e a cena se repetia. A auditoria autorizada esperava enquanto a comum estivesse na frente.

Com a mesma origem, os testes mostraram mais quatro formas de prender:

- **Proposta com menos de 30 min de autorização**, ou cuja auditoria esperada é de outro commit, também gastava a vez do D3.
- **Demanda comum com a mesma tarefa e finalidade da auditoria autorizada** a deixava como "duplicada" e ficava com o parecer dela.
- **Auditoria comum nascida na própria rodada**, da entrega de uma demanda comum de D4 a D8.
- **D1 tinha o mesmo problema:** demanda comum de banco de dados ia para ele, era recusada e nunca chegava ao D4, que podia recebê-la.

## O que mudou
`acionamento-d4/nucleo/barradas.mjs` (novo), `acionamento-d4/nucleo/despachante.mjs` e `nucleo/coordenador.mjs`. Nenhum SQL. O cálculo do D1, a Joana nativa e as janelas delegadas não foram tocados.

| Situação | Agora |
|---|---|
| Demanda comum que só D1 a D3 atenderiam | Sai do cálculo antes de ocupar a vez, com o motivo. Continua pendente, não é cancelada |
| Demanda comum que D4 a D8 também atendem | Vai para eles, não para D1 ou D2 |
| Qualquer sugestão a D1–D8 com a coordenação instalada | Passa, antes de ocupar a vez, pela mesma conferência que a emissão faz. Se não puder sair, o cálculo é refeito sem ela, na mesma rodada |
| Causa resolvida (ex.: complemento de horas assinado) | A demanda volta sozinha à distribuição |

**Onde fica o motivo:** em `recusadas`, no resultado de cada rodada, e no campo `espera` da demanda, no estado salvo da distribuição. O das propostas continua também na tela, como antes. O motivo some do estado quando deixa de valer.

**O que continua igual:** a conferência na emissão, a passkey do Renato, a assinatura pela delegação da Joana, as travas do banco e a ordem única por demanda. O exame só tira sugestões; não autoriza nada.

## Testes
```
bash coordenacao-d4/testes/vez-d3.sh             # 11 casos, cerca de 40 s
ANTES=1 bash coordenacao-d4/testes/vez-d3.sh     # os mesmos, com a 2ac66c9: 10 têm de reprovar
MUTACOES=1 bash coordenacao-d4/testes/vez-d3.sh  # 13 defeitos plantados
```
Saídas em `evidencias/vez-d3.txt`. Na contraprova, o VD-09 reprova só pela falta do motivo no estado e o VD-11 passa: ele confere que nada muda sem a coordenação.

## Reversão
`git revert` do commit desta correção devolve os arquivos da `2ac66c9`. Não há banco a desfazer. A versão anterior lê o estado salvo por esta e ignora o campo `espera`; o VD-10 troca de versão no meio do caminho, nos dois sentidos, sem perder nem duplicar ordem. Revertida, o D3 volta a prender.

## Limites
- Demanda comum de auditoria não tem quem a atenda hoje: no Registro, só o D3 tem o tipo "auditar" com papel de auditoria. Para sair, precisa de proposta assinada pelo Renato.
- Se o D5 passar a ter o tipo "auditar", esta escolha entre D3 e D5 precisa ser revista: o cálculo pode sugerir o D3 para a comum, que ficaria barrada, ou o D5 para a da proposta.
- Agentes, rotinas, chaves e passagem do tempo são simulados.
