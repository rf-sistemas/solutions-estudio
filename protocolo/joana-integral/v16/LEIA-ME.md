# Joana integral v1.6: o painel do Solutions (achado da homologação física da RC5)

D1, 22/12/2026. Ramo isolado `claude/d1-joana-contexto`, a partir da RC5 `48924ab` (que é a main).

**Nada foi implantado. Não houve despesa.** O D4 e o D8 não foram tocados, e o canal é o mesmo: não há segundo canal.

## Diagnóstico (leitura do HML, só SELECT, 22/12)

### 1. Contexto que a Joana recebe hoje

Cada resposta da Joana integral leva só isto:
- as 5 linhas de `INSTRUCOES_BASE`;
- a memória aprovada (`joana_memoria.estado`, com **0 itens** no HML: nenhum lote transferido, nenhum aprovado);
- a situação do pedido e as tarefas ligadas a ele;
- as últimas 30 mensagens da conversa.

Ela não recebe regras, Maestro, equipe nem demandas. O modelo é o `gpt-5.4-nano`, com esforço `none`.

### 2. Acesso a regras, arquitetura, memória e equipe

Os dados existem no HML, mas não chegam até ela:

| Dado | Onde está no HML | Quantidade |
|---|---|---|
| Regras vigentes | `public.regras` | 9 |
| Equipe e agentes (situação e último sinal) | `pts_hml.agentes` | 10 |
| Tarefas do Maestro (PTS) | `pts_hml.tarefas` | 38 |
| Demandas | `public.demandas` | 33 (28 abertas) |

A arquitetura e o contexto estratégico não estão em lugar nenhum que a Joana alcance. A memória dela está vazia.

### 3. Consulta ao Maestro

Ela não tinha nenhuma.
- Em `joana_memoria.config`, `ferramentas = false`: a única ferramenta, `propor_memoria`, fica desligada.
- O Maestro de sugestões do D1 (fase 2) não está implantado no HML. Hoje, o estado do Maestro é o PTS.

### 4. Indicador "Recebimento manual" desatualizado

O indicador está no `paineis/estudio-dia.js` 2.3.0.
- Ele só mostra "automático" com provas de assinatura, agenda e funcionamento que **nenhuma rota fornece**. Por isso, nunca chega a "automático".
- Uma única resposta manual nas últimas 24 h deixa o indicador em "manual".
- No HML, as últimas **8** respostas são da integral (`rotina:joana-integral`, até 20:24 UTC). Uma resposta manual às 14:01 UTC prendia o indicador em "manual".

## O que a v1.6 faz

| Peça | Mudança |
|---|---|
| `joana_integral_v1_6_painel.sql` | Porta nova, **só de leitura** e só do service_role: `joana_integral_painel(op, p)`. Não muda nenhuma função existente. Cada fonte é conferida na hora; se faltar, a seção some. |
| `painel` | Regras vigentes, equipe sem agentes `*-teste`, Maestro (contagem por estado + até 12 tarefas abertas, com executor, revisor, demanda e bloqueio), demandas abertas (10) e sugestões do Maestro, se `maestro.sugestoes` existir. |
| `consulta` | Detalhe de tarefas do Maestro por id, executor, estado ou projeto, até 15, com descrição e os últimos 5 passos do histórico. |
| `funcao/nucleo.mjs` | Lê o painel **em paralelo** com o contexto, então o tempo não soma. Monta as instruções com a parte fixa primeiro (instruções e regras) e depois memória, painel e pedido, para o provedor reaproveitar o início. |
| Instruções | A Joana consulta o painel antes de falar de andamento, distribuição ou desenvolvedores, e diz o estado no Maestro. Se o painel falhar, ela é avisada e não supõe nada. |
| Ferramenta `consultar_maestro` | Só leitura, esquema estrito. Só entra quando `ferramentas = true`, porque cada uso custa mais uma rodada. Com `false` (como está), a velocidade fica igual. |
| `conhecimento/BASE-SOLUTIONS.txt` | 10 linhas de arquitetura e contexto estratégico, tiradas do que o Renato definiu. Entram **pela memória que já existe**: o Renato cola em "transferir" e aprova no Estúdio. Nada vale sem a aprovação dele. |
| `paineis/estudio-dia.js` 2.4.0 | Mostra "Recebimento automático ativo" quando a resposta mais recente da Joana é da integral, é mais nova que qualquer resposta manual e nada espera há mais de 2 min. Uma resposta manual mais nova continua mostrando "manual". |

## Testes

| Teste | Resultado |
|---|---|
| `v16/testes/v16.test.mjs`: núcleo P-01 a P-09 e indicador R-01 a R-05 | 14/14 |
| `v16/testes/sql-v16.sh`: porta S-01 a S-17 no Postgres descartável da RC5 (só leitura, só serviço, filtros, limites, sem PTS, volta, recusa sem a v1.5) | 17/17 |
| Suítes da v1.5 com a função v1.6 (`v15`, `cenarios-v15`, ordem D4 antes e depois) | 9 · 14 · 9 · 14 |
| Ponta a ponta da RC5 com a função v1.6 + porta do painel (`JOANA_V=v16 testes/joana/rodar-consolidada.sh`) | 12/12 |
| Telas: Central Hoje (V18), acompanhamento, prévia, histórico e caixa | 8 · 2 · 7 · 28 |

**Velocidade**
- O painel lido no HML (mesmas consultas, só leitura) leva **7,3 ms** e tem cerca de 8 KB de JSON.
- No pedido ao modelo, o painel do teste soma menos de 4 mil caracteres.
- No ponta a ponta, a função levou 2,2 · 2,0 · 1,5 s na v1.6, contra 1,9 · 2,0 · 1,4 s na v1.5, com o modelo simulado.

## Implantar (só com autorização do Renato)

1. Aplicar `joana_integral_v1_6_painel.sql` no HML.
2. Publicar a função `joana-integral-tst` com `v16/funcao`, no mesmo formato da RC5: entrada que importa o commit fixado.
3. Publicar `paineis/estudio-dia.js` 2.4.0 com a tela.
4. O Renato cola `conhecimento/BASE-SOLUTIONS.txt` em "transferir" e aprova os itens no Estúdio.

**Volta**
- Banco: `joana_integral_v1_6_painel_volta.sql`, que só apaga a porta.
- Função: a v1.5 da RC5.
- Tela: `estudio-dia.js` 2.3.0.
