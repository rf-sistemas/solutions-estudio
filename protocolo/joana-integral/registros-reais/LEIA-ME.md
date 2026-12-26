# Registros reais: a Joana nativa responde pelo que a Central e o Maestro mostram (D1, 26/12/2026)

ORD-20261226-SPK1M337 · TSK-20261226-CN5MWS (referência TSK-20261225-WR6XAD) · finalidade `joana-nativa-desenvolvimento`
**LABORATÓRIO.** Nada aplicado, implantado, ligado ou gasto. O HML não foi lido: o que se diz dele vem das tarefas lidas pela ponte.

## A divergência
Caso real, lido pela ponte em 26/12: na **TSK-20261226-ZS3GNA** o D1 anotou a conclusão da `ORD-20261226-LABA9TD0` às 14:40 (Bahia) e o D3 anotou APROVADO na `ORD-20261226-PBF0MHE5` às 14:42. O estado da tarefa no Maestro continua `atribuida`. A ordem não traz a conversa em que o titular viu a divergência; a causa abaixo foi achada no código e reproduzida em laboratório.

| Causa | Efeito na resposta |
|---|---|
| O painel lê só o estado da tarefa no PTS, que não acompanha as ordens | "está atribuída", com o trabalho entregue e aprovado |
| O estado operacional traz só as 2 últimas concluídas por desenvolvedor, sem veredito e sem ligação com a tarefa | a Joana não sabe que o D3 aprovou ou pediu correção |
| O encaminhamento guarda só a **primeira** ordem do pedido | com a correção em curso, a conversa fala da ordem antiga |
| A lista de abertas do painel não inclui `executada` nem `em_teste` | a tarefa some |

## O que muda
1. **Uma leitura nova, só de leitura** (`public.joana_integral_registros`): por tarefa, o estado no Maestro e as ordens da Central, com fase, entrega e parecer. Entram as citadas na mensagem, as do pedido, as com ordem em 48 h e as que o painel escondia. Até 12, com o total.
2. **A situação é calculada pelo código, não pelo modelo.** Aprovação só com cabeçalho no formato fixo, canal assinado do D3 e o mesmo commit da entrega mais recente. Fora disso, a resposta diz que não está confirmada.
3. **O painel vai ao modelo já corrigido:** "atribuida no Maestro; na Central: entregue e aprovada pelo D3".
4. **A resposta é conferida.** Se contradiz o registro, é refeita uma vez. Se insiste, sai só a frase que cita o código e é desmentida. Quem cita uma tarefa ou pergunta do andamento recebe a linha `Registro (lido agora):`.

O estado da tarefa no Maestro **não é alterado**: mudá-lo é regra do PTS, não da Joana.

## O que não muda
- Emissão, disparo, retorno automático, vetos, `login_mcp`, janelas, tetos e permissões. Em comando, veto e retomada, a resposta segue o caminho de antes.
- Só o titular recebe os registros, a mesma regra do estado operacional.
- Custo: nenhuma chamada a mais quando a resposta está certa; uma a mais quando contradiz o registro. O texto enviado ao modelo cresce (até 12 linhas).

## Arquivos
| Arquivo | O quê |
|---|---|
| `sql/registros_reais.sql`, `sql/registros_reais_volta.sql`, `sql/registros_reais_conferir.sql` | a porta, a volta e a conferência só de leitura |
| `funcao/registros.mjs` | a situação, o texto e a conferência |
| `funcao/encaixar.mjs` | gera a função completa a partir da base; só o `nucleo.mjs` muda. Âncora ausente = PARAR |
| `testes/` | `rodar.sh`, `regressao.sh`, `mutacoes.mjs` |

## Instalar e voltar (só depois do D3 e com autorização do Renato)
1. `sql/registros_reais_conferir.sql`; sem FALTA, `sql/registros_reais.sql`; a conferência de novo.
2. Gerar a função: `node funcao/encaixar.mjs <funcao da versão publicada> <destino>`. Se o retorno nativo estiver publicado, usar como base a saída do encaixe dele.
3. Publicar com o mesmo `verify_jwt=false` e perguntar no projeto teste "Como está o pedido?".

Volta: publicar a função anterior e, depois, `sql/registros_reais_volta.sql`. A ordem inversa também é segura: sem a porta, a Joana diz que a leitura falhou.

## Achado que não corrigi
**Citar o código da tarefa segura o ciclo automático.** "Como está a TSK-…?" ou "E a auditoria?" são lidas pelo retorno nativo como dúvida, e a próxima ordem só sai depois de "prossiga". "Como está o pedido?" e "O D1 já terminou?" não seguram. Já era assim em `f47eb85` (RG-11 dá o mesmo resultado sem esta entrega). Não mexi porque a ordem manda preservar o ciclo. Recomendo tratar em ordem própria, porque quem quer conferir um registro tende a citar o código.

## Limites
- Frase falsa **sem** código de tarefa faz refazer, mas não é cortada; o registro logo abaixo a corrige.
- Parecer fora do formato fixo (como os "NÃO APTO" antigos) aparece como "sem veredito no formato fixo".
- A linha ENTREGA e o cabeçalho PARECER são a única parte lida das conclusões; notas da tarefa não entram.
- O rascunho ao vivo pode mostrar por instantes a frase que depois é refeita; a resposta gravada, não.
- Não testados: HML, Deno, Supabase e modelo reais. Não sei qual versão da função está publicada agora; o encaixe foi provado sobre r9.1 e r9.3, com o retorno nativo.
