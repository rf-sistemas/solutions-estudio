# Operação contínua D1 a D8: roteiro definitivo

> **Atualização do D1, 26/12/2026 (ORD-20261226-YMSH98AC, F-2 do parecer do D3).** Só laboratório; continua tudo desligado. Vale sobre o texto do D7 abaixo:
> - **Janelas do D4: `4c13164`**, com o R-1 e o L-1 corrigidos, mais a F-1 na rota `limitar` (`janelas-delegadas-d4/` deste ramo). Os resultados com `a20218d` ficam como histórico do D7.
> - **Lote 1 já está aplicado, segundo a ordem. Não reaplicar.** Só conferir, por leitura, que está lá.
> - **Encaixe na nativa: pronto sobre a r9.1** (`919bde4`), em `integracao-janelas-joana/nativa/nativa-r9-1.patch`. Ainda sem parecer do D3.
> - **Versão distinta:** a função que levar a F-1 tem de responder com o sufixo `-jj2`; a `06eb917` é `-jj1` e não tem a correção. `tela.sh` confere com `D7_VERSAO=jj2`.
> - **Falta:** montar essa função no `solutions-tests` e rodar `tela.sh`, `delegadas.sh` completo e `canal-d3.sh`. A rotina pública não alcança esse repositório.

**Pronto para a auditoria do D3. Laboratório, 26/12/2026: nada foi aplicado, implantado, ativado ou assinado.** Autor: D7.

**Versão da homologação final das janelas autônomas** (ordem do Renato de 26/12, 0h04 da Bahia), no ramo `claude/d7-homologacao-janelas`, filho do `14277c8`. O que será instalado (`operacao/`, `cadastro/`, `edge/`, `ponte/`, `cliente/`, `propostas/`) é idêntico ao do `14277c8`: mudaram só este roteiro, os testes e as evidências. Teste no tablet e assinatura: `ROTEIRO-TABLET.md`.

O `14277c8`, no ramo `claude/d7-pacote-v214`, atende à ordem de 25/12, às 19h55 da Bahia: o pacote do `a9b6654`, já com a vigia corrigida do `00b87bf`, refeito sobre a Central que está no ar e o `main` atual, e integrado às janelas delegadas do D4. O `a9b6654`, o `ef74a75` e o `00b87bf` continuam intactos nos ramos deles.

**Bases usadas:**

| Peça | Commit |
|---|---|
| Central no ar, com o canal direto do D3 | v2.14-d3, `bf70796` do solutions-tests (privado; lida do git no teste e nunca copiada para cá) |
| Ponte e telas publicadas | `main` `e719b2b` |
| Janelas delegadas do D4 | `4c13164` mais a F-1 (este ramo). O D7 testou com o `a20218d` |
| Coordenação e acionamento do D4 | `db6f67a`: o `8712f73` com a fila corrigida |
| Integração do D1 | este ramo, no lugar do `0671bb0`. Função montada: a `completa-jj` de `06eb917` (solutions-tests) é anterior à F-1; **falta montar a `-jj2`** |
| Tela de assinatura | `97f9eaa`, desligada |
| Joana nativa | v1.8.3-r9.1, `919bde4`. Pré-instalação da r9 pelo D1: `2321829` |
| Antes, no banco | P-1 `96d00c1`, ritmo `ad4908c`, conjunto `2b9e43f` |
| Registro | `b53edd6` |

**Nunca publicar este pacote sobre a v2.13.** A v2.13 não tem o canal direto do D3, e voltar a ela o apaga.

## O que falta para homologar as janelas autônomas

| # | O que falta | Quem | Trava |
|---|---|---|---|
| 1 | ~~Corrigir o R-1~~: corrigido no `4c13164`. Falta montar a função `-jj2` com a F-1 e repetir os testes com ela | D1 com acesso ao solutions-tests; o D3 confere | instalar a função |
| 2 | Encaixe das janelas na nativa r9.1: refeito pelo D1 | o D3 confere | a Joana nativa abrir janela pela conversa |
| 3 | Autorizar a instalação desligada, com as condições de SVAK8V9G e 5PMXKK1K | Renato | instalar |
| 4 | Passkey real no tablet | Renato, com o `ROTEIRO-TABLET.md` | ligar |

**R-1, medido pelo D7 com o `a20218d` (JN-17); com o `4c13164` a ordem tem de sair sozinha, e o teste agora exige isso.** A segunda ordem fica parada depois de uma tarefa de 70 minutos. Com a vigia ligada, sai **um** aviso (`d7:esperajanela`) e a ordem não se perde. Abrir a janela do agente a solta, uma vez só. Com a linha proposta pelo D3, ela sai sozinha. A vigia ajuda a perceber, mas não dispensa a correção.

### Joana nativa r9, na ordem

Uma coisa de cada vez. A r9 e as janelas não dependem uma da outra para instalar.

1. **Banco e função da r9, desligados**, pelo `PREFLIGHT.md` do D1 (`2321829`). Antes: conferência só leitura do HML, que o D1 registrou sem `FALTA` nem `DIFERE` (nota 41), e o aceite do Renato para a função usar a `JOANA_ORD_CHAVE`.
2. **Aceite desligado:** uma pergunta e um "Encaminhe ao D1: …" no projeto teste. Nenhuma tarefa e nenhuma ordem.
3. **Piloto assistido da r9**, com janela **assinada pelo Renato**: uma condição por pedido, sem data solta, até 6 encaminhamentos em 24 horas.
4. **Janelas autônomas, desligadas**, e a assinatura única no tablet.
5. **Ligar as janelas**, depois do R-1. As ordens vêm da Joana pelos caminhos de hoje.
6. **Encaixe das janelas na r9**, quando o D1 entregar e o D3 aprovar. Só então a nativa abre janela ao encaminhar.

**Não misturar os passos 3 e 5.** A janela assinada pelo Renato prevalece sobre a da Joana e esconderia o resultado das janelas autônomas.

A r9 encaminha só ao D1. D3 a D8 continuam recebendo ordens pelo conector da Joana. Não apagar os ramos que guardam `a034ff0` e `916b55f`: a função publicada lê o código deles.

## Decisões do Renato, 25/12/2026

- Operação automática 24 horas, todos os dias. Entendo que inclui feriados.
- D4 a D8: 6 acionamentos em 24 horas e 4 por janela, cada um.
- D3: 6 por janela, depois do Lote 1. O `ligar.sql` do Lote 1 já faz essa troca.
- Começo pelo piloto do D6.
- Uma janela por dia, assinada por ele, enquanto as janelas delegadas do D4 não estiverem ligadas. Depois, uma assinatura única por etapa (seção "Janelas delegadas").

## O que entra

| Peça | Arquivo | Onde |
|---|---|---|
| Receber, dar sinal, concluir e impedir | `edge/execucao-ordens.ts` | pts-hml v2.14-d3 |
| Ponte, comando e instruções da rotina | `ponte/`, `cliente/`, `rotina/` | `main` |
| Janela, telas, credencial e conector | `propostas/aplicar.py` | arquivos do D1; para se o arquivo mudou |
| Cadastro, limites, ativação e volta por agente | `cadastro/saida/` | banco HML |
| Dia inteiro, sem a parada da meia-noite | `operacao/dia_inteiro.sql` | banco HML |
| Vigia: recuperação e avisos | `operacao/vigia.sql` | banco HML; nasce desligada |
| Números do orçamento do conector, para a vigia | `operacao/vigia_orcamento.sql` | banco HML; só no dia em que o `MCP_ORCAMENTO` for ligado ou trocado |
| Etapas e texto da janela | `operacao/etapas.json`, `janela-texto.mjs` | uso manual |
| Texto da delegação por etapa, com os limites aprovados | `operacao/delegacao-texto.mjs` | uso manual, para conferir a tela |

## Sequência de implantação

Cada passo só começa com o anterior conferido. Até o passo 4, tudo fica desligado. **Nenhuma janela pode estar aberta nos passos de banco.**

1. **D3** audita este commit.
2. **Lote 1** (P-1, ritmo, conjunto, ligar): **já aplicado, não reaplicar**. Conferir por leitura, inclusive os 6 por janela do D3.
3. **Banco (D1)**, um arquivo por vez:
   1. `coordenacao-d4/ORDEM-HML.txt` do `db6f67a`, do passo 5 em diante. A correção da fila só muda o despachante; o SQL é o do `8712f73`;
   2. `operacao/dia_inteiro.sql`: **pular**. A regra já vem no `8712f73`, e o arquivo se recusa a entrar por cima. Só serve a quem usar o D4 anterior ao `71467be`;
   3. `cadastro/saida/cadastro.sql`;
   4. `operacao/vigia.sql`. Se outra versão da vigia já estiver instalada, tirá-la antes com `vigia_desligar.sql` e o `vigia_volta.sql` do commit dela; por cima, o arquivo recusa.
   5. janelas delegadas do D4 (`4c13164`), na ordem do LEIA-ME dele: chave e passkey no banco, `joana_operacional` **antes** (LC-03), `janelas_delegadas.sql`, `conferir.sql` e `integracao-janelas-joana/testes/conferir-integracao.sql`, os dois com tudo `t`. Nasce desligada. Também pode entrar antes dos itens 3 e 4: testei as duas ordens.
4. **Código (D1):** a função `completa-jj` remontada com a F-1 e versão `-jj2` (**ainda não existe**; a `06eb917`, `-jj1`, não serve), que já tem as duas propostas do D4 e as rotas `janelas-joana`, com `aplicar.py` `edge janela` por cima, numa publicação só. Conferi que o pacote entra nela sem erro novo e com o canal direto do D3 idêntico (TL-00). Ela leva junto a aprovação I-2, com as condições dela. Depois, `ponte janela tela credencial` no `main`, com `central.mjs` e as instruções; `conector-modulos`, `janela` e `conector` no conector da Joana. Aplicar antes a linha de saúde do D4 (`conector-saude.patch`): a peça `conector` inclui D4 a D8 nela, e sem isso a Central os considera não prontos.
5. **D6:** Renato gera as chaves em `credencial.html`, cria a rotina e assina a delegação. O D1 aplica `credencial-d6.sql`, publica a identidade, aplica `ativar-d6.sql` e liga o interruptor `d4_acionamento`.
6. **Piloto assistido**, com janela assinada pelo Renato ou com a delegação da etapa `piloto`.
7. **`vigia_ligar.sql`**, com ordem do Renato, e D6 em 24 horas.
8. **Entrada dos demais**, um por vez: passo 5 sem o interruptor. A delegação assinada uma vez já lista os cinco.
9. **Distribuição automática:** coordenador do D1. Antes, o Registro precisa dos cinco ativos e do horário novo (`registro-horarios.proposta.json`), com a passkey do Renato. Até aqui, quem escolhe o destino é a Joana.

### Quando o orçamento novo do conector for ligado

Só com ordem do Renato. No mesmo passo em que o D1 criar ou trocar o `MCP_ORCAMENTO`, aplicar com o texto idêntico:

`psql … -v orcamento='<o mesmo texto do MCP_ORCAMENTO>' -f operacao/vigia_orcamento.sql`

O banco não enxerga essa configuração do conector, por isso os números precisam ser informados. O arquivo recusa texto que o próprio conector ignoraria, com o motivo, e o que estava valendo continua. Inteiro escrito com casa decimal (`60.0`) é aceito, como no conector, e gravado como `60` (VG-1). Esquecer não gera alarme falso: a vigia percebe que os limites separados estão valendo, avisa uma vez por dia que faltam os números e não mede o uso até recebê-los.

## Janelas delegadas

Com a peça do D4 ligada, o Renato assina **uma** delegação por etapa. A Joana abre, renova e fecha uma janela por desenvolvedor, e a troca diária deixa de existir.

- **Texto da assinatura:** `node operacao/delegacao-texto.mjs <cliente do D4> <etapa>`. Mudar de etapa é assinar outra delegação; a nova substitui a anterior.
- **Limites:** D4 a D8 com 4 por janela e 6 em 24 horas, como aprovado (D6 com 3 por janela no piloto). A capacidade do D4 fica em 24; subir é outra assinatura e não faz parte deste pacote.
- **Na primeira assinatura, só D1 e D3** (condição do D3, SVAK8V9G). Os textos das etapas com D4 a D8 valem depois do cadastro e da prontidão deles.
- **Uma assinatura enquanto a capacidade ficar em 24; duas quando ela mudar.** Detalhes no `ROTEIRO-TABLET.md`.
- **No teto de 24 horas a ordem espera**, sem impedimento, e sai quando o saldo libera.
- **Prontidão:** a Central mede, a cada ciclo, rotina, identidade na ponte, delegação de ordens e conector. Faltando um item, só aquele agente espera, sem gastar acionamento.
- **Parar:** pausar um agente ou revogar a delegação, na hora e sem assinatura. Quem está trabalhando termina.
- **Mudar limite de um agente:** pausar, aplicar `limites-dN.sql`, retomar.

O que ajustei na vigia para conviver com ela:

1. **Fila que não andava.** O distribuidor do D4 só escolhe quem já tem janela, e a janela delegada só abre para ordem que já existe. Demanda sem destino certo ficava parada para sempre. Agora a vigia pede a janela pela porta pública do D4, que decide com as travas dela, no máximo uma vez a cada 6 horas por demanda e agente. Demanda dirigida a um agente já funcionava.
2. **Avisos falsos.** Janela delegada não pede mais assinatura a 60 e 30 minutos do fim, e ficar sem janela por falta de trabalho não é mais "operação parada".
3. **Aviso novo.** Ordem parada há mais de 10 minutos com o agente sem janela gera um aviso, com o motivo.

Sem a peça do D4, ou com ela desligada, a vigia responde como antes.

## Etapas

Cada agente tem uma sessão por vez; quem está na janela define o máximo simultâneo. As quantidades são o máximo; o saldo pode reduzir.

| Etapa | Na janela | Ao mesmo tempo | Exige |
|---|---|---|---|
| Piloto, 4 h | D1 4, D6 3 | 2 | Renato e Joana acompanhando |
| D6 contínuo, 24 h | D1 12, D3 6, D6 4 | 3 | vigia ligada; Joana usando `estado_operacional` |
| + D8 | + D8 4 | 4 | orçamento de referência do D8 ligado |
| + D4, + D7, + D5 | + 4 cada | 5, 6, 7 | o mesmo, com o `eb1124e` integrado |

O D2 está bloqueado e fica fora. O máximo simultâneo é opinião do D8 por simulação; nada foi medido com o ChatGPT real nem em 24 horas seguidas.

### Piloto do D6

1. Renato assina a janela do piloto, com nenhuma ordem em andamento.
2. Ordem `informar`: uma recebida, uma conclusão, um aviso à Joana.
3. Ordem `executar` pequena: sinal durante o trabalho e conclusão com o commit no ramo `claude/d6-<ordem>`.
4. Outra `executar`, cancelada pelo Renato no meio: a sessão para no sinal seguinte e nada é entregue depois.
5. Renato encerra a janela: nada novo é acionado.

**Parar na hora** (`desativar-d6.sql`): ordem executada duas vezes, entrega fora do ramo, conclusão sem aviso à Joana, ação depois do cancelamento, qualquer efeito em D1 ou D3.

**Aprovado:** os cinco passos como esperado e a conferência do D3. O D6 em 24 horas só vale como prova depois de uma meia-noite, uma troca de janela e um dia de fim de semana.

### Entrada do próximo

Só se, nas últimas 24 horas: nenhuma ordem duplicada, perdida ou sem desfecho; nenhuma ordem ou escrita da Joana recusada por limite (429); uso do conector abaixo de 70% em toda hora (85% é parada); auditorias do D3 em dia. Reprovou: volta à janela da etapa anterior.

## Troca diária da janela

**Vale só enquanto as janelas delegadas não estiverem ligadas.**

Só existe uma janela aberta, de no máximo 24 horas. Fazer no mesmo horário todo dia; a vigia avisa a 60 e a 30 minutos do fim.

1. Ler `select pts_hml.d7_situacao()`. Se `pode_trocar_janela` for falso, esperar as ordens listadas serem recebidas.
2. Encerrar a janela atual.
3. Assinar a nova em `atividade.html`. A tela já limita cada agente ao saldo. Por fora dela, usar `janela-texto.mjs --saldo=<situação lida depois de encerrar>`.
4. Ler a situação de novo e conferir a janela aberta.

O que acontece na troca, ensaiado em laboratório:

> Estes dois primeiros pontos só valem enquanto a **ordem** estiver na validade. O conector faz a ordem vencer no fim previsto da janela em que nasceu, e a janela nova não muda isso. Veja a seção seguinte.

- **Quem está trabalhando continua**, sinaliza e conclui sem janela.
- **Ordem acionada e não recebida** espera e é recebida na janela nova. O limite são 20 minutos; depois, a Central tenta reacionar e, sem janela, transforma em impedimento.
- **Sessão que cai durante a troca** espera a janela nova e volta do ponto salvo.
- **Nada novo é acionado** entre encerrar e abrir. Ordem com menos de 25 minutos de validade também não.
- **O teto de 24 horas não zera.** Pedir mais que o saldo de um agente faz a Central recusar a janela inteira.
- **A janela fecha sozinha** quando todos usaram a quantidade e nada está em andamento. A vigia avisa que ficou sem janela.

## Quando a janela vence com trabalho em andamento

A ordem vence junto com a janela. Desse instante em diante, a P-1 recusa a conclusão, mesmo com o trabalho pronto. A guarda está certa e não foi alterada. O trabalho não se perde se estiver no GitHub; o que se perde é a ordem.

### O que cada um faz

| Quem | Na hora do vencimento | Quando o agente fica livre |
|---|---|---|
| D4 a D8, sessão viva | O comando avisa a 30 minutos do fim. Vencida, manda fazer push e registrar impedimento; o commit salvo é anotado sozinho | Na hora |
| D4 a D8, sessão morta | A ordem volta à fila e vira impedimento, sem ser acionada de novo | 30 minutos depois do último sinal, até 10 a mais |
| D1 | O ciclo do conjunto do Lote 1 registra o impedimento | 10 minutos depois de vencer |
| D3 | O ciclo da parada registra o impedimento | 45 minutos sem atividade |
| Acionada e não recebida | Ninguém a recebe. A Central a impede na tentativa seguinte | 20 minutos |

Tudo isso conta com o Lote 1 e, para D4 a D8, com a vigia ligada (ou o despachante rodando).

### Evitar

1. A vigia avisa a 60 e a 30 minutos do fim da janela e, a 30 minutos, lista cada ordem em andamento que vai vencer.
2. Na última hora da janela, a Joana só emite ordem curta. Auditoria do D3 já exige 60 minutos de validade.
3. A sessão fecha o que está pronto e testado em vez de começar etapa nova.

### Recuperar

Uma ordem por vez, depois da janela nova aberta:

1. Ler `a_recuperar` em `pts_hml.d7_situacao()`. Ela mostra ordem, agente, se ele já está livre e o commit salvo.
2. Se `agente_livre` for falso, esperar o prazo da tabela acima. Não emitir outra antes.
3. Conferir o commit no GitHub, no ramo da ordem antiga. Sem commit, procurar o ramo; se não houver nada, o trabalho recomeça.
4. **Cancelar a ordem vencida** (ordem assinada, a Joana já pode). Até aqui, a Central recusa outra com a mesma finalidade: é o que impede a duplicidade.
5. **Emitir a ordem nova**, com a mesma finalidade, o que falta e o ponto de partida no texto: `[continua: ORD-… commit=<40 caracteres>]`. Para D1 e D3, dizer o mesmo por extenso.
6. A sessão nova cria o ramo **da ordem nova** a partir daquele commit, termina e conclui.
7. Conferir uma conclusão só, com o commit novo contendo o antigo, e `a_recuperar` sem a ordem.

**Não usar `reabrir`:** a ordem reaberta continua vencida e volta a impedimento.

**Sessão antiga ainda viva:** não consegue concluir, sinalizar nem receber a ordem nova. Ainda pode fazer push no ramo antigo; esse push tardio não entra sozinho na entrega nova.

**Se algo sair errado:** encerrar a janela. Nada é acionado, os commits continuam no GitHub, e a recuperação recomeça do item 1.

### Limites

- Trabalho que não chegou ao GitHub antes de a sessão morrer está perdido. Por isso o push antes de cada sinal, no máximo a cada 15 minutos.
- A recuperação não é automática: precisa do cancelamento e da ordem nova. Cada continuação gasta um acionamento.
- **Distribuidor do D4:** corrigido no `db6f67a`. A demanda cancelada sai da distribuição com o motivo, e a seguinte do mesmo agente sai na primeira rodada (VE-09). Para refazer o trabalho pela distribuição, registrar **outra demanda**. No `8712f73` o defeito continua: não ligar o passo 9 com ele.

## Recuperação de falhas

| Falha | O que acontece | Quem age |
|---|---|---|
| Sessão sem sinal por 30 min | A mesma ordem volta à fila e é acionada de novo, uma vez, do ponto salvo | Vigia |
| Segunda queda da mesma ordem | Vira impedimento e acorda a Joana | Joana decide |
| Acionada e não recebida em 20 min | A Central reaciona uma vez; depois, impedimento | Central (já existe) |
| Sem janela, bloqueado, pausado, fora do escopo ou no intervalo | A retomada espera, sem virar impedimento | Vigia |
| Resposta perdida ou banco fora por instantes | O cliente repete o mesmo pedido, sem duplicar | Rotina do agente |
| Ordem vencida com trabalho em andamento | Seção anterior | Joana cancela e emite a continuação |
| Credencial vencida | Nada é emitido nem acionado; renovada, segue sozinho (R1-A do D4) | Renato |
| A própria recuperação falha | Os avisos continuam e a falha é avisada | D1 |

## Monitoramento

`pts_hml.d7_vigia()` roda a cada 5 minutos no próprio banco, sem consumir acionamento nem cota do conector. Cada fato gera um aviso só:

- janela a 60 e 30 minutos do fim; operação sem janela há mais de 10 minutos;
- ordem em andamento que vence em até 30 minutos;
- credencial a 7, 3 e 1 dia do vencimento, e vencida;
- conclusão ou impedimento que a Joana não confirmou em 1 hora;
- ordem que venceu sem ninguém recebê-la ou iniciá-la;
- ordem reaberta que venceu sem ser recebida de novo, com ou sem trabalho salvo de antes;
- conector em 70% e 85% de cada limite que está valendo;
- limites separados ligados no conector sem os números cadastrados na vigia;
- com a delegação em vigor, ordem parada há mais de 10 minutos com o agente sem janela, e o motivo;
- volta da parada da meia-noite; falha da recuperação.

**Conector.** A vigia descobre sozinha qual regra está valendo, pelo que o próprio conector registra:

| Conector | O que a vigia mede, por login, na última hora |
|---|---|
| Limite único (hoje) | Todas as chamadas contra 60, como antes |
| Limites separados (v31 com `MCP_ORCAMENTO`) | Leituras, escritas e escritas fora da reserva das ordens, cada uma contra o seu limite |

Antes, leituras e escritas eram somadas contra 60. No caso achado pelo D8, 28 leituras e 26 escritas davam 90% e um alerta falso. Agora dão 47% e 29%, sem alerta. Com limites separados, cada limite avisa por si, uma vez por hora em cada faixa: leituras em 70% não calam as escritas (VG-3). `cota_hora` continua sendo só o limite único; não mudar quando os separados forem ligados.

**Ordem vencida sem início.** Um aviso por ordem, com o agente, a ordem e o que fazer; a hora do vencimento está em `nao_iniciadas`. Sai 10 minutos depois de vencer para a ordem que ficou na fila, e 60 minutos depois para a acionada, porque nesse prazo a Central já a transforma em impedimento e avisa por conta própria. Não sai se a ordem foi recebida, cancelada, impedida ou já ganhou substituta. A vigia só avisa: não cancela, não reemite e não aciona.

**Ordem reaberta que venceu sem ser recebida de novo (VG-2).** Tem aviso próprio, no lugar do anterior, porque pode haver trabalho de antes. Com commit salvo, manda lê-lo em `a_recuperar` antes de cancelar e continuar dele. Sem commit registrado, manda conferir o ramo da ordem no GitHub.

`pts_hml.d7_situacao()` mostra, só para leitura, a janela mais nova, todas as janelas abertas, a delegação em vigor, saldos, uso de cada limite do conector, ordens vencidas sem início, sessões, ordens vencidas a recuperar, credenciais, avisos sem confirmação e se a própria vigia está atrasada.

**Limite importante:** os avisos ficam na lista que a Joana lê (`central_avisos`). Eles **não a acordam nem tocam no tablet**. De madrugada, a recuperação funciona sozinha, mas um aviso só é visto quando alguém lê. Só conclusão e impedimento acordam a Joana. Se o banco inteiro parar, a vigia para junto.

## Testes

### Desta versão: homologação das janelas autônomas

| Conjunto | Resultado |
|---|---|
| Tela de assinatura, da digital ao acionamento, pela função montada pelo D1 e o banco do D4 (`tela.sh`) | 9 de 9 |
| Vencimento da janela, com o VE-09 novo, sobre o `db6f67a` | 9 de 9 |
| VE-09 no `8712f73` (contraprova) | reprova, como devia |
| VE-08 repetido com a máquina sobrecarregada | 30 de 30 |
| Instalação e volta com as janelas `a20218d` | 11 de 11 |
| Operação com as janelas `a20218d`, com o caso novo do R-1 | 17 de 17 |
| Ponta a ponta e cadastro, sobre o `db6f67a` | 16 e 18, todos |
| Continuidade e vigia, sobre o `db6f67a` | 9 e 9, todos |

**Instabilidade do VE-08.** O GitHub Actions simulado do meu laboratório parava em silêncio na primeira falha de processo ou de git. Todo pedido seguinte esperava os 60 segundos do comando e saía com "a ponte ainda não respondeu". Pondo uma falha de propósito, o VE-08 cai do mesmo jeito, em cerca de 62 segundos; o D4 viu 64. Agora a execução seguinte recupera, como faz a agenda de 15 minutos do workflow real, e a falha fica escrita na saída.

A falha original não se repetiu em 78 repetições com sobrecarga, 18 delas ainda com o laboratório antigo. Portanto o mecanismo está provado, mas **o que disparou a falha na máquina do D4 não foi identificado**. Se voltar, a saída agora mostra. Na operação real, nada muda: o comando sai com 4, e a sessão repete o mesmo comando sem duplicar (AD-04).

Provas: `evidencias/homologacao-janelas.txt`.

### Do `14277c8`, sobre as bases dele

| Conjunto | Resultado |
|---|---|
| Canal direto do D3, com a prova do próprio canal: função no ar, com o pacote, e com o pacote mais as propostas do D4 | 7 de 7 em cada |
| Ponte publicada: testes do `main` antes e depois do pacote | 39 de 39 em cada; `executar.mjs` com 0 linhas retiradas |
| Ponta a ponta sobre a v2.14-d3, com o início rápido do D1 no meio de D4 a D8 | 16 de 16 |
| Cadastro e peças | 18 de 18 |
| Instalação e volta com as janelas delegadas, nas duas ordens (PostgreSQL 16 e 17) | 11 de 11 em cada |
| Operação com as janelas delegadas e a prontidão medida pela própria função (PostgreSQL 16 e 17) | 16 de 16 em cada |
| Defeitos plantados na parte nova da vigia | 5 de 5 |
| Vencimento, continuidade, limites do conector e operação contínua, sobre o `8712f73` | 9, 9, 17 e 17, todos |

Comecei sobre o `7006dcd`. O D4 publicou o `8c498ab` durante o trabalho, e refiz a integração sobre ele. A linha que o pacote acrescentava na Central impedia a proposta do D4 de entrar depois; mudei o lugar dela, e agora as duas entram em qualquer ordem.

Na primeira rodada, o AD-05 falhou uma vez por espera da ponte. Passou nas seis repetições seguintes. A causa provável, não provada, é uma resposta perdida no laboratório, que não a reprocessava como o workflow real faz a cada 15 minutos; corrigi o laboratório.

`DENO=<deno> D7_TESTS=<clone do solutions-tests> bash adaptadores-d4-d8/testes/sobre.sh <rodar.sh | delegadas.sh | delegadas-mutacoes.sh | continuidade.sh | …>` · `canal-d3.sh` e `ponte-publicada.sh` (Deno 2.9)

### De antes, nos commits anteriores

| Conjunto | Resultado |
|---|---|
| **Vencimento natural da janela**, sobre o `3e2fb8c` e sobre o `71467be` | 9 de 9 em cada |
| **Correções VG-1, VG-2 e VG-3** (PostgreSQL 16 e 17) | 5 de 5 em cada |
| Contraprova dos mesmos casos na vigia do `ef74a75` | 4 de 5 reprovam, como deviam; o quinto é a recusa de valor inválido, que já funcionava |
| Sondas do D3 sobre o `ef74a75`, que lá davam 4 de 7 (PostgreSQL 16) | 7 de 7 |
| Vigia: limites do conector e ordem vencida sem início (PostgreSQL 16 e 17) | 12 de 12 em cada |
| Instalação e volta da vigia nova, inclusive a troca com a do `a9b6654` e a do `ef74a75` (PostgreSQL 16 e 17) | 7 de 7 em cada |
| Vigia nova com a Edge v31 (`2e536f5`) e os alertas do D8 (`9cc23f9`), na bancada dele (PostgreSQL 16 e 17) | instalação 10 de 10; interações 18 de 18 (14 dele, 4 minhas) em cada |
| Defeitos plantados nas três correções | 5 de 5 |
| Defeitos plantados na vigia do `ef74a75`, de antes | 7 de 7 |
| Defeitos plantados nas peças do vencimento, de antes | 4 de 4 |
| Continuidade: troca de janela, recuperação, avisos e saldo (sobre o `3e2fb8c`) | 9 de 9 |
| Instalação, ligação e volta da vigia, e a volta das peças do D7 na ordem do roteiro | 9 de 9 |
| Dia inteiro, limites e textos da janela | 17 de 17 |
| Ponta a ponta dos adaptadores | 15 de 15, repetido porque o comando e a rota mudaram |
| Instalação e volta do cadastro | 18 de 18 |
| Defeitos plantados nos adaptadores | 12 de 12, de antes |

O D8 já atualizou o IV-10 no `9cc23f9`, e ele passa. O NI-05 mudou de propósito: esperava o texto que o VG-2 aponta. O S03 do D3 procura o aviso pela chave antiga e passa por não achá-lo; quem prova o texto novo é o VG-2a. Com a vigia do `a9b6654`, os casos LM-02 e NI-01 reprovam, como deviam. Vencimento e continuidade foram repetidos porque usam a vigia; dia inteiro, ponta a ponta e cadastro não, porque nada deles mudou.

No vencimento, o VE-01 usa o relógio de verdade; nos outros, o tempo é deslocado. No VE-02, D1 e D3 entram pelo banco, sem o canal de cada um. O ensaio achou um defeito nas minhas peças: a recusa por ordem vencida voltava como falha passageira, e a sessão repetiria a conclusão sem fim. Corrigido. O VE-09 registrava o limite do distribuidor do D4; hoje confere a correção.

Na primeira rodada da continuidade, dois casos falharam por erro do próprio teste (tabela simulada e comparação de texto). Corrigi e repeti. A contraprova CO-04 mostra o defeito que a vigia evita.

**Simulados:** GitHub Actions, acionamento das rotinas, chaves, passagem do tempo e aprovação do Renato. **Falta provar:** rotina real, tablet, HML, agendamento real e 24 horas seguidas.

`DENO=<deno> bash adaptadores-d4-d8/testes/limites.sh` · `limites-v31.sh` · `vencimento.sh` · `continuidade.sh` · `continuo.sh` · `rodar.sh`. Saídas em `evidencias/`.

## Pendências

- **Resolvido:** o nome da rota é `janelas-joana` na tela (`97f9eaa`), no D4 e na função do D1 (`06eb917`).
- **Resolvido:** `limitar` sem campo reconhecido é recusado (L-1 no banco, F-1 na rota). A tela não tem esse botão.
- **D8:** dar texto próprio ao aviso `d7:esperajanela:*`. Até lá, chega como "Alerta da vigia".

- **D1:** a validade de 2 horas depois do fim da janela, aprovada pelo Renato, já está no conector v31 (`2e536f5`). Este roteiro ainda descreve a regra anterior, que vale enquanto a v31 não for implantada.
- **D8:** dar texto próprio à ordem reaberta e vencida (`d7:reaberta:*`). Até lá, ela chega uma vez por canal como "Alerta da vigia", que manda ver a lista da Central. Usei chave nova porque o texto dele para `d7:naoiniciada:*` diz "Nada foi feito nela", o que aqui seria falso.
- **D8:** decidir se um segundo limite na mesma faixa (escritas em 70% depois das leituras) também deve acordar a Joana e o tablet. Hoje os alertas dele juntam os dois num caso só e avisam de novo a 85%. O aviso novo aparece na lista `central_avisos`. A chave por limite, `d7:cota:<hora><1, 2 ou 3>:<70 ou 85>`, já é lida pelo código dele.
- **D1:** expor os limites em vigor no conector. Isso dispensaria cadastrar os números à mão. O limite da leitura consolidada não é vigiado, nem antes nem agora.
- **Resolvido:** R-1, no `4c13164`.
- **Renato:** credencial do D3, que vence em 31/12/2026, às 23h59 da Bahia. A do D1 vence em 12/01/2027, à 1h19.
- **Confirmado pelo Renato:** D4, D6, D7 e D8 executam; D5 só revisa.
- **D1:** aceitar as trocas nos arquivos dele; incluir D4 a D8 e os tipos novos nos textos de `pts_central_avisos`; conferir no coordenador o ramo `claude/dN-<ordem>`.
- **D1 ou D8:** levar os avisos da vigia ao tablet. Sem isso, o monitoramento da madrugada é só registro.
- **Joana:** confirmar os avisos de conclusão e impedimento. Números do HML no roteiro privado do Renato.
- **Conector:** o D6 em 24 horas depende da Joana usar `estado_operacional`.
- **Não avaliado:** retenção do `mcp_log` com 8 agentes.

## Reversão

Do mais leve ao mais completo:

1. **Um agente:** `desativar-dN.sql`. A sessão em curso perde o acesso.
2. **Janelas delegadas:** `desligar.sql` do D4 fecha só as janelas da Joana, e volta a valer a janela assinada. Quem está trabalhando termina.
3. **Todos de D4 a D8:** interruptor `d4_acionamento` em `{"ligado": false}`, ou encerrar a janela.
4. **Vigia:** `vigia_desligar.sql`. Nada em andamento é afetado; as quedas deixam de ser recuperadas sozinhas.
   - **Só a parte das janelas delegadas:** `vigia_desligar.sql`, `vigia_volta.sql` deste commit, `vigia.sql` do `00b87bf` e `vigia_ligar.sql`. Voltam os avisos falsos e a fila parada, se a delegação estiver ligada.
   - **Também VG-1 a VG-3:** o mesmo, com o `vigia.sql` do `ef74a75` e `vigia_ligar.sql`. Se havia números do conector, cadastrá-los de novo com `vigia_orcamento.sql`, só com inteiros, porque a volta os apaga. O banco fica idêntico ao de antes, e voltam a valer as duas condições do D3. Os avisos já gravados ficam.
   - **Também a correção anterior:** o mesmo, com o `vigia.sql` do `a9b6654`. O alerta falso volta se os limites separados estiverem ligados.
   - **Só os números do conector:** `vigia_orcamento.sql` com `-v orcamento=''`, no mesmo passo em que o `MCP_ORCAMENTO` for retirado.
5. **Limites ou horário:** números anteriores na decisão, gerar e aplicar `limites-dN.sql`, sem janela aberta.
6. **Permissão da Joana:** devolver o `chaves-ordens.json` anterior, já assinado.
7. **Código:** publicar de novo a pts-hml **v2.14-d3** (`bf70796`), nunca a v2.13, e o conector anterior; reverter a ponte no `main` só no que este pacote acrescentou, sem desfazer o `e719b2b`.
8. **Banco, nesta ordem:** `desligar.sql` e `janelas_delegadas_volta.sql` do D4, `vigia_desligar.sql`, `vigia_volta.sql`, `cadastro_volta.sql` (só se nunca houve ordem de D4 a D8), e a coluna de volta de `ORDEM-HML.txt`, parando antes do S20. Se já houve ordem, ficar nos itens 1 a 4: histórico não se apaga. Por último, a volta do Lote 1.
9. **Credenciais:** apagar os segredos do agente no GitHub, na função e na rotina.
