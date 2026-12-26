# Entregas dos desenvolvedores no Estúdio (D7, 26/12/2026, TSK-20261226-VM2QF1)

**Estado: laboratório.** Nada publicado nem implantado. Base: main `e719b2b`.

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
- Aparecem as ordens `executar` concluídas nos últimos 30 dias, até o teto de 200 ordens da Central.
- Página que depende de arquivos à parte (CSS, script ou imagem com caminho relativo) aparece com aviso, sem esses arquivos.
- Entrega em repositório privado depende do alcance do token que a função já usa. Isso não foi conferido no HML.
- Esta tela não aprova nem publica.

## Testes
    node --test testes/entregas/servidor.test.mjs
    DEPS=<pasta com playwright> node --test testes/entregas/tela.test.mjs
    DENO=<deno> node testes/entregas/funcao-real.mjs      # função de verdade, GitHub real, login e Central simulados
Precisam do commit `6cfc80b` e dos ramos `entrega/*` no clone (`git fetch origin`).

## Publicar (só com ordem do Renato)
1. Implantar a `estudio-painel` v2 (dois arquivos). A tela atual continua igual com ela.
2. Juntar o ramo ao `main`, o que publica a tela.
A ordem inversa também é segura: com a função v1, a tela fica como é hoje.

## Reversão
- Só a tela: tirar do `index.html` a linha de `paineis/estudio-entregas.js`.
- Tudo: `git revert <commit>` (ou `git revert -m 1 <merge>`) e implantar de novo a `estudio-painel` v1 (`index.ts` do main `e719b2b`).
- Não há banco, credencial nem dado gravado para desfazer.
