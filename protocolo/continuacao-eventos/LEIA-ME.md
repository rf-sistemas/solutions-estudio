# Continuação por eventos: D1 → D3 → Joana → próxima ação autorizada (D1, ORD-20261224-TT7KRC11)

**Situação: laboratório.** Nada foi aplicado, implantado, ligado ou gravado no HML. Custo zero. O HML não foi lido nesta entrega.
As duas peças nascem desligadas. Bases: D4 `25bf7d2` (contém o `main` 9c1c9fe), despertar v0.3 `e085645`, C-8 `04cb4fb`.
Nenhum arquivo existente foi alterado; só esta pasta é nova.

## O que já funcionava

| Trecho | Onde | Prova |
|---|---|---|
| Calcular, assinar, emitir e acionar a próxima ordem, inclusive auditoria, correção e nova auditoria | `coordenar()` do D4 | 55/55 casos dele, refeitos hoje |
| Vez exclusiva, tetos, custo, validade, passkey no banco, parecer só por Ed25519 | D4 e D1 | os mesmos casos |
| Registrar conclusão e impedimento na hora e avisar a Joana, com lembrete e recuperação | despertar v0.3 (`prova_eventos.dev_fila`) | 14/14, refeitos hoje |

## O que faltava

1. **Ninguém chamava o coordenador quando o fato acontecia.** Ele esperava a rodada agendada, e a continuidade dependia da Joana no ChatGPT acordar.
2. **O intervalo fixo do canal** (10 min; 30 min no D3) segurava a próxima ordem mesmo com a anterior concluída.

## O patch

- **`sql/continuacao_eventos.sql`**
  - Tabela `d1_ce_eventos`: uma linha por atividade, com reserva de 5 min, recuo e limite de 6 tentativas.
  - Porta `pts_d1_continuacao` (`pegar`, `devolver`, `concluir`, `estado`), só para a chave de serviço.
  - Campainha: gatilho em `dev_fila` que chama a função pela rede, sem dado nenhum no corpo.
  - Intervalo: a mesma comparação passa por `d1_no_intervalo`, em 1 lugar de `pts_central` e 4 de `pts_central_d4`. É a única mudança em função existente. Se o texto não for o esperado, nada é aplicado.
- **`nucleo/continuar.mjs`**: pega os eventos, confere a JANELA/2 (`autorizacao()` do disparador do D4) e chama `coordenar()`. Não calcula nem escreve ordem.

O evento é dado, não autorização. Só entra se bater com a atividade gravada na Central e com uma ordem de proposta COORDENA/1.
A confirmação da Joana (`tratada_em`, lembretes, `estudio_confirmar`) não é tocada.

O laço da janela (`laco.mjs`) não é chamado: seria um segundo emissor ao lado do despachante. De `proximo-passo.mjs` são usados os leitores de ENTREGA e parecer, por dentro do coordenador.

### Quando o intervalo deixa de valer

Só com tudo isto provado no banco. Qualquer dúvida mantém o intervalo de hoje:
- o último acionamento foi aceito e a ordem dele está concluída;
- a conclusão é posterior ao acionamento e foi gravada pelo emissor ativo do próprio agente;
- o agente não tem outra ordem em curso;
- execução: uma só linha ENTREGA, no ramo da ordem e em repositório do projeto; auditoria: parecer válido, vinculado e por Ed25519.

Impedimento, cancelamento, sessão perdida e acionamento que falhou seguem a recuperação de hoje. Tetos, saldo, custo, validade, escopo e o gatilho `acionamento_guarda` não mudaram.

## Provas

| Prova | Resultado |
|---|---|
| `testes/rodar.sh` | 22/22 |
| `testes/mutacoes.sh`, defeitos plantados | 16/16 pegos |
| `testes/regressao.sh desligada` e `ligada`: os casos do D4 com esta peça no banco | 55/55 e 55/55 |
| C-8 `04cb4fb`: suíte dele, e a conferência prévia lê o mesmo com e sem esta peça (CE-22) | TUDO OK |
| PIL-03 (`testes/aviso-hoje/rodar.sh`) | TUDO OK |
| Despertar v0.3 e unidades do disparador, próximo passo e autoria do D4 | 14/14 e 33/33 |
| Volta: `pg_dump` idêntico ao de antes (CE-21) | igual |

O que a ordem pediu e o caso que prova:

| Pedido | Caso |
|---|---|
| Ciclo completo com correção e nova auditoria, sem relógio | CE-02 (D6), CE-03 (D1, formato da rotina) |
| Evento repetido e lembrete; chamadas simultâneas | CE-04; CE-05, CE-06 |
| Perda e retomada da mesma ordem; limite de tentativas | CE-07; CE-08 |
| Sessão ativa | CE-09, CE-18 |
| Janela expirada e escopo; saldo, teto e custo | CE-10; CE-11 |
| Assinatura falsa; ENTREGA fora do formato; parecer sem Ed25519 ou de outro commit | CE-12; CE-13; CE-14 |
| Suspensão e desligamento; limite de rodadas | CE-15; CE-19 |

Simulados: os agentes, o D3, a IA, a rede (`pg_net`) e a ativação de D4 a D8. O resto é o código real no PostgreSQL 16 descartável.

## O que esta entrega não resolve

1. **O coordenador do D4 ainda não roda numa Edge Function.** `acionamento-d4/nucleo/pecas.mjs` lê pastas e variáveis montadas por `preparar.sh`. Falta empacotá-lo (dono: D4). `atender()` está pronto e testado, mas sem esse pacote a campainha não tem quem atenda.
2. **Aviso ao Renato quando a entrega sai do formato ou o limite de rodadas é atingido.** O motivo aparece em "esperando" na tela da proposta, mas a conversa não o diz. Com ramo de outra ordem ou duas linhas ENTREGA, ela chega a dizer "vai para a auditoria do D3", e não vai. O texto é da op `comunicar` (dono: D4).
3. **C-8 e o pacote do D4:** com o pacote inteiro do D4 aplicado, a conferência prévia do C-8 dá falso em 3 funções e 2 gatilhos, e a instalação dele é feita para recusar nesse caso. Isso já acontece sem esta peça. O C-8 tem de entrar antes.
4. **`central_janela` do MCP** (`janela-leitura.ts`) continua mostrando o intervalo antigo. É só leitura; a Central decide.
5. "Sessão encerrada" quer dizer ordem concluída na Central. A rotina ainda pode estar escrevendo a nota final quando a próxima sessão começa.
6. Reaplicar os SQL da Central ou do D4 por cima apaga o ajuste do intervalo: voltar esta peça antes e aplicá-la depois.

## Roteiro de prova no HML (futuro; cada passo com autorização do Renato, depois da auditoria do D3)

1. Só leitura. Tem de dar `1 | 4`; outro número = parar:
   ```sql
   select (select (length(d) - length(replace(d, a, ''))) / length(a) from (select pg_get_functiondef('public.pts_central(text,jsonb)'::regprocedure) d) x),
          (select (length(d) - length(replace(d, a, ''))) / length(a) from (select pg_get_functiondef('public.pts_central_d4(text,jsonb)'::regprocedure) d) y)
     from (select 'ult > now() - make_interval(mins => c.intervalo_min)'::text a) z;
   ```
   Se `pts_central_d4` não existir, o pacote do D4 ainda não foi aplicado: esta peça espera por ele.
2. C-8, depois `coordenacao-d4/ORDEM-HML.txt`, depois `sql/continuacao_eventos.sql`. Conferir `select public.pts_d1_continuacao('estado')`: tudo `false`.
3. Publicar o coordenador do D4 empacotado, atendendo por `atender()`. A rodada agendada do D4 chama `continuar(…, { agenda: true })`, que é a recuperação.
4. Proposta pequena de laboratório e JANELA/2 assinadas pelo Renato, com saldo para uma execução, uma auditoria e uma correção auditada.
5. Ligar `d1_continuacao` com a `url`; deixar o intervalo desligado. Conferir uma conclusão real: um evento `tratada`, uma auditoria com o commit certo.
6. Ligar `d1_intervalo_por_conclusao`. Conferir correção e nova auditoria sem espera, e o APROVADO parando em "falta a sua decisão".
7. Provas negativas: suspender a proposta; encerrar a janela. Nada novo pode sair.
8. Anotar os horários reais de cada passo. Só aí há resultado de HML.

**Parar na hora:** `{"ligado": false}` em `d1_continuacao` e `false` em `d1_intervalo_por_conclusao`.
**Volta:** `sql/continuacao_eventos_volta.sql`, antes da volta da coordenação do D4 ou do despertar.

## Como rodar

Na raiz, com Node 22, PostgreSQL 16 e os ramos citados buscados:
`bash protocolo/continuacao-eventos/testes/rodar.sh`, `mutacoes.sh`, `regressao.sh desligada|ligada`. Saídas em `evidencias/`; manifesto em `SHA256SUMS`.
