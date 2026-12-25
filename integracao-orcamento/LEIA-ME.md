# v28 com a conexão fora do orçamento: candidata para auditoria (D1, ORD-20261225-M2N5TPSD, TSK-20261223-PYGHAP)

**Situação: laboratório.** Nada foi aplicado, implantado, publicado, mesclado ou ligado. O HML não foi lido.

## A candidata é o commit do D8, sem alteração

`eb1124ec6f83208d7ec8f4c055fc6b4c30b85815` já é a v28 (`167d0592be0c0395a06580aea70915d2257a5302`) mais um commit, o do D8.
Integrar não exigiu mudar código. Este ramo só acrescenta esta pasta: a entrada fixada nesse SHA, a prova da composição e o roteiro.

| Arquivo no commit `eb1124e` | SHA256 |
|---|---|
| `protocolo/joana-integral/v18/mcp-estudio-v28/index.ts` (igual ao de `167d059`) | `344361b2cdf3d3117cfda1346a51612e7108863bd522ffc23928fb11468bfec5` |
| `operacional-joana/mcp/limite.ts` (único código que o D8 mudou) | `9c1ab81238fc85fa0a975f185be2ddc47eaa6ce0ab555bdbf41c29b5cbeac4b0` |
| `operacional-joana/mcp/operacional.ts` (igual ao de `167d059`) | `13eded50138a15e8476316acf1c48f33ce936e62ce38467ab310bc1101878605` |

## O que a ordem pede e onde está a prova

| Pedido | Prova | Origem |
|---|---|---|
| Build | `deno check` da v28 sem erro; a Edge sobe pelo SHA no GitHub (TR-01) | nova |
| Contrato | 53 ferramentas; RV-01 a RV-08 passam com `MCP_ORCAMENTO` ausente **e** com a configuração de referência | nova |
| As 4 ferramentas novas | Receber e tratar são escritas comuns; situação e tempos são leituras (CX-03) | D8 |
| As 53 ferramentas | Toda escrita anunciada está em uma lista só; nenhuma leitura está nelas (TR-02) | nova |
| Conexão fora da cota, trava por minuto | CX-01, CX-05, CX-06, MC-11, MC-12 | D8 |
| Autenticação | CX-04 (D8) e RV-06 com o orçamento ligado | D8 e nova |
| Reserva das ordens | CX-02, MC-07 | D8 |
| Padrão sem `MCP_ORCAMENTO` | CX-07, MC-01 (D8) e TR-03 | D8 e nova |
| Aplicar e voltar em qualquer ordem | TR-03, TR-04 | nova |

As provas do D8 foram lidas, não repetidas: 38/38 casos e 37/37 defeitos plantados, segundo `operacional-joana/evidencias/`. As novas estão em `evidencias/`.

Rodar: `node --test --experimental-strip-types integracao-orcamento/testes/transicao.test.mjs` (Node 22, deno e rede; cerca de 2 s) e `bash resposta-vinculada/testes/rodar.sh`, sem e com `MCP_ORCAMENTO` no ambiente.

## Aplicar (só com autorização)

1. Auditoria do D3 nesta entrega e aprovação do Renato.
2. Pré-requisitos de banco da v28, que não mudaram: `resposta-vinculada/LEIA-ME.md` (canal v5.5 + C-3c) e `operacional-joana/LEIA-ME.md`.
3. Implantar `implantacao/mcp-estudio-entrada.ts` **sem** criar `MCP_ORCAMENTO`. `?saude=1` deve dizer `mcp-estudio v28`. Os limites continuam 60/h e 120/h.
4. Ligar é outra decisão do Renato, com os números. Referência do D8, não ativada:
   `MCP_ORCAMENTO={"geral":60,"consolidada":120,"conexao_por_minuto":300,"escritas":90,"reserva_ordens":30,"reenvio_min":10}`
5. Conferir se ligou: depois de uma conexão da Joana, `select count(*) from public.mcp_log where ferramenta = '_conexao' and quando > now() - interval '10 minutes'` dá mais que zero. Zero = configuração recusada, ou instância antiga ainda no ar; valem os limites de sempre.

## Voltar

| De | Para | Como | Efeito |
|---|---|---|---|
| Ligado | Desligado | Apagar `MCP_ORCAMENTO` | Imediato nas instâncias novas; as conexões gravadas não pesam (TR-04) |
| Candidata | v28 sem o D8 | Reimplantar com `167d059` | Igual; com a configuração nova presente, ela a recusa e usa os limites de sempre (TR-03) |
| Candidata | v26 | Apagar `MCP_ORCAMENTO`, esperar 1 hora e reimplantar a v26 | Sem a espera, a v26 conta as conexões gravadas nas 60/h dela e pode recusar a Joana (TR-04) |

Na volta para a v26, vale também o cuidado com o SQL do canal descrito em `resposta-vinculada/LEIA-ME.md`.

## Limites e achado

1. **Achado, já existente:** se `mcp_log` estiver fora do ar, a contagem falha e o pedido passa, sem limite por hora nem por minuto. É assim na v26 e continua igual (TR-05). Não corrigi: está fora desta ordem.
2. `MCP_ORCAMENTO` é lido quando a instância sobe. Uma instância já aberta pode seguir com o valor anterior até ser trocada.
3. Os limites do D8 continuam valendo, em especial: entre instâncias, pedidos simultâneos podem passar um pouco da trava.
4. O Supabase foi simulado. No RV, o SQL do canal é real, em PostgreSQL 16, mas a contagem de uso responde sempre zero; quem prova os limites são CX e TR.

## Pendente do Renato

Aprovar a implantação, decidir se liga o orçamento e com quais números.
