# v31 = v30.1 + correção de operação do D8 (D1, ORD-20261225-64CSUH6Z, TSK-20261223-PYGHAP)

**Situação: laboratório.** Candidata para auditoria conjunta. Nada foi aplicado, implantado, publicado, mesclado ou ligado. O HML não foi lido.

**Antes de auditar:** o D8 publicou `1dd9628` depois do commit que a ordem fixou. Segundo o LEIA-ME dele, essa versão substitui a `35d7eb0`, que resolvia só parte de RV-1 e RV-2 do parecer do D3 (`c21895d`, em solutions-tests; eu não li o parecer). RV-1 é a nota para agente com resposta perdida seguida de outra ordem: ficam duas ordens vivas. **Esta v31 leva a `35d7eb0`, como a ordem manda, e portanto herda essa falta.**

## Entrada fixada

| Peça | Commit | Auditoria do D3 |
|---|---|---|
| v30.1 (D1) | `0f22eae7c911b3751daf86f9e8b32bda1bc51464` | **pendente** |
| Correção de operação (D8) | `35d7eb005558ca1775da57de6057361a7e376b04` | **pendente** (ver acima) |
| Esta composição | `d3aefa295e77da9a72956f2b4f4d686bfba021bd` | **pendente** |

O ramo parte da `0f22eae`, que já contém o `main` `9c1c9fe`. A pasta do D8 entrou por `cherry-pick -x`. v29, v30.1 e pacote do D8 estão iguais aos originais, byte a byte.

## O que a v31 é

`implantacao/gerar-v31.mjs` confere o SHA256 das peças, usa o encaixe do D8 como ele o entregou (troca um `import`), acerta cabeçalho e `VERSAO`, e copia `limite.ts`, `validade.ts` e `janela-leitura.ts`. Não há lógica nova.

## Provas

Edge inteira em Deno contra a Central real, em PostgreSQL 16 descartável com chave fictícia. A Edge foi baixada do GitHub pela entrada fixada.

| Caso | O que a soma garante |
|---|---|
| CX-01 | Resposta perdida a 10 min do fim: volta a mesma ordem, com 2 h depois da janela, acionada uma vez (`ordem_emitir` e nota para agente) |
| CX-02 | Janela fechada, ordem ainda no prazo: retomar não aciona, não impede e não duplica. Com outra janela, segue a mesma ordem, uma vez |
| CX-03 | Ordem gravada e já vencida: janela nova não a revive e nenhuma outra nasce |
| CX-04 | Ordem recuperada conclui 1 h depois do fim. Vencida, a P-1 recusa a conclusão e o impedimento com o commit salvo entra |
| CX-05 | Consulta, emissão e retomada concordam a 200, 26, 24, 10 e 2 min do fim |
| OI-04, OI-10, OI-14 | Mesmos passos da v29, com o esperado de CO-02, CO-01 e CO-05 |
| VP-04, 07, 08, 09, 10 | Casos da v30.1 sem mudança (VJ-1, VJ-2), rodando a v31 pela entrada fixada (VJ-4) |

- Interação: 8/8. VP: 5/5. Instalar e voltar: 6/6. Contraprovas: 8/8 pegas.
- **Bancada antiga do VP-04:** a do D8 instala o `validade.sql` sem a P-1 e hoje para com `PARAR` (`evidencias/bancada-antiga-d8.txt`). A correção é `testes/rodar.sh`, que instala a P-1 antes. Não mexi nos arquivos dele, na guarda nem nos casos.
- **Não repetidas:** as suítes completas CO, OI, VP e ID, e as da P-1, do ritmo, do D4 e do D7.

    bash composicao-v31/testes/rodar.sh          # ~35 s
    bash composicao-v31/testes/contraprovas.sh   # ~45 s
    # Deno 2.9.10; o 2.1.4 não serve nesta bancada

## Se o D8 passar a ser `1dd9628`

Ensaio fora da entrega (`evidencias/ensaio-1dd9628.txt`): o encaixe funciona e tudo passa, menos o último passo do OI-10. Ali a segunda ordem já não chega à recusa por duplicata do S20. É compatível com a trava nova que o D8 descreve, mas não examinei a resposta. Trocar exige atualizar os hashes do gerador, rever esse esperado e provar de novo.

## Instalar (só com auditoria do D3 e autorização do Renato; sem janela aberta)

Um passo por vez. Se algum disser `PARAR`, nada mudou naquele passo: resolver antes de seguir.

1. P-1 (`96d00c1`), com a conferência dela. Ritmo e conjunto (`2b9e43f`), se forem instalados, vêm depois da P-1.
2. `identificacao-operacao/sql/operacao.sql`.
3. `validade-pos-janela/sql/validade.sql`. Exige a P-1 ligada.
4. `correcao-operacao/sql/conferir.sql`: itens 1 a 3 em `t`. Depois `correcao.sql`, e conferir de novo: 1 a 6 em `t`.
5. Implantar `composicao-v31/implantacao/mcp-estudio-entrada.ts`. `?saude=1` deve dizer `mcp-estudio v31`.

## Voltar

1. Reimplantar `validade-pos-janela/implantacao/mcp-estudio-entrada.ts` (v30.1). Se for só a correção do D8 que sai, basta isto.
2. `correcao-operacao/sql/volta.sql`: banco idêntico ao da v30.1.
3. Para sair também da v30.1: reimplantar `integracao-operacao/implantacao/mcp-estudio-entrada.ts` (v29) e depois `validade-pos-janela/sql/validade_volta.sql`.
4. A P-1 só sai por último. **Nunca com a v30.1 ou a v31 no ar.**

## Limites

- Valem os limites escritos nos LEIA-ME da v30.1 e do D8.
- Ordem gravada, nunca acionada e vencida continua `pendente` e segura a fila: a saída é cancelar e emitir outra citando-a. Não testei essa saída aqui.
- Não testado: HML real, ChatGPT real, `/fire` real e PostgreSQL 17 com a soma.

## SHA256 em `d3aefa295e77da9a72956f2b4f4d686bfba021bd`

| Arquivo | SHA256 |
|---|---|
| `protocolo/joana-integral/v18/mcp-estudio-v31/index.ts` | `7f68455cb4aebd33173e7b12d96294e416741b5e2faba919437125e428b6ad7d` |
| `protocolo/joana-integral/v18/mcp-estudio-v31/janela-leitura.ts` | `36c8428a26bac3981c0345d024a8f6dcb939227e92e20b45bebbecda0c8cf9f2` |
| `protocolo/joana-integral/v18/mcp-estudio-v31/limite.ts` | `21c26171e7b221649abaa8d6883797c71f5d48de8db80551369f688b35edba62` |
| `protocolo/joana-integral/v18/mcp-estudio-v31/validade.ts` | `021154887a25ab24fc2ae16e10a94ef4974e9a7d6e46a7b2c305e274314099cc` |
| `correcao-operacao/mcp/operacao.ts` | `7115a54bc6f61b3a396929dbbc4b26600295f7dd6fd7453728bb49be070e0964` |
| `correcao-operacao/sql/correcao.sql` | `0c8ab3ac10782b97eff9fbb03492ce6a7e1dd4ede662e50aebed4a326863fca1` |
| `correcao-operacao/sql/volta.sql` | `b8388cb7efb8e624d1ae0e614b8fa684c716992667caa52206a5b9f9ca83693b` |
| `validade-pos-janela/sql/validade.sql` | `bce577d9610ff9b7f8d9d7cb5e3233c1bd97d207987bcaf9305bbf9f149d0630` |
| `validade-pos-janela/sql/validade_volta.sql` | `b4f4f6391570d8ac2422b991f92b17ea1bce22c706df8980dd66a65d36a8f0dd` |
| `composicao-v31/implantacao/gerar-v31.mjs` | `fea8c7439005ba7c42fb5139ad9ce86cdbf316359956e91aef7824bf88c8e9be` |

Lista completa em `SHA256SUMS`. A entrada e as evidências entraram no commit seguinte.
