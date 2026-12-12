# Contrato comum de acionamento: motor do Estúdio → IAP (`ia-orquestrador`)

Versão **1.0 · OD 009 · 12/12/2026** · Desenvolvedor 1, para validação do Desenvolvedor 2 · **PTS 1.2 sem alteração**.

Este documento é a referência única do acionamento da IA própria (IAP) pelo motor do registro PTS do Estúdio. Ele substitui o modo `pts_envelope` descrito antes em `INTEGRACAO-AGENTES.md` §4 (que o D2 já tinha apontado como incompatível desde a v0.1.2: o `ia-tarefas` exige token e responderia 401). Qualquer mudança aqui exige nova versão deste arquivo **nos dois repositórios** (`solutions-estudio/protocolo/` e `ia-propria-solutions/contratos/`), com o mesmo SHA-256.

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

### 2.2 Selo (canônico único)

`assinatura = HMAC-SHA256(chave k1 do Estúdio, canonico(corpo sem "integridade"))`, em hexadecimal minúsculo.

`canonico` é o mesmo nos dois lados (`_shared/pts.ts::canonico` na IAP e `pts_hml._canon` no Estúdio, corrigido na OD 009, E-N5):

1. objeto: chaves em ordem crescente por unidade UTF-16 (o `sort()` do JavaScript), `"chave":valor` separados por vírgula, sem espaços;
2. lista: na ordem, separada por vírgula;
3. texto: `JSON.stringify`;
4. **número: como o `JSON.stringify` do ECMAScript** — o valor passa por double, dígitos mínimos, notação exponencial abaixo de 1e-6 e a partir de 1e21 (`4e-7`, `1e+21`), `-0` vira `0`, `1.50` vira `1.5`, inteiro acima de 2^53 é arredondado como no JavaScript;
5. `true`, `false`, `null` literais.

Prova: suíte do D3 `I3-02.5` (custo `4e-7` nas falhas) e `E3-01.14`, mais a varredura de 2.000 números aleatórios da suíte D1 (`homologacao/od009/testes-d1-od009/d1-02-canonico.test.mjs`).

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

| Credencial | Gerada por | Onde fica | Quem vê |
|---|---|---|---|
| token da IAP no registro | Renato, no computador dele (`node scripts/gerar-credenciais.mjs` da IAP) | segredo `ESTUDIO_TOKEN_SERVICO` da IAP; no Estúdio só o SHA-256 (`pts_hml.emissores.token_sha256`) | Renato |
| chave HMAC k1 da IAP | Renato (mesmo script) | segredo `IA_SELO_SEGREDO` da IAP + segredo `PTS_HMAC_IA_PROPRIA` da função `pts-hml` (`chaves.origem = 'env'`) | Renato |
| chave de selo do Estúdio (k1) | já existe (Vault do Estúdio, `pts_hml_hmac:solutions-estudio:k1`) | segredo `IA_CHAVES_SELO` da IAP: `{"solutions-estudio":{"k1":"…"}}` | Renato |
| JWT interno e token do ciclo da IAP | Renato (mesmo script) | `IA_JWT_SEGREDO` e Vault da IAP | Renato |

Desde a OD 009 (E-N8) **nenhuma função** do Estúdio consegue ler a chave de selo do Estúdio pelo `pts_api`; quem recebe mensagem do motor no próprio Estúdio pede a conferência ao banco (`pts_api('conferir_selo_estudio')`).

## 5. Sequência de ativação (cada passo depende do anterior)

1. Renato autoriza o custo da implantação da IAP (projeto Supabase próprio do D2) — ver o relatório da OD 009, seção de custos.
2. D2 implanta a IAP (migrations 0001–0003, funções `ia-tarefas`, `ia-gateway`, `ia-orquestrador`, `mcp-ia`) com `IA_ORQ_PROJETOS=teste` e **sem provedor pago** (o orquestrador responde impedimento sem modelo com preço).
3. Renato gera as credenciais (seção 4) e cadastra os segredos nos dois projetos.
4. D1 registra no Estúdio só o SHA-256 do token e a chave `origem = env` (comandos da seção B do arquivo gerado pelo script) e reativa o emissor `ia-propria`.
5. D1 ativa o agente (§2.4) e roda a bateria integrada real `integracao-real-od009/` no projeto `teste`.
6. Só depois, com teto definido pelo Renato, liga o provedor de modelo (`IA_PRECOS` e a chave do provedor) e a O-M1 corrigida pelo D2 (reserva atômica do teto diário).

## 6. Versão e conferência

- Este arquivo: `protocolo/CONTRATO-ACIONAMENTO-IAP.md` (Estúdio) = `contratos/CONTRATO-ACIONAMENTO-IAP.md` (IAP), mesmo SHA-256.
- Código de referência: Estúdio `pts_hml._mensagem`, `_selar`, `_canon`, `_acionar`, `motor_ciclo` (`supabase/pts_hml_v2_motor.sql`, `pts_hml_v3.sql`); IAP `ia-orquestrador/index.ts::acionamento`, `_shared/orquestrador.ts::validarMensagem`, `_shared/pts.ts::verificarSelo`.
