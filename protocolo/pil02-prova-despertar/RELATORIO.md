# PIL-02 — prova real do despertar da Joana v0.3 (lado do D1)

- **Ordem:** ORD-20261223-X8R32KZ7 · **tarefa:** TSK-20261223-PJCHZD
- **Sessão:** 39833135-e1ed-569e-99c2-78f1100e8e99 (rotina normal do D1, identidade `dev1-rotina`)
- **Escopo:** só este relatório. Nenhum código, banco, função, canal ou credencial foi alterado.

## Resultado
A ordem chegou pela rotina normal, foi validada e teve as fases registradas na Central.
O commit e085645 confere no GitHub.
**O recebimento pela Joana NÃO está comprovado aqui:** ele só pode ser medido por ela, depois que a conclusão desta ordem gerar o evento.

## Horários (UTC, 23/12/2026)
| Fato | Horário | Fonte |
|---|---|---|
| Ordem emitida | 13:18:14 | campo assinado `emitida_em` |
| Rotina acionada | 13:18 | aviso de disparo da rotina (só traz o minuto) |
| Fase `recebida` (201) | 13:21:41 | ponte, pedido 20261223132043-1-4b7e1c-recebida |
| Fase `sessao_iniciada` (201) | 13:21:45 | ponte, pedido 20261223132043-2-af2089-iniciada |
| Fase `execucao` (201) | 13:21:47 | ponte, pedido 20261223132043-3-bfb9a0-execucao |
| Relatório escrito | 13:22:35 | relógio da sessão |
| Conclusão | posterior a este arquivo | vale o horário gravado pela Central; não dá para antecipar aqui |

Os horários das fases são os do início do processamento no executor da ponte
([execução 51342453581](https://github.com/rf-sistemas/solutions-estudio/actions/runs/51342453581)); o oficial é o da Central.
O recebimento foi registrado depois da leitura da ordem, então o intervalo inclui a ida e volta da ponte.

## O que foi conferido
| Item | Resultado | Fonte |
|---|---|---|
| Assinatura e validade da ordem | confere na ponte e de novo nesta sessão; com o texto alterado, é recusada | `custodia/ordens-core.mjs` e chaves do `main` 3a314c8 |
| Commit e085645aade95c904f573e3e745fecafbda7ba8b | existe; é a ponta de `claude/d1-despertar-joana`; pai 3a314c8; 12 arquivos; não está no `main` | GitHub |
| Hashes do pacote | 11/11 conferem | `SHA256SUMS` do próprio commit |
| Versão no código | `mcp-eventos-prova v0.3`, evento `solutions.estudio.desenvolvedor` | `funcao/nucleo.ts` |
| Gatilho no código | grava na fila as fases `conclusao` e `impedimento`; o despacho imediato depende de `despertar_joana` | `sql/despertar_joana_v03.sql` |
| Testes 14/14 e mutações 7/7 | lidos nas saídas gravadas; **não repetidos**, como a ordem pede | `testes/saida-*.txt` do commit |

## Configuração do canal no HML: declarada, não verificada
As notas 6 a 9 da tarefa, escritas pela Joana, declaram: SQL aplicado, borda publicada com o commit conferido,
assinatura do evento verificada, C-8 desligado e despacho imediato ligado às 12:42:29 UTC.
O D1 leu essas notas pela ponte, mas **não confirmou nada disso no HML**.

## Limitações
1. O ambiente da rotina não alcança o HML: a leitura pública de saúde da borda (`?saude=1`) foi recusada pela política de rede (403 no proxy). Nenhum contorno foi tentado.
2. Sem acesso ao banco, a fila, o envio, o aceite HTTP e a confirmação não foram vistos.
3. A auditoria independente do D3 sobre o v0.3 não foi verificada nesta sessão.

## O que falta medir (Joana)
Conclusão gravada → envio → aceite HTTP → primeira leitura → confirmação, a partir do evento desta ordem.
O webhook não foi chamado pelo D1 e nenhum evento foi fabricado.

## Reversão
Apagar este ramo. Não há mais nada a desfazer.
