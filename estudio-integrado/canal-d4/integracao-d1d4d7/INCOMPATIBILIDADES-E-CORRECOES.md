# Integração D1 × D4 × D7 em laboratório: incompatibilidades e correções (D8, 21/12/2026)

## Versões conferidas (as mais recentes de cada um às 21:05Z)

| Dono | Ramo | Commit | O que entra |
|---|---|---|---|
| D1 | `claude/d1-joana-integral-tst` | `ebefe36` | Joana integral v1.1 (TST): trava, recuperação, devolução ao caminho atual |
| D1 (apoio) | solutions-tests `claude/d1-canal-direto` | `9861c06` | o que a implantação experimental tem a mais (só leitura) |
| D4 | `claude/d4-v54-sessoes-recuperacao` | `c7ad67c` | canal v5.4: recebimento, natureza/definitiva, acompanhamento, recuperação |
| D7 | `claude/d7-joana-rapida-correcao` | `ee266bf` | Joana rápida 1.1.0 + conversa do D5 1.0.1 (continuidade no mesmo protocolo) |
| D8 | este ramo | — | encaixe da SOL, anfitrião da rota, laboratório |

Nada foi implantado, mesclado ou acionado e não houve despesa. Os dados são fictícios e o modelo da Joana integral é simulado (texto fixo `[LAB D8] …`).

## Como o laboratório liga as três entregas

- **Banco:** D4 v5.4 (o `testes/base.sh` do próprio D4), mais a Joana integral do D1 na ordem da implantação: v1, depois o implantado, depois a v1.1. As duas ordens foram conferidas: o D4 v5.4 também reaplica por cima da Joana integral.
- **Função do D1:** o `atender.mjs` da v1.1 roda sem mudança. O `pg_net` foi trocado por `NOTIFY`, com o segredo de teste no Vault.
- **Rota:** a rota do D4 v5.4, atrás do anfitrião do D8.
- **Tela:**
  - a SOL do D7 `ee266bf`, servida do commit sem trocar arquivo nenhum;
  - variante `v54`: os arquivos do D4 que a página carrega vêm do v5.4;
  - variante `encaixe C-7`: o encaixe do D8 deste ramo.
- **Realtime:** um canal de teste com a forma do supabase-js (o mesmo artifício do D7), alimentado pelas linhas reais de `joana_memoria.rascunhos`, com a regra da RLS do D1.

## Cenários (teste/integrado.test.mjs)

| # | Cenário | Resultado |
|---|---|---|
| I-01 | Banco nas duas ordens | aplica sem erro |
| I-02 | Texto, código **como está** | **C-1**: resposta recusada (403), a tela mostra falha |
| I-03 | Texto, com C-1 e C-3 | trechos e definitiva, uma bolha, medição pela seq, caixa do ChatGPT "respondida" |
| I-04 | **Texto, imagem e novo texto** no mesmo protocolo | mesma DEM, imagem com o mesmo SHA-256, cada mensagem com a sua resposta; **C-2**: a Joana integral não vê a imagem |
| I-05 | Duas seguidas, código **como está** | **C-3**: a 2ª fica sem resposta e é marcada "respondida" |
| I-06 | **Simultâneas** (duas seguidas + outra pessoa ao mesmo tempo), com C-3 | no banco, cada uma com a sua resposta; nada vaza entre pessoas; **C-5**: a tela perde a 2ª resposta e mede as duas pela 1ª |
| I-07 | **Perda de conexão** no envio e recuperação | nada se perde nem duplica; **C-7**: sem reenvio automático (corrigido no encaixe do D8) |
| I-08 | Queda do Realtime durante a resposta | a leitura da rota do D7 1.1.0 entrega a definitiva |
| I-09 | Queda da função no meio e recuperação pela agenda | falha na tela, depois uma resposta só e "concluída" |
| I-10 | A mesma mensagem duas vezes na função | a trava do D1 deixa uma só responder |
| I-11 | A integral escrevendo e a caixa do ChatGPT | **C-4**: a caixa entrega a mesma mensagem às duas Joanas |
| I-12 | Função fora do ar | devolvida ao caminho atual; a Joana do ChatGPT responde pela caixa; a tela mostra |

Os testes "COMO ESTÁ" mostram o defeito no código dos donos e passam enquanto ele existir. Se o dono corrigir, o teste falha e avisa que o achado fechou.

## Incompatibilidades e correções

| # | Gravidade | Dono | Incompatibilidade | Correção | Situação |
|---|---|---|---|---|---|
| C-1 | **bloqueia** | D1 (+ D4/Renato: login) | A Joana integral chama `estudio_joana('responder')` sem `login_mcp`. No D4 v5.1+ (CV-2), só o login de papel `joana` responde. Com o D4 v5.x, **toda** resposta da integral é recusada (403) e a tela mostra falha. Hoje no HML funciona porque o banco ainda é o v4. | O núcleo passa `login_mcp` (login técnico de papel `joana`, guardado em `joana_memoria.config`) e `responde_a = seq`. Em `correcoes/C1-…diff`. **Decisão do D4/Renato:** cadastrar esse login técnico. | provada no laboratório (adaptador do executor) |
| C-2 | média | D1 (+ Renato: custo e privacidade) | O `contexto` da integral leva só o texto. Na mensagem com imagem, o modelo responde sem saber que há imagem. | Pôr no contexto os metadados dos anexos e, para imagem, uma URL assinada curta (`input_image`). Em `correcoes/C2-…sql`. | proposta |
| C-3 | **alta** | D1 | "Respondida" é "qualquer resposta depois da mensagem". Com duas mensagens seguidas, a resposta da 1ª faz a 2ª parecer respondida: a função larga a 2ª. | `_respondida` e o 409 do `contexto` passam a valer **por mensagem** (`responde_a`). Em `correcoes/C3-…sql`. | provada |
| C-3b | **alta** | D4 | No recebimento do v5.4, qualquer resposta fecha **todas** as pendentes anteriores a ela, inclusive as que chegaram depois da mensagem respondida. A 2ª mensagem vira "respondida" sem resposta e some também da caixa do ChatGPT. O `responder` dela volta `200 ja_respondida` sem gravar nada. | Resposta com `responde_a` fecha só essa mensagem e as anteriores. Em `correcoes/C3b-…sql`. | provada |
| C-4 | média | D4 | A caixa do ChatGPT (`estudio_recebimento`) entrega a mensagem que a integral está atendendo. Com C-1 e C-3 só uma resposta entra, mas as duas Joanas trabalham. | A caixa pula o que `joana_memoria._integral_cuida()` cobre, até a devolução. Em `correcoes/C4-…sql`. | proposta |
| C-5 | **alta** (tela) | D5 (componente) e D7 (medição) | A conversa do D5 1.0.1 tem **um** acompanhamento e **uma** bolha por protocolo. Com duas mensagens pendentes no mesmo protocolo, a 2ª resposta fica como trecho parado e a definitiva dela não aparece. A medição do D7 liga as duas à 1ª resposta. | Parear mensagem e resposta pelo `acompanhamento.resposta` que a rota do D4 v5.4 já projeta na mensagem, com uma bolha por mensagem. O D4 pode projetar também o `responde_a` na resposta (`_para_tela`). | proposta |
| C-6 | baixa (risco) | D1 | A v1.1 só revoga de public/anon/authenticated e conta com o privilégio padrão do Supabase para o `service_role` na trava e na recuperação. O lote P1 do D3 (privilégios padrão do public) cortaria a função. | `grant execute … to service_role` explícito. Em `correcoes/C6-…sql`. | proposta |
| C-7 | média | **D8** (encaixe) e D7 (página) | Sem rede, a página avisa "o pedido ficou guardado e será reenviado", mas nada reenviava sozinho; a pessoa tinha de tocar Enviar de novo (sem duplicar). | **Aplicada no encaixe do D8:** reenvio automático no evento `online` e a cada 15 s, com a mesma chave; evento `sol-canal-joana:reenvio`; o 2º toque logo depois também não duplica. **Falta o D7:** ao receber o evento, limpar a caixa e mostrar "Registrado…". O D7 precisa trocar o encaixe `3589450` pelo deste commit (o J-00 dele confere o blob). | aplicada (D8); D7 pendente |

## Variantes da página

- **página do D7:** como o D7 entrega, com os arquivos do D4 `9835cf8` que estão no ramo dele.
- **v54:** os arquivos do D4 v5.4.
- **v54 + encaixe C-7.**

Com C-3 aplicada, os resultados não mudaram entre as variantes, exceto no I-07: com o encaixe C-7, o envio volta sozinho.
