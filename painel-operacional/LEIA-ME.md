# Rota do painel operacional (D1, ORD-20261225-G1LBNYQK, TSK-20261223-PYGHAP)

**Situação: laboratório.** Nada foi aplicado, implantado, publicado ou ligado. O HML não foi lido. Falta a auditoria do D3 e a aprovação do Renato.

É a rota que faltava para o painel do D6 (`857bb3a`): `GET /pts/v1/painel/operacional`, na `pts-hml`.
Ela devolve o documento `JOANA-OPERACIONAL/2` da função `public.joana_operacional` (`e8b99c1`).

## O que entra

- `edge/index.ts`: a `pts-hml` v2.13 (`0011b75`) com 3 linhas novas (import, comentário e rota) e a versão `v2.13.1`. Os quatro arquivos vizinhos vêm de `0011b75`, por endereço fixo.
- `edge/rota-operacional.ts`: parâmetros, chamada, projeção e erros.
- `implantacao/pts-hml-entrada.ts`: a entrada para implantar.

Não há SQL novo. MCP, orçamento do D8, coordenação do D4, painel do D6, integração do D7 e credenciais não foram alterados.

## Contrato

| Item | Regra |
|---|---|
| Acesso | O mesmo de `/pts/v1/painel/central`: login de operador ativo, conferido antes de tudo |
| `cursor` | Opcional e opaco. Volta como veio na leitura anterior |
| `tarefas` | Opcional. Até 5 códigos `TSK-…`, separados por vírgula |
| Banco | Uma chamada de leitura, com a `service_role`, só no servidor |
| Saída | Lista fechada de campos e limpeza de texto: as mesmas do MCP v27, importadas por commit |

| Resposta | Quando | O que o painel do D6 faz |
|---|---|---|
| 200 | documento | soma as novidades |
| 400 | cursor, tarefa ou parâmetro fora do contrato | recomeça sem cursor |
| 401, 403 | sem login, login inválido, ou login que não é de operador ativo | para e usa as leituras de hoje |
| 429 | limite por minuto que já existe | tenta na próxima atualização |
| 501 | função ausente ou sem permissão | para e usa as leituras de hoje |
| 503 | banco ocupado ou fora | tenta na próxima atualização |
| 500, 502 | erro inesperado, ou formato desconhecido | tenta na próxima atualização |

Nenhuma mensagem do banco sai na resposta nem no registro de chamadas; lá fica só o código do erro.

## Provas

`testes/rodar.sh` (cerca de 25 s) e `testes/mutacoes.sh`. Precisam de Node 22, PostgreSQL 16, Chromium e deno (`DENO=<caminho>`).

- **9/9** com a Edge inteira em Deno e a Central real da bancada (RO-01 a RO-09).
- **2/2** no Chromium: o painel do D6, sem alteração, lendo pela rota (NV-01 e NV-02).
- **20/20** defeitos plantados pegos.
- Testes do próprio D6 em `857bb3a`: **23/23** no núcleo e **7/7** no navegador.

| Critério da ordem | Prova |
|---|---|
| Contrato do D6 funciona | RO-01, RO-04, RO-05, NV-01 |
| Acesso autorizado e negado | RO-01, RO-02 |
| Páginas e dados antigos | RO-04 (155 fases, 60 abertas de até 100 h, resposta perdida), RO-05 (leitura velha, cursor de outro banco) |
| Sem exposição | RO-06, RO-07 |
| Sem escrita e sem consulta redundante | RO-01, RO-08 |
| Sem regressão | RO-09: 30 respostas iguais às da v2.13 |
| Reversão limpa | RO-09: sem as linhas da rota, o arquivo é a v2.13 byte a byte |

Simulados: o login do Supabase, o PostgREST, a tabela `public.operadores`, o disparo das rotinas, o tempo e, no navegador, as demais leituras do Estúdio e o GitHub.

## Instalar (só com autorização)

1. Auditoria do D3 e aprovação do Renato, citando o commit e o `SHA256SUMS`.
2. Conferir que `/pts-hml/saude` responde `pts-hml v2.13`. **Se for outra versão, parar:** esta entrega parte da `0011b75`, que os registros do repositório dão como a que está no ar; não conferi no HML.
3. Instalar antes a função do banco, pelo roteiro de `e8b99c1` (`operacional-joana/LEIA-ME.md`). Sem ela a rota responde 501 e o resto segue igual.
4. Implantar `implantacao/pts-hml-entrada.ts` com o commit aprovado, mantendo as configurações atuais da função. `/saude` deve responder `v2.13.1`.
5. Conferir: sem login, 401; com o login do operador, 200 e `"v":"JOANA-OPERACIONAL/2"`.
6. O D7 liga o atributo `data-operacional` no Estúdio, pelo pacote do D6.

## Voltar

1. Tirar o atributo `data-operacional`, se já estiver ligado. O painel volta às leituras de hoje. Mesmo sem este passo, ele recebe 404 e faz isso sozinho.
2. Reimplantar `supabase/implantacao/pts-hml-v2.13/index.ts`. Esta rota não deixa nada no banco.

## Limites

1. Como toda rota da `pts-hml`, cada chamada conta no limite por minuto e grava uma linha no registro de chamadas. Os dados da Central não mudam (RO-08).
2. Outra versão da `pts-hml` ainda não implantada (por exemplo a v2.14 da F2) precisa receber as mesmas 3 linhas; implantar uma apaga a outra.
3. `desde` e `abertas_apos` existem na função, mas a ordem não os pediu: aqui são recusados com 400. Das ordens abertas, o painel recebe a primeira página (40) e o total.
4. O `deno check` acusa um erro de tipo na função `sha256`, que já existe na v2.13. Não mexi, e não impede a execução.
5. O HML é PostgreSQL 17, segundo o D7; aqui foi o 16. Não testado no Galaxy Tab nem no Dell reais.
