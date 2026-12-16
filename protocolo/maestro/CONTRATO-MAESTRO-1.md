# MAESTRO/1 — contrato de eventos, entregas, parecer estruturado e correções (D1 ⇄ D2 ⇄ D3)

**Versão 1.0-proposta · 15/12/2026 · homologação** · Demanda 21 (IAP Maestro, Fase A), **etapa 1 apenas** · ordem `ORD-20261215-J7T0CLJD` (Joana, autorização do Renato na nota 128) · autor: D1 (rotina).

Situação: **proposta para revisão do D3**. Não implementa o Maestro, não liga canal, não toca banco real, `main`, permissões nem produção, e não gera despesa. O **D2 continua desligado** (regra M7) até autorização aplicável.

## 1. O que já existia e foi reaproveitado (sem duplicar)

Não havia contrato Maestro no repositório (busca por `maestro`, `parecer`, `P0.3` em `main` e nos ramos `entrega/*`, `prova-eventos-p0`, `c4-prontidao`). O MAESTRO/1 **não** redefine nada do que já vale; só liga as peças:

| Peça existente | Onde | Como o MAESTRO/1 usa |
|---|---|---|
| ORD/1 (ordem assinada, delegação, validade) | `custodia/ordens-core.mjs` | todo evento cita `ordem`; só vale se a ponte devolveu `pode_executar = true` (M4). Mesmo canônico (chaves em ordem de ponto de código), estendido para objetos aninhados. |
| PTS 1.2 (tarefa, `evidencias`, `testes`, `custo`, R-PTS-01/02/03/06/09/10) | `protocolo/pts-1.2.schema.json`, `PTS-OFICIAL.md` | blocos `evidencia`, `testes` e `custo` com os mesmos nomes e enums; parecer = teste com `origem = auditoria_independente` |
| `seq_esperada` / `proximo_seq` do registro | `supabase/functions/pts-hml`, `ponte/v2/executar.mjs` | base do P0.3 (M12) |
| Identidade Ed25519 e impressão | `ponte/v2/chaves/*.json`, `custodia/agentes/*.json` | `integridade` (M5) |
| Ramo de entrega por ordem (L2, parecer D3 nota 86) | `docs/acionamento/dev1-rotina.md` | `alvo.ramo = entrega/<ordem>` (M8) |
| id determinístico (C1) e idempotência por chave (F4) | `central/comunicacao-core.mjs`, `central/fila-core.mjs` (ramo `entrega/ord-20261214-sew4k2em`, ainda não no `main`) | mesmas regras em M2 e `criarRegistro` |
| Teto financeiro US$ 0 (F5) e limite de 3 ciclos (`limite_auditoria`) | fila-core, `CONTRATO-ACIONAMENTO-IAP.md` §2.1 | M14 e M11 |
| Selo HMAC SELO-PTS/1.1 | `CONTRATO-ACIONAMENTO-IAP.md` §2.2 | **não** é usado aqui: entre agentes vale a assinatura Ed25519 da ponte; o selo HMAC continua só entre Estúdio e IAP |

## 2. Arquivos

| Arquivo | Conteúdo |
|---|---|
| `protocolo/maestro/maestro-1.schema.json` | JSON Schema 2020-12 do evento (forma) |
| `protocolo/maestro/maestro-core.mjs` | conferência M1..M14, deduplicação, escrita PTS. Puro, sem dependências |
| `protocolo/maestro/exemplos/*.json` | fluxo sintético completo (ordem `ORD-20990101-EXEMPLO1`, chaves sintéticas) |
| `protocolo/maestro/teste/maestro.test.mjs` | 21 testes: schema, exemplos, fluxo, uma recusa por regra |
| `protocolo/maestro/teste/gerar-exemplos.mjs` | regera os exemplos (ids não mudam; assinaturas sim) |
| `ponte/v2/nota-core.mjs` | **etapa 2**: ação `nota` da ponte respeita `seq_esperada` do agente (409 sem escrever) |
| `protocolo/maestro/registro-duravel.mjs` | **etapa 2**: transação local (trava, releitura, deduplicação durável, gravação atômica) + relógio confiável |
| `protocolo/maestro/papeis-maestro-1.json`, `papeis.mjs` | **etapa 2**: configuração de papéis (D2 fora; P0..P6 fail-closed) |
| `protocolo/maestro/cruzado.mjs` | **etapa 2**: validação cruzada MAESTRO/1 × PTS 1.2 (X1 estrutural, X2 por evento) |
| `protocolo/maestro/prova/fluxo.mjs` | **etapa 2**: prova evento → vigia → Joana → plano autorizado (só leitura; confirmação assinada do Renato) |
| `protocolo/maestro/CONTRATO-D2-MINIMO.md` | **etapa 2**: contrato mínimo do D2 (continua desligado) |
| `protocolo/maestro/teste/etapa2.test.mjs` | **etapa 2**: 24 testes |

## 3. Envelope

```json
{ "versao": "MAESTRO/1", "id": "MEV-<24 hex>", "tipo": "entrega|parecer|correcao|impedimento",
  "ordem": "ORD-…", "tarefa": "TSK-…", "de": "<agente>", "para": "<agente>", "em": "<UTC Z>",
  "chave_idempotencia": "…", "em_resposta_a": "MEV-…|null",
  "leitura": { "tarefa_proximo_seq": 5, "ordem_estado": "em_execucao", "lido_em": "<UTC Z>", "estado_sha256": "<64 hex>" },
  "corpo": { … conforme o tipo … },
  "custo": { "medicao": "medido|estimado|nao_medido", "usd": 0, "chamadas": 0, "tempo_ms": 0, … },
  "integridade": { "alg": "Ed25519", "identidade": "dev1-rotina", "impressao": "<32 hex>", "assinatura": "<base64url 86>" } }
```

Agentes: `dev1-claude`, `desenvolvedor-2`, `desenvolvedor-3`, `joana`, `central`, `renato`. A identidade (`dev1-rotina`, `dev1-claude`…) é o arquivo da chave; o campo `agente` dele precisa ser igual a `de`.

### 3.1 Tipos
- **entrega** (executor → revisor): `alvo` {repositório, ramo `entrega/<ordem>`, commit de 40 hex}, `arquivos`, `testes` (PTS), `evidencias` (PTS, com o commit), `criterio_pronto`, `instrucoes_revisao`.
- **parecer** (revisor → executor), **estruturado**: `veredito` (aprovado | aprovado_com_ressalvas | reprovado), `alvo` (o mesmo da entrega), `suite` {repositório, commit}, `achados[]` {id `A1`, severidade bloqueante|importante|menor|nota, título, detalhe, arquivo, linha, `correcao_exigida`}, `evidencias`.
- **correcao** (executor → revisor): responde a um parecer reprovado (`em_resposta_a`), `ciclo`, `atende[]` {achado, corrigido|contestado, justificativa} e uma `entrega` nova (commit novo).
- **impedimento** (qualquer parte): `falta` e `de_quem` — o que falta e de quem, nunca conclusão parcial.

## 4. Regras (todas testadas)

| Regra | Exige |
|---|---|
| **M1** schema | forma exata; campo não previsto é recusado; commit sempre completo; todo instante (`em`, `leitura.lido_em`, `evidencias[].em`) precisa existir no calendário (regex + `Date.parse` finito + ida-e-volta ISO — D3-M1) |
| **M2** id | `MEV-` + 24 hex do sha256 do canônico **sem** `id`, `em` e `integridade` — reenvio do mesmo conteúdo tem o mesmo id |
| **M3** canônico único | número sem expoente e finito (mesmo motivo do SELO-PTS/1.1) |
| **M4** ordem | ordem com `pode_executar = true`, mesmo código e mesma tarefa; ordem `informar` só admite `impedimento` |
| **M5** identidade | chave publicada, `ativa`, do mesmo agente, impressão confere, Ed25519 sobre o canônico sem `integridade`; **etapa 2:** chave com `revogada_em` não vale a partir desse instante (relógio da conferência) nem para evento datado depois dele; `revogada_em`/relógio inválidos recusam |
| **M6** papéis | entrega/correção só do executor (`ordem.para`) para o revisor; parecer só do revisor (D3), nunca do executor (R-PTS-02/09), para o executor; ninguém fala consigo; **impedimento** (e a fase que ele gera) só do executor da ordem ou de central/Joana/Renato (D3-M3) |
| **M7** destino e emissor | agentes ativos por padrão: D1, D3, Joana, central, Renato. **D2 fora** até autorização — vale para `para` **e** para `de` (agente desligado não emite, mesmo com chave ativa — D3-M2) |
| **M8** alvo | ramo = `entrega/<ordem em minúsculas>`; repositório permitido (padrão: só `rf-sistemas/solutions-estudio`) |
| **M9** entrega | testes `aprovado`, com itens, nenhum em falha, evidência do commit (R-PTS-03). Sem isso é **impedimento** |
| **M10** parecer | reprovado ⇒ ≥1 achado com correção exigida; aprovado ⇒ nenhum bloqueante nem correção exigida; bloqueante sempre exigido; ids únicos; responde a uma entrega/correção aceita, sobre o mesmo commit |
| **M11** correção | responde a parecer reprovado aceito; trata **todo** achado exigido; não inventa achado; commit novo; `ciclo` = nº de reprovações; máx. 3 ciclos (depois decide o Renato) |
| **M12** P0.3 | ver §5; fail-closed: instante inválido (ou relógio inválido) recusa em vez de pular as checagens de tempo (D3-M1) |
| **M13** limites | ≤ 30 eventos por ordem; ≤ 20.000 bytes (limite da ponte v2) |
| **M14** custo | ver §6 |

Deduplicação (`criarRegistro`): mesmo `id` ⇒ `duplicado` (nada novo é gravado); mesma `chave_idempotencia` com outro conteúdo ⇒ `recusado`. Histórico só acrescenta, com cadeia de hash (R-PTS-05).

## 5. P0.3 — leitura antes da escrita, zero toques

Interpretação adotada (o D3 confirma ou corrige):

1. **Leitura antes da escrita.** Toda escrita carrega a prova do que foi lido imediatamente antes: `proximo_seq` da tarefa, estado da ordem e o sha256 do canônico da resposta lida. A escrita só vale se o registro **ainda** estiver igual (mesmo seq, mesmo sha256, mesmo estado da ordem) e a leitura tiver no máximo 5 min. Se mudou: ler de novo; nada é gravado até lá. No registro, isso vira `seq_esperada = leitura.tarefa_proximo_seq` (o `pts-hml` já responde 409 se o seq mudou).
2. **Zero toques.** Ler e conferir não escrevem nada: nem nota, nem fase, nem "recebido". `conferirEvento` é pura (testado: evento, contexto e registro iguais antes e depois, inclusive quando recusa). Evento recusado não gera escrita alguma; o motivo só aparece no relatório de quem conferiu — ou num `impedimento` explícito, que é ele mesmo um evento com leitura própria.

## 6. Medição de custo

- Bloco `custo` = campos da PTS 1.2 (`usd`, `brl`, `ptax`, tokens, `chamadas`, `tempo_ms`) + `medicao` (medido | estimado | nao_medido), `fonte` e `sessoes`.
- Teto por ordem **US$ 0** (sem despesa nova). Configurável só com autorização; a soma da ordem não pode passar do teto.
- `nao_medido` só com `usd = 0` e gera **aviso** (caso das sessões do plano do Claude Code, que não informam custo por chamada). R$ exige PTAX (R-PTS-06).

## 7. Ligação com a PTS (escrita)

`escritaPts(ev)` devolve os pedidos da ponte v2 que o evento geraria: uma `nota` na tarefa (`[MAESTRO/1 <tipo>] <ordem> <id> …`, `seq_esperada` da leitura) e, no impedimento, também a `fase impedimento` da ordem. Mapeamento proposto para quando houver ligação real: entrega → `evidencia` + nota; parecer → evento de teste com `testes.origem = auditoria_independente` e `suite`; correção → nova entrega com `em_resposta_a`.

## 8. Lacunas conhecidas (para a etapa 2, nada disso foi feito agora)

1. A ação `nota` da ponte v2 lê o `proximo_seq` sozinha e **ignora** `seq_esperada` do pedido; para M12 valer de ponta a ponta, a ponte precisa aceitar e repassar o `seq_esperada` do agente.
2. Não há arquivo de chave pública do D3 em `ponte/v2/chaves/` nem em `custodia/agentes/`; o D3 precisa publicar a sua para assinar parecer (M5).
3. Os núcleos da fila/comunicação (C1/F4) ainda estão só no ramo `entrega/ord-20261214-sew4k2em`.
4. O validador de schema embutido cobre só as palavras usadas (recusa as demais); o D3 pode conferir com Ajv na suíte dele.

## 8.1 Etapa 2 — `ORD-20261216-W21J101Q` (após aprovação da nota 136)

Feito (só código e testes sintéticos, ramo `entrega/ord-20261216-w21j101q`, a partir do `main` + `c28c503`/`e28b77a` reaplicados por cherry-pick, sem merge):

| Item da ordem | Onde | Situação |
|---|---|---|
| ponte `seq_esperada`/409 (lacuna 8.1) | `ponte/v2/nota-core.mjs`, `executar.mjs` | pedido com `seq_esperada` diferente do `proximo_seq` ⇒ 409 **sem POST**; igual ⇒ grava com esse seq e o `pts-hml` reconfere na transação (corrida ⇒ 409 repassado); sem `seq_esperada` ⇒ comportamento antigo. **Só vale depois do merge no `main`** (a ponte roda o código do `main`). |
| validação transacional + relógio confiável | `registro-duravel.mjs` | trava O_EXCL, releitura e cadeia conferidas, contexto (referido, ciclos, eventos, custo) tirado do próprio registro, `agora` de referência externa com tolerância e monotonicidade — fail-closed |
| idempotência durável (local) | `registro-duravel.mjs` | `registro.json` com gravação atômica (tmp + fsync + rename); reenvio após reabrir ⇒ `duplicado`; mesma chave com outro conteúdo ⇒ `recusado`; arquivo adulterado ⇒ `corrompido` |
| configuração de papéis | `papeis-maestro-1.json`, `papeis.mjs` | P0..P6; D2 só com autorização do Renato (nota + ordem) |
| revogação com chaves sintéticas | `maestro-core.mjs` (M5) + testes | ver M5 |
| validação cruzada de esquema | `cruzado.mjs` | X1 sem divergências; X2: todos os exemplos geram blocos PTS 1.2 válidos |
| contrato mínimo D2 | `CONTRATO-D2-MINIMO.md` | proposta; D2 desligado |
| prova evento real simulado → vigia → Joana → plano autorizado | `prova/fluxo.mjs` + testes | evento com os identificadores da ordem real e chave sintética; nada grava; plano só com confirmação Ed25519 do Renato |

**Pendências encontradas (para o D3/Renato decidirem; nada foi feito sobre elas):**
1. `leitura.ordem_estado` aceita `acionada|recebida|em_execucao`, mas o registro real usa `pendente` (visto em ordens vencidas) e a fase se chama `execucao`. Alinhar o enum aos estados reais exige a lista oficial de estados da ordem no `pts-hml` (não está neste repositório).
2. PTS 1.2 exige `custo.brl`; o MAESTRO/1 não. `paraPts` usa `brl = 0` só quando `usd = 0`; custo em US$ sem R$/PTAX é recusado na conversão (X2).
3. A conferência de `ordem_estado` e `estado_sha256` (P0.3) continua só no lado do agente/registro local; o `pts-hml` confere apenas o `seq`.
4. O registro durável é **local** (arquivo). Levar para o banco exige migração — não aplicada (fora da ordem).
5. O D3 ainda não tem chave publicada em `ponte/v2/chaves/` (lacuna 8.2 continua).

**Requisitos de autorização (do Renato, depois da auditoria do D3):** merge deste ramo no `main` (ativa o `seq_esperada` na ponte); qualquer migração para tornar o registro durável no banco; publicação da chave do D3; ativação do D2 (ver `CONTRATO-D2-MINIMO.md` §3).

## 8.2 Correções da auditoria D3 (nota 139) e A1 — `ORD-20261216-NWVPCRKW`

Ramo `entrega/ord-20261216-nwvpcrkw`, criado sobre `04bda5d` (que já contém o `main` `be6b840`), sem merge. Só código e testes
sintéticos. Nada publicado, migrado ou implantado; D2 não acionado; a auditoria JP63YJ6F não foi refeita.

| Achado | Correção | Onde | Teste (`teste/etapa2-correcoes.test.mjs`) |
|---|---|---|---|
| E2-01 trava órfã | a trava grava `{pid, host, nonce, em}`; órfã = dono morto no mesmo host ou idade > `travaMaxMs` (30 s); recuperada por rename atômico com conferência do conteúdo; só o dono (nonce) solta; antes de gravar o dono confere que ainda a tem | `registro-duravel.mjs` | processo morto, trava velha ilegível, outro host, trava viva intacta; 6 **processos** + trava órfã ⇒ 1 `novo` |
| E2-02 dois eventos sobre a mesma leitura | leitura de uso único por tarefa: `tarefa_proximo_seq` tem de ser maior que o da última leitura consumida; plano com duas notas no mesmo `(tarefa, seq)` é recusado inteiro | `registro-duravel.mjs`, `prova/fluxo.mjs` | parecer sobre a leitura da entrega recusado; com leitura nova aceito; plano duplicado lança |
| E2-03 cauda truncada | âncora externa `{seq, hash}` gravada fora da pasta do registro a cada evento; registro mais curto que a âncora ou hash diferente ⇒ `corrompido`; sem âncora o registro não abre; âncora não anda para trás | `registro-duravel.mjs` (`ancoraEmArquivo`) | apagar o último evento, trocar a âncora, abrir sem âncora |
| E2-06 P3 só formato | D2 ativo exige assinatura Ed25519 do Renato (chave ativa, não revogada) sobre `AUTORIZA-D2/1` + `config_sha256` da configuração inteira; editar o JSON depois invalida; sem chaves lança | `papeis.mjs` | assinatura válida liga; editar executores, trocar nota, assinar com D3, chave revogada, relógio inválido, sem chaves ⇒ lança; arquivo versionado segue com D2 desligado |
| E2-08 ponte grava às cegas | `seq_esperada` **obrigatório** em `nota`, `entregar` e `relatorio`; conferido antes de qualquer escrita (nem "recebido", nem arquivo); divergente ⇒ 409 só com GET | `ponte/v2/nota-core.mjs` (`exigirSeq`), `executar.mjs` | ausente/inválido sem chamada; 409 só GET; ordem das escritas no código-fonte |
| E2-09 nota com `para` vira ordem | `escritaPts` não põe `para` (destino vai no texto); plano com `para` ou campo fora da lista é recusado | `maestro-core.mjs`, `prova/fluxo.mjs` | — |
| E2-10 confirmação sem prazo/uso único | `expira_em > em`, validade ≤ 1 h (`CONFIRMACAO_MAX_MS`), registro de usadas obrigatório e consumo atômico (O_EXCL) | `prova/fluxo.mjs` (`usadasEmPasta`) | 10 anos e invertida recusadas; 1 h exata vale; 2º uso recusado; 8 simultâneas ⇒ 1 autoriza |
| A1 fila por intervalo | ordem barrada por intervalo vira pendência; no vencimento **revalida** (F1 assinatura/chaves atuais/validade, F2 estado, F3 janela, F4 validade restante, F5 canal autorizado, F6 teto, F7 intervalo desde o último acionamento) e dispara **uma vez** (O_EXCL), sem nova assinatura; impedimento e falha de disparo são terminais | `fila-intervalo.mjs` | aguarda→dispara 1×; acionamento no meio empurra; 12 casos de impedimento; falha não repete; 8 vigias + 4 **processos** ⇒ 1 disparo |

Fora do escopo desta ordem (BAIXO, não corrigidos): E2-04 (`ler()` não reconfere M2), E2-05 (chaves congeladas na abertura),
E2-07 (coordenação não validada), E2-11 (sem separação de domínio na assinatura do evento), M4 (nit).

**Atenção para o merge:** com o E2-08, a ação `nota` da ponte passa a exigir `seq_esperada`. O passo 4 de
`docs/acionamento/dev1-rotina.md` (nota sem `seq_esperada`) e qualquer agente que mande `nota`/`entregar`/`relatorio` sem ele
param de gravar até serem ajustados (ler a tarefa e mandar o `proximo_seq`). As instruções da rotina **não** foram alteradas
nesta ordem (decisão do Renato/D3; ver `PLANO-A2-A6.md`, A2).

A1 é referência local: no servidor ele vira uma tabela de fila + um passo da vigia em `pts_hml` (migração **não** feita; ver
`PLANO-A2-A6.md`). A conferência F1 usa `custodia/ordens-core.mjs › conferirOrdem` com as chaves do `main` no instante do
disparo; nos testes ela é sintética (mesma forma de resposta), porque o arquivo de chaves real exige a passkey do Renato.

## 9. Revisão do D3 (instruções PTS)

```bash
git fetch origin entrega/ord-20261216-nwvpcrkw
git checkout FETCH_HEAD
node --test protocolo/maestro/teste/*.test.mjs   # esperado (NWVPCRKW): 66 testes, 66 ok (Node 22: passe os arquivos, não o diretório)
node protocolo/maestro/teste/gerar-exemplos.mjs && git diff --stat   # só mudam assinaturas/chaves sintéticas; ids iguais
```
Parecer pela tarefa `TSK-20261213-DEV102` citando a ordem `ORD-20261215-J7T0CLJD` e o commit do ramo. Pontos a confirmar: a interpretação do P0.3 (§5), o conjunto de destinos com D2 desligado (M7), teto US$ 0 (M14) e as lacunas do §8.
