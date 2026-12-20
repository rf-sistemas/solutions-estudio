# Isolamento dos desenvolvedores (DEV102, D7)

Ramo `claude/d7-isolamento`, separado do ramo da entrega 4 (`claude/d7-registro-agentes`, âncora 2709aca), que fica **intacto para a auditoria do D5**. Este ramo parte de `da249c4` e não altera nada em `registro-agentes/`: só **lê** o registro e reaproveita as regras dele (`registro-core.mjs`). As ferramentas novas estão nesta pasta; os resultados com dados sensíveis estão no pacote privado (abaixo).

**Situação: PREPARAÇÃO.** Não foi criada conta, chave, App, permissão nem despesa. Nada mudou no GitHub, e nenhum repositório de cliente foi lido. O GitHub foi lido só por GET; o HML, só por SELECT.

## Itens pedidos
| # | Pedido | Ferramenta pública (este ramo) | Resultado (pacote privado) |
|---|---|---|---|
| 1 | Inventariar o alcance efetivo das identidades dos sete desenvolvedores | `inventario/inventario.mjs` | `INVENTARIO.md`, `evidencias/inventario.json`, `evidencias/github-leitura.json`, `evidencias/hml-ids.json` |
| 2 | Divergências declarado × comprovado | `inventario/divergencias.mjs` | `DIVERGENCIAS.md`, `evidencias/divergencias.json` |
| 3 | Segregação individual sem contratação | — | `PROPOSTA-SEGREGACAO.md` |
| 4 | Modelos para novos desenvolvedores | `modelos/novo-desenvolvedor.mjs`, `modelos/exemplo-D10-executor/` (o exemplo D8 virou o cadastro real do D8 na entrega 5), `modelos/exemplo-D9-revisor/` | — |
| 5 | Laboratório executor × auditor × revisor | `laboratorio/`, `evidencias/laboratorio.txt` (19/19) | — |
| 6 | Migração gradual e reversível sem interromper D1 e D3 | — | `PLANO-MIGRACAO.md` |

## Por que há um pacote privado
Este repositório é **público**. O inventário, as divergências, a proposta e o plano descrevem repositórios privados (ramos, autores, regras de proteção) e pontos fracos de segurança. Por isso ficam fora daqui, no espaço privado do projeto (`dev102-isolamento/`), entregue ao Renato. Para conferir que o pacote recebido é o mesmo desta entrega:
```
bd762014edacd57c21d040292306a97cbc92438f977610f542d7ddaf8d53c996  ./DIVERGENCIAS.md
30b4fa9568219fd8929e9b663d1b887047fa1dff3f87e162f21440d46ec4f617  ./INVENTARIO.md
16c392d6ac084f71df6195a8dfb59c40ca4af04716863fb535505b6f384e1587  ./PLANO-MIGRACAO.md
c2f949bd48b76eb4110aac9c0e0bdeaeefca00e43dfd894fdba4f94ae9efde24  ./PROPOSTA-SEGREGACAO.md
ef89ec5337e8c05b19d2a19f995952944c2821ff8fa60c287821fd6bf8c12551  ./evidencias/divergencias.json
014b70625a9366873cab45a402ce3ab3e7398d74c7dddba349bbcc53a4fe6ce1  ./evidencias/github-leitura.json
329e2e4e1c108026b2e171663ea4e2e30eba4a9d2f44911c6dc33d56fa95735d  ./evidencias/hml-ids.json
118b9cfc2e3a8f0277371294eca8a8b3c68ee7198556c5bd12951e1c4155aa54  ./evidencias/inventario.json
```
Quem audita (D5) pode também **reproduzir** os resultados com as ferramentas públicas e os próprios clones (comandos abaixo). O teste I-03 roda sobre o inventário privado com `ISO_INVENTARIO=<caminho>`.

## Como rodar (da raiz do `solutions-estudio`)
```
node isolamento-desenvolvedores/inventario/inventario.mjs --clones <dir com os 4 clones> --github <github-leitura.json do pacote> --saida /tmp/inv.json
node isolamento-desenvolvedores/inventario/divergencias.mjs --inventario /tmp/inv.json --registro registro-agentes
node isolamento-desenvolvedores/modelos/novo-desenvolvedor.mjs --dev D9 --papel revisor [--saida <dir>]
node isolamento-desenvolvedores/laboratorio/laboratorio.mjs
node --test isolamento-desenvolvedores/testes/isolamento.test.mjs
node isolamento-desenvolvedores/testes/contraprova.mjs
```

## Laboratório (item 5)
Dois repositórios git descartáveis num diretório temporário: `execucao` e `auditoria`. O gancho do servidor é a "porta" (`laboratorio/porta.mjs`), que decide cada push pela **identidade autenticada**, nunca pelo autor escrito no commit. No laboratório, a identidade chega à porta pela variável `LAB_IDENTIDADE`, no lugar do App ou da conta do GitHub. As identidades são fictícias e estão em `laboratorio/identidades-lab.json`, no formato SEGREGACAO-DEV/1 dos modelos.

Regras: **R1** identidade conhecida e ativa; **R2** papel grava só na classe certa (`ESCRITA_POR_PAPEL` do registro); **R3** só nos ramos da própria identidade; **R4** nenhum ramo de dois desenvolvedores; **R5** sem apagar nem reescrever; **R6** `main` só pela integração, com aprovação de um **revisor** que não empurrou nenhum commit do trecho. A porta mantém um diário do servidor (commit → quem empurrou primeiro). Esse diário substitui a assinatura comum, que não identifica ninguém.

Durante a construção, o cenário L16 (integração com aprovação) falhou e revelou um defeito: o gancho lia o repositório errado, porque herdava as variáveis `GIT_*` do push. Com o defeito, L13 e L14 "passavam" pelo motivo errado. Foi corrigido (`gitOutro`) antes da evidência.

## Testes e contraprova
- `testes/isolamento.test.mjs`: 10 testes (I-01 a I-10), cobrindo os itens 1, 2, 4 e 5. Sem o inventário privado, o I-03 é pulado (9 passam, 1 pulado); com `ISO_INVENTARIO`, 10/10.
- `testes/contraprova.mjs`: 17 mutações (K01 a K17), uma por regra, e um controle sem mutação. Cada mutação precisa derrubar a suíte.
- Números desta entrega em `evidencias/testes.txt` e `evidencias/contraprova.txt`.

## Preservação da entrega 4
`git diff da249c4 -- registro-agentes` é vazio neste ramo (conferido em `evidencias/preservacao.txt`). O registro da entrega 4 é lido, nunca escrito.
