# Resposta vinculada (responde_a) no conector da Joana (D1, ORD-20261225-Q7VSLTZL, TSK-20261223-PYGHAP)

**Situação: laboratório.** Nada foi aplicado, implantado, publicado, mesclado ou ligado. O HML não foi lido.
É um delta sobre a v27 corrigida (`e8b99c1`). Nenhum arquivo da v27, do D4, do ritmo ou do orçamento mudou. Falta a auditoria do D3 e a aprovação do Renato.

## O que muda

Índice novo: `protocolo/joana-integral/v18/mcp-estudio-v28/index.ts`. É a v27 com duas mudanças de código:

1. O módulo `joana-estudio-d4/mcp/joana-estudio.ts` sai do commit `916b55f` e passa ao `9c1c9fed` (main). É o arquivo aprovado no C-3c (`1b25853`), blob `35a2d48b`, sem reescrita.
2. O índice entrega ao módulo o login da sessão (`loginMcp: uid`). Sem isso o banco recusa toda resposta da Joana.

Só o módulo não bastava: a segunda mudança é a dependência que faltava. O resto é cabeçalho e versão (RV-01).

Junto com `responde_a`, o módulo aprovado traz:
- `estudio_responder` com `avulsa`, e `estudio_encaminhar` com `hash_conteudo`, a guarda do Maestro e a reserva contra tarefa dupla;
- quatro ferramentas: `estudio_recebimento`, `estudio_tratar`, `estudio_recebimento_situacao` e `estudio_tempos`. É a primeira que informa o número da mensagem usado em `responde_a`.

As ferramentas passam de 49 para 53. Nenhuma sai (RV-02).

## Pré-requisito no banco

A v28 precisa do SQL do canal **v5.5 + C-3c** (`joana-estudio-d4/sql/d4_joana_estudio.sql`, já no main). Não sei qual versão está no HML: `sql/conferir.sql`, só leitura, responde.

| Banco | Edge | Resultado (RV-08) |
|---|---|---|
| canal v4 | v28 | A resposta é gravada **sem vínculo**; a caixa e o encaminhar dão erro |
| canal v5.5 | v26 no ar ou v27 | **A Joana não consegue responder** nem encaminhar pelo conector (falta o login) |
| canal v5.5 | v28 | Funciona |

Por isso o SQL e a Edge entram na mesma janela, o SQL primeiro. Entre um e outro, as respostas da Joana pelo conector são recusadas, sem gravar nada.
A linha da v26 vem do código: ela usa o mesmo módulo `916b55f` e o mesmo índice nesse trecho. O teste rodou com a v27.

## Testes

`bash resposta-vinculada/testes/rodar.sh` (cerca de 10 s) e o mesmo com `mutacoes`. Node 22, PostgreSQL 16 e deno.

- **8/8** casos: fora de ordem (RV-03), reentrega e três respostas simultâneas (RV-04), avulsa (RV-05), login e guardas (RV-06), encaminhar (RV-07).
- **5/5** defeitos plantados pegos. `deno check` da v28 sem erro.
- Reais: a Edge v28 inteira em Deno, com o módulo baixado do commit fixado, e o SQL do canal. Simulados: o Supabase (login, REST, registro de uso) e o ChatGPT.
- A bateria C-3c do D4 não foi repetida, como a ordem pede.

## Aplicar (só com autorização)

1. Auditoria do D3 neste delta e aprovação do Renato.
2. `sql/conferir.sql`. Se os itens 1 a 3 derem `f`, aplicar antes o SQL do canal pelo `joana-estudio-d4/evolucao-v4-v5/ROTEIRO-V5.md`. Repetir até os 5 darem `t`.
3. Os pré-requisitos da v27 continuam valendo (`operacional-joana/LEIA-ME.md`).
4. Implantar `implantacao/mcp-estudio-entrada.ts` com o commit e atualizar a lista de ferramentas do plugin da Joana.

## Voltar

- No código: descartar este ramo. A v27 fica como estava.
- Implantada: reimplantar a entrada da v27 ou da v26. **Se o SQL do canal v5.5 ficar, a Joana para de responder pelo conector.** Se ele entrou na mesma janela, voltar também com `joana-estudio-d4/sql/d4_joana_estudio_volta_v5_para_v4.sql`. Essa volta é do D4 e não foi testada aqui.

## Limites

1. `estudio_recebimento` e `estudio_tratar` gravam, mas não estão na lista de escritas do orçamento (`operacional-joana/mcp/limite.ts`), que a ordem manda não tocar. Hoje não muda nada: `MCP_ORCAMENTO` está desligado. Incluir as duas antes de ligá-lo.
2. Nessas duas, quem barra outro login é o banco. Em responder e encaminhar, a Edge barra antes, como já fazia.
3. Quem responde sem `responde_a` segue a regra antiga: encerra o que chegou até a hora da resposta.
4. O HML é PostgreSQL 17 segundo o D7; aqui foi o 16.
