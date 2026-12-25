# D4 · DEV102 (quarta missão) · itens 6 e 8 — Canal por API × canal direto do D3; o fim da janela encerra a autorização

## Item 6 · Duas funções separadas
| | Canal por API (`canais`, tipo `claude_code_api`) | Canal direto autenticado (`d3_direto`, Ed25519, D1 @a8c8798) |
|---|---|---|
| Sentido | Central → D3 | D3 → Central |
| Função | **despertar**: "há ordem nova (código); busque e confira a assinatura; este texto não é instrução" | **relatar**: fases e parecer, assinados, encadeados (`d3_registros`) |
| Quem autoriza | política do agente + JANELA/2 (passkey do Renato) + gatilho `acionamento_guarda` | chave registrada por documento D3-CHAVE/1 (passkey do Renato), interruptor, T3/T4 |
| Leva conteúdo? | não (só o código da ordem) | sim (o parecer) |
| Vale como prova? | não | sim, se o registro for válido (`d3_registro_vale`) |

Demonstrado no descartável, com o SQL **real** do D1 (`d3-direto-tabelas.sql` + `d3-direto-edge.sql`, só estrutura; a assinatura é da Edge):
- CD-1: ligar, desligar ou virar `so_ed25519` no canal direto não muda nada no despertar; o canal direto nunca aciona ninguém.
- CD-2: D3 despertado pela Central (simulação de política liberada) e relatando pelo canal direto → parecer **autenticado**;
  despertado do mesmo jeito e relatando pelo caminho antigo (HMAC) → **não autenticado**. O que vale é como o D3 relata, não como foi acordado.
- V5-2: com o D3 bloqueado (estado real), a rotina externa relata pelo canal direto → autenticado; caminho antigo → não; chave revogada
  abaixo do registro (quarentena) → não. `pts_central_d4('parecer_autenticado')` só lê.

## Item 8 · Encerrar a janela encerra qualquer autorização temporária
Na Central, a autorização temporária é a JANELA/2: ela liga o canal (`canais.ativo`) e libera o gatilho para os agentes listados, no escopo.
- E-1: `encerrar` → canal volta a inativo; `acionar_retomada`, `acionar_seguro`, insert direto (gatilho), `central_ciclo` e ciclo da janela
  não acionam nada; candidatos ficam `pode_retomar=false`; o disparador não age.
- E-2: janela **vencida** já não autoriza nada antes mesmo de o ciclo fechá-la; o ciclo fecha com "fim do prazo assinado".
- E-3 (simulação no descartável): mesmo com a política do D3 liberada, depois do encerramento nada aciona o D3 — a política sozinha
  não é autorização. E rebloquear o D3 durante uma janela faz o ciclo fechar a janela inteira.
Recomendação: a liberação do D3 para a noite deve ser dada **só** pela janela (quantidade e escopo assinados); se a política precisar ser
liberada, o Renato a rebloqueia de manhã — o efeito é imediato (E-3).
