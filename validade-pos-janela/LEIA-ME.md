# v30.1: ordens valem até 2 h depois da janela, com VJ-1, VJ-2 e VJ-4 corrigidos (D1, ORD-20261225-XUFV75BE, TSK-20261223-PYGHAP)

**Situação: laboratório.** Nada foi aplicado, implantado, publicado, mesclado ou ligado. O HML não foi lido.

Base: `8a95c8b` (v30), sobre a v29 `2229d99`. O parecer do D3 `3fedf0f` não está neste repositório e eu não o li: corrigi a partir do que a ordem descreve e reproduzi os defeitos aqui.

## O que mudou

| Item | Defeito reproduzido | Correção |
|---|---|---|
| **VJ-1** | O `validade.sql` recusava também o **impedimento** da ordem vencida. A suíte de vencimento do D7 caía de 9/9 para 7/9 (VE-01 e VE-03): o commit salvo não era registrado e a sessão recebia "pare" | A guarda só julga `recebida`, `sessao_iniciada` e `execucao`. A conclusão vencida é recusada pela P-1, que virou **pré-requisito**: sem ela ligada e com a função conferida, o SQL não instala |
| **VJ-2** | Nos últimos 25 min da janela, a `central_janela` dizia "não pode, validade", mas a emissão era aceita e acionada | Consulta e emissão usam a mesma conta (`mcp/validade.ts`): fim da janela + 2 h, limitada pela delegação |
| **VJ-4** | Não havia entrada | `implantacao/mcp-estudio-entrada.ts`, fixada em `ab6d1592ad3a71e1ac4e93fd8df0f41dcff2b360` |
| **VJ-3** | A ordem pede só documentar e não traz o texto do achado | Nada foi alterado. **Pendente:** o D3 indicar o texto, para registrá-lo aqui |

Impedimento depois do vencimento não reabre a ordem: as outras fases continuam recusadas e nada é acionado (VP-07).

O prazo adicional não abre janela. Depois do fim, a consulta diz `sem_janela` e a emissão não aciona (VP-09). Se o intervalo só terminar depois do fim da janela, a consulta não promete horário (VP-10). Se a delegação não puder ser lida, a consulta volta à conta da v29, que promete menos.

## Provas

| Prova | Resultado |
|---|---|
| VP, antes (v29) e depois (v30.1) | 9/9 e 10/10 |
| OI da v29 rodando a v30.1 | 15/15 |
| Instalar sem P-1, com ela desligada ou trocada, e duas vezes | recusado, banco intacto |
| Volta | banco idêntico ao de antes |
| Recuperação do D7 (`a9b6654`) com o SQL novo | 9/9 |
| Edge baixada do GitHub pela entrada fixada | VP 10/10 |
| Defeitos plantados | 12/12 pegos |
| As duas suítes em PostgreSQL 17.12 | tudo passa |

A bancada agora tem a P-1, o ritmo e o conjunto (`2b9e43f`) no banco. Por isso VP-03 e VP-04 "antes" mudaram: a conclusão vencida já é recusada pela P-1. As suítes próprias da P-1, do ritmo, do D4 e do D8 não foram repetidas.

    bash validade-pos-janela/testes/rodar.sh                                  # VP, OI, instalar e voltar
    DENO=/caminho/deno-2.1.4 bash validade-pos-janela/testes/recuperacao-d7.sh  # suíte do D7
    bash validade-pos-janela/testes/mutacoes.sh
    # PostgreSQL 17: PGBIN=/caminho/pg17/bin antes do comando

## Instalar (só com auditoria do D3 e autorização do Renato; sem janela aberta)

1. P-1 (`96d00c1`), com a conferência dela. Ritmo e conjunto (`2b9e43f`), se forem instalados, vêm **depois da P-1**.
2. SQL da v29: `identificacao-operacao/sql/operacao.sql`, conforme `integracao-operacao/LEIA-ME.md`.
3. `validade-pos-janela/sql/validade.sql`. Se disser `PARAR`, nada mudou: resolver a causa antes de seguir.
4. Implantar `implantacao/mcp-estudio-entrada.ts`. `?saude=1` deve dizer `mcp-estudio v30.1`.

## Voltar

1. Reimplantar a entrada da v29: `integracao-operacao/implantacao/mcp-estudio-entrada.ts`.
2. `sql/validade_volta.sql`.
3. Só então, se for o caso, a volta da P-1. **Nunca tirar a P-1 com a v30.1 no ar:** a conclusão de ordem vencida voltaria a ser aceita, e o instalador só confere isso na entrada.

Ordens já emitidas mantêm a validade assinada nelas.

## Para a auditoria

- Emissão perto do fim da janela, que antes virava impedimento, é acionada (VP-06).
- Ordem pendente e ainda válida pode ser acionada se **outra** janela abrir dentro das 2 h. É regra que já existia.
- **D8 (`35d7eb0`), não integrado:** o encaixe dele procura um `import` que não mudou. A bancada dele instala o `validade.sql` sem a P-1 e passará a receber `PARAR`: ao integrar, instalar a P-1 antes. A v31 dele também precisa levar `validade.ts` e `janela-leitura.ts`.
- **D7:** o roteiro `a9b6654` diz que a ordem vence junto com a janela. Com a v30.1, vence até 2 h depois. Não alterei o arquivo dele.
- **Não testado:** HML real, ChatGPT real e `/fire` real.

## SHA256 em `ab6d1592ad3a71e1ac4e93fd8df0f41dcff2b360`

| Arquivo | SHA256 |
|---|---|
| `protocolo/joana-integral/v18/mcp-estudio-v30/index.ts` | `12ea146122f35b9188757017e0f5b0621066fc06bad113013d3ac08142642d82` |
| `protocolo/joana-integral/v18/mcp-estudio-v30/janela-leitura.ts` | `36c8428a26bac3981c0345d024a8f6dcb939227e92e20b45bebbecda0c8cf9f2` |
| `protocolo/joana-integral/v18/mcp-estudio-v30/validade.ts` | `021154887a25ab24fc2ae16e10a94ef4974e9a7d6e46a7b2c305e274314099cc` |
| `protocolo/joana-integral/v18/mcp-estudio-v30/limite.ts` | `21c26171e7b221649abaa8d6883797c71f5d48de8db80551369f688b35edba62` |
| `validade-pos-janela/sql/validade.sql` | `bce577d9610ff9b7f8d9d7cb5e3233c1bd97d207987bcaf9305bbf9f149d0630` |
| `validade-pos-janela/sql/validade_volta.sql` | `b4f4f6391570d8ac2422b991f92b17ea1bce22c706df8980dd66a65d36a8f0dd` |
| `validade-pos-janela/implantacao/gerar-v30.mjs` | `621d7afe9b516f984541bd48e7e8566b1a4b828b14ce41b92ece1980dde9a2dd` |

Lista completa em `SHA256SUMS`.
