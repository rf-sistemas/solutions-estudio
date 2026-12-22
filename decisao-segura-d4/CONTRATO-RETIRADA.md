# Contrato complementar D4 → D8: Novo ajuste, Desistir e início da publicação (RETIRADA-MAESTRO/1)

Situação: **proposta de laboratório, não implantada**. Complementa o [CONTRATO-D8.md](CONTRATO-D8.md), que continua valendo **sem nenhuma mudança** para aprovar, rejeitar, pedir ajuste e autorizar. Este documento cobre o que faltava depois da aprovação, na forma que a tela do D7 (`f1644d3`) espera.

Se o D8 não ligar nada disto, tudo o que já funciona continua funcionando; só não aparecem os botões Novo ajuste e Desistir.

## 1. O que cada ação faz

| | Novo ajuste | Desistir |
|---|---|---|
| Quando pode | com a versão aprovada ou autorizada, **antes** do início da publicação | igual |
| Quem | só o Renato, com a passkey | igual |
| Aprovação e autorização | deixam de valer na mesma gravação | igual |
| Tarefa | volta ao executor com o pedido escrito | encerrada (`cancelada`), sem volta |
| Mesma versão | não pode ser aprovada de novo; a próxima entrega pode | nenhuma versão desta tarefa pode |
| Histórico | nada é apagado: aprovação e autorização continuam lá, com `vigente: false` e o motivo | igual |

Antes da aprovação o caminho é o de sempre: `pedir_ajuste` ou `rejeitar`, pelo DECISAO-MAESTRO/1.

## 2. Pedir: `POST /pts/v1/maestro/retirada/apresentar`

Envio: `{ "tarefa": "TSK-...", "tipo": "novo_ajuste" }` ou `"desistir"`. Sessão do Renato, como nas outras rotas.

Resposta 201:

| Campo | O que é |
|---|---|
| `retirada` | selo `RET-` + 32 hexadecimais; vale 10 minutos, um uso, só para quem o recebeu |
| `decisao` | número desta decisão; entra na assinatura |
| `conteudo_texto` | o registro completo em texto (`RETIRADA-CONTEUDO/1`): tipo, tarefa, projeto, demanda, commit, número da aprovação e da autorização atingidas |
| `conteudo` | o mesmo registro, já aberto. `conteudo.efeito` é a frase que explica ao Renato o que vai acontecer; mostre-a |
| `conteudo_sha256` | SHA-256 de `conteudo_texto`; confira antes de assinar |
| `passkey` | `{rp, credencial}`, ou `null` se não há passkey cadastrada |

## 3. Assinar e enviar: `POST /pts/v1/maestro/retirada/decisoes`

```json
{ "formato": "RETIRADA-MAESTRO/1", "tipo": "desistir", "retirada": "RET-...", "aprovacao": 123, "commit": "<40 hex>",
  "conteudo_sha256": "<recebido>", "chave": "<8 a 100 caracteres>", "texto": "opcional ao desistir",
  "passkey_em": "<ISO, até 5 minutos>", "passkey": { "credencial": "", "autenticador": "", "cliente": "", "assinatura": "" } }
```

- `aprovacao` e `commit`: os da versão que a tela está mostrando. O servidor compara com o que apresentou.
- `texto`: obrigatório no novo ajuste (5 a 1500 letras, somado a `valores`); opcional ao desistir. `valores` (objeto): só no novo ajuste.
- `chave`: uma por clique. No reenvio por falha de rede, repita o mesmo corpo: a resposta é 200 com `repetida: true`.
- Qualquer outro campo é recusado (422).

**Texto assinado**, com `userVerification: "required"`, na mesma forma da aprovação:

`{"v":"PTS-DEC-PK/1","decisao":<número>,"resultado":"novo_ajuste|cancelada","motivo":"<texto> [conteudo sha256=<conteudo_sha256>]","em":"<passkey_em>"}`

`desistir` assina a palavra `cancelada`, que é o nome do registro na Central. Se não houver texto, `motivo` começa direto no colchete.

Resposta 201: `{ tipo, decisao, aprovacao, autorizacao, conteudo_sha256, estado }`. Pode trazer `aviso`: o pedido foi registrado, mas o GitHub não respondeu para confirmar que ninguém já tinha juntado aquela versão. Mostre-o.

| Código | Quando | O que a tela faz |
|---|---|---|
| 401, 403 | sem sessão, outra pessoa ou passkey recusada | nada foi gravado; assinar de novo |
| 409 | **"a publicação já começou"**, a aprovação já não vale, o pedido venceu ou foi usado, ou o commit já está no `main` | reler a situação |
| 422 | dado faltando, texto curto ou assinatura com mais de 5 minutos | corrigir e assinar de novo |
| 428 | falta a passkey | assinar |
| 503 | a chave pública do Renato não pôde ser conferida | tentar de novo; nada foi gravado |

## 4. O início da publicação

**O instante exato do início é a gravação do registro de início na Central** (`pts_hml.d4_inicios`), feita com a tarefa travada, em resposta a `POST /pts/v1/maestro/publicacao/iniciar`. Não é o clique de autorizar, nem a junção no GitHub, nem o site no ar.

Desistir, novo ajuste e início disputam a mesma trava. **Quem grava primeiro vence; o outro recebe 409.** Nunca acontecem os dois.

| Momento | Novo ajuste e Desistir |
|---|---|
| aprovada, ou autorizada sem início | permitidos |
| início gravado, incorporada ou publicada | recusados com 409 |
| início interrompido por quem publica (nada foi juntado) | permitidos de novo |

O D8 lê isso em `situacao.publicacao`: `iniciada_em` (data ou `null`) e `pode_voltar` (`true` ou `false`).

### Regras para quem publica (D1, ou o serviço que fizer a junção)

1. **Antes de juntar**, chamar `POST /pts/v1/maestro/publicacao/iniciar` com `{tarefa, chave}`. O servidor relê o GitHub e confere a autorização.
2. **Só juntar depois de receber 201** (ou 200 `repetida`, com a própria chave), e juntar **exatamente** o `commit` da resposta. Qualquer outra resposta, ou falta de resposta, significa não juntar. Sem resposta, repetir com a mesma chave.
3. Depois da junção, chamar `POST /pts/v1/maestro/publicacao` com `{tarefa}` (seção 5).
4. Se a junção **não** aconteceu e não vai acontecer, chamar `POST /pts/v1/maestro/publicacao/interromper` com `{tarefa, inicio, chave, motivo}`. Só vale com a chave do início e com o commit fora do `main`. Nunca interromper com um pedido de junção ainda sem resposta.

A partir do início, entrega ou parecer novo não derruba o que está sendo publicado. Se a publicação for interrompida, o que mudou nesse meio-tempo passa a contar e a aprovação pode cair.

Quem pode chamar: o Renato, ou um serviço com token próprio da Central incluído em `config.d4_publicadores` (lista de emissores; vazia = só o Renato). Esse serviço não alcança nenhuma rota de decisão.

Se alguém juntar sem registrar o início, o fato é registrado com `alerta` e fica marcado (`inicio_registrado: false`).

## 5. No `main` não é o mesmo que no site

| Estado | O que está provado | Prova |
|---|---|---|
| `incorporada` | o commit autorizado está no `main`, com o conteúdo aprovado | leitura do GitHub |
| `publicada` | o endereço público entrega a tela aprovada | leitura do site, comparada pelo SHA-256 |

`POST /pts/v1/maestro/publicacao` faz as duas leituras e avança o que puder. Enquanto o site não mostrar a versão, responde `incorporada` com `aviso`; basta chamar de novo. A tela do D7 já espera `publicada` para dizer "Publicação concluída": com esta mudança, a frase passa a ser verdadeira também para o site. Detalhes em [ESTADOS.md](ESTADOS.md).

## 6. O que muda em `situacao`

Só campos a mais:

- `retiradas[]`: `{id, tipo, decisao, aprovacao, autorizacao, commit, texto, por, em}`, com `tipo` `novo_ajuste` ou `desistir`. É o que o D7 chama de `registros`.
- `inicios[]`: `{inicio, commit, autorizacao, origem, por, em, interrompida_em, motivo}`.
- `publicacao`: ganha `iniciada_em`, `inicio_registrado`, `incorporada_em`, `site {situacao, endereco, visto_em}` e `pode_voltar`.
- `publicacao.estado`: ganha `publicacao_iniciada`, `incorporada` e `cancelada`.

## 7. Como ligar na tela do D7

`cliente/retirada-cliente.mjs` já traz o encaixe para o parâmetro `depois` de `criarFluxo`:

```js
import { ligarDepois } from "./retirada-cliente.mjs";
const depois = ligarDepois({ chamar, tarefa, assinar });          // chamar(metodo, rota, corpo) → { status, corpo }
criarFluxo({ porta, assinar, depois, tarefa, demanda, tela, largura });
```

`chamar` é a comunicação que o D8 já tem; `assinar` é o mesmo da aprovação. Os testes M1 a M4 rodam a tela do D7 em `f1644d3`, sem alterar nenhum arquivo, contra estas rotas.

## 8. Limites

- A garantia vale para quem publica **pela Central**. Uma pessoa com acesso ao GitHub pode juntar sem pedir o início: o sistema aponta, mas não impede. Impedir exige proteção do `main` no GitHub, fora desta entrega.
- Se quem publica iniciar e sumir, a tarefa fica em `publicacao_iniciada` até alguém com a chave interromper ou comprovar. Não há prazo automático, de propósito: soltar sozinho poderia permitir a desistência com a junção em andamento.
- O site é conferido pelo **conteúdo da tela** (HTML e folhas de estilo), não pelo número do commit. É uma leitura no momento da chamada, não uma vigilância.
- Passkey, GitHub e site são fictícios nos testes. Nada rodou no HML.
