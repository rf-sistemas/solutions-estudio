# Joana v1.7: uma Joana só, entre o ChatGPT e o Solutions

D1, 22/12/2026. Ramo `claude/d1-joana-contexto`. A v1.6 (`c783c6c`) e os testes aprovados dela ficam como estão.

**Nada foi implantado. Não houve despesa.** O D4, o D6 e o D8 não foram tocados.

## A ideia em uma linha

A continuidade não vem de copiar a memória do ChatGPT. Ela vem de as duas pontas usarem **a mesma memória e o mesmo painel**, que ficam no Solutions:
- a Joana do Estúdio recebe essa memória e esse painel a cada resposta;
- a Joana do ChatGPT lê e propõe nos mesmos lugares pelo servidor MCP que ela já usa (login "Joana (ChatGPT)", papel `joana`).

Só o Renato aprova o que entra na memória.

## Achado que mudou o desenho

A memória está vazia (0 itens) porque **ninguém consegue aprová-la hoje**:
- as operações do Renato (transferir, aprovar, recusar, revogar) existem na porta `joana_integral`;
- mas essa porta só responde quando a chamada traz ao mesmo tempo o papel de serviço e o login do Renato;
- o navegador do Renato não tem o papel de serviço, e nenhuma tela do Estúdio chamava essas operações.

## Os 6 pontos

| # | Pedido | Como fica | Onde |
|---|---|---|---|
| 1 | Memória centralizada, persistente e compartilhada | `joana_memoria` (a que já existia) é a memória única. A Joana do Estúdio já a recebia; a do ChatGPT passa a ler (`memoria_joana`) e propor (`memoria_propor`) no MESMO lugar. O Renato aprova numa tela nova, **Memória da Joana**. | SQL `joana_memoria_mcp` e `joana_memoria_renato`; MCP v22; `paineis/estudio-memoria.js` |
| 2 | Transferência segura e autorizada | `memoria_transferir`: a Joana do ChatGPT manda o que acumulou, uma linha `[escopo] tipo: texto` por item. Tudo entra **pendente**; o Renato aprova item por item. Exige o login MCP ativo de papel `joana`. Limites: 5 lotes por dia, 100 mil caracteres por lote, 30 propostas por hora. Repetidos não duplicam. O texto do lote fica guardado com o hash. | `joana_memoria_mcp('transferir')` |
| 3 | Atualização contínua | **(a)** O painel traz a cada resposta a linha do tempo dos últimos 14 dias: entregas, aprovações e correções do canal, passos das ordens do Maestro e propostas decididas. **(b)** `sincronizar_decisoes()` transforma decisões já tomadas pelo Renato (propostas aprovadas, tarefas aprovadas ou publicadas) em itens pendentes, sem repetir. O agendamento (pg_cron, sem custo) só é ligado na implantação. | painel v1.7; `joana_memoria.sincronizar_decisoes` |
| 4 | Consultar e coordenar o Maestro, respeitando as autorizações | **Consultar:** as duas Joanas veem o mesmo painel (tarefas abertas, equipe, bloqueios, linha do tempo); a do Estúdio também tem `consultar_maestro`, só leitura. **Coordenar:** continua pelo caminho já autorizado, as ferramentas `ordem_emitir` e `pts_*` do MCP, com a JANELA/2, o roteamento e a custódia da chave. A Joana do Estúdio **não ganha** poder de emitir ordem; ela descreve o passo e pede a confirmação. | sem mudança no caminho autorizado |
| 5 | Mesmo nível de inteligência | Ver abaixo. A v1.7 traz uma **camada profunda opcional**, desligada por padrão: coordenação, estratégia, prioridade, prazo e pedidos longos vão a um modelo maior quando o Renato ligar; o resto continua no modelo rápido. Os preços já ficam cadastrados, para o teto de gasto valer. | `modelo_profundo` e `esforco_profundo` em `joana_memoria.config` |
| 6 | Limitações reais do ChatGPT | Ver abaixo. | — |

## 5. Mesmo nível de inteligência: é viável?

- **Mesmo modelo: sim, em parte.** Os modelos da família que o ChatGPT usa estão na API da OpenAI e podem ser ligados na camada profunda. Na tabela da OpenAI, por milhão de tokens:

| Modelo | Entrada | Saída |
|---|---|---|
| gpt-5.4-nano | US$ 0,20 | US$ 1,25 |
| gpt-5.4-mini | US$ 0,75 | US$ 4,50 |
| gpt-5.4 | US$ 2,50 | US$ 15,00 |

  Hoje a Joana do Estúdio usa o gpt-5.4-nano com esforço "none", escolhido pela velocidade.
- **A mesma Joana: não só pelo modelo.** O que faz a Joana do ChatGPT parecer "a Joana" é o modelo **mais** o que o ChatGPT guarda por conta própria: memória salva, histórico das conversas, instruções e arquivos do projeto. Isso fica do lado da OpenAI e a API não entrega (ponto 6). Por isso a continuidade depende de levar esse conhecimento para a memória única (ponto 2) e mantê-lo lá (ponto 3).
- **Custo e velocidade:**
  - o gpt-5.4-mini custa cerca de 3,75 vezes o nano na entrada e 3,6 vezes na saída;
  - o gpt-5.4 custa 12,5 vezes na entrada e 12 vezes na saída;
  - ambos respondem mais devagar.
  - Com o teto atual de US$ 0,10 por dia, a camada profunda esgota o teto bem mais rápido. Ligar a camada e mudar o teto é decisão do Renato.
- **Recomendação:** o nano para conversa rápida e o gpt-5.4-mini na camada profunda, só para coordenação. Isso depende da autorização do Renato.

## 6. Limitações reais da integração com a memória do ChatGPT

1. **O ChatGPT não tem API para ler ou exportar a memória salva nem o histórico das conversas.** O Solutions não consegue puxar a memória da Joana do ChatGPT sozinho. Há pedidos públicos à OpenAI por isso, sem previsão.
2. **A memória do ChatGPT é uma síntese que muda sozinha**, a partir das conversas anteriores, e nem tudo aparece como item no resumo. Uma cópia feita hoje não acompanha o que o ChatGPT passar a "lembrar" amanhã.
3. **O caminho possível é a própria Joana do ChatGPT escrever pelo MCP** (`memoria_transferir` e `memoria_propor`). As ferramentas de escrita de conectores próprios dependem do modo de desenvolvedor do ChatGPT, e o plano do Renato pode limitar a escrita. Se a escrita não estiver liberada, a alternativa é o Renato colar o lote na tela Memória da Joana (mesmo formato, mesmo fluxo de aprovação).
4. **A Joana do ChatGPT só usa a memória única quando chama a ferramenta.** Não há gatilho automático do lado do ChatGPT; a descrição de `memoria_joana` pede "leia no início de cada conversa de trabalho", e isso também deve ir nas instruções da Joana no ChatGPT.
5. **O caminho inverso também não é automático.** O Solutions não grava na memória do ChatGPT. O que o Renato aprovar no Estúdio chega à Joana do ChatGPT quando ela chamar `memoria_joana`.
6. **Instruções e arquivos de projeto do ChatGPT** também não saem pela API. O conteúdo deles entra do mesmo jeito: pela transferência, como lote pendente.

## Velocidade

- O painel ampliado continua sendo lido em paralelo com o contexto.
- No ponta a ponta com a função v1.7 e o modelo simulado: resposta inteira na tela em 2,8 / 3,3 / 3,6 s; a função levou 1,7 / 1,8 / 1,5 s.
- A camada profunda desligada não muda nada. Ligada, só as perguntas de coordenação ficam mais lentas.

## Implantar (só com autorização do Renato)

1. SQL `v17/joana_integral_v1_7_continuidade.sql`, depois da v1.6.
2. Função `joana-integral-tst` com `v17/funcao`, no mesmo formato da RC5: entrada fixada no commit.
3. Servidor MCP v22: entrada que importa `protocolo/joana-integral/v17/mcp-estudio-v22/index.ts` fixado no commit. É a v17 do ar sem mudança, mais as 5 ferramentas.
4. Tela: `paineis/estudio-memoria.js` e `paineis/estudio-dia.js` 2.4.0 com o `index.html` deste ramo.
5. Opcional: agendar `joana_memoria.sincronizar_decisoes()` a cada hora (pg_cron).
6. Na Joana do ChatGPT: incluir nas instruções "no início de cada conversa de trabalho, chame memoria_joana e painel_solutions" e pedir a ela `memoria_transferir` com o que ela guarda.
7. Ligar a camada profunda (`modelo_profundo`) só se o Renato decidir, junto com o teto de gasto.

**Volta**
- SQL `v17/joana_integral_v1_7_continuidade_volta.sql` e depois reaplicar a v1.6 do painel. Nada gravado se perde.
- MCP volta à v17 do ar; função volta à v1.6 ou à v1.5; tela volta à RC5.
