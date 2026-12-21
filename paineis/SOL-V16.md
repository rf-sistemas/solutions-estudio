# SOL v16: etapa 8 do D6 (demandas visuais) sobre a v15

O que é: a etapa 8 do D6 (`claude/d6-etapa8-v15` @ca89a85) aplicada sobre o main bcf76d9, que já tem a v15, a etapa 7, a tela de assinatura e a Joana ligada só para o Renato.

## O que muda
- `aprovacao-visual/` fica idêntica à ca89a85. São arquivos do D6, sem nenhuma linha do D7. O M-08 aceita a5df514, fc5bddd ou ca89a85.
- `index.html`:
  - ganha 1 linha da ponte do D6 (`demandas-no-estudio.js`, aba "Demandas visuais", atalho Alt+J);
  - numeração 16;
  - a linha da Joana continua igual (`data-ligado="1"`, só `renato.couto`).
- Joana, etapa 7 e tela de assinatura: sem mudança. `joana-estudio-d4/` e `custodia/` ficam iguais ao main.

## C-2 e D4 v5.1
- Em produção a conexão é **simulada**, que é o padrão do D6: nada sai do aparelho, e o C-2 não é usado nem ativado.
- O adaptador do D4 que o D6 copiou (4040970) tem o mesmo blob do **fe1f0a3 (v5.1)**.
- Laboratório com o D4 real (Postgres descartável, `testes/v16/laboratorio-d4-v16.sh`):
  - v5.1 fe1f0a3: **2/2**;
  - v5 4040970: **2/2**.
- Na v5.1 (CV-2), `estudio_responder` exige o login MCP próprio da Joana. O teste do D6 ainda não passa esse login. Só na cópia do laboratório, o script injeta o login fictício da Joana do D4. Essa correção definitiva no teste é do D6.
- Ligar o modo real (`data-conexao="real"`) é decisão do Renato e depende de:
  - SQL v5/v5.1 do D4 no HML (hoje está a v4, que a Joana usa);
  - cliente v5 do D4 em `joana-estudio-d4/`;
  - C-2 no servidor.

## Testes
- D6:
  - núcleo 15/15;
  - e2e 11/11;
  - Estúdio 5/5;
  - lab D4 v5.1 2/2 e v5 2/2.
- SOL:
  - suítes da v15 (`testes/v14/rodar.sh`) verdes;
  - etapa 7 (`testes/etapa7/rodar.sh`) verde;
  - Joana 15/15.
- Saídas em `testes/v16/saidas/`.

## Ressalvas da etapa 7 (D6 b0a0cf8, P-04 e R-01 do D5)
- A pasta `aprovacao-visual/ressalvas-e7/` entra sem alteração. O patch do D6 (`sol-v15-ressalvas-e7.patch`) foi aplicado em 5 arquivos do D7:
  - `index.html` e `paineis/previa.html`: o SHA-256 da prévia é zerado antes de recarregar, erro HTTP não vira prévia e resposta antiga é ignorada;
  - `paineis/estudio-aprovacao.js`: aprovação sem prévia conferida não vale;
  - `paineis/reverter.sh` e `paineis/REVERSAO.md`: compatibilidade de reversão R-01.
- Ajustes do D7 no `reverter.sh`:
  - a busca dos merges usa `--first-parent`;
  - no alvo v14, a Joana (PR nº 13) sai antes da etapa 7.
- O M-08 aceita b0a0cf8.
- Testes:
  - `ressalvas-e7.test.mjs` **10/10**, com a v14 revertida em laboratório a partir da v16 (V14R) e a v14 pura (V14);
  - `reverter.sh v14` a partir da v16 em laboratório:
    - sem a compatibilidade: = 96ee6e3 + tela de assinatura;
    - com a compatibilidade: + 1 arquivo + 2 linhas.

## Reverter
- `git revert -m 1 <merge>`: volta à v15 com a Joana e a tela de assinatura. No laboratório o resultado ficou idêntico ao main bcf76d9.
- Até a v14: `bash paineis/reverter.sh v14 --executar`.

## A-1: telas de gestão com largura 0 a partir de 761 px (achado do D6, claude/d6-acompanhamento-devs)
- O D6 propôs uma correção de 1 linha (`proposta-d7-gestao-largura.patch`), em `paineis/estudio-paineis.js`, `visiveis()`: nas telas sem `.chatcol`, a `#conteudo > .vista` passa a contar como área central.
- O defeito também está na v15 publicada. Lá, "Painel geral", "Desenvolvimento", "Equipe" etc. ficam com 0 px, e o menu ocupa a tela.
- O teste P-15 (`testes/paineis`) cobre todas as telas de gestão, depois a volta ao projeto com a conversa visível e a prévia na mesma largura. Telas usadas: Galaxy Tab deitado (1280×800, toque), Galaxy Tab em pé (800×1280), Dell 1366×768 e 1920×1080. Sem a correção ele falha (`testes/v16/saidas/contraprova-a1-sem-correcao.txt`).
- Capturas: `testes/v16/saidas/a1-painel-geral-*.png`.
