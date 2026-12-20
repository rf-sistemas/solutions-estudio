# Registro de Agentes do Maestro — REGISTRO-AGENTES/1 (DEV102, etapa 2, D7)

**Situação: PREPARAÇÃO.** Nada aqui é lido pela Central, pelo `mcp-estudio`, pela ponte ou pelo executor. Nenhuma credencial foi criada, nenhuma permissão mudou, nada foi implantado. Ramo exclusivo `claude/d7-registro-agentes`, sem PR e sem merge.

O registro é a fonte única, versionada no git, de quem é cada agente, o que ele alcança, por qual canal recebe ordens, quais limites tem na JANELA/2 e tudo o que aconteceu com ele. Os geradores devolvem os formatos que o Maestro já usa, para a troca ser gradual.

## Arquivos
| Caminho | O que é |
|---|---|
| `escopo.json` | Repositórios do escopo do Estúdio, ramos protegidos e de canal, limites duros. Fora desta lista, o validador recusa (repositório de cliente nunca entra). |
| `agentes/<id>.json` | Um cadastro por agente. Só dado público. |
| `esquema/agente-1.schema.json` | Estrutura do cadastro (JSON Schema 2020-12), para editores e outras linguagens. |
| `registro-core.mjs` | Regras (referência), comparação com a base e geradores. Sem dependências. |
| `registro.mjs` | Linha de comando: `validar`, `gerar`, `comparar`. Só lê arquivos e o git. |
| `testes/` | 40 testes (fluxos e mutações de dado) e a contraprova (20 mutações de código). |
| `evidencias/` | Saídas desta entrega. |

## Requisitos da etapa 2 × como o registro atende
| Requisito | Como |
|---|---|
| Identidade individual | `identidades`: chaves públicas Ed25519 e X25519 e a impressão pela **mesma fórmula da ponte v2** (`sha256(DER assinatura ‖ DER cifra)[0..32]`). Id, apelido, emissor e impressão são únicos no conjunto. Chave privada no arquivo é recusada. |
| Permissões mínimas por repositório | `alcance[]`: leitura e, à parte, os ramos de escrita (`claude/<apelido>-*` ou `entrega/…`) e os de canal. Ramo protegido (`main`, `od*`, `recibos`…), padrão amplo (`**`), ramo `claude/` de outro agente e o `maestro-executor` são recusados. Agente ativo com escrita precisa de prova de alcance. |
| Entrada sem alteração estrutural | Agente novo = um arquivo novo. Nenhum código muda (teste F1: um D8 fictício entra como proposto e depois é ativado só por cadastro). |
| Janela e limites individuais | `limites`: os campos da `central_politica` da JANELA/2, com os limites duros de `pts_hml._central_politica`, mais o prazo de sessão por agente. Proposto, suspenso e revogado ficam bloqueados. |
| Histórico e revogação | `historico[]` só cresce. `validar --base <ref>` recusa histórico reescrito, mudança sem evento, cadastro apagado, identidade encerrada que volta e revogado que volta. Revogar = identidades `revogada`, canal desligado, bloqueio e evento `revogacao` (teste F3). Rotação de chave no teste F2. |
| Compatibilidade com o canal do D3 | O cadastro do D3 só **descreve** o MCANAL/1: modo `mcanal`, tag `canal/v2`, chave `chaves/d3-hml.json`, prazo 45 min e alerta 25 min. O `comparar` confere a chave contra a tag `canal/v2` do `maestro-canal` e o prazo contra `central/prazo-por-agente.sql`: iguais. Nada do canal muda. |
| Migração gradual | Fases M0 a M4 abaixo, cada uma com volta. |

## Migração gradual (cada fase só com autorização do Renato)
| Fase | O que acontece | Volta |
|---|---|---|
| **M0** (esta entrega) | Registro ao lado de tudo, só no ramo do D7. | Apagar o ramo. |
| **M1** | `comparar` roda a cada mudança nas fontes e acusa divergência entre o registro e o que está no ar. Ninguém lê o registro ainda. | Parar de rodar. |
| **M2** | O registro vai ao `main` por PR, com CODEOWNERS do Renato em `registro-agentes/`. Mudança de agente passa a ser PR no registro e, em seguida, a mudança espelhada na fonte antiga. | Reverter o PR. |
| **M3** | Os consumidores passam a usar o que o registro gera, um de cada vez, sempre conferido: `ALCANCE` do roteamento (D1), `central_politica` e `central_prazo_agente` (SQL do HML, aplicado pelo Renato), `delegacoes.joana`. | Voltar o consumidor ao valor antigo, que fica igual até a M4. |
| **M4** | As fontes antigas viram geradas. O canal do D3 só migra para o canal comum (MCANAL/2) depois da auditoria dele. | Fontes antigas continuam no histórico do git. |

## Como rodar (da raiz do `solutions-estudio`)
```
node registro-agentes/registro.mjs validar                     # cadastros e conjunto
node registro-agentes/registro.mjs validar --base origin/main  # e o histórico só cresce
node registro-agentes/registro.mjs gerar politica              # também: prazo | alcance | delegacao
node registro-agentes/registro.mjs comparar --estudio . --canal <clone do maestro-canal> --roteamento <roteamento.ts>
node --test registro-agentes/testes/*.test.mjs
node registro-agentes/testes/contraprova.mjs
```

## Fontes da importação (20/12/2026)
- D1: `ponte/v2/chaves/dev1-rotina.json` (inclui o par revogado em 14/12), `ponte/v2/chaves/dev1-claude.json`, `docs/acionamento/dev1-rotina.md`.
- D2: `custodia/agentes/desenvolvedor-2.json`.
- D3: `rf-sistemas/maestro-canal`, tags `canal/v1` (e2fc32b) e `canal/v2` (fd9d41f), `central/prazo-por-agente.sql`.
- Limites: `supabase/pts_hml_janela2_g1eb1t.sql` (`central_politica`). Delegação: `custodia/chaves-ordens.json`.
- Alcance: `supabase/functions/mcp-estudio-v21/roteamento.ts` no ramo `claude/d1-mcp-janela-roteamento` (8eb7f9b), lido sem alteração.

## Pontos em aberto
- **Canal do D3 marcado `ligado: false`**: o `CANAL_ATIVO` fica no `maestro-executor`, fora do alcance desta sessão. Corrigir com a confirmação do Renato.
- **Datas aproximadas**: o cadastro do D2 (13/12) e do D3 (12/12) só tinham a data, sem hora.
- **D2 sem prova de alcance**: entra com alcance vazio, como no roteamento do D1.
- O `alcance` do D3 inclui o `maestro-canal` (prova: ramo `claude/d3-rotina-202612191518`). O roteamento do D1 não conhece esse repositório; o `comparar` mostra isso como `registro_amplia`, não como divergência.

## Decisões pendentes do Renato (encaminhar pela Joana)
1. Aprovar o formato REGISTRO-AGENTES/1 e o `escopo.json` (repositórios, ramos protegidos e de canal).
2. Autorizar a fase M1 (rodar o `comparar` de forma recorrente, só leitura).
3. Para a M2: levar o registro ao `main` por PR, com CODEOWNERS do Renato em `registro-agentes/`.
4. Confirmar o estado real do canal do D3 (`CANAL_ATIVO`) para acertar `ligado`.
5. Pedir ao D3 a auditoria deste pacote antes da M2.
