# v29: identificação por operação na v28, candidata para auditoria (D1, ORD-20261225-0HD425HF, TSK-20261223-PYGHAP)

**Situação: laboratório.** Nada foi aplicado, implantado, publicado, mesclado ou ligado. O HML não foi lido.

## O que é

Base `066d7a92b3c89e725963406ee69b05373dd90a4b` (v28 + patch `eb1124e`) + o pacote do D8 `901d284936d3cbb742f4a011ba19c9b1f5da6816`, trazido por cherry-pick sem mudança (`617c97d`). O código da v29 está em `5a8cf35dbd01806d38b1da79fc40f8a36888eedb`, que é o commit fixado na entrada.

A v29 é **gerada**: `implantacao/gerar-v29.mjs` roda o encaixe do D8 e acerta o cabeçalho, a `VERSAO` e a origem do `limite.ts`. DL-01 confere que o publicado é igual ao gerado e que v28, patch e pacotes anteriores estão intactos.

**Diferença em relação ao roteiro do D8 (passo 3).** Ele manda editar `operacional-joana/mcp/limite.ts`, que faz parte do patch, e a ordem proíbe alterar o patch. A edição também quebraria dois testes já aceitos: EX-01 (D8) e TR-02 (integração anterior). Por isso a v29 tem o próprio `limite.ts`, com as duas trocas pedidas: `operacao_retomar` entra nas escritas e `REPETE_SEM_DUPLICAR` fica vazio.

| Arquivo em `5a8cf35` | SHA256 |
|---|---|
| `protocolo/joana-integral/v18/mcp-estudio-v29/index.ts` | `8eadc6462534038ed0983f3755c57ade743e17252ad3fa873f380caa72a4bb64` |
| `protocolo/joana-integral/v18/mcp-estudio-v29/limite.ts` | `21c26171e7b221649abaa8d6883797c71f5d48de8db80551369f688b35edba62` |
| `identificacao-operacao/mcp/operacao.ts` (D8) | `abdc6b3dce4e580d5bb78108acfd2cc204336b5b3df46ff2481506cbc8144703` |
| `identificacao-operacao/sql/operacao.sql` (D8) | `8318153bdf5d28296ad636f40ca8e977d187ab88ebe9fce62b6e6812781b5344` |
| `identificacao-operacao/sql/conferir.sql` (D8) | `c275644af75ff5ef6b10c6b2e1818d81d82fb8ce5187dc9993b89eb443d43330` |
| `identificacao-operacao/sql/volta.sql` (D8) | `115c301ff26d6ef72bf188cbce06cfb97f61f9ae49bc069f9d36ba5bff4f66d6` |

## Provas novas

A Edge inteira roda em Deno contra a Central real (SQL e S20) em PostgreSQL 16 descartável. Login, `mcp_log`, GitHub e `/fire` são falsos; identidade e chaves são geradas na hora.

| Pedido da ordem | Prova |
|---|---|
| `ordem_emitir` completa, com chave fictícia | OI-01: número reservado = assinado = gravado; assinatura confere; um acionamento |
| Concorrência | OI-03: 8 conversas juntas, uma ordem |
| Retorno perdido | OI-04 (emissão), OI-05 (conclusão) |
| Retomada | OI-06: texto original e mesmo número; 3 retomadas juntas, uma ordem. OI-07: a execução antiga, solta depois, não emite |
| Códigos antigos sem efeito | OI-08 |
| Guardas preservadas | OI-02, OI-12; RV-03 a RV-07 do canal sobre a v29 (`canal.sh`) |
| Orçamento desligado | OI-13; MC-01 a MC-12 aplicáveis sobre o `limite.ts` da v29 |
| MC-09 e MC-10 ajustados | `limites.sh` |
| Instalar e voltar | OI-15 |

Resultado: OI 15/15, RV 5/5, MC/DL 10/10 e 13 de 13 defeitos plantados pegos. OI-01, 04, 06 e 13 também passam com a Edge baixada do GitHub pelo SHA. As provas do D8 não foram repetidas.

    bash integracao-operacao/testes/rodar.sh         # OI: Node 22, PostgreSQL 16, deno
    bash integracao-operacao/testes/limites.sh       # MC e DL
    bash integracao-operacao/testes/canal.sh         # RV sobre a v29
    bash integracao-operacao/testes/contraprovas.sh

## O que NÃO é "exatamente uma vez"

| Escrita | Gravação e conclusão juntas? | Se a conexão cair entre as duas |
|---|---|---|
| `pts_comentar` sem agente, `pts_criar_tarefa`, `pts_pedir_decisao` | Sim | Vale o que está no banco |
| `ordem_emitir` | Não; número reservado | A ordem é encontrada pelo número; não nasce outra (OI-04 a OI-07) |
| `pts_comentar` para agente | A nota sim, a ordem não | Uma ordem só, mas com resposta errada: achado 1 |
| `registrar_demanda`, `registrar_achado`, `propor_regra`, `comentar_demanda`, `memoria_propor`, `memoria_transferir` | **Não** | Aparece como "sem efeito" mesmo tendo gravado; **retomar duplica**. Provado em `registrar_demanda` (OI-11); nas outras, pela leitura do código |
| `estudio_responder`, `estudio_encaminhar` | Não; proteção do canal | O canal reconhece a repetição, exceto com `avulsa=true` e texto diferente ou `nova=true` (limite do D8, não testado aqui) |

**A comparação é do modelo.** O servidor segura e mostra a lista; quem decide se é a mesma escrita é a Joana. Se ela declarar `distinta_de` para uma ordem que é a mesma e usar outra finalidade, a segunda é emitida (OI-11). Com a mesma finalidade, o S20 recusa.

## Achados para o D8 (não corrigidos: o pacote entrou sem mudança)

1. **Nota para agente com resposta da emissão perdida (OI-10).** A ordem existe, mas a ferramenta responde `ordem: null` e "NÃO desperta o agente", e a operação conclui assim. Não duplica, mas informa errado. Sugestão: antes desse aviso, procurar a ordem pelo número reservado.
2. **Alternância sem saída (OI-14).** `parecidas` omite as já citadas, e `como_seguir` manda usar `distinta_de = parecidas`. Com duas parecidas, quem segue ao pé da letra nunca passa. Não duplica. Sugestão: devolver também as já citadas. Até lá, orientar a Joana a acumular os códigos.
3. **Ordem gravada sem acionamento (OI-04).** Perdida a resposta da emissão, a ordem fica `pendente` e o `/fire` não sai. Aqui não foi provado que algo a acione sozinho; conferir com `central_atividade`.

## Instalar (só com auditoria do D3 e autorização do Renato)

1. Cumprir os pré-requisitos de banco da v28: `resposta-vinculada/LEIA-ME.md` e `operacional-joana/LEIA-ME.md`.
2. Rodar `identificacao-operacao/sql/conferir.sql`: itens 1 a 4 em `t`. Senão, parar.
3. Aplicar `identificacao-operacao/sql/operacao.sql`. Só cria o esquema `joana_op` e `public.joana_operacao`; a Edge no ar não os usa.
4. Rodar `conferir.sql` de novo: 1 a 7 em `t`.
5. Implantar `implantacao/mcp-estudio-entrada.ts` **sem** criar `MCP_ORCAMENTO`. `?saude=1` deve dizer `mcp-estudio v29`.
6. Atualizar a lista de ferramentas do plugin: são 55; entram `operacoes_feitas` e `operacao_retomar`.
7. Orientar a Joana: ler `operacoes_feitas` ao voltar sem memória; acumular os códigos em `distinta_de`; antes de retomar uma escrita não atômica da tabela, conferir se ela já existe.
8. Prova no HML com o ChatGPT real: gravar uma nota, abrir conversa nova e pedir a mesma nota com outras palavras. Esperado: `conferir` e nenhuma nota a mais.

Se a Edge entrar antes do SQL, toda escrita com fila dá erro e nada é gravado; leituras e `ordem_cancelar` seguem (OI-15).

## Voltar

1. Reimplantar a entrada anterior: `integracao-orcamento/implantacao/mcp-estudio-entrada.ts` (v28) ou a que estava no ar. Isso basta; o esquema fica parado.
2. Só depois, se quiser remover tudo: `identificacao-operacao/sql/volta.sql`. Ordens, notas e tarefas ficam; perdem-se os códigos (OI-15).

## Pendente

- **D3:** auditoria desta entrega.
- **D8:** decidir sobre os achados 1 e 2.
- **Renato:** assinatura e autorização para instalar.
- **Não testado:** ChatGPT real e HML real.
