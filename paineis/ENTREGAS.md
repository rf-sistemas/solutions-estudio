# Entregas dos desenvolvedores no Estúdio (D7, 26/12/2026, TSK-20261226-VM2QF1)

**Estado:** a 1.0.0 está publicada (PR nº 25, `c91f753`, função `estudio-painel` v2). A 1.1.0 (função v3, correção da R-1) é laboratório.

## R-1 (parecer do D5): prévia misturava outras ordens
**Causa.** Os arquivos vinham da comparação com o `main`. Quando o ramo nasce de cima de outro ainda não incorporado, isso soma tudo o que está
embaixo: 5 entregas mostravam de 338 a 403 arquivos, com páginas de outras ordens, e acima de 300 o GitHub corta a lista.

**Correção (1.1.0).** A base passa a ser o commit anterior à emissão da ordem (hora registrada na Central), seguindo o primeiro pai. Do que veio
depois, só entram os arquivos tocados por commits que citam a ordem. Commit de outro trabalho ou junção de ramos fica de fora, com aviso na tela.
Se não der para separar, a função recusa e diz por quê. As 5 entregas passam a mostrar 14, 44, 23, 14 e 13 arquivos, nenhuma com HTML.

**Limites.** A hora dos commits é a da máquina de quem fez. Sem nenhum commit citando a ordem, a separação usa só a hora e a tela avisa.
Um arquivo que a ordem alterou aparece inteiro, com o que já havia nele. Continuam abertas R-2, R-3 e R-4 (baixas).

## Causa do 404
As abas Prévia, Código e Arquivos não conheciam as entregas. A aba Código lia sempre `projetos.repo` + `projetos.arquivo` no ramo `main`.
A tarefa TSK-20261226-VM2QF1 é do projeto `teste`, cadastrado com `rf-sistemas/solutions-tests`, que não tem `index.html` no `main`.
A entrega está em outro repositório: `rf-sistemas/solutions-estudio`, ramo `entrega/ord-20261226-h96nm17h`, commit `6cfc80b`.
Trocar o cadastro do projeto só mudaria o erro de lugar: o projeto `teste` aceita dois repositórios, e cada entrega tem ramo e commit próprios.

## Correção
- `supabase/functions/estudio-painel/entrega.ts` (novo) e `index.ts` (v2): ações `entregas`, `entrega` e `entrega_arquivo`, só leitura.
  Repositório, ramo e commit saem da linha `ENTREGA:` da última conclusão da ordem na Central. A tela só manda projeto, ordem e arquivo.
- `paineis/estudio-entregas.js` (novo) e 3 linhas no `index.html`: seletor "Mostrar" e as três abas com a entrega escolhida.
  Com pedido do Motor em andamento ou esperando aprovação, o Motor continua sendo o que abre primeiro.

## Segregação
- O projeto é o da tarefa, lido no registro. Ordem de outro projeto: 404, sem ir ao GitHub.
- O repositório tem de ser aceito para o projeto (espelho de `pts_hml.d4_repos_do_projeto`, do D4; o teste S13 compara com o SQL dele).
- Projeto de cliente não tem entrega: nada é consultado, e as abas ficam como eram.
- O commit tem de estar no ramo declarado, e só abre arquivo que faz parte da entrega.
- A página da entrega roda isolada (`sandbox="allow-scripts"`): não alcança a sessão nem os dados do Estúdio.
- Sem permissão nova: mesmo login de operador, mesmo token do GitHub e operações que a `service_role` já podia executar
  (`pts_central painel`, `pts_api painel_resumo` e `painel_tarefa`).

## Limites
- Aparecem as ordens `executar` concluídas entre as 200 últimas ordens da Central, no máximo de 30 dias.
- Página que depende de arquivos à parte (CSS, script ou imagem com caminho relativo) aparece com aviso, sem esses arquivos.
- Entrega em repositório privado depende do alcance do token que a função já usa. Isso não foi conferido no HML.
- Esta tela não aprova nem publica.

## Testes
    node --test testes/entregas/servidor.test.mjs
    DEPS=<pasta com playwright> node --test testes/entregas/tela.test.mjs
    DENO=<deno> node testes/entregas/funcao-real.mjs      # função de verdade, GitHub real, login e Central simulados
Precisam do commit `6cfc80b` e dos ramos `entrega/*` no clone (`git fetch origin`).

## Publicar a 1.1.0 (só com ordem do Renato)
1. Implantar a `estudio-painel` v3 (`index.ts` e `entrega.ts`, `verify_jwt=false`). Só isso já corrige a mistura na tela publicada.
2. Juntar o ramo ao `main`, o que publica os avisos novos da tela.
As duas ordens são seguras: tela 1.0.0 com função v3 e tela 1.1.0 com função v2 funcionam.

## Reversão
- Da 1.1.0: `git revert -m 1 <merge>` e implantar de novo a `estudio-painel` v2 (`c91f753`). A R-1 volta.
- De tudo: também `git revert -m 1 c91f753` e a `estudio-painel` v1 (`index.ts` de `e719b2b`).
- Só a tela: tirar do `index.html` a linha de `paineis/estudio-entregas.js`.
- Não há banco, credencial nem dado gravado para desfazer.
