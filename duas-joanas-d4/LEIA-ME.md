# As duas Joanas, um só assunto (D4, 28/12/2026) · VINCULO/2
Pedido do Renato: "A Joana nativa tem que ser autônoma e ter o vínculo de memória com a Joana do ChatGPT". **Laboratório. Nada foi instalado, publicado ou ligado.**

## VINCULO/2: parecer do D3 (solutions-tests 73465df) corrigido
| Achado | Correção |
|---|---|
| **V-1** a nativa não abria assunto | Missão, tarefa ou ordem que nasce de mensagem do Renato no Estúdio abre o assunto sozinha, ou entra no que já existe. Conversa sem trabalho não abre |
| **V-2** ordem de outro trabalho | O registro guarda a intenção e a missão que nasceram **daquela** mensagem. Só elas e as tarefas declaradas entram; nunca "todas da conversa" |
| **V-3** tamanho | Teto de 8.000 caracteres no texto inteiro. O corte aparece como `… [cortado]`, com a conta dos registros que ficaram fora |
| **V-4** abrir e encerrar | Citar ou perguntar não muda a situação. Só vale a mensagem que é inteira o comando; com condição, nada muda e a nativa diz isso. No ChatGPT, registrar num encerrado também não reabre (linha `REABERTO`) |
| **V-5** resultado | Última ordem de trabalho e última auditoria, com estado, data e resultado (concluída, impedida, cancelada, recusada, vencida), e a etapa da missão, nas duas pontas |
| **V-6** dado sensível | CPF, CNPJ e cartão pelo formato e dígito verificador; chaves pelo prefixo, mesmo curtas; senha só de letras. UUID, hash, código de ordem, arquivo e ramo passam |
| **V-7** autoria | O que vem de lá chega como «Registrado no ChatGPT como decisão», com data, e a nativa confirma com o Renato numa pergunta antes de agir |
| **V-8** regra nova | As regras entram na comparação: regra nova num registro de resto igual é gravada |
| Isolamento | `sql/isolamento_lista.sql` põe `joana_missao_parar(jsonb)` na lista das avaliadas, só se ela for a versão lida (md5). Volta própria |

### Reauditoria do D3 sobre o feef6e5 (28/12): correção em `sql/vinculo.sql`
| Defeito | Correção |
|---|---|
| Trabalho novo de título próximo caía no assunto de outro ("fretes por cliente" em "fretes por motorista") | `_vinc_mesmo`: só título igual, ou um contido no outro |
| Mesmo título em outro projeto recebia o trabalho | O projeto entra na comparação |
| Empate entre dois assuntos: um era escolhido | Empate abre assunto novo |
| Pergunta escrita antes de a missão ser gravada era anotada como dela | O "sim" é a primeira mensagem do Renato depois da resposta à da missão |

Provas VJ-26 e VJ-27. `testes/conjunta.sh` passa a usar o commit completo, para funcionar em clone raso. `funcao/` e `mcp/` não mudaram.

## Regras
1. A nativa conduz sozinha. Não espera a do ChatGPT, não precisa do aval dela e não manda o Renato voltar para lá.
2. As duas leem e gravam os mesmos **assuntos** (`ASS-…`): resumo, decisões, pendências, tarefas e ordens abertas, estas lidas na Central na hora.
3. Só o Renato aprova. Regra permanente dita no ChatGPT vira proposta de memória pendente, como hoje.
4. Escolha do Renato em 28/12: o registro do ChatGPT **não autoriza ordem**. Ordem nova depende de mensagem dele no Estúdio. Nenhuma guarda ou teto mudou.

## Como funciona
| Sentido | O que acontece |
|---|---|
| ChatGPT → Estúdio | A Joana de lá registra o assunto (`propor_regra` com título `[assunto] …`, que o plugin guardado já alcança, ou a ferramenta nova `assunto_registrar`). A nativa o recebe já na mensagem seguinte |
| Estúdio → ChatGPT | Respondida a mensagem, o servidor anota no assunto a fala do Renato e a resposta, copiadas da conversa gravada. O modelo não escreve no registro. A de lá recebe na `visao_geral`, em `arquitetura` com `[assunto]` ou ao registrar de novo |

A mensagem é ligada a um assunto pelo código, pelo título (2 palavras e 60% delas, sem empate) ou por ser frase curta logo depois de outra do mesmo assunto. Na dúvida, não liga. O trabalho que nasce da mensagem segue o próprio título: entra no assunto já ligado, no código citado ou num aberto do mesmo projeto com título igual, ou contido um no outro (metade das palavras ou mais e os mesmos números), sem empate; senão, abre um novo.

## Peças
- `sql/vinculo.sql`: 2 tabelas que só crescem, funções `_vinc_*` e a porta `public.joana_vinculo`. Única troca: `_cont_para_chatgpt()` passa a somar os assuntos; a original fica com o nome `_cont_para_chatgpt_base()`. Nasce desligado. Precisa das tabelas da missão, que já estão no HML.
- `sql/isolamento_lista.sql` e a volta: só a lista de `isolamento_conferir()`.
- `funcao/vinculo.mjs`: vai por dentro da continuidade. Na nativa mudam só 2 linhas do `index.ts`, postas por `funcao/encaixar.mjs`.
- `mcp/index.ts` (v32), gerado da v31 no ar por `mcp/encaixar.mjs`: 2 ferramentas novas e a marca `[assunto]`. As antigas ficam iguais. Entrada a publicar: `mcp/entrada.ts`.

## Provas (`evidencias/`)
| Prova | Resultado |
|---|---|
| **C1–C3 do D1 (6064457, rev3.1) e vínculo juntos** (`conjunta.txt`) | 7 de 7 |
| O mesmo com a anterior, 196eed6 (`conjunta-196eed6.txt`) | 7 de 7 (do feef6e5; não repetida depois da correção do D3) |
| Sondas do D3 sem alteração, com a v30 (`sondas-d3.txt`) | 11 de 12; a SV-11 é da C1–C3 (abaixo) |
| Vínculo com a v21 e com a v30, a publicada no HML em 28/12 | 28 de 28 em cada uma |
| MCP v32 inteiro no Deno, pelo código e pela entrada fixada | 4 de 4 em cada uma |
| Defeitos plantados | 74 de 74 pegos |
| Conversas e privacidade de `continuidade-d4` sobre o banco com o vínculo | 35 de 35 |

**Prova conjunta.** O banco é o espelho do HML com as peças instaladas até 28/12, lidas do git por commit; 48 funções do caminho são conferidas com o HML por md5 antes de rodar. O pedido é feito só no Estúdio, em português comum:
- a missão é registrada, o assunto abre, sai uma tarefa e uma ordem ao D1;
- o D1 conclui, a auditoria vai ao D3, o parecer volta, a etapa 2 nasce, tudo no mesmo assunto;
- com o D1 impedido, o motivo aparece no assunto e nenhuma ordem a mais sai;
- pedido com adiamento gera uma pergunta, e o "sim" registra;
- decisão escrita no ChatGPT continua sem emitir ordem.

**SV-11 (NAFS).** Só com o vínculo, a frase não vira trabalho: quem entende português comum é a C1–C3. Com as duas, a nativa entende a frase e responde na hora com o impedimento, as portas fechadas e quem decide cada uma. Não emite ordem para a NAFS enquanto as portas do MR estiverem fechadas.

**Simulados:** o texto e o plano do modelo, o ChatGPT, o disparo das rotinas, o GitHub, a passkey e as sessões dos agentes. Não prova que a Joana do ChatGPT vai registrar sozinha, nem como o modelo real vai redigir.

Repetir: `testes/rodar.sh`, `V30=1 testes/rodar.sh`, `SOLUTIONS_TESTS=<clone> testes/conjunta.sh`, `DENO=… testes/mcp.sh`, `testes/defeitos.sh`, `testes/regressao-continuidade.sh`.

## Instalar (só com parecer do D3 e autorização do Renato)
**Ordem de encaixe: primeiro a C1–C3 do D1, depois este vínculo.** O contrário não funciona: o encaixe da função do D1 só aceita a v30 exata e PARA se achar o vínculo.
1. Banco do D1, na ordem dele: `c1_entendimento`, `c2_c3_coordenacao`, `c1_c3_caminho`, `c1_c3_encaixe_missao`.
2. Banco do D4: `psql -1 -v ON_ERROR_STOP=1 -f sql/vinculo.sql` e, do mesmo modo, `sql/isolamento_lista.sql`. Desligado, nada muda. PARA se a base não for a conferida.
3. MCP: publicar `mcp/entrada.ts` como `index.ts` do `mcp-estudio`.
4. Nativa: o `encaixar.mjs` do D1 sobre a v30 publicada; depois `node funcao/encaixar.mjs <saída do D1> <destino>`; publicar o destino. **Quem publicar a nativa depois precisa repetir este passo**; sem ele nada quebra, mas a nativa deixa de receber e anotar assuntos.
5. `sql/ligar.sql`.
- Para tirar só a C1–C3: refazer a função com a v30 e o encaixe do D4, e rodar a volta do D1 no banco. Para tirar os dois: o vínculo primeiro.
- Desligar: `sql/desligar.sql`, na hora. Volta: nativa e MCP anteriores e `sql/vinculo_volta.sql` (e `isolamento_lista_volta.sql`); os registros ficam guardados.

## Limites
- A conversa do ChatGPT não é lida. Chega o que a Joana de lá registra; se ela não registrar, a nativa não fica sabendo.
- A nativa age quando o Renato escreve no Estúdio ou quando a Central avisa. Um registro feito no ChatGPT não a acorda.
- A ordem aberta é mostrada às duas, com a orientação de não repetir. Não há bloqueio novo no banco: valem as travas que a Central já tem.
- Cada resposta da nativa ao Renato cresce no máximo 8.000 caracteres na entrada do modelo. Sem chamada a mais ao modelo; o teto diário continua valendo. A declaração anterior (7 mil) estava errada: um assunto cheio chegava a 43.836.
- Sem saber se dois trabalhos são o mesmo, a nativa abre outro assunto em vez de misturar. Pode haver dois assuntos para a mesma coisa; citar o código (`ASS-…`) evita.
- Se a função cair entre emitir a ordem e anotar, as duas tentativas de anotar se perdem e aquele trabalho fica sem assunto. A ordem e a resposta não são afetadas.
- Senha, documento ou chave no texto: recusado no ChatGPT, não copiado no Estúdio (se a mensagem gerou trabalho, o assunto abre sem o texto). Senha só de letras, sem a palavra senha por perto, não há como reconhecer.

## Achados no HML em 28/12 (só leitura, nada alterado)
- `isolamento_conferir()` responde `ok: false` por `joana_missao_parar(jsonb)`, função nova que ainda não está na lista das avaliadas. Pela leitura do código, ela só atende o titular; `sql/isolamento_lista.sql` a inclui.
- As 10 pendências da caixa do Estúdio: 4 são mensagens seguidas que tiveram resposta única; 5 são pareceres CORRIGIR do D3 e 1 é orientação do Renato. Em 9 delas há resposta da Joana posterior no mesmo pedido; só a do evento 543 (parecer da ORD-20261227-V8063P6L) não tem. Resposta posterior não prova que o assunto foi resolvido.
