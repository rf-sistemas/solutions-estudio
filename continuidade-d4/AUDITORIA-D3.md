# Pacote para a auditoria do D3 (D4, 27/12/2026)
Ordem do Renato de 27/12, 10h38: isolar memória e histórico por identidade, projeto e permissão; preparar a integração com a próxima Joana Nativa do D1; preservar as 108 memórias; não publicar.

**Estado: laboratório.** Nada do isolamento foi instalado no HML. A continuidade do banco (8a165ac) segue ligada lá, sem mudança.

## Regra a conferir
1. Cada pessoa recebe o que é seu. O resto só com autorização do dono.
2. Memória, regras, documentos, propostas e projetos são do titular. A conversa, e a demanda que nasceu dela, é de quem a escreveu; vale também para o titular.
3. A identidade vem do banco (dono do pedido ou login MCP ativo). Sem identidade, negado.
4. Quem perde o acesso ao projeto deixa de receber até o próprio histórico dele, e a autorização recebida para esse projeto ou para conversa dele deixa de valer. A global exige acesso a ao menos um projeto. Se o acesso volta, a autorização não revogada volta a valer.
5. Fonte nova no índice nasce negada.

## O que mudou
| Porta | Trava |
|---|---|
| `joana_memoria_busca` | exige identidade; filtra as 8 fontes; registro alheio responde como inexistente |
| `joana_integral` (contexto) | memória só com permissão |
| `joana_integral_painel` | exige identidade; quem não é titular recebe só as próprias demandas |
| `joana_continuidade`, `_cont_chatgpt`, `joana_memoria_mcp` | não entregam conversa, demanda ou memória de pedido alheio ao titular |
| `joana_memoria_acesso` (nova) | o dono autoriza, revoga e lista, com o próprio login |

`joana_integral_estado` e `joana_integral_registros` já atendiam só o titular e não mudaram.

## Como repetir
Node 22 e PostgreSQL 16, tudo descartável. Da pasta `testes/`:
- `rodar.sh`: 34 cenários (CJ = continuidade e duplicidade; PV = privacidade). `FILTRO='^PV-13' rodar.sh` roda só a matriz.
- `reinicio.sh`: recuperação com banco e programa reiniciados.
- `defeitos.sh`: 51 defeitos plantados (25 da continuidade, 26 da privacidade).
- `regressao-d1.sh` e `SEM=1 regressao-d1.sh`: suíte do D1 com e sem as peças.
- `proxima-versao.sh <pasta> [sql]`: tudo isso com outra versão da nativa.

## Resultados (`evidencias/`)
| Prova | Resultado |
|---|---|
| Vazamento reproduzido sem a trava | PV-01: 6 tipos de dado do Renato chegavam a outra pessoa do mesmo projeto; com a trava, nenhum |
| Matriz | 27 segredos, 3 pessoas, 801 leituras, antes, com e depois de revogar: 0 vazamentos e 0 faltas |
| 108 memórias | conteúdo e situação idênticos ao instalar, repetir e voltar (cópia fictícia com a mesma distribuição) |
| Continuidade, recuperação e duplicidade | CJ-01 a CJ-17 e reinício sem falha |
| Defeitos plantados | 51 de 51 pegos |
| Suíte do D1 | 46 de 47; RA-1 falha igual sem as peças, porque a v21 é mais nova que a suíte |
| Outra versão da nativa (50e3cd6) | 34 de 34 e reinício sem falha |
| HML, só leitura | os 15 trechos que a instalação procura existem lá na quantidade esperada |

O texto do modelo é roteiro. Função, banco, canal, memória, busca, painel e Central são os reais.
A suíte do D1 foi usada com um ajuste: o RG-08 chamava o painel sem identidade e passou a informar o pedido.

## Correções B-2 e B-3 do parecer D3 (27/12, sobre a d88127e)
- **B-2:** a linha do painel foi aplicada no v31, em commit novo, e a entrada aponta para ele. `testes/mcp-painel.sh` roda a entrada inteira.
- **B-3:** `_isol_autorizado` passa a exigir o acesso ao projeto em vigor; `_isol_registrada` guarda o último ato do dono, para que revogar durante a perda do acesso fique gravado. PV-07 ajustado (cadastro em `mr`) e PV-18 novo.
- Só os cenários afetados foram rodados de novo: `evidencias/correcao-b2-b3.txt`. Os números acima são da entrega anterior.

## Instalação, quando autorizada
1. Nativa: `node funcao/encaixar.mjs <pasta do D1> <destino>`, `testes/proxima-versao.sh <pasta do D1>` e publicar o destino.
2. MCP: publicar `funcao/mcp-estudio-entrada.ts` como o `index.ts` do `mcp-estudio`. Ela importa o v31 no commit 284a471 (ramo `claude/d4-mcp-v31-painel`): a 34c6b67, hoje no ar, com uma linha a mais trocada.
3. Banco: `psql -1 -v ON_ERROR_STOP=1 -f sql/isolamento.sql`.
4. Conferir: `select joana_memoria.isolamento_conferir()` deve dar `ok: true`. Repetir depois de cada publicação da nativa. Se acusar, aplicar `isolamento.sql` de novo.

O banco por último: antes das funções novas, o painel fica indisponível para todos, inclusive no ChatGPT, mas nada vaza.
Volta: `sql/isolamento_volta.sql`; depois a entrada do MCP com a 34c6b67; depois, se for o caso, `sql/continuidade_volta.sql`.

## Fora do alcance desta trava
1. Caixa da Joana (`caixa_joana`): pedidos que outras pessoas enviarem à Joana continuam chegando à coordenação, que o Renato acompanha no ChatGPT.
2. Telas e ferramentas MCP que leem `public.demandas` diretamente mostram as demandas a quem é operador.
3. Tarefas e ordens da Central continuam visíveis ao titular, inclusive as nascidas de pedido de outra pessoa.
4. Uma autorização vale pelo login do dono, como a aprovação de memória. Não pede passkey. Ainda não há tela para ela.

Os itens 1 a 3 são o fluxo de coordenação. Fechá-los é decisão do Renato.
