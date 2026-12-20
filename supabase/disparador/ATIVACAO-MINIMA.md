# Disparador da Joana 0.3.2 — passos mínimos para ativação (D1, 20/12/2026)

**Só roteiro: nada aqui foi feito.** ★ = ato do Renato (passkey, segredo ou autorização). O roteiro completo está em `ROTEIRO-DISPARADOR.md`.
Código: `claude/d1-disparador-emissor` @ `bf0535b` (wrapper e manifesto: `implantacao/`).

## A. Antes (uma vez) — fecha A1–A7 do checklist do D3 (`98ab274`)
| # | Passo | Quem | Prova |
|---|---|---|---|
| 1 | Parecer D3 do delta 0.3 → 0.3.2 (EN-a, R-1, Q4) | D3 | parecer |
| 2 | Gerar o par Ed25519 `jdisp1` fora do repositório | ★ Renato | só a pública vai para a delegação |
| 3 | Assinar com a passkey a delegação com a entrada de `delegacao-joana-disparador.json` (D1 `executar`, D3 `auditar`, `hml_baixo_risco`, 24 h) | ★ Renato | `custodia/chaves-ordens.json` com `jdisp1` (A1) |
| 4 | Segredos da Edge: `DISPARADOR_CHAMADA` (≥ 32), `DISPARADOR_ORD_CHAVE`, `DISPARADOR_ORD_CHAVE_ID=jdisp1` | ★ Renato | — |
| 5 | Aplicar `d1_disparador.sql` (o interruptor nasce **desligado**) | autorização ★ | funções, gatilho e `config.d4_disparador = {"ligado": false}` (A3, A4) |
| 6 | Publicar a Edge pelo `implantacao/joana-disparador-wrapper.ts` (SHA fixo) | autorização ★ | `conferir-disparador.sh … bf0535b` 12/12 + md5 das funções, conferidos pelo D3 (A2) |
| 7 | Fumaça: POST sem segredo → 401; `{"x":1}` → 400; `{}` → `executou:false` (interruptor desligado) | D1/D3 | 3 respostas (A5) |
| 8 | Ensaio V-5 3× (`{"ensaio":true}`), md5 das tabelas igual antes e depois | D1/D3 | A6 |
| 9 | Reconectar o conector da Joana (lista da v16) | ★ Renato/Joana | chamada a `central_janela` no `mcp_log` (A7) |

## B. No dia da 1ª operação — fecha A8–A10 e A12
| # | Passo | Quem |
|---|---|---|
| 10 | Tarefa sintética nova (A8) | Joana |
| 11 | JANELA/2: só `dev1-claude`, saldo 1–2, escopo = a tarefa sintética, ≤ 4 h (A9) | ★ Renato |
| 12 | Modo V-5: estrito (recomendado) ou transição (A10) | ★ Renato |
| 13 | Observador designado: a Joana lê `central_avisos` (B9) a cada rodada (A12) | ★ Renato |
| 14 | Aplicar `d1_disparador_agenda.sql` e ligar `config.d4_disparador = {"ligado": true}` | autorização ★ |
| 15 | Ao fim: desligar o interruptor e encerrar a janela | ★ Renato / Joana |

## Parar a qualquer momento
1. `config.d4_disparador = {"ligado": false}`: para na rodada seguinte.
2. Revogar `jdisp1`: em até 2 min, nenhuma ordem nova e nenhuma retomada (0.3.2). O Renato cancela as pendentes avisadas.
3. Volta completa: interruptor → agenda → revogação → Edge → `d1_disparador_volta.sql`.
