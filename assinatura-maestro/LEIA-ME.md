# Assinatura do Maestro por passkey · Galaxy Tab S9 (D7, Demanda 20)

Tela em que o Renato solicita ajuste, aprova, autoriza a publicação e vê quando ela terminou.
**Prévia com assinatura simulada e dados fictícios.** Contrato: `DECISAO-MAESTRO/1` do D4 @825bd24. A comunicação com o servidor é do D8.
Ramo `claude/d7-assinatura-passkey`, sobre `83f6ccd`. Só arquivos novos, em `assinatura-maestro/` e `testes/assinatura-maestro/`.

| Arquivo | O que faz |
|---|---|
| `fluxo.mjs` | etapas e situações, sem tela e sem rede |
| `assinatura-tela.mjs`, `assinatura.css`, `index.html` | tela e folha de assinatura |
| `simulacao.mjs` | Central e passkey fingidas, só na memória |
| `assinador-passkey.mjs` | passkey verdadeira; **a prévia não carrega** |
| `contrato-d4/decisao-cliente.mjs` | cópia exata do módulo do D4 (A-00 confere o SHA-256) |

A comparação reaproveita `../alteracoes-maestro/`, sem alterar nada lá.

## Etapas
1. **Solicitar ajuste** ou 2. **Aprovar alteração**: mesma prévia, uma assinatura.
3. **Autorizar publicação**: outra prévia, outra assinatura. Nunca encadeada com a aprovação.
4. **Publicação concluída**: sem botão. Só fecha quando a versão no ar é a mesma que foi autorizada. O `publicada` da Central aparece como "autorizada".

## Situações
| Situação | Como é reconhecida | Saída |
|---|---|---|
| Vencida | `vence_em` passou (a tela fecha sozinha) ou a assinatura passou de 5 minutos | abrir de novo |
| Cancelada no tablet | a passkey devolve `NotAllowedError`; o tablet não distingue cancelar de tempo esgotado | assinar de novo |
| Cancelada na Central | última decisão com resultado `cancelada` | verificar de novo |
| Recusada | 401, 403, 422, 428, ou 409 sem mudança de versão | assinar ou abrir de novo |
| Invalidada | `vigente: false`, ou 409 e a prévia nova tem outro commit, tela ou parecer | ver a versão nova |
| Sem resposta | 503 ou falha de rede | repete o mesmo envio, com a mesma chave |

## Para o D8 ligar
`criarFluxo({ porta, assinar, tarefa, demanda, tela, largura })`. `porta` tem `apresentar`, `decidir`, `conferir`, `situacao(tarefa)` e, opcional, `publicacao()`. Cada uma devolve `{ status, corpo }` como no contrato; sem resposta, rejeita a Promise. `publicacao()` devolve `null` ou `{ commit, em }`.
`assinar` = `assinarComPasskey` de `assinador-passkey.mjs`.

## Pendências
| Item | Quem |
|---|---|
| O contrato não informa a **publicação efetiva**. Sem `publicacao()`, a etapa 4 não fecha | D4 e D8 |
| Depois de aprovar, o contrato não aceita ajuste nem desistência por esta rota | D4, com decisão do Renato |
| O contrato tem `rejeitar`; a ordem não pediu, então a tela não mostra esse botão | Joana ou Renato |
| O contrato não traz título da alteração nem a lista do que foi pedido; na prévia são fictícios | D4 e D8 |
| A passkey do Renato só funciona em `rf-sistemas.github.io`; a assinatura real só pode ser testada nesse endereço | D8, com autorização |

## Testes
`node --test testes/assinatura-maestro/*.test.mjs`. Com `D4_WT=<cópia em 825bd24>`, o A-08 passa os envios pela rota e pela conferência de assinatura verdadeiras do D4; GitHub e banco são fingidos.
Tamanhos conferidos no navegador: 1205×753 e 753×1205 (estimativa do Tab S9 na densidade padrão), 1205×640, 1280×800 e 800×1280. Não houve teste em tablet físico.
