# Piloto do D6, primeiro novo desenvolvedor do Maestro

**Laboratório, 26/12/2026. Nada foi ativado, publicado ou aplicado; nenhuma credencial real foi criada.** Autor: D6.

Este pacote não cria mecanismo novo. Ele testa, só com o D6, as peças que o D7, o D4 e o D1 já prepararam, na base `14277c8` (pacote do D7 sobre a Central v2.14-d3). Nenhum arquivo deles foi alterado.

| Arquivo | Para quê |
|---|---|
| `rodar.sh` | roda tudo no laboratório |
| `testes/piloto.test.mjs` | os 24 casos |
| `testes/mutacoes.sh` | planta defeitos e exige que o caso certo reprove |
| `sql/conferir_piloto.sql` | conferência do piloto real, só leitura, com 14 itens |
| `evidencias/` | saídas da última rodada |

"Janela" aqui é a janela assinada pelo Renato, que autoriza os acionamentos. A sessão do D6 termina por instrução da rotina: depois de concluir, qualquer outro comando dela é recusado.

## Parte 1. Laboratório

```
DENO=<deno 2.1.4> D7_TESTS=<clone do solutions-tests> bash piloto-maestro-d6/rodar.sh            # os 24 casos
DENO=… D7_TESTS=… bash piloto-maestro-d6/rodar.sh 'PM-1[67]'                                    # só alguns
DENO=… D7_TESTS=… SCRIPT=mutacoes bash piloto-maestro-d6/rodar.sh                               # defeitos plantados
```

Precisa de PostgreSQL 16 e Node 22. Use o Deno 2.1.4: com o 2.9.10 a checagem de tipos da função da Central não passou aqui.

| Tema | Casos | O que fica provado |
|---|---|---|
| Recebimento | PM-01 a 03 | uma ordem, um acionamento, uma sessão; identidade, assinatura, tipo ou escopo errados são recusados |
| Execução | PM-04, 05 | ramo próprio, sinal, retomada do ponto salvo depois de queda |
| Conclusão | PM-06, 07 | só com push; repetir não duplica; um aviso à Joana; impedimento guarda o commit |
| Cancelamento | PM-08 a 12 | antes de sair, antes de receber e no meio; assinatura falsa não cancela |
| Isolamento | PM-13 a 15 | D1 trabalha junto sem mudar; o D6 não alcança ordem alheia; nada sigiloso no ramo público; parada de emergência |
| Encerramento automático | PM-16 a 21, 23 | por quantidade, por prazo, nunca no meio do trabalho pela quantidade; não reabre |
| Conjunto | PM-22, 24 | ensaio geral; a conferência acusa cada fato errado plantado |

**Reais:** SQL do banco, função da Central, ponte e comando do D6. **Simulados:** GitHub, acionamento da rotina, chaves, passkey do Renato e passagem do tempo (menos no PM-19, com relógio de verdade).

## O que o laboratório achou

**A-1. Vigia desligada no piloto (decidir antes do piloto).** O roteiro do D7 só liga a vigia depois do piloto. Sem ela:

- depois de um cancelamento no meio, o D6 continua marcado como ocupado e recusa a ordem seguinte (PM-12);
- se a sessão cair, ninguém retoma a ordem e ela fica aberta (PM-23).

Uma rodada da vigia resolve os dois. **Proposta:** ligar a vigia (`vigia_ligar.sql`) antes do passo 1 do piloto. Ela só recupera e avisa; não emite ordem nem abre janela assinada.

**A-2. Janela D1=4 e D6=3 não fecha quando o D6 termina (PM-20).** Ela só fecha sozinha quando todos os agentes listados usam a quantidade inteira. Se sobrar acionamento do D1, fica aberta até o prazo de 4 horas. Não é defeito, mas não demonstra o encerramento por quantidade. **Proposta:** janela do piloto só com o D6, com 3 acionamentos. Custo: só existe uma janela assinada por vez, então o D1 não recebe ordem nova enquanto ela estiver aberta, no máximo 4 horas. O trabalho do D1 junto com o D6 fica provado no laboratório (PM-13) e entra na etapa seguinte.

## Parte 2. Homologação do piloto

Só com ordem do Renato. Pré-requisitos: passos 1 a 5 do `adaptadores-d4-d8/ROTEIRO.md` (auditoria do D3, Lote 1, banco, código e identidade do D6), mais a decisão sobre A-1 e A-2.

Depois de cada passo, o D1 roda a conferência e guarda a saída:

`psql … -v janela=<código da janela> -At -F ' | ' -f piloto-maestro-d6/sql/conferir_piloto.sql`

`ainda-nao` é normal durante o piloto. **Qualquer `NAO` para tudo:** aplicar `desativar-d6.sql`.

| Passo | Quem | Fazer | Esperado | Itens |
|---|---|---|---|---|
| 0 | D6 | na rotina, `central.mjs conferir` | `ok: true`, sem problemas | |
| 1 | Renato | sem janela aberta nem ordem em andamento, assinar a janela: `desenvolvedor-6=3`, 4 horas, escopo só com a tarefa do piloto | aberta | 1, 10, 11 |
| 2 | Joana | ordem `informar` | recebida uma vez, concluída, um aviso | 2, 3, 5, 7 |
| 3 | Joana | esperar 10 min; ordem `executar` pequena | sinal durante o trabalho; commit em `claude/d6-<ordem>` | 4, 6 |
| 4 | Joana e Renato | esperar 10 min; outra `executar`; Renato cancela depois do primeiro sinal | o D6 para no contato seguinte e nada entra depois | 8, 9 |
| 5 | ninguém | esperar até 10 min | a janela fecha sozinha, com o motivo "quantidade usada e nada em andamento" | 12, 13, 14 |
| 6 | D3 | conferir as 14 linhas e as evidências | todas `sim` | todos |

Os 10 minutos são o intervalo mínimo entre acionamentos do D6. Cada passo usa um dos 3 acionamentos: se um for gasto à toa, encerrar e assinar outra janela. O teto é de 6 em 24 horas, então cabem duas tentativas no mesmo dia.

**Texto da janela do passo 1:** `JANELA/2 desenvolvedor-6=3 | teto24 desenvolvedor-6=6 | escopo <TSK do piloto>`

**Aprovado:** as 14 linhas `sim` e o parecer do D3. **Reprovado:** qualquer `NAO`, entrega fora do ramo, ação depois do cancelamento ou efeito em D1 ou D3.

### Evidências a guardar

Código da janela e das três ordens; saída da conferência depois de cada passo; link do ramo e do commit; horário do cancelamento e do último contato; motivo e horário do fechamento; confirmação da Joana para cada aviso.

## O que ainda não está provado

- Rotina real do Claude, GitHub Actions real, passkey no aparelho, HML e agendamentos.
- Quanto o D6 demora a parar depois do cancelamento: ele só descobre no contato seguinte, de até 15 minutos pela regra da rotina.
- Um push já feito, ou feito depois do cancelamento no ramo do D6, continua no GitHub. A Central não o aceita como entrega, mas não o apaga.
- Janelas delegadas do D4 não entram neste piloto.

## Voltar atrás

Este pacote não instala nada: basta não usá-lo. No piloto real, `desativar-d6.sql` corta o D6 na hora, e as demais voltas estão no roteiro do D7.
