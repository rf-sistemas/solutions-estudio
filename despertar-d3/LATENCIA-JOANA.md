# Atraso da Joana na recuperação do Modo M

**Conclusão:** o atraso está quase todo na espera até o ChatGPT começar a agir, não na nossa entrega. O despertar do D3 não corrige isso.

Os três tempos vêm do texto da ordem; esta sessão não os mediu nem leu o HML. É **uma** amostra, de uma **recuperação**, não da prova
original. Supõe-se que os dois últimos contam a partir do aceite.

| Trecho | Tempo | Parte do total (338,4 s) | De quem é |
|---|---|---|---|
| Envio → aceite do evento | 0,795 s | 0,2% | nosso, mais rede |
| Aceite → primeira SELECT | 260,14 s | 76,9% | ChatGPT acordar e decidir agir |
| Primeira SELECT → confirmação | 77,46 s | 22,9% | Joana lendo, raciocinando e chamando ferramentas |

- Os 260 s cabem na faixa já medida em 21/12 (17 a 365 s, mediana de cerca de 76 s; ramo `claude/d1-latencia-joana`, `0de2570`). É um caso lento, mas não inédito.
- Com esses três tempos não dá para separar fila da plataforma de raciocínio antes da primeira SELECT.
- Não há indício de lentidão na Central. Otimizar a entrega economizaria menos de 1 s.

## O que muda no fluxo
- **Ordem emitida → D3:** com a proposta, o `/fire` sai na mesma chamada que emite a ordem. A Joana sai desse trecho.
- **Conclusão do D1 → ordem ao D3:** continua dependendo de a Joana acordar. É onde o atraso permanece.

## Próximos passos, separados desta entrega
1. Medir pelo menos 10 eventos originais, cada um com quatro horários: aceite, primeira chamada ao MCP, última leitura e confirmação.
2. Nos 77 s, testar uma única leitura consolidada e a confirmação do recebimento antes da análise. O ganho é hipótese, não medida.
3. Se a espera de 17 a 365 s for inaceitável, o caminho já estudado é a Joana pela API. Tem custo e depende do Renato.
