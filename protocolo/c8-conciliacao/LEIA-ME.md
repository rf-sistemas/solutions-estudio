# C-8 — conciliação Central × PTS por fatos, também fora da coordenação

Ordem ORD-20261224-GRR9V4D9 · tarefa TSK-20261223-PJCHZD · **proposta de laboratório, não aplicada em banco nenhum**.
Correção do A-1: ORD-20261224-3K5XKL1C. Correção de A-2 a A-6: ORD-20261224-W9XN3206.
Pinos do HML: ORD-20261224-AQTCYZ6M, em `RELATORIO-PINOS-HML.md`.

## Correções do parecer do D3
**A-1 (fechado pelo D3, ORD-20261224-CTBARYTX):** parâmetro NULL furava as travas. As condições `is not true` e os testes B01, B02 e N01 a N05 continuam.

**A-2 a A-6 (ORD-20261224-W9XN3206), sobre o commit `4638379`, SQL sha256 `53e65371…`.** Cada defeito foi reproduzido no SQL de antes, e o mesmo roteiro roda no corrigido.

| Achado | Antes | Depois | Testes |
|---|---|---|---|
| **A-2** revisor ligado depois | o motor acionava os 2 itens que ficaram na caixa | sem aceite explícito, os itens abertos pela gravação são **retidos** (fecham na mesma transação); 0 acionados | H01, H02, R05 a R09 |
| **A-3** base divergente | 8 divergências passavam na conferência | as 8 aparecem na conferência, e a **instalação recusa inteira** | H11 a H18, I00, I10 |
| **A-4** repositório | entrega de outro repositório era gravada | tem de ser igual ao **autorizado para a ordem**; falta ou diferença recusa; o evento cita o repositório | H01, H02, G01 a G07 |
| **A-5** volta do C-8 completo | apagava a regra e quebrava o conciliador | o banco recusa a volta fora de ordem; há roteiro e volta só do conciliador | H21 a H28 |
| **A-6** simulação | travava a linha e falhava em transação só leitura | não trava, não espera e roda em transação só leitura | H31, H32, S01, I06 |

A ordem termina na Central e a tarefa fica `atribuida` no PTS. O registro automático do C-8 só existe em laboratório e só alcança tarefas da coordenação. Este delta registra os estados que a Central já provou, uma tarefa por chamada, sem ligar a coordenação.

```sql
select pts_hml.c8_conciliar('TSK-…');         -- simula: só lê e diz o que gravaria
select pts_hml.c8_conciliar('TSK-…', true);   -- grava
```

## O que instala
Quatro funções e mais nada. Nenhuma função, tabela, gatilho, cron ou permissão existente muda.

| Função | Origem | Papel |
|---|---|---|
| `diagnostico_central_pts` | PIL-02 `0b8578a`, sem mudança | diz **se** há o que registrar |
| `d1_fato_estado` | D1 `b299beb`, sem mudança | regra única: diz **qual fato** prova o estado |
| `c8_ler` | nova (A-5) | liga o conciliador às duas de cima; enquanto existir, o Postgres não deixa apagá-las |
| `c8_conciliar` | nova | confere a prova e chama `registrar_evento`, que segue decidindo **quem pode** |

Do D4 `4b4bd02` vem o desenho do `d4_c8_registrar`. Tarefa da coordenação continua sendo dele: aqui é recusada.

## O que registra e o que nunca registra
- Leva a tarefa de `atribuida` ou `em_execucao` até **`executada`**, e para. O texto do evento cita ordem, repositório, ramo, commit, número e sha256 da fase.
- Só ordem `executar` move estado. `informar` (K04), `revisar` e `auditar` não movem.
- Nunca grava teste, evidência, `em_teste`, `aguardando_aprovacao` nem decisão. Parecer CONFORME ou APROVADO só aparece no campo `proximo`.
- O evento sai em nome do executor, pelo emissor que ele já tem, como no desenho do D4. O texto começa com "C-8, registro pela Central" para ninguém confundir com registro feito pelo agente.

**Exige, antes de gravar:** ordem do responsável pela tarefa; selo da ordem; cadeia de hash das fases; `recebida` e `conclusao` gravadas pelo próprio agente; uma única linha ENTREGA, do repositório autorizado para a ordem; nenhuma dúvida aberta no diagnóstico; tarefa sem trava e com permissão válida.
Faltou algo: responde 422 com o motivo e não grava. Recusa no meio da gravação: erro, e a transação inteira se desfaz.

## Os dois casos reais (previsão; o HML não foi alcançado)
Lidos pela ponte em 24/12, só os eventos do PTS. As ordens da Central não foram lidas.

- **Piloto, TSK-20261223-BV78WD.** A ordem do D3 (ORD-20261224-5VQDHYRD) **não** move a tarefa: é auditoria, e de outro commit (`8a96cf6`). Quem move é a última execução do D1, ORD-20261224-J25R8P9L, commit `76db4fc`. Resultado esperado: `executada`. Isso não homologa o piloto. O D3 deu "não aprovado para ligar" a esse commit (ORD-20261224-VEDU6B78).
- **PIL-02, TSK-20261223-PJCHZD.** Vale a ordem de execução mais nova da tarefa, que agora é esta mesma. Depois da conclusão dela, o esperado é `executada` com o commit desta entrega.

## Repositório autorizado (A-4)
A ordem assinada não tem campo de repositório, e o texto dela é livre. Por isso a autorização é um registro explícito, por ordem, na chave `c8_repos_autorizados`. Nada é deduzido do projeto, do texto nem da própria entrega. Sem o registro, a função recusa.
```sql
insert into pts_hml.config values ('c8_repos_autorizados', '{"ORD-…": "rf-sistemas/solutions-estudio"}')
  on conflict (chave) do update set valor = pts_hml.config.valor || excluded.valor;
```
Se a permissão assinada da tarefa listar repositórios (`permissoes.recursos`, `repo:…`), o da entrega também tem de estar nela.

## Efeito que o Renato precisa conhecer
Gravar `executada` abre, pela regra que já existe, um item `auditar` para o revisor e um aviso ao D3.
- **Sem aceite (padrão):** se um dos dois for automático e estiver ligado, a função recusa. Se não, grava e **retém** os dois itens. O motor nunca os aciona, mesmo que o agente seja ligado depois. A resposta lista os itens em `retidos`.
- **Consequência:** ninguém é avisado pela caixa, nem agente manual. A tarefa fica em `executada` até alguém soltar o item ou o revisor agir por conta própria.
- **Com aceite (`p_acorda_revisor = true`):** nada é retido, como no caminho normal. O revisor automático pode levar a tarefa a `aguardando_aprovacao` ou devolvê-la.
- **Soltar depois** é outro ato, com autorização do Renato. O aviso ao D3 nasce junto (R09):
```sql
insert into pts_hml.caixa (agente, tarefa, motivo, dados)
  select agente, tarefa, motivo, dados from pts_hml.caixa where id = <item 'auditar' retido>;
```
- Nenhuma ordem, fase, acionamento, aviso à Joana ou chamada de rede nasce da conciliação (X01).

## Testes
`bash protocolo/c8-conciliacao/testes/rodar.sh`, na raiz: Postgres 16 descartável, sem rede, dados fictícios, cerca de 40 segundos. Saída em `evidencias/testes-pg16.txt`.

| Grupo | Resultado |
|---|---|
| Instalação inerte, pinos da base, simulação, volta, concorrência (I) | 11/11 |
| A-1, antes e depois (B) | 3/3 |
| A-2 a A-6, antes e depois (H) | 21/21 |
| Pinos do HML: reconstrução, instalação, volta, recusas e regressão na base do HML (J) | 36/36 |
| Regra, prova, repositório, autoria, travas, retenção, falha no meio, efeitos | 60/60 |
| Parecer de outro escopo, aprovado, antigo, divergente e de correção, com a leitura real do D4 | 5/5 |
| Contraprovas (regra estragada de propósito) | 42/42 pegas |

Antes de mudar, a suíte original foi refeita sobre o `4638379`: 65/65 e 28/28. O teste X02 mudou de propósito: os itens da caixa agora nascem retidos.

**Achado do laboratório:** a trava E-M3 do registro recusa mudança de estado dentro de bloco `EXCEPTION` ou depois de `SAVEPOINT`. A função não usa nenhum dos dois, e quem a chamar também não pode usar.

## Limites
- **O HML foi comparado pela Joana, não por este ambiente.** Em 24/12 a conferência do `e49ba2b` deu 35 de 37 linhas `base:` no HML; as duas que faltavam são os pinos do `RELATORIO-PINOS-HML.md`. A conferência nova ainda não rodou lá. O laboratório é o contrato `0011b75` com eventos v0.2 e despertar v0.3, sem o SQL `76db4fc`. Se o HML tiver outra versão de algo conferido, a instalação recusa. O caminho é trazer a diferença, testar contra ela e refazer os pinos, nunca contornar.
- A conferência cobre 24 funções do caminho da gravação e do motor, e todos os gatilhos de `eventos`, `tarefas`, `caixa` e `agentes`. Não cobre colunas, políticas de acesso, gatilhos de outras tabelas nem as funções dos ramos que o conciliador não usa (erro, teste, decisão humana).
- Ela vale na hora em que roda. Quem mudar a base depois não é barrado: por isso o passo 5 a repete.
- A retenção (A-2) alcança só o que a conciliação abriu. O item `executar` do executor já existia e segue aberto, como no caminho normal. Se o revisor for ligado e a tarefa ficar parada em `executada`, o motor ainda pode abrir a decisão `agente_parado` para o Renato, sem acionar ninguém.
- `c8_repos_autorizados` é escrita por quem administra o banco e não tem trilha própria. A prova que fica é o texto do evento, na cadeia.
- O C-8 completo foi testado por cima só com a peça do D1 `b299beb` e o registro e a trava que ela propõe ao D4, sem a coordenação do D4 instalada. Depois dele, `registrar_evento` e os gatilhos mudam, e a conferência passa a acusar isso.
- `c8_estados_central` é a mesma chave da regra do D1. Se o C-8 completo for instalado com ela ligada, ela passa também a **barrar** registros de agentes sem fato na Central.
- A simulação não trava a linha: se alguém gravar ao mesmo tempo, ela pode já nascer velha. A gravação confere tudo de novo com a linha travada.
- Ordem mais nova cancelada ou vencida sem recebimento impede a conciliação da anterior (V02).
- O selo e a cadeia provam que o registro não mudou no banco. A assinatura da ordem é conferida fora dele.
- Quem escreveu a função escreveu os testes. A auditoria independente é do D3.

## Roteiro (só com auditoria do D3 e autorização específica)
1. `sha256sum -c SHA256SUMS`, nesta pasta.
2. **Preflight, só leitura:** `begin read only;`, depois `sql/conferir_antes.sql`, depois `commit;`. As linhas `base:` e `instalação:` têm de vir todas `true`. Se não, parar e trazer a coluna `lido`. As linhas `agente:` só informam.
3. Aplicar `sql/c8_conciliacao.sql`. Ele repete a conferência da base e recusa sozinho. Nasce desligado, sem permissão para ninguém, nem para a `service_role`.
4. **Outra autorização**, para ligar: `insert into pts_hml.config values ('c8_estados_central', 'true');`
5. Uma tarefa por vez: repetir o preflight (só as linhas `base:` contam agora); registrar o repositório da ordem; simular; conferir ordem, repositório e commit com o Renato; gravar; conferir com `pts_hml.conferir_cadeia`.
6. Desligar: `delete from pts_hml.config where chave = 'c8_estados_central';`

## Voltas
- **Sem o C-8 completo:** `sql/c8_conciliacao_volta.sql`. Tira as quatro funções e as duas chaves.
- **Com o C-8 completo instalado por cima,** nesta ordem:
  1. `sql/c8_conciliador_volta.sql`: tira só o conciliador, e o C-8 completo segue funcionando. Pode parar aqui.
  2. A volta do registro do D4 (`c8_registro_regra_unica_volta.sql`).
  3. A volta do D1 (`d1_custodia_estados_volta.sql`).
  4. `sql/c8_conciliacao_volta.sql`: tira o que sobrou.
- Fora de ordem, o banco recusa e nada muda (H23 a H25). `DROP … CASCADE` fura essa proteção: não usar.
- Estados já gravados ficam, porque são eventos da cadeia.

`sql/c8_conciliacao.sql` e `sql/conferir_antes.sql` são gerados por `sql/montar.sh`. As partes novas estão em `sql/conciliar.parte.sql` e `sql/base.parte.sql`. Os pinos saem de `testes/rodar.sh --pinos`; os dois do HML, de `testes/variante_hml.py`.
