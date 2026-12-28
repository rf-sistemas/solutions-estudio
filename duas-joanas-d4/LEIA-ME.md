# As duas Joanas, um só assunto (D4, 28/12/2026) · VINCULO/1
Pedido do Renato: "A Joana nativa tem que ser autônoma e ter o vínculo de memória com a Joana do ChatGPT". **Laboratório. Nada foi instalado, publicado ou ligado.**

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

A mensagem é ligada a um assunto pelo código, pelo título (2 palavras e 60% delas, sem empate) ou por ser frase curta logo depois de outra do mesmo assunto. Na dúvida, não liga.

## Peças
- `sql/vinculo.sql`: 2 tabelas que só crescem, funções `_vinc_*` e a porta `public.joana_vinculo`. Única troca: `_cont_para_chatgpt()` passa a somar os assuntos; a original fica com o nome `_cont_para_chatgpt_base()`. Nasce desligado.
- `funcao/vinculo.mjs`: vai por dentro da continuidade. Na nativa mudam só 2 linhas do `index.ts`, postas por `funcao/encaixar.mjs`.
- `mcp/index.ts` (v32), gerado da v31 no ar por `mcp/encaixar.mjs`: 2 ferramentas novas e a marca `[assunto]`. As antigas ficam iguais. Entrada a publicar: `mcp/entrada.ts`.

## Provas (`evidencias/`)
| Prova | Resultado |
|---|---|
| Vínculo com a v21 e com a v30, a publicada no HML em 28/12 | 14 de 14 em cada uma |
| MCP v32 inteiro no Deno | 4 de 4 |
| Defeitos plantados | 35 de 35 pegos |
| Conversas e privacidade de `continuidade-d4` sobre o banco com o vínculo | 35 de 35 |

Reais: função, banco, canal, memória, isolamento, Central e PTS, em PostgreSQL 16 descartável. **Simulados: o texto do modelo e o ChatGPT.** Não prova que a Joana do ChatGPT vai registrar sozinha, nem como o modelo real vai redigir; isso só o uso no HML mostra.
O banco da bancada é mais antigo que o do HML: a v30 rodou inteira, mas sem o SQL da missão de 27 e 28/12.

Repetir: `testes/rodar.sh`, `V30=1 testes/rodar.sh`, `DENO=… testes/mcp.sh`, `testes/defeitos.sh`, `testes/regressao-continuidade.sh`.

## Instalar (só com parecer do D3 e autorização do Renato)
1. Banco: `psql -1 -v ON_ERROR_STOP=1 -f sql/vinculo.sql`. Desligado, nada muda. Ele PARA se `_cont_para_chatgpt` não for a conferida (72cfb694…, a do HML em 28/12).
2. MCP: publicar `mcp/entrada.ts` como `index.ts` do `mcp-estudio`.
3. Nativa: `node funcao/encaixar.mjs <função publicada> <destino>` e publicar o destino. **Quem publicar a nativa depois precisa repetir este passo**; sem ele nada quebra, mas a nativa deixa de receber e anotar assuntos.
4. `sql/ligar.sql`.
- Desligar: `sql/desligar.sql`, na hora. Volta: nativa e MCP anteriores e `sql/vinculo_volta.sql`; os registros ficam guardados.

## Limites
- A conversa do ChatGPT não é lida. Chega o que a Joana de lá registra; se ela não registrar, a nativa não fica sabendo.
- A nativa age quando o Renato escreve no Estúdio ou quando a Central avisa. Um registro feito no ChatGPT não a acorda.
- A ordem aberta é mostrada às duas, com a orientação de não repetir. Não há bloqueio novo no banco: valem as travas que a Central já tem.
- Cada resposta da nativa ao Renato cresce no máximo uns 7 mil caracteres na entrada do modelo (medido com 12 assuntos longos). Sem chamada a mais ao modelo; o teto diário continua valendo.
- Senha, documento ou chave no texto: recusado no ChatGPT, não anotado no Estúdio.

## Achados no HML em 28/12 (só leitura, nada alterado)
- `isolamento_conferir()` responde `ok: false` por `joana_missao_parar(jsonb)`, função nova que ainda não está na lista das avaliadas. Pela leitura do código, ela só atende o titular; falta incluí-la na lista.
- As 10 pendências da caixa do Estúdio: 4 são mensagens seguidas que tiveram resposta única; 5 são pareceres CORRIGIR do D3 e 1 é orientação do Renato. Em 9 delas há resposta da Joana posterior no mesmo pedido; só a do evento 543 (parecer da ORD-20261227-V8063P6L) não tem. Resposta posterior não prova que o assunto foi resolvido.
