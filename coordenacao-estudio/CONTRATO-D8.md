# Integração com o D8: porta da coordenação

Proposta do D7 ao D8, ainda sem aceite. A tela está pronta e **desligada**: sem `window.COORDENACAO_PORTA` ela não desenha nem usa a rede.
Contratos seguidos, no commit 2ca9fc4 do D4: `coordenacao-d4/CONTRATO-TELA.md` e `CONTRATO-RETIRADA.md` (`tipo: "interromper"`).

## O que o D8 entrega

```js
window.COORDENACAO_PORTA = {
  estudio(metodo, caminho, corpo),     // → { status, corpo }  rota do Estúdio, com a sessão da pessoa
  central(metodo, rota, corpo),        // → { status, corpo }  Central; opcional: sem ela não há publicação nem interrupção
  assinar(texto, passkey),             // → { credencial, autenticador, cliente, assinatura }
  abrirDecisao(tarefa),                // opcional: abre a tela de assinatura do Maestro (ramo claude/d7-assinatura-passkey)
  podeDecidir: true,                   // opcional: false esconde Autorizar, Recusar e Interromper
};
document.dispatchEvent(new Event("coordenacao:porta"));   // só se a porta chegar depois da tela
```

## Caminhos usados

| Quando | Método | Caminho |
|---|---|---|
| Ler a proposta (a cada 20 s, só conversas com proposta em aberto) | GET | `/estudio/v1/pedidos/{protocolo}/ordens` |
| Ler entrega e auditoria | GET | `/estudio/v1/pedidos/{protocolo}?desde={seq}` |
| Autorizar, recusar, suspender | POST | `/estudio/v1/pedidos/{protocolo}/ordens/{autorizar\|recusar\|suspender}` |
| Ler a publicação | GET | `/pts/v1/maestro/situacao?tarefa={tarefa}` |
| Preparar e registrar a interrupção | POST | `/pts/v1/maestro/retirada/{apresentar\|decisoes}` |

## Regras

1. **HTTP nunca vira exceção.** 403, 409, 423 e 503 voltam em `{ status, corpo }`. Só a falta de resposta rejeita a Promise.
2. **Não reenviar por conta própria.** Sem resposta, a tela oferece repetir e manda o mesmo corpo, com a mesma assinatura.
3. **`assinar` não altera o texto.** Cancelamento ou tempo esgotado rejeita com `name: "NotAllowedError"`.
4. **`passkey`** vem preenchida na interrupção (`{ rp, credencial }`) e **`null` na autorização**, porque `/ordens` não informa a credencial. Nesse caso o D8 a obtém, por exemplo de `GET /pts/v1/custodia/situacao`, como `atividade.html` já faz.
5. **Trocar de pessoa ou projeto:** cada chamada usa a sessão atual. A tela descarta resposta de outra pessoa ou projeto.

## O que falta nos contratos

| Falta | De quem depende |
|---|---|
| `/ordens` não informa até quando a proposta pode ser assinada (24 h, só no SQL); a tela só mostra a validade depois da assinatura | D4 |
| `/ordens` não informa a passkey | D4 ou D8 |
| O parecer do D3 (texto ou link) não chega à tela, só o resultado e a versão | D4 e D8 |
| Nenhum emissor leva as tarefas de D4 a D8 a `aguardando_aprovacao`; sem isso não há decisão final | D1 e Renato |
| Não há rota da tela para parar uma ordem já em andamento; suspender só impede as próximas | D4 |

## Aceite sugerido

Com a porta do D8 no laboratório do D4, repetir T-01 a T-07 e I-01 a I-03 de `testes/coordenacao-estudio/`.
