# Despertar da Joana pelos desenvolvedores — eventos v0.3 (D1, 23/12/2026)

**Situação:** laboratório. Nada foi aplicado, implantado, mesclado ou ligado, e não houve despesa. O HML só foi lido.

**Bases**
- `main` 3a314c8.
- Recebimento v0.2 implantado (3ff0307). O ciclo é idêntico ao do HML (MD5 `cabcc60c…`).
- Central v5.10 + JANELA/2 do 4b4bd02, só lida.
- Integração D1 b299beb e PIL-01 41b6d6c, não tocados.

## O que faz
Quando um desenvolvedor **conclui** (entrega) ou registra **impedimento** na Central, a Joana recebe o evento `solutions.estudio.desenvolvedor` pelo **mesmo** conector de eventos do ChatGPT. É o MCP Events do v0.2, que já foi provado com o ChatGPT real.

1. **Origem única dos fatos:** `pts_hml.ordem_atividade`, nas fases `conclusao` e `impedimento`. Vale para D1 a D8, porque todo desenvolvedor passa pela Central.
2. **Imediato:** um gatilho grava a atividade na fila e pede o despacho ao `/despachar` que já existe, pelo pg_net.
   - O pedido só sai depois do COMMIT da Central. Se a gravação for desfeita, nada sai.
   - Não depende do ciclo de 1 minuto nem do Renato estar conectado.
3. **Sem duplicidade:** uma linha por atividade e um envio por par (assinatura, atividade). O eventId é determinístico.
4. **Recuperação:** o ciclo de 1 min faz quatro coisas.
   - Varre as últimas 48 h (`recuperar`).
   - Reenvia com espera de 2/4/8/16 min e o **mesmo** eventId, usando o `pendentes` do v0.2 sem mudança.
   - **Lembra** o que foi entregue e não confirmado: 1º lembrete aos 10 min, 2º aos 30 min, cada um com eventId próprio e `lembrete` > 0. Nunca há 3º.
   - A Joana também pode pedir a lista com `desenvolvedor_pendentes`.
5. **Confirmação:**
   - O eventId tem o formato `evt_est_…`, por isso a Joana confirma com o **`estudio_confirmar` que já existe**, mesmo com a lista de ferramentas congelada no ChatGPT.
   - Confirmar um envio marca a atividade como tratada e confirma também os lembretes dela.
6. **Leitura e análise:**
   - **`desenvolvedor_evento`** (nova, só leitura, só o login da Joana) devolve:
     - ordem, linha ENTREGA, detalhe e estado da tarefa no PTS;
     - **divergência**, se houver;
     - janela aberta, saldo do agente e ordens ainda abertas da tarefa.
   - Sem essa ferramenta, a Joana lê pelo `central_atividade` do conector Solutions Estúdio.
   - O evento não leva texto livre: o detalhe, que é escrito pelo agente, só sai pela leitura, marcado como dado.
7. **Continuidade:** a Joana segue pelas ferramentas que já existem (`ordem_emitir` etc.). A Central continua recusando o que estiver fora da janela, do saldo ou da autorização.
   - Nada novo de permissão.
   - Com a L-1 da integração D1+D4, a Central também recusa autorização sem passkey válida.
8. **Segurança:**
   - Uma falha no despertar nunca derruba a gravação da Central: o erro vai para `prova_eventos.registro` e a recuperação cobre.
   - As funções novas não são executáveis pela chave de serviço.
   - Só a Joana assina o evento e lê os fatos.

## Meta de 15 segundos
| Trecho | Tempo |
|---|---|
| Conclusão gravada até o webhook aceito pelo ChatGPT (laboratório) | **~0,2 s** (DJ-03) |
| O mesmo no real: fila do pg_net + borda + rede | **0,5–2,9 s** (13 entregas reais do v0.2 no HML, mediana 1,2 s) |
| O ChatGPT começar a agir depois de aceitar o evento | **17–365 s** medidos (mediana ≈ 76 s). É da plataforma e não controlamos |

- **O que fica garantido:** a Joana é **acordada** (evento entregue e aceito) em até ~3 s, mesmo sem o Renato conectado.
- **O que não fica:** a resposta da Joana do ChatGPT **não** cabe em 15 s.
- **Para agir em até 15 s** há um único caminho, a Joana integral pela API (`joana-integral-tst`, que já existe). Ela também pode ser acordada pela mesma fila, mas isso exige decisão de custo do Renato e não foi ligado aqui.

## PIL-01: Central concluída e PTS atribuída (item 6)
Lido no HML: a ordem `ORD-20261223-SBT1XA84` está concluída com ENTREGA válida (41b6d6c), mas a tarefa `TSK-20261222-00PAB8` ficou em `atribuida`, seq 4.

**Causa:** são dois registros separados.
- A rotina do D1 grava as fases na Central e **uma nota** no PTS. Pela própria regra dela, nunca grava estado.
- A regra que move os estados pelos fatos (C-8, `d1_fato_estado` + `d4_c8_registrar`) **não está aplicada** no HML.
- Mesmo aplicada, ela só alcança tarefas da coordenação (`d4_co_itens`), a menos que o Renato ligue `c8_estados_central`. E o `d4_c8_registrar` do D4 devolve 404 fora da coordenação.

**Correção, sem retrabalho:**
1. Aplicar a integração D1+D4 depois da auditoria conjunta.
2. Ligar `c8_estados_central`, por decisão do Renato.
3. O D4 mudar uma condição em `d4_c8_registrar`: aceitar a tarefa fora da coordenação quando `c8_estados_central` estiver ligada.

Com isso, o ciclo v0.3 já chama o registro uma vez por conclusão (DJ-12) e grava o resultado na fila. A Joana passa a ver a divergência no `desenvolvedor_evento` até ela fechar.

## Alinhamento com o D4 (item 7)
- O D4 (`acompanhar` e `comunicar`) escreve **avisos fixos para o Renato** na conversa, durante a rodada do coordenador.
- O v0.3 **acorda a Joana** a partir dos fatos da Central.
- Não há arquivo em comum e não houve mudança em arquivo do D4.

**Proposta ao D4:**
- ler `prova_eventos.dev_fila` (só leitura) como fonte de "terminou ou travou", no lugar de varrer a Central;
- a condição única em `d4_c8_registrar`, descrita acima.

## Conector de eventos do ChatGPT (item 8)
**O que muda no servidor de eventos (`mcp-eventos-prova` v0.3):**
- o `events/list` passa a anunciar `solutions.estudio.desenvolvedor`;
- o `tools/list` ganha `desenvolvedor_evento` e `desenvolvedor_pendentes`;
- as 3 ferramentas antigas ficam iguais.

**Do lado do ChatGPT:** a Joana precisa **assinar** o evento novo na conversa de coordenação, porque assinatura é por evento.

**Risco conhecido:** o ChatGPT pode manter congeladas as listas desse conector, como aconteceu com o do mcp-estudio. Mesmo assim:
- a **confirmação** funciona com o `estudio_confirmar` antigo;
- a **leitura** funciona com o `central_atividade` antigo.

Se o ChatGPT não aceitar a assinatura do evento novo, o passo é reconectar o conector de **eventos** (não o plugin do mcp-estudio). A decisão é do Renato.

## Ativação (cada passo com autorização do Renato; ★ = ato dele)
| # | Quem | Passo | Conferir |
|---|---|---|---|
| 1 | ★ | Aplicar `sql/despertar_joana_v03.sql` no HML | Âncora única (em 23/12 o HML deu 1); `pg_trigger` tem `despertar_joana`; `prova_eventos_ciclo()` roda |
| 2 | ★ | Publicar `mcp-eventos-prova` com `funcao/wrapper-implantacao.ts` (trocar `__COMMIT__` pelo commit deste ramo) | `GET …/mcp-eventos-prova?saude=1` → `mcp-eventos-prova v0.3` |
| 3 | ★/Joana | Na conversa de coordenação do ChatGPT: "Acompanhe o evento solutions.estudio.desenvolvedor do conector de eventos do Solutions Estúdio. Ao chegar: leia com desenvolvedor_evento (ou central_atividade), analise, continue só dentro da janela, do saldo e da autorização vigentes, e confirme com estudio_confirmar (eventId)." | `prova_eventos.assinaturas` com o nome novo, verificada |
| 4 | — | Próxima conclusão ou impedimento real | Envio `evt_est_…` com status 2xx em poucos segundos; `confirmado_em` preenchido depois que a Joana trata |

**Desligar na hora** (o ciclo continua recuperando; nada se perde):
```sql
insert into pts_hml.config (chave, valor) values ('despertar_joana', 'false') on conflict (chave) do update set valor = excluded.valor;
```

**Parar tudo:** `sql/despertar_joana_v03_volta.sql`.
- Devolve `prova_eventos` e o ciclo exatamente ao estado de antes; no laboratório, a volta é idêntica.
- Tira o gatilho da Central e apaga as tabelas novas.

Depois, publicar de novo o wrapper v0.2 (@3ff0307) e, se quiser, cancelar a assinatura no ChatGPT.

## Provas
| Prova | Resultado |
|---|---|
| `testes/rodar.sh` (DJ-00 a DJ-13; SQL e núcleo reais; Central do HML reconstruída; ChatGPT simulado com conferência independente da assinatura) | **14/14** |
| Volta | v0.2 idêntico (MD5) e sem gatilho nem funções do v0.3 |
| `testes/mutacoes.sh` (defeitos plantados) | **7/7 pegos** |

## Arquivos
- `sql/despertar_joana_v03.sql` e `sql/despertar_joana_v03_volta.sql`.
- `funcao/nucleo.ts` (v0.3), `funcao/index.ts` (igual ao v0.2) e `funcao/wrapper-implantacao.ts`.
- `testes/`: `rodar.sh`, `despertar_test.ts`, `mutacoes.sh`, saídas.
