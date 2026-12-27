# C-8 nativos — os três achados finais do D3 no caminho geral

ORD-20261227-6YTDFJDP · TSK-20261223-PJCHZD · finalidade `c8-final-filtros-isolamento-veto` · D1, 27/12/2026
**LABORATÓRIO.** Nada instalado, ligado ou gravado no HML. Responde ao parecer ORD-20261227-0JJB9LPR (nota PTS 31). Base: `cb90884`, em `../rodada-nova/`, que não foi alterada.

## O que foi corrigido
| Achado | Antes (reproduzido em D01) | Agora |
|---|---|---|
| 1, médio: a nota da rodada nova ignorava `repos` e `desde` | 201 e nota na cadeia, com `repos` de outro repositório ou `desde` em 2099 | os dois filtros valem também nesse ramo, pelo repositório e pela hora da entrega **nova** |
| 2, médio: erro em uma tarefa derrubava o passo de todas | o passo inteiro falhava | a tarefa com erro sai da fila, aparece em `com_erro` e no log (WARNING), e as outras seguem |
| 3, baixo: veto escrito antes do parecer e lido depois não contava | dispensa de pé | vale a hora em que o titular **escreveu** (`estudio_joana.eventos`: a mais antiga entre `origem_em` e `em`). Vale também para a suspensão do pedido |

## O que muda no banco
| Função | Mudança |
|---|---|
| `c8_vigente` | hora do veto; devolve também `repo` e `entregue_em` |
| `c8_rodada` | a simulação devolve também `repo` e `entregue_em` |
| `c8_nativos_vez(tarefa)` | **nova**, só leitura: diz se a tarefa tem vez, com os filtros e o erro isolado |
| `c8_nativos_passo` | usa `c8_nativos_vez` e simula antes de gravar |

Não toca `c8_conciliar`, `c8_parecer`, `c8_foco`, `c8_dispensa`, motor, vigia, tabela, gatilho, agenda, chave nem dado. Os trechos trocados estão em `MUDA`, em `sql/montar.py`.

## Testes
`bash protocolo/c8-conciliacao/nativos/testes/rodar.sh`, na raiz: Postgres 16 descartável, sem rede, cerca de 20 segundos. Saída em `evidencias/testes-pg16.txt`, sem falha.

| Aceite da ordem | Testes |
|---|---|
| Reproduzir os 3 achados | D01 (antes) e D02 (depois), com o mesmo roteiro |
| Filtros | F01 a F09 |
| Erro isolado | I01 a I07 do segundo bloco, G01, G03 |
| Veto tardio | V01 a V10 |
| Teste geral com várias tarefas | G01 a G05: 10 tarefas, 40 passos, com motor e vigia no meio |
| Contraprovas | 15/15 pegas |
| Regressão | S01 a S06: mesma saída da base, linha a linha (62/62, 60/60, 59/60, 29/31, 39/39 e 28/39); C01 a C04: tarefas comuns intactas |
| Instalação e volta | I01 a I14 do primeiro bloco |
| Ligar e desligar | L01 a L04 |

As falhas da regressão (T12 do focal, 2 do revisor, 11 de rodadas) já existiam em `cb90884` e são as mesmas.

**Fictício na bancada:** os dados, a resposta HTTP dos agentes, a conferência Ed25519, as linhas do retorno nativo, o cron e a tabela de eventos (com as colunas de hora da real). No teste geral, o minuto da vez vem de uma tabela; é o único trecho trocado.

## Instalar, desligado (só com parecer do D3 e autorização específica do Renato)
`<P>` = `protocolo/c8-conciliacao/nativos`. Mesmo usuário, dono das funções, em todos os passos. Exige `c8_rodada_nova.sql` já instalado.
1. `sha256sum -c SHA256SUMS`, nesta pasta.
2. `begin read only;` + `<P>/sql/conferir_nativos.sql` + `commit;`: linhas `antes:`, `ausente:`, `chave:`, `agenda:` e `eventos:` todas `true`. Qualquer `false`: parar e trazer a coluna `lido`. Guardar as linhas `dispensada:`.
3. `<P>/sql/c8_nativos.sql`: uma transação, tudo ou nada.
4. Repetir a conferência: linhas `depois:`, `chave:`, `agenda:` e `eventos:` todas `true`, e as mesmas `dispensada:`.

A nova hora do veto **vale na instalação** para tarefas que já tenham rodada nova. Se alguma dispensa fosse cair, o passo 3 recusa e diz qual tarefa; para seguir assim mesmo: `set c8.aceita_acordar = 'sim';` na mesma sessão. O vigia então aciona o revisor dela.

## Ligar `c8_nativos` (outra autorização do Renato)
**Ligado, o banco grava sozinho, uma tarefa por minuto, sem autorização por tarefa.** Antes: parecer do D3 favorável ao caminho geral e um teste real em uma tarefa, por `c8_focal`, já encerrado.
1. Conferência do passo 4 acima, toda `true`.
2. `<P>/sql/ligar_c8_nativos.sql`: grava a chave e agenda o passo, numa transação. Só entra entrega concluída **depois** dessa hora, em `rf-sistemas/solutions-estudio`. Resposta esperada: a chave e `agendas` = 1.
3. Acompanhar, sem gravar nada: `select id, pts_hml.c8_nativos_vez(id) from pts_hml.tarefas where pts_hml.c8_nativos_vez(id) is not null;`. Um `erro` ali é tarefa fora da fila.

## Reverter
1. **Parar:** `<P>/sql/desligar_c8_nativos.sql`. Resposta esperada: `0, 0, 409`. Pode ser repetido.
2. **Retirar o delta:** `<P>/sql/c8_nativos_volta.sql`, antes das outras voltas do C-8. Devolve `cb90884` idêntico; recusa se ainda estiver ligado ou se alguma dispensa fosse cair.

O que já foi gravado na cadeia fica.

## Hashes
| | sha256 |
|---|---|
| `c8_nativos.sql` | `96ac60cc5bae54adc2757e26c632db6cb6e97f31ca4682316651f07a823e3774` |
| `c8_nativos_volta.sql` | `e93831b40c9e3cc7bc7242c44f935b8514bf03f07ca7a2052ee35e6fe142f24c` |
| `conferir_nativos.sql` | `ae50b14d8aee6c04ff8ce39e0c79d66d3a6521601dfece557e0829319e2b9f52` |
| `ligar_c8_nativos.sql` | `3776c01ef6d1ad839592cb8b39690662ac64544bceb3a53c659d1ba22639488f` |
| `desligar_c8_nativos.sql` | `b1daafdc7d55812a82815f0acb1d80d038adb7890bb73bfd15a8075bdcacbcfe` |

md5 dos corpos: `c8_vigente` `cce0960bd0030b6fd6d44a8903c538f5`; `c8_rodada` `333d080edcbf8b3bec7ab13cb03ff78c`; `c8_nativos_passo` `9945340288a23bbcec34db7ae8ff1405`; `c8_nativos_vez` `0495044d02777d9b09c1a374395428e0`.

## Limites e pontos para o D3
1. **O HML não foi lido**, e o parecer em `solutions-tests` também não (fora do ambiente da rotina): parti da nota 31. Quem prova o HML é o passo 2.
2. **Falha no meio da gravação continua sendo erro** e desfaz a transação (G04). Não dá para isolar: a trava E-M3 recusa estado gravado dentro de bloco `EXCEPTION`. Ela gasta só o minuto daquela tarefa.
3. Tarefa recusada pelo parecer continua na fila e gasta a vez dela a cada volta, como em `cb90884`.
4. Erro dentro de `c8_vigente` continua derrubando a dispensa da tarefa, como em `cb90884`: `c8_dispensa` responde "não" na dúvida, e o revisor pode ser acionado.
5. Enquanto a mensagem do titular **não foi lida**, ela não derruba a dispensa de uma rodada nova; ao ser lida, vale desde a hora da escrita. Uma nota de rodada gravada nesse intervalo fica na cadeia.
6. `c8_focal` com defeito impede o ramo que grava `executada`, mas não o da nota da rodada nova. Já era assim; não estava nos achados e não mudei.
7. A hora do veto é a que o servidor gravou. A cadeia de hash dos eventos não é reconferida aqui.
8. Depois de instalado, a conferência de `rodada-nova/` acusa as três funções trocadas. É esperado.
9. Laboratório em PG16. Quem escreveu o delta escreveu os testes. A auditoria é do D3.

`sql/*.sql` são gerados por `sql/montar.py`; as funções novas estão em `sql/*.parte.sql`.
