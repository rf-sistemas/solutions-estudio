# PIL-03 — recuperação dos avisos pendentes ao renovar a assinatura (análise)

- **Ordem:** ORD-20261223-XE3KE0W9 · **tarefa:** TSK-20261223-WFD56V
- **Sessão:** adc6fde9-bc99-5ee3-b936-0816d7af2c3c (identidade `dev1-rotina`)
- **Escopo:** só leitura do GitHub. Nenhum código foi editado, aplicado ou testado. O HML não foi consultado.

## Resultado
A exclusão está em **uma condição**: `q.em >= a.criada_em`, linha 41 do SQL do despertar v0.3.
- **Renovar com o mesmo endereço de retorno:** pelo código, os pendentes de até 48 h já são recuperados, porque `criada_em` não muda.
- **Renovar com endereço novo:** nasce outra assinatura e tudo o que é anterior a ela fica de fora. É esse o caso a corrigir.

## Onde está
| O quê | Arquivo e linha | Commit |
|---|---|---|
| Regra que exclui | `protocolo/despertar-joana/sql/despertar_joana_v03.sql:41` | e085645aade95c904f573e3e745fecafbda7ba8b (ramo `claude/d1-despertar-joana`, fora do `main`) |
| Identidade da assinatura (usuário + endereço + evento + argumentos) e prazo máximo de 24 h | `protocolo/despertar-joana/funcao/nucleo.ts:139` e `:148` | o mesmo |
| Renovação: mantém `criada_em`, troca segredo e prazo | `supabase/prova/prova_eventos_v02.sql:24-28` | 8055f4935f4f94832064dbf7ba0b57b90d7a5b2d (ramo `claude/d1-eventos-estudio`) |
| Reenvio | `supabase/prova/prova_eventos_v02.sql:90-98` | o mesmo |

O teste DJ-00 confirma que a exclusão é intencional: "a assinatura não puxa o passado".

## O que já existe
| Mecanismo | O que faz | Limite |
|---|---|---|
| `recuperar` (v0.3, l. 30-36) | Põe na fila os fatos de 48 h que o gatilho perdeu | Só enche a fila; quem envia é `emitir` |
| `emitir` (l. 38-56) | Um envio por par assinatura e atividade | Aplica a regra da linha 41 |
| `pendentes` (v0.2) | Reenvia com o mesmo eventId | Só envios com 1 a 4 tentativas, sem resposta 410/413 e com a assinatura original ativa |
| `lembrar` (l. 58-78) | Até 2 lembretes do que foi entregue e não confirmado | Só pela assinatura que recebeu |
| `desenvolvedor_pendentes` (l. 105-108) | A Joana lista o que não confirmou em 7 dias, seja qual for a assinatura | Ela precisa pedir; serve de saída sem mudar código |

## Ponto mínimo proposto (não aplicado)
Trocar só a condição da linha 41, usando a primeira assinatura do mesmo usuário para o mesmo evento:

```sql
-- hoje
and q.em >= a.criada_em
-- proposta
and q.em >= (select min(s.criada_em) from prova_eventos.assinaturas s where s.user_id = a.user_id and s.nome = a.nome)
and q.em > now() - interval '48 hours'
```

- **Mantém:** a primeira assinatura continua sem puxar o passado (DJ-00).
- **48 h exatas:** hoje o limite usa `entrou_em`, a entrada na fila. Um fato recuperado tarde pode sair com mais de 48 h; a segunda linha fecha isso.
- **Idempotente:** seguem valendo o eventId determinístico, as chaves únicas de `envios` e `dev_envios` e o filtro `tratada_em is null`. Rodar o ciclo de novo não cria outro envio.
- **Quando sai:** no ciclo seguinte à renovação, agendado a cada minuto. Só o SQL muda; a borda não.

## Lacuna vizinha, fora do ponto mínimo
`pendentes` exige `tentativas between 1 and 4`. Se o pedido de despacho se perder antes de chegar ao banco, por exemplo com a borda fora do ar, o envio fica com 0 tentativas.
Ele não é reenviado, e `emitir` o pula porque o envio já existe. Mudar para `between 0 and 4` cobriria o caso, mas altera uma função do v0.2 que também atende às mensagens do Estúdio. Convém decidir à parte.

## Riscos da proposta
1. **Rajada:** a renovação pode soltar vários avisos de uma vez, cada um acordando a Joana. Não há teto por ciclo; vale considerar um.
2. **Aviso repetido:** algo entregue pela assinatura antiga e não confirmado sai de novo, com outro eventId. Confirmar um deles encerra todos. Com duas assinaturas ativas, as duas recebem.
3. **Fato antigo:** até 48 h depois, a situação pode ter mudado. A Joana deve ler `desenvolvedor_evento` antes de agir.
4. **Cancelamento proposital:** quem cancelar e assinar de novo recebe também os fatos do intervalo, até 48 h.

## Provas a exigir antes de aplicar
- DJ-00 continua passando.
- Renovação com o mesmo endereço e com endereço novo: cada pendente sai uma vez, mesmo com dois ciclos.
- Fato tratado, ou com mais de 48 h, não sai.
- Mutação: voltar à condição antiga tem de derrubar o teste do endereço novo.

## Código × estado operacional
- **Achado em código:** tudo o que está acima, lido nos commits citados.
- **Não verificado:** se o HML roda exatamente esses commits, se a assinatura está ativa ou vencida, quantos pendentes existem e se o ChatGPT troca o endereço ao renovar. Este último ponto define qual dos dois casos ocorre na prática.

## Reversão
Apagar este ramo. Não há mais nada a desfazer.
