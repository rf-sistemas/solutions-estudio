# Contrato da tela: proposta de ordens na conversa (D7, D8)

Módulo pronto: `cliente/coordenacao-cliente.mjs`. A pessoa vem do login; não envie campo a mais (422).

| Chamada | Corpo | Resposta |
|---|---|---|
| `GET /estudio/v1/pedidos/{prot}/ordens` | nenhum | `propostas[]`, a mais nova primeiro |
| `POST …/ordens/autorizar` | `{proposta, em, corpo, assinatura}` | 201 com `autorizada_ate` |
| `POST …/ordens/complementar` | `{proposta, em, corpo, assinatura, mais_ordens, mais_custo_brl, horas}` | 201 com o novo total |
| `POST …/ordens/recusar` | `{proposta, motivo}` | 200 |
| `POST …/ordens/suspender` | `{proposta, motivo}` | 200 e o aviso do que continua em execução |
| `POST …/ordens/interromper` | `{proposta, ordem, assinatura}` | 201 `{codigo, interrompida, aviso}` |

1. Mostre `texto` inteiro, como texto puro e com as quebras de linha. É ele que o Renato assina. Não resuma nem esconda os limites. Use `textContent`, nunca HTML ou Markdown.
2. Chame `autorizar(proposta, { assinar, chamar })`. O módulo recalcula o SHA-256 do texto e recusa se não bater ou se houver algo invisível nele. `assinar(corpo)` é a mesma chamada WebAuthn das outras telas, com desafio igual ao SHA-256 do corpo.
3. `vence_em`: até quando a proposta pode ser assinada, pela hora do servidor. `estado`: `proposta` (mostrar Autorizar e Recusar), `autorizada` (mostrar Suspender), `suspensa` e `autorizacao_vencida` (Autorizar de novo), `vencida`, `recusada`, `substituida` (só leitura).
4. Em cada item: `ordens[]` com situação, e `esperando` com o motivo da espera. Mostre também `ordens_usadas` e `ordens_reservadas` de `teto_ordens`, e `custo_usado_brl` de `custo_max_brl`. Em ordem do D3 concluída, `parecer.valido: false` traz o motivo: mostre, e nunca escreva "aprovado".
5. Erros: 403 (assinatura ou permissão), 409 (mudou, venceu ou já usada: recarregar), 423 (desligada), 503 (instalação sem a coordenação).
6. Autorizar a proposta não abre a janela. Se `esperando` falar em janela, leve o Renato à tela da janela que já existe.
7. Complemento: quando `esperando` pedir complemento, o Renato escolhe ordens, custo e horas a mais. Chame `complementar(proposta, mais, { assinar, chamar })` e mostre o `resumo` recebido em `assinar(corpo, resumo)` antes da passkey. Só vale em proposta `autorizada`.
8. `canal_d3.canal`: `segregado` = a auditoria espera a rotina do D3, não é erro; `null` = mostre `canal_d3.motivo`.
9. **`ato`** é o número da próxima assinatura da proposta. O módulo já o põe no corpo; a tela só precisa passar a proposta como veio do servidor. Depois de qualquer assinatura ou suspensão, recarregue: a proposta em tela antiga dá 409. Se o 409 falar do relógio, peça para acertar a hora do aparelho.
10. `atos[]` é o histórico (autorizar, complementar, suspender, com hora do servidor e motivo). Mostre em ordem.
11. Ao suspender, mostre o `aviso` da resposta inteiro: ele diz quais auditorias já saíram para o D3 e quais ordens já estão com desenvolvedores. O mesmo texto fica em `aviso` enquanto a proposta estiver suspensa; a lista está em `em_aberto[]`.
12. Em cada item, `reservas[]` é o que já está guardado para ele e `auditoria_a_repetir[]` é a auditoria sem parecer válido ou cancelada, que espera complemento ou nova autorização.
13. **Interromper uma ordem.** Módulo `cliente/interrupcao-cliente.mjs`. Mostre o botão em cada `itens[].ordens[]` com `pode_interromper: true`, só para quem decide.
    - `montarInterrupcao({ proposta, ordem, motivo })` recebe a proposta como veio do servidor, o `codigo` da ordem e o motivo (3 a 500 caracteres). Devolve `{ proposta, ordem, texto, corpo }`: mostre `texto` inteiro, como texto puro; a passkey assina `corpo`, sem mudança. `interromper(p, codigo, motivo, { assinar, chamar })` faz tudo.
    - `ordem` é a ORD/1 da classe `cancelar` que a Central já aceita, assinada pelo Renato. Outra classe dá 422. A assinatura vale 10 minutos.
    - Respostas: **201** interrompida, mostre o `aviso` inteiro; **200** com `ja_existia: true`, já estava interrompida (inclui o mesmo envio repetido depois de resposta perdida: repita sem assinar de novo); **409** a ordem terminou antes, ou a assinatura é antiga ou de outro texto (`erro` diz qual); **403** assinatura ou permissão; **404** a ordem não é desta proposta; **422** formato ou motivo.
    - **503** só quando não há como conferir: servidor sem a coordenação instalada, ou sem a conferência da passkey. Coordenação **desligada**, proposta suspensa e autorização vencida **não** impedem: a rota responde 201. Não use `ligado: false` nem o estado da proposta para esconder este botão.
    - Ordem cancelada traz `interrompida: { por, em, motivo }`. Pode ter vindo do painel ou da Joana (`por`).
    - Interromper não gasta o número do `ato` e não suspende a proposta: os outros itens continuam. Execução interrompida não volta sozinha, pede outra proposta; auditoria interrompida pede complemento ou nova autorização.
