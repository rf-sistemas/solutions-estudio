# Correção: a T1 ocorreu e a d3c1 está em uso (DEV102 etapa 2, entrega 3, itens 1 e 2)

## O erro
A entrega 2 (3eb8a6b) dizia que a T1 não tinha ocorrido. Por isso deixou a identidade `d3c1` como **pendente** e o canal direto como **alvo não configurado**. Também dizia que o HML "não é observável desta sessão".

As duas afirmações estavam erradas:
- A T1 ocorreu e o canal direto já foi usado na T2-7.
- O HML é observável por leitura (SELECT pelo conector Supabase).

A causa foi tomar o DESENHO de 20/12 10:11 (b140e89) como o estado do HML, sem ler o HML.

## O que o HML mostra (leitura SELECT, 2026-12-20 14:15Z, `evidencias/hml-20261220T1415Z.json`)
| Fato | Fonte |
|---|---|
| Documento D3-CHAVE/1 seq 1, ação `registrar`, `chave_id` d3c1. Impressão `d72afff1…7fc6`, hash `ff703661…`, emitido 2026-12-19 22:58:33Z, **aplicado 2026-12-19 23:37:41Z (T1)** | `pts_hml.d3_documentos` |
| `d3_direto = {ativo: true, so_ed25519: false}` (T2-6) | `pts_hml.config` |
| 5 registros assinados com d3c1, encadeados, cabeça `5:642a5fe3…` | `pts_hml.d3_registros` |
| Nota 357 (Joana): T2-6 conferido; a T2-7 é a ordem ORD-20261220-Y2YZ1Q3U | `pts_hml.eventos` |
| Nota 358 (D3): ordem atendida pela rotina v3, chave d3c1, fases pelo canal direto Ed25519 | idem |
| Nota 359 (Joana): conferência aprovada, 5 resultados 201 com d3c1 | idem |
| Nota 360 (Joana): encerramento, `d3_direto.ativo=true`, sem avançar a T3 | idem |
| Parecer do D3: **aceite definitivo da T2-7**, 5/5 assinaturas conferidas só com `node:crypto` | solutions-tests `d4e3e68` (`PARECER-D3-T2-7-ACEITE.md`) |

O registro agora confere a pública byte a byte: o SPKI do registro é igual a `publica_spki_b64url` do documento, e sha256(SPKI) dá `d72afff1…`. Ver o teste E3-01.

## O que mudou no registro (só `desenvolvedor-3.json`, evento 8 `canal`)
- `d3c1`: de **pendente** passou a **ativa**, com a pública, a impressão, `criada_em` (emissão do documento) e `no_hml: presente` (leitura datada).
- Canal `direto-d3c1`: `configurado: true`, `habilitado: true` (observado em `d3_direto.ativo`) e papel **principal**.
- `mcanal-v2` segue como **volta**. A T3 (`so_ed25519`) não aconteceu e não é tocada.
- Nenhuma chave foi gerada ou trocada. Nenhuma permissão ou rotina foi alterada.

## Item 2: "sem informação no registro" é diferente de "chave ausente no HML"
Até a entrega 2, o registro só sabia dizer `desconhecido`. Isso misturava dois casos:

| Situação | Como fica no registro | O que significa | Ação |
|---|---|---|---|
| Ninguém leu o HML | `no_hml: {valor: "desconhecido", fonte: <por quê>, conferido_em: null}` | o **registro** não tem a informação | ler o HML |
| O HML foi lido e a chave não está lá | `no_hml: {valor: "ausente", fonte, conferido_em: <data>}` | a chave **não existe** no HML | aplicar o documento (T1) ou confirmar que não existe |
| O HML foi lido e a chave está lá | `no_hml: {valor: "presente", fonte, conferido_em: <data>}` | espelho conferido | — |

Regras (validador):
- Uma identidade `d3-chave-1` **precisa** declarar `no_hml`.
- Ativa só vale com `presente`. Com `ausente` ou `desconhecido`, é recusada, cada caso com a sua mensagem.
- Pendente com `presente` é recusada: é o **registro desatualizado**, exatamente o erro desta correção.
- Chave encerrada com `ausente` é recusada, porque a cadeia D3-CHAVE/1 só cresce.

Regras de acionamento (`avaliarAcionamento`):
- Chave `ausente` no HML dá **false**, com o motivo "chave ausente no HML".
- Sem informação dá **desconhecido**, que não aciona.

O mesmo vale por agente, em `presenca_hml` (emissor, agente e política na Central). O D5 e o D7 estão com **ausente lido**, não com "desconhecido".

O comparador ganhou a fonte `--hml <leitura REGISTRO-HML/1>`. Ele distingue `sem_informacao` (o registro não sabe), `igual` (inclusive ausente = ausente) e `divergente`. Sem a leitura, o HML aparece como fonte `indisponivel`. É o caso da M1 no GitHub Actions, que não tem credencial e não vai ter.

## Divergência encontrada na leitura (D-1, para decisão)
A política viva do D3 no HML é `teto_24h 6, max_janela 2, bloqueado false`, com o motivo "DEV102 madrugada 20/12 … somente com janela assinada".

O registro e o SQL do G1EB1T dizem `max_janela 6, bloqueado true`.

A nota 359 diz "política temporária revertida, D3 bloqueado". O parecer do D3 (O-1) já tinha apontado a diferença.

**O registro não foi alterado**: alinhar um lado ou o outro é decisão do Renato. Hoje nada dispara sem janela.
