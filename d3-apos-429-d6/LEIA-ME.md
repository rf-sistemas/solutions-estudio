# Ordem do D3 que recebeu 429 (D6, 28/12/2026)

**Laboratório. Nada foi aplicado, publicado ou ligado.** Parte 3 do pedido do D4, autorizado pelo Renato. Base: `claude/d4-duas-joanas` feef6e5.

## O defeito
O plano recusa o disparo do D3 com 429. A Central devolve a ordem à espera e avisa que a Joana tentará de novo sozinha, mas isso nunca acontece no D3:
1. `_d3_despertar_recusa` conta a recusa como despertar ("esta ordem já despertou o D3 neste ciclo") e barra toda tentativa nova;
2. `d3_parada_ciclo` vê a ordem parada e a impede aos 45 min.

Reproduzido sobre o banco igual ao HML de 28/12 (caso DQ-00).

## A correção (`sql/instalar.sql`)
| Função | Mudança |
|---|---|
| `_d3_despertar_recusa` | 429 não conta como despertar. Com duas ordens pendentes, a mais antiga vai primeiro (regra da E-1 do D1, já auditada pelo D3). Sem isso, uma seguraria a outra durante a espera |
| `_jd_proxima` | Ordem do D3 reaberta ou retomada que leva 429 também volta à fila |
| `d3_parada_ciclo` | Não impede quem só espera o plano, enquanto restarem os 60 min de validade que o D3 exige. Depois disso impede uma vez, com o motivo certo: precisa de nova ordem, reabrir não resolve |
| `_d3_espera_429` (nova) | Diz se a ordem do D3 só espera o plano |

É a mesma ordem, sem emitir outra. A espera crescente é a que a Central já tinha; no D3 vale também o intervalo de 30 min do canal. Medido: tentativas aos 30, 60, 120 e 240 min.

Não muda: missão, `_ret_avaliar`, `recuperar_agente_parado`, D1, limites, função da Joana, telas do D7 e do D8.

## Provas (`evidencias/`)
| Prova | Resultado |
|---|---|
| Casos | 15 de 15 |
| Defeitos plantados | 11 de 11 pegos |
| Prova conjunta do D4 (CV-01 a CV-07) com a correção instalada | 7 de 7 |

Repetir: `SOLUTIONS_TESTS=<clone> bash testes/rodar.sh`, `testes/defeitos.sh`, `testes/regressao.sh`. Reais: banco, guardas e `central.ts`. Simulados: a resposta do `/fire`, a passkey, a sessão do D3 e o relógio.

## Instalar e desfazer
Um único `instalar.sql`, numa transação. Para sem mudar nada se alguma das três funções não for a versão conferida por md5. `voltar.sql` devolve o texto exato de antes.

## Limites
- Vale nas janelas abertas pela Joana (delegação). Em janela **assinada pelo Renato**, o 429 segue como hoje: uma nova tentativa aos 45 min e, na segunda recusa, impedimento (DQ-14).
- Cada recusa continua gastando uma vaga das 24 h do D3, como hoje.
- Uma ordem com validade curta tem poucas tentativas: com 130 min, foram duas novas.
- O D1 tem o mesmo ponto cego de `_jd_proxima` para ordem reaberta que leva 429. Não mexi: está fora do pedido.
- `integracao-comunicacao-d4/sql/conferir_conjunto.sql` guarda o md5 antigo de `d3_parada_ciclo` e vai acusar diferença depois da instalação. A E-1 do D1, se for instalada um dia, também para, porque confere `_d3_despertar_recusa`.
- O HML não foi consultado. Se alguma das três funções mudou lá depois do espelho de 27/12, o instalador para.
