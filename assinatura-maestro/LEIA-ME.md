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
4. **Aguardando publicação**: sem botão. Só vira **Publicação concluída** quando `situacao.publicacao.estado` é `publicada` (D4 @f977c0e, `ESTADOS.md`). A palavra `publicada` em `decisoes[].resultado` continua querendo dizer "autorizada". Enquanto espera, a tela relê a situação a cada 10 segundos.

## Depois de aprovar, antes de a publicação começar (simulado, sem contrato)
**Novo ajuste** e **Desistir**, cada um com assinatura. A aprovação e a autorização deixam de valer, e nada é apagado: o Histórico mostra tudo, com o que caiu marcado. O novo ajuste espera outra versão; a desistência encerra a alteração.
Ficam no parâmetro `depois` de `criarFluxo`, que hoje só a simulação fornece. **Sem ele, os botões não aparecem** (A-11): é assim que o D8 deve ligar até existir contrato. O texto assinado na simulação começa com `SIMULACAO-SEM-CONTRATO` e não é proposta de formato.
O contrato futuro precisa definir: rota e texto assinado de cada pedido; o que marca o **início** da publicação; e a recusa do servidor (409) quando ela já começou, porque a tela sozinha não garante isso.

## Situações
| Situação | Como é reconhecida | Saída |
|---|---|---|
| Vencida | `vence_em` passou (a tela fecha sozinha) ou a assinatura passou de 5 minutos | abrir de novo |
| Cancelada no tablet | a passkey devolve `NotAllowedError`; o tablet não distingue cancelar de tempo esgotado | assinar de novo |
| Cancelada na Central | última decisão com resultado `cancelada` | verificar de novo |
| Recusada | 401, 403, 422, 428, ou 409 sem mudança de versão | assinar ou abrir de novo |
| Invalidada | `vigente: false`, ou 409 e a prévia nova tem outro commit, tela ou parecer | ver a versão nova |
| Publicação já começou | o pedido chega depois do início (simulado) | atualizar |
| Sem resposta | 503 ou falha de rede | repete o mesmo envio, com a mesma chave |

## Para o D8 ligar
`criarFluxo({ porta, assinar, tarefa, demanda, tela, largura })`. `porta` tem `apresentar`, `decidir`, `conferir` e `situacao(tarefa)`. Cada uma devolve `{ status, corpo }` como no contrato; sem resposta, rejeita a Promise. A `porta.publicacao()` da versão `b4ffe31` saiu: a confirmação agora vem dentro de `situacao`. Alguém do lado do servidor precisa chamar `POST /pts/v1/maestro/publicacao` depois da junção; a tela só lê.
`assinar` = `assinarComPasskey` de `assinador-passkey.mjs`.

## Pendências
| Item | Quem |
|---|---|
| A confirmação depende do D4 @f977c0e, ainda em laboratório. "Publicada" ali quer dizer que a versão está no `main`; o site no ar não é conferido | D4 e D8 |
| Contrato do novo ajuste e da desistência depois de aprovar | D4, com decisão do Renato |
| O contrato tem `rejeitar`; a ordem não pediu, então a tela não mostra esse botão | Joana ou Renato |
| O contrato não traz título da alteração nem a lista do que foi pedido; na prévia são fictícios | D4 e D8 |
| A passkey do Renato só funciona em `rf-sistemas.github.io`; a assinatura real só pode ser testada nesse endereço | D8, com autorização |

## Testes
`node --test testes/assinatura-maestro/*.test.mjs`. Com `D4_WT=<cópia em 825bd24 ou f977c0e>`, o A-08 passa os envios pela rota e pela conferência de assinatura verdadeiras do D4; GitHub e banco são fingidos.
Tamanhos conferidos no navegador: 1205×753 e 753×1205 (estimativa do Tab S9 na densidade padrão), 1205×640, 1280×800 e 800×1280. O Renato aprovou a versão `b4ffe31` no Tab S9 físico em 22/12; os ajustes desta versão só foram vistos no navegador.

## Ligada à Central (25/12/2026, ordem do Renato sobre a I-2)
| Arquivo | O que faz |
|---|---|
| `central.html` | a mesma tela, sem simulação, para uso real; `index.html` continua sendo a prévia |
| `central.mjs` | login, endereço da decisão e rotas `/pts/v1/maestro/*` pela `porta-maestro.mjs` do D4 (`8c5430d`, cópia exata) |
| `entrada.js` | nas telas atuais, leva "Aprovar" e "Publicar" para cá quando o banco novo está instalado |

- Endereço: `central.html?tarefa=TSK-…&demanda=DM-…&tela=pasta/arquivo.html&largura=1280`. Tarefa sem tela: `relatorio=pasta/arquivo.json` no lugar de `tela`. Sem esses dados, a página pede três campos.
- **Tarefa sem tela** (`DECISAO-TECNICA/1`): no lugar da comparação aparece o texto montado pela Central, com os avisos. Esta parte é nova e ainda não foi vista pelo Renato.
- Só há botão de assinar com a comparação, ou o relatório, daquela versão desenhada na tela.
- Novo ajuste e Desistir usam o contrato real do D4 (`RETIRADA-MAESTRO/1`). As pendências antigas acima sobre esse contrato estão resolvidas.
- A tela não rejeita: Rejeitar e Cancelar seguem no Painel de Homologação.
- A folha de assinatura mostra a tarefa e a demanda: na primeira decisão a Central não tem com o que comparar a demanda digitada, e a decisão a prende à tarefa (aviso do D8).
- A tela só lê o fim da publicação. Quem faz a junção chama `publicacao/iniciar` antes e `publicacao` depois; sem isso, a tarefa autorizada fica em "Aguardando publicação".
