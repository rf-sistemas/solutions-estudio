# mcp-estudio v23 — continuidade também pela visao_geral (D1, 22/12/2026) · PROPOSTA, NÃO IMPLANTADA

**Problema.** O plugin da Joana no ChatGPT guardou a lista de 39 ferramentas e o Galaxy Tab S9 não mostra "Refresh".
As 5 ferramentas da v22 estão no servidor (tools/list real = 44), mas o ChatGPT não as oferece.

**Ponte.** A `visao_geral` já está na lista guardada, funciona e se descreve como "Comece por aqui".
A v23 só acrescenta à RESPOSTA dela o bloco `continuidade_joana`:
- `memoria`: itens ATIVOS (aprovados pelo Renato) da memória única, pela mesma porta `joana_memoria_mcp` op `ler`
  (o banco confere de novo o login ativo de papel `joana`). Login de outro papel: não recebe e o banco nem é consultado.
  Limite de 200 itens / 40 mil caracteres (hoje no HML: 16 itens, 2,5 mil caracteres).
- `painel`: o mesmo da `painel_solutions` (`joana_integral_painel` op `painel`, só leitura).
- `como_usar`: orienta a Joana; propostas novas, até as ferramentas aparecerem, vão pelo Renato na tela Memória da Joana.

**Não muda.** Nome, descrição, parâmetros e anotações da visao_geral (a lista guardada no ChatGPT continua válida — idêntica
byte a byte, V23-02); os campos que ela já devolvia; as outras 43 ferramentas; portas do banco; permissões; banco; tela;
função joana-integral-tst; pts-hml; estudio-joana. Nenhuma escrita (V23-07). Falha no banco não derruba a visao_geral (V23-10).
`index.ts` = v22 + 3 trechos (portas nomeadas, bloco na visao_geral, versão); `joana-continuidade.ts` é o da v22.

**Testes** (Deno local, banco simulado; `testes/`): 15/15 em `saidas/resultado.txt`. `deno check` limpo (v22 e v23).

**Implantação (só com autorização):** reimplantar a função `mcp-estudio` com a entrada de uma linha
`import "https://raw.githubusercontent.com/rf-sistemas/solutions-estudio/<SHA>/protocolo/joana-integral/v17/mcp-estudio-v23/index.ts";`
Sem banco, sem tela, sem segredo novo. Conferir: sonda sem login → 401; depois a Joana chama `visao_geral` em conversa nova e
deve ver `continuidade_joana.memoria.ativos` = itens ativos.

**Volta:** reimplantar a entrada da v22 (pinada em 3a314c8 …/mcp-estudio-v22/index.ts).
