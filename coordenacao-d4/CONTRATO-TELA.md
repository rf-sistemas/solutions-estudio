# Contrato da tela: proposta de ordens na conversa (D7, D8)

Módulo pronto: `cliente/coordenacao-cliente.mjs`. A pessoa vem do login; não envie campo a mais (422).

| Chamada | Corpo | Resposta |
|---|---|---|
| `GET /estudio/v1/pedidos/{prot}/ordens` | nenhum | `propostas[]`, a mais nova primeiro |
| `POST …/ordens/autorizar` | `{proposta, em, corpo, assinatura}` | 201 com `autorizada_ate` |
| `POST …/ordens/recusar` | `{proposta, motivo}` | 200 |
| `POST …/ordens/suspender` | `{proposta, motivo}` | 200 e o aviso do que continua em execução |

1. Mostre `texto` inteiro, como texto puro e com as quebras de linha. É ele que o Renato assina. Não resuma nem esconda os limites.
2. Chame `autorizar(proposta, { assinar, chamar })`. O módulo recalcula o SHA-256 do texto e recusa se não bater. `assinar(corpo)` é a mesma chamada WebAuthn das outras telas, com desafio igual ao SHA-256 do corpo.
3. `estado`: `proposta` (mostrar Autorizar e Recusar), `autorizada` (mostrar Suspender), `suspensa` e `autorizacao_vencida` (Autorizar de novo), `vencida`, `recusada`, `substituida` (só leitura).
4. Em cada item: `ordens[]` com situação, e `esperando` com o motivo da espera. Mostre também `ordens_usadas` de `teto_ordens`.
5. Erros: 403 (assinatura ou permissão), 409 (mudou, venceu ou já usada: recarregar), 423 (desligada), 503 (instalação sem a coordenação).
6. Autorizar a proposta não abre a janela. Se `esperando` falar em janela, leve o Renato à tela da janela que já existe.
