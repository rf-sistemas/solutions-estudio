# Registro central PTS 1.2 — API de homologação (OD 005)

Solutions Estúdio · 12/12/2026 · servidor `pts-hml v1` · protocolo **PTS/1.2 oficial** (sem alteração; ver `PTS-OFICIAL.md`, regras R-PTS-01 a R-PTS-11).

Ambiente **isolado de homologação**: grava só no schema `pts_hml` do banco do Estúdio, que não é exposto pela API REST pública. Não toca produção, não toca o Motor, não toca nenhum sistema de cliente. Envelope com `projeto.ambiente = "producao"` é recusado.

## Endereço

```
https://lxotkjkthjviuectamtl.supabase.co/functions/v1/pts-hml
```

Compatível com o cliente da IAP (`cliente_estudio.ts`): basta apontar a base para o endereço acima.

## Autenticação (dupla)

1. **Token de serviço** no cabeçalho `Authorization: Bearer <token>` — um por emissor. O banco guarda só o SHA-256 do token.
2. **Selo HMAC-SHA256** no corpo de todo POST (R-PTS-07): `integridade = {alg, emissor, chave_id, assinatura}`, assinatura sobre o JSON canônico do corpo sem o bloco `integridade` (chaves ordenadas recursivamente, `undefined` omitido — o mesmo `canonico()` da IAP). O selo tem de ser do mesmo emissor do token. Comparação em tempo constante.

| Emissor | Age como (campo `por`) | Projetos |
|---|---|---|
| `solutions-estudio` | orquestrador, joana, motor-solutions | sol, iap, mr, teste |
| `ia-propria` (Dev 2) | ia-propria, desenvolvedor-2 | iap, sol, teste |
| `auditoria` (Dev 3) | auditoria, desenvolvedor-3 | iap, sol, teste |
| `solutions-estudio-operador` | humano (Renato) — só pelo banco, sem token | sol, iap, mr, teste |

Tokens e chaves ficam no Vault do Supabase: `pts_hml_token:<emissor>` e `pts_hml_hmac:<emissor>:k1`. Nunca vão para repositório, chat ou e-mail.

## Rotas

| Método | Rota | O que faz | Respostas |
|---|---|---|---|
| GET | `/saude` | sinal de vida (sem token) | 200 |
| POST | `/pts/v1/tarefas` | cria tarefa (envelope PTS 1.2 completo, selado). Cabeçalho `Idempotency-Key` | 201 · 409 já existe (`idempotente: true` = mesmo conteúdo) · 422 schema/regras · 401 · 403 |
| GET | `/pts/v1/tarefas?estado=&projeto=` | lista (só projetos do emissor) | 200 |
| GET | `/pts/v1/tarefas/{id}` | envelope + todos os eventos + `proximo_seq` + conferência da cadeia de hash | 200 · 404 |
| POST | `/pts/v1/tarefas/{id}/eventos` e `/pts/v1/eventos` | `{tarefa, seq_esperada, por, em, evento, integridade}` | 201 · 409 fora de ordem (ou reenvio idêntico = `idempotente: true`) · 422 · 403 |
| GET | `/pts/v1/caixa` | trabalho pendente para os agentes do emissor (executar, auditar, corrigir) | 200 |
| POST | `/pts/v1/caixa/{id}/recebido` | confirma que pegou o item | 200 · 404 |
| POST | `/pts/v1/arquivos` | `{tarefa, nome, conteudo_base64, sha256, integridade}` — relatório, código, resultado de teste (até 5 MB) | 201 · 422 sha divergente · 413 |

Tipos de evento: `estado`, `teste`, `custo`, `modelos`, `evidencia`, `nota`.

## Garantias

- **Ordem e concorrência**: cada evento leva `seq_esperada` = próximo seq; a tarefa é travada (`FOR UPDATE`) — dois envios simultâneos do mesmo seq: um grava, o outro recebe 409.
- **Idempotência**: mesma chave + mesmo conteúdo = 409 com `idempotente: true` (o cliente trata como sucesso); mesma chave + outro conteúdo = 409 com erro.
- **Recuperação de falha**: o cliente lê `GET /tarefas/{id}` → `proximo_seq` e reenvia; nada é gravado pela metade (cada chamada é uma transação).
- **Relógio**: evento com `em` a mais de 15 min do relógio do servidor é recusado.
- **Histórico protegido**: `eventos`, `api_log` e `arquivos` não aceitam UPDATE, DELETE nem TRUNCATE (gatilho). Cada evento tem hash encadeado ao anterior (`conferir_cadeia`).
- **Limites**: 120 chamadas/min por emissor; 3 tentativas por tarefa; teto de US$ 2,00 por tarefa (configuráveis em `pts_hml.config`).

## Fluxo automático (orquestração)

```
atribuida ──► caixa do EXECUTOR (executar)
executada ──► caixa do REVISOR (auditar)          sem revisor ─► decisão do Renato
teste reprovado/parcial em em_teste ─► erro ─► atribuida + caixa do executor (corrigir, com as falhas)
   na 3ª reprovação ─► para em erro + decisão do Renato (limite_tentativas)
custo acima do teto ─► decisão do Renato (limite_custo)
aguardando_aprovacao (teste aprovado + evidência) ─► decisão do Renato (aprovacao)
aprovada / rejeitada / publicada ─► só humano (R-PTS-01)
```

O Renato só recebe **decisões**: aprovação, limite de tentativas, limite de custo e impedimentos.

## Regras aplicadas no servidor

R-PTS-01 (agente não aprova/publica, nem recebe permissão `publicar`), R-PTS-02 (revisor ≠ executor; executor não testa a própria entrega), R-PTS-03 (aprovação exige teste aprovado + evidência), R-PTS-04 (dado sensível só com processamento local/nenhum), R-PTS-05 (histórico em sequência), R-PTS-07 (selo), R-PTS-10 (auditoria independente precisa de `testes.suite` com repositório e commit), R-PTS-11 (peso = nível), além do JSON Schema PTS 1.2 (sha256 `9527deb7…a8a54a`).

## Joana (MCP)

O servidor `mcp-estudio v2` ganhou 7 ferramentas: `pts_tarefas`, `pts_tarefa`, `pts_caixa`, `pts_decisoes_pendentes`, `pts_criar_tarefa`, `pts_comentar`, `pts_pedir_decisao`. A Joana cria e distribui tarefas (projetos teste, sol, iap), acompanha e anota; não aprova, não rejeita, não cancela e não publica. As 16 ferramentas anteriores continuam iguais.

## Limite conhecido

O MCP não controla sessões de conversa de outras IAs. Cada agente (IAP, auditoria) precisa **consultar a própria caixa** (`GET /pts/v1/caixa`) por agendamento ou ao iniciar o trabalho — o registro distribui, mas não "empurra" mensagens para dentro de um chat.
