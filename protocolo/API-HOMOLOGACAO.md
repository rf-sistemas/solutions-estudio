# Registro central PTS 1.2 — API de homologação (OD 005)

Solutions Estúdio · 12/12/2026 · servidor `pts-hml v2.1` (OD 007) · protocolo **PTS/1.2 oficial** (sem alteração; ver `PTS-OFICIAL.md`, regras R-PTS-01 a R-PTS-11).

Ambiente **isolado de homologação**: grava só no schema `pts_hml` do banco do Estúdio, que não é exposto pela API REST pública. Não toca produção, não toca o Motor, não toca nenhum sistema de cliente. Envelope com `projeto.ambiente = "producao"` é recusado.

## Endereço

```
https://lxotkjkthjviuectamtl.supabase.co/functions/v1/pts-hml
```

Compatível com o cliente da IAP (`cliente_estudio.ts`): basta apontar a base para o endereço acima.

## Autenticação (dupla)

1. **Token de serviço** no cabeçalho `Authorization: Bearer <token>` — um por emissor. O banco guarda só o SHA-256 do token.
2. **Selo HMAC-SHA256** no corpo de todo POST (R-PTS-07): `integridade = {alg, emissor, chave_id, assinatura}`, assinatura sobre o JSON canônico do corpo sem o bloco `integridade` — **SELO-PTS/1.1**: chaves em ordem de ponto de código, **só chaves ASCII** (OD 011, E-N9: corpo com chave fora do ASCII é recusado com 422), número como **decimal exato normalizado** (`4e-7` → `0.0000004`, `1.50` → `1.5`), conferido sobre o texto recebido; o `pts-hml` aceita também a forma `JSON.stringify` de emissores antigos. Regra completa em `CONTRATO-ACIONAMENTO-IAP.md` §2.2 e no contrato normativo do D2. O selo tem de ser do mesmo emissor do token. Comparação em tempo constante.

| Emissor | Age como (campo `por`) | Projetos | Cria tarefa pela API? |
|---|---|---|---|
| `solutions-estudio` | orquestrador, joana, motor-solutions | sol, iap, teste | sim |
| `ia-propria` (Dev 2) | ia-propria, desenvolvedor-2 | iap, sol, teste | sim (emissor revogado até a troca de chaves) |
| `d3-hml` (Dev 3, até 19/12/2026) | desenvolvedor-3 | teste | **não** — só eventos (teste, evidência, nota) |
| `teste-executor` / `teste-revisor` | exec-teste / rev-teste (agentes de teste do Estúdio) | teste | não |
| `solutions-estudio-operador` | humano — só os ids de `pts_hml.config.humanos` (hoje `renato.couto`), só pelo banco | sol, iap, teste | — |
| `auditoria` | revogado em 12/12/2026 (R-OBS-2) | — | — |

**Quem cria tarefa (E-B5, OD 009):** o esquema PTS 1.2 oficial só aceita `integridade.emissor` = `solutions-estudio` ou `ia-propria` na criação. É intencional: a auditoria independente, os agentes de teste e a Joana (pela ponte `pts_hml_joana`, que cria em nome de `solutions-estudio`) não criam tarefa pela API. O projeto `mr` saiu do escopo de homologação (E-M8/E-M10).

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
| POST | `/pts/v1/agentes/batimento` | sinal de vida dos agentes do emissor (selado) | 200 |
| GET | `/pts/v1/agentes` | situação dos agentes do emissor no motor | 200 |
| POST | `/pts/v1/arquivos` | `{tarefa, nome, conteudo_base64, sha256, integridade}` — relatório, código, resultado de teste (até 5 MB) | 201 · 422 sha divergente · 413 |

Tipos de evento: `estado`, `teste`, `custo`, `modelos`, `evidencia`, `nota`.

## Mudanças da v2 (OD 007)

- **E-A1:** `cancelada` só pelo humano; `erro` só pelo executor (durante a execução) ou pelo orquestrador.
- **R-OBS-1:** ator, papel e regra são conferidos **antes** do seq — sonda sem permissão recebe 403 e não aprende o próximo seq.
- **E-M1:** criações concorrentes serializadas (trava por id e por chave): 1×201, o resto 409, nenhum 5xx.
- **E-M2:** contador atômico por emissor (120/min) e por IP sem token (60/min), antes de qualquer processamento → `429` com `Retry-After`; falha de banco → `503` com `Retry-After`, nunca 500.
- **E-M5:** a tarefa nasce só com o histórico `[criada]` ou `[criada, atribuida]` e com atores que o emissor pode usar.
- **E-M6/E-M7:** atingido o limite de tentativas ou o teto de custo, a tarefa fica **travada** (`423`) até a decisão do Renato.
- **E-M8/E-M10:** só os projetos `teste`, `sol` e `iap` entram na homologação (projeto de cliente fora).
- **E-B1 e afins:** base64, data, seq, custo e corpo inválidos → `4xx`.
- **R-PTS-08:** permissão vencida bloqueia o agente. **R-PTS-09:** auditor não é executor nem revisor. **R-PTS-10:** só a auditoria usa `origem = auditoria_independente`, sempre com `suite`.
- Tarefas, decisões e itens da caixa não se apagam; campos de origem não mudam. Arquivo deduplicado só dentro da mesma tarefa.
- Custódia: a chave HMAC de um emissor pode ficar fora do banco (segredo da função, `origem = env`).
- Motor de automação: ver `INTEGRACAO-AGENTES.md`.

## v2.1 (OD 007, mesmo dia)

- O servidor deixou de abrir conexão própria com o Postgres: todo acesso passa pelo pool do PostgREST, numa única função `public.pts_api` (só `service_role`). Sob rajada a conexão direta prendia até ~85 s e virava 504/500; agora a rajada pública de 130 chamadas dá 60×401 + 70×429 e 0×5xx (GitHub Actions `od007-validacao`, execução 49021875406).
- Contrato, rotas e respostas iguais à v2.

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
aguardando_aprovacao (teste aprovado depois da entrega + evidência da tentativa) ─► decisão do Renato (aprovacao)
aprovada / rejeitada / publicada ─► só humano (R-PTS-01)
```

O Renato só recebe **decisões**: aprovação, limite de tentativas, limite de custo e impedimentos.

## Regras aplicadas no servidor

R-PTS-01 (agente não aprova/publica, nem recebe permissão `publicar`), R-PTS-02 (revisor ≠ executor; executor não testa a própria entrega), R-PTS-03 (aprovação exige teste aprovado do revisor registrado depois da entrega atual + evidência da tentativa atual — E-N1/E-N2, OD 009), R-PTS-04 (dado sensível só com processamento local/nenhum), R-PTS-05 (histórico em sequência), R-PTS-07 (selo), R-PTS-10 (auditoria independente precisa de `testes.suite` com repositório e commit), R-PTS-11 (peso = nível), além do JSON Schema PTS 1.2 (sha256 `9527deb7…a8a54a`).

## Joana (MCP)

O servidor `mcp-estudio v2` ganhou 7 ferramentas: `pts_tarefas`, `pts_tarefa`, `pts_caixa`, `pts_decisoes_pendentes`, `pts_criar_tarefa`, `pts_comentar`, `pts_pedir_decisao`. A Joana cria e distribui tarefas (projetos teste, sol, iap), acompanha e anota; não aprova, não rejeita, não cancela e não publica. As 16 ferramentas anteriores continuam iguais.

## Limite conhecido

O MCP não controla sessões de conversa de outras IAs. Cada agente (IAP, auditoria) precisa **consultar a própria caixa** (`GET /pts/v1/caixa`) por agendamento ou ao iniciar o trabalho — o registro distribui, mas não "empurra" mensagens para dentro de um chat.

## OD 009 — registro v3 (SQL `pts_hml_v3.sql`)

- **E-M3:** estado, seq, custo, evidências, último teste, processamento, tentativas, reprovações da auditoria, trava e validade da tarefa só mudam na mesma transação em que um evento da tarefa é gravado; o estado materializado é sempre o do último evento de estado. Eventos só entram em sequência e com o hash certo. `conferir_cadeia` devolve também `materializado_ok`.
- **E-N3 (decisão da Coordenação):** reprovação da auditoria independente devolve para correção sem consumir tentativa de execução; contagem própria com limite (`limite_auditoria`).
- **E-N5:** canônico do banco = canônico da IAP (SELO-PTS/1.1, número em decimal exato normalizado; ver acima).
- **E-N6:** decisão humana só por quem está em `config.humanos`.
- **E-N7:** o auditor independente não muda estado de nenhuma tarefa, nem das herdadas em que ainda aparece como revisor.
- **E-N8:** a chave de selo do Estúdio não sai do banco; `pts_api('conferir_selo_estudio')` confere o selo de uma mensagem do motor.
- Reconstrução completa do banco: `supabase/ORDEM.txt` (E-N4).

## OD 011 — rotas e regras novas (pts-hml v2.3, registro v4)

- `POST /pts/v1/decisoes/{id}` — **decisão humana**. Autenticação: `Authorization: Bearer <sessão do Supabase Auth>` do operador (não é token de agente). Só o login mapeado em `config.humanos_email` (hoje: renato.couto) e ativo em `operadores` decide. Corpo `{ "resultado": "aprovada|rejeitada|cancelada|liberar_nova_tentativa", "motivo": "..." }`. O servidor sela a decisão com a **âncora** (HMAC-SHA256 com chave derivada da chave de serviço do projeto — fora do banco) e grava pelo `pts_hml.decidir(..., ancora)`. Respostas: 201, 401 (sem login), 403 (login que não decide), 409 (decisão fechada), 422.
- `GET /pts/v1/tarefas/{id}/conferir` — cadeia de hash, sequência, materialização, **transições** e **âncoras das decisões humanas** (conferidas com a chave externa). `integra = true` só se tudo confere.
- Corpo com **chave fora do ASCII** → 422 (E-N9).
- Evento de humano por `POST .../eventos` → 403 (decisão só pela rota acima).
- `nota` com `"para": "<executor|revisor>"` → item `informar` na caixa do destinatário (comunicação entre agentes, PTS 1.2).
- Revisor e executor de uma tarefa precisam ser de **emissores diferentes** (R-PTS-02 reforçada).
