# OD 009 — Integração real e consolidação · Desenvolvedor 1

| | |
|---|---|
| De | DESENVOLVEDOR 1 |
| Para | JOANA (Coordenação) · RENATO (Direção) |
| Ref | OD 009 (sequência da OD 008, parecer do D3 no solutions-tests PR #2, pacote `iap-homologacao-od008.zip` SHA-256 c7632fe7…031f5 conferido) |
| Data | 12/12/2026 |
| Ambiente | homologação (`pts_hml` no Supabase solutions-estudio). **Produção não alterada. Nenhum serviço contratado.** PTS 1.2 sem alteração. |
| Ramos | solutions-estudio `od009` · solutions-tests `od009` · ia-propria-solutions `od009-contrato-acionamento` (PR #1, para o D2) |

## 1. Entrega 1 — correções

| Achado | Correção | Prova |
|---|---|---|
| **E-M3** (parcial na OD 008) | Gatilho `tarefa_so_por_evento`: qualquer UPDATE que cite estado, trava, tentativas, reprovações da auditoria, custo, evidências, último teste, processamento ou validade só passa na transação que gravou o evento `seq` da tarefa (sem variável de sessão). `tarefa_protegida`: seq = último evento e estado = último evento de estado. `evento_coerente`: evento só entra em sequência e com o hash certo. `conferir_cadeia` devolve `materializado_ok`. | D3 E3-01.16 ✔ · D1-03.8 ✔ |
| **E-N1** | R-PTS-03 presa à entrega: o teste que vale é o do revisor registrado **depois** do último `executada`. | D3 E3-01.10 ✔ |
| **E-N2** | Evidência só conta se for da tentativa atual (depois do último `em_execucao`). | D3 E3-01.11 ✔ · D1-03.7 ✔ |
| **E-N3** (decisão da Coordenação) | Reprovação da auditoria devolve para correção (`corrigir`, `dados.origem = auditoria_independente`) **sem consumir tentativa de execução**. Contagem própria `reprovacoes_auditoria`, limite `limite_reprovacoes_auditoria = 3`; no limite trava (`limite_auditoria`) e abre decisão ao Renato. Em `aguardando_aprovacao`, a aprovação pendente é fechada como `devolvida_auditoria`. Teste aprovado da auditoria não muda nada. | D1-03.1 a 03.4 ✔ · D3 E3-01.12 ✖ **esperado**: o teste do D3 pede que a tarefa fique em `executada`, e a Coordenação decidiu que ela volta para correção; a parte "não consome tentativa" do mesmo teste passa (tentativas = 0) |
| **E-N4** | SQL que estava só no banco agora versionado: `pts_hml_v1_validade.sql` (revogar, revogar_vencidos, vencimento_no_log, expira_em) e `pts_hml_v2_faltantes.sql` (`_chamar`, `_env`, `_ev`, `_teste`, `_teste2`, cadastro dos agentes de teste, motor agendado). Ordem em `supabase/ORDEM.txt`. Antes do v3, a reconstrução do zero bateu com o banco implantado em **34/34 funções** (só `_canon` diferia por duas variáveis sem uso, substituída no v3) e em colunas, restrições, índices e gatilhos (MD5 idênticos). | D1-01.1 ✔ · D1-01.2/01.3 depois da aplicação |
| **E-N5 / E-B2** | `_canon` do banco = `canonico()` da IAP: números como no `JSON.stringify` (dígitos mínimos, `4e-7`, `1e+21`, `-0`→`0`, inteiros > 2^53 como no JS), chaves em ordem UTF-16. | D3 E3-01.14 ✔ · **I3-02.5 ✔** (o selo do motor com custo 4e-7 é aceito pela IAP original) · D1-02 ✔ · varredura de **100.000 números aleatórios, 0 diferenças** |
| **E-N6** | `config.humanos = ["renato.couto"]`; decisão humana só desses ids (no evento e no `decidir`). | D3 E3-01.13 ✔ · D1-03.6 ✔ |
| **E-N7** | O auditor independente não muda estado de nenhuma tarefa (nem das herdadas em que aparece como revisor); continua registrando teste. | D1-03.5 ✔ |
| **E-N8** | `pts_api('segredo_agente_teste')` não devolve mais a chave de selo do Estúdio. Nova operação `conferir_selo_estudio` (o banco confere e responde sim/não). `pts-agente-teste` **v4** usa a conferência. | D1-03.9 ✔ |
| E-B3 / E-B4 (mcp-estudio) | `mcp-estudio` **v3** + `mcp_estudio_v3.sql`: cota reservada antes de executar, atômica, item por item de lote (60 tools/call + 240 demais métodos por hora); permissão por ferramenta (`mcp_acessos.nivel` leitura/total + lista). Padrão `total` = Joana sem mudança de acesso. | **preparado, não aplicado**: muda o conector que a Joana usa hoje (produção) |
| E-B5 | Documentado: só `solutions-estudio` e `ia-propria` criam tarefa pela API (intencional). `API-HOMOLOGACAO.md` alinhado. | — |
| E-B6 | `motor-solutions` continua manual/inativo por decisão de custo (ver §3). | — |
| **Selo motor × IAP** | Resolvido pelo E-N5. | I3-02.1 a 02.5 ✔ |

**Evidências posteriores à execução.** As suítes rodam num runner limpo do GitHub Actions (`d1-od009`, run **49036492299**, 22:49 UTC): D1 14/14 + 2 aguardando a impressão do implantado; D3 sobre o v3 (sem a parte que usa a IAP privada) 23/24, só o E3-01.12 esperado. Local completo (com a IAP original): D3 sobre o v3 **28/30** (E3-01.12 esperado; I3-02.6 era a divergência de documentos, corrigida nesta OD — o teste passa quando o D2 aceitar o PR #1). Regressão da IAP (suíte v3 do D3, sem alteração): 88/92 — as mesmas O-M1 e O-B1 do parecer (o clone não tem as tags).

## 2. Entrega 2 — integração

- **Contrato comum:** `protocolo/CONTRATO-ACIONAMENTO-IAP.md` (SHA-256 43d86e84…7f88), mesmo arquivo em `ia-propria-solutions/contratos/` pelo PR #1 para o D2 validar. Modo único `webhook` → `ia-orquestrador/ia/v1/acionamento`; selo do Estúdio; janela 15 min; `Idempotency-Key`; tabela de respostas; canônico único; devoluções do revisor e da auditoria; sequência de ativação.
- **Cadastro:** agente `ia-propria` passa a `webhook`, sem endpoint e inativo (no v3). `INTEGRACAO-AGENTES.md` não manda mais usar `pts_envelope`.
- **Credenciais individuais:** `protocolo/CREDENCIAIS-PASSO-A-PASSO.md` — o Renato gera tudo no computador dele com o script da IAP e cola só nos painéis; o D1 recebe apenas a impressão SHA-256 do token.
- **Testes integrados:** motor do Estúdio → IAP original → registro → revisor → decisão humana → espelho, local, **5/5** (I3-02.1–02.5). **Real:** a IAP não está implantada; a bateria real fica para depois da autorização de custo (contrato §5, passo 5). No real, o motor × agente de teste v4 roda depois da aplicação do v3.

## 3. Custos previstos antes de ligar serviço pago (nada foi ativado)

Câmbio: PTAX de venda de 04/12/2026, R$ 5,6934 (última publicada encontrada). Organização Supabase "RF Logistica" no plano **Pro** (já pago).

| Item | Como é cobrado | Previsão mensal |
|---|---|---|
| Projeto Supabase da IAP (Micro) | US$ 0,01344/h por projeto | US$ 10 ≈ **R$ 57** |
| Modelo gpt-5.4-mini (OpenAI) | US$ 0,75 por milhão de tokens de entrada e US$ 4,50 de saída | por tarefa (até 3.000 entrada + 2.000 saída): até US$ 0,011 ≈ R$ 0,06. Homologação com 100 tarefas: ≈ **R$ 6** |
| Teto diário sugerido da IAP | `IA_TETO_USD_DIA = 0,50` (padrão do código: 5,00) | máximo US$ 15 ≈ **R$ 85** |
| Motor do Estúdio (Claude) | API paga | **não ativar** nesta fase |
| Auditoria automática do D3 | minutos do GitHub Actions | execuções atuais levam 25 a 40 s |

**Homologação típica: ≈ R$ 63/mês. Máximo com o teto sugerido: ≈ R$ 142/mês.**
Antes de ligar o provedor: o D2 corrige a O-M1 (teto diário sob concorrência) e cadastra `IA_PRECOS` com o preço atual (o exemplo do repositório ainda usa US$ 0,25/2,00).

## 4. Pendências

**Renato**
1. Confirmar no aparelho a aplicação do SQL v3 no banco de homologação (pedido do conector Supabase sem resposta às 19:41 e 19:44).
2. Autorizar (ou não) o custo da IAP (§3).
3. Decidir sobre o `mcp-estudio` v3 (E-B3/E-B4), que muda o conector da Joana.
4. Credenciais (`CREDENCIAIS-PASSO-A-PASSO.md`), token do GitHub do D3 (opcional).
5. Decisões em aberto no pts-hml: B9KAXE, MOT001/002/007, SEG001/010, HMLA01 (aguardando aprovação), MOT003/MOT004 (limite de tentativas).

**D2**: validar o PR #1; corrigir O-M1; `IA_PRECOS` atual; nome do arquivo de resultado por item (O-B4); publicar as tags (O-B1).

**D3**: retestar com o v3 aplicado; E3-01.12 a ajustar à decisão E-N3.

**D1, assim que o v3 for aplicado**: publicar o `pts-agente-teste` v4; tirar a impressão do implantado (D1-01.2/01.3); rodar a bateria real (motor → agentes de teste com o selo conferido pelo banco; E-M3, E-N6 no real); fechar este relatório; passar os ramos `od009` para o `main`.
