# Contrato D4 → D8: decisão do Maestro na Central (DECISAO-MAESTRO/1)

Situação: **proposta de laboratório, não implantada**. Responde às correções CA-1, CA-2 e CA-3 do D3 (`9b43b2c`). O D8 liga a tela dele por este contrato; nenhum arquivo do D8 foi alterado.

Regra que vale para tudo: **o que o navegador envia só serve para comparar.** Projeto, ordem, repositório, commit, prévia e parecer são lidos pelo servidor na Central e no GitHub. Sem essa leitura, a decisão é recusada.

## 1. Caminho completo

1. A tela pede a prévia: `POST /pts/v1/maestro/apresentar`.
2. O servidor lê o commit entregue, monta as telas de antes e depois, grava um **selo** e devolve tudo.
3. A tela confere o sha256 das telas recebidas e mostra **essas** telas, não outra cópia.
4. O Renato decide e assina com a passkey. A assinatura cobre o hash do conteúdo inteiro.
5. A tela envia `POST /pts/v1/maestro/decisoes`.
6. O servidor lê o GitHub de novo, compara e grava em uma única transação. Depois de aprovar, relê a ponta do ramo.
7. Aprovar abre uma **segunda** decisão, a de publicação, que passa pelos mesmos passos com outro selo e outra assinatura.

Todas as rotas exigem a sessão do Renato que a pts-hml já usa. Corpo e resposta em JSON; o erro vem em `{"erro": "..."}` e pode ser mostrado como está.

## 2. `POST /pts/v1/maestro/apresentar`

Envio: `{ "tarefa": "TSK-AAAAMMDD-XXXXXX", "demanda": "DM-...", "tela": "app/index.html", "largura": 1280 }`

- `tela`: caminho do `.html` dentro do repositório da entrega. `largura`: inteiro de 320 a 2560 (padrão 1280).
- Não mande commit, repositório nem parecer: o servidor usa os da última entrega e do último parecer.

Resposta 201:

| Campo | O que é |
|---|---|
| `apresentacao` | o selo `APR-` + 32 hexadecimais; vale 10 minutos, um uso, só para quem o recebeu |
| `decisao`, `finalidade` | número da decisão aberta e se é `aprovacao` ou `publicacao` |
| `conteudo` | o registro completo, `DECISAO-CONTEUDO/1` (seção 5) |
| `conteudo_sha256` | hash desse registro; entra na assinatura. Use o valor recebido, não recalcule a partir do JSON |
| `telas.proposta`, `telas.anterior` | os HTML completos, com as folhas de estilo embutidas; `anterior` é `null` se a tela é nova |
| `passkey` | `{rp, credencial}` para pedir a assinatura, ou `null` se não há passkey cadastrada (não será possível decidir) |

## 3. `POST /pts/v1/maestro/decisoes`

```json
{ "formato": "DECISAO-MAESTRO/1", "tipo": "aprovar", "codigo": "DM-...", "commit": "<40 hex>", "sha256": "<sha da tela proposta, calculado no navegador>",
  "apresentacao": "APR-...", "conteudo_sha256": "<recebido>", "chave": "<8 a 100 caracteres>", "texto": "opcional",
  "passkey_em": "<ISO, até 5 minutos>", "passkey": { "credencial": "", "autenticador": "", "cliente": "", "assinatura": "" } }
```

- `tipo`: `aprovar`, `rejeitar`, `pedir_ajuste` ou `autorizar_publicacao`.
- `chave`: uma por clique. No reenvio por falha de rede, repita a mesma chave e o mesmo corpo: a resposta é 200 com `repetida: true`, sem segunda decisão.
- `valores` (objeto): só em `pedir_ajuste`. `texto` com `valores`: de 5 a 1500 letras no ajuste, até 1500 nos demais.
- `proposta`: aceito por compatibilidade com o formato do D7, mas **não é conferido nem gravado**.
- Qualquer outro campo é recusado (422). Não existe campo para "quem decidiu": vem da sessão.

**Assinatura.** O desafio da passkey é o SHA-256 deste texto exato, com `userVerification: "required"`:

`{"v":"PTS-DEC-PK/1","decisao":<número>,"resultado":"aprovada|rejeitada|ajuste|publicada","motivo":"<texto> [conteudo sha256=<conteudo_sha256>]","em":"<passkey_em>"}`

Os quatro campos da passkey vão em base64url. O módulo `cliente/decisao-cliente.mjs` faz a conferência das telas e a montagem; o D8 pode importá-lo e só fornecer a função `assinar(corpo)`.

Resposta 201: `{ decisao, resultado, conteudo_sha256, ... }`. Pode trazer `aviso` quando a releitura depois de gravar não respondeu; mostre-o.

## 4. `POST /pts/v1/maestro/conferir` e `GET /pts/v1/maestro/situacao?tarefa=TSK-...`

- `conferir` recebe `{tarefa}`, relê tudo e devolve `{decisao, vigente, motivo, estado}`. Se a aprovação não vale mais, ela **cai nessa hora**. Chame ao abrir a demanda aprovada e antes de oferecer a publicação.
- `situacao` só lê a Central (não vê o GitHub): lista `decisoes` com projeto, demanda, ordem, repositório, commit, prévia, hashes, parecer, `vigente` e `motivo_invalida`, e os `ajustes` pedidos.

## 5. O que fica gravado na decisão (`DECISAO-CONTEUDO/1`)

`tarefa`, `projeto`, `demanda`, `ordem`, `repositorio`, `ramo`, `commit`, `previa {id, tela, largura, base, sha256, anterior_sha256}`, `parecer {ordem, auditor, resultado, arquivo, sha256}`, `finalidade`, `decisao`, `humano`, `apresentacao`, `emitida_em`, `vence_em`.

O texto é guardado inteiro no evento da decisão, dentro da cadeia encadeada da Central, e o hash dele está na assinatura. `arquivo` do parecer é `dono/repo@commit/caminho`.

## 6. Respostas de recusa

| Código | Quando | O que a tela faz |
|---|---|---|
| 400, 405, 422 | envio malformado, campo a mais, tela com script, assinatura vencida, decisão que não serve para aquela finalidade | mostra o erro; não reenvia igual |
| 401, 403 | sem sessão, outra pessoa, passkey inválida | pede novo acesso ou nova assinatura |
| 404 | tarefa, selo ou aprovação inexistente | recarrega a demanda |
| 409 | código, prévia ou parecer mudou; selo vencido ou usado; ajuste já pedido nesta versão; decisão já tomada | **descarta a prévia** e chama `apresentar` de novo |
| 428 | faltou a passkey | pede a assinatura |
| 503 | GitHub, chave ou Central sem resposta | nada foi decidido; oferece tentar de novo |

A tela só pode mostrar "aprovada" ou "publicação autorizada" depois de um 201 (ou 200 com `repetida: true`). Falta de resposta não é aprovação.

## 7. O que o D8 precisa mudar no lado dele

1. Trocar a leitura que o navegador monta (a do `conferirNoServidor` de `e355cfe`, que o D3 mostrou aceitar leitura forjada) pelas chamadas acima.
2. Mostrar `telas.proposta` e `telas.anterior` recebidas, em `iframe` com `sandbox` e sem script.
3. Parar de cortar a quebra de linha do fim do arquivo ao ler do git: o servidor usa os bytes exatos. Com o corte, o sha256 do D8 fica diferente do da Central. No app fictício, sem a quebra final, os dois resultados são iguais (`82e930e6…`).
4. Pedir uma assinatura nova para publicar. Nunca encadear as duas decisões em um clique.
5. Tratar `autorizar_publicacao` como **autorização registrada**. A Central guarda como `publicada`; a tela e o registro do D7 devem mostrar "autorizada".

## 8. Encaixe com o registro do D7 (`ALTERACAO-MAESTRO/1`, `83f6ccd`)

| D7 | Central |
|---|---|
| código da demanda | `conteudo.demanda` |
| commit e sha256 da proposta | `conteudo.commit`, `conteudo.previa.sha256` |
| versão anterior | `conteudo.previa.base`, `conteudo.previa.anterior_sha256` |
| parecer | `conteudo.parecer` |
| decisão visual | `situacao.decisoes[]` com `motivo: "aprovacao"` |
| autorização, resultado `autorizada` | `situacao.decisoes[]` com `motivo: "publicacao"`, `resultado: "publicada"` |

## 9. Condições na Central para a decisão abrir

- Última conclusão de execução com uma única linha `ENTREGA: repo=... ramo=... commit=...`, em repositório do projeto da tarefa.
- Último parecer posterior a ela, no formato `PARECER: APROVADO ordem=<a própria> commit=<o entregue> parecer=<dono/repo@commit/caminho> sha256=<do arquivo>`, por auditor que não executou.
- Ponta do ramo igual ao commit entregue, e, na aprovação, o commit ainda fora do `main`.

## 10. Limites conhecidos

- Telas com `<script>`, `<iframe>`, `<object>`, `<embed>`, `<base>` ou `@import` são recusadas. As telas atuais do Solutions que têm script **ainda não cabem** nesta decisão.
- Só as folhas de estilo do repositório são embutidas. Imagem ou fonte externa não entra no hash.
- O vínculo entre demanda e tarefa vem da tela na primeira decisão; depois disso a Central o mantém. A ordem assinada não traz o código da demanda. Sugestão ao D1: incluí-lo.
- Commit empurrado ao ramo sem passar pela Central só é percebido em `apresentar`, `decisoes` ou `conferir`; não há aviso espontâneo.
- Autorize a publicação antes de juntar ou apagar o ramo: ramo apagado conta como mudança e derruba a aprovação. A primeira aprovação de um commit que já está no `main` é recusada.
