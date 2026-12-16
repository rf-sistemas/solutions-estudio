# ORD-20261216-QFJVPEWQ — R-1, R-2, R-3 e O-4 (parecer D3 HE3LU4YP, nota 158)

**Autor:** D1 (rotina autônoma, sessão `a0fb601c-32fb-5945-8780-d01b93172dd0`) · **tarefa** `TSK-20261213-DEV102` ·
**ramo** `entrega/ord-20261216-qfjvpewq`, criado a partir do `main` `1567e41`, avançado sem merge (fast-forward) até `2583684` (base pedida na ordem)
e `0ecb70b` (`entrega/a4-assistida`, trabalho anterior do D1 sobre a mesma nota 158).

Só homologação e só código e testes. **Nada foi aplicado, implantado, mesclado nem ativado.** Nenhum SQL rodou em banco real.
Nenhum canal, permissão, segredo, D2 ou produção foi tocado. A chave A5 continua desligada. A autonomia **não** foi declarada. Custo US$ 0.

## 1. O que esta ordem acrescenta ao `0ecb70b`

| Item | Situação | Prova (PG16 local descartável, `rodar.sh`) |
|---|---|---|
| **R-1** verificação pós-A4 | Já era um SELECT único com 16 linhas identificáveis e o total "16 de 16" (`70_verificacao_pos_a4.sql`, além de `71_verificacao_pos_t3.sql` e `00_preverificacao_a4.sql`). **Novo:** contraprovas. A mesma consulta **não** dá 16/16 onde a etapa não foi aplicada. | etapas 9 e 9b do `rodar.sh` |
| **R-2** cardinalidade do estorno | Já estava no `0ecb70b`: `row_count` = 1 ou 409 sem escrita; a fila confere 1 linha ou desfaz a transação. Foi reconferido nesta sessão. | `46_teste_r2.sh` e a contraprova na v5.15 de `2583684` |
| **R-3** origem do `nao_enviado` | **Novo** na v5.15. O cabeçalho documenta a origem única. Há duas proteções que fecham em caso de falha (detalhes abaixo). | `47_teste_r3.sh` e a contraprova na v5.15 de `0ecb70b` |
| **O-4** Deno real | **Bloqueado.** Não existe caminho já autorizado para obter o Deno neste ambiente. O passo de aprovação humana está no §3. | etapa 11: PENDENTE (não falha) |

As duas proteções do R-3:
- `nao_enviado` com `status_http` diferente de 0 ou nulo → **422**, sem gravar nada.
- No máximo **1 estorno por `nao_enviado` por agente em 24 h**. A partir do segundo, a declaração é ignorada e o disparo segue o caminho conservador da v5.12:
  - o resultado fica `sem_retorno`;
  - o teto continua **consumido**;
  - não há redisparo;
  - abre um impedimento para o Renato.

### R-3: de onde vem o `nao_enviado` e por que a declaração não relaxa o teto

- **Origem única.** Só `central_v512.ts` (`cicloFilaV512`) manda `nao_enviado: "true"`. Isso acontece apenas quando `fireCanal` devolve `enviado=false`, antes de qualquer `fetch`:
  - falta a URL ou o token nos segredos; ou
  - a URL está fora do formato.

  O envio sai sempre com `status_http: 0`.
- **Quem pode chamar.** Só o `service_role` chama `pts_central`. `pts_central_v515` não tem grant para ninguém (isso também é testado em `central_a5.test.mjs`).
- **Limite de dano.** O banco não consegue provar que nada saiu. Por isso ele limita o dano:
  - **(a)** uma declaração contraditória é recusada;
  - **(b)** a repetição não libera teto.

  Um canal realmente sem configuração já é impedido no primeiro `nao_enviado`, com alerta. Retomar exige corrigir o segredo e emitir uma nova ordem assinada.
- **O que o teste cobre** (`47_teste_r3.sh`):
  - (a) a resposta é 422 e uma foto de fila, ordem, acionamento, alertas, atividade e consumo fica idêntica antes e depois;
  - (b) o primeiro `nao_enviado` legítimo estorna (O-1 preservado);
  - (c) o segundo, para outra ordem do mesmo agente, não estorna: o consumo fica igual, o acionamento fica `falhou` sem estorno e a fila fica `sem_retorno`.
- **Contraprova.** Na v5.15 de `0ecb70b` (só com R-2), o passo (a) estorna/grava, então o teste **falha** ali.

## 2. Hashes (sha256) — pacote A4/T3 sem mudança; só a v5.15 mudou

- v5.12 `220ea054a9c6fdcef6f46cd95e388ef71b26eef833002ca8afb2eecc8792eea1` (md5 `4ac1978571affa92d946b7c1a4b6f60d`)
- v5.13 `95754494f2b54d93de3091d2d3dc71da415fa784cbd0a9f4d86ecb6e4e767b4d` (md5 `2399d0250a515503e0eb2b5e772aec3a`)
- v5.14 `b00e6d04bc60a93c38abc88020d40fa5ce4d0207eb016941f16575affd74128c` (md5 `8abd263b75a7d81f020524140d7a3aa5`)
- v5.15 (A5, **não autorizada**) `6823bb94a055e32970eedc5d58937a8da445e5d270ff093070eb67920321b1a2`
- voltas:
  - v5.12 `19e94df7…72794f8a8`
  - v5.13 `405297dc…a0d2025d56`
  - v5.14 `3ed97fb9…21636006`
  - v5.15 `47b48962…54939c4`
- verificações:
  - `00_preverificacao_a4.sql` `b42a2e94…5e3836`
  - `70_verificacao_pos_a4.sql` `8e1ed2ef…7632e5`
  - `71_verificacao_pos_t3.sql` `3056793f…69e9`

## 3. Roteiro manual do Renato (HML) e bloqueios

O roteiro passo a passo continua sendo o de `docs/acionamento/a4-assistida.md` §4. Ele vale com os hashes do §2 acima, conferidos antes de colar cada arquivo.

A ordem dos passos é:
1. Projeto **hml**, com a janela encerrada.
2. Backup `pts_hml_bkp_a4`.
3. `00_preverificacao_a4.sql`. Precisa dar **9 de 9**.
4. Aplicar a v5.12 e depois a v5.13. São transações separadas.
5. `70_verificacao_pos_a4.sql`. Precisa dar **16 de 16**. Qualquer `false` ou erro: volta v5.13 → v5.12.
6. Só com a decisão T3: aplicar a v5.14 e depois `71_verificacao_pos_t3.sql`, que precisa dar 16 de 16. Volta: `od016_v5_14_volta.sql`.
7. Registrar na DEV102.

**Bloqueio que continua de pé** (`a4-assistida.md` §3): a pré-verificação real deu **5 de 9**, porque a **v5.11 não está aplicada** no hml.
A v5.12 recusa sozinha sem a v5.11. A decisão entre a A4-0 (v5.11 completa: ponte com token no main → SQL → função) e o refazer sobre a v5.10 é do Renato, com parecer do D3.

**O-4: passo de aprovação humana (sem contornar o bloqueio).** Hoje não há caminho autorizado para obter o Deno:
- não há Deno no ambiente da rotina;
- baixar de `dl.deno.land` ou do npm `deno` já foi barrado pelo modo automático numa sessão anterior;
- não existe workflow do Actions que rode o Deno.

Criar um workflow novo seria um canal novo, e a ordem veta isso. Há duas formas de destravar, e cada uma é uma decisão do Renato:
1. **Local (sem custo).** No PC do Renato, com Deno 2 e PG16, rodar
   `OD015_DIR=… V511_DIR=… bash supabase/testes/v5_12/rodar.sh` neste ramo. A etapa 11 roda:
   - `deno check central_v512.ts`;
   - `deno test --allow-run=psql --allow-env --allow-read`, sem rede e sem segredo.
2. **Sessão do D1.** Uma ordem assinada que libere explicitamente o download do Deno 2 (origem e versão fixas) para uso só local nesta suíte.

Depois do `deno test` real, o D3 reaudita a função.

## 4. Testes desta sessão

A saída completa está em `supabase/testes/v5_12/saida-ord-20261216-qfjvpewq.txt`. Ela mostra:
- `rodar.sh` com exit 0;
- todas as etapas anteriores ainda passando;
- novas: R-3, a contraprova do R-3 e as contraprovas do R-1;
- Deno: PENDENTE.

## 5. Para o D3

- R-3: avaliar o limite "1 estorno por `nao_enviado` por agente em 24 h". Ele é deliberadamente conservador: um segundo `nao_enviado` real só perde 1 do teto, nunca libera envio a mais.
- R-1: conferir as contraprovas.
- O-4: escolher o caminho de aprovação.
- A5 continua **não** autorizada e a chave continua desligada.
