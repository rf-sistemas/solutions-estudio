# C-8 — conciliação Central × PTS por fatos, também fora da coordenação

Ordem ORD-20261224-GRR9V4D9 · tarefa TSK-20261223-PJCHZD · **proposta de laboratório, não aplicada em banco nenhum**.
Correção do A-1: ORD-20261224-3K5XKL1C, sobre o commit auditado `9591966`.

## Correção do A-1 (parecer do D3, ORD-20261224-LA7AN0FS, nota 16)
O parâmetro NULL furava as duas travas de `c8_conciliar`, porque `not NULL` não é verdadeiro nem falso. As duas agora usam `is not true`: só o valor `true` abre.

| Chamada | Antes (`9591966`) | Depois |
|---|---|---|
| `c8_conciliar(tarefa, null)` | gravava (201) | só simula (200) |
| `c8_conciliar(tarefa, true, null)`, com revisor automático ligado | gravava (201) | recusa (422) |

No SQL mudaram duas condições e entrou um comentário. O resto é igual ao auditado. `testes/40_a1.sql` roda o mesmo roteiro nos dois SQL (B01 e B02).

**Continuam pendentes, fora desta correção:**
- **A-2:** a trava do revisor vale só na hora da chamada. Se o revisor-auto for ligado depois, o item que ficou na caixa será acionado.
- **A-3:** `conferir_antes.sql` não acusa gatilho novo em eventos nem `transicao_ok` trocada.
- **A-4:** o repositório da linha ENTREGA não é conferido nem citado no evento.
- **A-5:** a volta do C-8 completo apaga a regra, e o conciliador passa a dar erro, sem gravar.
- **A-6:** a simulação trava a linha da tarefa e falha em transação só leitura.

A ordem termina na Central e a tarefa fica `atribuida` no PTS. O registro automático do C-8 só existe em laboratório e só alcança tarefas da coordenação. Este delta registra os estados que a Central já provou, uma tarefa por chamada, sem ligar a coordenação.

```sql
select pts_hml.c8_conciliar('TSK-…');         -- simula: só lê e diz o que gravaria
select pts_hml.c8_conciliar('TSK-…', true);   -- grava
```

## O que instala
Três funções e mais nada. Nenhuma função, tabela, gatilho, cron ou permissão existente muda.

| Função | Origem | Papel |
|---|---|---|
| `diagnostico_central_pts` | PIL-02 `0b8578a`, sem mudança | diz **se** há o que registrar |
| `d1_fato_estado` | D1 `b299beb`, sem mudança | regra única: diz **qual fato** prova o estado |
| `c8_conciliar` | nova | confere a prova e chama `registrar_evento`, que segue decidindo **quem pode** |

Do D4 `4b4bd02` vem o desenho do `d4_c8_registrar`. Tarefa da coordenação continua sendo dele: aqui é recusada.

## O que registra e o que nunca registra
- Leva a tarefa de `atribuida` ou `em_execucao` até **`executada`**, e para. O texto do evento cita ordem, ramo, commit, número e sha256 da fase.
- Só ordem `executar` move estado. `informar` (K04), `revisar` e `auditar` não movem.
- Nunca grava teste, evidência, `em_teste`, `aguardando_aprovacao` nem decisão. Parecer CONFORME ou APROVADO só aparece no campo `proximo`.
- O evento sai em nome do executor, pelo emissor que ele já tem, como no desenho do D4. O texto começa com "C-8, registro pela Central" para ninguém confundir com registro feito pelo agente.

**Exige, antes de gravar:** ordem do responsável pela tarefa; selo da ordem; cadeia de hash das fases; `recebida` e `conclusao` gravadas pelo próprio agente; uma única linha ENTREGA; nenhuma dúvida aberta no diagnóstico; tarefa sem trava e com permissão válida.
Faltou algo: responde 422 com o motivo e não grava. Recusa no meio da gravação: erro, e a transação inteira se desfaz.

## Os dois casos reais (previsão; o HML não foi alcançado)
Lidos pela ponte em 24/12, só os eventos do PTS. As ordens da Central não foram lidas.

- **Piloto, TSK-20261223-BV78WD.** A ordem do D3 (ORD-20261224-5VQDHYRD) **não** move a tarefa: é auditoria, e de outro commit (`8a96cf6`). Quem move é a última execução do D1, ORD-20261224-J25R8P9L, commit `76db4fc`. Resultado esperado: `executada`. Isso não homologa o piloto. O D3 deu "não aprovado para ligar" a esse commit (ORD-20261224-VEDU6B78).
- **PIL-02, TSK-20261223-PJCHZD.** Vale a ordem de execução mais nova da tarefa, que agora é esta mesma. Depois da conclusão dela, o esperado é `executada` com o commit desta entrega.

## Efeito que o Renato precisa conhecer
Gravar `executada` abre, pela regra que já existe, um item `auditar` para o revisor e um aviso ao D3. O item do executor fica aberto até a revisão.
- As duas tarefas têm o `revisor-auto` como revisor. Se ele estiver **ligado** no HML, o motor o aciona sozinho, e ele pode levar a tarefa a `aguardando_aprovacao` ou devolvê-la. Por isso a função **recusa** nesse caso; só segue com o terceiro parâmetro `true`.
- Agente manual não é acionado, mas recado parado por 30 minutos gera alerta da vigia.
- Nenhuma ordem, fase, acionamento, aviso à Joana ou chamada de rede nasce da conciliação (teste X01).

## Testes
`bash protocolo/c8-conciliacao/testes/rodar.sh`, na raiz: Postgres 16 descartável, sem rede, dados fictícios, cerca de 10 segundos. Saída em `evidencias/testes-pg16.txt`.

| Grupo | Resultado |
|---|---|
| Instalação inerte, comparação de base, simulação, volta, concorrência | 10/10 |
| A-1: SQL auditado conferido, defeitos reproduzidos antes, corrigidos depois | 3/3 |
| Piloto, PIL-02, K04, falta de prova, autoria, adulteração, duplicidade, travas, falha no meio, efeitos, parâmetro NULL (N01 a N05) | 47/47 |
| Parecer de outro escopo, aprovado, antigo, divergente e de correção, com a leitura real do D4 | 5/5 |
| Contraprovas (regra estragada de propósito) | 28/28 pegas (m27 e m28 devolvem os dois defeitos do A-1) |

Antes de mudar, os testes originais foram refeitos sobre o `9591966`: 57/57 e 26/26.

**Achado do laboratório:** a trava E-M3 do registro recusa mudança de estado dentro de bloco `EXCEPTION` ou depois de `SAVEPOINT`. A função não usa nenhum dos dois, e quem a chamar também não pode usar.

## Limites
- A base é o contrato `0011b75` com eventos v0.2 e despertar v0.3. O SQL `76db4fc`, que a nota 10 do piloto diz estar no HML, **não** estava no laboratório. `conferir_antes.sql` compara as funções de que o delta depende.
- O delta não foi testado junto com o C-8 completo (D1 `b299beb` e D4 `4b4bd02`). Instalar um sobre o outro pede teste próprio.
- `c8_estados_central` é a mesma chave da regra do D1. Hoje só este conciliador a lê; se o C-8 completo for instalado com ela ligada, ela passa também a **barrar** registros de agentes sem fato na Central.
- Ordem mais nova cancelada ou vencida sem recebimento impede a conciliação da anterior (V02). É o que a regra única diz, e ela não foi mudada.
- O selo e a cadeia provam que o registro não mudou no banco. A assinatura da ordem é conferida fora dele, como hoje.
- Quem escreveu a função escreveu os testes. A auditoria independente é do D3.

## Roteiro (só com auditoria do D3 e autorização específica)
1. `sha256sum -c SHA256SUMS`, nesta pasta.
2. Rodar `sql/conferir_antes.sql` (só leitura). Tudo `true`; se não, parar e trazer a diferença. A linha do agente automático não impede instalar, mas pede decisão antes do passo 5.
3. Aplicar `sql/c8_conciliacao.sql`. Nasce desligado, e ninguém recebe permissão, nem a `service_role`.
4. **Outra autorização**, para ligar: `insert into pts_hml.config values ('c8_estados_central', 'true');`
5. Uma tarefa por vez: simular, conferir ordem e commit com o Renato, gravar, conferir com `pts_hml.conferir_cadeia`.
6. Desligar: `delete from pts_hml.config where chave = 'c8_estados_central';`

**Volta:** `sql/c8_conciliacao_volta.sql`. Tira as três funções e a chave; para sem mudar nada se outra peça já usar a regra. Estados já gravados ficam, porque são eventos da cadeia.

`sql/c8_conciliacao.sql` é gerado por `sql/montar.sh`; a parte nova está em `sql/conciliar.parte.sql`.
