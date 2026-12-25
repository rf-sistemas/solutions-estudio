# Preflight e roteiro conjunto das guardas PN-05b, PN-10 e E-1 (D1, ORD-20261225-85V8U8X5, TSK-20261223-PYGHAP)

**Situação: laboratório.** Nada foi instalado, publicado, mesclado ou ligado. O HML não foi lido. As peças aprovadas não foram editadas nem copiadas: saem do git por SHA, com sha256 conferido.

**Resultado:** nenhuma incompatibilidade de instalação ou de volta entre as peças citadas na ordem. As três guardas entram e saem sobre qualquer ponto do Lote 1, com ou sem o SQL da v31 e o C-8 inerte, e o banco volta idêntico. Provas novas: **21/21 em PostgreSQL 16 e 21/21 em 17.12**.
Faltam conferências que só o HML responde e quatro decisões do titular (no fim).

## 1. Fontes
`fontes.tsv` traz as 30 peças: commit, caminho e sha256. `bash preflight-guardas/extrair.sh <pasta vazia>` extrai e confere; qualquer diferença para.

| Peça | Commit |
|---|---|
| PN-05b, PN-10, E-1 e voltas | `764671b3012d48adfc1e4fcff3f814ff00f0f2d6` |
| Despertar do D3 | `76db4fcc0161d18a8176080c212acba7ac329281` |
| P-1 · ritmo · conjunto (Lote 1) | `96d00c1ff6df266cd3ec609f3b97697b83bce1e4` · `ad4908c003d409a78edf23fbdbbb85512c9292c9` · `2b9e43f0e6f1cfb4379ba0b6dbebc5551b2c1dd8` |
| Ponte no `main` | `88d94fd80e6bc3f77476f22abab99ce20c9978b2` |
| v31 (só o SQL dela) | `2e536f5f5c241eebc4f4a32f084cb7268f016559` |
| C-8 inerte | `04cb4fb263fd772367bbe3da64041c74bc1be20a` (a ordem não dá o SHA; usei a última entrega do C-8 que achei neste repositório) |

Os sha256 dos três arquivos da ida, para a autorização:

| Arquivo | sha256 |
|---|---|
| `ida/1_pn05b.sql` | `0927896259c6b3e6bc0fb809d924d09347cb964bbb3ebfc4c4d8473a000b0374` |
| `ida/2_pn10.sql` | `63d89969ad29aebc9bb6dd43c9dc1246eb105ed9a0b446b78b21eae9e703a80d` |
| `ida/3_e1_d3_fila.sql` | `52a2333005ccf81e0ccc26b4665a0deda796667ae02d7af32dfae4ed5bbe2fd0` |

## 2. Ida
Só com autorização do titular para esses três hashes, por operador já habilitado no banco. Um passo por vez, na mesma pasta extraída.

`PF` abaixo = `psql -X -v ON_ERROR_STOP=1` com `PGOPTIONS='-c lock_timeout=3s'`. No editor SQL, a primeira linha é `set lock_timeout = '3s';`, na mesma execução do arquivo; se der erro, rodar `rollback;`.

| # | O que rodar | Seguir só se |
|---|---|---|
| 0 | `extrair.sh` | "30 peças extraídas e conferidas" |
| 1 | `sql/preflight.sql` | nenhuma linha `f`; linhas vazias decididas (seção 4); as 3 guardas "ausente" |
| 2 | `testes/foto.sql` (só leitura), guardar a saída | saída guardada fora do git: contém a configuração do banco |
| 3 | `ida/1_pn05b.sql` e o preflight | sem erro, nenhum `f`, PN-05b "instalada" |
| 4 | `ida/2_pn10.sql` e o preflight | idem, PN-10 "instalada"; a linha 19 tem de estar `t` **antes** deste passo |
| 5 | `ida/3_e1_d3_fila.sql` e o preflight | idem, E-1 "instalada" |

O Lote 1 pode vir antes ou depois: o banco final é o mesmo (PF-02). As guardas não precisam dele. A E-1 precisa do despertar do D3 instalado, ligado ou não.

## 3. Volta
Serve também para desfazer uma ida parada no meio: rodar só as voltas do que já entrou.

| # | O que rodar | Seguir só se |
|---|---|---|
| 1 | `sql/preflight.sql` | nenhuma linha `f` |
| 2 | `volta/1_e1_d3_fila_volta.sql` | sem erro |
| 3 | `volta/2_pn10_volta.sql` | sem erro |
| 4 | `volta/3_pn05b_volta.sql` | sem erro |
| 5 | o preflight e `testes/foto.sql` | 3 guardas "ausente"; foto igual à do passo 2 da ida, se nada mais mudou no meio |

Para sair também do resto: C-8, v31 (Edge anterior primeiro, depois `v31/volta_*`), Lote 1 (`lote1/volta_1` a `4`), despertar (`d3_despertar_volta.sql`, depois `d3_sessao_unica_volta.sql`). A E-1 sai **antes** do despertar; ao contrário, o banco recusa.

## 4. Critérios de parada
**Qualquer `f` para**, na ida e na volta. **Erro em um passo para:** cada arquivo é uma transação, nada daquele passo ficou. Não repetir sem saber a causa, exceto `lock timeout` (Central ocupada): repetir o preflight e o passo.

| Linha `f` | O que fazer |
|---|---|
| 3 janela aberta | esperar o fim ou o titular encerrar. Vencida e não encerrada também conta |
| 4 a 7 ordem em curso, retomada, acionamento sem resultado, ordem calada | esperar concluir, ou o titular cancelar ou reabrir com ordem assinada. Nunca corrigir direto na tabela |
| 8 a 15 base diferente | não instalar. Trazer o texto lido e compor de novo no laboratório |
| 17 guarda incompleta ou de outra versão | não usar as voltas deste roteiro. Identificar a versão antes |
| 18 pendente que já gastou os acionamentos | a PN-05b nunca mais a deixaria sair. Cancelar e emitir outra |
| 19 ponte antiga | não instalar a PN-10 |

| Linha vazia | Decisão |
|---|---|
| 9 `central_ciclo` = `b847cf5a…` | é o lido no HML em 19/12. Ver R-1 |
| 16 agenda desconhecida que cita o PTS | ler o comando dela antes de seguir |
| 19 nenhuma recebida do D1 | falta prova da ponte nova: não instalar a PN-10 ainda |

## 5. Provas novas
`bash preflight-guardas/testes/rodar.sh`: ~30 s. `PGBIN=<pasta bin do PG17>` repete no 17. Saídas em `evidencias/`.

| Caso | O que mostra |
|---|---|
| PF-01 | ida e volta em 7 bases (nenhuma peça do Lote 1 até tudo ligado). Cada parada intermediária volta; de 724 a 801 itens do banco iguais no fim; a segunda ida dá o mesmo banco |
| PF-02 | guardas antes ou depois do Lote 1, da v31 e do C-8: mesmo banco. Cada um volta com as guardas no lugar. Os 45 pinos do C-8 não mudam |
| PF-03 | 7 voltas fora de ordem: 3 recusadas sem efeito. Das 4 aceitas, as 2 que deixam o banco fora de sequência são acusadas pelo preflight |
| PF-04 | volta de tudo: não sobra peça nossa |
| PF-05, 06 | 29 estados plantados no preflight: 25 acendem só a linha esperada e 4 inofensivos não acendem nada; não dono dá erro ou `f`; só leitura |
| PF-07 | Central ocupada: com `lock_timeout`, os 6 arquivos desistem inteiros e depois passam |
| PF-08 a 10 | o que acontece sem o preflight (seção 6) |
| PF-11 | banco completo: D1 e D3, duas ordens seguidas cada, sem espera, 1 acionamento por ordem |
| PF-12 | ordem vencida com `validade.sql`, PN-10, P-1 e conjunto juntos |
| PF-13 | "acionar pendente" da v31 com a PN-05b: ocupado, não aciona nem impede; livre, sai uma vez |
| PF-14 | conclusão, impedimento e 4 rotinas do cron ao mesmo tempo, 6 rodadas: sem impasse, um desfecho |
| PF-15 | prazo de 45 min do D3, com a reconstrução do `central_ciclo` do HML |

**Reaproveitado, não repetido:** GS, RC, PS, A8 e mutações de `764671b`; suítes da P-1, ritmo, conjunto, despertar, v31 e C-8; S20 e LM-08.

## 6. Diferenças encontradas (nenhuma peça foi alterada)
1. **Os instaladores das guardas não conferem janela nem ordem em curso** (o ritmo e o conjunto conferem). Instalada a PN-10 no meio de uma ordem que duas sessões já relataram, a segunda, que trabalha, não conclui mais (PF-08). Quem para é o preflight.
2. **`pn05b_volta.sql` e `pn10_volta.sql` não conferem versão:** apagam uma guarda mais nova sem avisar (PF-10). A da E-1 confere. Quem para é o preflight.
3. **Nenhum dos seis arquivos define `lock_timeout`:** com a Central ocupada, ficam esperando e seguram quem vem atrás. Por isso ele vai na sessão.
4. **Voltar com uma ordem do D3 marcada para retomada traz o defeito antigo:** ela fica pendente e calada (PF-09). Por isso a linha 5 vale também na volta.
5. **Ordem vencida, com a PN-10 e a v31 juntas:** o impedimento tardio, que guarda o commit salvo, só entra pela sessão dona. Uma sessão de recuperação diferente é recusada (PF-12). É a regra da PN-10. O D1 não fica preso, porque o vigia do conjunto o libera 10 min depois do vencimento; **sem o conjunto, esse vigia não existe**.

## 7. O que não dá para verificar daqui
- **R-1.** O `central_ciclo` do HML (`b847cf5a…`, lido em 19/12) não está no repositório. Testei com a reconstrução de `1e59dea`, que tem o mesmo comportamento descrito, não o mesmo texto.
- **R-2.** Em que ponto do Lote 1 o HML está, se o despertar está inteiro e quais gatilhos e agendas existem: linhas 8 a 16. Os hashes esperados são os do laboratório.
- **R-3.** O pacote da coordenação do D4 (I-1) não foi composto aqui, porque a ordem não o cita. Se ele entrar antes, gatilhos novos nas 3 tabelas dão `f` na linha 10, e é preciso compor de novo.
- **R-4.** Dono, permissões e agenda reais do Supabase. Aqui o operador é superusuário e o cron é simulado: a agenda da E-1 só se comprova na instalação.
- **R-5.** A Edge v31 não rodou: só o SQL dela. A ponte foi conferida só por hash.
- A A8 continua sendo consulta. Nada aqui prova o HML.

## 8. Decisões do titular
1. Autorizar, ou não, os três hashes da seção 1 e quem opera.
2. Aceitar a R-1, ou pedir antes o texto do `central_ciclo` do HML (só leitura) para eu compor com ele. **Recomendo pedir:** é uma consulta e tira a única linha da base que o preflight não decide.
3. Instalar as guardas antes ou depois do Lote 1. **Recomendo depois:** tecnicamente tanto faz, mas o vigia do conjunto cobre o item 5 da seção 6.
4. Aceitar os itens 1 a 3 da seção 6 cobertos pelo preflight, ou abrir ordem para corrigir os arquivos, o que exige nova auditoria.
