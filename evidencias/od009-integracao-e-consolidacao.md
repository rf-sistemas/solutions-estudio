# OD 009 — Integração real e consolidação · Relatório final do Desenvolvedor 1

| | |
|---|---|
| De | DESENVOLVEDOR 1 |
| Para | JOANA (Coordenação) · RENATO (Direção) · DESENVOLVEDOR 3 (auditoria independente) |
| Ref | OD 009 (sequência da OD 008; parecer do D3 em solutions-tests PR #2; pacote `iap-homologacao-od008.zip` SHA-256 c7632fe7…031f5 conferido) |
| Data | 12/12/2026 (encerramento 21:40, horário da Bahia) |
| Ambiente | homologação: Estúdio `solutions-estudio` (schema `pts_hml`) e IAP `ia-propria-hml`. **Produção não alterada. Nenhum serviço novo contratado. Nenhum provedor pago ativado. MCP da Joana preservado.** PTS 1.2 sem alteração. |
| Versões | Estúdio: registro **v3** · `pts-hml` **v2.2** · `pts-agente-teste` **v4** · IAP **v0.1.4** (`d57623f`, D2) · contrato **ACION/1 + SELO-PTS/1.1** |

## 0. Resumo

1. Todos os achados abertos da OD 008 (E-M3, E-N1 a E-N8) foram corrigidos no registro v3, que está **aplicado** no banco de homologação.
2. O banco implantado é **reconstruível do zero** pelo SQL versionado. A impressão de todas as 41 funções e da estrutura bate com o banco real (D1-01.2 e D1-01.3 aprovados).
3. A assinatura do motor e a da IAP passaram a usar o **mesmo canônico** (SELO-PTS/1.1, número em decimal exato normalizado), confirmado contra o código do D2 executado.
4. As credenciais individuais foram geradas e cadastradas **sem exposição**. O token temporário foi revogado, com revogação comprovada, e as estruturas temporárias foram apagadas.
5. O agente `ia-propria` foi **ativado** em homologação, e o primeiro teste real motor → IAP → registro funcionou como previsto, sem provedor pago.

## 1. Entrega 1 — correções (registro v3)

| Achado | Correção | Prova |
|---|---|---|
| **E-M3** | Gatilho `tarefa_so_por_evento`: estado, trava, tentativas, reprovações da auditoria, custo, evidências, último teste, processamento e validade só mudam na transação que gravou o evento `seq` da tarefa. `tarefa_protegida`: seq = último evento e estado = último evento de estado. `evento_coerente`: evento só entra em sequência e com o hash certo. `conferir_cadeia` devolve `materializado_ok`. | D3 E3-01.16 ✔ · D1-03.8 ✔ · **real**: UPDATE direto de estado, trava, tentativas e custo bloqueado no banco implantado |
| **E-N1** | R-PTS-03 presa à entrega: vale o teste do revisor registrado depois do último `executada`. | D3 E3-01.10 ✔ |
| **E-N2** | Evidência só conta se for da tentativa atual (depois do último `em_execucao`). | D3 E3-01.11 ✔ · D1-03.7 ✔ |
| **E-N3** (decisão da Coordenação, R-PTS-09) | Reprovação da auditoria devolve a tarefa para correção **sem consumir tentativa de execução**. O controle é próprio (`reprovacoes_auditoria`), com limite de 3 (`limite_reprovacoes_auditoria`); no limite, trava (`limite_auditoria`) e abre decisão ao Renato, o que impede ciclo infinito. Uma aprovação pendente é fechada como `devolvida_auditoria`. | D1-03.1 a 03.4 ✔ · D3 E3-01.12 ✖ **esperado** (o teste do D3 pede que a tarefa fique em `executada`; a decisão manda devolver; a parte "não consome tentativa" passa) |
| **E-N4** | O SQL que só existia no banco agora está versionado (`pts_hml_v1_validade.sql`, `pts_hml_v2_faltantes.sql`). A ordem de reconstrução está em `supabase/ORDEM.txt`. | **D1-01.1, 01.2, 01.3 ✔**: reconstrução do zero = banco implantado (41/41 funções, colunas, restrições, índices e gatilhos). Impressão do implantado tirada às 00:31 UTC, depois da remoção do procedimento temporário. |
| **E-N5 / E-B2 / selo motor × IAP** | `_canon` do banco e o verificador do `pts-hml` v2.2 seguem o SELO-PTS/1.1 do D2 (§2.1). | D1-02 ✔ (contra o `canonico.ts` do D2 executado no Deno) · D3 I3-02.1 a 02.6 ✔ · **real** (§2.4) |
| **E-N6** | `config.humanos = ["renato.couto"]`: decisão humana só desses ids. | D3 E3-01.13 ✔ · D1-03.6 ✔ · **real**: `decidir` por "joana" → 403, estado inalterado |
| **E-N7** | O auditor independente nunca muda estado de tarefa; só registra teste. | D1-03.5 ✔ |
| **E-N8** | `pts_api('segredo_agente_teste')` não entrega mais a chave de selo do Estúdio. A nova operação `conferir_selo_estudio` faz o banco conferir e responder sim ou não. O `pts-agente-teste` v4 usa essa conferência. | D1-03.9 ✔ · **real**: retorno nulo para a chave do Estúdio |
| E-B3 / E-B4 (`mcp-estudio`) | `mcp-estudio` v3 e `mcp_estudio_v3.sql`: cota atômica reservada antes de executar e permissão por ferramenta. | **Preparado, NÃO aplicado.** Muda o conector que a Joana usa hoje; aguarda decisão do Renato e da Joana. O `mcp-estudio` implantado segue na versão 3 do painel, sem alteração nesta OD, e responde normalmente (401 OAuth sem login). |
| E-B5 | Só `solutions-estudio` e `ia-propria` criam tarefa pela API (intencional). Documentado em `API-HOMOLOGACAO.md`. | — |
| E-B6 | `motor-solutions` (Claude) continua manual e inativo, por custo. | — |

## 2. Entrega 2 — integração real

### 2.1 Assinatura comum: `JSON.stringify` × decimal exato normalizado

| | `JSON.stringify` (contrato v1.0, substituído) | **SELO-PTS/1.1** (adotado) |
|---|---|---|
| `4e-7` | `4e-7` | `0.0000004` |
| `1.50` | `1.5` | `1.5` |
| `1e21` | `1e+21` | `1000000000000000000000` |
| inteiro > 2^53 | arredondado pelo double | exato |
| `-0` | `0` | `0` |

O `JSON.stringify` passa o número por double e usa expoente, formas que o `jsonb::text` do PostgreSQL não gera. Por isso a mesma mensagem tinha dois canônicos. O decimal exato é gerado igual nos dois lados:

- no banco: `trim_scale(numeric)::text`, chaves `collate "C"`;
- na IAP e no `pts-hml`: `canonico.ts`, idêntico byte a byte (SHA-256 `4e11a6df…b2f1`).

Na entrada, quem recebe lê o texto preservando os literais numéricos (`lerPreservando`), e não `JSON.parse`. A IAP e o `pts-hml` aceitam também a forma `js` de emissores antigos; o motor emite só a normalizada.

### 2.2 Contrato comum

- Normativo: `ia-propria-solutions/contratos/acionamento-webhook-pts-1.2.md` (D2).
- Lado do Estúdio: `solutions-estudio/protocolo/CONTRATO-ACIONAMENTO-IAP.md` v1.1.
- Termos: modo único `webhook` → `ia-orquestrador/ia/v1/acionamento`; selo do emissor `solutions-estudio` k1; janela de 15 min; `Idempotency-Key: caixa-<item>-<tentativa>`; respostas 200/202, 401, 404, 413, 422, 423 e 503. O PTS 1.2 não muda.
- O PR #1 do D1 em `ia-propria-solutions` (contrato v1.0) foi fechado, substituído pelo contrato do D2.

### 2.3 Credenciais individuais — sem exposição

Condições do parecer da Joana e como cada uma foi cumprida:

| Condição | Cumprimento |
|---|---|
| Só os dois projetos de homologação | Token de escopo `ia-propria-hml` + `solutions-estudio`, conferido na tela de revisão do painel antes de criar. A leitura de teste foi feita só nesses dois; nenhuma chamada a produção. |
| Só segredos das Edge Functions | Única capacidade: "Edge function secrets — read and write". |
| Menor validade | 24 h (menor opção); usado e revogado em cerca de 10 minutos. |
| Nenhuma exposição | O Renato digitou o token direto no Vault pelo painel. Os valores foram gerados por `gen_random_bytes` dentro do banco e enviados direto à API de segredos. A API devolve só nomes e SHA-256. Nenhuma resposta guardada contém o token. |
| Revogação imediata e comprovada | Token apagado pelo Renato às 21:16 (horário da Bahia); a API passou a responder **401 "Invalid access token"** nos dois projetos. |
| Exclusão das estruturas temporárias | Segredo `sb_pat_od009` apagado do Vault (0 restantes); 3 funções temporárias removidas (0 restantes; migração `od009_remover_procedimento_temporario`). O SQL usado está versionado em `supabase/procedimentos/` como histórico, fora da `ORDEM.txt`. |

Resultado: 8 segredos na IAP (`ESTUDIO_PTS_URL`, `ESTUDIO_TOKEN_SERVICO`, `IA_SELO_CHAVE_ID`, `IA_SELO_SEGREDO`, `IA_JWT_SEGREDO`, `IA_CHAVES_SELO`, `IA_ORQ_PROJETOS=teste`, `IA_TETO_USD_DIA=0.50`) e `PTS_HMAC_IA_PROPRIA` no `pts-hml`, ambos com HTTP 201. No registro ficam só o SHA-256 do token e a chave `origem = env`. **Sem `IA_PRECOS` e sem chave de provedor.** A saúde da IAP responde: v0.1.4, configurada.

### 2.4 Testes integrados em homologação (reais)

| Teste | Resultado |
|---|---|
| Motor → agentes de teste v4 (TSK-20261212-OD9R01) | criada → atribuída → em execução → executada → em teste → aguardando aprovação; 12 eventos; cadeia, sequência e materialização íntegras; decisão de aprovação nº 16 aberta ao Renato. |
| **Motor → IAP real** (TSK-20261212-OD9I01, executor `ia-propria`) | O motor acionou o `ia-orquestrador` 3 vezes (00:13, 00:15 e 00:19 UTC, intervalo crescente). A IAP respondeu **422** (impedimento: modelo sem preço cadastrado, porque não há provedor pago) e gravou **uma** nota assinada pelo emissor `ia-propria`, aceita pelo `pts-hml` v2.2. Após a 3ª tentativa, abriu a decisão `agente_indisponivel` nº 20. Cadeia íntegra. Resultado **esperado** para a fase sem provedor. |
| E-M3, E-N6 e E-N8 no banco real | ✔ (ver §1) |
| MCP da Joana | `mcp-estudio` inalterado (sem deploy nesta OD) e respondendo. |

### 2.5 Testes automatizados (executados depois da aplicação; evidências da tentativa atual)

| Suíte | Base | Resultado |
|---|---|---|
| D1 OD 009 (`solutions-tests/homologacao/od009/testes-d1-od009`) | Estúdio `od009`, IAP `d57623f` | **17/17** (inclui D1-01.2/01.3 contra a impressão do implantado e D1-02.0, que fixa o SHA-256 do `canonico.ts` do D2) |
| D3 v2 sobre o registro v3 (`testes-estudio-v2-sobre-v3`, só o carregador muda) | idem | **28/30**: E3-01.12 (decisão E-N3) e E3-01.14 (compara com `JSON.stringify`, substituído pelo SELO-PTS/1.1) falham **conforme esperado**; I3-02.1 a 02.6 ✔ |

**Runner limpo do GitHub Actions** (`d1-od009`, run **49046283467**, 00:33 UTC, solutions-tests `fa8194d` + solutions-estudio `8a77435`, sem acesso à IAP privada — usa a cópia com SHA-256 fixado): D1 **17/17**; D3 e3 sobre o v3 **22/24** (as mesmas E3-01.12 e E3-01.14 esperadas).

Saídas completas da execução local, com data e commit: `solutions-tests/homologacao/od009/evidencias/execucao-final/`.

## 3. Custos (nada pago foi ativado nesta OD)

Câmbio: PTAX de venda de 04/12/2026, R$ 5,6934. A organização Supabase já está no plano Pro.

| Item | Situação | Previsão mensal |
|---|---|---|
| Projeto Supabase da IAP (`ia-propria-hml`) | autorizado pelo Renato e implantado pelo D2 | US$ 10 ≈ **R$ 57** |
| Modelo gpt-5.4-mini | **não ativado** | US$ 0,75 / 4,50 por milhão de tokens; homologação com cerca de 100 tarefas ≈ R$ 6 |
| Teto diário da IAP | `IA_TETO_USD_DIA = 0,50` já gravado | máximo ≈ R$ 85 |

Homologação típica: cerca de R$ 63/mês. Máximo com o teto: cerca de R$ 142/mês.

## 4. Pendências administrativas

**Renato**

1. Autorizar ou não o teste com provedor pago (até US$ 1, sugerido pelo D2) e o preço de referência do modelo.
2. Decidir sobre o `mcp-estudio` v3 (E-B3/E-B4), que muda o conector da Joana.
3. Decidir as tarefas de homologação em aberto: OD9R01 (nº 16), OD9I01 (nº 20, agente indisponível), B9KAXE, MOT001/002/007, SEG001/010, HMLA01, MOT003/MOT004.

**D2**

1. Ciclo automático da IAP: Vault `iap_token_ciclo`/`iap_url_funcoes` e cron do projeto da IAP.
2. `IA_PRECOS` com o preço atual (o exemplo usa US$ 0,25/2,00).
3. O-M1 (teto diário sob concorrência) antes de ligar o provedor.

**D3**

1. Auditoria independente desta entrega.
2. Ajustar E3-01.12 à decisão E-N3 e E3-01.14 ao SELO-PTS/1.1.

## 5. Onde está cada coisa

| Repositório | Ramo / commit | Conteúdo |
|---|---|---|
| `rf-sistemas/solutions-estudio` | `main` @ `f676d40` (PR #1, junção do `od009`) | SQL v3 e faltantes, `ORDEM.txt`/`ORDEM.md`, `pts-hml` v2.2 + `canonico.ts`, `pts-agente-teste` v4, `mcp-estudio` v3 (preparado), contrato v1.1, procedimentos de credenciais (histórico), este relatório |
| `rf-sistemas/solutions-tests` | PR **#3** `od009` (empilhado sobre o PR #2 do D3, que continua aberto e sob o controle do D3) | suítes D1 e D3-sobre-v3, impressões do implantado e do reconstruído, saídas das execuções finais, workflow `d1-od009` |
| `rf-sistemas/ia-propria-solutions` | `main` @ `d57623f` (D2) | contrato normativo `contratos/acionamento-webhook-pts-1.2.md` |
| Supabase `solutions-estudio` | migrações até `od009_remover_procedimento_temporario` | registro v3 aplicado; agente `ia-propria` ativo (webhook) |

## 6. Pendência final — `iap_token_ciclo` (12/12/2026, 22:00–22:11)

- O token do ciclo é assinado com `IA_JWT_SEGREDO`, que ninguém conhece (foi gerado no banco do Estúdio e enviado direto à API). Por isso o segredo foi **rotacionado** dentro do banco da IAP (`supabase/procedimentos/od009_token_ciclo_iap.sql`, bloco único, sem criar função ou tabela).
- Token temporário `od009-ciclo`: escopo **só `ia-propria-hml`**, só "Edge function secrets", 24 h (revisão: 1 capacidade, 1 projeto). Restrição conferida antes do uso: 200 na IAP (só nomes e SHA-256), **403 no Estúdio**.
- `IA_JWT_SEGREDO` novo gravado (HTTP 201); `iap_token_ciclo` gravado no Vault da IAP (JWT com as claims da seção C do script do D2, validade 1 ano).
- Ciclo agendado `iap-orquestrador-ciclo`: respostas **200** a cada minuto desde 01:09 UTC (`batimento: true`).
- Token apagado pelo Renato; revogação comprovada (**401 "Invalid access token"**); `sb_pat_ciclo` apagado do Vault. Vault da IAP: só `iap_token_ciclo` e `iap_url_funcoes`. Nenhuma resposta guardada contém valor de token.
- Nenhum provedor pago ligado (sem chave de provedor). Produção e MCP da Joana não tocados.
