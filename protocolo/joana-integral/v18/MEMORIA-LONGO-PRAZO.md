# Joana v1.8 — memória de longo prazo (D1, 22/12/2026) · PROPOSTA, NÃO IMPLANTADA

**Objetivo.** A Joana localiza informações por assunto, projeto, data, pessoa, decisão e contexto, mesmo meses ou anos depois.
Vale para a Joana do ChatGPT (pelo plugin de hoje) e para a Joana do Estúdio (automaticamente, a cada mensagem).

## Como funciona

- **Índice próprio** (`joana_memoria.indice`) aponta para o que já existe:
  - memória (itens e decisões do Renato);
  - regras;
  - demandas e o acompanhamento delas;
  - conversas do Estúdio;
  - documentos;
  - propostas do MCP;
  - tarefas do Maestro.

  As fontes continuam sendo a verdade. Nenhuma tabela de outro desenvolvedor ganha gatilho, coluna ou índice (B-19).
- **Atualização incremental na hora da busca.** O índice marca o último registro lido de cada fonte pela **ordem de gravação** (id/seq), não pela data do fato. Assim, um registro antigo gravado hoje também entra (B-17). Não há agendador nem custo.
- **Busca só com Postgres nativo, sem extensão nem serviço pago:**
  - texto em português (radicais) sem acento;
  - busca por trecho, para nomes e siglas;
  - prioridade ao que está vigente;
  - leve preferência pelo mais recente.
- **Porta única** `public.joana_memoria_busca(op, p)`, só para o papel de serviço:

| op | para quê |
|---|---|
| `buscar` | assunto + filtros (projeto, desde, até, pessoa, fontes, tipo, `vigentes`), paginado, vigentes primeiro |
| `registro` | um registro inteiro + histórico (decisões do Renato, acompanhamento da demanda, conversa completa) |
| `linha_do_tempo` | o mesmo filtro em ordem de data (como uma decisão evoluiu) |
| `memoria` | a memória aprovada inteira, paginada (100 por página): fim do teto de 200 |
| `reindexar` | refaz o índice (só pelo login MCP); normalmente não é preciso |

## Os requisitos, um a um

| Requisito | Atendimento | Testes |
|---|---|---|
| Busca textual e contextual | português sem acento + trecho + filtros de projeto, período, pessoa, fonte e tipo | B-02, B-06, B-07, M-06, M-07 |
| Histórico de decisões e alterações | `registro` traz as decisões (aprovar, recusar, revogar, quem e quando) e o acompanhamento; `linha_do_tempo` | B-08 a B-11, M-08, M-10 |
| Prioridade para regras vigentes | vigente (regra vigente ou memória ativa) vem antes do histórico; o filtro `vigentes`; recusada nunca volta | B-03, B-15, B-16 |
| Origem da informação | cada resultado traz fonte, referência, origem legível, data e situação | B-04, M-04 |
| Separação de projetos e permissões | login MCP de papel joana ou renato vê tudo; a Joana do Estúdio vê só o projeto do pedido + o global; inativo ou sem papel recebe 403 | B-01, B-05, M-16 |
| Registros antigos além dos 200 | `memoria` paginada e busca em todo o índice | B-12, B-13, M-09 |
| Compatível com a IA própria | contrato JSON estável; índice independente de fornecedor; vetores (pgvector, gratuito) podem entrar depois numa coluna nova, sem mudar a porta | — |
| Sem serviço pago | só Postgres; 50 mil mensagens: busca em cerca de 0,5 s e indexação inicial em cerca de 4 s, uma única vez | B-20 |
| Diz quando não há informação | `suficiente=false` + mensagem "diga isso ao Renato em vez de supor" | B-14, M-11, N-03 |

## Onde a Joana usa

### Joana do Estúdio (função v1.8, `funcao/`)

- **Busca automática:** a cada mensagem com conteúdo, a função busca pelo assunto da última mensagem, só no projeto do pedido + global, ao mesmo tempo que grava o 1º rascunho.
- **No pedido ao modelo:** entra a seção "RECUPERADO DA MEMÓRIA DE LONGO PRAZO", com rótulo VIGENTE/HISTÓRICO, origem e data.
- **Quando não busca:** cumprimento ou confirmação curta não dispara busca.
- **Busca fora do ar:** vira um aviso, e a resposta sai assim mesmo (N-08).
- **Ferramenta `buscar_memoria`:** só leitura; vale quando as ferramentas estiverem ligadas.
- **Sem busca:** o pedido é igual ao da v1.7 (N-04).
- **Velocidade:** ponta a ponta 12/12, com resposta ≤ 15 s.

### Joana do ChatGPT (MCP v25, `mcp-estudio-v25/`)

**Pelo plugin de hoje (lista guardada): rota explícita na `arquitetura`.** A chave começa com uma marca:

| Chave | O que faz |
|---|---|
| `[busca] fotos do exame Valdemir` | busca por assunto |
| `[busca] fechamento caixa NAFS em:2025-03` | busca num período |
| `[busca] pessoa:Vinicius fonte:acompanhamento` | busca por pessoa e fonte |
| `[busca] publicação vigentes projeto:mr pagina:2` | só vigentes, num projeto, página 2 |
| `[registro] memoria:81` · `[registro] demanda:9001` · `[registro] conversa:DEM-…#12` | um registro inteiro, com histórico |
| `[linha] distribuição Maestro` | evolução no tempo |
| `[memória] pagina:4` | memória aprovada completa, paginada |

Por que não é silencioso:
- Nenhum documento tem chave começando com "[" (HML: 0 de 5).
- A resposta diz "BUSCA NA MEMÓRIA DE LONGO PRAZO — não é documento".
- A `visao_geral` ensina a convenção (`como_buscar`).
- Cada chamada fica no `mcp_log`.

**Ferramentas próprias:** `memoria_buscar`, `memoria_registro`, `memoria_linha_do_tempo` e `memoria_pagina`, todas só de leitura. Aparecem quando o plugin for atualizado.

**O que não muda:**
- As 44 ferramentas de antes ficam idênticas byte a byte (M-01).
- A escrita da v24 (`propor_regra` com `[memória]`) segue 10/10.

## Testes (laboratório: Postgres 16 descartável, dados fictícios, modelo simulado; nada sai da máquina)

| Suíte | Resultado | Arquivo |
|---|---|---|
| SQL (B-01..B-22), inclusive 50 mil mensagens e a volta | 22/22 | `saidas/sql-v18.txt` |
| Núcleo da Joana do Estúdio (N-01..N-09) | 9/9 | `testes/v18.test.mjs` |
| Ponta a ponta da Joana com a v1.8 (velocidade ≤ 15 s) | 12/12 | `saidas/ponta-a-ponta-v18.txt` |
| MCP v25 com a busca respondida pelo Postgres real do laboratório (M-01..M-16) | 16/16 | `saidas/mcp-v25.txt` |
| MCP v25: datas e marcas (I-01..I-04) | 4/4 | `mcp-estudio-v25/testes/datas.test.ts` |
| MCP v25: escrita da v24 (E-02..E-11; o E-01 muda só pelas 4 ferramentas novas, coberto pelo M-01) | 10/10 | `saidas/mcp-v25-escrita-v24.txt` |
| Regressões v16, v17, PTS e monitoramento | sem falha nova | — |
| Checagem de tipos (`deno check`) da função v1.8 e do MCP v25 | limpa | — |

A RC5 já tem 2 falhas, CS-01 e CS-03, também na main `3a314c8`: elas fixam a diferença RC4→RC5, que a v1.6/v1.7 já mudou. Não têm relação com esta entrega.

## Implantação (só com autorização; sem despesa)

1. **Banco:** aplicar `joana_integral_v1_8_busca.sql`. Cria o índice e o carrega uma vez; as fontes não mudam.
2. **MCP:** reimplantar `mcp-estudio` com a entrada pinada em `…/v18/mcp-estudio-v25/index.ts`.
3. **Joana do Estúdio (opcional, separado):** reimplantar `joana-integral-tst` com a função v1.8.

## Volta

| Parte | Como voltar | Efeito |
|---|---|---|
| Banco | `joana_integral_v1_8_busca_volta.sql` | retira porta e índice; memória e decisões intactas (B-22) |
| MCP | reimplantar a entrada da v24 | — |
| Função | reimplantar a v1.7 | — |

## Limites conhecidos

- **Documentos:** o Estúdio guarda só a versão atual; o índice não reconstrói versões anteriores.
- **Regras:** não têm histórico de edição; o índice vê a situação (vigente/revogada) e a data de criação.
- **Busca por sinônimo** ("deploy" × "publicação") depende das palavras do registro. Vetores podem resolver no futuro, com pgvector gratuito, na mesma porta.
- **Conversas antigas do ChatGPT** só entram se tiverem sido transferidas para a memória: não há API para lê-las.
