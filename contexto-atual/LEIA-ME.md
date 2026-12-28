# Contexto atual da Joana Nativa: responder à mensagem de agora, com o estado de agora

ORD-20261228-VXBHA74C · TSK-20261225-WR6XAD · D1. **LABORATÓRIO: nada instalado, ligado, publicado, mesclado ou gasto. O HML não foi lido nem tocado; banco, configuração, tetos, MATERIAL/1 e missão não mudam.**
Base: `main` 93d4e4a (PR 34 dentro, intocado). Pasta isolada; nenhum arquivo existente mudou. É para encaixar na função v29 (consolidado d1496651).

**A v29 real não está neste repositório.** A bancada usa a v21 pública com as âncoras da v28 e os encaixes do D2 e da missão. A causa foi demonstrada nessa função, com mensagens fictícias; as mensagens 620 a 623 reais não foram lidas.

## Causa
Reproduzida com `testes/causa.sh` (saída em `evidencias/causa.txt`). O modelo da bancada só diz "Mensagem recebida."; o resto foi escrito pelo servidor.

| Sintoma no HML | Causa | Onde |
|---|---|---|
| "Teste de comunicação" traz o veto e pede retomada | **Leitura do veto.** Só cortesia e pergunta de estado eram "nenhum"; "Teste de comunicação 01" era lida como **dúvida**. A resposta vira "não ficou claro se a sua mensagem muda o pedido parado… até você dizer *prossiga*". Pior: um pedido parado **sem** veto ficava suspenso por ela | `intencao.mjs`, `leitura()` |
| O mesmo aviso em toda mensagem | O banco devolve também o que **já** estava suspenso, e a função anunciava como novo | `encaminhar.mjs`, `preparar()` |
| Até "Bom dia" traz o pedido parado | **Pós-processamento.** Toda consulta numa conversa com encaminhamento recebia o registro inteiro | `nucleo.mjs`, `consulta` |
| ORD concluída dita "em execução" | **Leitura de estado.** Código que aparece em qualquer aviso da conversa contava como comprovado, sem conferir o **estado**. A ordem fora da leitura inicial (48 h, 12 tarefas) passava | `nucleo.mjs`, `fatos()` |

Não provado: o texto exato da resposta real, inclusive a parte da missão MIS-20261227-86F65C, que na v29 vem de código que não vi. **Hipótese**, não medida: 35165 tokens são cerca de duas vezes 17744 porque a segunda resposta foi refeita uma vez.

## Correção
- **Mensagem neutra** (todas as partes são cumprimento, agradecimento, aviso de teste ou "confirme o recebimento"): leitura "nenhum" e resposta escrita pelo servidor, `Mensagem recebida: «Teste de comunicação 01».`. Não chama o modelo: sem histórico e sem custo. Palavra desconhecida = não é neutra e vale a guarda de antes.
- **"Teste 02. Não execute nada."** continua gravado como veto e suspende o que ainda valia, dizendo isso. Se já estava tudo suspenso, só confirma.
- **Suspensão** só é anunciada quando foi esta mensagem que a fez.
- **Pergunta sem relação com o andamento:** o registro não entra no fim, o modelo não recebe a lista de encaminhamentos e a frase que puxa código ou "prossiga" sai. Na dúvida (pergunta curta, palavra de andamento, palavra do título de um pedido), vale o comportamento anterior.
- **"Em execução"** só com registro lido agora. Ordem fora da leitura é lida na hora, pela porta que já existe (só leitura). Se estiver encerrada, a frase sai e entra `Registro (lido agora): ordem … (D1): concluida em …`. Se não puder ser lida, a resposta diz que não confirma.
- **Não mudam:** retomada explícita, vínculo pela mensagem, confirmação, veto, desistência, missão, janelas, orçamento/C-1.

## Arquivos
`funcao/contexto.mjs` (novo módulo, puro) e `funcao/encaixar.mjs` (13 trocas em `intencao.mjs`, `encaminhar.mjs` e `nucleo.mjs`; cada âncora casa uma vez, senão PARA sem gravar). Sem SQL.

## Resultados (PostgreSQL 16 descartável, sem rede)
| O quê | Comando (`bash contexto-atual/testes/…`) | Resultado |
|---|---|---|
| Aceite e negativos | `rodar.sh` | 17 de 17 |
| Contraprova: sem o encaixe | `SEM=1 … rodar.sh` | 9 de 17 falham; os 8 que passam são guardas que não podiam mudar e testes do próprio módulo |
| Defeitos plantados | `mutacoes.sh` | 18 de 18 pegos |
| Encaminhamento v1.8.3 original (veto, confirmação, registro) | `encaminhamento.sh` | 176 ok e as mesmas 7 falhas antigas, sem e com |
| Retorno nativo e janela do retorno | `regressao.sh retorno` | 35 ok e as mesmas 8 falhas antigas, sem e com |
| Consolidado com a função encaixada | `regressao.sh convivencia`, `orcamento`, `missao` | 6 de 6, 15 de 15, 32 de 32 |

Precisa do histórico do git: `git fetch origin '+refs/heads/*:refs/remotes/origin/*'`. Cada comando sobe o próprio banco; para rodar juntos, dê uma `PORTA` a cada um.
O `intencao.mjs` com a classificação 7N61AYDE (sha256 `94ddeeb1…`, o do conjunto `hml-v23+classif1`) também aceita o encaixe.

**Real:** encaminhamento, trava de leitura, registros por tarefa, missão (portas do D2), orçamento, MATERIAL/1 desligado, Central e PTS. **Simulado:** modelo, disparo, passkey, painel, busca, sessões. **Substituto:** o corpo da missão e as âncoras da v28 (`integridade-missao-d2/testes`).

## Limites
1. Mensagem neutra logo depois de um print (até 2 mensagens) segue o caminho antigo, porque a função recebe a imagem anterior junto.
2. "Teste 03: responda só AZUL" não é neutra: vai ao modelo e a trava a lê como dúvida, então ainda pode suspender um pedido parado **sem** veto. É a guarda do D3; não afrouxei.
3. Pedido já autorizado que só esperava a leitura da mensagem seguinte sai quando ela é neutra, como já ocorria com "Bom dia"; a resposta diz (CT-17). **É mudança para o D3 conferir:** antes, "Teste de comunicação" era dúvida e segurava essa ordem. Pedido vetado, suspenso ou sem comando não sai.
4. A conferência reconhece "em execução/andamento/curso", "trabalhando", "rodando", "executando" e "ainda não terminou". Outra forma de dizer passa pelas travas antigas.
5. As conversas anteriores que a continuidade do D4 acrescenta ao modelo não foram mexidas; na mensagem neutra não entram, porque não há chamada.

## Para auditar e instalar (só com parecer do D3 e autorização do Renato)
1. Guardar a v29. `node contexto-atual/funcao/encaixar.mjs <v29> <pasta nova>`: qualquer PARAR = não seguir e trazer a mensagem. Conferir os sha256 que ele mostra.
2. Publicar só `joana-integral-tst`. **Volta:** publicar a v29 guardada; nada a desfazer no banco.
3. No HML: duas mensagens de teste na conversa longa e uma pergunta sobre a ORD-20261228-JVP0LE21.
