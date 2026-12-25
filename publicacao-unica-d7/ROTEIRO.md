# Publicação única da interface e roteiro sobre a Central v2.14-d3 (D7)

**Situação: preparado em laboratório, 25/12/2026. Nada foi publicado, implantado, ativado ou assinado.** Não juntar este ramo ao `main` sem ordem do Renato: a junção publica o Estúdio.

> **O ritmo da Central é homologado primeiro, sozinho**, pelo [`ROTEIRO-RITMO.md`](ROTEIRO-RITMO.md) (pedido do Renato, 25/12). Ele não depende de nada daqui. Este roteiro vem depois e **não repete** os passos 04, 05 e 06 do banco nem o ligar do ritmo.

## 1. A publicação

Ramo `claude/d7-publicacao-unica`, com o `main` `88d94fd` dentro. Quatro peças; cada uma sai sozinha.

| Peça | Origem, sem mudança | Como fica |
|---|---|---|
| Painel do D6 | `0002299` (R-1 fechada pelo D5) | modo operacional desligado: a linha do `index.html` não recebe `data-operacional` |
| Alertas da vigia (D8), só a tela | `33580e0` | `data-ligado="0"` |
| Tela da coordenação (D7), só o que a página usa | `668f42d` | `data-ligado="0"` |
| Tela do Maestro (D7) na rota nova do D4 | `f26620b`; clientes do D4 `8c5430d`, cópia exata | publicada e **inerte até o passo 08** |

O `index.html` ganha 7 linhas e não perde nenhuma. A `homologacao.html` ganha uma linha e o retorno do login para a tela do Maestro. O aviso de ordem concluída (PIL-03) continua ligado.

**O que muda mesmo com tudo desligado:**

- "Acompanhamento D1–D8": na primeira abertura em cada aparelho são até 18 leituras do GitHub; depois, 1 por atualização mais os ramos que mudaram. O limite é de 60 por hora sem login. Os textos de espera e retomada do D6 valem também nas leituras de hoje.
- Ao tocar em Aprovar ou Publicar, a página pergunta antes à Central se a decisão nova está instalada. Se não estiver, ou sem resposta em 5 segundos, segue o caminho de hoje.

Trocar a versão de uma peça: refazer o commit dela e o SHA em `ORIGEM`, em `testes/interface.test.mjs`. O PU-01 acusa qualquer diferença.

## 2. A tela do Maestro e o passo 08

O passo 08 (`d4_decisao_segura.sql`) fecha o caminho atual de aprovar e publicar. Por isso a função, a credencial e a tela entram **antes** dele.

- A tela é a aprovada pelo Renato no Tab S9, com as mesmas etapas e botões. Saem a faixa de prévia e o quadro de simulação; a folha de assinatura mostra também a tarefa e a demanda.
- **Quem troca o caminho é o banco.** Com o 08 instalado, Aprovar e Publicar, no Estúdio e no Painel de Homologação, abrem a tela nova. Desfeito o 08, voltam ao caminho antigo. Nenhum dos dois pede outra publicação (MR-01, MR-02, MR-07).
- Rejeitar e Cancelar continuam no Painel, pelo caminho de hoje (MR-08).
- **Tarefa sem tela** (banco, função, documento) usa outra rota do D4, a `DECISAO-TECNICA/1`, que não tinha tela. Sem ela, essas tarefas parariam no passo 08. A página mostra o relatório montado pela Central no lugar da comparação. Esta parte e o formulário abaixo são novos: **o Renato ainda não viu**.
- Endereço: `assinatura-maestro/central.html?tarefa=TSK-…&demanda=DM-…&tela=pasta/arquivo.html&largura=1280`, ou `relatorio=pasta/arquivo.json`. Nomes de tarefa, demanda, tela e largura confirmados pelo D8, que ainda não gera o link. Sem ele, a página pede três campos na primeira decisão e depois os lembra naquele aparelho.
- A Central recusa tela com script. O `index.html` e a `homologacao.html` não podem ser aprovados por essa rota como estão (aviso do D8).

**A Central continua com o canal direto do D3.** A função a implantar é a `completa` de `central/montar.sh`: a v2.14-d3 que está no ar, mais a rota do painel (D1 `01a09cb`, apta pelo D3) e a rota do Maestro (D4 `8c5430d`). A volta é sempre a v2.14-d3, em `solutions-tests` `bf70796`, nunca a v2.13 nem a v2.13.2 de `1e59dea`, que apagam o canal.

## 3. Antes de começar

1. Pareceres e definições que faltam (seção 7) e assinatura do Renato citando os commits e hashes.
2. Nenhuma janela aberta e nenhuma ordem em andamento.
3. `GET /pts-hml/saude` responde `pts-hml v2.14-d3`. **Outra versão: parar.**
4. Ritmo homologado e intacto: `ad4908c:ritmo-central/sql/conferir.sql`, itens 9 e 10, e `2b9e43f:conjunto-p1-ritmo/sql/conferir.sql`, itens 1 e 8, em `t`.
5. Conferências "ANTES" do `ROTEIRO-CONJUNTO.txt` do D4 (`8712f73`), menos as do passo 04, já instalado; inclusive `conferir_c8.sql` com as linhas 1 a 7 em `t`. Guardar a saída.
6. Guardar o código e as configurações atuais de `pts-hml`, `mcp-estudio`, `mcp-eventos-prova` e `estudio-joana`.
7. Listar as tarefas que aguardam aprovação. As que não têm entrega e parecer do D3 registrados não poderão ser aprovadas depois do 08: só rejeitar, cancelar ou entregar de novo.

## 4. Instalar

Um passo por vez. Parar na primeira recusa.

| Etapa | O que entra | Conferir |
|---|---|---|
| 1. Edge `pts-hml` | `completa`, 14 arquivos, `verify_jwt` desligado como hoje | `/saude` diz `pts-hml v2.14-d3.1-m1`; `/pts/v1/d3/publico` responde ao D3; aprovar segue pelo caminho atual |
| 2. Credencial | o Renato cria o segredo `D4_GITHUB_LEITURA`, só leitura, conforme `8c5430d:rota-aprovacao-d4/CREDENCIAL-GITHUB.md` | etapa 3 |
| 3. Prontidão | nada: `GET /pts/v1/maestro/pronto` com o login do Renato | `pode_instalar_banco: true`. **Senão, parar aqui** |
| 4. Tela | juntar este ramo ao `main` | o Estúdio abre igual; `central.html` diz que a aprovação nova ainda não está instalada; Aprovar segue pelo caminho atual |
| 5. Banco, 01 a 03 e 07 a 19 | `8712f73:integracao-comunicacao-d4/ROTEIRO-CONJUNTO.txt`, **pulando 04, 05 e 06** (já homologados) | `conferir_conjunto.sql` em `t`, menos a linha `pts_custodia(text,jsonb)`, que vem `f` por exceção aceita; nesse caso rodar a conferência do parecer `82aab1b` do D3, que tem de dar `t`. Linha 13 em `t`; `conferir_c8.sql` de novo |
| 6. Prontidão de novo | `config.d4_sites` e `config.d4_publicadores`, conforme a definição da seção 7 | `/pronto` responde `pronto: true`; Aprovar abre a tela do Maestro |
| 7. Banco, 20 a 22 | `ROTEIRO-UNICO.txt` | `correcao-operacao/sql/conferir.sql`, 1 a 6 em `t` |
| 8. Edge `mcp-estudio` v31 | `2e536f5:composicao-v31/implantacao/mcp-estudio-entrada.ts` | `?saude=1` diz v31. **Logo depois da 7.** Não implantar a v28 no meio |
| 9. Banco, 23 | `limites.sql` do D1 | `painel-operacional/sql/conferir.sql`: nenhuma linha em `f` |
| 10. Banco, 24 e 25 | vigia `00b87bf` e alertas `33580e0` | agenda sem tarefa nova |
| 11. Edges dos alertas | `avisos-vigia-tablet` e o `mcp-eventos-prova` com o evento da vigia (roteiro do D8, passo 4) | `?saude=1` com `chaves: true` |

A vigia `00b87bf` não instala por cima da `ef74a75`: se a antiga estiver no banco, tirar antes. No HML, na leitura de 25/12, não havia nenhuma.

O cadastro e as rotinas de D4 a D8 seguem o roteiro da operação contínua, depois deste. Lá a função é a montagem `execucao`, que também mantém o canal do D3 (MR-09).

## 5. Ligar, um por vez, cada um com ordem do Renato

| Ordem | O que liga | Como | Exige |
|---|---|---|---|
| 1 | Painel do D6 | `estado-operacional.patch` na linha do Acompanhamento e publicar | etapas 1, 4 e 9 |
| 2 | Vigia | `vigia_ligar.sql` | etapa 10 |
| 3 | Alertas | `avisos_vigia_ligar.sql`, depois `data-ligado="1"` e publicar | 2 e etapa 11 |
| 4 | Comunicação contínua | L3 do D4 | as três condições do parecer do D3 `e96cbd7` |
| 5 | Coordenação | L2 do D4, a rota nova na `estudio-joana` e `data-ligado="1"` na porta | D3 e D6 no `668f42d`; ensaio com a passkey real |

O ritmo já está ligado desde a homologação dele. A tela do Maestro não está nesta lista: ela passa a valer com o passo 08.

Quando o `MCP_ORCAMENTO` for ligado, aplicar junto `vigia_orcamento.sql` com o mesmo texto. A volta da vigia apaga esses números; ao reinstalar, aplicar de novo.

O passo CN-2 do D4 (`701eacf`) é opcional, tem autorização própria e não foi ensaiado nesta soma. Se entrar, sai antes dos 19 na volta.

## 6. Voltar

**Na decisão do Maestro, o banco sai primeiro; a tela e a função, depois.** Voltar só a função com o passo 08 instalado deixa todos sem aprovar e publicar.

Desligar primeiro, na ordem inversa da seção 5. Fechar a janela e suspender a proposta em vigor. Não voltar com publicação iniciada e ainda sem comprovação.

1. **Edges dos alertas**, depois os passos **25 e 24**.
2. Passo **23**. A rota do painel passa a responder 501, sem efeito com o painel desligado.
3. **Edge `mcp-estudio`**: a v26 guardada na seção 3. Depois, passos **22, 21 e 20**.
4. Passos **19 a 07** e **03 a 01**, pela terceira coluna do D4. O ritmo (06, 05 e 04) fica como homologado; só sai por decisão própria, no fim, pelo `ROTEIRO-RITMO.md`. No 15, só a `c67812e`. Nunca usar `CASCADE`. Desfeito o 08, aprovar e publicar voltam na hora ao caminho antigo.
5. `conferir_c8.sql`: 1 a 7 em `t`.
6. **Tela**, se for preciso. Só uma peça: `git revert` do commit dela (o painel são duas junções, com `-m 1`: a "1/4 (troca)" e a "1/3"). Tudo: reverter a junção.
7. **Edge `pts-hml`: voltar para a v2.14-d3** (`bf70796`, 10 arquivos). Conferir `/saude` e `/pts/v1/d3/publico`.
8. O Renato apaga o segredo `D4_GITHUB_LEITURA` e revoga o token.

Para desfazer só a decisão nova, tirar os passos na ordem até o 08 e parar ali: a tela e a função podem ficar.

**O banco não barra a volta fora de ordem** (BU-11): aceita tirar a P-1 com a v31 instalada, a vigia com os alertas e a leitura da Joana com o painel. Só esta sequência protege.

A v26 é o que está no ar hoje, já sobre o canal v5.5. Segundo o D1, nessa combinação a Joana não responde nem encaminha pelo conector; a v31 resolve e voltar para a v26 devolve a limitação.

## 7. O que falta para poder instalar

| Falta | De quem | Trava |
|---|---|---|
| **O D1 registra o início e o fim da publicação** (decisão do Renato, 25/12), pelas regras de `8c5430d:decisao-segura-d4/CONTRATO-RETIRADA.md`, seção 4. Falta confirmar o emissor dele para `d4_publicadores`, permissão que depende do Renato, e o endereço para `d4_sites` | D1 confirma; Renato autoriza | passo 08 |
| Criar a credencial `D4_GITHUB_LEITURA`, só leitura | Renato | passo 08 |
| Ver a parte nova da tela: relatório técnico e formulário | Renato | etapa 4 |
| Auditoria: rota `8c5430d`, tela `f26620b` e este ramo | D3 | etapas 1 e 4 |
| Confirmar a versão combinada `completa` | D1 | etapa 1 |
| Gerar o link da decisão no aviso da entrega | D8 | não trava; há o formulário |
| Auditoria: v31 `2e536f5`, vigia `00b87bf`, alertas `33580e0`, `668f42d` | D3 | etapas 4, 8 e 10 |
| Conferência visual do `668f42d` | D6 | ligar a coordenação |
| Assinatura, com os hashes finais | Renato | tudo |

Já aprovados: `8712f73`, `c67812e` e a rota do painel `01a09cb`, pelo D3; o painel `0002299`, pelo D5.

## 8. Provas

| Conjunto | Resultado | Arquivo |
|---|---|---|
| Interface no Chromium, `main` × ramo (PU) | 5 de 5 | `evidencias/interface.txt` |
| Tela do Maestro × função `completa` × banco com os 19 passos (MR) | 9 de 9 | `evidencias/maestro.txt` |
| Ritmo primeiro, resto depois sem repetir, ida e volta, PostgreSQL 17.12 (RT) | 15 de 15 | `evidencias/ritmo-pg17.txt` |
| Banco, passos 01 a 25, ida e volta, PostgreSQL 17.12 (BU) | 12 de 12 | `evidencias/banco-pg17.txt` |

```
node --test publicacao-unica-d7/testes/interface.test.mjs
DENO=<deno 2.9.10> TESTS=<clone do solutions-tests> bash publicacao-unica-d7/testes/maestro.sh
TESTS=<clone do solutions-tests> DENO=<deno> PGBIN=<bin do PostgreSQL 17> bash publicacao-unica-d7/testes/banco.sh
```

**Limites.** Na MR, o navegador, a função em Deno e o banco (PostgreSQL 16) são reais e a passkey é a do autenticador virtual do Chrome; login, GitHub e site são fictícios. O ensaio do banco não inclui o C-8, provado antes com a `c67812e`. Não testado: HML, credencial do GitHub, passkey do Renato, tablet e ChatGPT reais. As suítes já aprovadas de cada autor não foram repetidas.
