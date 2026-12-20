# Proposta técnica · Gestão inteligente de custos de IA (itens 3 a 7 da Demanda 20)

## Princípio

**Um livro único, uma tabela de preço única e uma reserva antes de cada gasto.** Quem usa IA (Motor do Estúdio, IAP, Maestro,
Estação) pede ao controle **antes** de chamar e devolve os números reais **depois**. O controle não chama IA nenhuma.

```
pedido de tarefa ──► classificador (complexidade 1..5) ──► seletor ──► IA própria homologada?  ── sim ──► executa local
                                                             │                                         │ (energia + infra)
                                                             └── não ──► IA paga mais barata e capaz    ▼
                                                                          │                          livro único
                                                     autorização do Renato cobre pessoa+projeto+IA?    (hash encadeado)
                                                                          │ sim                          ▲
                                                     reserva do pior caso cabe em TODAS as regras? ──────┘ liquidar / liberar
                                                                          │ não → impedimento explicado (nunca troca silenciosa)
```

## 3. Controle de consumo por dimensão

Cada lançamento do livro (`nucleo/livro.mjs`, tabela `custos_ia.lancamentos`) carrega **todas** as dimensões pedidas:
IA (modelo, provedor, rota), funcionário, projeto, cliente, demanda, ordem, tipo de tarefa, autorização, dia e mês (fuso da
Bahia). Qualquer recorte sai do mesmo livro (`agregar([...])`, `custos_ia.painel()`), e a soma de cada recorte bate com o total
(testado: T11, P19). Dinheiro em inteiros de micro-real: milhares de chamadas de frações de centavo não erram a soma (T01).

## 4. Seleção de IA por complexidade, capacidade e custo

- `nucleo/classificador.mjs`: complexidade 1..5 por regra fixa e explicada (tipo, tamanho da entrada, altera código, usa
  ferramentas, criticidade, reprovação anterior). Não usa IA para classificar.
- `nucleo/catalogo.mjs`: cada IA declara capacidade 1..5, tipos que faz, contexto, preço (pagas) e vazão/vagas/potência (próprias).
- `nucleo/seletor.mjs`: descarta (com motivo) o que não faz o tipo, não tem capacidade, não cabe no contexto, ou recebe dado
  sensível fora da rota local. Entre as pagas capazes, escolhe a de **menor custo máximo para esta tarefa**, contando as voltas
  com ferramentas (cada volta reenvia o que já foi produzido).
- Efeito medido na simulação, com as **mesmas tarefas**: seleção por complexidade gasta **14 % a 22 % menos** que usar um modelo
  só para tudo, como o Motor faz hoje (T13; `simulacao/resultados/SIMULACAO.md`).

## 5. Prioridade da IA própria só onde estiver homologada

A IA própria entra **primeiro**, mas só para o par (tipo, complexidade) que estiver na sua `homologacao`, com evidência e
validade. Hoje a tabela está **vazia** (nenhuma tarefa da IAP aprovada; `ia_participacao` = 0), então o seletor não a escolhe
para nada e diz por quê. A homologação proposta: o D3 aprova N execuções reais do tipo (ex.: 20 seguidas sem reprovação) e o
registro ganha a linha `{tipo: {nivel_max, evidencia, valida_ate}}`. Dado sensível continua indo **só** para a rota local; sem IA
local disponível, vira impedimento (como já é na IAP, R-PTS-04). Fila da IA própria: se a espera passar do aceito pela tarefa, a
tarefa vai para a paga autorizada ou vira impedimento, nunca espera sem prazo.

## 6. Autorização individual do Renato para serviço pago

`nucleo/autorizacao.mjs` (formato `AUTORIZA-IA/1`) e tabela `custos_ia.autorizacoes`:
- Nenhuma chamada paga sem autorização vigente que cubra **ao mesmo tempo** o funcionário, o projeto e a IA (e a demanda, se
  restringir). Sem curinga: cada pessoa e cada IA por nome. Validade de no máximo 30 dias. Teto em R$ próprio (vira regra de
  orçamento) e, opcional, máximo por chamada.
- Só o Renato emite (`emissor = renato`). Texto não autoriza: vale a **assinatura** sobre o texto canônico. No protótipo,
  Ed25519 com chave gerada no teste; na integração, a mesma conferência de passkey da custódia do Estúdio
  (`custodia/ordens-core.mjs` → `conferirPasskey`, chave fixada em `custodia/renato-passkey.json`). Reapresentação recusada;
  revogação também assinada.

## 7. Limites, alertas e bloqueios automáticos

`nucleo/orcamento.mjs` e `custos_ia.reservar/liquidar/liberar/destravar`:
- Regra = dimensão + valor (`*` = cada um tem o seu) + período (dia, mês, total) + limite em R$. Exemplos da simulação:
  global R$ 60/dia e R$ 1.000/mês; cada funcionário R$ 15/dia; cada projeto R$ 400/mês; cada cliente R$ 500/mês; cada demanda
  R$ 12; cada ordem R$ 10; Sonnet R$ 45/dia. **Os valores são do Renato**: os da simulação são só exemplo.
- **Antes**: reserva do pior caso; só nasce se `gasto + reservado + pedido ≤ limite` em todas as regras (atômico: trava no
  banco; testado com 400 pedidos simultâneos em JS e 30 processos em PG16, sem estouro).
- **Alertas**: 50 %, 80 % e 100 % de cada regra, uma vez por período; cada recusa vira alerta `bloqueio`.
- **Bloqueio automático**: (a) recusa da reserva; (b) se o fornecedor cobrar mais que o previsto e o real passar do limite, a
  regra fica **travada** para aquela chave até o Renato destravar, mesmo que o dia vire.
- Retorno incerto (rede, 5xx, resposta sem `usage`) conta pelo pior caso; recusa comprovada (4xx exceto 408) libera — a mesma
  regra B-04 da IAP.

## O que o protótipo NÃO faz

Não chama IA, não tem tela, não aplica SQL em ambiente nenhum, não tem credencial. Não altera Motor, IAP, Central, MCP nem o
canal da Joana. Itens que dependem de outro agente estão no `PLANO-INTEGRACAO.md`.
