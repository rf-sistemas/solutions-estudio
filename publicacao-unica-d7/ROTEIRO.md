# Publicação única da interface e roteiro sobre a Central v2.14-d3 (D7)

**Situação: preparado em laboratório, 25/12/2026. Nada foi publicado, implantado, ativado ou assinado.** Não juntar este ramo ao `main` sem ordem do Renato: a junção publica o Estúdio.

## 1. A publicação

Ramo `claude/d7-publicacao-unica`, a partir do `main` `9c1c9fe`. Três commits, um por peça; cada um sai sozinho.

| Peça | Origem, sem mudança | Como fica |
|---|---|---|
| Painel do D6 | `2d9d78a` | desligado: a linha do `index.html` não recebe `data-operacional` |
| Alertas da vigia (D8), só a tela | `9cc23f9` | `data-ligado="0"` |
| Tela da coordenação (D7), só o que a página usa | `668f42d` | `data-ligado="0"` |

O `index.html` ganha 6 linhas e não perde nenhuma. O aviso de ordem concluída (PIL-03) continua ligado.

**O que muda mesmo com tudo desligado**, só na tela "Acompanhamento D1–D8", que já está no ar:

- O sinal dos ramos passa a ler a lista de ramos do GitHub. Na primeira abertura em cada aparelho são até 18 leituras (a lista, as criações e até 16 datas); depois, 1 por atualização mais os ramos que mudaram. O GitHub aceita 60 por hora sem login.
- Os textos de espera, retomada e ordem vencida do D6 valem também nas leituras de hoje.

Se nem isso puder mudar agora, o commit 1/3 sai sozinho (PU-05).

Trocar a versão de uma peça: refazer o commit dela e trocar o SHA em `ORIGEM`, em `testes/interface.test.mjs`. O PU-01 acusa qualquer diferença.

## 2. O que a v2.14-d3 muda no roteiro

A Central no ar é a `pts-hml v2.14-d3`: a v2.13 mais o canal direto do D3. Duas entregas foram feitas sobre a v2.13:

- a rota do painel do D1 (`1e59dea`, "v2.13.2"), e a volta dela, que reimplanta a v2.13;
- a execução de D4 a D8 (`ef74a75`, `aplicar.py edge`).

**Implantar a `1e59dea` como está, ou a volta dela, apaga o canal direto do D3** (CP-03: `/pts/v1/d3/publico` e o registro da chave passam a 404). O LEIA-ME do D1 já manda parar se a versão não for a v2.13.

**Saída, a cargo do D1:** entregar a rota sobre a v2.14-d3, com as mesmas 3 linhas, e passar pelo D3. `central/montar.sh` mostra que cabe: a soma é a v2.14-d3 byte a byte mais as 3 linhas, a rota responde e 84 respostas das rotas atuais ficam iguais. As linhas entram por âncora; pelo número da linha elas caem no bloco errado e a rota dá 404.

**A volta passa a ser a v2.14-d3**, pronta para reimplantar em `solutions-tests` `bf70796`, pasta `homologacao/od016/fonte-central-v2.14-d3-20261225/funcao` (10 arquivos, com hashes). `central/montar.sh` monta a mesma coisa (pasta `base`). O arquivo é idêntico ao que está no ar (hashes em `central/SHA256SUMS`).

## 3. Antes de começar

1. Pareceres do D3 que faltam (seção 7) e assinatura do Renato citando os commits e hashes.
2. Nenhuma janela aberta e nenhuma ordem em andamento.
3. `GET /pts-hml/saude` responde `pts-hml v2.14-d3`. **Outra versão: parar.**
4. Conferências "ANTES" do `ROTEIRO-CONJUNTO.txt` do D4 (`8712f73`), inclusive `conferir_c8.sql` com as linhas 1 a 7 em `t`. Guardar a saída.
5. Guardar o código e as configurações atuais de cada função que será trocada: `pts-hml`, `mcp-estudio`, `mcp-eventos-prova` e `estudio-joana`.

## 4. Instalar, tudo desligado

Um passo por vez. Parar na primeira recusa.

| Etapa | O que entra | Conferir |
|---|---|---|
| A. Banco, 01 a 19 | `8712f73:integracao-comunicacao-d4/ROTEIRO-CONJUNTO.txt` | `conferir_conjunto.sql` todo em `t`, com a linha da passkey; linha 13 em `t`; `conferir_c8.sql` de novo |
| B. Banco, 20 a 22 | `ROTEIRO-UNICO.txt` | `correcao-operacao/sql/conferir.sql`, 1 a 6 em `t` |
| C. Edge `mcp-estudio` v31 | `2e536f5:composicao-v31/implantacao/mcp-estudio-entrada.ts` | `?saude=1` diz v31. **Logo depois de B.** A v31 já contém a v28 que o roteiro do D4 pede; não implantar a v28 no meio |
| D. Banco, 23 | `limites.sql` do D1 | `painel-operacional/sql/conferir.sql`: nenhuma linha em `f` |
| E. Edge `pts-hml` | v2.14-d3 + rota do painel, **na versão nova do D1** | `/saude` com a versão nova; rota 401 sem login; `/pts/v1/d3/publico` continua respondendo ao D3 |
| F. Banco, 24 e 25 | vigia e alertas | agenda sem tarefa nova |
| G. Edges dos alertas | `avisos-vigia-tablet` e o `mcp-eventos-prova` com o evento da vigia (roteiro do D8, passo 4) | `?saude=1` com `chaves: true` |
| H. Tela | juntar este ramo ao `main` | Estúdio abre igual; "Hoje" e a conversa sem mudança; nenhum bloco novo |

A tela não depende do servidor enquanto estiver desligada, então H pode ser adiantada ou adiada.

O cadastro e as rotinas de D4 a D8 não estão aqui: seguem o roteiro da operação contínua, depois deste. Lá, a peça `edge` também tem de ser aplicada sobre a v2.14-d3 (montagem `ambas`, CP-01 a CP-04).

## 5. Ligar, um por vez, cada um com ordem do Renato

| Ordem | O que liga | Como | Exige |
|---|---|---|---|
| 1 | Ritmo | `ligar.sql` (L1) | A |
| 2 | Painel do D6 | `estado-operacional.patch` na linha do Acompanhamento e publicar | D, E, H |
| 3 | Vigia | `vigia_ligar.sql` | F |
| 4 | Alertas | `avisos_vigia_ligar.sql`, depois `data-ligado="1"` e publicar | 3, G |
| 5 | Comunicação contínua | L3 do D4 | as três condições do parecer do D3 `e96cbd7` |
| 6 | Coordenação | L2 do D4, a rota nova na `estudio-joana` e `data-ligado="1"` na porta | D3 e D6 no `668f42d`; ensaio com a passkey real |

Se o painel for ligado antes da rota, ele avisa e segue com as leituras de hoje, sem erro (PU-04).

Quando o `MCP_ORCAMENTO` for ligado, aplicar junto `vigia_orcamento.sql` com o mesmo texto.

O passo CN-2 do D4 (`701eacf`) é opcional, vem depois dos 19, tem autorização própria e não foi ensaiado nesta soma. Se entrar, sai antes deles na volta.

## 6. Voltar

Desligar primeiro, na ordem inversa da seção 5. Fechar a janela e suspender a proposta em vigor.

1. **Tela.** Só uma peça: `git revert` do commit dela (no painel, com `-m 1`). Tudo: reverter a junção. O site volta a ser o `9c1c9fe`.
2. **Edges dos alertas**, depois os passos **25 e 24**.
3. **Edge `pts-hml`: voltar para a v2.14-d3**, nunca para a v2.13. Depois, passo **23**.
4. **Edge `mcp-estudio`**: a v26 guardada na seção 3. Depois, passos **22, 21 e 20**.
5. Passos **19 a 01**, pela terceira coluna do D4. No 15, só a `c67812e`. Nunca usar `CASCADE`.
6. `conferir_c8.sql`: 1 a 7 em `t`.

**O banco não barra a volta fora de ordem** (BU-11): ele aceita tirar a P-1 com a v31 instalada, a vigia com os alertas e a leitura da Joana com o painel. Só esta sequência protege.

**A v26 é o que está no ar hoje, já sobre o canal v5.5** (lido no HML em 25/12, só leitura). Segundo o D1, nessa combinação a Joana não consegue responder nem encaminhar pelo conector do ChatGPT; a v31 resolve. Voltar para a v26 devolve essa limitação. Para desfazer só a parte nova da v31, parar na v30.1 ou na v29, conforme o LEIA-ME da v31.

## 7. O que falta para poder instalar

| Falta | De quem |
|---|---|
| Rota do painel refeita sobre a v2.14-d3 | D1 |
| Conferir LV-T3 e os dois ajustes finais do painel (`2d9d78a`) | D5 |
| Conferência visual do `668f42d` | D6 |
| Auditoria: rota nova do D1, v31 `2e536f5`, vigia `ef74a75`, alertas `9cc23f9`, `668f42d` e este ramo | D3 |
| Assinatura, com os hashes finais | Renato |

O D8 já entregou os textos dos avisos novos e a validação com a `ef74a75` (`9cc23f9`); a tela dele não mudou desde o `0d7bad7`.

Já aprovados pelo D3: `8712f73` (com o CN-1 corrigido) e `c67812e`.

## 8. Provas

| Conjunto | Resultado | Arquivo |
|---|---|---|
| Interface no Chromium, `main` × ramo (PU) | 5 de 5 | `evidencias/interface.txt` |
| Central v2.14-d3 com a rota, Edge inteira em Deno (CP) | 4 de 4 | `evidencias/central.txt` |
| Banco, passos 01 a 25, ida e volta, PostgreSQL 17.12 (BU) | 12 de 12 | `evidencias/banco-pg17.txt` |

```
node --test publicacao-unica-d7/testes/interface.test.mjs
DENO=<deno 2.9.10> bash publicacao-unica-d7/testes/central.sh <clone do solutions-tests>
TESTS=<clone do solutions-tests> DENO=<deno> PGBIN=<bin do PostgreSQL 17> bash publicacao-unica-d7/testes/banco.sh
```

**Limites.** Login, GitHub e servidor simulados na interface. A Central foi montada na bancada do D1, em PostgreSQL 16. O ensaio do banco não inclui o C-8, provado antes com a `c67812e`. Não testado: HML, passkey, tablet e ChatGPT reais. As suítes já aprovadas de cada autor não foram repetidas.
