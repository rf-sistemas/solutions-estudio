# Recuperação: como parar, voltar e destravar

Comece pelo menor passo que resolve. Todos foram executados no laboratório (coluna "Prova"). SQL no HML: só sessão assistida, com autorização do Renato.

| # | Problema | O que fazer | O que acontece | Prova |
|---|---|---|---|---|
| 1 | Parar o D2 agora | `sql/desligar.sql` (pode repetir) | A Central recusa tudo dele (401). O D1 segue. O histórico fica | RE-02 |
| 2 | O D2 foi desligado com ordem aberta | Ver abaixo | — | RE-02, RE-03 |
| 3 | Credencial do D2 vazou | Caso 1; gerar outra em `credencial-d2.html`; trocar os segredos e `d2-rotina.json`; `ligar.sql` com o novo SHA-256 | O token antigo para de valer assim que o do registro muda | RE-05 |
| 4 | Só a ponte do D2 está com problema | `ativa: false` em `d2-rotina.json`, ou retirar os segredos `PTS_D2_*` | Só o D2 para; religado, segue de onde parou | RE-04 |
| 5 | A ponte nova atrapalhou o D1 | Reverter a mescla no `main` (`git revert -m 1 <mescla>`) | A ponte anterior funciona mesmo com reservas guardadas no ramo; elas ficam sem efeito | RE-07 |
| 6 | Reserva barrando trabalho legítimo | `recursos-modo.json` em `desligado` | Vale na próxima execução da ponte; nada é apagado | RE-03, LI-08 |
| 7 | `PONTE_RESERVAS_HMAC` perdido ou trocado | Criar outro; cada ordem em curso pede `reservar` de novo | As reservas antigas deixam de valer | RE-06 |
| 8 | Tirar o D2 do banco | `desligar.sql`, republicar a função v24 e `sql/d2_integracao_volta.sql` | Funções e regras voltam idênticas | RE-08 |

## Caso 2: desligado com ordem aberta
Achado deste teste; não estava escrito em nenhuma das entregas.
- `ligar.sql` **não religa** enquanto houver ordem do D2 acionada, recebida ou em execução.
- Com o D2 desligado, a ponte não consegue perguntar à Central pela ordem dele. Na dúvida, a reserva dele **continua segurando os arquivos que declarou até a ordem vencer, mesmo que ela seja cancelada**.

Para resolver:
1. Cancelar a ordem do D2 (ordem assinada, na Central).
2. Se for religar: `ligar.sql`. A próxima reserva do D1 já solta a do D2.
3. Se não for religar e o D1 precisar dos arquivos: esperar a ordem vencer, ou caso 6.

## Limites da volta
- **Caso 8 com histórico do D2:** a volta para sozinha e não muda nada. Nesse caso, desligado basta.
- **Ordem entre pacotes:** voltar o D2 antes de voltar a missão ou o limite do D1 (`../LEIA-ME.md`, limites 3 e 6).
- **Caso 5 com o D2 ligado:** fazer antes o caso 1. A ponte anterior sela com o nome do agente, e o registro recusa o D2.
- **Não testado aqui:** republicar a função v24, os segredos reais no GitHub e no Supabase, e o `git revert` no `main` real. O RE-07 roda o código do `main` 19a62e4.
