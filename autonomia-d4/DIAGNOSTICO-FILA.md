# D4 · DEV102 (segunda missão) · Entrega 1 — Diagnóstico e solução da fila

Desenvolvedor 4 · 20/12/2026 · coordenação: Joana. Ramo `claude/d4-autonomia-maestro` (solutions-estudio), sobre `41522391`
(MCP do D1, `mcp-estudio-v21`, VERSAO "mcp-estudio v2.6"). Nenhum arquivo do D1 foi alterado; nada aplicado no banco real;
nenhuma ordem real emitida, alterada ou cancelada.

## Resultado em uma linha
Ordem vencida continua "pendente" porque **não existe nada na Central que mude o estado de uma ordem que vence sem ser
acionada**, e as três leituras que a Joana e os agentes usam (`central_atividade`, `GET /pts/v1/ordens` e o ciclo da janela)
**listam por estado, sem olhar a validade**. Reproduzido num Postgres descartável com o SQL oficial (ORDEM.txt v5.10 + JANELA/2).

## Causas (com o ponto exato do código)
| # | Causa | Onde | Efeito |
|---|---|---|---|
| C1 | Não há estado "vencida" nem rotina que o aplique. O `check` de `pts_hml.ordens.estado` só tem pendente, acionada, recebida, em_execucao, impedida, concluida, cancelada, recusada. `central_ciclo` (v5.7) e `pts_central_janela('ciclo')` não olham `expira_em` de ordem pendente. | `pts_hml_v5_5_central.sql:36`, `pts_hml_v5_7_central_autonoma.sql` (central_ciclo) | ordem vencida nunca sai de "pendente" |
| C2 | A única trava de validade (C3 da v5.10, `< 25 min` → impedimento) só roda dentro de `acionar_checar`, ou seja, quando alguém tenta acionar. Com a JANELA/2, ordem emitida sem janela recebe `avaliar` → "sem_janela" → **volta sem registrar nada** ("espera a janela, como hoje"), e abrir uma JANELA/2 **não reenfileira** pendentes antigas (G1EB1T §4). A ordem nunca é tentada de novo, então a C3 nunca roda. Se a JANELA/2 ainda não estiver aplicada no HML, o `avaliar` que o MCP do D1 chama (`ligarJanela`) responde "operação desconhecida" e o efeito é o mesmo: não aciona e não registra. | `pts_hml_janela2_g1eb1t.sql` (`avaliar`, `abrir`), `pts_hml_v5_10_central_impedimentos.sql` (`acionar_checar`), `functions/pts-hml/central.ts` (`acionar`) | ordem fica pendente "esperando janela" para sempre |
| C3 | As leituras filtram só por estado: `minhas` (= `GET /pts/v1/ordens`, o que D1 e D3 leem), `painel` (= `central_atividade` da Joana) e o J-02 do ciclo da janela usam `estado in ('pendente', …)` sem `expira_em`. Só a `central_janela` do D1 (`janela-leitura.ts`) filtra `expira_em > agora`. | `pts_hml_v5_10_central_impedimentos.sql` (`minhas`, `painel`), `pts_hml_janela2_g1eb1t.sql` (`ciclo`) | a Joana vê números diferentes em `central_janela` e `central_atividade`; o agente recebe ordem vencida |
| C4 | O agente recusa a ordem vencida ao conferir (`ordens-core.mjs`: "ordem vencida"), mas a recusa não muda o banco; se ele registrar impedimento, a ordem vira "impedida", não "vencida". | `custodia/ordens-core.mjs:150` | ruído: vencida aparece como impedida |
| C5 | Duplicidade só é **aconselhada** (CS-4 do D1, em `central_janela`) por agente + tarefa; `ordem_emitir` não confere nada e não distingue a finalidade (executar × revisar × auditar × correção). | `mcp-estudio-v21/index.ts` (`emitirAssinada`), `janela-leitura.ts` | duas ordens vivas para a mesma coisa |
| C6 | Não existe a noção de ordem **superada**: uma auditoria v1 pendente continua viva depois de a auditoria v2 da mesma tarefa ser concluída. | — | fila inflada com ordens sem objeto |
| C7 | Legado sem `expira_em` (antes da v5.6) nunca vence. `minhas` esconde (filtra `ord is not null`), o `painel` mostra. | `pts_hml_v5_6_ordens_assinadas.sql` | resíduo antigo no painel |

Observação lateral (não é causa da fila): `_fase` protege concluida/cancelada de voltar, mas não protege **recusada**
(`pts_hml_v5_5_central.sql:96`). Hoje nenhuma rota leva recusada a outra fase; fica registrado para o D3.

## Solução preparada (só leitura, sem tocar em ordem real)
Classificação derivada do que o banco já tem. Nada é escrito; o histórico das ordens e das fases fica exatamente como está.

| Categoria | Regra |
|---|---|
| pendente_valida | pendente, dentro da validade, principal da sua chave. O campo `aguarda` diz o que falta (janela que liste o agente, escopo, canal) |
| vencida | pendente, ou acionada sem "recebida", com a validade OFICIAL (`expira_em` da ordem assinada) no passado |
| sem_validade_legado | ordem antiga sem `expira_em`: NÃO é declarada vencida; o vencimento de 48 h é só PROPOSTA do D4 (campo `vencimento_proposto`), separado da validade oficial (complemento de 20/12) |
| impedida | estado impedida e não superada (sai com `ordem_retomar`, nova ordem ou decisão) |
| duplicada | mais de uma ordem viva com a mesma chave; fica a principal (a mais adiantada; empate = a mais nova) |
| superada | pendente, acionada ou impedida com ordem POSTERIOR da mesma chave já concluída |
| em_andamento | acionada dentro da validade, recebida ou em execução (se já venceu mas foi recebida, segue, com aviso) |
| encerrada / controle | fora da fila |

**Chave de duplicidade = agente + tarefa + finalidade.** Finalidade = marca `[finalidade: xxx]` no início do texto, se houver;
senão o tipo da ordem. Uma correção que deve conviver com a ordem original leva, por exemplo, `[finalidade: correcao-1]`.
Não exige campo novo na ORD/1 (o `CAMPOS` do `ordens-core.mjs` continua o mesmo).

Componentes:
- `fila/classificar.mjs` — `classificarFila(painel, agora, {janela})` e `conferirDuplicidade(painel, nova)`. Entrada = retorno de
  `pts_central('painel')`, a mesma que o MCP do D1 já lê; pode virar a ferramenta `central_fila` (ver `mcp/central-fila.ts`).
- `sql/d4_fila_classificada.sql` — **proposta não aplicada**: `pts_hml.d4_fila_classificada(agora)` e a porta
  `public.pts_central_fila(p)`, só leitura, aditivas (não tocam `pts_central`, ciclo, janela, gatilhos nem políticas). Volta = 3 `drop function`.

## Testes (Postgres 16 descartável + Node 22)
`bash autonomia-d4/testes/rodar.sh` (números atualizados no LEIA-ME.md):
- F-P2 **reproduz o defeito**: `GET /pts/v1/ordens` entrega ao D1 uma ordem com validade vencida como "pendente".
- F-P1 paridade JS × SQL caso a caso sobre o painel real gerado pelas operações oficiais (`emitir`, `fase`, `avaliar`).
- F-S1 ler a fila 3 vezes não muda nenhum byte de `ordens` nem de `ordem_atividade` (md5 antes = depois).
- F-S3/F-S4 a proposta é idempotente e a volta deixa a Central igual, função a função.

## O que depende de quem
| Item | Quem | Autorização |
|---|---|---|
| Usar `central_fila` no MCP e `conferirDuplicidade` antes de `ordem_emitir` (P-F1, P-F2) | D1 (arquivos dele) | Joana encaminha |
| Aplicar `d4_fila_classificada.sql` no HML (só leitura) | D1 | Renato (mexe no banco) |
| `minhas` deixar de entregar vencidas ao agente (P-F3) | D1 | Renato (muda `pts_central`) |
| Registrar o vencimento no histórico (fase "vencimento", só acréscimo, P-F4) | D1 + parecer D3 | Renato (muda regra) |
