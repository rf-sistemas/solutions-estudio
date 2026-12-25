# Alertas da vigia para a Joana e o tablet: roteiro de integração

**D8, 25/12/2026. Laboratório: nada foi aplicado, implantado, ligado ou mesclado, e não houve despesa. O HML não foi consultado.**
Base: vigia do D7 `9f98387`. Só esta pasta é nova; nenhum arquivo de outro desenvolvedor mudou.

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
| Credencial a 7 e a 3 dias | sim | sim | não |
| Credencial a 1 dia; vencida | sim | sim | sim |
| Falha da recuperação automática | sim | sim | sim |
| Conector em 70% / em 85% | sim | sim | não / sim |
| Volta da parada da meia-noite | sim | sim | não |
| Joana sem confirmar há 1 hora | **não** | sim | não |
| Vigia parada há mais de 15 min (visto pelo adaptador) | sim | sim | sim |

Conclusão e impedimento não passam por aqui: já têm o caminho do D1 (despertar e PIL-03).

## Como não duplica

- Alertas do mesmo problema são **um caso só**. Ele avisa uma vez por etapa (60 min, 30 min, sem janela). Se duas etapas chegam juntas, sai a mais grave.
- Problema que dura horas não avisa de hora em hora. Resolvido antes do envio, não avisa.
- Sem "ciente", há **um** lembrete por etapa: 30 min se é grave, 24 h se não é.
- "Ciente" do Renato não cala a Joana, e o dela não cala o tablet. Se o problema piora, os dois são avisados de novo.
- Com o Estúdio aberto e à vista, o alerta aparece na tela e o tablet não toca.
- Duas conversas da Joana assinadas: só a mais recente recebe.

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
| Assinar a janela nova | O alerta some sozinho |

Tempo esperado do alerta até o aviso: até 1 min, mais a entrega. A vigia roda a cada 5 min.

**Parar na hora** (`avisos_vigia_desligar.sql`): o mesmo aviso duas vezes no mesmo canal, alerta de problema já resolvido, ordem emitida pela Joana por causa de um alerta.

## Testes

| Conjunto | Resultado |
|---|---|
| Instalação, permissões, volta idêntica | 11 de 11 |
| Alertas, duplicidade, quedas, acesso (AV-01 a 23) | 23 de 23 |
| Os mesmos 23 com o despertar v0.3.1 (D1 `22f6d1d`) e a comunicação contínua (D4 `43364dd`) ligados | 23 de 23 |
| Tela no `index.html` real, Chromium (TL-01 a 06) | 6 de 6 |
| Defeitos plantados | 21 de 21 pegos (na primeira rodada, 3 escaparam e os testes foram reforçados) |

**Reais:** a vigia do D7, o SQL e o núcleo dos eventos do D1, a cifra da notificação (aberta por uma biblioteca independente), o service worker.
**Simulados:** ChatGPT, serviço de notificação do Google, inscrição do aparelho, pg_net, login e passagem do tempo.

Repetir: `DENO=<deno 2.1+> DEPS=<pasta com npm i http_ece> bash alertas-vigia-d8/testes/rodar.sh`. Partes: `SO=banco`, `SO=tela`, `SO=mutacoes`; `NOVAS=1` para a terceira linha. Saídas em `evidencias/`.

## Limites

- **Não provado:** Galaxy real, ChatGPT real, HML e uma madrugada inteira. O Android pode atrasar notificação com economia de bateria: conferir na prova.
- **A assinatura do ChatGPT vale até 24 h e só ele a renova.** Sem renovação, a Joana não é acordada; o alerta espera e sai na volta, se ainda valer. O tablet não depende disso.
- **Se o banco inteiro parar, os avisos param junto.** Com o Estúdio aberto, o bloco diz "sem leitura"; com ele fechado, nada toca. Cobrir isso exige um vigia fora do Supabase.
- Se a entrega acontecer e a confirmação dela se perder, o mesmo aviso é reenviado. O tablet troca a notificação sem som, a menos que ela já tenha sido fechada. O ChatGPT recebe o mesmo identificador.
- Sair do Estúdio não desliga a notificação daquele aparelho. Para isso, "Parar de avisar neste aparelho".
- Um aviso simples ("Alerta da vigia") sai para tipo que o D7 criar depois, até ganhar texto aqui.
- Os outros alertas da Central (ordem sem canal, sem recebida, recado parado) não são da vigia do D7 e ficaram fora.

## Reversão

1. **Só um aparelho:** "Parar de avisar neste aparelho".
2. **Tudo, na hora:** `sql/avisos_vigia_desligar.sql`. A vigia e o despertar não são afetados.
3. **Tela:** `data-ligado="0"`, ou tirar as três linhas. O bloco some; a notificação para com o item 2.
4. **Banco:** depois do item 2, `sql/avisos_vigia_volta.sql`. Estrutura, permissões, configuração e agendas ficam idênticas às de antes. Os avisos já enviados à Joana ficam no histórico do D1.
5. **Funções:** apagar `avisos-vigia-tablet` e seus segredos; publicar o `mcp-eventos-prova` anterior.
