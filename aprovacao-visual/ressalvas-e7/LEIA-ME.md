# D6 · Demanda nº 20 · Ressalvas da etapa 7 (P-04 e R-01 do D5)

Origem: parecer do D5 `43d4556` (liberação da etapa 7, `validacao/d5-etapa7-v14-c37355b/PARECER.md`, ressalvas 1 e 2),
mantidas no parecer da SOL v15 `3619f49` (`validacao/d5-sol-v15-2ffd268/PARECER.md`). Ambas BAIXAS; nenhuma impede a v15.

Base: SOL v15 atual = `main` `f36753f` (v15 `2e85f20` + tela de assinatura do D4). Ramo: `claude/d6-ressalvas-e7`.
A candidata da etapa 8 (`claude/d6-etapa8-v15` @ `ca89a85`), reservada para o D5, **não foi tocada**.

**Conferência prévia com o D7 (sem duplicidade):** nenhum ramo do D7 trata P-04 ou R-01. O `main` ainda tem o
`E.previaSha` antigo e o `reverter.sh v14` só reverte. Os ramos `claude/d7-entrega5`, `d7-etapa7-integracao`, `d7-joana-estudio`,
`d7-isolamento`, `d7-registro-agentes`, `d7-tela-assinatura`, `d7-etapa7-v14`, `d7-v12-correcao-sw` e `d7-integracao-visual` foram conferidos.
O "R-01" que aparece em `ponte/v2` é outro item (nota 141 do D3).

## O que muda

Os arquivos da SOL são do D7, então a mudança vai como **patch** (`sol-v15-ressalvas-e7.patch`, 5 arquivos, +40/−8). Este ramo
só acrescenta esta pasta. A interface aprovada não muda: os botões, os textos e o layout são os mesmos. Só o motivo
mostrado em "Ainda não aprovada (…)" ganhou um caso novo.

### P-04 · prévia sem revalidação do hash depois de falha de rede
| Arquivo (D7) | Mudança |
|---|---|
| `index.html` (e `paineis/previa.html`, gerado por `gerar-previa.mjs`) | Antes de baixar a prévia, `E.previaSha = null`. Resposta HTTP de erro (503 etc.) não vira prévia e mostra "Não consegui abrir a prévia.". Resposta de um carregamento antigo que chega depois de um novo é ignorada (contador `E.previaVez`). |
| `paineis/estudio-aprovacao.js` | Aprovação feita com SHA-256 não vale enquanto a prévia atual não foi conferida (carregando, sem rede, erro). Motivo: "a prévia ainda não foi conferida de novo; se ela não abrir, verifique a conexão". |

Resultado: com queda de rede ou 503, o botão Publicar fica bloqueado e o Motor **não** é chamado. Recarga normal com o mesmo
conteúdo mantém a aprovação (sem regressão). Achado novo, coberto pela mesma correção: na v15, uma resposta antiga que chega
depois da nova revalidava a aprovação e publicava (teste "corrida").

### R-01 · reversão para a v14: imagens grandes e sobras locais
A v14 publicada não pode mudar. A correção é uma **compatibilidade de reversão**, como o `sw-desligar.js` da volta à v11:
- `reversao-v14.js` (D6): só é carregado na v14 revertida.
  - Na janela do Estúdio, a cada abertura (o Sair da v14 recarrega a página), apaga `sol_aprovacao_v1:*` e tudo do
    `sol-d6-armazem` que nenhum estado guardado ainda aponta. Sem nada em uso, apaga o banco inteiro. Também deixa na memória o
    estado de cada pessoa com as imagens e os áudios de volta.
  - No quadro da marcação, a v14 lê o estado já com os conteúdos. Ao guardar, eles voltam a `idb:<id>`, e o localStorage não enche.
    Se o quadro abrir antes da recuperação terminar, a v14 não regrava o estado e o quadro recarrega uma vez.
  - Referência perdida fica como na v14, com aviso no console. Nada é apagado.
- `paineis/reverter.sh v14` (D7, no patch):
  1. reverte primeiro o merge das ressalvas (achado por "ressalvas da etapa 7", sem diferenciar maiúsculas, ou `MERGE_E7R`), porque ele mexe em linhas da etapa 7;
  2. reverte a etapa 7;
  3. cria o commit "compatibilidade de reversão": este arquivo + 1 linha em `index.html` + 1 linha em `aprovacao-visual/prototipo/index.html`.

  `COMPAT_V14=0` volta à v14 pura. `paineis/REVERSAO.md` foi atualizado.

## Como integrar (D7)
```
git apply --check aprovacao-visual/ressalvas-e7/sol-v15-ressalvas-e7.patch
git apply aprovacao-visual/ressalvas-e7/sol-v15-ressalvas-e7.patch
```
- Título do merge com "ressalvas da etapa 7", para o `reverter.sh` achar sozinho. Se for outro título, use `MERGE_E7R=<merge>`.
- A trava M-08 do D7 (`testes/modos`) vai acusar a pasta nova `aprovacao-visual/ressalvas-e7/`. Isso é esperado: inclua a pasta na lista.

## Reversão
- Só as ressalvas: `git revert -m 1 <merge>` ou `git apply -R aprovacao-visual/ressalvas-e7/sol-v15-ressalvas-e7.patch`. O ensaio confere que a SOL volta igual à base.
- Na hora, sem publicar: nada a desligar no aparelho. O P-04 não grava dados novos e o `reversao-v14.js` não roda na v15.

## Testes e ensaio
- `ressalvas-e7.test.mjs`: 10 testes. P-04: queda de rede, 503, sem regressão, corrida, aprovar enquanto carrega. R-01: imagem e áudio na v14 revertida, Sair de A e entrada de B sem sobras, quadro aberto antes da recuperação, volta à v15 sem perda e contraprova na v14 pura.
- `ensaiar-sol-v15-ressalvas.sh [saídas]`, só em laboratório (repositório descartável, sem push, merge nem publicação):
  1. aplica o patch e confere o `previa.html` gerado;
  2. monta um `main` de laboratório com o merge das ressalvas e roda `reverter.sh v14 --executar` (com e sem compatibilidade). Confere as árvores contra a `96ee6e3`;
  3. roda os testes novos, a contraprova do P-04 na base e a bateria do D7 (`testes/etapa7/rodar.sh`) na base e na corrigida. Com `D5=<…/d5-etapa7-v14-c37355b>`, roda também as sondas do D5;
  4. confere a reversão do patch.
- Saídas do último ensaio (`saidas/ensaio.txt`, **ENSAIO OK**):
  - patch aplica sobre `f36753f`; `previa.html` = gerado; `git apply -R` devolve a SOL igual à base;
  - `reverter.sh v14` no main de laboratório: com compatibilidade = 96ee6e3 + 1 arquivo + 2 linhas (+ assinatura do D4, que não é etapa 7);
    `COMPAT_V14=0` = 96ee6e3 (+ assinatura);
  - `ressalvas-e7.test.mjs` **10/10**; contraprova: na base sem o patch, **4 de 5** testes de P-04 falham (inclusive a corrida, que publicava);
  - bateria do D7 (39 suítes) na base e na corrigida: **nenhuma falha nova**. As 2 falhas iguais nas duas são do ambiente:
    `sol-conta` sem `SDK_JS` e `d6-anexos-e2e` A05 sem o ramo do D8. Na corrigida, a M-08 acusa a pasta nova (esperado, ver acima);
  - sondas do D5 (`etapa7-d5.test.mjs`, v14 = revertida com compatibilidade): 11 ok. O "not ok" do P-04 é a asserção do ACHADO
    (`publicou = 1`), que agora dá 0, ou seja, está corrigido. No R-01 do D5, as sobras ficaram vazias (`idb: []`, `ls: []`).
    Nota para o D5: o "quebradas 1" da sonda é o `<img id="anexoImgV">` vazio e escondido da v14, que existe com ou sem etapa 7.
    A imagem grande da marcação é desenhada no canvas: o teste novo confere que ela vem em `data:` e carrega no visor.

## Pendência
- P-08: repetir no aparelho real, com o Renato.
  - Galaxy Tab e Dell: queda de Wi-Fi ao reabrir a prévia aprovada. Esperado: Publicar bloqueado.
  - Reversão em laboratório com prints reais grandes. Esperado: abrem na v14 e somem depois do Sair.
