# Pacote definitivo · função `estudio-joana` no HML (D8 · Demanda nº 20)

**Não implantado.** É o passo 5 do ROTEIRO v4 do D4 @9835cf8. Implantar é decisão do Renato, depois dos passos 0–4 do D4 e do parecer do D3 sobre o commit do wrapper.

## O que vai ao ar
O wrapper `wrapper-estudio-joana-hml.ts` é o único arquivo enviado à Supabase. Ele importa, fixado no commit `360bc6a…`:
- `index.ts`: supabase-js **2.49.4** fixo (CV-3), a mesma versão das funções `pts-hml`, `mcp-estudio` e `estudio-painel` que já estão no ar;
- `servico.mjs` e `../../anfitriao-rota.mjs`: anfitrião do D8;
- a rota e a conferência do cadastro do D4, fixadas em `9835cf8…` (`REMOTO-D4.sha256`).

Configuração:
- **Segredos:** nenhum novo. A plataforma já injeta `SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY`.
- **IA e Motor:** nenhuma chave de IA e nenhum caminho ao Motor.
- **`verify_jwt = false`:** a própria função confere a sessão no Auth, exige operador ativo, origem do Estúdio e cadastro assinado.
  O motivo de desligar a conferência do gateway: com ela ligada, o preflight CORS e as chaves novas de assinatura podem dar 401 antes de o código rodar.
  A `pts-hml` já roda assim.

## Pré-requisitos
1. Passos 0–4 do D4, nesta ordem: guarda do Motor, SQL v4, tela de assinatura publicada, bucket privado `estudio-joana`, projeto `teste` e cadastro assinado do Renato.
2. Parecer do D3 sobre o commit `360bc6a…`.
3. Supabase CLI logada na máquina do Renato.

## Comandos (na máquina do Renato, pasta deste arquivo)
| # | Comando | O que faz |
|---|---|---|
| 1 | `bash conferir-pacote.sh --rede` | Confere integridade e versões fixas, e que o GitHub serve no commit os mesmos bytes. Não altera nada |
| 2 | `bash implantar.sh <ref-do-HML>` | Simulação: mostra o `index.ts` e o comando, mas não envia nada |
| 3 | `bash implantar.sh <ref-do-HML> --confirmo` | Implanta a função `estudio-joana`, com `--no-verify-jwt` |
| 4 | `FUNC_URL=https://<ref>.supabase.co/functions/v1 ANON=<anon> TOKEN_RENATO=<token> [TOKEN_OUTRO=<token>] bash fumaca.sh` | Fumaça F1–F8 (só leitura). Qualquer FALHA → passo 6 |
| 5 | SQL só leitura: `select count(*) from estudio_joana.autorizacoes_motor;` | Esperado: 0 |
| 6 | `bash reverter.sh <ref-do-HML> --confirmo` | **Volta.** Apaga só a função. Banco, bucket, Motor e MCP ficam como estão |

Fumaça esperada (já conferida no ensaio do Deno):
- F1: sessão do Renato → 200;
- F2: login que não é operador → 403;
- F3: sem login → 401;
- F4: preflight vindo do Estúdio → 204;
- F5: preflight de outra origem → 403;
- F6: outra origem com sessão → 403;
- F7: caminho do Motor → 404;
- F8: `no-store` e a origem certa no cabeçalho.

## Reversão completa (ordem)
1. Tela: `data-ligado="0"` no encaixe (D7). As pendências ficam no aparelho.
2. `bash reverter.sh <ref> --confirmo`.
3. Se for o caso: MCP anterior do D1 e `07-volta-completa.sql` do D4. A guarda do Motor **fica**.

## Provas (dados fictícios)
- `ensaio/ensaiar.sh [--wrapper]`: a função roda no Deno contra um Supabase simulado e o banco v4 descartável.
  - A: `fumaca.sh` F1–F8 PASS, anexo no Storage por dono, pedido DEM.
  - B (definitiva, com `--wrapper` vinda do GitHub): a chave real do Renato recusa o cadastro fictício (403); 401, 403, CORS e Motor 404 conferidos; só 3 chamadas ao Supabase (Auth, operadores, rpc `estudio_joana`).
  - Saídas em `../../../saidas/ensaio-deno-estudio-joana*.txt`.
- `deno check` sem erro (`../../../saidas/deno-check-estudio-joana.txt`).
