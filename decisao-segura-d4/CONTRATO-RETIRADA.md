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

Se a tarefa estiver travada por limite de custo ou de tentativas, o Novo ajuste é registrado e o texto do Renato segue com o item de trabalho quando a tarefa for liberada (`dados.ajuste_pedido`), até sair a versão nova.

Antes da aprovação o caminho é o de sempre: `pedir_ajuste` ou `rejeitar`, pelo DECISAO-MAESTRO/1.

## 2. Pedir: `POST /pts/v1/maestro/retirada/apresentar`

Envio: `{ "tarefa": "TSK-...", "tipo": "novo_ajuste" }` ou `"desistir"`. O terceiro tipo, `"interromper"`, está na seção 4. Sessão do Renato, como nas outras rotas.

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

`{"v":"PTS-DEC-PK/1","decisao":<número>,"resultado":"novo_ajuste|cancelada|publicacao_interrompida","motivo":"<texto> [conteudo sha256=<conteudo_sha256>]","em":"<passkey_em>"}`

`desistir` assina a palavra `cancelada`, que é o nome do registro na Central. Se não houver texto, `motivo` começa direto no colchete.

Resposta 201: `{ tipo, decisao, aprovacao, autorizacao, conteudo_sha256, estado }`. Pode trazer `aviso`: o pedido foi registrado, mas o GitHub não respondeu para confirmar que ninguém já tinha juntado aquela versão. Mostre-o. O que o servidor leu, e o aviso, ficam gravados em `situacao.retiradas[].leitura`.

| Código | Quando | O que a tela faz |
|---|---|---|
| 401, 403 | sem sessão, outra pessoa ou passkey recusada | nada foi gravado; assinar de novo |
| 409 | **"a publicação já começou"**, a aprovação já não vale, o pedido venceu ou foi usado, ou a versão já está no `main` (o commit, ou o mesmo conteúdo por *squash*) | reler a situação |
| 422 | dado faltando, texto curto ou assinatura com mais de 5 minutos | corrigir e assinar de novo |
| 428 | falta a passkey | assinar |
| 503 | a chave pública do Renato não pôde ser conferida; ao interromper, o GitHub não respondeu | tentar de novo; nada foi gravado |

## 4. O início da publicação

**O instante exato do início é a gravação do registro de início na Central** (`pts_hml.d4_inicios`), feita com a tarefa travada, em resposta a `POST /pts/v1/maestro/publicacao/iniciar`. Não é o clique de autorizar, nem a junção no GitHub, nem o site no ar.

Desistir, novo ajuste e início disputam a mesma trava. **Quem grava primeiro vence; o outro recebe 409.** Nunca acontecem os dois.

| Momento | Novo ajuste e Desistir |
|---|---|
| aprovada, ou autorizada sem início | permitidos |
| início gravado, incorporada ou publicada | recusados com 409 |
| início interrompido por quem publica (nada foi juntado) | permitidos de novo |

Se uma versão retirada aparecer no `main`, `POST /pts/v1/maestro/conferir` devolve `alerta`, mesmo com a tarefa encerrada ou devolvida. Convém chamá-la ao abrir a tela.

O D8 lê isso em `situacao.publicacao`: `iniciada_em` (data ou `null`) e `pode_voltar` (`true` ou `false`).

### Regras para quem publica (D1, ou o serviço que fizer a junção)

1. Gerar a `chave` e **guardá-la em lugar durável antes** de pedir o início.
2. **Antes de juntar**, chamar `POST /pts/v1/maestro/publicacao/iniciar` com `{tarefa, chave}`. O servidor relê o GitHub e confere a autorização. O início é recusado (409) se a tarefa estiver travada ou se o `main` já mudou a tela aprovada (ou, na técnica, um arquivo do relatório): a junção daria algo que o Renato não viu. O caminho é uma versão nova, por Novo ajuste.
3. **Só juntar depois de receber 201** (ou 200 `repetida`, com a própria chave), e juntar **exatamente** o `commit` da resposta. Qualquer outra resposta, ou falta de resposta, significa não juntar. Sem resposta, repetir com a mesma chave.
4. Se o `main` andou desde `main_antes`, ou se passou algum tempo, **repetir o pedido com a mesma chave antes de juntar**. Resposta com `alerta` (o `main` mudou, parecer novo, entrega nova, tarefa travada) quer dizer não juntar e interromper.
5. Juntar por junção normal. *Squash* e *rebase* criam outro commit e não são reconhecidos: devem ficar desligados no repositório. Se acontecer, juntar em seguida o commit autorizado resolve.
6. Depois da junção, chamar `POST /pts/v1/maestro/publicacao` com `{tarefa}` (seção 5).
7. Se a junção **não** aconteceu e não vai acontecer, chamar `POST /pts/v1/maestro/publicacao/interromper` com `{tarefa, inicio, chave, motivo}`. Só vale com a chave do início e com o commit fora do `main`. Nunca interromper com um pedido de junção ainda sem resposta.

A partir do início, entrega ou parecer novo não derruba o que está sendo publicado. Se a publicação for interrompida, o que mudou nesse meio-tempo passa a contar e a aprovação pode cair.

### Quando quem publica parou e a chave se perdeu

O Renato interrompe com a assinatura dele, pelas mesmas rotas das seções 2 e 3, com `tipo: "interromper"`:

- o texto é obrigatório (5 a 1500 letras) e `conteudo.efeito` traz a confirmação que ele assina: quem publica parou e não há junção em andamento;
- o GitHub precisa responder e mostrar que a versão **não** está no `main`; sem resposta, 503 e nada muda;
- vale só para o início que ele viu. A aprovação e a autorização continuam, se nada mudou, e Desistir e Novo ajuste voltam a ser permitidos;
- a chave antiga não serve mais. O registro fica em `situacao.inicios[]` (`interrompida_por`, `decisao`), não em `retiradas[]`.

A tela do D7 ainda não tem esse botão. A recusa 403 de `interromper` traz `iniciada_por`, para mostrar de quem é a publicação parada.

### Quem pode chamar

O Renato, ou um serviço com token próprio da Central incluído em `config.d4_publicadores` (lista de emissores; vazia = só o Renato), e **somente nas tarefas dos projetos cadastrados para esse serviço** (`emissores.projetos`). Esse serviço não alcança nenhuma rota de decisão.

Se alguém juntar sem registrar o início, o fato é registrado com `alerta` e fica marcado (`inicio_registrado: false`).

## 5. No `main` não é o mesmo que no site

| Estado | O que está provado | Prova |
|---|---|---|
| `incorporada` | o commit autorizado está no `main`. `publicacao.conteudo_no_main` diz se o `main` ainda tinha o conteúdo aprovado: `aprovado`, `diferente` ou `nao_conferido` | leitura do GitHub |
| `publicada` | o endereço público entrega a tela aprovada | leitura do site, comparada pelo SHA-256 |

`POST /pts/v1/maestro/publicacao` faz as duas leituras e avança o que puder. Enquanto o site não mostrar a versão, responde `incorporada` com `aviso`; basta chamar de novo. Se outra junção mudou a mesma tela, o fato é registrado assim mesmo, com `alerta`, e `publicada` só aparece se o site mostrar a tela aprovada. A tela do D7 já espera `publicada` para dizer "Publicação concluída": com esta mudança, a frase passa a ser verdadeira também para o site. Detalhes em [ESTADOS.md](ESTADOS.md).

## 6. O que muda em `situacao`

Só campos a mais:

- `retiradas[]`: `{id, tipo, decisao, aprovacao, autorizacao, commit, texto, por, em, leitura}`, com `tipo` `novo_ajuste` ou `desistir`. É o que o D7 chama de `registros`.
- `inicios[]`: `{inicio, commit, autorizacao, origem, por, em, interrompida_em, interrompida_por, decisao, motivo}`.
- `publicacao`: ganha `iniciada_em`, `inicio_registrado`, `incorporada_em`, `site {situacao, endereco, visto_em}`, `pode_voltar`, `conteudo_no_main` e `mudou_depois_do_inicio` (texto ou `null`).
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
- Se quem publica iniciar e sumir, a tarefa espera em `publicacao_iniciada` até alguém interromper com a chave, ou o Renato interromper com a assinatura. Não há prazo automático, de propósito: soltar sozinho poderia permitir a desistência com a junção em andamento.
- Depois do início, parecer ou entrega nova **não param** a publicação; só avisam quem repetir o pedido. É uma escolha que cabe ao Renato confirmar.
- `conteudo_no_main` é a leitura da hora da comprovação; não é refeita depois.
- Em tarefa técnica, se o `main` andou 300 arquivos ou mais, o GitHub não entrega a lista inteira: o início é recusado e o *squash* não pode ser detectado.
- O site é conferido pelo **conteúdo da tela** (HTML e folhas de estilo), não pelo número do commit. É uma leitura no momento da chamada, não uma vigilância.
- Passkey, GitHub e site são fictícios nos testes. Nada rodou no HML.
