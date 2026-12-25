# Roteiro de integração para o D1

Base: v28 `167d059` + patch `eb1124e` + este ramo (`claude/d8-identificacao-por-operacao`). Nada aqui autoriza aplicar: os passos 5 e 6 dependem da auditoria do D3 e da aprovação do Renato.

## 1. Trazer o código

Num ramo do D1 que já tenha a v28:

    git fetch origin claude/d8-conexao-fora-do-orcamento claude/d8-identificacao-por-operacao
    git cherry-pick eb1124e          # pule se o patch de conexões já entrou
    git cherry-pick origin/claude/d8-identificacao-por-operacao
    (cd identificacao-operacao && sha256sum -c SHA256SUMS)

O segundo commit só cria a pasta `identificacao-operacao/`, então não conflita.

## 2. Gerar o índice novo

    node identificacao-operacao/implantacao/encaixe-v28.mjs protocolo/joana-integral/v18/mcp-estudio-v29/index.ts --repo
    deno check protocolo/joana-integral/v18/mcp-estudio-v29/index.ts

O script lê a v28 e não a altera. Se algum trecho tiver mudado, ele para com erro. Depois, acertar à mão o cabeçalho e a `VERSAO`. O que ele troca:

| Trecho da v28 | Fica |
|---|---|
| `const reg =` | `regBase`, envolvido por `comOperacao` |
| `pts(acao, p)` | com operação, chama `joana_operacao` (`op: "pts"`) |
| `pts_criar_tarefa`, `pts_pedir_decisao`, `pts_comentar` | passam a operação para `pts` |
| `pts_comentar` com `para` | a nota é um passo; a ordem usa o número reservado |
| `emitirAssinada` e `ordem_emitir` | aceitam e usam o número reservado |

As ferramentas passam de 53 para 55: entram `operacoes_feitas` (leitura) e `operacao_retomar` (escrita).

## 3. Ajustar o orçamento

Em `operacional-joana/mcp/limite.ts`, só tem efeito com `MCP_ORCAMENTO` ligado, mas deve entrar junto:

    OUTRAS_ESCRITAS: acrescentar "operacao_retomar"
    REPETE_SEM_DUPLICAR: deixar []   (a regra antiga engole por até 10 min a nota repetida de propósito)

Nos testes do D1: MC-10 passa a ler o índice v29 e `identificacao-operacao/mcp/operacao.ts`; MC-09 passa a esperar que nada seja engolido. A resposta `conferir` conta como uma escrita no orçamento.

## 4. Testar

    bash identificacao-operacao/testes/rodar.sh              # banco e Edge
    CONTRAPROVA=1 bash identificacao-operacao/testes/rodar.sh

Mais as suítes do D1 (`operacional-joana` e `resposta-vinculada`). Falta e é do D1: uma `ordem_emitir` completa em laboratório com chave fictícia, conferindo que `ordem_id` = número reservado.

## 5. Aplicar no banco (só com autorização)

1. `sql/conferir.sql`: itens 1 a 4 em `t`.
2. `sql/operacao.sql`. É uma transação; cria só o esquema `joana_op` e `public.joana_operacao`. A Edge no ar não usa nenhum dos dois, então nada muda ainda.
3. `sql/conferir.sql` de novo: 1 a 7 em `t`.

## 6. Implantar a Edge (só com autorização)

1. O SQL vem **antes**. Sem ele, toda escrita com fila dá erro e nada é gravado.
2. Os pré-requisitos da v27 e da v28 continuam valendo.
3. Implantar a entrada com o commit integrado e atualizar a lista de ferramentas do plugin da Joana.
4. Orientar a Joana: "Ao voltar sem memória e antes de escrever, leia `operacoes_feitas`. Mande em `apos` a `ultima`. Se vier `conferir`, compare você mesma; não pergunte à pessoa."
5. Em homologação, com o ChatGPT real: gravar uma nota, abrir conversa nova e pedir a mesma nota com outras palavras. Esperado: `conferir` e nenhuma nota a mais.

## 7. Voltar

1. Reimplantar a entrada anterior. Isso já basta; o esquema fica parado.
2. Para remover tudo: `sql/volta.sql`, **depois** do item 1. Notas, tarefas e ordens ficam; perdem-se só os códigos.

## Antes de ampliar

O limite 3 do `LEIA-ME.md` vale decisão do D1: levar demanda, achado, regra e memória para dentro da mesma transação, ou orientar a Joana a conferir antes de retomar essas escritas.
