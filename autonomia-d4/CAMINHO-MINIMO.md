# D4 · DEV102 (segunda missão) · Entrega 3 — Componentes e caminho mínimo para o 1º ciclo autônomo real (homologação)

## Componentes isolados (nenhum arquivo do D1 alterado; nada aplicado nem ligado)
| Componente | O que resolve | Como liga | Testes |
|---|---|---|---|
| `fila/classificar.mjs` | fila real: pendente válida, vencida (oficial), legado sem validade, impedida, duplicada, superada, em andamento | import no MCP | F-1..F-12, F-2b/2c, F-P1/P2 |
| `sql/d4_fila_classificada.sql` | a mesma classificação no banco, só leitura | aplicar no HML | F-S1..F-S4 |
| `sql/d4_central_seguro.sql` → `emitir_unico` | duplicidade concorrente; ordem ao D3 bloqueado sem impedimento; simultânea adiada | aplicar no HML + `centralComTravas` | X-1, X-2, C-2, C-6 |
| `sql/d4_central_seguro.sql` → `acionar_retomada`, `candidatos_retomada` | retomada segura do que foi emitido antes da janela ou adiado | aplicar no HML + `ordem_retomar_pendente` | C-4, C-6, X-3 |
| `coordenacao/proximo-passo.mjs` → `central_proximo_passo` | conclusão visível para a Joana; continuidade entre conversas; limite de rodadas | 1 linha no MCP | K-1..K-7, C-2, C-3, C-5 |
| `coordenacao/laco.mjs` (3ª missão) | laço sem estado: um tique = ler a Central e dar o próximo passo de cada tarefa; reiniciar = rodar o tique | disparador periódico | N-1, N-2, R-1..R-4 |
| `laboratorio/adaptador-d8.mjs` (3ª missão) | cenários do D8 pelos invariantes do D4 | só teste | D8-1..D8-3 |
| `mcp/central-fila.ts` | as ferramentas `central_fila`, `central_proximo_passo`, `central_retomaveis`, `ordem_retomar_pendente` e a troca de `emitir` | poucas linhas em `montar()` | M-1..M-4 |

Compatível com o MCP v15 (`41522391`): mesma assinatura de `reg` e da porta `central(op, p)`, e o `acionar()` de `central.ts` sem mudança.
As duas migrações são aditivas, reaplicáveis e voltam com `drop function` (X-4, F-S4).

## Caminho mínimo para o 1º ciclo real (sem desbloquear agente nenhum)
| # | Passo | Quem | Autorização |
|---|---|---|---|
| 1 | Revisar o delta (2 SQL + `central-fila.ts`) | D3 | — |
| 2 | Aplicar no HML `d4_fila_classificada.sql` e `d4_central_seguro.sql` | D1 | **Renato** (mexe no banco) |
| 3 | Ligar no MCP: `centralComTravas`, `central_fila`, `central_proximo_passo`, `central_retomaveis`, `ordem_retomar_pendente` (pacote v16, mesma volta da v15) | D1 implementa, Joana implanta | **Renato** |
| 4 | Convenção: ordens com `[finalidade: …]`; conclusão do D3 começando com `PARECER: APROVADO` ou `PARECER: CORRIGIR` | Joana → D1, D3 | — |
| 5 | Abrir uma JANELA/2 só com o `dev1-claude` (≈4), escopo = 1 tarefa sintética | **Renato** (passkey) | sim |
| 6 | Rodar: a Joana segue `central_proximo_passo`; a ordem ao D3 fica pendente; a rotina do D3 é disparada fora da Central | Joana; Renato dispara o D3 | — |

Critério de pronto: a sequência do teste C-2 no `central_atividade`, zero acionamentos do D3 pela Central, nenhuma ordem esquecida
(vencida, impedida ou duplicada) e a decisão final com o Renato.

Opcionais (não bloqueiam): `minhas` parar de entregar ordem vencida ao agente; registrar o vencimento como fase; decisão sobre a
proposta de 48 h para o legado; delegação para o D1 pedir revisão direto ao D3.

**3ª missão:** a ligação no MCP agora é o patch `v16/mcp-estudio-v16.patch` sobre o `51e61a1` (ver `V16-PROPOSTA.md`); para rodar à noite
sem alguém em cada rodada, ver `IMPEDIMENTOS-NOTURNOS.md` (mínimo: disparador do laço, aplicar SQL + v16, decisão sobre o D3).
