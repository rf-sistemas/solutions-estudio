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

## Correções do parecer D3 `d9f3e1f` (26/12, 16:20)
Incorporadas as correções que o D3 já provou (`sugestao/`), sem mudar a regra delas:
- **L-1**: "Retome"/"prossiga" que termina com a ordem **acionada** responde só com o registro do servidor, sem chamar o modelo (caso das mensagens 271/273). Sem ordem acionada, segue como antes (RA-1); comando de encaminhar não muda (RA-2). Em `funcao/encaixar.mjs`.
- **L-2**: a linha do registro leva "CICLO AUTOMÁTICO EM ESPERA: motivo" quando há retorno `aguardando` para a tarefa. O motivo vem de `joana_memoria.retornos` por `joana_memoria._reg_ciclo`, que dá nulo se o retorno nativo não estiver instalado (RA-4). Em `funcao/registros.mjs` e `sql/registros_reais.sql`.
- **V-1 e V-2 (parte de banco)**: `sql/retorno_vetos.sql`, aplicado depois do retorno nativo, e a volta `sql/retorno_vetos_volta.sql`, que devolve `_ret_consulta` e `_ret_veto` idênticas às de `f47eb85` (RA-3).
  - V-1a: "não emitir nova/outra ordem" + "o D1 já está trabalhando" não segura a auditoria; qualquer outra dúvida, veto ou condição segura (IV-3a..g).
  - V-1b: código TSK/ORD numa pergunta de andamento vale como "o pedido". O RG-11 foi **invertido**: o achado anterior deixou de existir.
  - V-2: "prossiga com o pedido da mensagem N" de outra conversa solta só com o mesmo titular, o mesmo projeto e o número certo (IV-4a/b, RA-5).
- **V-2, parte de tela**: é do D4 (`joana-estudio-d4/adaptador/canal-joana-d4.mjs`, usar a conversa mais recente de `meusPedidos` quando não há conversa lembrada nem "+ Nova"). Não foi alterada aqui; a âncora pronta está em `sugestao/aplicar.mjs` do D3 (`d9f3e1f`).

Testes: `testes/achados.test.mjs` (IV-1..IV-4c do D3, sem mudança, e RA-1..RA-5). `CICLO=1 bash testes/rodar.sh` roda RN/IN/AC do retorno nativo sobre o banco corrigido; `VETOS=0` mostra o banco sem V-1/V-2.

Instalar (no HML só com autorização): retorno nativo, depois `registros_reais.sql`, depois `retorno_vetos.sql` (PARA se o retorno não estiver ou se já estiver aplicada). Voltar: `retorno_vetos_volta.sql`, depois `registros_reais_volta.sql`.

## A-1, A-2 e A-3 do parecer D3 `33a8867` (26/12, 17:10)
Aplicada a correção do D3 (`sugestao/aplicar-d1.mjs`), sem mudança, sobre a consolidada `69fa77e`. Ela substitui a regra sugerida em `d9f3e1f`.
- **A-1:** depois de "não emitir nova ordem; o D1 já está trabalhando" só cabe cortesia, numa lista fechada; a lista de freios cresce. RA-6 (21 continuações) e RA-7a..c (ciclo real).
- **A-2:** o "prossiga com a mensagem N" vindo de outra conversa perde o valor se ela trouxer veto ou dúvida depois. RA-8 e RA-9 (sem janela do D3, a janela abre depois).
- **A-3:** `'atualizada_em'` volta à resposta da porta; o comentário `-- L-2` foi para o fim da linha. RA-10.

## R-1 e R-2 do parecer D3 `d42ffb8` (26/12, 17:37)
Aplicada a correção do D3 (`sugestao/aplicar.mjs`) sobre `07229c8`, e uma guarda do D1 por cima:
- **R-1 (D3):** antes de "não emitir nova ordem; o D1 já está trabalhando" só cabe cortesia ou relato com começo conhecido, como na mensagem 304. RA-11 (16 formas) e RA-13a.
- **Parar dentro de relato (D1):** a frase de relato só passa se não trouxer instrução de parar, reservar ou mudar ("eu", "vou", "pare", "segure", "valido", "revisão", "comigo", "ciclo", "não mande"…). Fecha o limite que o D3 registrou ("Entretanto, às 15h eu valido a entrega"). RA-12 (10 formas) e RA-13b/c. A 304 real continua soltando.
- **R-2 (D3):** na segunda conversa, pergunta de andamento depois do "prossiga" não prende o ciclo de novo; veto e dúvida de verdade continuam prendendo (RA-8, RA-9). RA-14.
- **C-06** (`testes/joana/consolidada.test.mjs`): toca "+ Nova" antes de enviar, porque com a V-2 do D4 a página nova continua a conversa mais recente.

## Limites
- Frase falsa **sem** código de tarefa faz refazer, mas não é cortada; o registro logo abaixo a corrige.
- Parecer fora do formato fixo (como os "NÃO APTO" antigos) aparece como "sem veredito no formato fixo".
- A linha ENTREGA e o cabeçalho PARECER são a única parte lida das conclusões; notas da tarefa não entram.
- O rascunho ao vivo pode mostrar por instantes a frase que depois é refeita; a resposta gravada, não.
- Não testados: HML, Deno, Supabase e modelo reais. Não sei qual versão da função está publicada agora; o encaixe foi provado sobre r9.1 e r9.3, com o retorno nativo.
