# Registro de Agentes do Maestro — REGISTRO-AGENTES/2 (DEV102, etapa 2, D7)

**Situação: PREPARAÇÃO.** Nada aqui é lido pela Central, pelo `mcp-estudio`, pela ponte ou pelo executor. Nenhuma credencial foi criada, nenhuma permissão mudou, nada foi implantado. Ramo exclusivo `claude/d7-registro-agentes`, sem PR e sem merge. Os trabalhos do D1, D2, D3 e D5 são só lidos.

O registro é a fonte única, versionada no git, de quem é cada agente, o que ele alcança, por quais canais recebe ordens, quais limites tem na JANELA/2 e tudo o que aconteceu com ele. Os geradores devolvem os formatos que o Maestro já usa, para a troca ser gradual.

Entregas: 1 = b21cf3c (formato /1). 2 = este commit (formato /2, D5, canal direto do D3, estados, M1, isolamento no GitHub).

## Arquivos
| Caminho | O que é |
|---|---|
| `escopo.json` | Repositórios do escopo do Estúdio, ramos protegidos e de canal, limites duros. Fora desta lista, o validador recusa (repositório de cliente nunca entra). |
| `agentes/<id>.json` | Um cadastro por agente (D1, D2, D3, D5, D7). Só dado público. |
| `esquema/agente-2.schema.json` | Estrutura do cadastro (JSON Schema 2020-12). |
| `registro-core.mjs` | Regras (referência), comparação com a base, avaliação de acionamento e geradores. Sem dependências. |
| `registro.mjs` | Linha de comando: `validar`, `gerar`, `comparar`. Só lê arquivos e o git. |
| `m1/m1.mjs`, `m1/registro-m1.yml` | Fase M1 (comparação recorrente), **preparada e inerte**. |
| `REVISAO-ALCANCE.md` | Revisão das ampliações de alcance (item 5). |
| `ISOLAMENTO-GITHUB.md` | Plano de isolamento das permissões individuais no GitHub (item 7). |
| `testes/` | 62 testes e a contraprova (35 mutações de código). |
| `evidencias/` | Saídas desta entrega. |

## Entrega 2: o que mudou
**1. D5 proposto e inativo.** `agentes/desenvolvedor-5.json`: papel `a_definir`, sem emissor, identidade `pendente`, sem alcance, sem canal, sem tipo de ordem, bloqueado. Não há dado do D5 nos repositórios do Estúdio; os campos ficam para a Joana e o Renato preencherem. Não entra na Central, no roteamento, na delegação nem no `allowed_signers`.

**2. Canal direto Ed25519 do D3 (`d3c1`).** O D3 passa a ter dois canais: `mcanal-v2` (papel `volta`, o canal/v2 congelado) e `direto-d3c1` (papel `alvo`). A identidade `d3c1` segue a D3-CHAVE/1 do desenho do D1 (`solutions-tests`, ramo `claude/d1-canal-direto`, b140e89):
- `autoridade: d3-chave-1`: quem decide se a chave vale é a cadeia de documentos assinada pela passkey do Renato (`pts_hml.d3_chaves`). O registro só **espelha**;
- `formato_impressao: spki-sha256-64`: impressão = sha256 do SPKI DER, 64 hex, igual ao `impressao_sha256` do documento (teste E2-03);
- só Ed25519 (sem cifra), `chave_id` no formato da biblioteca (`[a-z0-9]{2,16}`) e só para o `desenvolvedor-3`/`d3-hml`;
- hoje a `d3c1` está `pendente` (o T1 não aconteceu), então o canal direto fica `configurado: false`.
A chave `d3c1` nunca vira chave de commit (E2-22). O canal/v2 continua descrito como antes.

**3. Configurado × habilitado × janela aberta.**
| Conceito | Onde vive | Quem muda |
|---|---|---|
| **Configurado** | Registro (`canais[].configurado`): a declaração do canal está completa para o modo (repositório, tag, chave, identidade não pendente). | PR no registro |
| **Habilitado** | Registro (`canais[].habilitado`), como **estado observado**: o interruptor real (`CANAL_ATIVO`, `d3_direto.ativo`, campo `ativa` da ponte) com fonte e data. | O interruptor é do Renato; o registro só anota o que foi visto |
| **Janela aberta** | Central (JANELA/2). **Não é campo do registro** (recusado como campo desconhecido). A M1 recebe a janela observada como entrada. | Renato, com a passkey |
`avaliarAcionamento` combina os quatro (configurado, habilitado, janela, agente ativo e desbloqueado) por canal.

**4. Estado desconhecido explícito.** Todo estado observado é `{valor, fonte, conferido_em}`, com `valor` em `true`, `false` ou `"desconhecido"`. `true` e `false` só com observação datada. O que não foi observado diretamente é `desconhecido`, com a fonte dizendo por quê. A combinação usa três valores: falso vence, depois desconhecido, depois verdadeiro. **Desconhecido nunca aciona**, a mesma regra da JANELA/2 ("não verificável = não aciona"). Revogar exige canal **comprovadamente** desligado.

**5. Revisão de alcance.** Ver `REVISAO-ALCANCE.md`. O `maestro-canal` do D3 passou a `uso: canal` e saiu do `ALCANCE`; o comparador dá `igual` nas três linhas do roteamento.

**6. M1 preparada, não ativada.** `m1/m1.mjs` faz numa rodada: validar com `--base`, comparar, avaliar acionamento, listar os desconhecidos e, com `--anterior`, as novidades (divergência nova ou resolvida, acionamento que mudou, desconhecido novo ou resolvido, registro que passou a falhar). Códigos de saída: 0 ok, 1 divergência ou registro inválido, 2 fonte indisponível (com `--exigir-fontes`). O `registro-m1.yml` fica **fora de `.github/`** (o GitHub não o executa), só lê, sem segredo, ações presas por SHA e só roda com `REGISTRO_M1_ATIVO=1`. Testes E2-18 a E2-21.

**7. Isolamento no GitHub.** Ver `ISOLAMENTO-GITHUB.md`: camadas G0 a G4, com o que cada uma muda, custo e o que fecha.

## Migração gradual (cada fase só com autorização do Renato)
| Fase | O que acontece | Volta |
|---|---|---|
| **M0** (agora) | Registro ao lado de tudo, só no ramo do D7. | Apagar o ramo. |
| **M1** | A comparação roda duas vezes por dia, só lendo, e acusa divergência e desconhecidos. | Apagar `REGISTRO_M1_ATIVO`. |
| **M2** | O registro vai ao `main` por PR, com CODEOWNERS do Renato em `registro-agentes/`. | Reverter o PR. |
| **M3** | Os consumidores usam o que o registro gera, um de cada vez, conferido: `ALCANCE` (D1), `central_politica` e `central_prazo_agente` (SQL do HML, aplicado pelo Renato), `delegacoes.joana`. | Voltar o consumidor ao valor antigo, que fica igual até a M4. |
| **M4** | As fontes antigas viram geradas. O canal do D3 migra conforme o T0 a T4 do canal direto. | Fontes antigas no histórico do git. |

## Como rodar (da raiz do `solutions-estudio`)
```
node registro-agentes/registro.mjs validar --base b21cf3c       # cadastros, conjunto e histórico só crescendo desde a entrega 1
node registro-agentes/registro.mjs gerar politica                # também: prazo | alcance | delegacao | acionamento | allowed_signers
node registro-agentes/registro.mjs comparar --estudio . --canal <clone do maestro-canal> --roteamento <roteamento.ts>
node registro-agentes/m1/m1.mjs --estudio . --roteamento <roteamento.ts> [--janela <estado>] [--anterior <relatório>]
node --test registro-agentes/testes/*.test.mjs
node registro-agentes/testes/contraprova.mjs
```

## Fontes lidas
- D1: `ponte/v2/chaves/dev1-rotina.json`, `ponte/v2/chaves/dev1-claude.json`, `docs/acionamento/dev1-rotina.md`, ramo `ponte-agentes`.
- D2: `custodia/agentes/desenvolvedor-2.json`, `protocolo/INTEGRACAO-AGENTES.md`.
- D3: `maestro-canal` tags `canal/v1` (e2fc32b) e `canal/v2` (fd9d41f), `central/prazo-por-agente.sql`; canal direto em `solutions-tests`, ramo `claude/d1-canal-direto` (b140e89): `DESENHO.md`, `lib/d3-chave.mjs`, `rotina/DELTA-ROTINA.md`, parecer do D3.
- Limites: `supabase/pts_hml_janela2_g1eb1t.sql`. Delegação: `custodia/chaves-ordens.json`. Alcance: `mcp-estudio-v21/roteamento.ts` (8eb7f9b).

## Pontos em aberto
- Habilitado `desconhecido`: `mcanal-v2` e `direto-d3c1` do D3 e `webhook-iap` do D2 (o interruptor não é visível desta sessão).
- D5: papel, emissor, alcance e canal a definir.
- R-2: separar a permissão da rotina do D1 (só `entrega/ord-*`) da sessão interativa (`claude/d1-*`).
- Datas aproximadas do cadastro do D2 (13/12) e do D3 (12/12), que só tinham o dia. O evento de importação foi gravado às 14:00Z, depois da prova do D7 (13:53Z); fica assim porque o histórico não se reescreve.

## Decisões pendentes do Renato (encaminhar pela Joana)
1. Aprovar o formato REGISTRO-AGENTES/2 e o `escopo.json`.
2. Dados do D5: papel, emissor e repositórios. Até lá, fica proposto e inativo.
3. Ativar a M1 (copiar o workflow para `.github/` por PR e criar `REGISTRO_M1_ATIVO=1`). Custo: minutos de Actions de repositório público.
4. Confirmar os interruptores: `CANAL_ATIVO` do executor e `d3_direto` no HML, para trocar `desconhecido` por observação datada.
5. Escolher as camadas do isolamento no GitHub (recomendado: G1, depois G3, depois G4).
6. R-2: separar a permissão por identidade no D1.
7. Pedir ao D3 a auditoria das entregas 1 e 2.
