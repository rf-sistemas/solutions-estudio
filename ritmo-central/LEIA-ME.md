# Ritmo da Central: D3 até 6 por janela e próxima ordem sem espera artificial (D1, ORD-20261225-XUBALDK6, TSK-20261223-PYGHAP)

**Situação: laboratório.** Nada foi aplicado, ligado, publicado ou mesclado. O HML não foi lido por esta sessão; os números dele são os relatados na ordem.
A janela vigente não muda. Falta a auditoria do D3 e a aprovação assinada do Renato (regra 9).

## Resposta curta

| Problema | Resolve só com configuração? | O que muda |
|---|---|---|
| D3 limitado a 2 por janela | **Sim** | `max_janela` do D3 de 2 para 6 (`sql/ligar.sql`) |
| Espera de 30 min (D3) e 10 min (D1) depois de uma conclusão | **Não.** Zerar o intervalo do canal também tira a espera depois de falha (RC-02) | função pequena, com interruptor (`sql/ritmo.sql`) |

## Os três limites do D3

| Limite | Onde fica | Hoje | Depois |
|---|---|---|---|
| Política: máximo por janela | `config.central_politica`, `max_janela` | 2 | **6** |
| Canal | `canais.limite_dia` | 6 | 6 |
| Janela assinada | `janelas.agentes`, passkey do Renato | 2 | o que ele assinar na próxima, até 6 |

Vale sempre o menor, e ainda o teto de 24 h (24), que não muda. Acima de 6 seria outra decisão, porque o canal também limita.

## Por onde o intervalo passa

O intervalo é `canais.intervalo_min` contado do último acionamento, com ou sem conclusão. Não existe `_central_pode_acionar`/`_acionar` nas fontes: a decisão está nestes pontos.

| Rota | Função | O que o intervalo faz hoje |
|---|---|---|
| Emissão pelo MCP da Joana | `pts_central_d4('emitir_unico')` | adia a ordem |
| Logo antes do disparo | `pts_central_d4('acionar_seguro')` | adia |
| Retomada de ordem adiada | `pts_central_d4('acionar_retomada')` e `candidatos_retomada` | recusa |
| Painel do Renato, reabertura e ciclo | `pts_central('acionar_checar')` | vira impedimento; a retomada automática é isenta, mas só sai depois do prazo de sessão |
| `central_janela` do MCP | `pts_central('painel')` | responde "não emitir agora: intervalo" |

`ritmo.sql` troca a comparação nesses cinco primeiros pontos (1 em `pts_central`, 4 em `pts_central_d4`) e o número informado ao painel. Não é preciso publicar o MCP.
Se o texto das funções no HML não for o esperado, nada é aplicado.

**Pacote aproveitado:** é a parte 2 de `protocolo/continuacao-eventos` (57f3741), que dependia do pacote do D4 ainda não aplicado. Mesmos nomes e mesma chave.
Mudou: não depende do D4, trata reenvio como estado incerto, põe trava contra chamadas simultâneas e corrige o que o MCP informa.

## Quando a próxima ordem sai na hora

Só com tudo provado no banco. Qualquer dúvida mantém os 30 ou 10 min:
- o último disparo foi aceito e não foi reenvio;
- a ordem dele está concluída, pelo emissor do próprio agente, depois do disparo;
- D3: conclusão autenticada por Ed25519. D1 em `executar`: uma só linha ENTREGA, no ramo da ordem;
- o agente não tem outra ordem em curso.

Falha, impedimento, cancelamento, resposta perdida e reenvio continuam esperando.

## Provas (`evidencias/`)

`testes/rodar.sh`: **22/22**, mais a suíte do despertar do D3, **31/31** com a peça desligada e **31/31** com ela ligada. `testes/mutacoes.sh`: **28/28** defeitos plantados foram pegos.

| Pedido na ordem | Caso |
|---|---|
| 6 ordens seguidas do D3 com conclusão válida, sem espera; a 7ª não sai | RC-03 |
| Não emitir com agente em execução; estado incerto | RC-04, RC-22; RC-05, RC-06 |
| Duplicata; reenvio com intervalo; chamadas simultâneas | RC-09; RC-07, RC-08; RC-10 |
| Teto diário, janela, escopo, validade, guarda do piloto | RC-13 |
| Janela vigente intocada | RC-14 |
| Canal e custo iguais; volta exata | RC-15 |
| D1 sem regressão | RC-11, RC-12, DD-18 |
| Estado inesperado para tudo; parar na hora | RC-17; RC-16 |

Reais: `central.ts`, as guardas, o canal direto, o S20 e a leitura do MCP, em PostgreSQL 16. Simulados: o `/fire`, as rotinas, o GitHub das chaves e a passagem do tempo.

## Roteiro de aprovação e aplicação

1. **D3** audita só este delta.
2. **Leitura no HML** (Joana): `sql/conferir.sql`. Itens 1 a 6 têm de dar `true`. O item 2 exige a janela atual já encerrada. Outro resultado = parar.
3. **Renato aprova com a passkey**, em `atividade.html`, "emitir ordem": para D1, tipo `informar`, classe **alteração aplicada em homologação (só Renato)**, tarefa `TSK-20261223-PYGHAP`, 24 h. Texto:

   > APROVO a política pós-piloto (regra 9): D3 até 6 acionamentos por janela; nova ordem logo após conclusão válida e com o agente livre; intervalo mantido em falha, reenvio ou estado incerto. Aplicar no HML, sem janela aberta, ritmo.sql sha256 785efd0b435c4eb43c5b2db0a77a2fb667667bb7fafadc81a398f4d4f1cc8889 e ligar.sql sha256 767a8c4f3eed637acc62bf59fc37c111e67d03626b54255fe7c903d334db73fd. Tetos, custo, canal e escopo não mudam.

   A assinatura fica registrada na Central. Ela não aplica nada: a rotina do D1 é proibida de aplicar e só confirma a leitura.
4. **Quem o Renato autorizar** confere os dois sha256 e aplica `ritmo.sql` e depois `ligar.sql`. Repetir `conferir.sql`: itens 9 e 10 em `true` (1 e 6 passam a `false`, é o esperado).
5. **Renato assina a próxima janela** na mesma tela: D3 = **6**, D1 conforme o saldo, 6 h ou mais, e a lista das tarefas no escopo. "Qualquer tarefa" não serve para o D3. A tela publicada já aceita 6 depois do passo 4.
6. **Aceite:** duas auditorias seguidas, a segunda acionada sem esperar 30 min, uma sessão por ordem.

## Voltar

- **Na hora, mesmo com janela aberta:** `update pts_hml.config set valor = 'false'::jsonb where chave = 'd1_intervalo_por_conclusao';` O intervalo de hoje volta inteiro.
- **Completo, sem janela aberta:** `sql/desligar.sql`, depois `sql/ritmo_volta.sql`. Funções e configuração ficam idênticas às de antes (RC-15). O histórico não é apagado.

## Limites e riscos

1. **Emitir uma ordem do D3 por vez.** Com duas esperando juntas, a guarda do piloto segura as duas até uma ser concluída, cancelada ou vencer (RC-21). Já é assim hoje e não mexi nela.
2. **Ordem adiada não sai sozinha.** Alguém chama a retomada (Joana) ou, no futuro, o coordenador. Emitida depois da conclusão, a ordem sai na hora.
3. O reenvio gasta a quantidade da janela: com uma falha, 6 assinadas rendem 5 auditorias.
4. "Agente livre" quer dizer ordem concluída na Central. A sessão anterior ainda pode estar escrevendo a nota final.
5. Consumo do plano: o limite por dia é o mesmo, mas pode ser gasto mais depressa. Custo por acionamento registrado: 0.
6. Antes de instalar a continuação por eventos completa, ou de reaplicar SQL da Central ou do D4, rodar a volta desta peça.
7. Voltar o piloto (`d3_despertar_volta.sql`) e ligá-lo de novo (`d3_despertar_ligar.sql`) devolve o máximo do D3 para 2.
8. A guarda da conclusão P-1 (96d00c1), ainda não instalada, não foi testada junto com esta peça.

## Como rodar

Node 22 e PostgreSQL 16: `bash ritmo-central/testes/rodar.sh` e `bash ritmo-central/testes/mutacoes.sh`, cerca de 1 min cada. `PORTA` separa execuções simultâneas.
