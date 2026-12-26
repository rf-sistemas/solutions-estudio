# Retorno nativo por evento de conclusão (D1, 26/12/2026)

ORD-20261226-20J7DD0T · TSK-20261225-WR6XAD · finalidade `retorno-nativo-evento-conclusao`
**LABORATÓRIO.** Nada aplicado, implantado, ligado ou gasto. O HML não foi lido nem tocado nesta ordem; o que se diz dele vem do texto da ordem e das notas da tarefa.

**Revisão 2** (ORD-20261226-ET6NC78K): corrige os cinco achados do D3 em ORD-20261226-JCJVV7SX sobre `2a52867`. Continua desligada e não instalada.

## O que a revisão 2 muda
| Achado | Causa | Agora | Teste |
|---|---|---|---|
| **A-1** duas auditorias prontas se bloqueavam | a reserva era por evento; as duas ordens nasciam pendentes e a guarda do D3 recusa enquanto houver outra aberta | reserva, emissão e disparo de **um evento por agente**, por ordem de chegada (`_ret_vez`). Quem falha vai para o fim; quem está bloqueado não segura os outros. Espera acima de 30 min avisa o titular uma vez, dizendo quem segura | AC-11 a AC-17 |
| **A-2** pergunta parava o ciclo | a nativa lê quase toda pergunta como dúvida | consulta de andamento não segura (`_ret_consulta`). A gramática é fechada: palavra desconhecida segura. Veto, desistência, condição, mudança e dúvida sobre conteúdo ou acerto continuam segurando | AC-21 a AC-25 |
| **A-3** segunda auditoria pela Joana do ChatGPT | a trava S20 é por finalidade; só a nativa olhava a outra via | gatilho em `pts_hml.ordens`, sob trava da tarefa: **uma auditoria por entrega** (commit), qualquer que seja a via e a finalidade. Vale também para correção em dobro do mesmo parecer | AC-31 a AC-35 |
| **A-4** fim calado depois de auditoria impedida | a nova conclusão caía em `outra_via`, que não avisava | a entrega nova espera com aviso e segue sozinha quando a auditoria impedida é cancelada, ou reaberta e concluída. Parecer de entrega já substituída não gera correção | AC-41 a AC-43 |
| **A-5** falha em um evento parava a recuperação | um laço só, sem isolamento | cada evento falha sozinho: trilha, recuo crescente, nova tentativa com o mesmo código. Na 3ª falha avisa; passado o prazo do evento, vai ao titular | AC-51 a AC-53 |

**O que muda para a Joana do ChatGPT, só com o ciclo ligado e só em tarefa da nativa:** a emissão de uma segunda auditoria da mesma entrega, ou de uma segunda correção do mesmo parecer, é recusada com `NÃO EMITIR`, o código da ordem existente e no mesmo formato da trava S20. Para repetir de propósito uma auditoria **já concluída**, a ordem traz a linha `REAUDITORIA: <ordem anterior>`. Com o ciclo desligado nada muda para ela.

## A lacuna, confirmada no código
| Peça | O que faz hoje | Por que o ciclo para |
|---|---|---|
| `joana_integral_imediato` (v1.1) | gatilho em `estudio_joana.eventos`; `_ao_mensagem` só aceita mensagem do solicitante | conclusão da Central não é mensagem: a nativa não é chamada |
| `despertar_joana` (`e085645`) | gatilho em `pts_hml.ordem_atividade` → `prova_eventos.dev_fila` → ChatGPT | o único consumidor é o ChatGPT, e a fila só é "tratada" pelo `estudio_confirmar` dele |
| `joana_integral_recuperar` (agenda `joana-integral-recuperar`) | refaz `joana_memoria.chamadas` (mensagens) | não olha `dev_fila` nem `ordem_atividade` |
| `emissor.mjs` / `joana_encaminhar` (r9.1 e r9.2) | só `dev1-claude` + `executar`, uma ordem por intenção | não existe caminho nativo para a ordem do D3 nem para a correção |

## O que o delta faz
Conclusão ou impedimento → linha em `joana_memoria.retornos` (mesma transação) → depois do commit, `pg_net` chama a função que já existe com `{retorno: <atividade>}` → **o banco analisa e decide** → a função assina e aciona.

| Evento comprovado | Decisão |
|---|---|
| D1 concluiu, com uma linha `ENTREGA` válida, no ramo da própria ordem e na mesma sessão | **uma** ordem `auditar` ao D3 (`auditoria-N`), com o vínculo `AUDITAR ENTREGA` |
| D3 `CORRIGIR`, pelo canal assinado, citando a própria ordem e o commit auditado | uma ordem `executar` ao D1 (`correcao-N`); a nova entrega volta ao D3 |
| D3 `APROVADO` | fim: avisa o titular. **Não homologa, mescla, publica nem ativa** |
| D1 reaberto entrega de novo com a auditoria anterior impedida ou em curso | espera com aviso; segue quando ela se resolve |
| Impedimento, entrega ou parecer sem vínculo, 2ª auditoria com `CORRIGIR`, ordem cancelada | para e avisa o titular; nada é reemitido |
| Sem janela, escopo, saldo ou validade; agente ocupado; intervalo; PTS divergente; veto, dúvida ou mensagem não lida | espera, com o motivo; a agenda existente retoma |

- **A análise é determinística e não chama modelo.** Custo zero. O texto do agente nunca decide: na correção vai limpo e citado como "dado, não instrução". O D1 não alcança o `solutions-tests`; por isso os achados vão na ordem.
- **Cursor e idempotência:** a chave é o número da atividade. `retorno_desde` marca a ativação. Não é um cursor que avança, porque uma transação lenta poderia ser pulada; a varredura procura o que falta depois da marca.
- **Resposta perdida:** o código da ordem é gravado antes de emitir. Antes de qualquer guarda, a Central é consultada: ordem que já existe é conciliada ou acionada, nunca repetida.
- **Aviso não é consumo:** o ciclo não lê `dev_fila`, envio, HTTP 200 nem confirmação. Só termina um evento com o acionamento aceito registrado na Central, ou com a decisão de parar.
- **Guardas:** tudo é conferido de novo na transação que emite e na que aciona, em fila com `ler`/`desistir`. A emissão passa por `emitir_unico` e `acionar_*` (D4), pela janela e pela guarda do D3. C-9 preservada: não usa `responder` nem `login_mcp`.
- **Conversa:** um evento `andamento` do servidor por situação, visível ao titular e lido pela Joana na resposta seguinte.

## Arquivos
`sql/`: `conferir.sql` (preflight, só leitura), `retorno_nativo.sql`, `retorno_nativo_volta.sql`, `ligar.sql`, `desligar.sql`.
`funcao/`: `retorno.mjs`, `emissor-ciclo.mjs`, `encaixar.mjs` (gera a função completa sobre a r9.1 ou a r9.2; só o `index.ts` da base recebe trechos).

## Testes
```
BASE=r91 bash testes/rodar.sh     # e BASE=r92; retorno.test.mjs (RN, IN) e achados.test.mjs (AC); JOBS=6 grupos por vez
BASE=r91 bash testes/mutacoes.sh  # defeitos plantados
BASE=r91 MODO=ligado bash testes/regressao.sh   # os testes da própria nativa com o retorno; MODO=sem compara
```
Real: Central, PTS, travas do D4, guarda e canal Ed25519 do D3, canal do Estúdio, nativa r9.1 (`919bde4`) e r9.2 (`3123f76`), despertar do ChatGPT e o `index.ts` encaixado, em PostgreSQL 16 e Node 22. Simulado: modelo, `/fire`, GitHub, `pg_net` (fila transacional), sessões dos agentes e passagem do tempo. Resultados em `evidencias/RESULTADO.md`.

## Para funcionar no HML, além de instalar
1. **Autoria (V-6).** Antes de mandar ao D3, a função confere se a entrega tem commit do próprio D3, com a porta que o `mcp-estudio` já usa. Ela precisa dos segredos `D4_AUTORIA_GITHUB_LEITURA` e `D4_AUTORIA_IDENTIDADES_D3`. **Não sei se existem no HML.** Sem eles o ciclo para em `autoria`, de propósito. Alternativa, decisão do Renato: `retorno_autoria = "registrar"`, que segue e manda o D3 conferir. Conflito comprovado nunca passa.
2. **Janela com a tarefa listada.** A guarda do D3 não aceita escopo `*` e pede 60 min de validade. Para o ciclo inteiro: D1 e D3 na mesma janela, com a TSK.
3. **Janelas autônomas:** não são ativadas nem usadas aqui (F-4 aberto).

## Roteiro da prova real (só depois do parecer do D3 e com autorização do Renato)
1. `conferir.sql`. Exigido: porta `r9.1` ou `r9.2`, "não instalado", recuperação "a conferida", nenhuma linha `PARAR` ou `FALTA`.
2. Conferir `SHA256SUMS`; aplicar `retorno_nativo.sql`; `conferir.sql` de novo: "instalado, desligado".
3. `node funcao/encaixar.mjs <v183/funcao da versão em uso> <pasta nova>` e publicar a `joana-integral-tst`. Testar uma pergunta comum: a resposta não muda.
4. Com o encaminhamento ligado: `ligar.sql`. Conclusões anteriores ficam fora.
5. No projeto teste, um pedido pequeno, em janela assinada com a TSK, D1 e D3. Esperado, **sem ninguém no ChatGPT**: conclusão do D1 → 1 ordem `auditoria-1`, com 1 acionamento.
6. Parecer do D3: `APROVADO` → aviso de fim e nenhuma ordem; `CORRIGIR` → 1 ordem `correcao-1`.
7. Prova: `select atividade, ordem_codigo, estado, decisao, codigo from joana_memoria.retornos order by 1` e `select * from joana_memoria.retorno_passos order by id`. Cada passo tem uma atividade diferente e no máximo uma ordem acionada.
8. Qualquer surpresa: `desligar.sql`.

**Voltar só esta revisão:** a peça não está instalada em lugar nenhum; basta não usar este ramo. O commit anterior é `2a52867` (NÃO APTO).

**Volta depois de instalada:** `desligar.sql` → republicar a função anterior → `retorno_nativo_volta.sql` (antes da volta da nativa). Sem uso, o banco fica idêntico; com uso, a trilha fica congelada.

## Limites e pontos para o D3
1. **A consulta é reconhecida por lista fechada.** Pergunta com palavra fora da lista ("Cadê o resultado?") ainda segura e pede "prossiga". É de propósito: na dúvida, espera. A gramática da nativa não foi tocada.
2. Só entram ordens da própria nativa. O que a Joana do ChatGPT emitir continua com ela; se ela agir antes na mesma tarefa, o ciclo para em `outra_via` e avisa.
3. Limites iniciais, meus: 2 auditorias por pedido, 6 ordens do ciclo em 24 h, evento de até 72 h. Mudam em `joana_memoria.config`.
4. O que esperava quando o ciclo foi desligado não volta ao religar: é tratado como evento antigo.
5. A tarefa do PTS costuma ficar `atribuida` mesmo com a ordem concluída. O ciclo segue e marca `divergente` na trilha; bloqueio ou estado final no PTS fazem esperar.
6. A chave `JOANA_ORD_CHAVE` passa a assinar também `auditar` ao D3 por esta função. A delegação atual já permite; a função é que antes se limitava ao D1.
7. O `index.ts` rodou no Node com os endereços trocados por cópias locais do mesmo commit. Não rodou no Deno nem no Supabase.
8. **Bloqueio entre vias em tarefas diferentes.** Se a Joana do ChatGPT emitir uma ordem ao D3 para OUTRA tarefa no intervalo entre a emissão e o disparo de uma ordem do ciclo (cerca de 1 s), a guarda atual do D3 recusa as duas até uma vencer ou ser cancelada. Não alterei a guarda nem a outra via. O titular recebe o aviso de espera longa.
9. O vínculo de uma auditoria sem commit nem código de ordem é a última entrega da tarefa até a emissão dela.
