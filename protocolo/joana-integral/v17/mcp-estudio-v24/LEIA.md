# mcp-estudio v24 — propostas de memória pelo plugin existente (D1, 22/12/2026) · PROPOSTA, NÃO IMPLANTADA

**Problema.** O plugin da Joana no ChatGPT guardou a lista da v17: não vê `memoria_propor` nem `memoria_transferir`, e não
há Refresh no Galaxy. A leitura já foi resolvida pela `visao_geral` (v23, no ar). Falta a escrita sem colagem do Renato.

**Caminho.** Entre as ferramentas guardadas, a única cuja finalidade é "propor algo que só vale depois de o Renato aprovar"
é a `propor_regra`. Ela ganha UMA rota EXPLÍCITA, ligada por uma marca no início do título:

| Título começa com | O que acontece |
|---|---|
| (sem marca) | igual a hoje: proposta de REGRA em `mcp_propostas` |
| `[memória]` | proposta de MEMÓRIA, tipo regra |
| `[memória:decisao\|contexto\|preferencia\|fato]` | proposta de MEMÓRIA do tipo indicado |
| `[memória:lote]` | lote de MEMÓRIA; texto com uma linha por item: `[escopo] tipo: texto` |

Escopo: global; `projeto` = `mr` → `projeto:mr`; `projeto` = `DEM-…` → demanda.

**Por que não é reaproveitamento silencioso.**
- A marca é obrigatória e escrita pela própria Joana; sem ela nada muda (E-02).
- A resposta diz "Proposta de MEMÓRIA — NÃO é regra… NÃO entrou em mcp_propostas" (E-03).
- A `visao_geral` ensina a convenção no campo `como_propor` (E-08).
- Toda chamada fica no `mcp_log` com os argumentos, e o item leva `origem_ref` "via propor_regra: <assunto>" (E-09).
- Marca desconhecida é recusada com erro claro (E-07).

**Aprovação, limites e permissões: os da porta `joana_memoria_mcp` da v1.7, sem mudança no banco.**
- Só o login ativo de papel `joana`. Outro login é recusado antes de qualquer consulta (E-10).
- Item ou lote fica PENDENTE até o Renato aprovar em Estúdio → Memória da Joana.
- Limites: 30 propostas por hora (E-11), deduplicação, lote de até 100 mil caracteres e 5 lotes por dia, item de até 2000.

**O que não muda.**
- Lista de ferramentas idêntica, byte a byte, à da v22 no ar (E-01).
- Fluxo de regras, leitura da v23, banco, tela, permissões, plugin.

**Arquivos.**
- `proposta-memoria.ts`: rota e textos.
- `index.ts`: v23 + 2 linhas na `propor_regra` + `como_propor` na `visao_geral` + versão.
- Reusa `../mcp-estudio-v23/visao-continuidade.ts` e `../mcp-estudio-v22/joana-continuidade.ts` sem mudança.

**Testes.**
- `deno check` limpo.
- `testes/rotear.test.ts` 7/7.
- Ponta a ponta com Deno local e banco simulado (`testes/fake-sb.mjs` + `verificar.mjs`): 11/11, em `saidas/resultado.txt`.

**Implantação (só com autorização).**
- Reimplantar `mcp-estudio` com a entrada de uma linha:
  `import "https://raw.githubusercontent.com/rf-sistemas/solutions-estudio/<SHA>/protocolo/joana-integral/v17/mcp-estudio-v24/index.ts";`
- Conferir `?saude=1` = "mcp-estudio v24".
- A Joana propõe um item de teste com `[memória]`, e o Renato o vê pendente na tela e decide.

**Volta.** Reimplantar a entrada da v23 (72ad8c78…/mcp-estudio-v23/index.ts). Itens já propostos continuam pendentes ou
decididos, como qualquer outro; nada a desfazer no banco.

**Quando o Refresh resolver.** As ferramentas próprias (`memoria_propor`/`memoria_transferir`) passam a valer. A rota pode
ficar ou ser retirada voltando à v23.
