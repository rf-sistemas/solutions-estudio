# Resultado (26/12/2026, laboratório, ORD-20261226-SPK1M337, sessão 477425ee-0968-5714-9202-21bb5dc86f01)

| Prova | Resultado |
|---|---|
| Suíte nova sobre a r9.1 (`testes-r9-1.txt`) | 16/16 |
| Função r9.3 sobre banco r9.1 e sobre banco r9.2 (`testes-r9-3.txt`) | 16/16 e 16/16 |
| A mesma suíte sem esta entrega (`antes-sem-registros.txt`) | 7 dos 16 reprovam, como devem |
| Defeitos plantados (`defeitos-plantados.txt`) | 28 de 28 detectados |
| Testes da própria nativa, banco e conversa (`regressao.txt`) | r9.1: 89 ok, 2 diferenças · r9.3: 104 ok, 2 diferenças |
| Testes de unidade da nativa | r9.1: 100/100 · r9.3: 112/112 |
| Ciclo automático D1 → D3 → parecer (retorno nativo `f47eb85`) | 71/71, em duas rodadas |

**As 2 diferenças da nativa são intencionais:**
- **CR-01**, última verificação: com o encaminhamento desligado, a pergunta "o que o D1 está fazendo?" agora leva a linha do registro. A frase do modelo continua inteira.
- **SQ-01** compara o banco com outro sem esta peça. A volta idêntica é provada em RG-07.

**Ciclo automático, as duas rodadas:** na primeira, IN-03 e IN-04 falharam porque o meu `conferir.sql` tinha o mesmo nome do arquivo do retorno e o sobrescrevia na bancada. Renomeado para `registros_reais_conferir.sql`; os quatro IN repetidos passam. Os outros 67 não foram repetidos, porque a função e a porta não mudaram.

RG-04, RG-07, RG-10, RG-11 e RU-01 a RU-05 passam também sem o encaixe: provam a porta, o módulo isolado ou o que não devia mudar.

## Não comprovado
HML, Deno, Supabase e modelo reais. O modelo, o `/fire`, o GitHub, as sessões dos agentes e a passagem do tempo são simulados. Nada foi instalado, ligado, publicado ou gasto.

## Correções do parecer D3 `d9f3e1f` (26/12/2026)
| Prova | Resultado |
|---|---|
| Suíte com as correções (`testes-d9f3e1f.txt`): RG 11 + RU 5 + IV 13 + RA 5 | 34/34 |
| Sem V-1/V-2 no banco, `VETOS=0` (`sem-vetos-d9f3e1f.txt`) | IV-2a, IV-2b, IV-4a e RA-3 reprovam, como devem |
| Ciclo automático RN/IN/AC do retorno nativo (`ciclo-d9f3e1f.txt`) | 71/71 |
| Defeitos plantados (`defeitos-d9f3e1f.txt`) | unidade 15/15 · banco 23/23 (10 novos: L-1 ×2, L-2 ×2, V-1 ×3, V-2 ×3) |
| Regressão (`regressao-d9f3e1f.txt`) | nativa 89 ok e as mesmas 2 diferenças intencionais · unidade 100/100 · retorno 71/71 |

Antes da RA-5, dois defeitos plantados da V-2 (titular e número) passavam: a própria conversa já não registra leitura nesses casos, então o IV-4b não provava a regra do banco. A RA-5 grava a leitura à mão e prova que o banco segura sozinho.

## A-1, A-2 e A-3 do parecer D3 `33a8867` (26/12/2026), sobre `69fa77e`
| Prova | Resultado |
|---|---|
| Testes novos sem a correção (`antes-33a8867.txt`) | 7 de 7 reprovam |
| Suíte com a correção (`testes-33a8867.txt`): RG 11 + RU 5 + IV 13 + RA 12 | 41/41 |
| Ciclo automático RN/IN/AC (`ciclo-33a8867.txt`) | 71/71 |
| V-2 integrada do D4 (`testes/joana/v2-continuidade`) | CD-1 a CD-5: 5/5 |
| Defeitos plantados, só os três novos | 3/3 |

Observação: "Ok, no aguardo." depois da frase segura, porque "aguard…" continua na lista de freios; fica do lado seguro e não mudei a correção do D3.

## R-1 e R-2 do parecer D3 `d42ffb8` (26/12/2026), sobre `07229c8`
| Prova | Resultado |
|---|---|
| Testes novos RA-11..RA-14 sem correção (`antes-d42ffb8.txt`) | 5 de 6 reprovam (o RA-13c já segurava: "pare" estava na lista) |
| Só com `aplicar.mjs` do D3, sem a guarda do relato | RA-12 e RA-13b reprovam: a guarda do D1 é necessária |
| Suíte com tudo (`testes-d42ffb8.txt`): RG 11 + RU 5 + IV 13 + RA 18 | 47/47 |
| Ciclo automático RN/IN/AC (`ciclo-d42ffb8.txt`) | 71/71 |
| V-2 integrada do D4 (`testes/joana/v2-continuidade`) | 5/5 |
| Consolidada com o C-06 atualizado (`consolidada-c06-d42ffb8.txt`) | 12/12 |
| Defeitos plantados novos (`defeitos-d42ffb8.txt`) | 3/3 |
