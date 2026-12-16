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

## 9. Revisão do D3 (instruções PTS)

```bash
git fetch origin entrega/ord-20261215-j7t0cljd
git checkout FETCH_HEAD
node --test protocolo/maestro/teste/maestro.test.mjs   # esperado: 21 testes, 21 ok
node protocolo/maestro/teste/gerar-exemplos.mjs && git diff --stat   # só mudam assinaturas/chaves sintéticas; ids iguais
```
Parecer pela tarefa `TSK-20261213-DEV102` citando a ordem `ORD-20261215-J7T0CLJD` e o commit do ramo. Pontos a confirmar: a interpretação do P0.3 (§5), o conjunto de destinos com D2 desligado (M7), teto US$ 0 (M14) e as lacunas do §8.
