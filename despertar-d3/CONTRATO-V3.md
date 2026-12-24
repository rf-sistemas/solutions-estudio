# Contrato mínimo da rotina v3 do D3 (parte do A-1 que não está neste repositório)

**Pendente.** A rotina v3, o conferidor Ed25519 da Edge e o verificador offline ficam no `solutions-tests`, que a rotina do D1 não alcança. Nada aqui prova
o comportamento deles. Quem tem acesso precisa conferir, alterar se for o caso e rodar o teste abaixo.

## O que a v3 deve fazer
| # | Situação | Comportamento | Ponto a alterar |
|---|---|---|---|
| 1 | 403 "ordem vinculada a outra sessão" | parar. Nenhuma fase, impedimento ou nota; não tentar pelo HMAC; dizer só no relatório da sessão | tratamento da resposta de fase |
| 2 | 409 com `cabeca` | se a cabeça for o próprio pedido que ficou sem resposta, seguir; senão, parar | conferência da cabeça antes de reenviar |
| 3 | mais de uma ordem válida | atender **uma** por sessão: a mais antiga. As outras ficam como estão | leitura das ordens (hoje até 2, A-2) |
| 4 | validade menor que a duração da sessão | não registrar `recebida`; dizer no relatório | antes da primeira fase (A-3) |

## O que a Central passa a responder
A segunda sessão recebe `{"status": 403, "erro": "ordem vinculada a outra sessão até reabertura ou reacionamento"}`, **sem** o campo `d3`: nada entrou na
cadeia. É o formato que `d3_executar` já usa no 401. Edge, passo 0 e verificador não podem exigir `d3` nesse 403 nem esperar esse pedido na cadeia.

## Teste para rodar com a v3 real
Em laboratório, com chave de teste e banco descartável com `sql/d3_sessao_unica.sql` aplicado:
1. Emitir uma ordem `auditar`. Iniciar a sessão A e deixá-la registrar `recebida`.
2. Iniciar a sessão B para a mesma ordem. **Esperado:** B leva 403 e encerra; a cabeça da cadeia não muda; nenhuma linha nova em `ordem_atividade`, `eventos` ou `d3_fora_da_cadeia`.
3. Deixar A seguir. **Esperado:** A conclui, com uma só `conclusao`, `parecer_autenticado` verdadeiro e o verificador offline aprovando a cadeia.
4. Repetir sem `d3_sessao_unica.sql`. **Esperado:** A para com 409 e a ordem fica em `recebida`. Se isso não acontecer, a causa do A-1 não é a descrita no `LEIA-ME.md`.
5. Com duas ordens válidas abertas, iniciar uma sessão. **Esperado:** só a mais antiga é atendida.

O equivalente com a rotina simulada é DD-20 a DD-25: `bash despertar-d3/testes/rodar.sh`.
