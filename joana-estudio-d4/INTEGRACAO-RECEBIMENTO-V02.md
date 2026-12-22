# v5.3 · Integração do canal ao recebimento automático v0.2 ORIGINAL do D1 — D4 · Demanda nº 20

Ramo `claude/d4-integracao-recebimento-d1` (base df6805c, v5.2). PROPOSTA, **não aplicada**: nada foi implantado no HML nem
alterado no banco compartilhado. Tudo roda em Postgres 16 descartável, com dados fictícios.

Os componentes do D1 são usados **como estão nos commits** (lidos por `git show`; nada copiado nem reescrito):

| Componente | Repositório / ramo / commit | Arquivos |
|---|---|---|
| Recebimento automático v0.2 | solutions-estudio · `claude/d1-eventos-estudio` · f3e6a014292cc17420d39ff55c8e291afcdfc7ca | `supabase/prova/prova_eventos_v02.sql`, `prova_eventos_v02_agenda.sql`, `supabase/functions/mcp-eventos-prova/index.ts`, `nucleo.ts` |
| Trava SQL da ENTREGA | solutions-estudio · `claude/d1-maestro-ciclo` · 63a50e37a6c06defe05c326afe8b12102cf6c0a3 | `protocolo/maestro/ciclo/sql/entrega_obrigatoria.sql`, `protocolo/maestro/ciclo/entrega.mjs` |
| Escopo do Registro (D7), usado pela trava | `da249c4` | `registro-agentes/escopo.json` |

O disparador 0.3 **não** é usado. A primeira tentativa, feita sobre o disparador, foi descartada por ordem da Joana.

## 1. Como o canal se liga ao v0.2

O v0.2 do D1 (MCP Events) funciona assim:

1. Assina o evento `solutions.estudio.mensagem` para a Joana. A assinatura vale no máximo 24 h e é renovável.
2. A cada minuto, a agenda `eventos-estudio` emite os eventos de `pedido` e `mensagem_solicitante` lidos de `estudio_joana.eventos`.
3. Entrega cada evento ao callback com assinatura Standard Webhooks (HMAC). O evento leva só referências, sem texto.
4. Tenta de novo com espera exponencial, até 5 tentativas. Nunca tenta de novo depois de 410 ou 413.
5. A Joana lê o texto com `estudio_mensagem` e confirma com `estudio_confirmar`.

O canal **só lê** as tabelas do D1. Nenhum `insert`, `update` ou `delete` em `prova_eventos` (prova V00).

## 2. Confirmação técnica de recebimento, separada da resposta definitiva

- **Quando nasce:** quando o v0.2 entrega com HTTP 2xx o evento de uma mensagem, a mensagem ganha a confirmação técnica.
  - A hora registrada é a da entrega (`envios.entregue_em`).
  - Isso gera, na conversa do solicitante, o evento `recebimento_confirmado` com o texto "Confirmação automática: sua mensagem chegou ao canal da Joana. Ainda não é a resposta dela; a resposta definitiva vem aqui, em seguida." (texto da v5.4; na v5.3 era "Recebemos sua mensagem. A Joana vai responder em seguida."). **v5.5: o evento deixou de existir — a confirmação fica só no registro interno (`recebimento.confirmado_em`/`confirmacao_origem`); ver `V55-AJUSTE-JOANA.md`.**
- **O que não muda:** a confirmação não altera a situação da mensagem. A mensagem continua `pendente` na caixa da Joana, não conta como
  resposta e não satisfaz o `responde_a`.
- **Prevenção de duplicidades, preservada:**
  - A confirmação é uma só por mensagem: fonte única `recebimento_confirmado:<evento>` e linha travada.
  - A trava cobre reentrega, nova tentativa depois de 503, duas assinaturas e dois recebedores ao mesmo tempo (provas V03–V05, V07-B, R11).
  - A confirmação, depois de gravada, não muda (gatilho).
  - Mensagem já respondida: a confirmação é dispensada. Aviso interno: 422.
- **Confirmação manual:** a operação `recebimento_confirmar` (só com o login MCP da Joana, CV-2) serve ao recebedor do pacote. Ela é
  usada quando o v0.2 não está ativo.
  - `recebedor-joana.mjs` confirma antes de decidir. A opção `confirmar: false` desliga isso.
- **Quando é calculada:** a confirmação é derivada na leitura, quando roda a conversa do solicitante, a caixa da Joana ou a sincronização.
  Não há agenda nova.

## 3. Fonte de leitura do D5: `public.estudio_joana_monitor(tolerancia_min)` — contrato `estudio_joana.monitor/1`

A função só lê. A projeção é fechada: sem texto, sem pessoa, sem URL, sem segredo. Quem executa: `service_role` e o papel **sem login**
`estudio_monitor_leitura`. Para o D5 ler, o Renato concede esse papel a um login de leitura, se decidir. Anon e authenticated não
executam a função; a conferência I-1 aborta a aplicação se executarem.

| Pedido do D5 | Campo | Origem no v0.2 |
|---|---|---|
| validade da assinatura | `assinatura.valida`, `valida_ate`, `horas_restantes`, `verificada_em`, `ativas`, `canceladas` | `prova_eventos.assinaturas` (`refresh_before`, `verificada_em`, `cancelada_em`) |
| situação da agenda | `agenda.existe`, `ativa`, `periodicidade` | `cron.job` `eventos-estudio` |
| última execução bem-sucedida | `ultima_execucao_ok.agenda` (rodada `succeeded`), `ultima_execucao_ok.ultima_entrega_2xx` | `cron.job_run_details`, `envios.entregue_em` |
| horário da última verificação | `ultima_verificacao.em`, `fim`, `resultado` | `cron.job_run_details` (última rodada) |
| (extra) envios e caixa | `envios.aguardando`, `esgotados`, `esgotados_sem_resposta` · `caixa.pendentes`, `sem_confirmacao`, `sem_confirmacao_ha_mais_de_10_min` | `envios` e `estudio_joana.recebimento` |

O campo `situacao` vale `ok`, `atencao` ou `parado`, sempre com os `motivos`.

- **`parado`** em qualquer destes casos:
  - não há assinatura válida;
  - a agenda não existe ou está inativa;
  - a última verificação é mais antiga que a tolerância (5 min por padrão).
- **`atencao`** em qualquer destes casos:
  - a assinatura vence em menos de 2 h;
  - a última verificação falhou;
  - há evento esgotado com a mensagem ainda sem resposta;
  - há mensagem sem confirmação técnica há mais de 10 min.

## 4. Compatibilidade com o v0.2

Resultado: **compatível**. As lacunas do v0.2 são cobertas pela caixa do canal (`recebimento/1`), que não depende de evento:

| Lacuna do v0.2 | Efeito | Cobertura |
|---|---|---|
| Não emite `correcao_solicitada`, que exige resposta | não há aviso imediato | a caixa entrega a mensagem; o monitor mostra a mensagem sem confirmação técnica |
| Só emite o que nasceu depois da assinatura e nas últimas 24 h | mensagem anterior sem evento | a caixa entrega (V07) |
| Esgotado depois de 5 tentativas, ou depois de 410/413 | sem nova tentativa | a mensagem segue na caixa; o monitor avisa (V06) |
| Duas assinaturas ou reentrega | o mesmo evento chega duas vezes | uma confirmação só (V04, V05) |

Os demais pontos também foram conferidos:
- o HMAC confere sobre o corpo bruto;
- `estudio_mensagem` lê o texto pela porta do canal;
- `estudio_confirmar` marca `confirmado_em`;
- a volta do D1 (`_volta` e P0) roda com o canal presente (V10).

## 5. Validação da trava SQL original do D1 para o padrão ENTREGA (`testes/trava-entrega.test.mjs`, 8/8)

### Como foi montada

- A função `pts_hml.d1_entrega_motivo` é aplicada byte a byte, conforme o commit.
- O trecho comentado pelo D1 é descomentado literalmente e encaixado onde ele indica, logo depois da conferência de ordem encerrada da op
  `fase`. Isso foi feito numa cópia de laboratório da Central.
- O escopo usado é o do Registro do D7.

### Resultados

- **Regras E-1 a E-5:** 25 casos passam pela op real. Uma recusa devolve 422 com o motivo do D1; nada é gravado e a ordem segue em execução.
- **Contraprova:** sem a trava, os mesmos casos entram.
- **Paridade tripla:** a trava SQL, o `conferirConclusao` com o `lerEntrega` do D1 e o leitor M-1 do canal (sobre o que fica gravado)
  dão o mesmo resultado em todos os casos.
- **Fluxo preservado:**
  - o impedimento, o auditar com PARECER e o revisar não exigem a linha;
  - ordem encerrada continua 409;
  - a volta (Central original e `drop` da função) não muda nenhuma atividade gravada.

### Achados (recomendações ao D1 e à Central; o código do D1 não foi alterado)

- **F-1 (corte de 2000 caracteres).** A trava confere `p->>'detalhe'` inteiro, mas `_fase` grava `left(detalhe, 2000)`. Uma linha
  ENTREGA depois do caractere 2000 é aceita e some do registro: o laço não a lê e o solicitante vê "andamento".
  *Ajuste sugerido:* conferir `left(p->>'detalhe', 2000)`. Provado que isso fecha o furo.
- **F-2 (escopo ausente).** `pts_hml.config 'registro_escopo'` não existe. Sem essa chave, **toda** conclusão de executar é recusada
  (E-4, falha fechada). É pré-requisito da implantação: carregar o `escopo.json` do Registro, por commit revisado.
- **F-4 (caminho por fora da trava).** O trecho fica só na op `fase` de `pts_central`. A `pts_central_v57('credencial_registrar')`,
  também do `service_role`, grava `conclusao` por `_fase` e conclui um executar sem ENTREGA.
  *Ajuste sugerido:* conferir também nesse caminho, ou num gatilho de `ordem_atividade` que chame a mesma função do D1.
- **F-5 (lado D4, já corrigido).**
  - O leitor M-1 da v5.2 só aceitava a forma exata da linha. A trava do D1 aceita espaços e tabs entre os campos e conclusão em CRLF.
  - Uma entrega aceita pela trava virava "andamento" para o solicitante.
  - A v5.3 lê com a mesma forma do D1 e pega a última linha, como o laço (TE-2).
  - Fica uma nota: o leitor de PARECER do D3 ainda não aceita CRLF.

## 6. Testes, mutações e volta

- **Bateria:** 150/150 (d4), 86/86 (d4v16), 86/86 (d4v16sem). Ver `evidencias/saida-testes-v53.txt`. tsc sem erros
  (`evidencias/saida-tsc-v53.txt`).
- **Suítes novas:** `testes/integracao-eventos-v02.test.mjs` (V00–V10 e V07-B), `testes/trava-entrega.test.mjs` (TE-0..TE-4, F-1, F-2, F-4) e R11
  em `testes/recebimento.test.mjs`.
- **Mutações:** 207/207 mortas, com os controles C00–C05 sãos. Ver `evidencias/saida-mutacoes-v53.txt`.
  - O bloco v5.3 tem S123–S143 e J65–J66, mais o controle C05.
  - S144 (fonte não única) é equivalente, como a S111: a trava da linha e o gatilho vêm antes.
- **Volta v5 → v4:** `sql/d4_joana_estudio_volta_v5_para_v4.sql` (v4 byte a byte, sha256 604090d1…) também apaga
  `_confirmar_recebimento`, `_confirmar_pelos_eventos` e `estudio_joana_monitor`.
  - As colunas `recebimento.confirmado_em` e `confirmacao` ficam, assim como o papel sem login. Nenhum dado se perde (V03).
- **Volta completa:** `sql/d4_joana_estudio_volta.sql` também apaga o monitor.
