# Contrato comum de acionamento: motor do Estúdio → IAP (`ia-orquestrador`)

Versão **1.1 · OD 009 · 12/12/2026** · Desenvolvedor 1 · **ACION/1 + SELO-PTS/1.1** · **PTS 1.2 sem alteração**.

**Referência normativa:** o contrato do D2 `ia-propria-solutions/contratos/acionamento-webhook-pts-1.2.md` (IAP v0.1.4, commit `d57623f`). Este arquivo é o lado do Estúdio do mesmo contrato: diz como o registro e o motor o cumprem. Se os dois divergirem, vale o do D2 e este arquivo é corrigido. A versão 1.0 deste arquivo (canônico `JSON.stringify`) foi **substituída** pela 1.1 (SELO-PTS/1.1, número em decimal exato normalizado).

Este documento substitui o modo `pts_envelope` descrito antes em `INTEGRACAO-AGENTES.md` §4 (o `ia-tarefas` exige token e responderia 401).

## 1. Os dois sentidos

| Sentido | Quem chama | Rota | Autenticação |
|---|---|---|---|
| **A. Acionamento** | motor do Estúdio (`pts_hml.motor_ciclo`, a cada minuto, via `pg_net`) | `POST https://<projeto-iap>.supabase.co/functions/v1/ia-orquestrador/ia/v1/acionamento` | selo HMAC-SHA256 do emissor `solutions-estudio` (chave `k1`) + janela de 15 min + `Idempotency-Key` |
| **B. Registro do trabalho** | IAP (`_shared/cliente_estudio.ts`) | `https://lxotkjkthjviuectamtl.supabase.co/functions/v1/pts-hml/pts/v1/...` | `Authorization: Bearer <token da IAP>` + selo HMAC-SHA256 do emissor `ia-propria` (chave `k1`, `origem = env` no registro) |

O registro central (pts-hml) é a fonte da verdade. A IAP lê a tarefa no registro antes de executar e nunca toma decisão humana.

## 2. Acionamento (sentido A)

### 2.1 Pedido

Cabeçalhos:

| Cabeçalho | Valor |
|---|---|
| `Content-Type` | `application/json` |
| `X-PTS-Item` | id do item da caixa (texto) |
| `Idempotency-Key` | `caixa-<item>-<tentativa do acionamento>` (a IAP recusa com 422 se não conferir com o corpo) |

Corpo (gerado por `pts_hml._mensagem`, selado por `pts_hml._selar`):

```json
{
  "tipo": "pts.caixa",
  "protocolo": "PTS/1.2",
  "item": 123,
  "motivo": "executar | corrigir | auditar | informar",
  "agente": "ia-propria",
  "tentativa": 1,
  "dados": { "tentativa": 1, "...": "..." },
  "tarefa": { "id": "TSK-AAAAMMDD-XXXXXX", "projeto": "teste", "estado": "atribuida", "proximo_seq": 3,
              "executor": "ia-propria", "revisor": "rev-teste", "titulo": "...", "descricao": "..." },
  "registro": "https://lxotkjkthjviuectamtl.supabase.co/functions/v1/pts-hml",
  "em": "2026-12-12T22:00:00Z",
  "integridade": { "alg": "HMAC-SHA256", "emissor": "solutions-estudio", "chave_id": "k1", "assinatura": "<64 hex>" }
}
```

- `tentativa` (raiz) = número do **acionamento** do mesmo item (1, 2, 3).
- `dados.tentativa` = tentativa de **execução** da tarefa (só sobe com falha de execução ou reprovação do revisor).
- Devolução para correção: `motivo = corrigir`, `dados.falhas` = os itens do teste reprovado.
- Devolução pela auditoria independente (decisão E-N3 da Coordenação): `motivo = corrigir`, `dados.origem = "auditoria_independente"`, `dados.reprovacao_auditoria` (1, 2…), `dados.limite_auditoria` e `dados.falhas`. **Não** consome tentativa de execução: `dados.tentativa` não muda. Para não sobrescrever a entrega anterior, a IAP deve nomear o arquivo de resultado com o item da caixa (ou com `reprovacao_auditoria`), não só com `dados.tentativa` (ver O-B4).

### 2.2 Selo (SELO-PTS/1.1 — canônico único)

`assinatura = HMAC-SHA256(chave k1 do emissor, canonico(corpo sem "integridade"))`, em hexadecimal minúsculo.

`canonico` é o mesmo nos dois lados — IAP `_shared/canonico.ts` (v0.1.4) e Estúdio `pts_hml._canon` (`supabase/pts_hml_v3.sql`) e `supabase/functions/pts-hml/canonico.ts` (cópia byte a byte do arquivo do D2, SHA-256 `4e11a6df…b2f1`):

1. objeto: chaves em ordem de ponto de código (no banco, `order by key collate "C"`), `"chave":valor` separados por vírgula, sem espaços;
2. lista: na ordem, separada por vírgula;
3. texto: escape do JSON padrão;
4. **número: decimal exato normalizado** — sem expoente, sem zeros à direita, sem `+`, `-0` vira `0`. Exemplos: `4e-7` → `0.0000004`, `1.50` → `1.5`, `1e21` → `1000000000000000000000`. No banco: `trim_scale(valor::numeric)::text`;
5. `true`, `false`, `null` literais.

**Por que não `JSON.stringify`:** ele passa o número por double (perde dígitos de inteiros grandes) e usa notação exponencial (`4e-7`, `1e+21`), que o `jsonb::text` do PostgreSQL não produz; com isso a mesma mensagem tinha dois canônicos (achado E-N5 / I3-02.6). O decimal exato é o único texto que os dois lados geram sem ambiguidade.

**Conferência na entrada:** quem recebe lê o TEXTO do corpo preservando os literais numéricos (`lerPreservando`), sem passar por `JSON.parse`. A IAP e o `pts-hml` v2.2 aceitam a forma normalizada e, por compatibilidade com emissores antigos, a forma `js`; o motor do Estúdio emite só a normalizada.

Prova: suíte D1 `d1-02-canonico` (canônico do banco = `canonico.ts` do D2 executado no Deno: casos-limite e 2.000 números aleatórios), suíte do D3 `I3-02.5`/`I3-02.6` aprovadas sobre o v3 e teste real em homologação (seção 7).

### 2.3 Respostas da IAP e o que o motor faz

| Resposta | Significado | Motor |
|---|---|---|
| `202` (no Supabase) ou `200` | aceito; o trabalho segue em segundo plano (`EdgeRuntime.waitUntil`) | item recebido; acompanha pelos eventos |
| `200` com `duplicado` | o mesmo item já foi aceito | trata como aceito |
| `409` | já recebido | trata como aceito |
| `401` | selo inválido ou mensagem fora da janela | falha do acionamento |
| `404` | agente não atendido nesse endpoint | falha |
| `413`, `400` | mensagem grande demais ou JSON inválido | falha |
| `422` | impedimento (tipo fora da capacidade, projeto fora de `IA_ORQ_PROJETOS`, travada etc.) ou `Idempotency-Key` errada | falha; a IAP já registrou **uma** nota `[IAP] impedimento` |
| `503` | registro central inacessível | falha |

Falha: novo acionamento em 1, 2 e 4 min (`Idempotency-Key` com a nova tentativa). Na 3ª falha o agente fica `indisponivel` e abre a decisão `agente_indisponivel` para o Renato. Prazo de resposta do `pg_net`: 15 s. Aceito e sem nenhum evento além de `prazo_aceite_min + prazo_execucao_min`: decisão `agente_parado`.

### 2.4 Cadastro do agente no Estúdio

```sql
-- passo 5 da ativação (só depois da implantação da IAP e da troca de chaves)
update pts_hml.agentes set modo = 'webhook',
  endpoint = 'https://<projeto-iap>.supabase.co/functions/v1/ia-orquestrador/ia/v1/acionamento',
  ativo = true, prazo_aceite_min = 10, prazo_execucao_min = 120, max_acionamentos = 3
 where id = 'ia-propria';
```

Hoje (OD 009) o agente está cadastrado em `webhook`, **sem endpoint e inativo**.

## 3. Registro do trabalho (sentido B)

Ordem dos eventos de uma execução: `em_execucao` → `nota` (progresso) → `modelos` → `custo` → `POST /pts/v1/arquivos` → `evidencia` → `executada`. Em falha: `erro` com o motivo.

Regras do registro que a IAP precisa respeitar (v3, OD 009):

- **R-PTS-03 presa à entrega (E-N1/E-N2):** só vale para a aprovação a evidência registrada **depois** do último `em_execucao` e o teste do revisor registrado **depois** do último `executada`. A IAP precisa gravar a evidência de cada tentativa, inclusive nas correções.
- `409` com `idempotente: true` = o mesmo evento já gravado (ok). `423` = tarefa travada, aguarda o Renato (não é falha do agente).
- Custo em US$ (`custo.usd`, número entre 0 e 1000). Teto por tarefa US$ 2,00 (`teto_usd_tarefa`): passou, trava e chama o Renato.
- Dado sensível: só `processamento` `local` ou `nenhum` (R-PTS-04).

## 4. Credenciais (custódia individual)

| Credencial | Onde fica | Quem vê |
|---|---|---|
| token da IAP no registro (`ESTUDIO_TOKEN_SERVICO`) | segredo da IAP; no Estúdio só o SHA-256 (`pts_hml.emissores.token_sha256`) | ninguém (gerado dentro do banco) |
| chave HMAC k1 da IAP | segredo `IA_SELO_SEGREDO` da IAP + segredo `PTS_HMAC_IA_PROPRIA` da função `pts-hml` (`chaves.origem = 'env'`) | ninguém |
| chave de selo do Estúdio (k1) | Vault do Estúdio + segredo `IA_CHAVES_SELO` da IAP | ninguém |
| JWT interno da IAP (`IA_JWT_SEGREDO`) | segredo da IAP | ninguém |

**Como foram geradas (OD 009, 12/12/2026):** por um procedimento temporário dentro do banco do Estúdio, usando um token de acesso do Supabase criado pelo Renato com escopo restrito (só `ia-propria-hml` e `solutions-estudio`, só "Edge function secrets", 24 h). Os valores foram gerados por `gen_random_bytes` e enviados direto à API de segredos; nenhum valor passou por conversa, log ou repositório. O token foi revogado (401 comprovado), apagado do Vault, e o procedimento foi removido (migração `od009_remover_procedimento_temporario`). Para gerar de novo (rotação), o caminho é o mesmo ou o script `scripts/gerar-credenciais.mjs` da IAP no computador do Renato.

Desde a OD 009 (E-N8) **nenhuma função** do Estúdio lê a chave de selo do Estúdio pelo `pts_api`; quem recebe mensagem do motor pede a conferência ao banco (`pts_api('conferir_selo_estudio')`).

## 5. Sequência de ativação — situação em 12/12/2026

1. ✅ Renato autorizou o custo da implantação da IAP (projeto `ia-propria-hml`, US$ 10/mês).
2. ✅ D2 implantou a IAP v0.1.4 (`d57623f`) com `IA_ORQ_PROJETOS=teste` e **sem provedor pago**.
3. ✅ Credenciais geradas e cadastradas nos dois projetos (seção 4).
4. ✅ Emissor `ia-propria` reativado no Estúdio com o SHA-256 do token e a chave `origem = env`.
5. ✅ Agente ativado (`modo = webhook`) e primeiro teste real no projeto `teste` (seção 7).
6. ⏳ Ciclo automático da IAP (Vault `iap_token_ciclo`/`iap_url_funcoes` + cron do projeto da IAP) — com o D2.
7. ⏳ Provedor de modelo (`IA_PRECOS` com preço correto e chave do provedor) — só com autorização expressa do Renato e teto definido.

## 6. Versão e conferência

- Este arquivo: `protocolo/CONTRATO-ACIONAMENTO-IAP.md` (lado do Estúdio). Contrato normativo: `ia-propria-solutions/contratos/acionamento-webhook-pts-1.2.md` (D2). Qualquer mudança no selo exige nova versão SELO-PTS nos dois.
- Código de referência: Estúdio `pts_hml._mensagem`, `_selar`, `_canon`, `_acionar`, `motor_ciclo` (`supabase/pts_hml_v2_motor.sql`, `pts_hml_v3.sql`); IAP `ia-orquestrador/index.ts::acionamento`, `_shared/orquestrador.ts::validarMensagem`, `_shared/pts.ts::verificarSelo`.

## 7. Teste real em homologação (12/12/2026)

Tarefa `TSK-20261212-OD9I01` (projeto `teste`, executor `ia-propria`): o motor acionou o `ia-orquestrador` três vezes (00:13, 00:15 e 00:19 UTC, intervalo crescente); a IAP respondeu `422` (impedimento: modelo sem preço cadastrado, porque nenhum provedor pago está ativo) e registrou **uma** nota assinada pelo emissor `ia-propria`, aceita pelo `pts-hml` v2.2 (selo SELO-PTS/1.1 conferido). Após a terceira tentativa o registro abriu a decisão `agente_indisponivel` (nº 20) para o Renato. Cadeia íntegra: `cadeia_ok`, `seq_continua` e `materializado_ok` verdadeiros.
