# Teste automático completo Renato ↔ Joana (recebimento automático do D1) · D8 · 21/12/2026

**O que é:** o roteiro e os instrumentos para provar, no HML, os 6 cenários do recebimento automático, **assim que a ativação do D1 terminar**.
**O que não é:** nenhuma implantação, nenhuma escrita no HML, nada do Motor, nenhuma despesa. Os instrumentos são só leitura (prova I10).
**Sem duplicar:** o evento, o ciclo, as ferramentas `estudio_mensagem`/`estudio_confirmar` e as novas tentativas são do D1 (`claude/d1-eventos-estudio` @`f3e6a01`, núcleo @`3ff0307`). O canal, a conversa e `estudio_responder` são do D4 (@`9835cf8`, banco `estudio_joana/4`). Aqui só se **mede**.

## 1. Onde a ativação está (conferido agora, só leitura)

| Passo do D1 | Situação no HML | Como foi conferido |
|---|---|---|
| 1. SQL v0.2 | **feito** (md5 `ada73bd4…`, ciclo existe, pg_net 0.20.4) | `prontidao.sql` itens 1–3 |
| 2. Edge `mcp-eventos-prova` v0.2 | **feito** (saúde `v0.2`, 401 sem token, `/despachar` falso 403, metadados OAuth) | `sonda-eventos.sh` S1–S4 PASS |
| 3. Joana assina `solutions.estudio.mensagem` na conversa da P0 | **pendente** (0 assinaturas) | `prontidao.sql` itens 6–7 |
| 4. Agenda `eventos-estudio` (1 min) | **pendente** (ausente) | `prontidao.sql` itens 4–5 |

Saídas: `saidas/automatico/hml-prontidao-20261221.json`, `hml-sonda-eventos-20261221.txt` e `EVIDENCIAS-HML-ANTES-DA-ATIVACAO.md` (veredito INCOMPLETO, como esperado).

## 2. Instrumentos

| Arquivo | Para quê | Onde roda |
|---|---|---|
| `prontidao.sql` | 12 itens: SQL do D1, ciclo, pg_net, agenda ativa e rodando, **1 só** assinatura do evento com prazo > 1 h, login da Joana, contrato do D4, cadeia íntegra, envios presos, Motor sem autorização | SQL editor do Supabase ou conector (`execute_sql`) |
| `acompanhar.sql` | uma linha por mensagem do Renato: t0 mensagem → t1 evento criado → t2 entregue → t3 leitura → t4 resposta na conversa → t5 confirmação; segundos de cada etapa; os 6 cenários (`ok`, `aguardando`, `atencao`, `falha`, `fora`) e os códigos de falha | idem; janela por `set_config('d8.desde', …)` |
| `logs-hml.sql` | L1: despachos e chamadas do ChatGPT no servidor de eventos; L2: `mcp-estudio` e a tela buscando a conversa (`GET 200`) | conector (`query_logs`) |
| `sonda-eventos.sh` | S1–S4 do servidor de eventos sem login e sem efeito; `--com-estudio-joana` repete F3–F8 (só se a função mudar) | qualquer terminal |
| `relatorio.mjs` | transforma as saídas (JSON puro ou o texto do conector) em `EVIDENCIAS.md` com veredito, tabela por mensagem, tempos (mín./mediana/máx.) e códigos; sem texto de mensagem e sem uuid | `node relatorio.mjs --acompanhar a.json --prontidao p.json --saida EVIDENCIAS.md` |

**Prazos do teste** (mudam por `d8.sla_entrega_s` e `d8.sla_resposta_s`): entrega do evento ≤ 3 min (agenda de 1 min + despacho); resposta na conversa ≤ 10 min. Referência do 1º teste real (caixa manual): resposta em **41,8 s** (pedido) e **45,0 s** (mensagem).

**Veredito** (`relatorio.mjs`): APROVADO = pelo menos 1 pedido e 1 mensagem na mesma conversa, todos os cenários `ok`. APROVADO COM RESSALVAS = algum `atencao` (ex.: entregue na 2ª tentativa, resposta acima do prazo). EM ANDAMENTO = algo ainda dentro do prazo. REPROVADO = qualquer `falha`. INCOMPLETO = faltou pedido ou mensagem dentro da assinatura.

## 3. Os 6 cenários e a evidência de cada um

| # | Cenário | Evidência automática (`acompanhar.sql`) | Evidência complementar |
|---|---|---|---|
| 1 | Renato envia pelo Solutions | evento `pedido`/`mensagem_solicitante` no canal (t0) | print da tela no Galaxy Tab |
| 2 | Evento chega à Joana | envio `evt_est_…` criado (t1) e entregue 2xx (t2); tentativas; status | L1: `POST …/despachar 200` |
| 3 | Joana recupera mensagem e contexto | `tools/call` da Joana no servidor de eventos depois de t2 (`estudio_mensagem`) **e** `estudio_pedido`/`estudio_caixa` no `mcp_log` | L1: `POST mcp-eventos-prova 200` do ChatGPT |
| 4 | Joana responde pelo conector | `estudio_responder` ok no `mcp_log` com o protocolo, depois de t2 | L2: `POST mcp-estudio 200` |
| 5 | Resposta na conversa original | `resposta_joana` no **mesmo protocolo** (t4) | print da tela + L2: `GET …/estudio/v1/… 200` depois de t4 |
| 6 | Confirmado sem duplicidade | `estudio_confirmar` (t5); 1 evento, 1 resposta e 1 confirmação por mensagem | reconsulta 5 min depois: nada muda |

## 4. Roteiro de execução (≈ 20 min; começa só com a prontidão toda `ok`)

0. **Prontidão:** rodar `prontidao.sql` (12 × `ok`) e `bash sonda-eventos.sh` (S1–S4 PASS). Anotar a hora de início em UTC.
1. **Rodada 1 · pedido novo.** No Galaxy Tab, projeto *Projeto interno de teste do canal Joana*, o Renato envia um pedido **novo** (texto fictício, ex.: "TESTE AUTOMÁTICO 1: quero um resumo semanal fictício"). Ninguém abre o ChatGPT da Joana nem usa a caixa manual (senão aparece `J-RESPOSTA-ANTES-DO-EVENTO`).
2. Esperar na tela. Anotar a hora em que a resposta aparece e tirar print (cenário 5).
3. **Rodada 2 · mensagem na mesma conversa.** O Renato responde na mesma conversa (ex.: "TESTE AUTOMÁTICO 2: pode ser por semana fechada"). Esperar a resposta e tirar print.
4. **Duplicidade:** esperar 5 min depois da última resposta (pelo menos 5 ciclos da agenda).
5. **Coleta:** `select set_config('d8.desde', '<hora de início>', false);` e rodar `acompanhar.sql`; rodar `prontidao.sql` de novo; L1 e L2 de `logs-hml.sql` na janela do teste. Salvar as saídas e gerar `EVIDENCIAS.md` com `relatorio.mjs`.
6. **Opcional (rodada 3):** mensagem com 1 print, para ver `anexos: 1` na leitura da Joana. Não muda o veredito.

**Parar na hora** (ato do Renato, roteiro do D1): `select cron.unschedule('eventos-estudio');`.

## 5. Identificação de falhas (código → onde olhar → quem age)

| Código | Significado | Onde olhar | Quem |
|---|---|---|---|
| E-SEM-ASSINATURA | a mensagem foi antes da assinatura (ou ela venceu) | prontidão 6–7 | Joana/Renato (passo 3) |
| E-NAO-EMITIDO | prazo vencido sem evento criado | prontidão 4–5; `cron.job_run_details` | Renato/D1 (passo 4) |
| E-ENTREGA | evento criado e não aceito | `status_http`, `erro_entrega`; L1 | D1 |
| E-NOVA-TENTATIVA | entregue depois de nova tentativa (mesmo eventId) | `tentativas` | só atenção |
| J-NAO-LEU | entregue, e a Joana não chamou ferramenta | L1 (houve POST do ChatGPT?) | D1/Joana |
| J-SEM-RESPOSTA | sem resposta na conversa no prazo | se J-NAO-LEU não aparece: é o **ponto aberto do D1** (a execução acordada pelo evento não alcança o outro conector) | D1 (alternativa já prevista por ele) |
| J-RESPOSTA-SEM-MCP | resposta sem `estudio_responder` no log | `mcp_log` | D1/D4 |
| J-RESPOSTA-ANTES-DO-EVENTO | foi a caixa manual | roteiro (passo 1) | repetir a rodada |
| J-RESPONDER-RECUSADO | `estudio_responder` recusado | `mcp_log.erro` (com o SQL v5.1 sem MCP novo, é o `login_mcp`) | D1/D4 |
| J-SEM-CONFIRMAR | respondeu e não confirmou | `prova_eventos.envios.confirmado_em` | Joana |
| D-ASSINATURAS / D-EVENTO | 2 conversas assinadas = 2 eventos por mensagem | prontidão 6 (precisa ser 1) | Joana cancela a conversa extra |
| D-RESPOSTA | a mesma mensagem respondida 2 vezes | conversa | D1/Joana |
| D-CONFIRMACAO | não deve acontecer (a confirmação do D1 é idempotente) | `envios` | D1 |
| T-ENTREGA-LENTA / T-RESPOSTA-LENTA | acima do prazo | tempos | atenção |

## 6. Ensaio dos instrumentos (laboratório, dados fictícios)

`ensaio/ensaiar-instrumentos.sh`: Postgres 16 descartável com o banco v4 do D4 e o **SQL v0.2 real do D1** (md5 igual ao do HML). Real: canal, fila, MCP do D4 e as operações SQL do D1. Simulado: ChatGPT (status do webhook), pg_cron (chamada do ciclo) e a linha que o `mcp-estudio` grava no `mcp_log`.

| Prova | Resultado |
|---|---|
| I01 prontidão sem assinatura; mensagem anterior fica `fora` | PASS |
| I02 caminho feliz (pedido + mensagem): 6 × `ok`, tempos em ordem, APROVADO | PASS |
| I03 ciclo repetido, webhook repetido (409), confirmação e resposta repetidas: sem duplicidade | PASS |
| I04 ChatGPT 500 → E-ENTREGA (REPROVADO); nova tentativa com o mesmo eventId → `atencao`, COM RESSALVAS | PASS |
| I05 Joana parada: `aguardando` no prazo; depois J-NAO-LEU, J-SEM-RESPOSTA, J-SEM-CONFIRMAR | PASS |
| I06 a mesma mensagem respondida 2 vezes → D-RESPOSTA | PASS |
| I07 2 conversas assinadas → prontidão PENDENTE, D-ASSINATURAS + D-EVENTO | PASS |
| I08 resposta pela caixa antes do evento → J-RESPOSTA-SEM-MCP / J-RESPOSTA-ANTES-DO-EVENTO | PASS |
| I09 relatório lê a saída do conector e o JSON puro; sem texto e sem uuid | PASS |
| I10 instrumentos não mudam nenhuma tabela | PASS |
| **Total** | **10/10** |
| Contraprovas (cópia alterada via `D8_ACOMP`): sem a checagem de resposta duplicada → I06 falha; sem E-ENTREGA → I04 falha; sem "assinatura antes da mensagem" → I02 falha | 3/3 pegas |

## 7. O que já está provado e não se repete

| Já provado | Onde | Cobre |
|---|---|---|
| F1 (Renato → 200), F3–F8 PASS no HML | `hml/F1-F8-REGISTROS-TESTE-REAL.md` | acesso da tela à função `estudio-joana` |
| 1º teste real Renato ↔ Joana (DEM-20261221-DQTF2EB2): 4 eventos, cadeia ok, 14 chamadas `estudio_*` ok | idem | cenários 1, 4 e 5 pelo caminho manual |
| D1 E-0…E-9 (10/10), duplicidade, falha e nova tentativa, contraprovas; P0 com o ChatGPT real (7 eventos) | ramo do D1, `ROTEIRO-EVENTOS-ESTUDIO.md` | mecanismo do evento |
| Canal v4 16/16; ensaio Deno da função; v5.1 16/16 | `saidas/` e `saidas/v51/` | canal e resposta |

**F2 (outro login → 403) continua pendente de login real.** Não entra no veredito deste teste.

## 8. Pontos de atenção encontrados

1. **Mensagens enviadas antes da assinatura nunca viram evento** (regra do D1). As duas mensagens do 1º teste real ficam `fora`. O teste precisa de mensagens novas, depois dos passos 3 e 4.
2. **Uma só conversa assinada.** Cada conversa assinada gera o seu próprio evento por mensagem (o eventId inclui a assinatura). Duas conversas = duas respostas (I07). A prontidão acusa.
3. **A assinatura vence em 24 h** e o ChatGPT a renova sozinho (a da P0 vence hoje, 21/12, às 10:48 UTC). A prontidão exige mais de 1 h de folga.
4. **O registro do servidor de eventos guarda só `tools/call`**, sem o nome da ferramenta. O cenário 3 é provado com a chamada da Joana depois da entrega **mais** o `estudio_pedido`/`estudio_caixa` do `mcp_log`. Se o D1 quiser, gravar o nome da ferramenta deixaria a prova direta (sugestão, não feita).
5. **Ponto aberto do D1:** se a execução acordada pelo evento não alcançar o conector Solutions Estúdio, o sinal é cenário 3 `ok` + J-SEM-RESPOSTA. A alternativa já está no roteiro do D1.
6. **Banco v4.** Se o SQL v5.1 do D4 for aplicado antes do MCP novo do D1, `estudio_responder` passa a ser recusado (J-RESPONDER-RECUSADO). Fazer este teste com o banco v4, como está hoje.
