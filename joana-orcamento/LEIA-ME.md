# Bloqueio por orçamento vira espera, e a mensagem enviada ganha a posição certa no histórico

ORD-20261228-WRX7440L, corrigido (C-1) em ORD-20261228-8Z2MWN56 · TSK-20261225-WR6XAD · D1. **LABORATÓRIO: nada instalado, publicado, mesclado ou gasto. O HML não foi lido nem tocado; a mensagem 589 real não foi reprocessada.** Base: `main` 90031dc.

## A) Mensagem 589: por que foi abandonada
| Passo de hoje | Efeito |
|---|---|
| o núcleo vê o gasto do dia no teto e responde `teto diário` | certo |
| a trava registra isso como **falha técnica** | errado: não houve falha |
| a recuperação repete a chamada até 3 tentativas, em cerca de 2 min | as três batem no mesmo teto |
| na 3ª, a mensagem é devolvida (`devolvida_em`) | definitivo: a recuperação só olha linhas com `devolvida_em` nulo, e a virada do dia não a traz de volta |

OR-01 reproduz isso na bancada: 3 tentativas, `devolvida_em` preenchido, sem `concluida_em`, rascunho `final=false`.

### O que muda (`sql/instalar.sql`; só banco, **a função em uso não muda**)
- **Estado explícito.** `chamadas.orc_desde` marca a espera. `joana_memoria.situacao_mensagem(protocolo, seq)` separa `recebida_tecnicamente_em` de `respondida`.
- **A trava confere o saldo do dia** antes de reservar: sem saldo, nem o modelo nem as imagens são chamados. Se o saldo acabar entre a trava e o núcleo, `teto diário` também vira espera. A tentativa técnica que esbarrou no teto é devolvida.
- **Aviso no mesmo fio**, escrito pelo servidor, sem modelo: diz que a mensagem foi recebida, que ainda não foi respondida e a partir de quando volta. Um por mensagem e por dia.
- **Volta só com orçamento já autorizado**: virou o dia da Bahia ou o titular aumentou o teto. Nada aqui muda teto. A espera acaba em 48 h, com aviso.
- **Uma retomada por minuto, e nenhuma com outra chamada em curso.** O custo só é gravado no fim da resposta; várias juntas furariam o teto.
- **Veto.** Em cada conversa a mensagem mais nova volta primeiro, para que um "não encaminhe" que também esperou seja lido antes do pedido antigo. Com veto, desistência ou dúvida depois dele, o pedido não volta e o fio diz isso. Com mensagem posterior que a nativa não leu, só volta pergunta simples ou cumprimento.
- **C-1 do parecer D3 XJ2Y8ZFL (corrigido).** A proteção de mensagem não lida só conhecia os comandos de encaminhamento; o texto de uma missão passava, voltava na virada e criava a tarefa da etapa 1 mesmo com desistência respondida pelo ChatGPT. Agora a regra é a inversa (`_orc_inofensiva`): com mensagem não lida, só volta o que com certeza não manda fazer nada. "Pode seguir", "Pode fazer", "Aprovo" e "Abra a janela do D1" entram na proteção (OR-14, OR-15). **Efeito a conhecer:** na dúvida o pedido não volta, e o aviso pede para enviar de novo; isso inclui perguntas compostas ou que citem missão. Sem mensagem não lida, nada muda.
- **Sem resposta dupla.** Na espera, o caminho do ChatGPT (já autorizado, sem custo de API) continua podendo responder. Se ele respondeu, a espera encerra. Se reservou a mensagem ou a leu há menos de 30 min, a nativa aguarda.
- **Teto total** continua devolvendo na hora, porque só o Renato pode liberar. Agora com aviso.

### Instalar, conferir, voltar (só depois do parecer do D3, em sessão assistida)
`conferir.sql` → `instalar.sql` → `conferir.sql`. A volta é `volta.sql`.
O instalador troca trechos exatos de 4 funções lidas do próprio banco (`_integral_cuida`, `joana_integral_trava`, `joana_integral_recuperar`, `estudio_joana._situacao`). Trecho que não casa = para sem gravar nada. O texto original fica guardado, e a volta o devolve byte a byte. Se alguém mexer numa delas depois, a volta para e avisa.
`_situacao` é do D4: a única mudança é não ler o aviso como "em execução".

## B) Histórico da conversa (JNA-001 da Joana, notas 58 a 60)
O patch foi aplicado **sem nenhuma alteração de código** sobre o blob 7da9ae2d (`git apply --check` limpo). Só o comentário do topo do arquivo foi acertado. Efeito: a mensagem enviada recebe o seq oficial assim que o servidor confirma, sem esperar a Joana, e a ordem fica certa com o recibo junto.

### Repetição de `desde=0` no log
Causa: `lerCadeia`, em `paineis/estudio-joana-rapida.js`. Cada envio relia a conversa inteira a cada 1 s (2 s depois de 20 s), por até 2 min, enquanto a resposta não chegava. Sem saldo, a resposta nunca chegava, então ia até o fim. É consequência do bloqueio, não a causa do teto.
Agora a primeira leitura traz tudo, as seguintes só o que é novo, e leituras simultâneas viram uma. Quando chega novidade, relê tudo uma vez, porque o acompanhamento das mensagens antigas muda sem mudar o seq. O **número** de consultas curtas continua parecido; o que cai é a releitura inteira.
`estudio-dia.js` e `procurar()` também usam `desde=0`, mas não em repetição por envio; não mexi.
Volta: reverter os dois arquivos em `paineis/`.

## Testes
Os números estão em `evidencias/`.
| O quê | Comando |
|---|---|
| Banco e função v21 (15 casos, com o "antes") | `bash joana-orcamento/testes/rodar.sh` |
| Defeitos plantados no SQL | `bash joana-orcamento/testes/mutacoes.sh` |
| Suítes originais do D1, sem e com o pacote | `bash joana-orcamento/testes/regressao.sh` |
| Painel em Chromium real | `bash testes/joana-rapida/rodar-paralelo.sh` |
| Defeitos plantados no painel | `bash testes/joana-rapida/mutacoes-envio.sh` |

## O que NÃO está provado
1. **A função em uso (v28) é privada** e não está neste repositório. A bancada usa a v21 pública, sem alteração. O pacote depende de dois pontos dela: o motivo `teto diário` e o `atender.mjs` repassar o motivo da trava. Conferir os dois na v28 antes de instalar.
2. **As 4 funções do HML não foram lidas.** Se diferirem da bancada nos trechos trocados, o instalador para. Missões (`joana_missao`) não existem nesta bancada; o caso com missão (substituta) está em `consolidacao-v28/`.
3. Deno, `pg_net`, `pg_cron`, Realtime e modelo reais não foram usados. O tempo é deslocado no banco.
4. Resta uma janela pequena: o ChatGPT leu o aviso há mais de 30 min e ainda vai agir quando a nativa retoma. Resposta dupla é barrada pelo D4; duas **ações** diferentes, não por este pacote.
5. Com muitas mensagens esperando, a fila anda uma por minuto.
6. O gasto de uma chamada que cai depois de usar o modelo não entra em `uso`. Já era assim; não mexi.
