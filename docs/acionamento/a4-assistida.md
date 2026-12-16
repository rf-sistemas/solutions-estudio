# A4/T3 — aplicação assistida em homologação (parecer HE3LU4YP, nota 158)

**Autor:** D1 (conversa com o Renato, 16/12/2026) · **tarefa** `TSK-20261213-DEV102` · **ramo** `entrega/a4-assistida`, sobre `2583684` (QB798VR7).
Só homologação. **Nada aplicado, implantado, mesclado ou ativado.** Nenhum canal, permissão ou segredo foi tocado. Custo US$ 0.
Autorização de escopo: nota 156 (P-5 da A4 v5.12+v5.13 e sub-etapa A4-T3 v5.14, só HML; A5 **não** autorizada).

## 1. O que esta entrega muda

| Item | O que mudou | Prova |
|---|---|---|
| **R-1** | `70_verificacao_pos_a4.sql` virou **uma única consulta** com as 16 linhas e a coluna `total` ("16 de 16"). Novo `71_verificacao_pos_t3.sql`, no mesmo formato, para depois da v5.14. Novo `00_preverificacao_a4.sql`, também uma consulta, com 9 linhas de pré-condição. | `rodar.sh`: pós-A4 16/16 e pós-T3 16/16, em uma consulta cada |
| **R-2** | v5.15: o UPDATE do estorno confere `row_count`. Se não for exatamente 1 acionamento pendente, devolve 409 **sem gravar nada**. O UPDATE da fila também confere 1 linha; se não, desfaz a transação. | `46_teste_r2.sh`: 409 e foto idêntica antes/depois. Contraprova: a v5.15 anterior (`2583684`) grava impedimento e alerta |
| **O-4 Deno** | Etapa 11 do `rodar.sh`: `deno check central_v512.ts` e `deno test` dos **mesmos** testes da função (`central_v512.test.mjs` 6 casos e `central_a5.test.mjs` 4 casos), no runtime da função, contra o PG16 descartável. Sem Deno instalado, marca **PENDENTE** e não falha. | Pendente aqui: a instalação do Deno foi barrada pelo modo automático da sessão (ver §5) |

Os arquivos do pacote A4/T3 **não mudaram**. O sha256 é igual ao do `3d2cf184`:
- v5.12 `220ea054…792eea1`
- v5.13 `95754494…e767b4d`
- v5.14 `b00e6d04…d74128c`

As voltas também ficaram iguais.

## 2. Testes (PG16 16.15 local) — `saida-a4-assistida.txt`, `rodar.sh` exit 0

- Tudo o que já passava continua passando:
  - A1 77, A-01 31, A3 33, volta 19, A-03 10, T3 24;
  - concorrência 5/5, regressão v5.11 126 + T1;
  - contraprovas 51–54, node 9/9, função 6/6;
  - A5 77 + 31, A5 4/4, corrida A5.
- Novo:
  - pós-A4 16/16 em 1 consulta;
  - pós-T3 16/16 em 1 consulta;
  - R-2 com 409 sem escrita;
  - contraprova R-2.
- Deno real: **PENDENTE**.

## 3. BLOQUEIO encontrado na pré-verificação real (só leitura, hml, 16/12 13h)

`00_preverificacao_a4.sql` rodado no hml deu **5 de 9**:

| # | Item | Hoje |
|---|---|---|
| 1 | v5.10 aplicada | true |
| **2** | **v5.11 aplicada** | **false**: não existem `pts_central_v511` nem `central_travas` |
| 3–4 | v5.12/v5.13 ainda não aplicadas | true |
| 5 | nenhuma janela aberta | false (janela diurna aberta) |
| 6–7 | nada em voo | true |
| 8–9 | backup feito e fechado | false (ainda não feito) |

**Consequência.** A v5.12 recusa sozinha sem a v5.11: `raise exception 'v5.12 exige a v5.11 aplicada'`. Nada seria gravado.

A v5.11, por sua vez, **não é só SQL**. O roteiro dela (`ord-20261215-z22cpk2t.md`) exige três passos, nesta ordem:
- a ponte com token (`agente.mjs`/`executar.mjs`) no `main`, **antes** da SQL. Sem isso, as fases das rotinas D1/D3 passam a dar **422** e as rotinas param;
- a SQL v5.11;
- o patch da função `pts-hml` implantado.

Nenhum desses três passos está coberto pela nota 156.

**Decisão necessária (Renato, com parecer do D3):**
- **Opção 1:** autorizar uma etapa **A4-0 = v5.11 completa em HML**, nesta ordem:
  1. merge da ponte com token, feito pelo Renato;
  2. SQL v5.11;
  3. implantação do patch da função.

  Depois disso, a A4 segue este roteiro. A volta da v5.11 já existe (`od016_v5_11_volta.sql`).
- **Opção 2:** o D1 refaz a v5.12/v5.13 sobre a v5.10, sem a v5.11. Isso é um novo pacote, com nova auditoria do D3 e mais tempo.

## 4. Roteiro do Renato (SQL Editor do hml) — só depois da A4-0 e com a janela encerrada

1. Encerre a janela na Central. Não pode haver ordem acionada, recebida ou em execução.
2. **Backup:** o bloco do §4 da `ord-20261216-qb798vr7.md` (schema `pts_hml_bkp_a4`, 6 tabelas, `revoke`).
3. **Pré-verificação:** cole `supabase/testes/v5_12/00_preverificacao_a4.sql`. Deve dar **9 de 9**. Se não der, pare.
4. **A4:** cole e execute `supabase/pts_hml_v5_12_fila_intervalo.sql` e, depois, `supabase/pts_hml_v5_13_registro_maestro.sql`. Cada arquivo é uma transação.
5. **Verificação pós-A4:** cole `supabase/testes/v5_12/70_verificacao_pos_a4.sql`. Deve mostrar **16 linhas, todas `true`, total "16 de 16"**. Qualquer `false`: volta v5.13 → v5.12.
6. **A4-T3** (só com a decisão T3): `supabase/pts_hml_v5_14_t3_sem_redisparo.sql`, depois `71_verificacao_pos_t3.sql`, que deve dar 16 de 16. Volta: `od016_v5_14_volta.sql`.
7. Registre na DEV102: o horário, o print das 16 linhas e o md5 de cada SQL aplicada.

**A volta completa vai na ordem inversa:** função → v5.15 → v5.14 → v5.13 → v5.12 → (v5.11).

## 5. Deno real (O-4) — caminhos que dependem de autorização

- **Local** (PC do Renato ou outro ambiente isolado): instalar o Deno 2 e o PostgreSQL 16, clonar este ramo e rodar
  `OD015_DIR=… V511_DIR=… bash supabase/testes/v5_12/rodar.sh`.
  A etapa 11 roda `deno check` e `deno test --allow-run=psql --allow-env --allow-read`, sem rede e sem segredo.
- **Sessão do D1:** liberar o download do Deno (dl.deno.land ou o pacote npm `deno`) numa ordem assinada.
  A tentativa nesta sessão foi **barrada pelo modo automático**, e o D1 não contornou o bloqueio.
- Depois do `deno test` real, o D3 reaudita a função (O-4 do parecer).

## 6. Para o D3 (auditar)

- Conferir R-1: 1 consulta, 16 linhas, total.
- Conferir R-2: `row_count`, 409 sem escrita, contraprova.
- Conferir que os arquivos da A4/T3 ficaram idênticos.
- Avaliar o bloqueio do §3: opção 1 ou 2, e se a v5.11 auditada (nota 108 e seguintes) vale para a aplicação real.
- **Autonomia NÃO declarada:** depende da A6.
