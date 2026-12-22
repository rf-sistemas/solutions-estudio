# Os três estados: aprovada, publicação autorizada, publicada

Proposta de laboratório (item 1 da ordem de 22/12). Até aqui a Central gravava `publicada` quando o Renato apenas **autorizava** publicar. Agora são três fatos separados.

| Estado | O que aconteceu | Quem registra | Como se prova |
|---|---|---|---|
| `aprovada` | o Renato aprovou o conteúdo (tela ou relatório técnico) | decisão do Renato | selo, passkey, cadeia |
| `publicacao_autorizada` | o Renato autorizou publicar aquele conteúdo. **Nada foi publicado** | segunda decisão do Renato | outro selo, outra passkey |
| `publicada` | o commit autorizado está no `main`, com o conteúdo aprovado | o servidor, depois de ler o GitHub | registro permanente em `d4_publicacoes` |

Caminho único: `aguardando_aprovacao → aprovada → publicacao_autorizada → publicada`. Entrega nova, parecer novo ou commit novo no ramo derruba as duas primeiras. `publicada` é final.

## Garantias

- **Ninguém declara `publicada`.** Decisão, evento de agente, orquestrador, rota antiga e SQL direto são recusados. Só passa com o registro da comprovação.
- `POST /pts/v1/maestro/publicacao` com `{tarefa}` faz a comprovação. **A rota não publica nem faz merge**; só confere. Falta de resposta do GitHub não muda nada.
- Commit no `main` sem autorização não é regularizado: `conferir` devolve um `alerta` e autorizar depois é recusado.
- Registros antigos com `publicada`, que só queriam dizer "autorizada", não são reescritos. Aparecem como `autorizada_antes_da_separacao`.

## Leitura oficial

`pts_hml.d4_publicacao(tarefa)`, também em `situacao.publicacao` e `conferir.publicacao`:
`estado` é `nao_aprovada`, `aprovada`, `publicacao_autorizada`, `publicada`, `invalidada` ou `autorizada_antes_da_separacao`, com as datas de cada passo. **Toda rotina deve usar este campo**, e não comparar textos por conta própria.

## Quem ainda lê `publicada` e precisa ajustar

Nada disto foi alterado: são arquivos de outros desenvolvedores.

| Onde | Situação | Dono |
|---|---|---|
| `homologacao.html`, `index.html` | o botão "Publicar" envia `publicada` pela rota antiga: passa a ser **recusado** (422). As listas de estado não têm o nome novo | D1/D7 |
| `paineis/previa.html`, `aprovacao-visual/previa-integrada/index.html`, `atividade.html`, `credencial.html` | rótulos e listas sem o nome novo | D1/D7 |
| tela de decisão do Maestro | `resultado: "publicada"` continua chegando na resposta; mostrar pelo campo `estado` | D8 |
| `supabase/pts_hml_joana_v2.sql` (novidades da Joana) | não avisa `publicacao_autorizada`; omite, não confunde | D4, próxima versão |
| cópia da IAP e esquema PTS 1.2 | a lista de estados não tem `publicacao_autorizada` nem as passagens para `erro` | D2 |
| Maestro do D1 (`ciclo.mjs`, `sugestoes.mjs`) | só usam a aprovação; sem mudança | nenhum |

O `publicado` do Motor é a versão de um portal, outro assunto; não foi tocado.

## Limites

- "Está no `main`" quer dizer o **mesmo commit** autorizado, por junção normal ou avanço direto. Junção por *squash*, *rebase* ou *cherry-pick* cria outro commit e não é reconhecida.
- Está no `main` não é o mesmo que "está no ar": a Central não confere o site publicado.
- Confirme logo depois da junção. Se entrar entrega nova na tarefa antes disso, a autorização cai e fica o `alerta`.
