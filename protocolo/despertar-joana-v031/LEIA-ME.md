# Despertar da Joana v0.3.1: avisos que se perdiam (D1, 24/12/2026)

- **Ordem:** ORD-20261224-SJXLFKGA · **tarefa:** TSK-20261223-WFD56V · **sessão:** d64a57a9-6713-59c9-8dca-e429fbdf7339
- **Situação:** laboratório. Nada foi aplicado, implantado, mesclado ou ligado. O HML não foi consultado: a rotina não tem acesso a ele.
- **Base:** despertar v0.3 (`e085645`). Parte da análise `ea75233` e do parecer do D3 (nota 21).

## Resultado
O v0.3 perde avisos em cinco situações, todas reproduzidas. O delta corrige as cinco só com SQL, sem mudar a borda nem a mensagem.
Ele **não** explica o caso da GRR9V4D9 (atividade 501), em que faltou o identificador na entrega. Nada no código lido mostra envio sem identificador.

| Situação | v0.3 | v0.3.1 | Prova |
|---|---|---|---|
| Assinatura vence ou é cancelada e volta com endereço **novo** | O fato do intervalo nunca sai | Sai uma vez no novo | DR-03, 04, 13 |
| Endereço antigo ativo, mas esgotado (5 tentativas) | O novo não recebe | O novo assume | DR-06 |
| Vence **entre a criação e o despacho**, renova no mesmo endereço | Fica com 0 tentativas e nunca sai | Sai uma vez, com o mesmo eventId | DR-12 |
| Pedido de despacho perdido (borda fora do ar) | Nunca sai | É pedido de novo após 2, 4, 8, 16, 32 e depois 60 min, até 48 h | DR-14 |
| Endereço responde 410, ou esgota as tentativas, e a **mesma** assinatura é verificada de novo | Nunca mais sai | Uma nova chance por verificação | DR-16, 17 |

Renovar no mesmo endereço já funcionava no v0.3 quando o fato nasceu com a assinatura vencida (DR-02).

## Respostas ao parecer do D3 (nota 21)
- **R-1, confirmado.** A proposta da análise `ea75233`, `min(criada_em)`, derruba o DJ-13: a segunda assinatura puxaria fatos da primeira. Ela foi **descartada**.
  No lugar, o endereço novo só herda o fato se havia assinatura anterior da mesma pessoa e nenhuma outra ativa responde por ele.
- **R-2, confirmado.** Sem a regra da linha 41, o DJ-00 continua passando; quem falha são o DJ-05 e o DJ-13. O DR-01 agora testa a regra diretamente.
- **R-3, confirmado** (DR-12) e corrigido.
- **R-4, reduzido.** O endereço novo continua a contagem dos lembretes. Um fato já avisado 3 vezes gera só mais 1 aviso por endereço novo (DR-08).
- **R-5, não corrigido.** As mensagens do Estúdio (v0.2) têm a mesma exclusão e a mesma falha de 0 tentativas. Estão fora do escopo desta ordem.

## Falta do identificador e confirmação recusada (GRR9V4D9)
**Provado no laboratório**
- Todo envio leva o eventId em dois lugares: no corpo e no cabeçalho `webhook-id` (DR-20).
- Ele **não** está dentro de `data`. Se a plataforma mostrar à Joana só o `data`, ela fica sem o identificador. Isso é hipótese, não causa comprovada.
- `desenvolvedor_pendentes` devolve o eventId a partir da atividade ou da ordem. Se o fato nunca teve envio, o eventId vem vazio e a confirmação não é possível.
- Confirmação recusada, sem eventId, com eventId errado, de outro login ou com erro do banco **não** marca o fato como tratado (DR-18).

**Limitação**
- O servidor não registra recusa de consentimento do ChatGPT: o pedido nem chega. Por isso a causa da recusa de hoje continua em aberto.
- Para separar os casos, `sql/medir.sql` mostra `chamadas_no_servidor`. Zero depois do aceite indica parada antes do nosso servidor.
- Pôr o eventId também em `data` seria simples, mas muda o contrato da mensagem, que a ordem manda preservar. Fica como decisão, depois de medir.

## Medição real (meta de 15 s, sem promessa)
Rodar `sql/medir.sql` (só leitura) sobre ao menos 10 avisos reais que já ocorram; não é preciso criar ordem.

| Trecho | Coluna | Quem controla |
|---|---|---|
| Fato até o aceite HTTP | `s_fato_aceite_http` | Nós e a rede |
| Aceite até a primeira chamada | `s_aceite_primeira_chamada` | ChatGPT |
| Fato até a primeira chamada (a comparar com 15 s) | `s_fato_primeira_chamada` | Os dois |
| Fato até a confirmação | `s_fato_confirmacao` | Os dois |

- O aceite HTTP não é leitura. A primeira chamada é aproximada: o registro não guarda o nome da ferramenta nem o eventId.
- Leitura feita pelo outro conector (`central_atividade`) não aparece nessa medição.
- Este delta evita perdas. Ele não reduz a espera do ChatGPT.

## Roteiro no HML (só com auditoria do D3 e autorização do Renato)
1. Rodar `sql/conferir_antes.sql` (só leitura). As duas funções têm de dar `igual`. A 2ª consulta mostra se o ChatGPT troca o endereço; a 3ª, quantos fatos podem sair.
2. Aplicar `sql/despertar_joana_v031.sql`. Se o banco não for o v0.3, ele para com erro e nada muda.
3. Esperar 2 ciclos (2 min) e rodar `sql/medir.sql`.
4. **Para voltar:** `sql/despertar_joana_v031_volta.sql`. As funções e o esquema ficam idênticos ao v0.3. Envios e confirmações já gravados permanecem.

**Atenção:** o primeiro ciclo pode soltar de uma vez os pendentes das últimas 48 h. Não há teto por ciclo.

## Limites que ficam
- Se o endereço antigo segue ativo e aceita (2xx) sem ninguém ler, o novo só assume quando o antigo vencer (até 24 h).
- Fato com mais de 48 h não é reenviado; continua em `desenvolvedor_pendentes` por 7 dias.
- As assinaturas são por pessoa e evento, sem separação por projeto, como no v0.3. O isolamento testado é por pessoa e evento (DR-11).

## Provas (`evidencias/saida-testes.txt`)
| Prova | Resultado |
|---|---|
| Suíte nova no v0.3 | 7/20: as 13 falhas incluem as perdas acima. O DR-15 falha por não existir novo pedido, não por perda |
| Suíte nova no v0.3.1 | 20/20 |
| Suíte do v0.3, sem alteração, no v0.3.1 | 14/14 |
| Defeitos plantados | 14/14 pegos |
| Volta | 6 funções e esquema idênticos ao v0.3 |

O ChatGPT e o pg_net são simulados. Para repetir, na raiz: `bash protocolo/despertar-joana-v031/testes/rodar.sh` (cerca de 25 s; requer deno e PostgreSQL 16).
