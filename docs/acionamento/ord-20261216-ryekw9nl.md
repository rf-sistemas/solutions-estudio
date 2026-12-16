# ORD-20261216-RYEKW9NL: A-01, avaliação de A-02/A-03, proposta T3, peça da função e roteiro A4–A6

**Ordem** `ORD-20261216-RYEKW9NL` (tipo `executar`, emissor joana/j1, conferida pela ponte: `pode_executar = true`) ·
**tarefa** `TSK-20261213-DEV102` · **executor** D1 rotina (`dev1-rotina` → `dev1-claude`) · **sessão** `09d89ebc-b5c0-5ad3-8a6c-7d915fee89a6` ·
**ramo** `entrega/ord-20261216-ryekw9nl`, que continua o `ccf8aba1` (nota 151/152). O `ccf8aba1` é filho direto do `main` 1567e41.

Esta entrega roda só em homologação e **só no PG16 local** (P-5). Nada foi aplicado em banco real. Nada foi implantado, publicado ou
mesclado (L2). Nenhum canal, segredo ou permissão foi tocado, o D2 não foi acionado e o custo foi US$ 0.
**A autonomia NÃO está declarada aqui**: isso depende da prova integral real (A6), que ainda não foi feita.

Código: commit `83518d05ec56186ac73992746bfe779f1425f9f7`. Saída completa dos testes: `supabase/testes/v5_12/saida-ord-20261216-ryekw9nl.txt`.

---

## 1. A-01 corrigido: só a recusa comprovada estorna (v5.12)

`pts_hml._recusa_comprovada(status)` define a única recusa que prova que o /fire NÃO foi aceito. É uma função imutável e fechada:

| status | classificação | efeito no disparo da fila |
|---|---|---|
| 2xx | aceito | `disparada` (o teto fica consumido) |
| 4xx, **exceto 408** (inclui 429) · **503** · **529** | **recusa comprovada** | `falha_envio`, **estorno na mesma transação** e nova tentativa limitada da v5.11 (é segura: o canal não aceitou) |
| **408, 500, 502, 504**, outros 5xx, 3xx, 1xx | **retorno ambíguo** | `sem_retorno`: **sem estorno, sem redisparo**, impedimento e alerta para o Renato, status gravado como evidência |
| 0 / sem status (rede, tempo esgotado, ciclo de 2 min) | sem retorno | igual ao retorno ambíguo |

- Se a sessão do agente já chegou, o resultado vale como aceito, qualquer que seja o status (regra da v5.11, mantida).
- **Duplicidade e teto** (`15_testes_a01.sql`, seção teto). Com teto 3, os acionamentos são: 1 ok, depois 1 com **504** (fica consumido) e
  depois 1 ok. A 4ª ordem é **impedida por TETO**. Com o comportamento anterior, o estorno do 504 deixaria a 4ª ordem passar, o que
  seria uma sessão possivelmente duplicada e fora do teto. São 3 acionamentos para 3 ordens, sem repetição.
- **Contraprova 504** (`53_contraprova_a01_504.sql`). **FALHA** na v5.12 anterior (`ccf8aba1`, em que qualquer 5xx estornava) e **PASSA** na corrigida.
- **Concorrência** (`40_concorrencia.sh`, A-01). Dois `fila_resultado` do mesmo disparo, ao mesmo tempo (504 × 503): só um vale e o outro
  recebe 409. O estorno existe só se a 503 venceu.

## 2. A-02 avaliado e corrigido: o consumo conta o retorno ambíguo também fora da fila

Antes, `_fila_consumo` descartava **qualquer** `falhou` com status HTTP. Era uma herança da v5.11: um 500/502/504 da **nova tentativa da
v5.11, fora da fila**, não contava no teto. Agora o consumo é: **sem estorno e não recusado de forma comprovada**. Na prática:

- Fora da fila, o **500 conta** no teto (antes não contava) e o **503 não conta** (é recusa comprovada). Os dois casos estão provados no `15`.
- A cancela (`acionar_checar`) já usava esse teto para qualquer ordem. Por isso, mesmo **sem** a decisão T3, as novas tentativas da v5.11
  depois de retorno ambíguo ficam **limitadas pelo teto da janela**.

## 3. A-03 avaliado e corrigido: TRUNCATE e âncora no PTS

- **TRUNCATE recusado** por gatilho de instrução (`before truncate … for each statement`) em `fila_intervalo`, `eventos_maestro` e
  `maestro_ancoras`. O gatilho por linha não pegava TRUNCATE.
- **Conferência contra a nota-âncora do PTS.** `maestro_conferir` lê a última nota `[maestro] âncora do registro: …` gravada **pelo
  orquestrador** (emissor `solutions-estudio`, por `orquestrador`). Essa nota vive na cadeia própria do PTS, e a conferência verifica se
  o seq, o hash e o total ainda estão na cadeia. Também acusa quando `maestro_ancoras` perdeu linhas. Nota com o mesmo texto gravada por
  agente é ignorada.
- **Prova** (`25_testes_a03_maestro.sql`). Simulamos um dono que desliga os gatilhos, trunca `maestro_ancoras` e apaga a cauda de
  `eventos_maestro`. A conferência dá `integra = false` com as duas acusações.
- **Limite residual** (declarado). Um dono do banco ainda pode desligar gatilhos. O que resta contra ele é **detecção**, pela nota do PTS
  e pela cadeia do próprio PTS, e não impedimento. O dono no Supabase é a conta do Renato.

## 4. Proposta T3, para decisão D3/Renato: v5.14, sem redisparo em retorno incerto

`supabase/pts_hml_v5_14_t3_sem_redisparo.sql` + volta `supabase/procedimentos/od016_v5_14_volta.sql`. A v5.14 **não faz parte do pacote A4**:
só entra se D3 e Renato decidirem.

- **Fora da fila**, quando o retorno é sem retorno ou ambíguo e a sessão não chegou: **não há nova tentativa**. O acionamento fica `falhou`
  com o status (consome teto). São gravadas a fase `acionamento_falhou`, o **impedimento `sem_retorno`** e um alerta. A trava é solta.
  Retomar exige nova ordem assinada.
- **Não muda:** o 2xx; a recusa comprovada, que mantém a nova tentativa limitada da v5.11; a sessão que já chegou, que vale como aceito;
  a fila A1, que continua com a v5.12.
- **Prova** (`60_testes_t3.sql`, 24 asserções). Cobre 504, 500, 408 e o ciclo de 2 min, que **não redisparam**, nem no 2º ciclo. Mostra
  que 503 mantém a nova tentativa, 2xx segue normal e 504 com a sessão já presente vale como aceito. A volta da v5.12 **recusa** enquanto
  a v5.14 está aplicada, e a ordem v5.14 → v5.13 → v5.12 funciona sem apagar nada.
- **Contraprova** `54_contraprova_t3.sql`: FALHA sem a v5.14 (a v5.11 agenda nova tentativa) e PASSA com ela.
- **Custo da proposta.** Um 504 que na verdade não chegou deixa a ordem impedida até o Renato reemitir. A proposta troca disponibilidade
  por **nunca duplicar sessão**.

## 5. Peça da função: `supabase/functions/pts-hml/central_v512.ts` (não implantada)

- **Chave `CENTRAL_FILA_A1`.** Só `"1"` liga. Desligada (o padrão), a função **não chama `fila_*`**. Desligar é o 1º passo da volta.
- **Assinatura conferida ANTES do /fire**, com a conferência injetada (núcleo de custódia + chaves do GitHub). A ordem não é enviada
  quando a assinatura não confere, quando a conferência dá erro ou quando o `ord` assinado é de outra ordem. Nesses casos a peça devolve
  `fila_resultado` com `assinatura_recusada`, e o banco faz o estorno e o impedimento na mesma transação.
- **`fila_resultado` SEMPRE.** Vale para 2xx, 504, 503, rede e canal sem segredo (status 0). Se um item falha no banco, os outros seguem.
  Se o resultado nem chega ao banco, o ciclo da v5.11 fecha o disparo em 2 min como sem retorno, sem redisparo.
- O /fire leva só o aviso: sem token e sem instrução. A URL do canal tem de estar nos formatos permitidos.
- **Testes** (`central_v512.test.mjs`, Node 22, sem dependência externa): 5 de unidade e 1 de **integração com o PG16 local**, que exercita
  504 sem estorno nem redisparo, assinatura recusada com estorno, 2xx, rede caída e a chave desligada sem tocar na fila. A peça só usa
  TypeScript apagável e roda igual no Deno.

## 6. Testes: PG16 16.15 local, descartável (`supabase/testes/v5_12/rodar.sh`)

| etapa | resultado |
|---|---|
| base od015 v1→v5.10 (@4b75844) + v5.11 (@6ed7b24) + v5.12 + v5.13 | ok |
| A1 `10_testes_a1.sql` (regressão da entrega anterior, intacta) | **77 ok** |
| **A-01/A-02/A-03** `15_testes_a01.sql` | **31 ok** |
| A3 `20_testes_a3.sql` | **33 ok** |
| volta `30_testes_volta.sql` | **19 ok** |
| **A-03 MAESTRO** `25_testes_a03_maestro.sql` | **10 ok** |
| **T3 v5.14** `60_testes_t3.sql` + volta v5.14→v5.13→v5.12 | **24 ok** |
| concorrência real, 2 sessões (A1-2, A3-1, A3-4, cadeia, **A-01**) | **5/5** |
| regressão: suíte SQL v5.11 (126) e concorrência T1 da v5.11 | ok |
| contraprovas 51 e 52 (base v5.11), **53 (504: v5.12 anterior)**, **54 (T3: sem v5.14)** | as 4 falham "antes" e passam "depois" |
| Node: `protocolo/maestro/teste` (A2) 9/9 · **função `central_v512` 6/6** (unidade e integração) | ok |

## 7. Volta (rollback)

A ordem, com tudo aplicado, é: **função** (`CENTRAL_FILA_A1` desligada, ou a versão anterior da função) → **v5.14** (se aplicada) → **v5.13** → **v5.12**.

- `od016_v5_14_volta.sql` devolve o `_central_resultado` da v5.12. Nada é apagado.
- `od016_v5_13_volta.sql` tira só a escrita. Tabelas, conferência e gatilhos de imutabilidade e de TRUNCATE ficam.
- `od016_v5_12_volta.sql` **recusa** se a v5.14 estiver aplicada ou se houver `disparando`. As linhas `pendente` viram `devolvida` e voltam
  para a espera da v5.11, sem perda. Saem `_recusa_comprovada`, `_fila_consumo` e as cascas. A fila e as guardas ficam.
- Ramo: basta não mesclar. Se for mesclado, `git revert`.

---

## 8. Roteiro A4–A6: implantação e prova ponta a ponta no HML (proposta, para o D3 auditar e o Renato autorizar)

Regras de todas as etapas:

- **Cada etapa exige autorização específica do Renato**, por escrito no registro, e só começa depois da auditoria do D3 da etapa anterior.
- Tudo acontece no projeto Supabase de **homologação**. Nada em produção nem em sistema de cliente. Sem despesa nova.
- Quem executa é o Renato (ou quem ele autorizar). O D1 entrega código e roteiro, e não aplica nada.

### A4: SQL no Supabase de homologação (v5.12 corrigida + v5.13)

- **Dependências.** Primeiro, auditoria D3 do commit `83518d05` (sha256 abaixo). Segundo, o od015 até a v5.10 e a **v5.11** já aplicados
  no hml: se a v5.11 ainda não estiver, ela é uma etapa própria anterior a esta. Terceiro, a função hml no ar **sem** chamadas a `fila_*`.
- **Passos.** Comece com um backup lógico das tabelas `pts_hml.*`. Aplique `pts_hml_v5_12_fila_intervalo.sql` e depois
  `pts_hml_v5_13_registro_maestro.sql`, cada um numa transação (os arquivos já trazem `begin`/`commit`).
- **Critério de pronto.** As consultas de conferência da §6 rodam só em leitura no hml:
  - `to_regprocedure` das portas novas não é nulo;
  - `has_function_privilege` mostra que nada novo ficou exposto;
  - `_recusa_comprovada(504) = false` e `_recusa_comprovada(503) = true`;
  - `maestro_conferir('TSK-20261213-DEV102')` dá `integra`;
  - a central de antes segue igual (`reacionar_lista` e `acionar_checar` das ordens normais).
- **Autorização específica:** "aplicar v5.12+v5.13 (commit 83518d05) no pts_hml de homologação".
- **Rollback:** `od016_v5_13_volta.sql` e depois `od016_v5_12_volta.sql`. Os dois recusam se houver disparo em voo, e nada se perde.
- **T3 (v5.14)** só depois de **decisão D3/Renato**, numa sub-etapa A4-T3 com autorização própria. A volta é `od016_v5_14_volta.sql`, antes das outras.

### A5: função pts-hml (ciclo da fila, rota e permissão da v5.13)

- **Dependências.** A4 aprovada. Patch da função (od015) que importa `central_v512.ts` e chama `cicloFilaV512` no ciclo de 2 min, ANTES
  do `reacionar` da v5.11, com a conferência de custódia real. O patch é código Deno numa etapa própria e passa pela auditoria D3.
- **Passos.**
  1. Implantar a função com `CENTRAL_FILA_A1` **ausente** (desligada). Conferir que nada muda.
  2. Com autorização, gravar `CENTRAL_FILA_A1=1` nos segredos da função.
  3. A rota e a permissão `service_role` da v5.13 (`registrar_maestro`, `maestro_estado`) são uma sub-etapa A5-b com autorização própria.
- **Critério de pronto.** O log do ciclo mostra `fila: "ligada"` e uma varredura sem erro. Não há `disparando` pendurado por mais de 2 min.
  Uma ordem de teste com a chave de assinatura trocada é recusada **antes** do /fire: `impedida` com estorno e nenhum /fire no log.
- **Autorizações específicas.** "Implantar a função pts-hml com central_v512 (desligada)". "Ligar CENTRAL_FILA_A1 no hml".
  "Rota/permissão v5.13 para service_role".
- **Rollback.** Apagar `CENTRAL_FILA_A1` (efeito no próximo ciclo). Se preciso, reimplantar a versão anterior da função e então fazer a volta da A4.

### A6: prova ponta a ponta no HML (com o D1 rotina real)

- **Dependências.** A4 e A5 aprovadas. Janela assinada pelo Renato com teto pequeno (ex.: 3) e intervalo de 10 min. Canal do D1 ligado
  pela janela. Rotina `dev1-rotina` ativa.
- **Roteiro.**
  1. Ordem 1, `informar`: acionada normalmente, e a sessão registra recebida → conclusão.
  2. Ordem 2, emitida logo depois: **barrada pelo intervalo, entra na fila (sem impedimento)**. Ao vencer, a varredura dispara **uma
     vez**, a sessão real registra as fases e o resultado da fila é `disparada`.
  3. Ordem 3, que estoura o teto: **impedida por TETO**, sem /fire.
  4. Ordem 4, com a janela revogada antes de vencer: **impedida (janela)**, sem /fire.
  5. Conferências:
     - uma sessão por ordem (os `CLAUDE_CODE_SESSION_ID` distintos aparecem nas fases);
     - número de /fire = número de acionamentos consumidos;
     - `maestro_conferir` íntegro;
     - cadeia das fases íntegra (`conferir_fases`).
- **O que NÃO se prova no real (declarado).** O 504, o 408 e a recusa do canal não são provocados no canal real. Esses casos ficam provados
  no PG16 local (§6) e na integração da função. Provocá-los no real exigiria um canal de teste próprio, e esse canal é decisão do Renato.
- **Critério de pronto.** Os 4 casos acima, com evidência pelo PTS: ids dos pedidos da ponte, sessões, acionamentos e notas. A auditoria
  D3 reproduz a prova. **Só então** se pode falar em autonomia MAESTRO/1, e a decisão é do Renato.
- **Autorização específica:** "Prova A6 no hml com janela X (teto, intervalo, validade)".
- **Rollback.** Encerrar a janela (corta todo acionamento). Depois, as voltas de A5 e A4 se necessário.

## 9. sha256 dos arquivos entregues (para a auditoria)

```
220ea054a9c6fdcef6f46cd95e388ef71b26eef833002ca8afb2eecc8792eea1  supabase/pts_hml_v5_12_fila_intervalo.sql
95754494f2b54d93de3091d2d3dc71da415fa784cbd0a9f4d86ecb6e4e767b4d  supabase/pts_hml_v5_13_registro_maestro.sql
b00e6d04bc60a93c38abc88020d40fa5ce4d0207eb016941f16575affd74128c  supabase/pts_hml_v5_14_t3_sem_redisparo.sql
19e94df7c8e37c8f82c7100d3ef32b7ef68d590055520a3829b2a1c72794f8a8  supabase/procedimentos/od016_v5_12_volta.sql
405297dc4b47042f63de62f642b65b0bcc487690ace3abe3fdf5b0a0d2025d56  supabase/procedimentos/od016_v5_13_volta.sql
3ed97fb98bbcafe99f72585eec9c89e71c0a3a5879f8bf433066d49091636006  supabase/procedimentos/od016_v5_14_volta.sql
dd64f3ad8fd351269ec0021fbdfabd9b7d1605bf4bc11a914b8dc2f00a59df4d  supabase/functions/pts-hml/central_v512.ts
```

## 10. Pendências e limites (não feitos aqui, de propósito)

1. O patch Deno que liga `central_v512.ts` ao `index.ts` da função (od015) e à custódia real fica para a A5, numa etapa própria.
2. A rota e a permissão da v5.13 ficam para a A5-b.
3. A aplicação no hml é a A4 e depende da autorização do Renato (P-5) e da auditoria do D3 (P-4).
4. A decisão T3 (aplicar ou não a v5.14) é do D3/Renato.
5. O Deno não está disponível neste ambiente. A peça foi testada com Node 22, que remove os tipos, e só usa sintaxe compatível.
6. Revisão independente: **encaminhado ao D3** pela nota desta ordem na DEV102.
