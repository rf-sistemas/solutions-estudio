# Alertas da vigia para a Joana e o tablet: roteiro de integração

**D8, 26/12/2026. Laboratório: nada foi aplicado, implantado, ligado ou mesclado, e não houve despesa. No HML, só uma leitura de totais, para escolher os prazos.**
Base: vigia do D7 `00b87bf`, conferida também com o D4 `8712f73` e a Edge v31 `2e536f5`. Substitui a `33580e0`: passa a avisar **ordens paradas** e **falhas de acionamento** (seção seguinte). Vencimentos e limites do conector já avisavam e não mudaram. Só as pastas do D8 mudam; nenhum arquivo de outro desenvolvedor mudou.

## O problema

A vigia do D7 grava os alertas numa lista (`pts_hml.alertas`). Ninguém é acordado: de madrugada, o aviso só é visto quando alguém lê a lista.

## O que muda

Um ciclo de 1 minuto lê a lista e leva cada problema a dois lugares, um sem depender do outro:

- **Joana:** evento `solutions.estudio.vigia`, pelo canal do D1 que já a acorda. Ela confirma com o `estudio_confirmar` que já existe.
- **Tablet do Renato:** notificação do navegador, mesmo com o Estúdio fechado, e um bloco "Alertas da operação" na Central "Hoje".

| Alerta da vigia | Joana | Tablet | Toca com som |
|---|---|---|---|
| Janela a 60 min do fim | sim | sim | não |
| Janela a 30 min do fim; operação sem janela | sim | sim | sim |
| **Ordem em andamento a 30 min de vencer** (`ordem_vencendo`) | sim | sim | não |
| Credencial a 7 e a 3 dias | sim | sim | não |
| Credencial a 1 dia; vencida | sim | sim | sim |
| Falha da recuperação automática | sim | sim | sim |
| Conector em 70% / em 85%, uma vez por limite | sim | sim | não / sim |
| **Ordem que venceu sem começar** (`ordem_nao_iniciada`) | sim | sim | não |
| **Ordem já recebida que voltou à fila e venceu** (`ordem_reaberta_vencida`) | sim | sim | não |
| **Limites do conector sem os números** (`conector_limites`) | sim | sim | não |
| **Ordem parada** (`ordem_parada`, visto pelo adaptador) | sim | sim | não |
| **Acionamento que falhou** (`acionamento_falhou`, visto pelo adaptador) | sim | sim | não |
| Volta da parada da meia-noite | sim | sim | não |
| Joana sem confirmar há 1 hora | **não** | sim | não |
| Vigia parada há mais de 15 min (visto pelo adaptador) | sim | sim | sim |

Conclusão e impedimento não passam por aqui: já têm o caminho do D1 (despertar e PIL-03).

## Ordens paradas e falhas de acionamento

A vigia do D7 não mede estes dois. O adaptador lê as tabelas da Central a cada minuto, sem gravar nelas.

| Situação | Avisa quando | O que o aviso orienta |
|---|---|---|
| O canal recusou ou não respondeu ao acionamento | No minuto seguinte, com o código da resposta | Não emitir outra; a Central tenta mais uma vez sozinha. Com 401, 403 ou 404, quem age é o D1 |
| Acionada e ninguém recebeu | 10 min | Esperar a nova tentativa ou o impedimento |
| Em andamento, sem registro novo | 45 min | Conferir o ramo no GitHub antes de decidir |
| Na fila, com janela aberta e desenvolvedor livre | 15 min, com o motivo: fora da janela, limite usado, canal desligado, distribuição automática ou sem ser acionada | Cancelar e emitir outra, quando isso resolve |

**Uma ordem aparece num lugar só:**

- Falhou o acionamento: não entra também como parada. A segunda falha não avisa de novo; dela vem o impedimento, pelo D1.
- Faltam 30 min para vencer: sai das paradas e fica o aviso de vencimento da vigia.
- Venceu sem começar, foi impedida ou não há janela aberta: valem os avisos que já existem.
- Desenvolvedor ocupado com outra ordem: é espera normal, não avisa.
- D3 em andamento e sessão acompanhada pelo D4: ficam com os ciclos deles, que já recuperam ou impedem.

Paradas ao mesmo tempo são um aviso só, com até três códigos e "e mais N". Outra que para depois gera um aviso novo. A mesma parada não volta a avisar em menos de 24 h.

**De onde vêm os prazos:** totais do HML, últimos 14 dias. De 119 ordens recebidas, 1 levou mais de 10 min. De 398 intervalos entre registros de uma sessão em andamento, 2 passaram de 45 min. Com esses prazos, os alarmes falsos seriam raros. Mudam sem reinstalar, em `d8_avisos_vigia`: `{"paradas": {"sem_recebida": 10, "sem_sinal": 45, "fila": 15}}`.

## Como não duplica

- Alertas do mesmo problema são **um caso só**. Ele avisa uma vez por etapa (60 min, 30 min, sem janela). Se duas etapas chegam juntas, sai a mais grave.
- **Ordens vencendo são um caso só**, com a lista delas. Cinco que vencem juntas geram um aviso. Uma que começa depois gera um aviso novo com todas; assim, nenhuma fica calada.
- Problema que dura horas não avisa de hora em hora. Resolvido antes do envio, não avisa.
- Sem "ciente", há **um** lembrete por etapa: 30 min se é grave, 24 h se não é.
- "Ciente" do Renato não cala a Joana, e o dela não cala o tablet. Se o problema piora, os dois são avisados de novo.
- Com o Estúdio aberto e à vista, o alerta aparece na tela e o tablet não toca.
- Duas conversas da Joana assinadas: só a mais recente recebe.

## Avisos novos da vigia

| Aviso | Texto | Quem age | Encerra quando |
|---|---|---|---|
| Ordem que venceu sem começar | "Uma ordem venceu sem começar. ORD-… (Desenvolvedor N). Nada foi feito nela. Cancelar a vencida e, se ainda for necessária, emitir outra citando a anterior." Com várias, um aviso só: até três códigos e "e mais N" | Joana | Todas foram canceladas ou refeitas, ou venceram há mais de 24 h |
| Ordem já recebida que voltou à fila e venceu | "Uma ordem já recebida voltou à fila e venceu. ORD-… (Desenvolvedor N, commit <40 caracteres>). Há trabalho salvo: ler o commit antes de cancelar. Se ainda for necessária, emitir outra que continue desse ponto, citando a anterior." Sem commit: "sem commit registrado" e "Pode haver trabalho sem registro: conferir o ramo da ordem no GitHub antes de cancelar." Com várias, um aviso só, dizendo o que há de cada uma | Joana | O mesmo da linha de cima |
| Limites do conector sem os números | "Uso do conector sem medição. O conector está com limites separados, mas a vigia não tem os números. Aplicar vigia_orcamento.sql com o mesmo texto do MCP_ORCAMENTO. Até lá, nenhum aviso de limite do conector sai." | D1 | A vigia volta a medir |

- **"Voltou à fila", e não "reaberta":** a vigia usa a mesma chave quando a própria Central devolve à fila uma ordem que já tinha sido recebida. O commit vem de `a_recuperar`, já conferido por ela, e vai no aviso porque a Joana não tem essa lista no conector dela.
- **Conector, decisão sobre o segundo limite:** avisa, sim, a Joana e o tablet. Cada limite (leituras, escritas, escritas fora da reserva) avisa uma vez em cada faixa, sempre no mesmo caso, porque o que se deve fazer muda de um para o outro. Dois que apertam juntos são um aviso só. Um que chega a 70% com outro já em 85% não toca: aparece no texto do caso, que segue grave. O "ciente" do primeiro não cala o segundo. A hora seguinte não repete.
- **Texto do conector:** traz um conselho para cada limite apertado, do mais cheio ao mais folgado. Com o limite único, o texto é o de antes.
- Se os números faltarem com um alerta de uso aberto, ele se encerra dizendo que o uso deixou de ser medido, e não que voltou ao normal.
- Instala também sobre a `a9b6654`: sem esses alertas, nada muda.

## Ordem vencendo

São dois prazos diferentes:

| | O que acaba quando vence | Aviso | Quem age |
|---|---|---|---|
| **Validade da janela** | Nada novo é acionado. Quem já começou continua | Janela a 60 e a 30 min; operação sem janela | Renato assina outra |
| **Validade da ordem** | A Central não aceita mais a conclusão **daquela ordem**, nem com janela nova | `ordem_vencendo`, a 30 min | Joana |

**Este aviso segue a validade da ordem, não a da janela.** Hoje as duas acabam juntas, porque o conector da Joana emite a ordem com o fim da janela. O Renato já autorizou até 2 horas a mais para a ordem, e a mudança está com o D1. Com ela, o aviso passa a sair a 30 min do vencimento da ordem, mesmo sem janela aberta (AV-35). Nada muda neste adaptador.

> **Condição para o D1:** as 2 horas têm de entrar na validade **assinada** da ordem. Se só a gravada no banco mudar, o aviso sai tarde e a conclusão é recusada.


- **Quem age é a Joana.** O aviso traz até três códigos, o desenvolvedor, a hora e o que fazer: não emitir outra antes; se não concluir, esperar o impedimento, cancelar a vencida e continuar do commit salvo (seção "Recuperar" do D7).
- **No tablet chega sem som.** Quem toca é o aviso da janela, que é o que o Renato resolve.
- Assinar a janela nova **não** encerra este aviso, porque não muda a validade da ordem já emitida.
- Encerra quando a ordem termina ou vence. Daí em diante é o impedimento, que já acorda a Joana pelo D1. As duas mensagens não se repetem.
- A lista `a_recuperar` do D7 não vira aviso: seria o mesmo fato do impedimento.

## Peças

| Peça | Arquivo | Quem integra |
|---|---|---|
| Banco (esquema próprio `vigia_d8`, nasce desligado) | `sql/avisos_vigia.sql` | D1 |
| Função nova `avisos-vigia-tablet` | `edge/` | D1 |
| Evento novo no `mcp-eventos-prova` v0.3 | `proposta-d1/encaixar-eventos.mjs` (gera o arquivo novo; para se o original mudou) | D1 |
| Bloco e notificação | `tela/` | já prontos, sem mudança no `sw.js` |
| Três linhas no `index.html`, desligadas | `proposta-d7/index-html.patch` (aplica também no `main` 9c1c9fe) | D7 |

## Sequência de integração

Cada passo espera o anterior conferido. Até o passo 5, nada avisa ninguém.

1. **D3** audita este commit.
2. **Pré-requisito:** vigia do D7 instalada (passo 3 do roteiro dele). O SQL recusa se ela faltar.
   - A comunicação do D4 (`ROTEIRO-CONJUNTO.txt`) pode entrar antes ou depois deste adaptador: o banco fica igual.
   - Trocar a vigia antiga pela `00b87bf` não exige reinstalar o adaptador.
3. **D1, banco:** `sql/avisos_vigia.sql`.
4. **D1, funções:**
   1. `node edge/gerar-chaves.mjs`; as duas chaves vão para os segredos de `avisos-vigia-tablet`. A privada nunca entra no repositório.
   2. Implantar `avisos-vigia-tablet` sem exigência de login (`verify_jwt` desligado). Cada envio tem um código de uso próprio. Conferir `?saude=1`: `chaves` deve ser `true`.
   3. Gerar o núcleo novo com `encaixar-eventos.mjs` e publicar o `mcp-eventos-prova`.
5. **D7, tela:** aplicar o patch e publicar com `data-ligado="0"`. Depois da ordem do Renato, trocar para `"1"`.
6. **Com ordem do Renato:** ligar a vigia do D7 (`vigia_ligar.sql`) e, em seguida, `psql -v chave_push="<pública>" -f sql/avisos_vigia_ligar.sql`.
7. **Renato, no ChatGPT da Joana:** atualizar o conector de eventos e pedir que ela assine `solutions.estudio.vigia`. Enquanto isso não acontece, o bloco diz que a Joana não está recebendo.
8. **Renato, no tablet:** Central "Hoje" → "Alertas da operação" → **Avisar neste aparelho** → Permitir.

### Prova assistida

| Passo | Esperado |
|---|---|
| Janela curta, de teste, assinada pelo Renato; esperar os 30 min finais com o Estúdio fechado | O tablet toca uma vez; a Joana é acordada uma vez |
| Tocar na notificação | Abre a Central "Hoje" com o alerta |
| Tocar em "Ciente" | O número baixa e não vem lembrete |
| Deixar a janela acabar | Depois de 10 min, um aviso "sem janela" em cada canal |
| Assinar a janela nova | O alerta **da janela** some sozinho; o de ordem vencendo, se houver, fica até ela terminar ou vencer |

Tempo esperado do alerta até o aviso: até 1 min, mais a entrega. A vigia roda a cada 5 min.

**Desligar na hora se aparecer** (`avisos_vigia_desligar.sql`): o mesmo aviso duas vezes no mesmo canal, alerta de problema já resolvido, ordem emitida pela Joana por causa de um alerta.

## Testes

**Nesta entrega** (`evidencias/ordens-paradas.txt` e `evidencias/banco-ordens-paradas.txt`):

| Conjunto | Resultado |
|---|---|
| Todos os casos do banco, uma vez, porque o SQL mudou (AV-45 a 51 novos) | 51 de 51 |
| Instalação e volta (IN) | 11 de 11 |
| Avisos novos e vizinhos, com a comunicação consolidada `39df072` | 12 de 12, mais 7 de 7 do conjunto |
| Defeitos plantados nas linhas novas | 17 de 17 (na primeira rodada, 1 escapou e o AV-49 foi reforçado) |
| Com a Edge v31 e os ciclos reais da Central (IV-17 a 19 novos) | 19 de 19, mais 10 de 10 de instalação e volta |
| Alertas `33580e0` no lugar dos novos | 3 de 3 reprovam, como deviam |

A tela e a borda do tablet não mudaram e não foram repetidas.

**Na `33580e0`** (`evidencias/vigia-00b87bf.txt` e `evidencias/banco-00b87bf.txt`):

| Conjunto | Resultado |
|---|---|
| Todos os casos do banco sobre a `00b87bf` (AV-41 a 44 novos) | 44 de 44 |
| Instalação e volta (IN) | 11 de 11 |
| Avisos novos com a comunicação consolidada `39df072` | 10 de 10, mais 7 de 7 do conjunto |
| Defeitos plantados nas linhas dos avisos novos | 18 de 18 |
| Com a Edge v31 (IV-15 e 16 novos) | 16 de 16, mais 10 de 10 de instalação |
| Vigia `ef74a75` ou alertas `9cc23f9` no lugar dos novos | 4 de 4 reprovam, como deviam |

A tela não mudou e não foi repetida.

**Na `9cc23f9`** (`evidencias/vigia-ef74a75.txt`, cerca de 30 s; `evidencias/banco-ef74a75.txt`):

| Conjunto | Resultado |
|---|---|
| Avisos novos (AV-36 a 40) e os cinco casos vizinhos, sobre a `ef74a75` sozinha | 10 de 10 |
| Os mesmos, com a comunicação do D4 ligada | 10 de 10 |
| Instalação e volta junto do conjunto do D4 (CJ-01 a 07) | 7 de 7 |
| Defeitos plantados nas linhas novas | 8 de 8 pegos |
| Todos os casos do banco, uma vez, porque o SQL mudou (AV-01 a 40) | 40 de 40 |
| Instalação e permissões (IN-01 a 11) | 11 de 11. O IN-11 acusou os testes desta própria entrega fora da pasta; o filtro dele foi corrigido e só ele foi refeito |

Com a Edge v31 real: `alertas-vigia-d8-validacao-v31/PARECER.md`. A tela, a borda do tablet e a proposta ao D1 não mudaram.

## Testes das entregas anteriores

**Na `0d7bad7`** (`evidencias/correcoes-a1-a2.txt`, cerca de 30 s):

| Conjunto | Resultado |
|---|---|
| Reinstalação, desligamento, reversão e validade da ordem (AV-31 a 35), mais os três casos antigos que passam pelas linhas mudadas (AV-11, 12 e 20) | 8 de 8 |
| Os mesmos 8 com a comunicação `39df072` ligada | 8 de 8 |
| Instalação e volta junto do conjunto do D4 (CJ-01 a 07) | 7 de 7 |
| Defeitos plantados nas linhas mudadas | 9 de 9 pegos (3 escaparam nas primeiras rodadas; os testes foram reforçados) |

**Aprovados na `01e628c` e não repetidos** (`evidencias/interacoes-novas.txt`):

| Conjunto | Resultado |
|---|---|
| Ordem vencendo e texto da meia-noite (AV-24 a 30), sobre a `a9b6654` | 7 de 7 |
| Os mesmos 7 com a comunicação `39df072` instalada e o canal contínuo ligado | 7 de 7 |
| Instalação e volta junto do conjunto do D4 (CJ-01 a 07); as 112 funções conferidas por ele seguem iguais | 7 de 7 |
| Defeitos plantados nas linhas novas | 7 de 7 pegos (na primeira rodada, 1 escapou e o AV-29 foi reforçado) |

Repetir: `DENO=<deno 2.1+> DEPS=<pasta com npm i http_ece> bash alertas-vigia-d8/testes/consolidado.sh`. `CASOS='AV-…'` escolhe outros; `TUDO=1`, todos os do banco.

**Aprovados na `6d58611` e não repetidos**, como a ordem pede. Tela, borda do tablet e proposta ao D1 não mudaram. No SQL, mudaram a leitura do alerta, os textos e a conferência antes de tocar; os casos novos passam por esses trechos.

| Conjunto | Resultado na `6d58611` |
|---|---|
| Instalação, permissões, volta idêntica | 11 de 11 |
| Alertas, duplicidade, quedas, acesso (AV-01 a 23) | 23 de 23 |
| Os mesmos 23 com o despertar v0.3.1 (D1 `22f6d1d`) e a comunicação contínua (D4 `43364dd`) ligados | 23 de 23 |
| Tela no `index.html` real, Chromium (TL-01 a 06) | 6 de 6 |
| Defeitos plantados | 21 de 21 pegos (na primeira rodada, 3 escaparam e os testes foram reforçados) |

**Reais:** a vigia do D7, o SQL e o núcleo dos eventos do D1, a cifra da notificação (aberta por uma biblioteca independente), o service worker.
**Simulados:** ChatGPT, serviço de notificação do Google, inscrição do aparelho, pg_net, login e passagem do tempo.

Repetir: o mesmo com `testes/rodar.sh`. Partes: `SO=banco`, `SO=tela`, `SO=mutacoes`; `NOVAS=1` monta a comunicação do D4, agora a `39df072`. Saídas em `evidencias/`.

## Ressalvas da auditoria, não corrigidas

- **A-3 (baixa):** a Joana pode receber o alerta de uma ordem cancelada pouco antes, se o aviso já tinha saído. Não há dano: a Central recusa cancelar de novo. Antes de agir, ela deve conferir o estado da ordem.
- **A-5 (baixa):** ordem avisada, impedida e reaberta antes de vencer pode não gerar aviso novo, porque a vigia registra uma vez por ordem. O D7 já orienta não usar `reabrir`; o caminho é cancelar e emitir a continuação.

## Limites

- A vigia roda a cada 5 min: o aviso de ordem vencendo sai entre 30 e 24 min antes. Ordem que começa nos 5 min finais pode vencer sem aviso; o impedimento continua valendo.
- O texto enviado à Joana é o do momento do envio. Se o ChatGPT estiver fora do ar e receber depois, a hora do vencimento no texto mostra que já passou.
- **Não provado:** Galaxy real, ChatGPT real, HML e uma madrugada inteira. O Android pode atrasar notificação com economia de bateria: conferir na prova.
- **A assinatura do ChatGPT vale até 24 h e só ele a renova.** Sem renovação, a Joana não é acordada; o alerta espera e sai na volta, se ainda valer. O tablet não depende disso.
- **Se o banco inteiro parar, os avisos param junto.** Com o Estúdio aberto, o bloco diz "sem leitura"; com ele fechado, nada toca. Cobrir isso exige um vigia fora do Supabase.
- Se a entrega acontecer e a confirmação dela se perder, o mesmo aviso é reenviado. O tablet troca a notificação sem som, a menos que ela já tenha sido fechada. O ChatGPT recebe o mesmo identificador.
- Sair do Estúdio não desliga a notificação daquele aparelho. Para isso, "Parar de avisar neste aparelho".
- Um aviso simples ("Alerta da vigia") sai para tipo que o D7 criar depois, até ganhar texto aqui.
- Dos alertas da própria Central, só o recado parado ficou fora. Ordem sem canal e sem recebida agora são "ordem parada", medidas aqui.
- Tarefa longa que não registra nada por 45 min gera um aviso de parada mesmo trabalhando. O texto manda conferir antes de decidir.
- Se a função da Central parar, a nova tentativa automática não acontece; a ordem segue na lista até vencer, com um lembrete em 24 h.

## Reversão

1. **Só um aparelho:** "Parar de avisar neste aparelho".
2. **Tudo, na hora:** `sql/avisos_vigia_desligar.sql`. Encerra também o que ainda não chegou à Joana: nova tentativa e pedido já a caminho. Os avisos de mensagem e de desenvolvedor seguem iguais; o ciclo do D1 pode esperar alguns milissegundos.
   - A exceção é o aviso que o ChatGPT já estava recebendo naquele instante: esse não volta atrás.
   - Se religar, sai uma vez o que ainda valer.
3. **Tela:** `data-ligado="0"`, ou tirar as três linhas. O bloco some; a notificação para com o item 2.
4. **Banco:** depois do item 2, `sql/avisos_vigia_volta.sql`. Estrutura, permissões, configuração e agendas ficam idênticas às de antes. Os avisos já enviados à Joana, ou encerrados, ficam no histórico do D1.
   - **Instalar de novo é seguro:** nenhum código se repete. Problema ainda aberto é avisado outra vez, com código novo, e cada aparelho se inscreve de novo quando a Central "Hoje" é aberta nele. Até lá, ele não toca.
5. **Funções:** apagar `avisos-vigia-tablet` e seus segredos; publicar o `mcp-eventos-prova` anterior.
