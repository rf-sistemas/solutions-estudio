# Porta da coordenação (D8)

`estudio-integrado/coordenacao/porta-coordenacao.js` entrega `window.COORDENACAO_PORTA` à tela. Desligada, o objeto não existe.

| Atributo da linha no `index.html` | Efeito |
|---|---|
| `data-ligado="1"` | liga; qualquer outro valor deixa desligada |
| `data-pessoas="renato.couto"` | quem vê os botões de decisão. O servidor confere de novo, pelo login e pela passkey |
| `data-rp="rf-sistemas.github.io"` | domínio em que a passkey foi cadastrada |

| Membro | O que faz |
|---|---|
| `estudio(metodo, caminho, corpo)` | rota do Estúdio (`estudio-joana`), com a sessão atual → `{ status, corpo }` |
| `central(metodo, rota, corpo)` | Central (`pts-hml`) → `{ status, corpo }` |
| `assinar(texto, passkey)` | WebAuthn com desafio SHA-256 do texto, sem alterá-lo, e verificação da pessoa obrigatória |
| `podeDecidir` | `true` só para quem está em `data-pessoas` |

## Rotas permitidas

Qualquer outra é recusada dentro da página, antes da rede.

- `GET /estudio/v1/pedidos/{protocolo}/ordens` e `?desde={seq}`
- `POST /estudio/v1/pedidos/{protocolo}/ordens/{autorizar|complementar|recusar|suspender}`
- `GET /pts/v1/maestro/situacao?tarefa=…` e `POST /pts/v1/maestro/retirada/{apresentar|decisoes}` (publicação e interrupção)
- `GET /pts/v1/custodia/situacao` (qual passkey está fixada)

## Regras

1. Resposta HTTP nunca vira exceção. Só a falta de resposta, ou 20 s de espera, rejeita.
2. A porta não repete nada sozinha. A tela oferece repetir com o mesmo corpo e a mesma assinatura.
3. Assinatura cancelada rejeita com `NotAllowedError`.
4. Nada é guardado no aparelho. A credencial, que é pública, fica 2 minutos na memória da página.
5. `abrirDecisao` não é entregue: a tela de assinatura do Maestro (ramo `claude/d7-assinatura-passkey`) não está no main.
