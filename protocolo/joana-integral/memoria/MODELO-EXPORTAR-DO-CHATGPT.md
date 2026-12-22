# Trazer a memória do ChatGPT para a Joana (transferência autorizada)

O Solutions não lê a memória do ChatGPT sozinho. O caminho é o Renato pedir ao ChatGPT a lista e colar no Estúdio; nada vale antes da aprovação dele.

## 1. Cole isto no ChatGPT

> Liste tudo o que você guarda sobre mim e sobre o meu trabalho (regras, decisões, preferências, projetos e contexto), uma informação por linha, exatamente neste formato:
> `[escopo] tipo: texto`
> escopo = `global`, ou `projeto:<nome curto em minúsculas>`, ou `demanda:<protocolo DEM-…>`
> tipo = `regra`, `decisao`, `contexto`, `preferencia` ou `fato`
> Sem comentários, sem numeração, sem linhas em branco no meio. Não invente: só o que já está guardado.

## 2. Cole a resposta no Estúdio (Memória → Transferir)

- Cada linha no formato vira um item **pendente**. As linhas fora do formato voltam listadas para conferência.
- O texto colado fica guardado como um lote, com o hash, para saber de onde veio cada item.

## 3. Aprove

- Aprove, recuse ou corrija item por item. Só os aprovados entram no contexto da Joana.
- Um item pode ser revogado depois; a decisão fica registrada, nada é apagado.

## Exemplo

```
[global] regra: Toda despesa nova precisa da minha aprovação.
[projeto:mr] contexto: O MR é o sistema do Vinicius (NAFS e os outros CNPJs).
[global] preferencia: Respostas objetivas, resultado primeiro.
```
