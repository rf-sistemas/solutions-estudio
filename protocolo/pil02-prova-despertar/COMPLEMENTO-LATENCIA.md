# PIL-02 — complemento de medição de latência

- **Ordem:** ORD-20261223-V39AYBAJ · **tarefa:** TSK-20261223-PJCHZD
- **Sessão:** bbf5b537-be3a-5a92-8eb6-eb2436e51fb7 (rotina normal do D1, identidade `dev1-rotina`)
- **Relatório anterior:** `protocolo/pil02-prova-despertar/RELATORIO.md`, commit 6e9e6a2ef11c212fbad4056371007f2aac9ac5fe (não repetido aqui)
- **Escopo:** só este documento. Nada foi implementado, configurado ou disparado.

## Resultado
Na primeira prova, a primeira leitura observada veio **453,98 s** depois do aceite: **30,3 vezes a meta de 15 s**.
Aviso e entrega levaram 0,729 s. O atraso está depois do aceite do webhook, e a causa não está comprovada.
A segunda prova só pode ser medida pela Joana, depois da conclusão desta ordem.

## Primeira prova, por trecho
Os tempos medidos são os informados pela Joana no texto assinado da ordem. O D1 não os conferiu no HML.

| Trecho | Tempo | Parte do total | Origem |
|---|---|---|---|
| Fato → criação do envio | 0,007 s | — | medido |
| Criação → HTTP 200 | 0,722 s | — | calculado (0,729 − 0,007) |
| **1. Até o webhook ser aceito** (fato → HTTP 200) | **0,729 s** | 0,1% | medido |
| **2. Espera até a primeira leitura** (aceite → primeira SELECT observada) | **453,98 s** | 86,9% | medido |
| **3. Tratamento** (primeira SELECT → confirmação) | **67,621 s** | 12,9% | calculado (522,33 − 0,729 − 453,98) |
| **Total** (fato → confirmação) | **522,33 s** | 100% | medido |

Os cálculos supõem que "aceite" e "HTTP 200" são o mesmo instante. As partes somam 99,9% por arredondamento.
Gatilho original, 1 tentativa, sem lembrete. Central concluída e PTS em `atribuida`.

## Comparação com a meta
| Contagem até a primeira leitura | Tempo | Acima de 15 s |
|---|---|---|
| Desde o aceite | 453,98 s | 438,98 s |
| Desde o fato | 454,709 s | 439,709 s |

O `LEIA-ME.md` do commit e085645 registra de 17 a 365 s para o ChatGPT começar a agir (mediana ≈ 76 s).
Esta prova passou do maior valor daquela série. São eventos e medições diferentes, então isso não aponta a causa.

## O que cada trecho permite dizer
1. **Antes do aceite:** não explica o atraso. Mesmo zerado, o ganho seria menor que 1 s.
2. **Espera:** pode juntar fila da plataforma, início da execução e consultas ou raciocínio antes da leitura. Os dados não separam essas partes.
3. **Tratamento:** 67,621 s é o tempo entre dois registros, não o tempo de trabalho efetivo.

## Ação proposta (não implementada)
**Na instrução da tarefa do evento, no ChatGPT, tornar `desenvolvedor_evento` (com o `eventId` recebido) a primeira chamada, uma só vez, antes de qualquer outra consulta ou análise.**

- **O que pode reduzir:** consultas e raciocínio feitos antes da leitura, se existirem. Não reduz a espera da própria plataforma.
- **Como avaliar:** comparar aceite → primeira leitura com 453,98 s e com a meta de 15 s. Se continuar muito acima de 15 s com a leitura em primeiro lugar, a espera anterior à primeira chamada passa a ser a principal suspeita.
- **Como desfazer:** guardar o texto atual da instrução e restaurá-lo.
- **Quem decide:** Renato. Se a otimização já feita pela Joana incluir isso, basta medir.

## Horários desta ordem (UTC, 23/12/2026)
| Fato | Horário | Fonte |
|---|---|---|
| Ordem emitida | 14:05:50 | campo assinado `emitida_em` |
| Rotina acionada | 14:05 | aviso de disparo (só traz o minuto) |
| Ordem lida pela ponte | 14:07:53 | pedido 20261223140656-f748aa-ordens |
| Recebimento (201) | 14:09:19 | pedido 20261223140820-1-0df352-recebida |
| Sessão iniciada (201) | 14:09:23 | pedido 20261223140820-2-58d380-iniciada |
| Execução iniciada (201) | 14:09:27 | pedido 20261223140820-3-bfc132-execucao |
| Documento escrito | 14:10:16 | relógio da sessão |
| Conclusão | posterior a este arquivo | vale o horário gravado pela Central |

Os horários da ponte são os do processamento no executor; o oficial é o da Central.
A assinatura da ordem confere também nesta sessão; com o texto alterado, é recusada.

## Limitações
1. É uma única prova: não há mediana, variação nem tendência.
2. "Primeira SELECT observada" é a primeira leitura que a medição enxergou. Atividade anterior sem registro não aparece.
3. O D1 não conhece o conteúdo da otimização da Joana e não a avaliou.
4. O D1 não acessou o HML nem repetiu suítes, como a ordem pede.

## Reversão
Apagar este ramo. Não há mais nada a desfazer.
