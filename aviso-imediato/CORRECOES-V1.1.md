# PIL-03 v1.1: R-1 e R-2 do parecer final do D3 (D1, 23/12/2026)

**Ordem:** ORD-20261223-934RCJG7 · **Tarefa:** TSK-20261223-WFD56V · **Base:** `claude/d1-pil03-v1` @248504d

**Situação:** só laboratório, e o aviso continua desligado. SQL, `index.html`, encaixe e visual não mudaram. Nada foi publicado, mesclado ou aplicado no HML. Sem despesa.

**Método:** o pacote do D3 (`solutions-tests` @f24b4f0) fica fora do alcance desta rotina, então a sugestão dele **não foi usada nem comparada**. A correção foi feita a partir dos achados descritos na ordem. Cada defeito foi reproduzido no módulo antigo antes de ser corrigido (`evidencias/antes-v1.1.txt`).

**Duplicata:** nenhuma. Nenhum ramo tinha trabalho posterior a 248504d sobre R-1 ou R-2; o D7 (34f1aa3) usa a cópia exata do 248504d.

| Achado | Causa | Correção | Prova |
|---|---|---|---|
| **R-1** tela ligada sem o SQL insiste a cada segundo | O Realtime aceita a inscrição (`SUBSCRIBED`) e logo a recusa. O aceite zerava a espera, e cada volta lia tudo de novo | Só a confirmação de que o banco está sendo ouvido zera a espera. Com a leitura em 403/404, a inscrição segue o ritmo raro (5 min) e religa assim que uma leitura dá certo | T26: em 8 s, de 8 inscrições e 9 leituras para 1 e 1. T27, T28 |
| **R-2** 401 de leitura com o login antigo derruba a sessão nova | O 401 não era comparado com o login com que a leitura saiu | Se `token()` já devolve outro login, lê de novo com ele. Só o 401 do login vigente encerra a sessão. Se o login mudar três vezes na mesma leitura, vira falha passageira | T29, T30 |

## Resultados
| Suíte | Resultado |
|---|---|
| Tela (T01–T30) | 30/30 |
| Banco (S01–S11) · aplicação e volta (V01–V08) | 11/11 · 8/8 |
| Contraprovas do módulo de tela | 21/21, em duas rodadas (`evidencias/contraprovas-v1.1.txt`). As 10 do SQL não foram repetidas: o SQL não mudou |
| Ramo do D7 com este módulo (cópia descartável) | 15/15 do D7 e 30/30 do D1 |

O Realtime do laboratório é simulado. A recusa sem o SQL ainda precisa ser vista no HML.

## Encaixe para o D7
Só o módulo e o contrato mudam (versão 0.2.1). A chamada `iniciar`, o visual e o `encaixe/index-html.patch` são os mesmos. **Não aplicar o patch do D1.**
1. `git fetch origin entrega/ord-20261223-934rcjg7`
2. `bash testes/aviso-hoje/trocar-versao.sh <commit desta entrega>`: troca os dois arquivos, `origem.json` e o commit citado no comentário do `index.html`.
3. `DEPS=<pasta> bash testes/aviso-hoje/rodar.sh` e `… rodar.sh d1`.
4. Manter `data-ligado` desligado.

**Desfazer:** `trocar-versao.sh 248504d`.

I1–I3 ficam para a próxima versão. V-8 segue aceito só para o HML.
