# Fila presa por demandas canceladas

Ordem da Joana de 25/12/2026. **Laboratório: nada aplicado, ligado ou publicado, sem despesa.** O despachante ainda não está instalado no HML (conferido só por leitura em 26/12/2026).

Base: `b4546be`, que junta a `8c498ab` (janelas delegadas) à `8712f73` (linha do despachante) sem alterar arquivo de nenhuma das duas.

## O defeito
Achado pelo D7 no caso VE-09.

1. O cálculo de distribuição trata a ordem cancelada como inexistente e sugere a demanda de novo.
2. O banco recusa: "a demanda já gerou a ordem". Nenhuma ordem saía em dobro.
3. A sugestão recusada já tinha tomado a vez do desenvolvedor. As demandas válidas dele esperavam para sempre.

Dois efeitos da mesma origem apareceram nos testes:

- **Cancelar gastava o dia do desenvolvedor.** O cálculo contava a ordem cancelada e também a ordem de cancelar. Três cancelamentos paravam quem tem teto de 6.
- **Ordem com mais de 7 dias, ou além das 200 mais novas, sai do painel.** A impedida antiga voltava a ser sugerida, com o mesmo bloqueio.

## O que mudou
Só `nucleo/despachante.mjs` e o módulo novo `nucleo/encerradas.mjs`. Nenhum SQL, nenhuma mudança no cálculo do D1 nem nas janelas delegadas.

| Situação da demanda | Agora |
|---|---|
| Ordem cancelada ou recusada | Fica fora da distribuição, com o motivo. Para refazer, registrar outra demanda |
| Demanda nova com a mesma tarefa e finalidade | Sai normalmente; a conclusão e a auditoria são dela |
| Continuação emitida pela Joana, sem demanda nova | A conclusão continua valendo para a demanda original |
| Quem depende da cancelada | Continua esperando, com o motivo "depende de X (cancelada)" |
| Ordem impedida, mesmo antiga | Continua reservada, sem tomar a vez de outra |
| Vencida na fila sem ninguém receber | Continua gerando outra ordem |
| Teto do dia | Só conta o que foi acionado. O teto da Central não muda |

## Testes
```
bash acionamento-d4/testes/fila.sh             # 16 casos, cerca de 20 s
ANTES=1 bash acionamento-d4/testes/fila.sh     # os mesmos, sem a correção: tem de reprovar
bash acionamento-d4/testes/fila-mutacoes.sh    # 12 defeitos plantados
bash coordenacao-d4/testes/rodar.sh CO-56      # D1, D3 e D6 juntos, com canceladas
```
Saídas em `evidencias/fila.txt`.

## Reversão
`git revert` do commit da correção devolve o despachante idêntico ao da `8712f73`. Não há banco a desfazer: a marca de cancelada vale só durante a rodada e não é gravada. O caso FC-13 troca de versão no meio do caminho, nos dois sentidos, sem perder nem duplicar ordem. Revertida, a fila volta a prender.

## Limites e pendências
- **Teste do D7:** o VE-09 espera o defeito antigo e agora reprova. O D7 precisa atualizá-lo, junto com a nota do `ROTEIRO.md`.
- **Outro bloqueio, com causa diferente, não corrigido aqui:** com a coordenação ligada e o D3 acionável pela Central, uma demanda comum (sem proposta assinada pelo Renato) destinada ao D3 é recusada a cada rodada e segura a auditoria das propostas. Reproduzido em três rodadas seguidas.
- Agentes, rotinas, chaves e passagem do tempo são simulados.
