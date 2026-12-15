# Central · fila por agente e comunicação bidirecional (proposta da ordem ORD-20261214-SEW4K2EM; correções e SQL v5.11 da ORD-20261215-Z22CPK2T)

Homologação. **Nada aqui está implantado nem ligado.** É código de referência com testes isolados, num ramo próprio
(`entrega/ord-20261214-sew4k2em`), para a auditoria do D3. Não altera `main`, `od015`, banco, canais, credenciais nem despesas.

## O que tem
| Arquivo | O quê |
|---|---|
| `fila-core.mjs` | fila por agente: exclusão mútua (F1), liberação após conclusão/impedimento/prazo só com o token da trava (F2), retry limitado com espera 1-2-4 min (F3), idempotência na entrada e nas fases (F4), limites preservados — janela ≤ 12 h, teto por agente desde o início da janela, intervalo mínimo, retomada 1x isenta do intervalo e contando no teto, validade ≥ 25 min, teto financeiro US$ 0 por padrão que a janela só pode apertar (F5), recusa nunca silenciosa (F6), eventos com cadeia de hash (F7). |
| `comunicacao-core.mjs` | mensagens central↔agente nos dois sentidos: id determinístico (C1), confirmação só do destinatário com reenvio limitado e `sem_confirmacao` no fim (C2), resposta só depois da confirmação e sempre com a referência PTS `{tarefa, seq, evento}` (C3), ambos os sentidos (C4), histórico com cadeia de hash (C5). |
| `painel-eventos.html` | painel estático: abre um JSON escolhido no aparelho (eventos da fila, ou a resposta `ordens` da ponte já aberta com `agente.mjs ler`) e confere a cadeia de hash no navegador. Não chama rede. **Não publicado.** |
| `teste/*.test.mjs` | 19 testes da SEW4K2EM (F3 com teto 2/intervalo 10, nota 108) + 8 das correções A1–A9 (`correcoes-d3.test.mjs`), `node:test`, sem rede. |

Rodar: `node --test central/teste/*.test.mjs` (Node 22). Suíte completa com a SQL v5.11 (PG16) e Deno: `supabase/testes/v5_11/rodar.sh`.

## ORD-20261215-Z22CPK2T (parecer D3 nota 108)
O núcleo ganhou A1 (teto financeiro inválido → 422, falha fechada), A2 (intervalo só aperta), A3 (falha do /fire não consome teto nem
intervalo), A4 (fase repetida em ordem encerrada só com o token que encerrou), A5 (`ancora` no início da cadeia; `conferirCadeia(lista, ancora)`),
A8 (pergunta igual repetível depois de encerrada; `chave` explícita) e o modo `token: "agente"` (A9: a sessão reivindica a trava; é o modo da SQL).
A integração SQL é a `supabase/pts_hml_v5_11_central_fila.sql`; ver `docs/acionamento/ord-20261215-z22cpk2t.md`.

Conferido nesta sessão: os 19 testes passam; o painel, aberto no Chromium local, conferiu como **íntegra** a cadeia de eventos gerada pelo `fila-core.mjs`
(o hash do navegador bate com o do Node) e listou a resposta real da ponte `20261214232330-1d9f6b-ordens` (3 ordens, 1 válida, 2 vencidas).

## Como isto se liga à central SQL (od015, v5.7–v5.10) — proposta, não aplicada
| Núcleo | Central hoje | Mudança proposta |
|---|---|---|
| trava por agente (F1) | `central_acionar` não olha se o agente já tem ordem `acionada/recebida/em_execucao` | tabela `pts_hml.central_travas(agente pk, ordem, token_sha256, desde)` + `select … for update` no acionar; recusa vira espera registrada |
| token da trava (F2) | a fase é aceita de qualquer sessão do emissor dono | a fase leva o token (só o SHA-256 no banco); conclusão/impedimento apaga a trava na mesma transação |
| retry (F3) | `acionamento_falhou` + reacionamento 1x | contador por ordem `tentativas_canal`, `proxima_em` com espera 1-2-4 min, impedimento na 3ª |
| idempotência (F4) | código único da ordem | cabeçalho/arquivo com `Idempotency-Key = <ordem>-t<n>`; fase repetida devolve 200 sem nova linha |
| espera por intervalo (F6) | C1 da v5.10 transforma em impedimento | dentro da janela, intervalo vira `aguardando` (um evento por espera), e só impede se a espera deixar a ordem com < 25 min — **decisão para o D3/Renato** |
| comunicação (C1–C5) | nota na tarefa (`/pts/v1/tarefas/:id/eventos`) sem confirmação | tabela `pts_hml.mensagens` + rotas `POST /pts/v1/mensagens`, `/:id/confirmar`, `/:id/responder` (resposta exige seq real da tarefa, conferida no registro) |

## Riscos
- R1: núcleo em memória; a versão SQL precisa da mesma semântica com transação e `for update` — divergência entre os dois é o maior risco. Mitigação: reusar estes testes como especificação da suíte SQL.
- R2: a troca de "intervalo = impedimento" (v5.10 C1) por "intervalo = espera registrada" muda comportamento auditado; não aplicar sem parecer do D3.
- R3: o token da trava passa a ser segredo da sessão do agente; se vazar no relatório, outra sessão poderia concluir a ordem. Guardar só o SHA-256 no banco e nunca escrever o token em nota.
- R4: o prazo de execução (90 min sem sinal) pode impedir ordem longa legítima; o agente precisa mandar `sinal` (nota de progresso).
- R5: o painel lê arquivo decifrado; o arquivo da resposta da ponte tem conteúdo de ordens — abrir só no aparelho do operador.

## Pendências (não feitas nesta entrega)
- P1: migração SQL e rotas no `pts-hml` (dependem do `od015`, que esta rotina não pode alterar) e suíte SQL isolada.
- P2: o painel ler eventos ao vivo exige rota de leitura autenticada — não criada (seria ampliar acesso).
- P3: autorização 24 h revogável: só proposta, ver `docs/acionamento/proposta-autorizacao-24h.md` (não ativada).
- P4: diagnóstico da integração D2: `docs/acionamento/diagnostico-d2.md` (só leitura do repositório; **integração não comprovada**).
