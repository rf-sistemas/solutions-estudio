# Evento de retomada automática (D8)

**Situação: laboratório. Nada foi instalado, publicado, ativado ou gasto.** Base: `d96edb6`. Tudo fica nesta pasta; nenhum arquivo de outro desenvolvedor mudou.

## Problema
A Joana só acorda por evento, e o fim do intervalo de um desenvolvedor não gerava nenhum. Em 26/12 a coordenação parou às 0h55 (Bahia): o próximo passo era do D3, liberado à 1h13. A janela fechou às 4h42 com quatro acionamentos sem uso.

## O que faz
Um ciclo de 1 minuto no banco lê a Central e, quando **todas** as condições valem, acorda a Joana uma vez com `solutions.estudio.retomada`, pelo canal que já existe (`prova_eventos.envios` → `mcp-eventos-prova` → ChatGPT, confirmação por `estudio_confirmar`).

| Condição | Como é medida |
|---|---|
| Trabalho pendente autorizado | (a) ordem pendente e válida que a Joana já assinou, dentro do escopo; ou (b) tarefa listada no escopo assinado da janela, em homologação, sem bloqueio, sem ordem viva e sem decisão do Renato em aberto. Em janela delegada sem lista, valem as tarefas do agente com ordem assinada pela Joana desde a abertura. Escopo `*` não identifica trabalho. Pedido suspenso ou cancelado pelo titular nunca conta, nem a ordem nem a tarefa |
| Agente livre | nenhuma ordem acionada, recebida ou em execução; canal ligado e credencial válida |
| Janela vigente | aberta, com mais de 10 min até o fim. Ou, sem janela aberta, delegação do D4 em vigor para o agente, sem pausa, pronto, com limite e sem espera por 429: emitida a ordem, o próprio D4 abre a janela |
| Aceite da janela delegada | `_jd_recusa` do D4 (prontidão, projeto, limites), onde as janelas delegadas estiverem instaladas |
| Saldo disponível | `_central_saldo` (quantidade da janela, teto de 24 h, custo, bloqueio) e limite do canal |
| Intervalo liberado | intervalo do canal vencido (D1 10 min, D3 30 min) ou dispensado por conclusão comprovada, com a mesma prova que a Central usa (`d1_sessao_encerrada`) |
| Ninguém já conduz a tarefa | não é oferecido o pedido que a Joana nativa vai emitir sozinha (rodada do D4 agendada), nem a tarefa que o retorno nativo do D1 está conduzindo |

**Só acorda.** Não emite, retoma, cancela nem assina ordem; não muda janela, saldo, política ou tarefa. O evento leva códigos e texto fixo, nunca texto escrito por agente.

## Travas
- **Ordem duplicada:** ordem já existente vem em `ordens`, com a instrução de retomar a mesma; enquanto ela espera, nenhuma tarefa nova é sugerida àquele desenvolvedor. A Central continua recusando a segunda ordem igual (409).
- **Aviso repetido:** a mesma situação (janela ou delegação, desenvolvedor, última ordem, última conclusão, última ordem vencida) avisa uma vez só; renovar a janela delegada não repete. Um aviso aberto por vez, 10 min entre avisos, um único lembrete depois de 15 min. Com duas conversas assinadas, vai só à mais recente.
- **Acionamento indevido:** espera a Joana terminar o que faz (3 min) e o evento do D1 ainda não confirmado (até 45 min). Se a situação muda antes da entrega, o aviso é encerrado.
- Se ela já sabia que podia seguir e nada anda, avisa uma vez depois de 30 min, só com ninguém trabalhando.

Prazos em `d8_retomada.prazos` (carencia, ativa, parada, entre, lembrete, evento_aberto, folga); mudam sem reinstalar.

## Continuidade com 200 acionamentos em 24 h (sobre a `10912a4`)
A retomada **não é** o motor dos 200. Quem solta a ordem que espera é a rodada do D4; quem emite a próxima sem ChatGPT é o retorno nativo do D1. Esta peça só cobre o que ficou parado e continua sem emitir nem acionar nada. Desligada ou sem ChatGPT, os outros dois seguem iguais (CP-01, FI-10, RT8-01).

| Defeito provado na `10912a4` | Correção | Prova |
|---|---|---|
| R-1 do D5: o D4 fecha a janela sozinho e o trabalho interrompido some do retrato | `sem_janela()`: agente delegado sem janela aberta continua contando | RV-01, 03, 04, 11; FI-01, 03 a 05, 07 |
| R-2 do D5: pedido que a nativa vai emitir também era oferecido ao ChatGPT, e saíam duas ordens | `nativa_cuida()`, com a condição do D5 | RV-08, 09; RT8-04 |
| Tarefa conduzida pelo retorno nativo do D1 (`f47eb85`) era oferecida; uma ordem por outra via para o ciclo dele | mesma função; vale só para conclusão posterior à ativação dele | RT8-01 a 03 |
| A leitura da fila usava `d4_fila_classificada`, cujo custo cresce com o quadrado do histórico: 1,6 s com 236 ordens no HML, 27 s com 1.400 no laboratório | `fila()`: mesma regra, só para as ordens que esperam. Ciclo abaixo de 0,1 s com 5.600 ordens | CP-05, CP-06 |
| Ordem interrompida que vence depois de a janela ser renovada não gerava aviso | conta até vencer; vencer é situação nova | FI-07 |

Parecer: `solutions-tests` `d164cf6`, `validacao/d5-retomada-d8-10912a4`. A borda aceita `janela_ate` nula, com o arquivo do D5. A forma do R-1 é a do D8 (entram também limite, 429 e projeto da delegação); os 11 testes do D5 rodam sem alteração e passam. Só com o SQL do D5, reprovam CP-05 e CP-06 (custo da fila; CP-06 usa uma função que só existe aqui), FI-07, FI-08, FI-12 e RT8-01 a 03: por isso o acréscimo. Tudo em `evidencias/antes.txt`; o que mudou, em `delta-sobre-10912a4.diff`.

**Ritmo dos avisos.** Com 10 min entre avisos cabem 144 por dia. Se um dia a operação depender só dos avisos, `d8_retomada.prazos` com `{"entre": 5}` leva o intervalo de cada passo a cerca de 5 min (CP-04). Não é necessário com o D4 e o D1 no ar, e não foi mudado.

## Correção do D5 (I-1 a I-6)
Parecer: `solutions-tests` `52097c2`, `validacao/d5-retomada-d8-e1e4b56`. O `retomada-corrigida.sql` dele foi usado inteiro como base. O que o D8 mudou por cima, só na guarda I-2:
- **Tarefa de pedido suspenso ou cancelado.** Na r9.1 real, o pedido suspenso antes de haver janela tem tarefa e ainda não tem ordem. A guarda do D5 olha só a ordem, e a tarefa era oferecida como próximo passo. Agora também não é. Com o SQL do D5, NR-02, NR-03 e NR-04 reprovam; com este, passam.
- **Estrutura diferente não instala.** Se `joana_memoria.intencoes` existir sem as colunas que a guarda lê, a instalação para (IR-16), em vez de a guarda se calar.

## Instalar, ligar e reverter (só com ordem do Renato)
1. `sql/retomada.sql`: cria o esquema `retomada_d8`, desligado e sem agenda.
2. D1: `node edge/encaixar-retomada.mjs <nucleo.ts> <destino>`, revisar e publicar `mcp-eventos-prova`. Serve sobre o v0.3 `e085645` e sobre ele com o evento da vigia.
3. A Joana assina `solutions.estudio.retomada` no ChatGPT.
4. `sql/retomada_ligar.sql`: **é a ativação**. Recusa se faltar o passo 1 ou 3.

Passo a passo da volta, com as conferências, em `REVERSAO.md`. Em resumo: `sql/retomada_desligar.sql` (para na hora e encerra o que está a caminho) e `sql/retomada_volta.sql` (remove o esquema). Estrutura, permissões, configuração e agendas voltam idênticas (IR-10). Ficam só os envios já feitos, que são histórico do canal. A borda volta republicando o núcleo anterior; sem o ciclo, o evento publicado é inofensivo.

## Testes
```
DENO=<deno 2.1+> bash retomada-automatica-d8/testes/rodar.sh    # IR-01 a IR-17 (instalação e reversão) e RT-01 a RT-20 (D8)
SO=d5 bash retomada-automatica-d8/testes/rodar.sh               # D5-01 a D5-09 e RV-01 a RV-07 e RV-11, arquivos do D5 sem alteração (testes/d5)
SO=continuidade bash retomada-automatica-d8/testes/rodar.sh     # CT-01 a CT-08, D1 e D3
SO=capacidade bash retomada-automatica-d8/testes/rodar.sh       # CP-03 a CP-07 e FI-01 a FI-12: capacidade, falha, vencimento, interrupção, concorrência
SO=jornada bash retomada-automatica-d8/testes/rodar.sh          # CP-01 e CP-02: 25 h virtuais a 200 por agente (rodar sozinho, 4 a 6 min)
SO=mutacoes bash retomada-automatica-d8/testes/rodar.sh         # 46 defeitos plantados
bash retomada-automatica-d8/testes/nativa.sh                    # NR-01 a NR-04 e RV-08 a RV-10, Joana nativa r9.1 real (919bde4)
bash retomada-automatica-d8/testes/retorno-nativo.sh            # RT8-01 a RT8-04, retorno nativo do D1 (f47eb85) e retomada nativa do D4; MUT=1 planta 4 defeitos
```
Real no laboratório: Central, eventos v0.3 do D1, ritmo do D1, janelas delegadas do D4 (`4c13164`), Joana nativa r9.1 (só no `nativa.sh`) e este SQL, em PostgreSQL 16 descartável. Simulado: ChatGPT, `pg_net`, `pg_cron`, sessões dos desenvolvedores, passkey e a passagem do tempo. O parecer do D3 entra pelo registro do canal direto, mas a conferência Ed25519, que é da borda do D1, não roda aqui. Saídas em `evidencias/`.

No HML, só leitura (26/12, 11h28 Bahia): colunas de `intencoes` e cinco funções do encaminhamento iguais às do laboratório (NR-01); `d1_sessao_encerrada` responde para D1 e D3; nenhum pedido suspenso; as janelas delegadas do D4 ainda não estão instaladas, e sem elas as guardas I-3 a I-5 ficam sem efeito.

## Fora desta pasta (dos donos)
- **D4, antes de ligar 200:** `d4_fila_classificada` também é usada pela rodada dele e pela emissão (`emitir_unico`), e fica lenta demais em poucos dias. `proposta-d4/fila_200.sql` é um índice que leva 7,3 s para 0,04 s com 700 ordens, com o mesmo resultado (CP-07). Os testes de 200 rodam com ele. Não aplicado.
- **D4 com o D3:** depois de um 429, a ordem do D1 tenta de novo sozinha; a do D3 não. `_d3_despertar_recusa` conta o 429 como despertar feito, e aos 45 min a Central a impede e abre decisão para o Renato (FI-03). Sugestão: descontar `status_http = 429` daquela conta, como o D4 já faz nas travas dele.
- **D1 (complemento do D5):** `_enc_elegivel` recusar tarefa que já tenha ordem viva.

## Limites
- 200 em 24 h no laboratório supõe sessões curtas (2 min) e conclusão comprovada, que dispensa o intervalo. Sem a prova, valem os intervalos do canal: 144 por dia no D1 e 48 no D3. Sessões longas também reduzem o número. O plano aceita 30 disparos por hora por rotina.
- Com uma falha comum (503), a Central tenta mais uma vez e impede; o aviso da retomada sai quando a ordem vence. Enquanto ela vale, o caminho é ela, por ordem de reabertura.
- Não há prova com o ChatGPT real nem no HML ligado. O que a Joana faz depois de acordar depende dela; o texto orienta, a Central barra.
- As tarefas ficam `atribuida` no HML mesmo depois de prontas. Por isso pode sair um aviso sobre assunto sem próximo passo: um por conclusão, nunca repetido, e o texto manda não emitir nada.
- Se a Joana olha a fila depois da conclusão comprovada e para, o aviso sai 30 min depois de ela olhar (`parada`), não no fim do intervalo. Na noite de 26/12 isso daria cerca de 1h25, e não 1h13 (CT-06). Diminuir `parada` antecipa, com mais avisos.
- Se os alertas da vigia (`d96edb6`) forem ligados, uma ordem parada na fila pode aparecer nos dois avisos.
- Banco inteiro parado: nenhum aviso.
- Cada aviso acorda uma conversa do ChatGPT e conta no uso da conta dela. Não há serviço pago novo.
