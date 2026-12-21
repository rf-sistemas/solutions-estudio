# F1–F8 da função estudio-joana no HML: fechamento com os registros do 1º teste real (21/12/2026, 02:59–03:03Z)

Fontes, só leitura: log da própria função (`{em, pessoa, metodo, caminho, status}`), log do gateway e o banco `estudio_joana`. Nada foi repetido nem alterado.

| Teste | Resultado no HML | Evidência |
|---|---|---|
| **F1** sessão do Renato → 200 | **PASS** | dezenas de `GET /estudio/v1/pedidos` 200, todas com a pessoa = uuid do login do Renato (a partir de 02:59:17Z) |
| F2 outro login → 403 | **sem registro real** | nenhum outro login usou a função. Ensaio no Deno: PASS. Só se completa com outra pessoa abrindo o Estúdio |
| F3 sem login → 401 | PASS | log de 02:00:16Z e `fumaca-sem-sessao.sh` (03:07Z) |
| F4 preflight do Estúdio → 204 | PASS | `fumaca-sem-sessao.sh`; no teste, todo OPTIONS do tablet = 204 |
| F5 preflight de outra origem → 403 | PASS | `fumaca-sem-sessao.sh` |
| F6 outra origem → 403 | PASS | `fumaca-sem-sessao.sh` |
| F7 Motor → 404 | PASS | `fumaca-sem-sessao.sh` (a função registra `/fora` 404) |
| F8 `no-store` + origem certa | PASS | `fumaca-sem-sessao.sh` |

## O que o teste real mostrou além do F1
- **Fluxo completo:**
  - 03:00:02 `POST /pedidos` 201 → `DEM-20261221-DQTF2EB2` (projeto `teste`, demanda 23);
  - a conversa é lida a cada ~10 s (`GET /pedidos/{prot}?desde=0` 200);
  - 03:01:18 `POST …/mensagens` 201.
- **Banco:** 4 eventos (pedido, resposta da Joana, mensagem do Renato, resposta da Joana). `conferir_cadeia` ok, sem quebras.
- **MCP:** a Joana usou `estudio_caixa`, `estudio_pedido` e `estudio_responder` (14 chamadas, todas ok).
- **Isolamento B-1 / A-5 no real:** 4 tentativas de `POST /pedidos` no projeto **mr** (02:59:24–43) → **403**. O Renato não tem cadastro no `mr`, e nada foi gravado. A tela ficou primeiro no `mr`, antes de o Renato trocar para `teste`.
  - Sugestão para o D7 (não é falha): mostrar o canal só nos projetos com cadastro, ou exibir a mensagem do 403 na própria conversa.
- **Motor:** 0. Nenhuma `autorizacoes_motor`, nenhum `usos_motor`, nenhum `uso_ia` e nenhum pedido do Motor depois de 02:50Z.
  - As duas chamadas `POST estudio-motor` 200 no horário foram da tela abrindo a sessão do Motor, sem pedido e sem IA.
