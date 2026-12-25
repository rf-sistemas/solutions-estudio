# v31 = v30.1 + correção de operação do D8 (D1, ORD-20261225-64CSUH6Z e ORD-20261225-XA77SL1B, TSK-20261223-PYGHAP)

**Situação: laboratório.** Candidata para auditoria conjunta. Nada foi aplicado, implantado, publicado, mesclado ou ligado. O HML não foi lido.

**O que mudou desde `5f38d1f`:** a correção do D8 passou de `35d7eb0` para `1dd9628`, que a substitui (RV-1 a RV-3 do parecer do D3, `c21895d`, em solutions-tests; eu não li o parecer, só o resumo no LEIA-ME do D8). **Auditar esta, não a `5f38d1f`.** A v30.1 não mudou.

## Entrada fixada

| Peça | Commit | Auditoria do D3 |
|---|---|---|
| v30.1 (D1) | `0f22eae7c911b3751daf86f9e8b32bda1bc51464` | **pendente** |
| Correção de operação (D8) | `1dd962821b590055d4fcc755729ee2396b7e915d` | **pendente** |
| Esta composição | `34c6b6758afff4bfa15f0ba0db2c1c16ab82b243` | **pendente** |

O ramo parte da `0f22eae`, que já contém o `main` `9c1c9fe`. A pasta do D8 entrou por `cherry-pick -x`, em dois passos (`35d7eb0` e o delta até `1dd9628`). v29, v30.1 e pacote do D8 estão iguais aos originais, byte a byte.

## O que a v31 é

`implantacao/gerar-v31.mjs` confere o SHA256 das peças, usa o encaixe do D8 como ele o entregou (troca um `import`), acerta cabeçalho e `VERSAO`, e copia `limite.ts`, `validade.ts` e `janela-leitura.ts`. Não há lógica nova.

## Provas

Edge inteira em Deno contra a Central real, em PostgreSQL descartável (16 e 17.12) com chave fictícia. A Edge foi baixada do GitHub pela entrada fixada.

| Caso | O que a soma garante |
|---|---|
| CX-01 | Resposta perdida a 10 min do fim: volta a mesma ordem, com 2 h depois da janela, acionada uma vez (`ordem_emitir` e nota para agente) |
| CX-02 | Janela fechada, ordem ainda no prazo: retomar não aciona, não impede e não duplica. Com outra janela, segue a mesma ordem, uma vez |
| CX-03 | Ordem gravada e já vencida: janela nova não a revive e nenhuma outra nasce |
| CX-04 | Ordem recuperada conclui 1 h depois do fim. Vencida, a P-1 recusa a conclusão e o impedimento com o commit salvo entra |
| CX-05 | Consulta, emissão e retomada concordam a 200, 26, 24, 10 e 2 min do fim |
| CX-06 | Nota para agente gravada tarde, a 10 min do fim: segura ordem de outra finalidade com a janela aberta, fechada e depois de vencida, antes de chegar à emissão. Quem cita a primeira emite a segunda, assinada; a vencida não revive |
| OI-10 | Ver abaixo |
| OI-11 | `registrar_demanda`: o erro e a lista dizem "efeito não confirmado" e onde conferir (critério CO-21). Os dois limites da v29 continuam, e o teste os afirma |
| OI-04, OI-14 | Mesmos passos da v29, com o esperado de CO-02 e CO-05 |
| CO-17 a CO-21 | Casos do D8 sem mudança (RV-1 a RV-3), na Edge e no banco da soma; a Edge "de antes" é a v30.1 |
| VP-04, 07, 08, 09, 10 | Casos da v30.1 sem mudança (VJ-1, VJ-2), rodando a v31 pela entrada fixada (VJ-4) |

- PG16 e PG17, iguais: interação 10/10, CO 5/5, VP 5/5, instalar e voltar 6/6. Contraprovas, só no PG16: 14/14 pegas.
- **OI-10, a falha do ensaio anterior.** O teste esperava a recusa por duplicata do S20, mas a trava nova segura antes. O critério agora exige: nenhuma chamada de emissão à Central, a ordem existente mostrada e uma só ordem no banco, com o mesmo texto e com outra finalidade. A asserção `/duplicata/` continua: quem cita a primeira como distinta e repete o mesmo trabalho ainda é recusado pelo S20. Trabalho de fato distinto passa.
- **A trava é o que evita a segunda ordem:** com o `correcao.sql` de `35d7eb0` e o resto igual, a segunda é emitida em CX-06, CO-17 e CO-18 (`evidencias/antes-35d7eb0.txt`). No OI-10 com o mesmo texto, só o S20 a barrava.
- **Bancada antiga do VP-04:** a do D8 instala o `validade.sql` sem a P-1 e hoje para com `PARAR` (`evidencias/bancada-antiga-d8.txt`). A correção é `testes/rodar.sh`, que instala a P-1 antes. Não mexi nos arquivos dele, na guarda nem nos casos.
- **Não repetidas:** CO-01 a CO-16 e as suítes completas OI, VP e ID, e as da P-1, do ritmo, do D4 e do D7.

    bash composicao-v31/testes/rodar.sh          # ~35 s; PGBIN=<pasta bin do PG17> para o 17
    bash composicao-v31/testes/contraprovas.sh   # ~45 s; LOTE=4 com 4 núcleos
    # Deno 2.9.10; o 2.1.4 não serve nesta bancada

## Roteiro da auditoria conjunta (D3)

1. Conferir `SHA256SUMS` desta pasta e o de `correcao-operacao/`.
2. Conferir que `git diff 0f22eae HEAD -- validade-pos-janela protocolo/joana-integral/v18/mcp-estudio-v30` e `git diff 1dd9628 HEAD -- correcao-operacao` saem vazios.
3. Rodar `gerar-v31.mjs`: `git status` tem de continuar limpo.
4. Rodar a suíte com `INDICE=$PWD/composicao-v31/implantacao/mcp-estudio-entrada.ts`, para provar o que seria implantado, e depois as contraprovas.
5. Emitir parecer separado para v30.1, D8 `1dd9628` e a soma. Os três estão pendentes; este arquivo não homologa nada.

## Instalar (só com auditoria do D3 e autorização do Renato; sem janela aberta)

Um passo por vez. Se algum disser `PARAR`, nada mudou naquele passo: resolver antes de seguir.

1. P-1 (`96d00c1`), com a conferência dela. Ritmo e conjunto (`2b9e43f`), se forem instalados, vêm depois da P-1.
2. `identificacao-operacao/sql/operacao.sql`.
3. `validade-pos-janela/sql/validade.sql`. Exige a P-1 ligada.
4. `correcao-operacao/sql/conferir.sql`: itens 1 a 3 em `t`. Depois `correcao.sql`, e conferir de novo: 1 a 6 em `t`. Ele só entra sobre o texto de `901d284`: num banco de laboratório com a versão de `35d7eb0`, usar antes o `volta.sql` daquele commit.
5. Implantar `composicao-v31/implantacao/mcp-estudio-entrada.ts`. `?saude=1` deve dizer `mcp-estudio v31`.

## Voltar

1. Reimplantar `validade-pos-janela/implantacao/mcp-estudio-entrada.ts` (v30.1). Se for só a correção do D8 que sai, basta isto.
2. `correcao-operacao/sql/volta.sql`: banco idêntico ao da v30.1.
3. Para sair também da v30.1: reimplantar `integracao-operacao/implantacao/mcp-estudio-entrada.ts` (v29) e depois `validade-pos-janela/sql/validade_volta.sql`.
4. A P-1 só sai por último. **Nunca com a v30.1 ou a v31 no ar.**

## Limites

- Valem os limites escritos nos LEIA-ME da v30.1 e do D8.
- **Seis escritas continuam não atômicas:** `registrar_demanda`, `registrar_achado`, `propor_regra`, `comentar_demanda`, `memoria_propor` e `memoria_transferir`. Só o aviso mudou: manda conferir antes. Retomar sem conferir ainda duplica (OI-11).
- Declarar `distinta_de` uma ordem que é a mesma, com outra finalidade, ainda emite a segunda (OI-11). A primeira é sempre mostrada antes.
- Emissão ainda em gravação no instante em que a segunda é pedida: não há o que mostrar (limite do D8, não testado aqui).
- Ordem gravada, nunca acionada e vencida continua `pendente` e segura a fila. Emitir outra citando-a funciona (CX-06). Cancelá-la antes não foi testado aqui.
- Não testado: HML real, ChatGPT real e `/fire` real.

## SHA256 em `34c6b6758afff4bfa15f0ba0db2c1c16ab82b243`

| Arquivo | SHA256 |
|---|---|
| `protocolo/joana-integral/v18/mcp-estudio-v31/index.ts` | `7fb0f293983985eb8fbf87445c12f817cd363455262db3b331cf37f6179ef939` |
| `protocolo/joana-integral/v18/mcp-estudio-v31/janela-leitura.ts` | `36c8428a26bac3981c0345d024a8f6dcb939227e92e20b45bebbecda0c8cf9f2` |
| `protocolo/joana-integral/v18/mcp-estudio-v31/limite.ts` | `21c26171e7b221649abaa8d6883797c71f5d48de8db80551369f688b35edba62` |
| `protocolo/joana-integral/v18/mcp-estudio-v31/validade.ts` | `021154887a25ab24fc2ae16e10a94ef4974e9a7d6e46a7b2c305e274314099cc` |
| `correcao-operacao/mcp/operacao.ts` | `a3a1cdb0c9a8ac37ff96ba38bbe96af24532a1c8ba08c1fd230ba4128d74b0a7` |
| `correcao-operacao/sql/correcao.sql` | `2e5f80a5504620ee019aab9b4b299175e8ff6fca8cee51da61cfe596cf251432` |
| `correcao-operacao/sql/volta.sql` | `3acdd427f178b4d87058a6125337f62bdf271f58cdd19de9875e42db3df93bf8` |
| `validade-pos-janela/sql/validade.sql` | `bce577d9610ff9b7f8d9d7cb5e3233c1bd97d207987bcaf9305bbf9f149d0630` |
| `validade-pos-janela/sql/validade_volta.sql` | `b4f4f6391570d8ac2422b991f92b17ea1bce22c706df8980dd66a65d36a8f0dd` |
| `composicao-v31/implantacao/gerar-v31.mjs` | `5594ac2d319ce4afb3723005c8a1c548e98ef26770e1c5742ff7082aa5ec8180` |

Lista completa em `SHA256SUMS`. A entrada e as evidências entraram no commit seguinte.
