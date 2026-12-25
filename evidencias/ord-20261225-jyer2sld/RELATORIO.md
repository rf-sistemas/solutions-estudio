# Janela do D3: saldo 13 na tabela, 2 no formulário (ORD-20261225-JYER2SLD, TSK-20261223-PYGHAP)

**Situação:** laboratório, em ramo isolado sobre o `main` 9c1c9fe. Nada foi aplicado, publicado, mesclado ou ligado. O HML não foi lido por esta sessão.

## Causa
O 2 é o `max_janela` do D3 em `pts_hml.config.central_politica`: a **trava deliberada do piloto do despertar**. Não é erro de cálculo.

- `d3_despertar_ligar.sql` (commit 76db4fc) grava `"max_janela": 2`. O motivo escrito lá é: no máximo 2 despertares por janela, a ordem e a recuperação dela.
- A nota seq 14 da TSK-20261223-BV78WD registra a aplicação no HML em 24/12, autorizada pelo Renato, com leitura posterior de `max_janela=2`.
- O fim do piloto desligou só o interruptor `d3_despertar`. O roteiro de desligar não mexe na política; só a volta completa mexe.
- O servidor aplica a mesma trava. Sem a checagem da tela, o pedido de 6 receberia 422, "fora de 1..2 (máximo por janela da política)".

São três números diferentes:

| Número | Campo | O que é |
|---|---|---|
| 13 | `saldo_24h` | teto 24 menos 11 usados nas últimas 24 h |
| 2 | `max_janela` | máximo por janela da política; é o que limita hoje |
| 6 | `canais.limite_dia` | limite do canal; o MCP o mostra com o nome `limite_por_janela` |

**Defeitos de apresentação:** a tela chamava o 2 de "saldo" e de "saldo real", e o MCP dá ao limite do canal um nome que parece ser o da política.

**Falta conferir:** a política atual do HML. Os números relatados combinam com `max_janela=2`; um orçamento com custo por acionamento também poderia dar 2, mas o último registro lido tem custo 0. Leitura que confirma:
`select pts_hml.cfg('central_politica')->'desenvolvedor-3', (select limite_dia from pts_hml.canais where agente='desenvolvedor-3');`

## O que mudou
Só `atividade.html` (cen 6 → cen 7):
- uma função única, `limiteJanela`, faz a conta para o texto, o campo e o envio;
- o formulário diz "até 2 nesta janela (máximo por janela da política)", e o aviso diz o que limita e o saldo das 24 h;
- a coluna "Saldo" passou a "Saldo 24 h", e a nota explica que vale o menor limite;
- o limite do canal entrou na conta. Antes, com `max_janela` 12, a tela ofereceria 12 e o servidor recusaria acima de 6.

A trava continua. Passkey, texto assinado, teto, orçamento, bloqueio, escopo e servidor não mudaram. Uma janela já aberta não é afetada.

## Provas
`bash supabase/testes/limite-janela/rodar.sh`: **11/11**. Com `mutacoes`: **9/9** defeitos plantados foram pegos.
Usam a tela num navegador e o `pts_central_janela` real num Postgres descartável, montado com a cadeia do commit 0011b75.
Cobrem o relato reproduzido na tela antiga, 13 com limite 2 e com limite 6, janela de 2 já assinada, teto, bloqueio, orçamento, canal, D1 igual e celular.
Em 72 combinações, o servidor aceita o máximo que a tela mostra e recusa esse máximo mais 1.

- **Simulado:** login, passkey e segredos do disparo. A conferência da assinatura não foi exercida.
- **Suítes `janela2`:** o formato assinado passa 12/12 neste ramo. A parte SQL não monta no `main`, que não tem a cadeia v4 a v5.10 (já era assim). No 0011b75, com a mesma migração, passa 54/54.

## Decisão do titular: manter 2 ou passar para 6
Recomendo **manter 2** enquanto o uso contínuo do D3 não estiver aceito: a decisão 51 aceitou o piloto e exclui o uso contínuo.
Se o Renato quiser 6, a mudança é uma linha, **não aplicada**, com parecer do D3 antes e sem janela aberta:
`update pts_hml.config set valor = jsonb_set(valor, '{desenvolvedor-3,max_janela}', '6') where chave = 'central_politica';`
Acima de 6 seria preciso mudar também o limite do canal. Voltar é gravar `'2'`. A mudança gera o alerta `politica_alterada`.

## Pendências
1. **MCP (fora do `main`):** em `janela-leitura.ts`, renomear `canal.limite_por_janela` para `limite_do_canal` e expor `max_janela`. `protecao-dados.ts` filtra os campos e precisa acompanhar.
2. **Notado, não alterado:** a tela se redesenha a cada 30 s e apaga o que foi digitado no formulário da janela.
3. **Auditoria do D3** deste ramo; depois, publicação pelo Renato.
