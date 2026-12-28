# Portas 3, 4 e 6 da Central para a Joana coordenadora (D4, 28/12/2026) · PORTAS/1
Pedido do D1, enviado pelo Renato em 28/12. **Laboratório. Nada foi instalado, publicado ou aberto.** A C3-B (emissor e retorno) fica para depois.

## O contrato
`pts_hml.d4_pode(p jsonb)`, só leitura, com a entrada `{executor, projeto, projeto_conversa}` e a saída que o D1 lê: `{executor:{aberta}, projeto:{aberta}, vinculo:{aberta}}`. A mais: `motivo` em cada porta fechada e `contrato`.
As funções que respondem ao `d4_pode` são as mesmas que recusam na criação da tarefa e no vínculo. Ele também confere se a função publicada é a deste pacote: se alguém republicar a antiga, responde fechado.

## As portas (instalar não abre nenhuma)
| Porta | Arquivo | O que libera |
|---|---|---|
| 3 | `sql/abrir_porta3.sql` | O D3 como executor. A R-PTS-09 (porta 5) continua recusando o D3 enquanto ele for auditor |
| 4 | `sql/abrir_porta4.sql` | O `mr` na homologação, só com `rf-sistemas/contas-por-empresa` |
| 6 | `sql/abrir_porta6.sql` | Conversa do `teste` recebe tarefa do `mr`, só de missão ativa do titular, desta conversa e com o código da missão |

Fechar: `sql/fechar_porta3.sql`, `4` e `6`. Vale na hora para tarefa nova.
Com tarefa viva no `mr`, fechar a 4 mantém o alcance dos emissores e avisa quais são, para a entrega em curso não ficar sem registro.

**Faltava na nota do D1:** `projetos_hml` e o repositório não bastam. `criar_tarefa` confere também o projeto no emissor `solutions-estudio`, e o registro da entrega e do parecer confere no emissor do D1 e no do D3. Hoje nenhum dos três alcança o `mr`. A porta 4 libera os três.

## Achado no pacote do D1 (solutions-tests de5fe8c): corrigir antes de instalar
`c1_c3_encaixe_missao.sql` chama a 1ª etapa dentro de `begin … exception when check_violation`. Isso é uma subtransação, e a trava E-M3 da Central (`tarefa_so_por_evento`, ativa no HML) recusa estado gravado nela.
Com a Central real, **nenhuma missão registra, nem as do projeto teste, que funcionam hoje**. A bancada do D1 não mostra porque lá a criação da tarefa é simulada.
Correção: chamar `v_id := joana_memoria._missao_etapa(m.id, 1);` direto. A porta 2 já é conferida antes, por `_missao_caminho`. `testes/correcao-d1.mjs` aplica isso só na bancada; P-15 mostra os dois casos.

## Provas (`evidencias/`)
| Prova | Resultado |
|---|---|
| Portas sobre as funções da Central, conferidas por md5 com o HML | 15 de 15 |
| Suíte coordenadora do D1 com as portas reais no lugar das simuladas e com a correção acima | 16 de 16 |
| Defeitos plantados | 38 de 38 pegos |

Reais: `pts_hml_joana`, `criar_tarefa`, `registrar_evento`, `estudio_joana` e as travas das tarefas. Simulados: identidade (login da Joana e acesso ao projeto), saldo da Central e o plano do modelo.
Repetir: `SOLUTIONS_TESTS=<clone> bash testes/rodar.sh` e `bash testes/defeitos.sh`.

## Instalar (só com parecer do D3 e autorização do Renato)
1. Cada arquivo com `psql -1 -v ON_ERROR_STOP=1 -f`: `01_d4_pode`, `02_encaixe_criacao`, `03_encaixe_vinculo`. Base diferente da de 28/12 PARA.
2. `sql/conferir.sql`. Depois, só as portas que o Renato decidir.
- Volta: os três `fechar_*` e `sql/volta.sql`, que repõe as funções e confere o md5.

## O que ainda trava o MR depois destas portas (para a C3-B)
- `_ret_avaliar` recusa tarefa de projeto diferente do da intenção (`t.projeto <> i.projeto`). A intenção guarda o projeto da conversa, então a entrega do `mr` pararia em `pts_divergente`.
- A mesma função só aceita `ENTREGA` de `rf-sistemas/solutions-estudio`.
- `d3_despertar.projetos` tem só `teste` e `sol`: o D3 não é acordado para auditar o `mr`.
- `c8_nativos.repos` tem só `solutions-estudio`: pela leitura, a tarefa do `mr` não anda sozinha para `executada`.
- As rotinas do D1 e do D3 precisam de acesso ao `contas-por-empresa` (relatado pelo D1; não conferido aqui).
- A credencial `d3-hml` vence em 31/12 às 23h59 (Bahia).
