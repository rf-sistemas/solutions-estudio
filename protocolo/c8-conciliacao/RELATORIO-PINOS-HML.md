# Pinos do HML — delta de compatibilidade da instalação do C-8

Ordem ORD-20261224-AQTCYZ6M · tarefa TSK-20261223-PJCHZD · sobre `e49ba2b066add3bf81f78307b1bc3b6971b80ac3` · **nada foi executado no HML**.

A conferência prévia, rodada pela Joana no HML em transação só leitura, deu 35 de 37 linhas `base:` e 6 de 6 `instalação:`. As duas linhas false eram o md5 de duas funções. Os corpos do HML são os do contrato `0011b75` sem os comentários. A instalação e a conferência passam a aceitar esses dois md5 exatos, além dos dois que já aceitavam.

## Os dois pinos

| | `pts_hml.motor_ciclo()` | `pts_hml.transicao_ok(text,text)` |
|---|---|---|
| Fonte no `0011b75` | `supabase/pts_hml_v2_motor.sql` | `supabase/pts_hml_v2_seguranca.sql` |
| md5 do contrato (já aceito) | `3a960ad7eb472a352aa37f1c018f349a` | `09d7ff67130723323118d91bbfc06519` |
| tamanho do contrato | 5190 | 751 |
| md5 lido no HML | `2178306662b498e8b29cf3cd003dbb7a` | `06e4401a10b87fb078254624f3253e04` |
| tamanho lido no HML | 4947 | 638 |
| **md5 e tamanho reconstruídos no Postgres 16** | **iguais aos do HML** | **iguais aos do HML** |
| Diferença entre os dois corpos | saem 4 linhas de comentário | 2 linhas perdem o comentário do fim |
| Atributos exigidos (sem mudança) | plpgsql, volátil, definer, search_path fixo | sql, imutável, invoker, search_path fixo |

A reconstrução usa só a regra da ordem, linha a linha: sai a linha que começa com `--` depois dos espaços, e das outras sai o sufixo `/\s+--.*$/`. Se o md5 ou o tamanho não batessem, `testes/variante_hml.py` pararia com erro.

## O que mudou no SQL
- Só a consulta da base (`sql/base.parte.sql`), que entra igual na conferência e na instalação. As quatro funções que o C-8 instala não mudaram uma letra.
- O segundo md5 vale só para a função da sua linha e com os mesmos atributos de antes. As outras 22 funções e os 10 gatilhos continuam com um pino só.
- Nada é normalizado no banco. Um comentário ou um espaço a mais já dá outro md5, e a instalação recusa.
- A coluna `lido` escreve `[corpo do HML, sem comentários]` quando acha o segundo corpo.
- Cada função é conferida por si. Uma base com um corpo do contrato e outro do HML também é aceita, porque os dois corpos fazem a mesma coisa (J07).

| Arquivo | sha256 antes | sha256 agora |
|---|---|---|
| `sql/c8_conciliacao.sql` | `22e1e096aab40c4fb4a1b873083be0cb3fee44ff4dde7d72f89edee2053e1aff` | `0251bdc2e6c4a7ca8f1adcfde74682636533fa02b537024705caacac221cf048` |
| `sql/conferir_antes.sql` | `df333ed77365c5cc4b36d147062a69642cc2fa6625048a183d4da092b6367ba3` | `a3b847f2aa7e0ef28437799dd39dec7b5598edc172143431667b10ce1ee980d2` |

## Provas (Postgres 16 descartável, dados fictícios)

| Prova | Resultado | Testes |
|---|---|---|
| O SQL de antes, na base do HML, dá false só nesses dois pinos e recusa | reproduzido | J03 |
| Preflight com as 45 linhas certas (37 `base:`, 6 `instalação:`, 2 `agente:`) | nas duas bases | I00, J04 |
| Instalação inerte e volta com o banco igual ao de antes | nas duas bases | I02, I03, J05, J06 |
| Gravar, voltar depois de usar e duas chamadas ao mesmo tempo | nas duas bases | I08, I09, J08, J09 |
| As 8 bases divergentes do A-3 | recusadas nas duas bases | H11 a H18, J11 a J18 |
| Mudança funcional, atributo trocado, hash desconhecido, pino de outra função | 11 de 11 recusados | J21 a J32 |
| Conferência estragada de propósito | 3 de 3 pegas | J41 a J44 |
| A-1, A-2 e A-4 | nas duas bases | B02, H02, J51, J52 |
| Os 60 testes de regra, autoria, travas e retenção | nas duas bases | T00, J53 |
| Tudo o que já existia | mesmas linhas de antes | o resto da evidência |

A-5 (voltas com o C-8 completo) e A-6 (travas da simulação) rodaram só na base do contrato; não foram repetidos na base do HML.

## Limites
- Este ambiente não alcança o HML. Os md5, os tamanhos e a igualdade byte a byte são os que a Joana leu e escreveu na ordem. Aqui foi provado que a transformação descrita produz exatamente esses valores.
- O laboratório é Postgres 16, e o HML é 17.12. A conferência nova ainda não rodou lá.
- **Falta, antes de instalar:** a auditoria deste delta pelo D3, repetir `sql/conferir_antes.sql` no HML em transação só leitura e a autorização específica do Renato.
- Os pontos baixos B-1 a B-5 do parecer do D3 não foram tocados, como a ordem manda.
