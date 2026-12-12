# PTS — versão oficial: **PTS 1.2** (compatibilizada em 12/12/2026)

A versão oficial, igual nos dois projetos, é a **PTS 1.2**, entregue pelo Desenvolvedor 2 junto com a IAP v0.1.1 (commit 8479c67):
- `pts-1.2.schema.json`, SHA-256 `9527deb7509531b6b9913e2e2151c840b7dd280cd7fb1bf0588e8e6b3ac8a54a`;
- `exemplo-pts-1.2.json`, que passa no schema com **0 erros**.

O mesmo arquivo está em `rf-sistemas/ia-propria-solutions/contratos/pts/`. Quem muda o schema muda nos dois repositórios, no mesmo dia.

## Versões anteriores (preservadas, sem valor operacional)
| Versão | Onde | Situação |
|---|---|---|
| PTS 1.0 | este repositório, commit 9889868 (`pts-1.0.schema.json`) | histórico |
| PTS 1.1 (rascunho Dev 1 + Dev 3) | commit 186377f | base da 1.2 |
| PTS 1.1 "oficial" do Dev 1 | commit eb60b63 (`pts-1.1.schema.json`) | **substituída pela 1.2**; os itens que não entraram estão abaixo, como proposta 1.3 |
| PTS 1.1 proposta do Dev 2 | retirada pelo próprio Dev 2 (IAP v0.1.1) | histórico |

## Como as divergências foram resolvidas
| Tema | 1.1 oficial do Dev 1 | **1.2 (vale)** | Motivo |
|---|---|---|---|
| Peso | 1–5 linear, igual ao nível | **igual** | — |
| Camadas | `local` era uma camada | `execucao.camada` = propria, externa ou humana (**quem** executou), mais `execucao.processamento` = local, externo, misto ou nenhum (**onde** os modelos rodaram) | A 1.2 separa a camada própria que roda em modelo local da que usa API externa. Já está implementada e testada (61 testes) |
| Vários modelos | `modelos[]` com papel e participação | `execucao.modelos[]` = uma linha por modelo/rota (chamadas, tokens, US$, custo de infraestrutura, tempo, SHA-256 do relatório) | Vem direto do registro de uso do gateway, então é auditável |
| Processamento | bloco com modo, fila e etapas | `execucao.processamento` (rota) | Modo, fila e etapas viram a proposta 1.3, opcional |
| Meta de 25% | peso × participação | **peso das tarefas aprovadas da camada própria**, aberto em: integralmente local + processamento externo + sem modelo (`ia_participacao`) | Conta só tarefas aprovadas, com o mesmo peso linear |
| Auditoria (Dev 3) | `auditor_independente`, `testes.origem`, `testes.suite` | **iguais** | — |

## Regras oficiais (texto — pedido do Desenvolvedor 2)
- **R-PTS-01.** Nenhum agente de IA, de nenhuma camada, recebe a permissão `publicar`. Publicar em produção é decisão humana.
- **R-PTS-02.** O revisor nunca é o agente que executou.
- **R-PTS-03.** Tarefa que altera sistema só passa para `aguardando_aprovacao` com `testes.resultado = aprovado` e pelo menos uma evidência.
- **R-PTS-04.** Com `projeto.dados_sensiveis = true` é proibido processamento externo: a camada externa fica de fora e `execucao.processamento` não pode ser externo nem misto.
- **R-PTS-05.** O histórico de status só acrescenta: os eventos são numerados e nada é apagado nem reescrito.
- **R-PTS-06.** O custo vai em US$ e R$, com a PTAX usada. O processamento local informa o custo de infraestrutura.
- **R-PTS-07.** Todo envelope trocado entre os projetos leva o selo HMAC-SHA256 do emissor. Envelope sem selo válido é recusado.
- **R-PTS-08.** A permissão vale só no escopo e no prazo do envelope.
- **R-PTS-09.** O auditor independente nunca é o executor nem o revisor da tarefa auditada. Ele lê a produção e só escreve no ambiente de testes (`rf-sistemas/solutions-tests`).
- **R-PTS-10.** Todo resultado da auditoria independente entra como evento de teste, com `testes.origem = auditoria_independente`, `testes.suite` (repositório + commit) e pelo menos uma evidência com SHA-256.
- **R-PTS-11.** O peso é inteiro, de 1 a 5, e igual ao nível.

## Proposta 1.3 (opcional e aditiva; não muda nada da 1.2)
Itens da 1.1 do Dev 1 que podem entrar como campos **opcionais**, sem quebrar o código da IAP:
- `execucao.modelos[].papel`: principal, apoio, roteador, revisor ou fallback.
- `etapas[]`: etapas da tarefa ligadas ao modelo que executou cada uma.
- `modo = paralelo_sem_efeito`: tarefas em fase de comparação, que não contam para a meta.

Só entra com a validação conjunta dos Desenvolvedores 1, 2 e 3.
