# Despertar automático do D3 (ORD-20261224-Q1P47VZH e ORD-20261224-J25R8P9L, TSK-20261223-BV78WD)

**Situação:** laboratório. Nada foi aplicado, implantado, ligado ou mesclado, e o HML não foi lido nem alterado por esta sessão.

**Parecer do D3** sobre a versão anterior (`9ff0a70`): apto com condições (nota seq 4 da tarefa). Esta versão trata A-1, A-2 e A-3 no lado da
Central e **ainda não foi auditada**. O comportamento da rotina v3 real continua pendente: ver `CONTRATO-V3.md`.

## 0. O que mudou nesta versão
**A-1, onde falha.** `pts_hml.d3_executar` grava na cadeia também o 403 da segunda sessão. A cabeça (n, hash) anda sem a primeira saber, o
próximo pedido dela leva 409 e ela para. Esses 403 ainda gastam o teto de 12 pedidos por ciclo da primeira. DD-20 reproduz isso sem a correção.

**A-1, correção** (`sql/d3_sessao_unica.sql`):
- a sessão concorrente é recusada antes da cadeia. Cadeia, nonces, teto e estado da ordem não mudam. A resposta segue 403, agora sem o campo `d3`;
- a recusa fica em `d3_concorrentes`, com mensagem e assinatura (até 12 por ordem), e gera um alerta;
- ordem já presa a uma sessão não aceita fase pelo caminho antigo (HMAC);
- `d3_executar`, `pts_central` e `central_ciclo` ficam intactas. Muda **uma linha** de `pts_d3`, e a instalação para se as funções não forem as conferidas.

**Ordem parada.** Ordem disparada pela Central e sem andar há mais de 45 min vira impedimento, com alerta e decisão. Nada é disparado de novo:
quem recupera é uma ordem assinada da classe `reabrir`. O vigia é um cron próprio (`pts-hml-d3-parada`), que não chama rotina nenhuma.
Ordens do Modo M não são tocadas.

**A-2 e A-3** (`sql/d3_despertar.sql`): a guarda não acorda o D3 se houver outra ordem válida dele aberta, nem se faltarem menos de 60 min de
validade (sessão de até 40 min mais folga).

**Decisão que o D3 precisa confirmar:** o contrato do canal dizia que todo pedido recusado depois da assinatura válida entra na cadeia. A recusa
da sessão concorrente passa a ser guardada fora dela.

## 1. Decisão proposta
A Central já sabe disparar uma rotina por API: é o que ela faz com o D1. Para o D3 faltam três coisas:
- a política o mantém bloqueado;
- a janela não o lista;
- os segredos precisam apontar para a rotina v3.

Só desbloquear a política funcionaria, mas deixaria qualquer ordem acordar o auditor. O delta é, portanto, **só SQL**: uma guarda exclusiva
do D3 no ponto por onde todo disparo passa (o INSERT em `acionamentos_central`), com interruptor próprio, que nasce desligado.

- **Reaproveitado sem mudança:** `acionar()` da Edge, cancela, ciclo de recuperação, JANELA/2 com passkey, travas do D4 e canal direto Ed25519.
- **Não há** novo despachante, nova função Edge, nova credencial do D3 para a Central nem nova permissão.
- **Canal antigo** (`mcanal-v2`, `github_dispatch`): não é tocado.

| Caminho | Sentido | Leva o quê |
|---|---|---|
| `/fire` da rotina v3 | Central → D3 | só o aviso com o código da ordem |
| canal direto (`d3_direto`) | D3 → Central | fases e parecer, assinados com Ed25519 |

## 2. O que a guarda exige para acordar o D3
| Regra | Teste |
|---|---|
| interruptor `d3_despertar` ligado | DD-02, DD-03 |
| ordem do tipo `auditar`, pendente e dentro da validade | DD-05, DD-09 |
| linha do banco igual ao conteúdo assinado; a assinatura é conferida pela Edge antes e pela rotina depois | DD-06 |
| ordem emitida pela Joana ou pelo Renato, nunca por um desenvolvedor | DD-07 |
| tarefa de homologação, do projeto `teste` e listada no escopo assinado (`escopo *` não vale) | DD-08 |
| canal direto ligado, chave Ed25519 ativa e emissor `d3-hml` válido | DD-10 |
| um despertar por ordem, mais um por retomada registrada | DD-11, DD-15 |
| nenhuma outra ordem válida do D3 aberta (A-2) | DD-27 |
| pelo menos 60 min de validade (A-3) | DD-28 |

Cotas, orçamento, janela e intervalo continuam sendo os da JANELA/2. Recusa da guarda não gasta cota nem vira impedimento: a ordem fica
pendente e o Run now continua servindo.

## 3. Provas
- `testes/rodar.sh`: **31/31**. Usa o `central.ts` real e as travas do D4 do commit `916b55f` (o que o MCP v22 importa), a cadeia v5.10 + JANELA/2 e o SQL do canal direto.
- `testes/mutacoes.sh`: **35 de 35** defeitos plantados foram pegos, mais um controle.
- Cobrem sucesso, recusas, duplicação (4 chamadas simultâneas), HTTP 401 e 503, queda de rede, recuperação, volta e D1 inalterado.
- A-1: DD-20 (defeito sem a correção), DD-21 a DD-24 (primeira conclui, segunda sem efeito, quatro sessões ao mesmo tempo). Ordem parada: DD-25 e DD-26. Instalar e voltar: DD-29.

**Simulado:** o `/fire` (nenhum pedido saiu da máquina), o GitHub das chaves e a rotina do D3. As chaves são de teste. O laço do ciclo é uma cópia
fiel de `index.ts`, e a mensagem Ed25519 usa um formato do laboratório. O código da rotina v3 e o conferidor Ed25519 da Edge, que ficam no `solutions-tests`, **não** foram exercitados.
Nos testes DD-20 a DD-26 a primeira sessão para quando a cadeia anda sem ela; é o comportamento que o parecer descreve, imitado aqui. O `central_ciclo` do HML
tem prazos por agente que a base de laboratório não tem.

## 4. Pré-requisitos (nenhum foi conferido no HML)
| # | O quê | Quem |
|---|---|---|
| P1 | Parecer do D3 sobre este commit e a prova de `CONTRATO-V3.md` com a v3 real | D3 |
| P2 | Autorização específica de implantação | Renato |
| P3 | Gatilho por API na rotina **v3** e `CENTRAL_FIRE_URL_DESENVOLVEDOR_3` / `CENTRAL_FIRE_TOKEN_DESENVOLVEDOR_3` regravados com ele. Se já existirem, podem ser da rotina antiga: o banco não vê o segredo e não consegue conferir | Renato |
| P4 | Emissor `d3-hml` válido. A leitura de 20/12 dava vencimento em **31/12/2026, 23h59**; depois disso a guarda recusa | Renato |
| P5 | No HML: `acionamento_guarda`, `emitir_unico`, `acionar_seguro` e `d3_chave_ativa` instalados; canal do D3 `claude_code_api` e inativo; D3 bloqueado; `d3_direto` ligado | Joana (leitura) |

## 5. Ordem de aplicação
1. Confirmar P1 a P5 e que não há janela aberta.
2. Aplicar `sql/d3_sessao_unica.sql`. Vale na hora para o canal direto, inclusive no Modo M.
   Depois `sql/d3_despertar.sql`: fica desligado e com o D3 bloqueado.
3. Aplicar `sql/d3_despertar_ligar.sql` (recusa sem a barreira do passo 2). Ainda não aciona nada, porque falta a janela.
4. Renato assina a JANELA/2: `desenvolvedor-3=2`, `teto24 desenvolvedor-3=6` e escopo com a tarefa do piloto. São 2 porque, com 1, uma falha não tem saldo para a recuperação (DD-16).
5. Joana emite **uma** ordem `auditar` de baixo risco, com 2 h ou mais de validade.
6. Aceite: 1 linha em `acionamentos_central` com status 2xx; `recebida` sem Run now; `parecer_autenticado` verdadeiro; 1 só conclusão. A assinatura pela `d3c1` também mostra que quem respondeu tem a chave da v3.
7. Encerrar a janela. O D3 confere as evidências antes de qualquer uso contínuo.

## 6. Desligar e voltar
- **Na hora, sem fechar a janela do D1:** `update pts_hml.config set valor = valor || '{"ativo": false}' where chave = 'd3_despertar';`
- **Volta completa:** encerrar a janela e aplicar `sql/d3_despertar_volta.sql`. Ela rebloqueia o D3 com a política anterior e só depois retira a guarda. No laboratório, funções, gatilhos e configuração ficam idênticos aos de antes (DD-19). O histórico não é apagado.
  Se for preciso retirar também a barreira do A-1, aplicar depois `sql/d3_sessao_unica_volta.sql`; as recusas guardadas ficam (DD-29).
- **Evitar** rebloquear o D3 com janela aberta: o ciclo atual fecha a janela inteira, inclusive para o D1.

## 7. Pedido ao D3: auditoria do delta
As cinco perguntas anteriores foram respondidas no parecer. Falta auditar, pelo canal segregado e não como revisor PTS (R-PTS-09), só o que mudou desde `9ff0a70`:
1. A recusa da sessão concorrente pode ficar fora da cadeia, em `d3_concorrentes`? O verificador offline ou o passo 0 contam com ela dentro?
2. A Edge real repassa um 403 sem o campo `d3`, como já faz com 401 e 409?
3. A v3 real cumpre `CONTRATO-V3.md`?

## 8. Limites conhecidos
- Ainda é preciso **uma janela assinada pelo Renato**. O que deixa de ser necessário é o Run now de cada rodada.
- Falha de disparo só é repetida depois do prazo de sessão (45 min no D3), uma vez. Depois vira impedimento e decisão.
- Uma segunda auditoria durante a primeira, ou antes de 30 min, fica "adiada". Ela depende de `ordem_retomar_pendente`, da Joana: não há retomada automática.
- Tarefa fora do escopo, ou cota esgotada, vira impedimento pela regra atual, e a ordem some da lista do D3. O escopo da janela precisa incluir a tarefa auditada.
- A guarda não protege contra quem administra o banco. A barreira nesse caso é a assinatura, que o D3 confere.

A latência da Joana está em `LATENCIA-JOANA.md`.
- Com outra ordem do D3 aberta, até a recuperação automática da primeira é recusada. Ela não fica em silêncio: vira impedimento com alerta em até 45 min.
- Uma ordem emitida **durante** a sessão ainda pode ser lida por ela. Isso só se resolve na v3 (contrato, item 3).
- Antes de alguma sessão registrar a primeira fase, a ordem não tem dona: fica com a que registrar primeiro.
- Comportamento atual, não alterado: chamar `acionar()` de novo numa ordem em andamento, com a cota da janela já usada, faz `avaliar` impedir a ordem. Nenhum caminho automático conhecido faz isso.
