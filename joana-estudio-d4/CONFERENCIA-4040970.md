# Conferência do commit 4040970 (v5 → v5.1): CV-2, I-1 do D5 e I-2

Pedido da coordenação: conferir os três pontos no `4040970`, corrigir só o que estivesse aberto, provar com contraprovas, preservar a v4
implantada e preparar a evolução segura para a v5. Nada foi aplicado em banco nenhum fora do Postgres 16 descartável. Sem despesa.

## Resultado da conferência

| Item | No 4040970 | Correção v5.1 | Contraprova (`testes/conferencia-4040970.test.mjs`) |
|---|---|---|---|
| **CV-2**: só a própria Joana responde como coordenadora | **aberto.** `responder` e `vincular` aceitavam qualquer chamador do MCP: o login do Renato (papel `renato`) ou nenhum login. O `comentar_demanda` do MCP do D1 grava `por = 'joana'` para qualquer login, e o canal importava tudo como "resposta da Joana". | O banco confere o login do MCP: só `mcp_acessos.papel = 'joana'` e `ativo` (a mesma regra C-05 da Central para emitir ordens) responde, encaminha e passa pela guarda. O comentário por `comentar_demanda` só aparece ao solicitante se o `mcp_log` mostra aquele texto, naquela demanda, pelo login da Joana, em até 2 min. O MCP manda o login da sessão (`loginMcp: uid` no patch). Sem login = 403, nenhuma tarefa é criada. | Mesmas sondas nos dois SQL: no 4040970 o login do Renato e o "sem login" respondem (201) e o comentário dele aparece como da Joana; agora 403 e não aparece. Login desativado = 403. A ferramenta do MCP sem o login falha fechada. |
| **I-1** (D5): funções SQL só do service_role | **parcial.** A porta `public.estudio_joana` já era só do service_role. Mas com os privilégios padrão de uma instalação Supabase, as sequências do esquema ficavam abertas a `anon`/`authenticated` e as funções internas e tabelas ao `service_role`. Não havia conferência. | `revoke` também em sequências, de `service_role` no interno e nos privilégios padrão do esquema. No fim do SQL, uma conferência **aborta a aplicação inteira** (`psql -1`) se sobrar qualquer permissão além da porta ao service_role, inclusive herdada por papel. | Com privilégios padrão simulados: no 4040970 ficam sequências e funções internas expostas; agora só a porta. Uma permissão herdada por papel faz a reaplicação abortar sem mudar nenhuma função. |
| **I-2**: aprovações isoladas por projeto, revisão e demanda | **aberto.** A cadeia C-2 era uma só para todos os projetos: o `anterior` do recibo de um projeto era o hash da decisão de outro, e `seq` e a contagem eram globais. O `idem` era único no banco todo, e o `idemDe` do D6 não tem projeto nem revisão: a mesma DV-001 com o mesmo conteúdo em outra revisão (ou outro projeto) dava **409**. | Uma cadeia por (projeto, revisão, demanda): `seq`, `anterior`, `idem` e a trava contam só dentro dela. O histórico confere e conta só o projeto pedido e aceita filtrar por demanda. A rota recusa (502) qualquer recibo fora do filtro. | No 4040970: 409 na outra revisão e no outro projeto, e o `anterior` vem de outro projeto. Agora: 201, `seq` 1 com anterior zerado, contagem só do projeto. Guarda, histórico e rota isolados. |

A guarda do Maestro já usava (projeto, revisão, demanda) no 4040970. Continua igual.

## Evolução segura v4 → v5.1 (a v4 implantada não é tocada)

`evolucao-v4-v5/ROTEIRO-V5.md`, com conferências só de leitura antes e depois, e volta `sql/d4_joana_estudio_volta_v5_para_v4.sql`.
A volta reaplica byte a byte o SQL da v4 (`9835cf8`, sha256 `604090d1…a95be0`) e apaga só as funções da v5, sem apagar dado.

Ensaio no laboratório (V01–V04):
- sobre uma v4 com dados, a v5.1 não muda nenhuma linha da v4 e mantém o contrato `estudio_joana/4`, que a guarda do Motor implantada confere;
- reaplicar a v5.1 não muda nada;
- a **rota da v4** (de `9835cf8`) continua atendendo sobre o banco v5.1;
- a volta devolve a porta da v4 com o mesmo código, sem perder dado, e a v5.1 pode ser reaplicada;
- Motor, guarda, implantação e wrapper continuam iguais aos da v4.

**Atenção antes de aplicar (passo 0):** o login da Joana no MCP precisa ter papel `joana` em `mcp_acessos`. Sem isso, as respostas dela
deixam de aparecer ao solicitante (é o efeito do CV-2). A conferência `00-conferir-antes-v5.sql` mostra esse número.
