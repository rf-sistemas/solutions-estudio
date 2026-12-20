# Registro de Agentes do Maestro — REGISTRO-AGENTES/2 (DEV102, etapa 2, D7)

**Situação: PREPARAÇÃO.** Nada aqui é lido pela Central, pelo `mcp-estudio`, pela ponte ou pelo executor. Nenhuma credencial foi criada, nenhuma permissão mudou, nada foi implantado. Ramo exclusivo `claude/d7-registro-agentes`, sem PR e sem merge. Os trabalhos do D1, D2, D3 e D5 são só lidos.

O registro é a fonte única, versionada no git, de quem é cada agente, o que ele alcança, por quais canais recebe ordens, quais limites tem na JANELA/2 e tudo o que aconteceu com ele. Os geradores devolvem os formatos que o Maestro já usa, para a troca ser gradual.

Entregas: 1 = b21cf3c (formato /1). 2 = 3eb8a6b (formato /2, D5, canal direto do D3, estados, M1, isolamento no GitHub). 3 = f17a2cc (correção da T1, presença no HML, D5 revisor, consumo da M1, custos do G1/G3/G4, proposta R-2 do D1). 4 = 78a074d (só escopo) + commit da entrega + commit da âncora: confronto com o parecer do D3 (66a4c42), pendências C-1 a C-8 em `MATRIZ-C1-C8.md`. O formato continua /2: os campos novos são opcionais.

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
| `CORRECAO-T1.md` | Entrega 3, itens 1 e 2: a T1 ocorreu; "sem informação" × "ausente no HML". |
| `PROPOSTA-D1-IDENTIDADES.md` | Entrega 3, item 6: alcance por identidade do D1. Adotado na entrega 4 (só restringindo); o arquivo de proposta saiu. |
| `m1/CONSUMO-M1.md`, `m1/consumo.mjs` | Entrega 3, item 4: consumo mensal da M1 no Actions. |
| `isolamento/` | Rascunhos dos rulesets do G1 e do exemplo do G4 e a verificação `registro-validar.yml` (nada aplicado). |
| `MATRIZ-C1-C8.md` | Entrega 4: matriz C-1 a C-8 e sondas S1 a S11 do D3, com evidência, testes e contraprova. |
| `CORRECOES-HISTORICO.json` | Entrega 4 (C-3): lista fechada da regravação única de 17 datas, conferida por `correcoes --de f17a2cc`. |
| `ANCORA.json` | Entrega 4 (C-3): commit-âncora. Base anterior a ele é recusada; a M1 usa este SHA. |
| `testes/` | 101 testes (`apoio.mjs` tem a passkey **de teste**, nunca a real) e a contraprova (74 mutações + controle sem mutação). |
| `evidencias/` | Saídas desta entrega. |

## Entrega 4: o que mudou
Detalhe e evidências em `MATRIZ-C1-C8.md`. Em resumo:
- **Base e histórico (C-3):** base inexistente é erro; a base precisa ser ancestral do HEAD; a validação percorre a cadeia commit a commit; datas posteriores ao commit são recusadas; as datas futuras das entregas 1 a 3 foram regravadas uma vez, em lista fechada, e a âncora impede repetir.
- **Autorização verificável (C-4):** toda ampliação de poder exige `autorizacao` do tipo `passkey` (WebAuthn conferido contra `custodia/renato-passkey.json`) ou `espelho_hml` (só d3c1 e canal direto, com sha256 da leitura). Texto não autoriza. `escopo.json` só em commit próprio.
- **Isolamento por identidade (C-5):** ramos exclusivos por agente (inclusive `canal_ramos` e `entrega/*`), classe de repositório (auditor × executor), alcance do D1 por identidade, `alcance_irregular` para o alcance real fora da política (D1 no solutions-tests, D3 em `claude/project-thread-*`).
- **Chaves de commit (C-6):** `finalidade` canal/commit; `allowed_signers` só com chaves de commit (hoje vazio).
- **M1 (C-7):** só no `main`, âncora e roteamento por SHA, fontes obrigatórias, HML com idade máxima de 26 h, aviso dos 60 dias.
- **Declarado × observado (C-7):** `observado_hml` e `divergencias[]` por cadastro; os geradores usam só o declarado. Registradas: D-1 (política do D3) e o emissor do D2.
- **G1 (C-8):** sem CODEOWNERS; verificação obrigatória do validador; plano da organização não verificado.

## Entrega 3: o que mudou
**1. Correção: a T1 ocorreu.** A d3c1 foi aplicada no HML em 2026-12-19 23:37:41Z e usada na T2-7 (notas 357 a 360; aceite definitivo do D3 em solutions-tests d4e3e68). A `d3c1` agora está **ativa**, espelhada byte a byte do documento D3-CHAVE/1. O canal `direto-d3c1` está configurado, habilitado (observado) e é o **principal**. O `mcanal-v2` segue como volta. Ver `CORRECAO-T1.md`. Nenhuma chave foi gerada ou trocada.

**2. "Sem informação no registro" × "ausente no HML".**
- A presença no HML (`no_hml` na identidade, `presenca_hml` no agente) tem três valores, cada um com fonte: `presente` e `ausente` (estes dois exigem leitura datada) e `desconhecido`.
- `desconhecido` quer dizer que o registro não tem a informação. `ausente` quer dizer que o HML foi lido e a chave não está lá.
- O comparador ganhou `--hml`, que separa `sem_informacao` de `igual` e `divergente`. A leitura de 20/12 14:15Z está em `evidencias/hml-20261220T1415Z.json`, só com dado público.
- Divergência **D-1**: a política do D3 no HML (`max_janela 2`, `bloqueado false`) difere do registro e do SQL do G1EB1T. Não foi alterada.

**3. D5 revisor independente, inativo.**
- Papel `revisor`, proposto e bloqueado. Sem chave, canal, emissor ou política no HML (lido: **ausente**, não desconhecido).
- `ordens.tipos` vazio; `ordens.previstos` = revisar, informar e parar, nunca executar.
- O alcance observado é o do ramo `claude/d5-validacao-m1` (solutions-tests 204d412): escrita só em `claude/d5-*`, e leitura do `solutions-estudio`.
- Regra nova de **independência**: um revisor ou auditor não divide ramo de escrita com nenhum outro agente no mesmo repositório.
- Nenhuma credencial foi criada.

**4. Consumo da M1.** Ver `m1/CONSUMO-M1.md`: 62 rodadas e 62 minutos por mês, **US$ 0** no repositório público. Se ficar privado, também US$ 0 (3% da franquia do plano Free).

**5. G1, G3 e G4.** Ver `ISOLAMENTO-GITHUB.md` (custos, requisitos e reversão) e os rascunhos em `isolamento/`.

**6. Proposta R-2 do D1.** Ver `PROPOSTA-D1-IDENTIDADES.md`. O campo opcional `identidades` no alcance e no negado, o gerador `gerarAlcancePorIdentidade` e a proposta validada nos testes. O cadastro vigente do D1 não mudou.

## Entrega 2: o que mudou
**1. D5 proposto e inativo.** `agentes/desenvolvedor-5.json`: papel `a_definir`, sem emissor, identidade `pendente`, sem alcance, sem canal, sem tipo de ordem, bloqueado. Não há dado do D5 nos repositórios do Estúdio; os campos ficam para a Joana e o Renato preencherem. Não entra na Central, no roteamento, na delegação nem no `allowed_signers`.

**2. Canal direto Ed25519 do D3 (`d3c1`).** O D3 passa a ter dois canais: `mcanal-v2` (papel `volta`, o canal/v2 congelado) e `direto-d3c1` (papel `alvo`). A identidade `d3c1` segue a D3-CHAVE/1 do desenho do D1 (`solutions-tests`, ramo `claude/d1-canal-direto`, b140e89):
- `autoridade: d3-chave-1`: quem decide se a chave vale é a cadeia de documentos assinada pela passkey do Renato (`pts_hml.d3_chaves`). O registro só **espelha**;
- `formato_impressao: spki-sha256-64`: impressão = sha256 do SPKI DER, 64 hex, igual ao `impressao_sha256` do documento (teste E2-03);
- só Ed25519 (sem cifra), `chave_id` no formato da biblioteca (`[a-z0-9]{2,16}`) e só para o `desenvolvedor-3`/`d3-hml`;
- ~~hoje a `d3c1` está `pendente` (o T1 não aconteceu)~~ **errado; corrigido na entrega 3** (`CORRECAO-T1.md`).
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
| **M2** | O registro vai ao `main` por PR, com verificação obrigatória do validador (sem CODEOWNERS enquanto todos os PRs forem do RFLOGISTICA, C-8). | Reverter o PR. |
| **M3** | Os consumidores usam o que o registro gera, um de cada vez, conferido: `ALCANCE` (D1), `central_politica` e `central_prazo_agente` (SQL do HML, aplicado pelo Renato), `delegacoes.joana`. | Voltar o consumidor ao valor antigo, que fica igual até a M4. |
| **M4** | As fontes antigas viram geradas. O canal do D3 migra conforme o T0 a T4 do canal direto. | Fontes antigas no histórico do git. |

## Como rodar (da raiz do `solutions-estudio`)
```
node registro-agentes/registro.mjs validar                       # desde a âncora (ANCORA.json), commit a commit
node registro-agentes/registro.mjs correcoes --de f17a2cc        # confere a regravação única listada em CORRECOES-HISTORICO.json
node registro-agentes/registro.mjs gerar politica                # também: prazo | alcance | delegacao | acionamento | allowed_signers
node registro-agentes/registro.mjs comparar --estudio . --canal <clone do maestro-canal> --roteamento <roteamento.ts> [--hml registro-agentes/evidencias/hml-20261220T1427Z.json] [--hml-max-idade-h 26]
node registro-agentes/m1/m1.mjs --estudio . --roteamento <roteamento.ts> --hml <leitura> --hml-max-idade-h 26 --fontes-obrigatorias estudio,roteamento,hml [--janela <estado>] [--anterior <relatório>]
node --test registro-agentes/testes/*.test.mjs
node registro-agentes/testes/contraprova.mjs
```

## Fontes lidas
- D1: `ponte/v2/chaves/dev1-rotina.json`, `ponte/v2/chaves/dev1-claude.json`, `docs/acionamento/dev1-rotina.md`, ramo `ponte-agentes`.
- D2: `custodia/agentes/desenvolvedor-2.json`, `protocolo/INTEGRACAO-AGENTES.md`.
- D3: `maestro-canal` tags `canal/v1` (e2fc32b) e `canal/v2` (fd9d41f), `central/prazo-por-agente.sql`; canal direto em `solutions-tests`, ramo `claude/d1-canal-direto` (b140e89): `DESENHO.md`, `lib/d3-chave.mjs`, `rotina/DELTA-ROTINA.md`, parecer do D3.
- Limites: `supabase/pts_hml_janela2_g1eb1t.sql`. Delegação: `custodia/chaves-ordens.json`. Alcance: `mcp-estudio-v21/roteamento.ts` (8eb7f9b).

## Pontos em aberto
- Habilitado `desconhecido`: `mcanal-v2` do D3 (`CANAL_ATIVO` fica no executor) e `webhook-iap` do D2. O `direto-d3c1` passou a observado (entrega 3).
- D5: emissor, chave e canal a definir, só depois da decisão de ativar.
- R-2: proposta pronta (entrega 3), aguardando decisão.
- D-1: política do D3 no HML × registro (divergência registrada).
- D2: emissor `ia-propria` no HML × `d2-hml` no registro (divergência registrada); `webhook-iap` ligado no HML com o D2 suspenso (irregularidade).
- Aceite da T1 do D3 (4932a0d) citado no parecer, mas não alcançável nos clones desta sessão.
- Datas aproximadas do cadastro do D2 (13/12) e do D3 (12/12), que só tinham o dia. As datas futuras foram regravadas uma vez na entrega 4 (`CORRECOES-HISTORICO.json`); depois da âncora, não se regrava mais.

## Decisões pendentes do Renato (encaminhar pela Joana; atualizadas na entrega 4)
1. Aprovar o formato REGISTRO-AGENTES/2 com os campos da entrega 4 (`observado_hml`, `divergencias`, `alcance_irregular`, `finalidade`, `autorizacao`) e o `escopo.json` com classes.
2. D-1: qual política do D3 vale. HML (`max_janela 2`, `bloqueado false`) ou registro/G1EB1T (`max_janela 6`, `bloqueado true`)? Alinhar o outro lado.
3. D2: qual emissor vale (`ia-propria`, em uso no HML, ou `d2-hml`, inativo)? E desligar ou manter o webhook `ia-propria` com o D2 suspenso.
4. D1 no solutions-tests (5 ramos `claude/d1-*`) e D3 em `claude/project-thread-*`: regularizar (conceder) ou encerrar. Hoje estão em `alcance_irregular`.
5. D5 revisor: confirmar o papel e o alcance. Chave, emissor e canal só quando decidir ativar.
6. Ativar a M1 (copiar o workflow para `.github/` por PR e criar `REGISTRO_M1_ATIVO=1`). Exige leitura do HML guardada há menos de 26 h. Custo estimado: US$ 0.
7. Informar o plano da organização (Free ou Team). Ordem recomendada: G2, G1 (com a verificação do validador), G3, G4 depois da prova em repositório descartável.
8. Confirmar o `CANAL_ATIVO` do executor, para o `mcanal-v2` sair de `desconhecido`.
9. Pedir ao D3 (ou ao D5) a auditoria da entrega 4.
