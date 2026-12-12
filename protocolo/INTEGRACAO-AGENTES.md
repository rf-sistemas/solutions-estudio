# Integração real dos agentes com o Solutions Estúdio — requisitos (OD 007, Entrega 3)

Versão: 12/12/2026 (atualizada na OD 009) · Registro: `pts-hml v2.1` + SQL v3 · Motor: `pts_hml.motor_ciclo()` (a cada minuto) · Protocolo: **PTS 1.2 oficial, sem alteração**.

## 1. Quem faz o quê

| Peça | Papel |
|---|---|
| **Registro** (`pts-hml`) | Guarda a tarefa e cada evento (estado, teste, custo, modelos, evidência, nota) com cadeia de hash. Não executa nada. |
| **Motor** (`motor_ciclo`) | Lê a caixa, **aciona o agente por HTTP**, confere se ele aceitou, repete com espera crescente, marca agente indisponível, cobra agente parado e abre decisão para o Renato. |
| **Agente** | Recebe o acionamento, trabalha e **registra o próprio progresso** no registro: início (`em_execucao`), progresso (`nota`), arquivos (`/pts/v1/arquivos`), evidências, custo, modelos e conclusão (`executada`). |
| **Revisor** | Recebe a entrega (`auditar`), testa e registra `teste` (aprovado → `aguardando_aprovacao`; reprovado → o registro devolve ao executor sozinho e conta uma tentativa). Desde a OD 009 o teste só vale se for registrado **depois** da entrega atual, e a aprovação exige evidência **da tentativa atual** (E-N1/E-N2). |
| **Auditoria independente (D3)** | Recebe aviso (`informar`) quando há entrega; registra só `teste` com `origem = auditoria_independente` e `suite` (R-PTS-09/10). Nunca executa, nunca revisa e nunca muda estado (E-N7). **Reprovação** (decisão E-N3 da Coordenação, OD 009): devolve a tarefa para correção (`corrigir`, `dados.origem = auditoria_independente`) **sem consumir tentativa de execução**; as reprovações da auditoria têm contagem própria (`reprovacoes_auditoria`, limite `limite_reprovacoes_auditoria = 3`) e, no limite, a tarefa trava (`limite_auditoria`) e vai ao Renato. |
| **Renato** | Só decide: aprovação, limite de tentativas, limite de custo, limite da auditoria, agente indisponível ou parado, impedimento. Só quem está em `pts_hml.config.humanos` decide em nome humano (E-N6). |

Registro de tarefa ≠ execução: a tarefa só anda quando o agente responde ao acionamento **e** grava os próprios eventos. Sem isso o motor marca o agente como parado.

## 2. Modos de acionamento

| Modo | Para quem | O que o motor envia | Resposta esperada |
|---|---|---|---|
| `pts_envelope` | **não usar para a IAP** (o `ia-tarefas` exige token desde a v0.1.2 e responderia 401). Fica só por compatibilidade | `POST {endpoint}/ia/v1/tarefas` com o envelope PTS 1.2 selado | `202` ou `409` |
| `webhook` | **IAP do D2** (`ia-orquestrador`, ver `CONTRATO-ACIONAMENTO-IAP.md`) e qualquer agente com endpoint HTTP | `POST {endpoint}` com `{tipo:"pts.caixa", item, motivo, agente, tentativa, dados, tarefa{…}, registro, em, integridade}` selado pelo Estúdio | `2xx` |
| `github_dispatch` | agente que roda no GitHub Actions (ex.: D3) | `repository_dispatch` `event_type=pts-caixa` com a mesma mensagem em `client_payload` | `204` |
| `manual` | humano ou agente sem endpoint | nada; o agente lê `GET /pts/v1/caixa` | — |

Cabeçalhos do motor: `X-PTS-Item` (id do item) e `Idempotency-Key: caixa-<item>-<tentativa>`. O agente deve tratar a repetição como a mesma ordem.
Falha (não 2xx, sem resposta em 120 s, DNS): nova tentativa em 1, 2, 4… min; na 3ª falha → agente `indisponivel` + decisão `agente_indisponivel`.
Parado: aceito mas sem nenhum evento além do prazo do agente → decisão `agente_parado`.

## 3. Autenticação (mesma para todos)

- **Entrada no registro:** `Authorization: Bearer <token do emissor>` + selo `integridade` HMAC-SHA256 sobre o JSON canônico (chaves ordenadas, sem `integridade`) — o `canonico()` da IAP.
- **Saída do motor:** a mensagem leva o selo do emissor `solutions-estudio` (`chave_id` `k1`). O agente confere com a chave de selo do Estúdio que ele guarda (na IAP: `IA_CHAVES_SELO = {"solutions-estudio":{"k1":"…"}}`).
- **Custódia (R-OBS-2):** cada credencial de agente é gerada e guardada por quem a usa. Para o D2 e o D3 a chave HMAC pode ficar **fora do banco**, como segredo da função `pts-hml` (`chaves.origem = 'env'`, `env_nome = PTS_HMAC_<EMISSOR>`), cadastrado pelo Renato no painel do Supabase; o banco guarda só o SHA-256 do token. Assim quem administra o banco (D1) não consegue agir como outro agente.
- As credenciais `ia-propria` e `auditoria` geradas pelo D1 foram **revogadas** em 12/12/2026.

## 4. O que falta para a IAP (D2) entrar em operação

O acionamento da IAP segue o **contrato comum** `protocolo/CONTRATO-ACIONAMENTO-IAP.md` (OD 009): modo `webhook` → `…/functions/v1/ia-orquestrador/ia/v1/acionamento`, selo do Estúdio, janela de 15 min e `Idempotency-Key`. Devoluções (revisor ou auditoria independente) chegam pelo mesmo caminho com `motivo = corrigir`. A sequência de ativação está na seção 5 do contrato. Resumo:

1. **Implantar a IAP** (projeto Supabase próprio do D2 — custo a autorizar pelo Renato; hoje não existe).
2. **Trocar as chaves, sem passar por mensagem** (contrato §4): o Renato gera com o script da IAP e cadastra os segredos; o D1 registra só o SHA-256 do token e a chave com `origem = env`.
3. **Ativar o agente** `ia-propria` em modo `webhook` com o endpoint do `ia-orquestrador` (contrato §2.4). Hoje ele está cadastrado em `webhook`, sem endpoint e inativo.
4. **Dados sensíveis:** tarefa com `dados_sensiveis = true` só aceita processamento `local`/`nenhum` (R-PTS-04). Sem servidor próprio de modelo, essas tarefas não vão para a IAP.

## 5. Auditoria independente (D3) no automático

- Agente `desenvolvedor-3`, modo `github_dispatch` em `rf-sistemas/solutions-tests` — **inativo** até existir um token do GitHub com permissão só de `contents:read` + `actions:write` nesse repositório, guardado no Vault como `pts_motor_github_token` (o Renato gera no GitHub; a API de segredos não é acessível a esta sessão).
- O workflow do D3 precisa escutar `on: repository_dispatch: types: [pts-caixa]`.

## 6. Motor do Estúdio (`motor-solutions`)

Cadastrado como `manual` e **inativo**: o Motor usa API paga (Claude). Acionar automaticamente gera custo — só com autorização e teto definidos pelo Renato.

## 7. Limites e configuração (`pts_hml.config`)

`limite_tentativas = 3` · `teto_usd_tarefa = 2.0` · `janela_relogio_min = 15` · `taxa_min_emissor = 120` · `taxa_min_anonimo = 60` · `motor_timeout_s = 120` · `projetos_hml = teste, sol, iap` · `agentes_auditores = auditoria, desenvolvedor-3` · `agente_auditoria = desenvolvedor-3`.
