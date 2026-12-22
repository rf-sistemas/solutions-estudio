# Roteiro consolidado de implantação e reversão — canal Joana × Estúdio (D4 · Demanda nº 20)

> **SUBSTITUÍDO na 3ª missão** por `pacote-1a-utilizacao/ROTEIRO.md` (ordem conciliada com o Motor ATIVO no HML, guarda v3 sobre a
> versão implantada 59075ff, cadastro individual, bucket e hashes). Mantido abaixo só como histórico do complemento 49e7e84.

**Nada disto foi executado.** Cada passo é decisão do Renato. Regra de ouro: o **SQL vem antes da guarda do Motor**, porque a guarda
consulta `estudio_joana('consumir_motor')`. Se a guarda entrar sem o SQL, a consulta falha e a guarda **recusa tudo com 503**
(falha fechada: nada vai ao Motor), o que é seguro, mas deixa o Motor indisponível até o SQL entrar.

## Implantação (nesta ordem)
| # | Quem | Passo | Conferir antes de seguir | Volta do passo |
|---|---|---|---|---|
| 0 | Renato | Parecer do D3 sobre `claude/d4-joana-estudio-maestro`; escolher a linha da SOL (v11 `main` 418354e ou v10 ec0bc55) e a do MCP (v16 5e13325) | parecer registrado | — |
| 1 | Renato | Banco: `sql/d4_joana_estudio.sql` (independe do gatilho `d4_ordem_unica`: vale com ou sem ele) | `select public.estudio_joana('conferir_cadeia')` → `ok:true, eventos:0` | `sql/d4_joana_estudio_volta.sql` |
| 2 | Renato | Storage: bucket **privado** `estudio-joana` (sem política pública) | só `service_role` lê/grava | apagar o bucket (vazio) |
| 3 | Renato | Guarda do Motor: `git apply joana-estudio-d4/motor/estudio-motor-guarda-sol-v11.patch` (ou `…-ec0bc55.patch`) e implantar o `estudio-motor` — **só depois do 1** | pedido sem protocolo → 428 "Motor pago está BLOQUEADO"; com protocolo sem autorização → 403 | `git apply -R` do mesmo patch (ou manter bloqueado retirando a chave) |
| 4 | D8 | Rota `rota/estudio-joana.ts` numa função do Estúdio (login → `usuario`, `service_role` → `rpc`, bucket do 2 → `armazem`) | `GET /estudio/v1/pedidos` com a sessão do Renato → 200 | retirar a rota da função |
| 5 | D8 | Tela: `JoanaSimulada` → `criarCanalJoanaD4` (fila do D8 → `enviar`; captura do D6 → `{d6:{pedido}}`); "Automático" → `escolherCanal` | selo "Joana · resposta agendada"; 1 demanda após recarga | voltar ao canal simulado |
| 6 | Renato | MCP: `git apply joana-estudio-d4/mcp/integracao-mcp-v16-5e13325.patch` na v16 do D1 (e68da73: patch antigo) e implantar — **por último** | a Joana lista `estudio_caixa`, `estudio_pedido`, `estudio_responder`, `estudio_encaminhar`, `estudio_anexo` | `git apply -R` do patch |
| 7 | Renato | Primeira utilização assistida (`PRIMEIRA-UTILIZACAO-ASSISTIDA.md` §3–4) | conferências da §4 (0 pedidos ao Motor, cadeia ok) | — |

Ditado por voz do D6: manter desligado na primeira utilização (ver COMPLEMENTO §4).

## Reversão (ordem inversa)
1. MCP: `git apply -R mcp/integracao-mcp-v16-5e13325.patch` e reimplantar (a Joana perde só as ferramentas `estudio_*`).
2. Tela e rota: voltar ao canal simulado; retirar a rota (pendentes ficam no aparelho e não se perdem).
3. Guarda do Motor: **manter** (recomendado: o Motor continua bloqueado) ou `git apply -R` do patch. Se o SQL for revertido com a guarda
   ainda no ar, o Motor passa a recusar com 503 — seguro, sem envio.
4. Banco: `sql/d4_joana_estudio_volta.sql` (as linhas de `demandas` ficam; o `delete` opcional está comentado). Exportar antes a cadeia
   (`estudio_joana.eventos`) se quiser guardar a trilha.
5. Storage: esvaziar e apagar o bucket `estudio-joana` (depois de exportar os anexos que devam ficar).

Nenhum passo de reversão toca a v16 do D1, o gatilho `d4_ordem_unica`, a v16 do D4 (1e0fdff) ou arquivos de outros agentes.
