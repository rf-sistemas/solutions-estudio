# Prontidão: do ramo auditado ao D2 trabalhando

Junta o `ATIVAR.md` do D2 e o "Ligar" do `RECURSOS.md` numa ordem só. **Nenhum passo foi feito.** Cada um depende do anterior.
Antes de cada etapa: `node integracao-d2/laboratorio/prontidao.mjs`. Se disser INCOERENTE, não seguir.

| # | Quem | Passo | Certo quando |
|---|---|---|---|
| 1 | D3 | Auditar este ramo, com `conferir-entrega.mjs` certo | `PARECER: APROVADO` com as referências, no commit entregue (formato em `LEIA-ME.md`) |
| 2 | Renato | Escolher entre o pacote do D2 e o do D8: os dois não convivem | decisão registrada |
| 3 | Renato | Autorizar a mescla. Mesclar só este ramo; os dois de origem e o da ordem cancelada (0066yp86) já estão nele | `main` com a reserva em `desligado` e sem `d2-rotina.json` |
| 4 | D1 | Conferir que a ponte continua igual para ele | próxima ordem do D1 abre e conclui |
| 5 | D2, sessão assistida | `sql/conferir.sql` no HML | 15 iguais. **Menos que 15: parar** e refazer a base; alguém mudou uma função |
| 6 | D2, sessão assistida | `sql/d2_integracao.sql` e `sql/conferir.sql` de novo | 15 do D2 no lugar, "pedidos ao D2 ligados" `false` |
| 7 | D2, sessão assistida | Encaixar e publicar a função (`ATIVAR.md`, passo 4) | pedido ao D1 segue igual; "Encaminhe ao D2:" responde que não está ligado |
| 8 | Renato | Gerar a credencial em `credencial-d2.html` e guardar os segredos: `PTS_D2_TOKEN` e `PTS_D2_HMAC` (GitHub, ambiente `ponte`), `PTS_HMAC_D2_HML` (Supabase, igual ao `PTS_D2_HMAC`) | nada passou por chat |
| 9 | Renato | Criar a rotina do D2 com as duas `PONTE_D2_ROTINA_*` e gravar `CENTRAL_FIRE_URL_DESENVOLVEDOR_2` e `CENTRAL_FIRE_TOKEN_DESENVOLVEDOR_2` | prontidão "rotina": certo |
| 10 | D2 prepara, Renato mescla | `ponte/v2/chaves/d2-rotina.json` com `ativa: true` | `prontidao.mjs` mostra a identidade certa |
| 11 | D2, sessão assistida, com autorização | `sql/ligar.sql` | emissor `d2-hml` ativo |
| 12 | Renato, passkey | Delegação de janelas com D1, D2 e D3 | "delegação inclui o D2": `true` |
| 13 | — | Reserva continua em `desligado` | a primeira prova testa uma coisa só |
| 14 | Renato | Prova real no projeto teste: `Encaminhe ao D2: crie uma prévia HTML simples de um relógio, só em laboratório.` | D2 entrega, D3 audita, a Joana avisa |
| 15 | Renato | Criar `PONTE_RESERVAS_HMAC` (aleatório, 32 letras ou mais) no ambiente `ponte` | segredo existe |
| 16 | D1 prepara, Renato mescla | Regra `reservar` nas duas rotinas e modo `avisar`, no mesmo commit (texto no `RECURSOS.md`) | `prontidao.mjs` coerente |
| 17 | Renato | Depois de alguns dias sem aviso indevido, modo `exigir` | conclusão sem reserva é barrada |

**Não passar ao 17 se o D2 for usado em `ia-propria-solutions`:** em `exigir`, a ponte barra a conclusão de entrega fora de `solutions-estudio`.

## Sinais para parar
- D1 com erro novo na ponte depois do passo 3 → caso 5 de `RECUPERACAO.md`.
- D2 com 401 depois do passo 11 → segredos diferentes entre GitHub e Supabase; caso 1.
- Qualquer gravação de um agente na ordem do outro → caso 1, na hora.
