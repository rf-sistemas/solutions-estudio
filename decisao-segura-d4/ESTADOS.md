# Os estados: aprovada, autorizada, iniciada, incorporada e publicada

Proposta de laboratório. A entrega `f977c0e` separou aprovar, autorizar e publicar, mas ainda chamava de `publicada` a versão que só estava no `main`. Este complemento separa também **o que está no `main`** do **que está no site**.

| Estado | O que aconteceu | Quem registra | Como se prova |
|---|---|---|---|
| `aprovada` | o Renato aprovou o conteúdo (tela ou relatório técnico) | decisão do Renato | selo, passkey, cadeia |
| `publicacao_autorizada` | o Renato autorizou publicar aquele conteúdo. **Nada foi publicado** | segunda decisão do Renato | outro selo, outra passkey |
| início registrado | quem publica avisou que vai juntar. Daqui em diante não há mais Desistir nem Novo ajuste | quem publica, pela Central | registro permanente em `d4_inicios` |
| `incorporada` | o commit autorizado está no `main`. **Pode ainda não estar no site.** Se outra junção já tiver mudado o conteúdo, isso fica anotado (`conteudo_no_main`) | o servidor, depois de ler o GitHub | `d4_incorporacoes` |
| `publicada` | o endereço público entrega a tela aprovada | o servidor, depois de ler o site | `d4_publicacoes` |

Caminho único: `aguardando_aprovacao → aprovada → publicacao_autorizada → incorporada → publicada`. O início não troca o estado da tarefa; aparece na leitura oficial como `publicacao_iniciada`.

- Entrega, parecer ou commit novo derruba as duas primeiras, até o início da publicação.
- Desistir encerra a tarefa (`cancelada`); Novo ajuste a devolve ao executor. Os dois só antes do início. Ver [CONTRATO-RETIRADA.md](CONTRATO-RETIRADA.md).
- Tarefa técnica, sem tela, termina em `incorporada`: não há página para conferir (`site.situacao: "nao_se_aplica"`).

## Garantias

- **Ninguém declara `incorporada` nem `publicada`.** Decisão, evento de agente, orquestrador, rota antiga e SQL direto são recusados. Só passa com o registro da comprovação correspondente.
- `POST /pts/v1/maestro/publicacao` com `{tarefa}` faz as duas comprovações. **A rota não publica nem faz merge**; só confere. Falta de resposta do GitHub ou do site não muda nada.
- O site é lido no endereço cadastrado em `config.d4_sites` (`{"dono/repositorio": "https://.../"}`). Sem endereço, a tarefa fica em `incorporada` com `site.situacao: "sem_endereco"`; nunca se supõe que está no ar.
- Commit no `main` sem autorização não é regularizado: `conferir` devolve um `alerta` e autorizar depois é recusado. Com autorização, mas sem início registrado, é aceito com `alerta` e fica marcado.
- Registros antigos com `publicada`, que só queriam dizer "autorizada", não são reescritos. Aparecem como `autorizada_antes_da_separacao`.

## Leitura oficial

`pts_hml.d4_publicacao(tarefa)`, também em `situacao.publicacao` e `conferir.publicacao`:
`estado` é `nao_aprovada`, `aprovada`, `publicacao_autorizada`, `publicacao_iniciada`, `incorporada`, `publicada`, `invalidada`, `cancelada` ou `autorizada_antes_da_separacao`, com a data de cada passo (`aprovada_em`, `autorizada_em`, `iniciada_em`, `incorporada_em`, `publicada_em`), a situação do `site`, `pode_voltar`, `conteudo_no_main` e `mudou_depois_do_inicio`. **Toda rotina deve usar este campo**, e não comparar textos por conta própria.

## Quem ainda lê `publicada` e precisa ajustar

Nada disto foi alterado: são arquivos de outros desenvolvedores.

| Onde | Situação | Dono |
|---|---|---|
| `homologacao.html`, `index.html` | o botão "Publicar" envia `publicada` pela rota antiga: passa a ser **recusado** (422). As listas de estado não têm o nome novo | D1/D7 |
| `paineis/previa.html`, `aprovacao-visual/previa-integrada/index.html`, `atividade.html`, `credencial.html` | rótulos e listas sem o nome novo | D1/D7 |
| quem fizer a junção no `main` (hoje, o fluxo do D1) | precisa pedir o início antes e comprovar depois | D1 |
| tela de decisão do Maestro | `resultado: "publicada"` continua chegando na resposta; mostrar pelo campo `estado` | D8 |
| `supabase/pts_hml_joana_v2.sql` (novidades da Joana) | não avisa `publicacao_autorizada` nem `incorporada`; omite, não confunde | D4, próxima versão |
| cópia da IAP e esquema PTS 1.2 | a lista de estados não tem `publicacao_autorizada`, `incorporada` nem as passagens para `erro` | D2 |
| Maestro do D1 (`ciclo.mjs`, `sugestoes.mjs`) | só usam a aprovação; sem mudança | nenhum |

O `publicado` do Motor é a versão de um portal, outro assunto; não foi tocado.

## Limites

- "Está no `main`" quer dizer o **mesmo commit** autorizado, por junção normal ou avanço direto. Junção por *squash*, *rebase* ou *cherry-pick* cria outro commit e não é reconhecida como incorporada; quando o conteúdo é o aprovado, a Central percebe e recusa interromper ou desistir.
- O site é comparado pelo conteúdo da tela (HTML e folhas de estilo), não pelo número do commit. Se o site já mostrava conteúdo idêntico, a confirmação é imediata assim que o `main` for comprovado.
- A leitura do site acontece quando a rota é chamada. Se o site mudar depois, a Central não percebe.
