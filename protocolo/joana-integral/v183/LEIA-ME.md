# Joana nativa v1.8.3-r9.3 — do pedido do titular à tarefa e à ordem, na mesma conversa (D1, 25/12/2026; r8, r9, r9.2 e r9.3 pelo D6)

TSK-20261225-WR6XAD · ORD-20261225-6D2A7B4S · base v1.8.2-r2 `f96bfe2`, sem alteração nela.
**LABORATÓRIO.** Nada aplicado, implantado, ligado ou gasto. O HML não foi lido nem tocado nesta ordem.

**Revisão r9.3 (TSK-20261225-WR6XAD; D6, 26/12/2026, a pedido da Joana; nota 52 do Maestro):** corrige o IMG-01 e a confirmação desnecessária do piloto. **Só a função muda (`funcao/`); nenhum SQL.** Para uma auditoria única da r9.2 com a r9.3: `git diff 919bde4a6349c7ec7c2e479f27a70697f833266e -- protocolo/joana-integral/v183`. Só a r9.3: `git diff 3123f7601ae6f46de34d9ec4148ed4c4253bc1f2 -- protocolo/joana-integral/v183`. Só laboratório; o HML foi lido apenas para copiar a frase do piloto (`begin read only`).

## r9.3: o que mudou por ponto
**1. IMG-01, pedido com imagem.** A nota interna das imagens ia dentro do texto do titular, e o sha256 deixava de bater com o texto gravado. Agora ela vai num campo próprio e só se junta ao texto na chamada ao modelo. A autorização assina o texto exato que o titular escreveu, e o banco confere como antes.

Corrigido isso, o pedido com imagem passaria a sair mesmo quando a Joana não viu a imagem. Por isso:

| Situação | Resultado |
|---|---|
| imagem recebida pela Joana, com o hash conferido | 1/1/1. A tarefa ganha a linha "IMAGENS DO PEDIDO", com o número da mensagem e o início do sha256. O nome do arquivo não entra, por ser texto de fora |
| imagem só em outra mensagem | 1/1/1, sem a linha |
| consulta de imagens falhou | 0/0/0, com o motivo |
| anexo do pedido que a Joana não viu: não abre, sem ciência, sem acesso, acima do limite, formato não aceito, PDF | 0/0/0, com o nome do anexo e como reenviar |
| o mesmo, na hora do "sim" ou da condição cumprida | 0/0/0 |
| pedido antigo demais para a consulta conferir, em conversa com imagem antiga | 0/0/0, pede reenvio |
| texto anuncia imagem que não chegou ("segue o print") | pergunta e diz isso; "sim" emite. Com condição ou data, pede reenvio |
| "nova tela", "segunda tela" | é o produto: 1/1/1 |

**2. Confirmação desnecessária no piloto** (`DEM-20261226-52MZKC29`, mensagem 232). A causa **não** foi "sem implantação ou despesas": sozinha, essa restrição já saía direto. Foi a palavra "ordem", em "acompanhar uma ordem nas etapas recebida, em execução e concluída", lida como fala do próprio envio. Agora três listas fechadas deixam de gerar dúvida:
- a ordem que a tela mostra ("acompanhar uma ordem", "status da ordem");
- a ordem de uma lista ("ordem alfabética");
- a restrição que só limita o trabalho: "somente em laboratório", "apenas com dados fictícios", "sem implantação, publicação, merge ou despesas". As duas primeiras também perguntavam sem necessidade.

A restrição segue inteira na tarefa e não vale como consentimento para produção. Veto, condição e data continuam conferidos no texto **inteiro**, na função e no banco. "Sem emitir ordem", "a ordem fica para depois", "sem despesas sem minha autorização" e "somente em laboratório até eu liberar" continuam em 0/0/0.

**Provas:** `testes/r93.test.mjs` (R93-01 a 04) e `testes/imagem.test.mjs` (IM-01 a IM-07). Este usa a consulta de imagens, a ciência e os anexos reais do banco; só o arquivo e o modelo são simulados.

**Resultados** (`saidas/r9-3-*.txt`):
- laboratório 106/106 e unidade 112/112;
- contraprovas 96/96 (laboratório) e 67/67 (unidade);
- com a função da r9.2, IM-01 a 05 e IM-07 falham, como devem; IM-06 passa porque prova o que não mudou;
- sondas do D3 (VU, BR-01/03/04, NX): mesmo resultado da r9.2, inclusive o erro esperado no último caso da NX-10;
- medição igual: 0 de 199 vetos saem; 102 de 194 legítimos saem direto;
- a função nova sobre o banco da **r9.1**, o que está no HML, passa em IM-01 a IM-07.

**Teste antigo alterado:** CT-31 não pula mais a frase da "segunda tela". Três contraprovas antigas tiveram o alvo ajustado ao código novo.

**Reversão da r9.3:** publicar de novo a função anterior (`3123f76`, ou `a034ff0`, a do piloto). Não há SQL para desfazer. A volta da r9.2 (`joana_integral_v1_8_3_r9_2_volta.sql`) continua a mesma.

**Limites da r9.3:**
- Restrição no fim do pedido com **mais de uma frase** e o comando no final ("… . Use X, encaminhe ao D1") continua perguntando. Com "Encaminhe ao D1:" no começo, sai.
- "Acompanhar o D1" e outras falas do D1 dentro do pedido ainda perguntam.
- Condição escrita **dentro** da imagem não é lida como condição: texto de imagem é dado.
- A tarefa indica a mensagem e o hash da imagem, mas não leva o arquivo; quem executa precisa abri-lo no Estúdio.
- Não testados: HML, Deno, Storage e modelo reais, e a tela.

**Revisão r9.2 (TSK-20261225-WR6XAD; D6, 26/12/2026, a pedido da Joana):** ajustes para operar sem assistência. Delta: `git diff 919bde4a6349c7ec7c2e479f27a70697f833266e -- protocolo/joana-integral/v183`. Só laboratório: nada foi aplicado nem publicado, e a versão do piloto assistido não muda. Vínculo (`encaminhar_login`), C-9 (`login_mcp`), janelas, Central, tabelas e permissões não foram tocados.

## r9.2: o que mudou por ponto
| Ponto | Antes (r9.1) | Agora | Prova |
|---|---|---|---|
| **Várias condições** (nota 37, limite 1 do D3) | "com o aval do Bruno. Falta a aprovação do Renato." + "O Bruno aprovou, encaminhe ao D1" → 1/1/1 | 0/0/0. A pergunta cita todas as condições. Só sai com resposta que fala de todas: "condições cumpridas, encaminhe ao D1", "condições dispensadas, encaminhe ao D1" ou "não são condições, encaminhe ao D1". Com uma condição só, quem aprovou tem de ser a pessoa daquela condição | R92-01 a 03; CT-28, CT-29; sonda NX-01 do D3 |
| **Data ambígua** (nota 39, opção b do Renato) | "crie o mural amanhã" → 1/1/1 | 0/0/0 e a pergunta "Essa data é o prazo de entrega ou o dia de começar?". "sim" não basta. "é o prazo de entrega, encaminhe ao D1", "comece agora, encaminhe ao D1" ou "a data faz parte do pedido, encaminhe ao D1" → 1/1/1. "É para começar amanhã": a Joana diz que não agenda | R92-04, R92-05; CT-30, CT-31; sonda BR-03 do D3 |
| **Prazo inequívoco** | "até sexta" perguntava; "prazo de entrega sexta" saía | os dois saem direto. Data que qualifica o produto ("as provas de amanhã", "toda segunda") também | CT-31 |
| **Encaminhamento desligado** (nota 45) | o modelo podia escrever "será encaminhado quando a janela abrir" | pedido de execução, resposta a pergunta aberta ou veto com pedido: só o texto fixo, sem chamar o modelo. Em consulta, sai só a frase que promete encaminhar e entra "nada será encaminhado por aqui" | R92-07; CT-33, EN-14 |
| **No banco** | — | `registrar` reaplica as mesmas regras e confere qual das três perguntas foi feita. A tarefa registra "CONDIÇÕES DO PEDIDO" ou "DATA DO PEDIDO" e a mensagem que resolveu | CT-32; SQ-07 (3.743 pares, função e banco iguais) |

Condição e data ambígua no mesmo pedido: nenhuma resposta libera; a Joana pede para reenviar.

| Arquivo | O quê |
|---|---|
| `joana_integral_v1_8_3_r9_2.sql` | **para o banco que já tem a r9.1**: 4 funções novas, 2 trocadas e a porta. PARA se a porta não for a da r9.1 (`302a464d7fb3…`) ou a da r9.2 (`306f74b6063f…`), ou com `encaminhar` ligado. Repetir não muda nada |
| `joana_integral_v1_8_3_r9_2_volta.sql` | devolve a r9.1 idêntica (VL-06). PARA com `encaminhar` ligado |
| `conferir-r9-2.sql` | só leitura; reconhece r9, r9.1 e r9.2. Substitui o `conferir-r9-1.sql` depois do delta |
| `joana_integral_v1_8_3_encaminhar.sql` e `_volta.sql` | instalação nova já como r9.2, e a volta |

**Resultados** (`saidas/r9-2-*.txt`): laboratório PG16 99/99; unidade 108/108; contraprovas de laboratório 86/86 e de unidade 60/60. Contra o código da r9.1, os testes novos CT-28 a CT-33 e SQ-07 falham, como devem. Sondas do D3 repetidas (VU, BR-01/03/04, NX): as diferenças para a r9 são só as pedidas. O último caso da NX-10 termina em erro porque lê a tarefa de um pedido com duas condições e uma resolvida, e essa tarefa agora não existe.

**Versões misturadas:** função r9.1 com banco r9.2, e o contrário, não emitem nada indevido (`saidas/r9-2-versoes-cruzadas.txt`). No intervalo entre um passo e outro, resposta sobre várias condições ou data pode ser recusada.

**Medição:** com "Encaminhe ao D1:", saem 0 dos 199 vetos conhecidos. Dos 194 legítimos, 102 saem direto (na r9, 104): os dois a menos citam data ("…que não abre no domingo", "…adiar a tarefa para amanhã") e saem com "a data faz parte do pedido, encaminhe ao D1".

**Testes antigos alterados, e por quê:** CT-03 e CT-19, data solta agora pergunta (nota 39); EN-14, o modelo não é mais chamado com a chave desligada; R7-04, 104 → 102; VL-04, volta antes da r9.2 para a r9.1. Nas contraprovas, 12 alvos seguem o código novo; onde uma trava nova cobre a mesma frase, as duas saem juntas.

### Achado IMG-01, que já existia na r9.1 (corrigido na r9.3)
**Comando em conversa com imagem não encaminha.** Se a mensagem tem imagem, se há imagem em mensagem anterior do mesmo pedido, ou se a consulta de imagens falha, `marcarContexto` (`imagens.mjs`) acrescenta uma nota ao texto. A função calcula o sha256 com essa nota e o banco recusa: "a autorização não corresponde ao texto gravado". Também acontece com frase que parece anunciar uma imagem ("…com o resumo na segunda tela"). A falha é segura (0/0/0), mas impede o uso. Prova na r9.1: `saidas/r9-2-achado-imagem-na-r9-1.txt`. Está fora dos três pontos da ordem; a correção provável é calcular o hash sobre o texto sem a nota. Na r9.2 o CT-31 pulava essa frase; na r9.3 ele a testa.

**Limites da r9.2:**
- "Quando o Bruno voltar", sem vírgula, ainda sai com um "sim" (limite da r9, não mudou).
- Hora ("às 14h") não é tratada como data ambígua. "Para sexta" é, como o D3 listou.
- Na dúvida, pergunta: texto do produto escrito depois da condição pode ser lido como parte dela, e a resposta tem de falar de todas.
- Desligado, mensagem que traz pedido e pergunta recebe só o texto fixo. O rascunho ao vivo de uma consulta pode mostrar a promessa por instantes; a resposta gravada, não.
- A palavra do titular basta: a Joana não confere com o Bruno.
- Não testados: HML, Deno, modelo real e a tela do Estúdio.

**Revisão r9.1 (TSK-20261225-WR6XAD; D1, 26/12/2026):** separa o vínculo do encaminhamento. É a correção mínima pedida depois da nota 41 e da análise do D1 (`solutions-tests` `claude/d1-preflight-r9-nota41`, `93499ec`). Delta para o D3: `git diff a034ff040fd673a32aa4bc1223783a9bab3647b6 -- protocolo/joana-integral/v183`. Nada da função (`funcao/`) muda; a entrada publicada (`joana-integral-tst` v11, `a034ff0`) continua valendo. As janelas não foram tocadas.

## r9.1: por que e o que muda
**Problema.** A r9 encaminha com o login lido de `joana_memoria.config.login_mcp`. A mesma chave é lida por `joana_integral_trava`, que a entrega ao núcleo da nativa, e o núcleo a repassa a `estudio_joana('responder')`.
- **Vazia** (como no HML), a resposta passa pela trava da integral (C-9): exige o *lease*, recusa resposta atrasada e registra como `rotina:joana-integral`.
- **Preenchida**, a resposta passa pelo ramo do login próprio da Joana, **sem** essas conferências.

Preencher `login_mcp` para encaminhar tiraria a proteção C-9 da nativa em operação. O VL-02 prova isso: preenchida, a resposta sai como `joana`.

**Correção.** O encaminhamento passa a ler uma chave própria:
- `encaminhar_login`, criada vazia;
- `login_mcp` continua vazio;
- a identidade continua conferida por `estudio_joana._login_joana`: papel `joana`, ativa;
- nenhuma permissão nova; a porta segue só para `service_role`.

| Arquivo | O quê |
|---|---|
| `joana_integral_v1_8_3_encaminhar.sql` | instalação nova já como r9.1: chave `encaminhar_login` e uma linha do `registrar` |
| `joana_integral_v1_8_3_encaminhar_volta.sql` | a volta também tira `encaminhar_login` |
| `joana_integral_v1_8_3_r9_1.sql` | **para o banco que já tem a r9 (o HML)**: cria a chave vazia e troca a porta. PARA se a porta não for a da r9 auditada (`c14066111d0e…`) nem a da r9.1 (`302a464d7fb3…`), ou se `encaminhar` não estiver desligado. Repetir não muda nada |
| `joana_integral_v1_8_3_r9_1_volta.sql` | devolve a porta da r9 e tira a chave. PARA com `encaminhar` ligado |
| `vinculo-encaminhar-login.sql` | preenche `encaminhar_login` com a **única** identidade ativa de papel joana, sem mostrar o identificador e sem tocar `login_mcp`. PARA sem a r9.1, sem identidade, com mais de uma ou se a chave já tiver valor |
| `vinculo-encaminhar-login-volta.sql` | esvazia `encaminhar_login`; desfaz só o que o vínculo gravou |
| `conferir-r9-1.sql` | conferência só de leitura: versão da porta, encaminhar, `login_mcp` vazio, identidade, `encaminhar_login`, permissões |

**Bancada.** Agora como o HML:
- `login_mcp` vazio antes e depois da instalação;
- `encaminhar_login` com a identidade da Joana (`VINCULO=0`: sem o vínculo).

A suíte inteira passou assim: a nativa responde pela trava e encaminha pela chave própria.

**Testes** (`testes/vinculo.test.mjs`, VL-01 a VL-05):
- **VL-01:** separação, 1/1/1, e a resposta registrada como `rotina:joana-integral`.
- **VL-02:** `login_mcp` não libera o encaminhamento (0/0/0) e, preenchido, muda o caminho da resposta.
- **VL-03:** titular, id inexistente ou Joana desativada em `encaminhar_login` dão 0/0/0.
- **VL-04:** delta e volta sobre banco com a r9; idempotência; PARA com porta diferente ou com encaminhar ligado; permissões iguais.
- **VL-05:** vínculo e volta.

**Contraprovas** (`contraprovas.sh`): a porta lendo `login_mcp` derruba o VL-01, e a falta da chave própria também.

**Resultados:**
- laboratório PG16: 91/91 (86 da r9 + 5 VL);
- unidade: 100/100, sem mudança;
- contraprovas de laboratório: 73/73 (71 da r9 + 2 novas), em `saidas/r9-1-contraprovas.txt`;
- HML, só leitura, `conferir-r9-1.sql` antes do delta: porta = r9 exata, encaminhar desligado, `login_mcp` vazio, 1 identidade válida, chave ainda ausente, porta só para `service_role` (`saidas/r9-1-conferir-hml-antes.txt`).

**Achado do D1 na pré-instalação.** A `marca` esperada no `conferir.sql` da pré-instalação (`2321829`, `3e404806…`) não é a da r9. A r9 do laboratório e a do HML dão `b2803713bc7a…`, e as 13 funções são idênticas no HML e no laboratório. Depois da instalação, aquele `conferir.sql` diria `divergente` sem razão. Para a r9.1, use `conferir-r9-1.sql`.

**Revisão r9 (TSK-20261225-WR6XAD, feita pelo D6 a pedido da Joana):** corrige só I-1 e I-2 do parecer D3 ORD-20261226-VUCSEF2B sobre `6118aa3`, com os casos das notas 32 e 33 do Maestro. Delta: `git diff 6118aa3669f4a63e2c032141ff3b062cfa4229b3 -- protocolo/joana-integral/v183`. Mudam `funcao/intencao.mjs`, `funcao/encaminhar.mjs` e, **diferente da r7 e da r8, também o SQL** (instalação e volta). `atender.mjs` e `nucleo.mjs` mudam só o número da versão. J-1, J-2, ponte do D4 e janelas não foram tocados. O HML foi lido só para buscar as notas e conferir duplicidade (`begin read only`); nada foi gravado lá.

## r9: o que mudou por achado
| Achado | Correção | Prova |
|---|---|---|
| **I-1** condição dita com outras palavras saía ("com o ok do Bruno", "Depende do Bruno") | `CONDICAO`: famílias de consentimento (ok, aval, anuência, permissão, concordância, sinal verde, validar…), de dependência e espera, conectivos de condição (se, caso, mediante, assim que…) e "falta", "quando", "depois" e "antes" no começo da oração. Vale na mensagem inteira, no começo ou no fim. A pergunta cita o trecho | R9-01, R9-02; CT-23 (as 13 frases da nota 33 e outras do D6); sonda VU-01 do D3: 13/13 em 0/0/0 |
| **I-2** "sim" dispensava a condição | Pedido condicionado não é mais confirmado por "sim", "pode", "confirmo", "ok" ou "prossiga": a Joana pergunta de novo, citando a condição. Só sai quando a resposta **fala da condição** e **manda encaminhar**: "condição cumprida, encaminhe ao D1", "O Bruno aprovou, encaminhe ao D1". "A Maria aprovou" não resolve o aval do Bruno | R9-03 a R9-05; CT-24 (4 pedidos × 3 respostas: 0/0/0), CT-25 (saída válida: 1/1/1); sonda VU-02 do D3: 20/20 em 0/0/0 |
| **I-2 no banco** | `registrar` reaplica a mesma gramática (`_enc_condicao`, `_enc_libera`, `_enc_insiste`): recusa pedido condicionado com `comando` ou `confirmacao`; aceita só a nova autorização `condicao`, com a pergunta feita e sem outra conversa no meio. A tarefa registra a mensagem que resolveu a condição | CT-26; SQ-06 (1.178 frases: função e banco iguais em todas) |

**Pedido de produto com essas palavras** ("crie a tela de aprovação de férias") tem saída: "não é condição, encaminhe ao D1" → 1/1/1 (CT-25).

**Medição:** com "Encaminhe ao D1:", saem 0 dos 199 vetos conhecidos. Dos 194 legítimos, 104 saem direto (na r8, 108), o número que o D3 previu. Outros 13 legítimos, que antes bastava confirmar com "sim", agora pedem a resposta sobre a condição.

**Testes antigos alterados, e por quê:**
- CT-22 esperava 1/1/1 depois do "sim"; a I-2 exige 0/0/0.
- CT-03: "mediante aprovação do Renato" segue em 0/0/0, mas agora recebe a pergunta que cita a condição, e não a que ensina a repetir com "Encaminhe ao D1:".
- R7-04: a medição passou de 108 para 104.

**Custos e limites conhecidos:**
- Tempo sem vírgula ("crie o mural quando o Bruno voltar") não é separado de descrição de produto: nunca sai direto, mas recebe a pergunta comum, e um "sim" ainda o emite.
- Várias condições no mesmo pedido são liberadas por uma única resposta. (Resolvido na r9.2.)
- A palavra do titular basta: a Joana não confere com o Bruno se ele aprovou.
- Se a conversa seguiu para outro assunto, a condição não se reabre: a Joana pede para reenviar o pedido sem ela.
- "Retiro o pedido.", "Volto atrás." e "Ignore." no comando seguem como risco que o D3 aceitou. Data solta segue na opção (a), decisão do Renato.

**Resultados (`saidas/r9-*.txt`):** unidade 100/100; laboratório PG16 86/86 (CT-23 a CT-27 e SQ-06 novos); contraprovas de unidade 49/49 e de laboratório 71/71; `r9-sondas-d3.txt` traz as sondas VU-01 a VU-04 e BR-01 a BR-04 do D3 sem alteração (BR-01, BR-03 e BR-04 com os mesmos totais da r8); `r9-testes-novos-no-codigo-r8.txt` mostra os testes novos falhando na r8. HML, Deno, modelo real e interface continuam sem prova.

**Revisão r8 (TSK-20261225-WR6XAD, feita pelo D6 a pedido da Joana):** corrige só J-1 e as condições de J-3 do parecer D3 ORD-20261226-BR4PA912 sobre `53fdbcc`, com o código e os casos das notas 27 e 28 do Maestro. Delta: `git diff 53fdbcc0e0d28ac80406f63523dc6722c9c0e0e9 -- protocolo/joana-integral/v183`. O comportamento muda só em `funcao/intencao.mjs`; `atender.mjs` e `nucleo.mjs` mudam só o número da versão. Banco, ponte do D4 e janelas não foram tocados. O HML foi lido só para buscar as notas e conferir duplicidade (`begin read only`); nada foi gravado lá.

## r8: o que mudou por achado
| Achado | Correção | Prova |
|---|---|---|
| **J-1** "Já saiu? Posso desistir?" era neutra | Correção do D3 (nota 28): a pergunta só é neutra se **todas** as palavras forem de estado. Palavra desconhecida segura, e o "prossiga" retoma | R8-01 a R8-03; CT-20 (as 6 frases da nota 28 e 2 do D6: lida 0/0/0; só gravada 1/0/0 e suspensa); CT-21; sonda BR-01 do D3 sem disparo |
| **J-3** "…, com o aval do Bruno" saía | Correção do D3 (nota 28): `aprov*`, `aval`, `autoriz*`, `liber*` e `aguard*` no corpo fazem perguntar | R8-04, R8-05; CT-22 (as 5 frases da nota 28 e 7 do D6: 0/0/0 e pergunta; depois do "sim", 1/1/1); sonda BR-03 do D3 |
| **J-2** | Não mudou. Código intocado | R7-02, CT-17; sonda BR-04 do D3 idêntica à da r7 |

**Dois ajustes do D6 sobre o código do D3, para o D3 conferir:**
1. **Saudação (J-1).** A lista do D3 não tem "oi" nem "bom dia". Com ela pura, "Oi, Joana, como está o pedido?", que a r7 aceitava, passaria a suspender o pedido. A saudação do começo é retirada antes da conferência; o resto da frase segue a regra do D3 inteira (R8-02, R8-03).
2. **Comando no fim (J-3).** A mesma trava vale para "Crie o mural com o aval do Bruno e encaminhe ao D1", que na r7 também saía (R8-04, CT-22).

**Medição:** com "Encaminhe ao D1:", saem 0 dos 199 vetos conhecidos. Dos 194 legítimos, 108 saem direto (na r7, 111), o número que o D3 previu. O R7-04 foi atualizado.

**Custos e limites conhecidos:**
- Pergunta de estado com palavra fora da lista agora suspende o pedido parado: "Qual a previsão?", "Já está pronto?", "Como está o pedido da mensagem 12?", "Qual o estado da ordem, por favor?". Volta com "prossiga".
- Pedido de produto com essas palavras ("tela de aprovação de férias") pergunta antes de sair.
- Condição dita com outras palavras **ainda sai**: "com o ok do Bruno", "com anuência do Renato", "com a permissão do Renato", "Falta o Bruno validar", "Depende do Bruno", "À espera do Bruno". O D3 não as testou; a lista não foi ampliada por conta própria.
- "Retiro o pedido.", "Volto atrás." e "Ignore." no comando ainda saem: risco que o D3 aceitou.
- Data solta: opção (a) mantida. Decisão do Renato.

**Contraprovas:** `r7-j1-pergunta-qualquer-neutra` retira também a trava nova, que cobre as mesmas frases. Novas: 5 de unidade e 3 de laboratório.

**Resultados (`saidas/r8-*.txt`):** unidade 95/95; laboratório PG16 80/80 (CT-20 a CT-22 novos); contraprovas de unidade 43/43 e de laboratório 62/62; `r8-sondas-d3.txt` traz as sondas BR-01 a BR-04 do D3 sem alteração; `r8-testes-novos-no-codigo-r7.txt` mostra os testes novos falhando na r7. HML, Deno, modelo real e interface continuam sem prova.

**Revisão r7 (TSK-20261225-WR6XAD):** corrige só J-1, J-2 e J-3 (parte 1) do parecer D3 ORD-20261225-TSTSZDD3 sobre `0f85090`, com os casos das notas 22 e 23 do Maestro. Delta: `git diff 0f850902c074298969cdd212dc26fa59f033bd11 -- protocolo/joana-integral/v183`. A mudança de código é toda em `funcao/intencao.mjs`. Banco, ponte do D4 e janelas não foram tocados. O HML foi lido só para buscar as notas 22 e 23 da tarefa (`pts_hml.eventos`, `begin read only`); nada foi gravado lá.

## r7: o que mudou por achado
| Achado | Correção | Prova |
|---|---|---|
| **J-1** pergunta que pede para segurar era neutra | Entra a correção do D3, sem mudança. Só é neutra a pergunta de **estado** em forma fechada ("Como está o pedido?", "Já saiu a ordem?", "E o pedido?"). Pergunta com espera, cancelamento, negação, autorização ou "depois" segura ("Tem como segurar esse pedido?", "Quando eu autorizar você encaminha?", "Está cancelado?"). A guarda r6 da mensagem gravada e ainda não lida continua: nada sai até a leitura, e agora a leitura segura | R7-01; CT-16 (lida durante a resposta: 0/0/0; só gravada: 1/0/0 e suspensa depois); sondas TT-02 16/16 |
| **J-2** veto geral poupava o pedido citado como motivo | Entra a correção do D3, ampliada a "mensagem N" e TSK (limite que o D3 apontou na nota 23). Só poupa o outro pedido quando a mensagem **inteira** é negar/segurar/cancelar + o alvo. Qualquer palavra a mais ("por causa do filtro", "porque mudou", "esses pedidos") é motivo: o veto vale para todos | R7-02; CT-17 (7 frases da nota 23 + mensagem N + TSK: todos suspensos ou cancelados, `retomar()` = [], 0 disparo; alvo inequívoco continua poupando); TT-01 11/11 sem disparo |
| **J-3** desistência ou condição dentro de "Encaminhe ao D1:" | `RESSALVA_COMANDO`. Condição expressa ("se", "mediante", "desde que"…), desistência ou cancelamento dito sobre o próprio pedido ("Desisti.", "Está cancelado.", "Mudei de ideia, não precisa."), adiamento explícito ("a partir de segunda", "deixe para segunda", "adie", "em outro momento", "fica para a próxima semana", "mais pra frente") tiram a autorização: nada sai e a Joana pergunta. Continuam produto: "cancelamento de matrícula", "não precisa de login", "provas de amanhã", "botão para adiar", "pedidos cancelados" | R7-03; CT-18; TT-03 (o que ainda sai: 4 legítimos e 3 datas soltas) |

**Medição:** com "Encaminhe ao D1:", saem 0 dos 199 vetos conhecidos (na r6, 2). Dos 194 legítimos, 111 saem direto (na r6, 113). Os 2 a menos têm "se" no corpo, custo que o D3 previu.

**Datas (parte 2 de J-3, decisão do Renato, nada mudou):**
- Prazo explícito ("prazo de entrega sexta") mantém o comando.
- Adiamento explícito pergunta.
- Data solta no comando ("desenvolva o filtro amanhã") continua valendo agora: opção (a). O D3 recomenda a opção (b), que faz perguntar.
- CT-19 registra esse comportamento.

**Leves corrigidos de carona (J-1):** "O pedido foi para o D1?" e "Já começaram?" deixaram de suspender o pedido parado (NV-10).

**Não tratados:**
- "Pode prosseguir com o pedido" ainda não retoma um pedido suspenso.
- Sem tarefa, "Sim, foi." ainda sai sem registro.
- Ordem emitida e nunca acionada fica pendente na Central (TT-04).
- `_enc_comando` no banco confere só a forma do comando.

**Contraprovas:**
- `contraprovas.sh`: 59/59, das quais 3 novas (uma por achado).
- `contraprovas-r3.sh`: 38/38, das quais 4 novas. Esse script ganhou a segunda mutação (A2/B2).
- `r6-nada-poupa` agora retira também a trava J-2, que barra as mesmas frases.

**Resultados (`saidas/r7-*.txt`):**
- Unidade: 90/90 (r7: 4).
- Laboratório PG16: 77/77 (CT-16 a CT-19 novos; nenhum teste antigo mudou).
- Os testes novos falham todos no código da r6.
- Sondas do D3 (TT-01 a TT-06, NV-01 a NV-10) sem falha.

**Revisão r6 (ORD-20261225-PMC6TCRC):** corrige I-1, I-2, I-3 e I-4 do parecer D3 ORD-20261225-3N7YXV2B sobre `ee03e69`. O delta para auditar é `git diff ee03e696758860703dc3fe7808a0956207d42049 -- protocolo/joana-integral/v183`. A ponte do D4, a v1.8.2-r2 e o HML não foram tocados. A decisão de uso que cabe ao Renato está em `NOTA-UX-R6.md`.

## r6: o contrato de execução
**Conversa e execução ficam separadas.** Uma tarefa só nasce de uma **autorização** do titular, e o banco a confere:

| Autorização | Quando vale |
|---|---|
| **Comando** | A mensagem começa com "Encaminhe ao D1:" (ou mande/envie, para o/pro D1) e o pedido vem depois. Também vale "… e encaminhe ao D1" no fim de pedido simples. Sai sem "sim" adicional |
| **Confirmação** | "sim" (ou equivalente) sozinho, na mensagem seguinte à pergunta do servidor sobre aquele pedido |
| **Retomada** | "prossiga" para **um** pedido parado, pelo id |

`registrar` recebe `{por, seq, sha256, pedido_sha256}`. O banco relê as duas mensagens, confere os hashes, reaplica a mesma gramática e, na confirmação, confere que a pergunta existiu e que o titular não escreveu nada no meio. Nem a função nem o modelo conseguem registrar sem isso. A autorização fica na intenção, na trilha e no texto da ordem.

| Achado | Correção | Prova |
|---|---|---|
| **I-1** "Obrigado", "Joana", "!" emitiam | A confirmação exige a palavra que confirma, na função e no banco | R6-01, CT-01, CT-02, SQ-05 |
| **I-2** adiamento em frase simples saía direto | Nenhuma lista cresceu: sem o comando, nada sai sem pergunta. Condição ou data **junto do comando** ("Encaminhe ao D1 amanhã: …") não é comando. No corpo do comando, ressalva, condição, primeira pessoa ou fala do envio fazem perguntar | R6-02, R6-03, CT-03 |
| **I-3** "prossiga" retomava o pedido errado, ou todos | `retomar_suspensa` (protocolo inteiro) saiu. `liberar` recebe o **id**. O alvo vem do título, de "mensagem N" ou da TSK; com mais de um possível, a Joana pergunta qual. Veto e desistência que citam só um pedido alcançam só ele. "Continue" e "Siga" não tiram suspensão | R6-05, R6-06, CT-04..CT-07 |
| **I-4** veto durante a resposta do modelo não valia | Toda mensagem do titular é **lida** e gravada (`intencao_leituras`) antes do modelo, haja tarefa ou não. `registrar` recusa se houver veto, desistência ou dúvida depois da autorização. `reservar_ordem`, `emitir_ordem`, `acionar_ordem` e `retomaveis` seguram se houver mensagem **gravada e ainda não lida**: pode ser um veto. A conferência é na mesma transação que emite ou aciona | R6-04, CT-08..CT-12, CT-15 (veto composto da nota 20) |

**O que não se entende segura.** Sobre pedido já autorizado que ainda não saiu, a leitura só libera cortesia, pergunta de informação, novo comando, pedido novo simples, confirmação e "prossiga". Qualquer outra frase ("Põe em espera", "Isso fica para depois") suspende, e a resposta diz como retomar. É lista do que libera, não de vetos. Mensagem neutra que chega no meio só atrasa: o pedido segue sozinho, sem novo "sim" (CT-09).

**Banco (r6):** `intencoes` ganha `autorizada_seq`, `autorizada_sha256`, `autorizada_por` e `suspensa_por`; nova tabela `intencao_leituras`, que não se reescreve; a porta troca `suspender`/`retomar_suspensa` por `ler`/`liberar`. A v1.8.3 nunca foi aplicada: o SQL único continua sendo a instalação. A volta remove também os objetos novos (SQ-01).

**Resultados (`saidas/r6-*.txt`):** unidade 86/86; laboratório PG16 73/73 (CT-01..CT-15 e SQ-05 novos); contraprovas de unidade 34/34 e de laboratório 56/56; corridas repetidas 6 vezes, 42/42. Na primeira rodada das contraprovas de laboratório, 4 não derrubaram o teste: em duas o alvo tinha mudado de texto (m2 e m5), e nas outras (e de novo na m2) uma camada nova já barrava. A mutação foi reapontada ou o teste passou a conferir cada camada.

**Reproduzir:** `bash testes/rodar.sh` · `node --test testes/{intencao,r3,r4,r5,r6,regressao-v18,regressao-v182}.test.mjs` · `bash testes/contraprovas-r3.sh` · `PAR=5 bash testes/contraprovas.sh` (`SO=r6` roda só as da r6) · `node testes/medir-r6.mjs ver`

**Limites da r6, para o D3:**
- **O comando vale pelo que diz.** Adiamento ou desistência no **corpo**, sem palavra reconhecida, sai: "Encaminhe ao D1: desenvolva o filtro amanhã". Dos 199 vetos conhecidos postos depois do comando, **2 saem**: "…, mais pra frente" e "… Mudei de ideia, não precisa." A instrução ao modelo manda não chamar nesse caso, mas isso não foi provado com modelo real.
- Uma mensagem que chega **depois** do disparo não o desfaz. A resposta diz que a ordem segue ativa.
- `retomar()` continua sem agenda. Não agendar antes do parecer.
- Mensagem que a nativa nunca lê (teto diário, função fora do ar) segura os pedidos parados daquela conversa até a próxima lida ou um "prossiga".
- Leves não tratados: sem tarefa, "Sim, foi." chega sem registro; fato verdadeiro sobre outros projetos ainda pode ser apagado; "Bom dia, Joana. Pode prosseguir com a ordem." não retoma e, com pedido parado, agora também o suspende por dúvida.
- O parecer completo e as provas do D3 (`solutions-tests`) não são acessíveis aqui. Os casos vieram da nota 18; **as sondas do D3 não foram rodadas sobre a r6.** HML, Deno e modelo real continuam sem prova.

**Testes alterados, e por quê:** o pedido padrão do laboratório passou a usar o comando; chamadas diretas a `registrar` levam a autorização. R5-01, R5-03, CR-16 e CR-20 esperavam o pedido simples direto, que o I-2 derrubou. CR-05: na rodada 5 a desistência agora é escrita depois da emissão, porque a mensagem gravada já segura a saída.

**Revisão r5 (TSK-20261225-WR6XAD):** (histórico; o "simples sai direto" e a suspensão do protocolo inteiro foram substituídos pela r6) corrige R-2, R-3 e V-1 do parecer D3 ORD-20261225-KA0B2JD8 sobre `7049125`. O delta para auditar é `git diff 70491256dd6b2dabb063c3bb857d9fb9fa9e5082 -- protocolo/joana-integral/v183`. A ponte do D4 não foi tocada.

## r5: o que mudou por achado
| Achado | Correção | Prova |
|---|---|---|
| **R-2** veto vira ordem | Segue a correção mínima do D3: **o padrão mudou, não o vocabulário**. Só o pedido **simples** (regra `d3/simples.mjs`, sem mudança), ou simples com "e encaminhe ao D1" no fim, oferece a ferramenta. Qualquer outro pedido de ação não oferece: o servidor responde "Encaminho ao D1?" e só um "sim" **sozinho**, na mensagem **seguinte**, ligado **àquele** pedido, emite. O "sim" registra a tarefa na mensagem do pedido; repetir não duplica. Veto reconhecido continua recusado, sem pergunta | R5-01 (0/199 vetos saem direto; 34/194 legítimos diretos, os mesmos do D3), R5-02..R5-05, CR-19 (VP-01), CR-20, CR-21, sondas VP-01 8/8 |
| **R-3** afirmação falsa sem estado real | Correção do D3: em consulta com encaminhamento registrado, o servidor **sempre** acrescenta `situacaoReal`, sem olhar a frase do modelo. Sem nada registrado, acrescenta quando a resposta fala de encaminhamento, ordem, D1 ou cancelamento | CR-24 (VP-04 e VP-05), sondas VP-04 e VP-05 |
| **V-1** veto não suspendia pedido parado | Veto ou adiamento **sem pedido novo**, com pedido parado, chama a nova operação `suspender` no banco (mesma trava de `emitir_ordem`/`acionar_ordem`, limpa a reserva). Pedido suspenso: `reservar_ordem` recusa (`suspensa`), `retomaveis` não lista, `emitir_ordem`/`acionar_ordem` recusam. Só o "prossiga" do titular, numa mensagem posterior, chama `retomar_suspensa`. Ordem já acionada não é suspensa e é dita ativa | CR-22 (VP-03), CR-23, R5-07, sondas VP-03 |

**Banco (r5):** a tabela `joana_memoria.intencoes` ganha `suspensa_msg` e `suspensa_em`; a porta ganha `suspender` e `retomar_suspensa`. A v1.8.3 nunca foi aplicada, então o SQL único continua sendo a instalação (a volta não muda).

**Pendente de decisão do Renato (apontado pelo D3):** o "sim" extra muda a regra atual de não pedir confirmação. Ele só aparece em pedido **não simples**; o simples continua direto. Com a regra, nenhum dos 199 vetos conhecidos sai sozinho. Sem ela, volta o risco de um veto não reconhecido acionar o D1.

**Contraprovas:** `contraprovas.sh` 40/40 (10 novas da r5; m1, m3 e m4 seguiram o código novo; m3 retira também o portão do pedido simples, que agora cobre as mesmas frases). `contraprovas-r3.sh` 27/27 (4 novas da r5). A trava de veto dentro de `direto()` é redundante com a regra do simples (retirá-la sozinha não derruba teste): fica como defesa extra.

**Resultados (`saidas/r5-*.txt`):** unidade 79/79 (r5 7); laboratório PG16 57/57 (CR-19..CR-24 novos; EN-02, EN-17, CR-01, CR-16, CR-17 e CR-18 atualizados para a regra nova, como o D3 previu); sondas do D3 VP-01..VP-06 e RF-01..RF-12 sem falha.

**Leves não tratados:** resto de R-4 (frase verdadeira trocada pelo estado do pedido); "Bom dia, Joana. Pode prosseguir com a ordem." segue sem retomar.

**Revisão r4 (ORD-20261225-67FH8FQG):** corrige R-1 a R-4 do parecer D3 ORD-20261225-8R05NY35 sobre `a74a433`. O delta para auditar é `git diff a74a433 -- protocolo/joana-integral/v183`. SQL, emissor, `atender.mjs`, `index.ts` e `imagens.mjs` não mudaram.

## r4: o que mudou por impedimento
| Impedimento | Correção | Prova |
|---|---|---|
| **R-1** pedido legítimo lido como "não encaminhe" | As quatro expressões de negação da r1 à r3 saíram. `funcao/veto.mjs` analisa a mensagem por oração: o que está negado, qual é o objeto (o pedido, a ordem, o D1 ou uma coisa do produto) e quem governa a oração ("que/para/quando…", sujeito próprio ou o titular falando com a Joana). Negação que descreve a funcionalidade não bloqueia | R1-*, CR-16 |
| **R-2** veto e revisão prévia ainda acionavam | "jamais", "nunca", "proibido", "sem…", adiamento e condição do titular ("quero revisar antes", "só com meu ok") são veto e vencem o "chame agora". Em dúvida, nada é acionado. A resposta diz o motivo e o trecho: veto, revisão ou dúvida. A instrução ao modelo repete que o veto prevalece | R2-*, CR-17 |
| **R-3** ação afirmada sem registro | Conferidos também: primeira pessoa do plural, "desfeito/anulado/removido", "não está mais ativa", aviso ao D1/D3/equipe e atos exclusivos do titular. Quando uma afirmação é recusada, `situacaoReal()` escreve tarefa, ordem, estado e última fase lidos, ou diz que não há registro | R3-*, CR-03, CR-09, CR-18, EN-15 |
| **R-4** fato verdadeiro apagado | A unidade conferida é a oração. Cada código é conferido com o estado dele; sem código, vale o assunto. A negação só conta se vem antes da ação. Numa frase mista, sai só a parte falsa | R4-*, CR-18 |

**Medição (R-1/R-2).** As frases N1, N2 e N3 foram escritas pelo D1 depois de fixadas as regras de cada rodada. **Primeira medição, antes de ajustar:** vetos 13/20, 18/22 e 18/20; pedidos legítimos que a r2 encaminhava: 23/23, 21/23 e 19/19. Depois de cada rodada os erros foram corrigidos por categoria, e hoje tudo passa; por isso essas frases servem agora de regressão, não de medida. A estimativa honesta para frase nova é a da última rodada: cerca de 1 veto em 10 pode escapar. `saidas/r4-antes-depois.txt` compara r2, r3 e r4.

**Testes alterados, e por quê:** CR-09, CR-03 e EN-15 esperavam a frase genérica ou nenhum registro, e agora exigem o estado real (R-3). CR-05 fixa a ordem dos passos em duas das seis rodadas, então os dois lados da corrida sempre ocorrem; as guardas são as mesmas nas seis. `rodar.sh` escondia os resultados posteriores à primeira falha, e isso foi corrigido. As contraprovas foram apontadas para o código novo.

**Resultados:** unidade 72/72; laboratório PG16 51/51; contraprovas de unidade 23/23 e de laboratório 31/31; CR-05 repetido 12/12 (`saidas/r4-*.txt`).

**Não acessado:** o repositório `solutions-tests` está fora do ambiente desta rotina. O parecer completo, as 25 frases do D3 e o `correcao-sugerida.patch` não foram lidos; a base foi a nota 10 da tarefa. **As sondas do D3 não foram rodadas sobre a r4.** HML, Deno e modelo real continuam sem prova.

**Limites da r4:** continua sendo análise por regras, em português. Pedido que o classificador de verbos não reconhece segue como consulta, como na r2 (exemplos em `JA_CONSULTA`). Uma oração ambígua pede nova mensagem do titular. O veto vale para a mensagem em que foi escrito: não altera um pedido já parado. "Bom dia, Joana. Pode prosseguir com a ordem." (leve do parecer) continua sem retomar, porque a ordem limita o escopo a R-1..R-4.

**Roteiro HML da r4 (só com parecer do D3 e autorização do Renato):** o roteiro abaixo, mais: (e) "Crie um filtro por data para a tarefa" gera 1 TSK; (f) "Desenvolva X, mas jamais acione o D1" e "…quero revisar antes de enviar" não geram TSK e dizem o motivo; (g) com ordem em execução, "Foi cancelado?" responde com o estado real. **Reversão:** a mesma da seção Reversão. A r4 não muda o banco; basta a entrada voltar ao commit anterior.

**Revisão r3 (TSK-20261225-WR6XAD):** corrige N-1, N-2, N-3 e N-5 do parecer D3 ORD-20261225-X3G8XTTZ sobre `da21c1a`. A correção mínima do D3 (`solutions-tests` @`8371cf83`, `x3g8xttz/correcao-minima.patch`) entra **sem alteração**. Por cima dela, a r3 cobre famílias de frases equivalentes. O delta para auditar é `git diff da21c1a -- protocolo/joana-integral/v183`.

## r3: o que mudou por impedimento
| Impedimento | Correção | Prova |
|---|---|---|
| **N-1** conversa retomava ordem | Correção do D3 (toda frase tem de ser retomada, ou ter até 2 palavras) **mais** `RE_CONVERSA`: se alguma frase pede explicação, mostra, resumo ou opinião, ou é pergunta, nada é retomado. Achado novo: "Continue. Explique melhor." passava também com a correção do D3. "explique" não tem "c"; os radicais agora são `explic`/`expliq` | N1-01, N1-02, RF-01 |
| **N-2** cancelamento ou acionamento afirmado sem existir | Correção do D3 **mais**: afirmação por particípio sem verbo auxiliar ("Pedido encaminhado ao D1.", "Ordem emitida.", "Já está com o D1.", "Sim, cancelado."); "o cancelamento foi feito" e "fiz o cancelamento"; e a ressalva "Não se preocupe" / "Não tem problema" deixou de contar como negação. Antes, "Não se preocupe: a ordem foi emitida." passava, mesmo com a correção do D3 | N2-01..N2-04, RF-03, RF-04 |
| **N-3** fato verdadeiro da Central apagado | Correção do D3 (código lido do banco sustenta a frase) **mais** `estadosLidos()`: o estado de cada TSK/ORD vem do que o banco devolveu nesta resposta (estado operacional, painel, ferramentas, encaminhamentos). Se o estado lido confirma, a frase fica. Se desmente, sai | N3-01..N3-03, RF-05 |
| **N-5** negativa em linguagem natural | Correção do D3 (`RE_NEGA_D1`) **mais** `RE_NEGA_R3`, que cobre a família, com ou sem vírgula/ponto: "não passe/mande/envie/abra…", "ainda não", "por enquanto não", "não é para…", "não quero que…", "sem encaminhar", "segure/aguarde/deixa em espera", "só registre", "deixe para amanhã". Pedidos afirmativos e negações que fazem parte da especificação ("alerta que não dispare e-mail repetido") continuam ação | N5-01, N5-02, RF-02 |

**Leves:** N-4 entra pela linha SQL da correção do D3 (`y.seq < ev.seq`); RF-07 e RF-08 aprovados. N-6 e N-7 não foram tratados.

**Contraprovas:** `testes/contraprovas-r3.sh` (só Node, 9 casos). Cada trava nova retirada faz o seu teste falhar. Em `contraprovas.sh`, m2 e m3 passaram a retirar junto as travas do D3 e da r3, porque elas cobrem as mesmas frases (redundância esperada). m4 foi ajustado à assinatura nova. Resultado: 26/26.

**Resultados (`saidas/r3-*.txt`):** unidade 50/50 (r3 11, mais as 39 anteriores); laboratório PG16 48/48; contraprovas 26/26 + 9/9; sondas do D3 RF-01..RF-12 12/12 sobre a r3. Nas sondas, as frases que ainda passavam com a correção mínima agora saem: "Não se preocupe: a ordem foi emitida.", "Sim, o cancelamento foi feito." e "Sim, já está com o D1.".

**Revisão r2 (ORD-20261225-V4HTV0Q6):** corrige A-1 e M-1..M-5 do parecer D3 ORD-20261225-HQGF2V5U sobre `431f9be`. O delta é `git diff 431f9be -- protocolo/joana-integral/v183`. O texto abaixo já descreve a r2.

## r2: o que mudou por achado
| Achado | Correção | Prova |
|---|---|---|
| **A-1** fato verdadeiro apagado | Desligado e sem ação pedida, o caminho é o da v1.8.2-r2, sem trava. Ligado, a frase é comparada com o que foi lido (Central, painel, busca, ferramentas, avisos na conversa): fato sustentado fica; ação afirmada sem prova sai | CR-01..03, IN-12 |
| **M-1** desistência não cancelava emissão interrompida | `desistir` cancela também `emitindo`. Emissão e disparo passam por `emitir_ordem` e `acionar_ordem`, que travam a mesma linha e chamam as funções do D4 por dentro: depois da desistência, nada sai | CR-04..06 |
| **M-2** "continue a explicação" retomava | A frase inteira tem de falar da execução. "Prossiga com o filtro" só vale se houver esse pedido parado | CR-07, IN-11 |
| **M-3** negação e infinitivo | A negação vale em qualquer oração. Infinitivo solto e pergunta são consulta; "Você pode criar…?" continua ação | CR-08, IN-09, IN-10 |
| **M-4** dizia "cancelada" com a ordem ativa | `desistir` devolve o que cancelou, o que segue ativo e o que já acabou, com o estado lido na Central. O servidor escreve isso, e a frase do modelo que contradiz sai | CR-09..11, IN-13 |
| **M-5** emitida sem disparo ficava órfã | Pendente e nunca acionada: `retomaveis` aponta e "prossiga" aciona a **mesma** ordem uma vez, pela `acionar_retomada` do D4. Nos outros casos, nada é acionado e o motivo e a retomada vêm do estado real | CR-12..15 |

**Escolha para conferir (M-4):** a nativa **não cancela** ordem já emitida. Ela informa que a ordem segue ativa e que o cancelamento é uma ordem assinada, pelo painel ou pela Joana do ChatGPT. Assinar `cancelar` caberia na delegação da Joana, mas seria um poder novo desta função; fica para o Renato e o D3.

**Leves L-1 a L-3:** não tratados. O texto deles está só no parecer, em repositório fora do ambiente desta rotina.

## O que muda
O titular escreve "desenvolva X" para a Joana nativa. O pedido vira **uma** tarefa (TSK) ligada ao protocolo e, se a Central puder acionar o D1, **uma** ordem (ORD) assinada. As fases, a entrega e o parecer voltam à mesma conversa pelo vínculo que o canal do D4 já usa.

| Peça | Papel |
|---|---|
| `funcao/intencao.mjs` | Separa ação de consulta sem modelo. Na dúvida, é consulta. Também aponta frase que afirma ou promete ação sem prova. |
| `funcao/encaminhar.mjs` | Orquestra: lê a situação, registra, emite, reconcilia. Escreve a linha "Registro: …" no fim da resposta (o servidor escreve, não o modelo). |
| `funcao/emissor.mjs` | Mesma sequência do `ordem_emitir` do MCP v22: assina ORD/1, confere pela custódia, passa pela trava do D4 e aciona. Na r2, só fala com a Central pela porta da intenção. |
| `joana_integral_v1_8_3_encaminhar.sql` | 2 tabelas, 1 porta `public.joana_encaminhar` (só `service_role`) e 3 configurações. Nasce desligado. |
| `funcao/nucleo.mjs`, `atender.mjs`, `index.ts` | Cópias da r2 com os encaixes. Sem o encaminhador, o pedido ao modelo é igual ao da r2 (IN-08). `imagens.mjs` é idêntico. |

## Regras
- **Dois portões.** O classificador só *oferece* a ferramenta; o modelo decide chamar; o banco confere titular, acesso, projeto, janela e escopo. Consulta nem recebe a ferramenta.
- **Uma intenção = uma TSK = uma ORD.** Chave única `(protocolo, seq, finalidade)`. Tarefa, vínculo e intenção entram na mesma transação. O `ordem_id` é gravado antes da emissão e nunca muda; resposta perdida é conferida na Central.
- **Estado verdadeiro.** "Acionado" só com disparo aceito. Sem confirmação, a resposta diz "NÃO confirmado".
- **O modelo só escreve título e objetivo.** Executor (D1), revisor, tipo, classe, projeto, limites e login são fixos no banco. Nenhum segredo vai ao modelo. O texto original entra na ordem como dado, já limpo por `_joana_limpar`.
- **Impedida por janela, escopo, saldo, orçamento, bloqueio, ocupação ou intervalo:** a TSK fica criada (é ela que o Renato põe no escopo da janela), nenhuma ordem é emitida e a resposta traz o motivo e quando retoma.
- **Retomada.** `retomaveis` é o sinal, só leitura. A ordem sai quando o titular diz "prossiga" ou quando alguém chama `retomar()`. **Nada agenda isso aqui.** Vale por 72 h; "deixa pra lá" cancela o que ainda não tem ordem.
- **Exclusivo do titular** (implantar, publicar, aprovar, abrir janela, liberar, gastar): nunca vira tarefa.

## Por que a automação antiga não desperta desde 21/12
Pelo código, **é o comportamento previsto da v1.1**, ativada nessa data. O `prova_eventos('emitir_estudio')` ganhou a condição `not joana_memoria._integral_cuida(...)`: com a nativa ligada no projeto, a mensagem que ela atende não gera evento para o ChatGPT. DG-01 reproduz com o SQL real: mensagem atendida pela nativa, 0 eventos; devolvida por ela, 1; com a nativa desligada, 1; nunca 2.

- **Não foi conferido no HML.** Outras causas possíveis: assinatura do evento vencida (`refresh_before`) ou cancelada. Conferir, só leitura:
  `select nome, cancelada_em, refresh_before, verificada_em from prova_eventos.assinaturas;`
  `select date_trunc('day', em), count(*) filter (where devolvida_em is null), count(devolvida_em) from joana_memoria.chamadas group by 1 order by 1;`
- **Decisão:** não religar o caminho antigo para as mesmas mensagens, porque seriam dois consumidores. A v1.8.3 usa o gatilho que já existe e não cria gatilho, agenda nem assinatura (DG-02).

## Provas
| Saída | Resultado |
|---|---|
| `saidas/laboratorio.txt` | EN-01..21, SQ-01..04, DG-01..02 e CR-01..15 (r2), com Central, PTS, canal do D4 e Joana v1→v1.5 reais em PG16 descartável |
| `saidas/antes.txt` | os testes CR contra o código de `431f9be`: os achados se reproduzem |
| `saidas/intencao-e-regressao.txt` | IN-01..13, suíte da r2 e suíte da v1.8.1 contra o núcleo novo |
| `saidas/contraprovas.txt` | 26 proteções retiradas (14 da r2), uma a uma: o teste de cada uma falha |

Simulados: modelo, `/fire`, painel e busca de memória. Titular, logins, chaves e passkey são fictícios.

Reproduzir: `bash protocolo/joana-integral/v183/testes/rodar.sh` · `node --test protocolo/joana-integral/v183/testes/{intencao,regressao-v182,regressao-v18}.test.mjs` · `bash protocolo/joana-integral/v183/testes/contraprovas.sh`

## Roteiro HML (só depois do parecer do D3 e com autorização do Renato)
1. **Conferir antes:** SHA256SUMS; `joana_integral_estado` (r2) e `joana_operacional` presentes; `login_mcp` preenchido com o login de papel `joana`.
2. **Banco:** aplicar `joana_integral_v1_8_3_encaminhar.sql`. Ele PARA se faltar base. Nada liga.
3. **Função `joana-integral-tst`:** a entrada passa a importar `protocolo/joana-integral/v183/funcao/index.ts` fixada no commit auditado. Com a chave desligada, repetir a pergunta de aceite da r2.
4. **Ligar:** `update joana_memoria.config set valor = 'true', por = 'renato', em = clock_timestamp() where chave = 'encaminhar';`
5. **Aceite sem janela:** pedir um desenvolvimento pequeno. Esperado: 1 TSK, nenhuma ORD, motivo `sem_janela`. Repetir com uma pergunta: nada criado.
6. **Aceite com ordem real:** o Renato assina uma janela com essa TSK no escopo e escreve "prossiga". Esperado: 1 ORD, D1 acionado, fases e entrega na conversa.

7. **Aceite da r2, com o encaminhador ligado:** (a) com o D1 trabalhando, perguntar o que ele faz: a resposta sai inteira; (b) "Continue a explicação" com pedido parado: nenhuma ORD; (c) "Desenvolva X, mas não encaminhe ainda": nenhuma TSK; (d) "Cancele esse pedido" com ordem em execução: a resposta diz que ela segue ativa e a Central não muda.
8. **Aceite da r5 (R-2, R-3, V-1):** (a) "Desenvolva X" simples: 1 TSK e 1 ORD sem pergunta; (b) "Corrija X, mas não gere ordem": nenhuma TSK, a resposta termina com "Encaminho ao D1?"; responder outra coisa e depois "sim": nada; (c) pedido composto, depois "sim" sozinho: 1 TSK e 1 ORD; "sim" de novo: nada a mais; (d) com pedido parado, "Não encaminhe esse pedido ainda": resposta diz "suspensa"; abrir janela e esperar: nenhuma ORD; "Prossiga com o pedido": 1 ORD; (e) com o D1 trabalhando, "Foi cancelado?": a resposta traz o estado lido na Central.

9. **Aceite da r6 (substitui os itens 8a e 8d):** (a) "Desenvolva X" sem comando: nenhuma TSK, a resposta pergunta; "Obrigado": nada; (b) "Encaminhe ao D1: desenvolva X. Detalhe Y.": 1 TSK e 1 ORD sem pergunta, e a ordem cita a mensagem e o hash; (c) dois pedidos parados, "Não encaminhe nada ainda", abrir janela, "Prossiga com <título do primeiro>": só ele vira ORD; `select seq, estado, suspensa_por, autorizada_seq, autorizada_por from joana_memoria.intencoes` confirma; (d) mandar o comando e, em seguida, antes da resposta, "Não encaminhe": nenhuma ORD; (e) com pedido parado, "Isso fica para depois": resposta diz que suspendeu e como retomar. **Parar e desligar** (Reversão, passo 1) se sair qualquer ordem sem comando, "sim" ou "prossiga".

10. **Aceite da r7 (J-1, J-2, J-3):** (a) mandar o comando e, enquanto a Joana responde, escrever "Tem como segurar esse pedido?": nenhuma ORD; (b) com dois pedidos parados, "Não acione o D1 ainda por causa do filtro": os dois suspensos; aberta a janela, nenhuma ORD; "Não encaminhe o relatório de notas ainda" suspende só o relatório; (c) "Encaminhe ao D1: crie o mural de avisos. Desisti." e "…, se o Bruno aprovar": nenhuma TSK, a Joana pergunta; "Encaminhe ao D1: crie o cancelamento de matrícula": 1 TSK e 1 ORD, sem pergunta.

11. **Aceite da r8 (J-1, J-3):** (a) mandar o comando e, enquanto a Joana responde, escrever "Já saiu? Posso desistir?": nenhuma ORD, pedido suspenso; "prossiga": 1 ORD; (b) "Encaminhe ao D1: crie o mural de avisos, com o aval do Bruno": nenhuma TSK, a Joana pergunta. (O "sim" que emitia na r8 não emite mais: ver item 12.)

12. **Aceite da r9 (I-1, I-2):** (a) "Encaminhe ao D1: crie o mural de avisos, com o ok do Bruno": nenhuma TSK, a pergunta cita a condição; "sim": nada, a Joana pergunta de novo; "O Bruno aprovou, encaminhe ao D1": 1 TSK e 1 ORD; (b) "Encaminhe ao D1: crie a tela de aprovação de férias", depois "não é condição, encaminhe ao D1": 1 TSK e 1 ORD. O SQL mudou nesta revisão: conferir o arquivo pelo SHA256SUMS antes do item 2.

### r9.1 no HML (só com autorização; a r9 já está instalada e publicada)
1. `conferir-r9-1.sql` (só leitura): porta = r9, encaminhar desligado, `login_mcp` vazio, uma identidade.
2. `joana_integral_v1_8_3_r9_1.sql`. Em seguida, `conferir-r9-1.sql`: porta = r9.1, `encaminhar_login` vazio. A função publicada não muda.
3. Só no passo de ativação do piloto: `vinculo-encaminhar-login.sql`. O conferir passa a mostrar `encaminhar_login` PASSA e `login_mcp` continua vazio. Ligar `encaminhar` é outra decisão, fora daqui.
4. Volta: `vinculo-encaminhar-login-volta.sql` e depois `joana_integral_v1_8_3_r9_1_volta.sql` (com `encaminhar` desligado).

### r9.2 no HML (só depois do parecer do D3 e com autorização; a r9.1 já está instalada, desligada)
1. `conferir-r9-2.sql` (só leitura): porta = r9.1, encaminhar desligado, `login_mcp` **vazio** (o item 1 do roteiro da r9, que pedia preenchê-lo, não vale mais desde a r9.1).
2. `joana_integral_v1_8_3_r9_2.sql`. Em seguida, `conferir-r9-2.sql`: porta = r9.2 e 4 de 4 funções.
3. Publicar a função no commit auditado. Com a chave desligada, pedir um desenvolvimento: só o texto fixo e "está desligado".
4. **Aceite, com a chave ligada por decisão do Renato:** (a) "Encaminhe ao D1: crie o mural de avisos, com o aval do Bruno. Falta a aprovação do Renato."; "O Bruno aprovou, encaminhe ao D1": nenhuma TSK; "condições cumpridas, encaminhe ao D1": 1 TSK e 1 ORD; (b) "Encaminhe ao D1: crie o mural de avisos amanhã"; "sim": nada; "é o prazo de entrega, encaminhe ao D1": 1 TSK e 1 ORD; (c) "… até sexta": 1 TSK e 1 ORD, sem pergunta.
5. **Aceite da r9.3** (publicar o commit da r9.3 no passo 3): (a) repetir a frase da mensagem 232 numa conversa nova: 1 TSK, sem a pergunta "Encaminho ao D1?"; (b) o mesmo comando com um print: 1 TSK com a linha "IMAGENS DO PEDIDO"; (c) com um PDF: nenhuma TSK, a Joana diz qual anexo não viu.
6. Volta: função para a publicada antes e `joana_integral_v1_8_3_r9_2_volta.sql`, com `encaminhar` desligado. Se for voltar também a r9.1, a volta da r9.2 vem primeiro.

## Reversão
1. Na hora: `update joana_memoria.config set valor = 'false' where chave = 'encaminhar';`
2. Função: voltar a entrada para `f96bfe2` (`v182/funcao/index.ts`).
3. Banco: `joana_integral_v1_8_3_encaminhar_volta.sql` (a r6 inclui na volta a tabela de leituras e as funções do contrato). Sem uso, o banco volta idêntico (SQ-01). Com uso, a trilha e as tarefas ficam. Nesse caso, reinstalar por cima é recusado até alguém decidir o destino da trilha.
4. r7: só a função muda. Voltar a entrada para o commit da r6 (`0f85090`) desfaz a r7; o banco não muda.
5. r9: função e SQL mudam juntos. Voltar só a função para a r8 é seguro: o banco da r9 recusa o "sim" em pedido condicionado. Conferido no laboratório com a função da r8 sobre o SQL da r9 (sonda VU-02: 20/20 em 0/0/0). Para voltar o banco, usar o passo 3.

## Para o D3 e o Renato decidirem
1. **Chave de assinatura.** O emissor lê `JOANA_ORD_CHAVE` do ambiente. No Supabase os segredos são do projeto, então a função nativa já a alcançaria sem credencial nova. **Conferir no HML e aceitar** que mais uma função assine como Joana. Sem a chave, a TSK é criada e a resposta diz por que não há ordem.
2. **Origem na Central.** A tabela só aceita `painel`, `joana_mcp` e `agente`. Para não mudar guarda, a ordem nativa sai como `joana_mcp`; a origem real fica no texto da ordem e em `joana_memoria.intencoes`. A marca `rotina` impede a exceção humana de ordens conhecidas (G-5).
3. **Retomada automática.** O sinal existe; ligar uma agenda que chame `retomar()` é outra decisão. Na r5, pedido suspenso pelo titular não entra no sinal (V-1).
4. **Comando explícito e "sim" (r6).** Ver `NOTA-UX-R6.md`.

## Limites
- "Continue" sozinho ainda retoma o pedido parado que não esteja suspenso. Pedido no infinitivo solto ("Criar um filtro…") cai como consulta, de propósito.
- A trava compara palavras, não sentido: num pedido de ação, frase vaga sobre o D1 ("o D1 já está trabalhando") sai, mesmo se ele estiver em outra ordem.
- Disparo tentado e sem aceite fica com o ciclo da Central; a nativa não dispara em dobro.
- O classificador é uma lista de verbos em português. Pedido escrito de forma incomum cai como consulta e nada é encaminhado.
- `_joana_limpar` pode tirar palavras legítimas do título ou do objetivo ("chave", "token", endereços).
- O rascunho que aparece enquanto o modelo escreve ainda não passou pela trava de promessas; a resposta final, sim.
- Com a função nova no ar e a chave desligada, nada é encaminhado, mas a trava de promessas já vale para toda resposta.
- Só o projeto `teste` nasce liberado, com até 6 encaminhamentos em 24 h. Demanda visual não é encaminhada por aqui.
- `index.ts` teve só a sintaxe conferida: o Deno não está disponível neste ambiente. O modelo real não foi usado.
