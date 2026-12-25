# D4 · SOL20-BOTAO-01 · S20-1 e S20-2 da auditoria D3 (solutions-tests 98d7424)

22/12/2026 · ramo `claude/d4-s20-central`, sobre `467dbe4`. Laboratório com Postgres 16 descartável. Nada aplicado no HML, sem merge,
sem publicação, sem despesa. O S20-6 está no ramo `claude/d4-s20-motor` (`joana-estudio-d4/S20-6-PUBLICACAO.md`).

## O que mudou
**S20-1 · entrega em repositório de outro projeto.** Duas barreiras independentes:
1. No passo (`coordenacao/proximo-passo.mjs`): entrega ou parecer que aponta repositório de outro projeto para em
   `entrega-fora-do-projeto` e vai à decisão da Joana. Nem APROVADO nem CORRIGIR seguem. Sem os dados do projeto, também para.
2. Na Central (`sql/d4_projeto_repositorio.sql`): a linha `ENTREGA:` incompatível é recusada na gravação, assim como a ordem de
   auditoria que a citar. Vale para qualquer rota, inclusive o Maestro do D1 e o canal do Estúdio.

| Projeto da tarefa | Repositórios aceitos |
|---|---|
| sol | rf-sistemas/solutions-estudio |
| iap | rf-sistemas/ia-propria-solutions |
| teste | rf-sistemas/solutions-estudio, rf-sistemas/solutions-tests |
| outro (mr, por exemplo) | nenhum |

A lista é escolha do D4 (`pts_hml.d4_repos_do_projeto`): o Registro do D7 não tem esse campo. **A coordenação precisa confirmar.**

**S20-2 · uma ordem ativa por chave** (agente | tarefa | finalidade). Gatilhos na própria tabela de ordens
(`sql/d4_ordem_unica.sql`), portanto em todas as rotas: `emitir`, `emitir_unico`, MCP, painel, ordem do Renato e gravação direta.
Um segundo gatilho cobre reabertura e a ordem superada ou vencida que volta a viver.

## Mudanças de comportamento
- Acabou a exceção de "ordens conhecidas" (M-4). O MCP do D1 ainda oferece o campo; a resposta agora é sempre 409.
- A regra vale também para o Renato. Para trocar uma ordem: cancelar a antiga e emitir a nova.
- Ordem impedida segura a chave até ser cancelada ou reaberta.
- Finalidades diferentes continuam sendo chaves diferentes. Ordem de credencial precisa de `[finalidade: credencial]`.

## Aplicação (só com autorização do Renato)
0. `sql/d4_s20_conferir_antes.sql` (só leitura) mostra chaves com duas ordens ativas. Havendo alguma, o passo 3 se recusa a instalar.
1. `sql/d4_central_seguro.sql`  2. `sql/d4_projeto_repositorio.sql`  3. `sql/d4_ordem_unica.sql`  4. código novo do passo.

O código novo antes do SQL leva toda entrega à decisão (falha fechada).

## Volta
`sql/d4_s20_volta.sql` e o código do passo de `f54473b`. No laboratório o catálogo e os dados ficaram idênticos aos de antes.
Só o S20-1: `d4_projeto_repositorio_volta.sql`. Só o S20-2: `d4_ordem_unica_volta.sql`.

## Verificação (`evidencias/s20/`)
| O que rodou | Resultado |
|---|---|
| `testes/s20.sh`: testes, contraprovas no estado de hoje, instalação e volta | 21 de 21; volta idêntica |
| `testes/s20-mutacoes.mjs`: defeitos plantados | 19 de 19 pegos, mais o controle |
| `testes/rodar.sh`: suíte anterior | passa; 33 de 33 mutações |
| `acionamento-d4/testes/rodar.sh` e `mutacoes.sh` com os SQL novos | 29 de 29; 36 de 36 mutações |
| `testes/suite-d3.sh`: suíte original do D3, sem alterá-la | 0 falhas; DUP-2, ISO-4 e PUB-M5 passam |

Testes antigos que afirmavam a regra velha (exceção de conhecidas, segunda ordem aceita) foram ajustados à nova: `quarta`, `final`,
`v16`, `concorrencia`, e as massas de teste ganharam `projeto` e `repositorios`.

**ISO-4 em dois modos.** Ele grava a entrega errada e mede se o passo a barra. Em `sem-porta` passa: o passo sozinho barra. Em `porta`
aparece vermelho porque a Central recusa a gravação antes (`ENTREGA RECUSADA (S20-1)`), e o teste não espera essa exceção.

## O que continua aberto
- S20-3, S20-4 e S20-5, e o S20-1 dentro do Maestro: código do D1, não alterado. No banco, a barreira 2 já cobre o Maestro.
- O canal do Estúdio (C-3c) não confere repositório por conta própria; depende da barreira 2.
