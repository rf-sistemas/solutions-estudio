# Resultado da revisão 2 (26/12/2026, laboratório, ORD-20261226-ET6NC78K, sessão a96ea75a-6562-5491-b66d-0b010ede63a8)

| Prova | r9.1 (`919bde4`) | r9.2 (`3123f76`) |
|---|---|---|
| Suíte completa (`testes-*.txt`): 34 anteriores + 37 dos achados | 71/71 | 70/70 (IN-04 só se aplica à r9.1) |
| A mesma suíte sobre o commit auditado (`antes-2a52867.txt`) | 44 ok, 27 falhas | não rodado |
| Defeitos plantados (`defeitos-plantados.txt`) | 64 de 64 detectados | não rodado |
| Testes da própria nativa, retorno **ligado** (`regressao-nativa.txt`) | 89 ok, 2 diferenças | 97 ok, 2 diferenças |
| Idem, instalado e desligado | 89 ok, 2 diferenças | não rodado |

As 2 diferenças da regressão são as já declaradas na revisão anterior, SQ-01 e DG-02: comparam o banco com outro **sem** a peça. A volta idêntica é provada em IN-01.

## Os cinco achados, antes e depois
`antes-2a52867.txt` é a suíte **deste** ramo rodada sobre o SQL e a função do commit auditado. Para repetir:
```
git archive 2a5286793c6b45f2f56373522753ca3742be2c81:protocolo/joana-integral/retorno-nativo | tar -x -C <pasta vazia>
RN_DIR=<pasta> BASE=r91 bash testes/rodar.sh
```
| Achado | Reprova em `2a52867` | Passa agora |
|---|---|---|
| A-1 auditorias simultâneas | AC-11 a AC-14 (é corrida: 3 das 4 rodadas nesta execução), AC-16, AC-18 | AC-11 a AC-18 |
| A-2 consulta travava o ciclo | AC-21, AC-22 (4 perguntas), AC-25 | AC-21 a AC-25; os 6 casos de AC-23 (veto, suspensão, desistência, dúvida) seguram antes **e** depois |
| A-3 segunda auditoria por outra via | AC-31, AC-32, AC-33, AC-34, AC-35, AC-36 | os mesmos, nos dois sentidos, inclusive com a primeira transação ainda aberta |
| A-4 fim sem aviso | AC-41, AC-42, AC-43 | os mesmos |
| A-5 uma falha parava os outros | AC-51, AC-52, AC-53 | os mesmos |

- AC-15 e AC-17 passam também no commit antigo: ali os eventos são entregues um de cada vez. Ficam como contraprova da fila (defeitos plantados "A-1 fila por ordem inversa" e "quem falhou fica na frente").
- AC-33 é uma corrida real: no commit antigo o resultado de cada atraso varia; a prova determinística da concorrência é AC-34 e AC-36.
- RN-14 reprova no commit antigo porque a expectativa mudou de propósito: "O D1 já terminou?" deixou de segurar (A-2). O teste ganhou o caso de dúvida material, que segura. Nenhum outro teste antigo foi alterado.

## Encontrado e corrigido durante o trabalho
1. Evento cuja própria linha não aceita gravação continuava com a vez e segurava a fila (AC-52).
2. A primeira versão da gramática deixava passar "Está certo?", "Tem mais tela?", "Falta o teste do intervalo?", "Quem aprovou isso?" e "já terminou, para?". Agora seguram e estão no AC-21.

## Não comprovado
Deno, Supabase e `pg_net` reais; HML; modelo real; existência dos segredos da autoria (V-6). O modelo, o `/fire`, o GitHub, a fila do `pg_net`, as sessões e a passagem do tempo são simulados. Nada foi instalado, ligado, publicado ou gasto.
