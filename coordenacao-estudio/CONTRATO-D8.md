# Integração com o D8: porta da coordenação

Proposta do D7 ao D8, ainda sem aceite. A tela está pronta e **desligada**: sem `window.COORDENACAO_PORTA` ela não desenha nem usa a rede.
Contratos seguidos, no commit **7935869** do D4 (ramo `claude/d4-definitiva-d3`): `coordenacao-d4/CONTRATO-TELA.md` e, para a interrupção, `decisao-segura-d4/CONTRATO-RETIRADA.md` (`tipo: "interromper"`).

| Quem | Faz |
|---|---|
| D8 | um arquivo que cria a porta: sessão, rede e passkey |
| D7 | tudo o que aparece na tela, as regras e a linha no `index.html` |

## O que o D8 entrega

```js
window.COORDENACAO_PORTA = {
  estudio(metodo, caminho, corpo),     // → { status, corpo }  rota do Estúdio, com a sessão da pessoa
  central(metodo, rota, corpo),        // → { status, corpo }  Central; opcional: sem ela não há publicação nem interrupção
  assinar(texto, passkey),             // → { credencial, autenticador, cliente, assinatura }
  abrirDecisao(tarefa),                // opcional: abre a tela de assinatura do Maestro (ramo claude/d7-assinatura-passkey)
  podeDecidir: true,                   // opcional: false esconde tudo o que decide; Suspender continua
};
document.dispatchEvent(new Event("coordenacao:porta"));   // só se a porta chegar depois da tela
```

## Caminhos usados

| Quando | Método | Caminho |
|---|---|---|
| Ler a proposta (a cada 20 s, só conversas com proposta em aberto) | GET | `/estudio/v1/pedidos/{protocolo}/ordens` |
| Ler as entregas | GET | `/estudio/v1/pedidos/{protocolo}?desde={seq}` |
| Autorizar, complementar, recusar, suspender | POST | `/estudio/v1/pedidos/{protocolo}/ordens/{autorizar\|complementar\|recusar\|suspender}` |
| Ler a publicação | GET | `/pts/v1/maestro/situacao?tarefa={tarefa}` |
| Preparar e registrar a interrupção | POST | `/pts/v1/maestro/retirada/{apresentar\|decisoes}` |

## Regras

1. **HTTP nunca vira exceção.** 403, 409, 423 e 503 voltam em `{ status, corpo }`. Só a falta de resposta rejeita a Promise.
2. **Resposta inteira.** `ato`, `atos`, `em_aberto`, `aviso`, `canal_d3`, `reservas` e `parecer` são usados. Sem `ato`, a tela não oferece assinatura.
3. **Não reenviar por conta própria.** Sem resposta, a tela oferece repetir e manda o mesmo corpo, com a mesma assinatura e o mesmo ato.
4. **`assinar` não altera o texto.** O número do ato já está nele. Cancelamento ou tempo esgotado rejeita com `name: "NotAllowedError"`.
5. **`passkey`** vem preenchida na interrupção (`{ rp, credencial }`) e **`null` na autorização e no complemento**, porque `/ordens` não a informa. Nesse caso o D8 a obtém de `GET /pts/v1/custodia/situacao` (`fixada.credencial`), como `atividade.html` já faz.
6. **Trocar de pessoa ou projeto:** cada chamada usa a sessão atual. A tela descarta resposta de outra pessoa ou projeto.

## O que falta nos contratos

| Falta | De quem depende |
|---|---|
| `/ordens` não informa `vence_em`. A tela usa `vence_em` se vier; sem ele, soma 24 h a `criada_em`, e o T-01 compara com o banco | D4 |
| Não há rota da tela para parar uma ordem já em andamento; suspender só impede as próximas | D4 |
| A decisão final das tarefas de D4 a D8 depende de `d4_c8_registro.sql` aplicado | D1 e Renato |

## Aceite

Com a porta do D8 no lugar da porta de teste (`testes/coordenacao-estudio/estudio.mjs`), repetir T-01 a T-12 e I-01 a I-03.
