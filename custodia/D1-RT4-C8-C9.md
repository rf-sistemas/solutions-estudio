# D1 · RT-4, C-8 e C-9 — v3 integrada com o D4 (23/12/2026) · laboratório, NÃO APLICADO NO HML

## v3 — integração com o D4 (`claude/d4-integracao-d1` @4b4bd02)
**Ramo:** `claude/d1-integracao-d4`, sobre o 4b4bd02 do D4. Só a `custodia/` muda; nenhum arquivo do D4 foi alterado (as mudanças propostas a ele estão em `custodia/integracao-d4/`).

### O ajuste `ajuste-custodia-atos.patch` (revisado e aplicado)
- **Atos N-2:** `RE_COORDENA` aceita `ato=N`; o corpo antigo, sem ato, continua aceito.
- **Ato e hora gravados:** precisam bater com o corpo assinado.
- **Sequência de atos:** os atos 1, 2, 3… não podem ter falta.
- **Suspensão:** invalida o que veio antes.
- **Ordem ou custo com a proposta suspensa:** acusado.
- **Custo além do assinado:** acusado.
- **Acréscimo do D1:** acionamento (custo lançado) **depois da validade assinada** também é acusado.
- **Testes:** `testes/atos.test.mjs`, 7/7. Os casos cobrem suspensão seguida de nova autorização, ato apagado no meio, hora gravada fora da folga e complemento falso.
- **Chave de serviço:** perdeu `execute` em `d1_fato_estado`, `d1_cadeia_decisao` e `d1_custodia_extra`. No HML, os chamadores (`pts_custodia`, `pts_api`, `pts_central`) são *security definer*, e a `service_role` nem tem `usage` no esquema `pts_hml`, por leitura de 23/12.

### L-1 — a passkey do Renato conferida DENTRO do banco (fecha LM-04, LM-05 e o reacionamento)
- **`sql/d1_passkey_banco.sql`:** confere ECDSA P-256 em PL/pgSQL, com o mesmo resultado do `conferir.mjs`.
  - A chave pública vem de `d1_chave_renato()`, gerada por `sql/gerar-chave-banco.mjs` a partir do `renato-passkey.json`.
  - Fica fixada na migração: a chave de serviço não troca.
  - Tempo: cerca de 40 a 70 ms por conferência.
- **Proposta ao D4** (`integracao-d4/d4_co_limites_passkey.patch`, 4 linhas): `d4_co_limites` recusa todo ato cuja assinatura não confira no banco.
  - Valem por ela: o coordenador, a porta direta (`emitir` e `acionar`), a trava e o reacionamento.
  - Se a função faltar, tudo fica recusado.
- **Resultado:**
  - autorização ou complemento falsos gravados com a chave de serviço são recusados **na gravação**;
  - linha adulterada por baixo, com os gatilhos desligados, para a porta direta e o acionamento.
- **Testes:** `testes/fechamento-d4.test.mjs`, LF-04 a LF-07, 4/4. Na contraprova sem a proposta, LF-04 a LF-06 reprovam: 1/4.
- **Testes do D4 afetados:** LM-04 e LM-05 deixam de ser limites e reprovam como esperado; ficam substituídos por LF-04 e LF-05. CO-07 e CO-36 precisam do ajuste `integracao-d4/testes-co07-co36-L1.patch`. Com ele, a coordenação dá 46/46.

### L-2 — a janela também conferida no banco
- **`sql/d1_janela_passkey.sql`:** troca pontual em `pts_central_janela('abrir')`. A âncora é única e existe no HML (md5 `a6183839…`).
- O banco confere a passkey sobre o texto canônico da ordem (o `canonicoOrdem`). Também exige que agentes, teto24, escopo, fim, versão e humano sejam os do **texto assinado**.
- Antes, a função usava esses valores soltos no pedido.
- **Testes:** `testes/janela-banco.test.mjs`, 6/6, mais o JN-07: as janelas reais do HML com a chave real conferem no banco. Os dados reais ficam só no repositório privado.
- **Observação para o D4:** o laboratório dele usa uma passkey de teste para a coordenação e outra para a janela. Para rodar a L-2 nas suítes dele, as duas precisam ser a mesma, como no real.

### Resultados (v3)
| Suíte | Resultado |
|---|---|
| D3 5db61c5, versão integrada + L-1 (`d3.sh d1`) | 21/21 |
| Coordenação do D4 + L-1 | 44/46 sem mudar os testes (CO-07 e CO-36); 46/46 com o patch de testes |
| Limites do D4 + L-1 | LM-01, 02, 03, 06 ✔; LM-04 e 05 fechados (agora LF) |
| Fechamento LF-04 a LF-07 | 4/4 (contraprova 1/4) |
| Passkey no banco | 11/11, banco = conferidor em 40 corpos aleatórios; volta idêntica |
| Janela no banco | 6/6 (+ JN-07 real no privado); volta idêntica |
| Atos (conferidor) | 7/7 |
| Portão RT / R / K | 11/11 · 6/6 · 5/5 |
| Integração (regra única + L-1 + L-2) | sem função interna executável pela chave de serviço; volta conjunta idêntica |

### Ordem de aplicação (só com autorização)
1. Decisão segura.
2. Coordenação, com a linha L-1.
3. `d1_chave_renato`, gerada do `renato-passkey.json`, depois de conferir a impressão.
4. `d1_passkey_banco.sql`.
5. `d1_custodia_estados.sql`.
6. `d4_c8_registro.sql`.
7. `d1_janela_passkey.sql`.

A volta é na ordem inversa.

### Riscos que restam
- Quem administra o banco (postgres) apaga a ÚLTIMA suspensão (LM-02, aceito) ou troca funções.
- O que já foi enviado ao GitHub antes de uma recusa não se desfaz.
- Cada chamada de `d4_co_limites` refaz a conferência. Se a rodada ficar lenta com muitas propostas, dá para guardar o resultado por transação.

---

# v2 (anterior)

**Ramo e base**
- **Ramo:** `claude/d1-rt4-c8-c9-v2`, sobre a base atual do D4 `4dad3b9` (`claude/d4-coordenacao-correcoes`).
- **Ponto de partida:** a `custodia/` do D1 @`731d26a`, com a `sugestao-d1.patch` do parecer D3 `5db61c5` revisada e adotada.
- Só a `custodia/` muda. Nenhum ramo do D4 foi alterado.

## Achados do parecer `5db61c5`

| # | Correção | Testes do D3 |
|---|---|---|
| P-1 | Na coordenação, tarefa **sem ordem emitida** não tem fato nenhum: nada avança | DE-01 ✔ |
| P-2 | Na coordenação, o parecer é **sempre** Ed25519 (`d4_co_parecer`), com ou sem `so_ed25519`; a regra concorda com o coordenador do D4 | DE-02 ✔, DI-02 ✔ |
| P-3 | O conferidor lê `complementar`: o complemento assinado pelo Renato é custódia válida | DK-01 ✔ |
| P-4 | Ordens somadas contra o número assinado (autorização + complementos daquele ciclo) e emitidas dentro da validade assinada; ordem vencida sem recebimento não conta | DK-02 ✔, DK-03 ✔ |
| P-5 | Decisão disfarçada é acusada mesmo **mudando de tarefa** (a cadeia é buscada pelo número da decisão) ou com a **data recuada** para antes da chave (o evento assinado do período impede o "anterior à custódia") | DC-01 ✔, DC-02 ✔ |
| P-6 | Tarefa **devolvida** só volta a andar com trabalho **posterior à devolução** (ordem recebida e concluída depois dela). Com correção exigida, entrega nova é obrigatória | DE-04 ✔, DI-04 ✔ |
| P-7 | A fonte da listagem é a `d4_co_custodia` do D4: ordem que cita a proposta no texto aparece mesmo com o vínculo apagado | DK-05 ✔ |
| P-8 | A autorização que sustenta uma ordem do período vem na listagem e é conferida, mesmo assinada antes dele: sem alarme falso | DK-04 ✔ |
| N-6 (parte do D1) | Item de **revisão**: entra em execução ao ser recebido, termina em `executada` ao ser concluído e não vai à decisão do Renato (não há entrega) | DE-03 ✔ |

**Revisão da sugestão do D3.** Adotei a sugestão inteira: confere com o código do D4 @`4dad3b9` (formato `COORDENA/1 complementar … mais_ordens=… mais_custo_brl=…`, `d4_co_parecer`, `d4_co_custodia`).

Acrescentei uma coisa: o fato de `em_teste` e `aguardando_aprovacao` passa a levar também `arquivo` e `sha256` do parecer. Assim o registro do D4 tira a evidência da **mesma regra** e não precisa de leitura própria.

**Encerrados e preservados**
- Portão RT do D3: 11/11 com o conferidor oficial.
- R-01 a R-06, K-01 a K-05, DC-03, DC-04, DC-05 e DE-05.
- DI-01 e DI-03 (CJ-21 refeito).

## Uma regra só: `d1_fato_estado`

`custodia/integracao-d4/c8_registro_regra_unica.sql` é a **proposta ao D4** e substitui o `coordenacao-d4/proposta-d1/c8_estados_pts.sql`:

| Função (dono D4) | O que faz |
|---|---|
| `d4_c8_motivo` | Devolve o erro da regra do D1, sem regra própria. A `d4_c8_fatos` deixa de existir |
| `d4_c8_trava` | Gatilho que aplica a mesma regra em **qualquer** gravação de estado (fecha **P-9**) |
| `d4_c8_registrar` | A Central registra pelos fatos que a regra devolve (ordem, commit, parecer, arquivo, sha256). O item de revisão para em `executada` |

O `registrar_evento` **não** recebe mais o trecho do D4: a checagem já está lá pela troca do D1.

**Ordem de aplicação:**
1. Decisão segura.
2. Coordenação.
3. `custodia/sql/d1_custodia_estados.sql`.
4. Esta proposta.

A volta é na ordem inversa e devolve funções, permissões e gatilhos **idênticos** (`testes/rodar-integracao-d1.sh`).

## Resultados (Postgres 16 descartável, chaves de teste, sem rede)

| Suíte | Resultado | Arquivo |
|---|---|---|
| Testes do D3 (`5db61c5`), com o registro original do D4 | **19/21**. Faltam DE-06 e DE-07, ambos do D4 | `saidas/d3-5db61c5-com-c8-do-d4.txt` |
| Os mesmos testes, com a proposta de regra única | 19/21. O DE-06 refeito sobre o banco com a trava (`novo(JUNTO)`) **passa** | `saidas/d3-5db61c5-com-regra-unica.txt` |
| Portão RT do D3, com o conferidor oficial | 11/11 | `saidas/rt4-portao.txt` |
| D1 R-01..R-06 e volta idêntica | 6/6 | `saidas/rt4-portao.txt` |
| D1 K-01..K-05 | 5/5 | `saidas/coordenacao-d1.txt` |
| Regra única e volta conjunta D1 + proposta ao D4 | ✔ | `saidas/integracao-d1.txt` |

## O que fica com o D4 antes da auditoria conjunta

1. **DE-07:** o coordenador chama `d4_c8_registrar` a cada rodada, para cada tarefa de proposta ligada, depois de ler as conclusões. Pede uma operação nova em `pts_d4_coordenacao`.
2. **Regra única:** adotar `custodia/integracao-d4/c8_registro_regra_unica.sql` no lugar do `c8_estados_pts.sql`, e retirar `c9_rt4_custodia.sql` e `conferidor-rt4-c9.patch`.
3. **Bases de teste:**
   - usar o conferidor oficial, sem aplicar patch sobre ele;
   - no **W1**, trocar a proposta antiga pelo oficial e manter os seis disfarces;
   - refazer **CO-36 e CO-37**;
   - trocar o **CJ-21** pelo **DI-03**.
4. N-1, N-2 e N-3 do parecer `232d00d`.

**Decisões do Renato:**
- quais emissores podem registrar em cada projeto;
- ligar `so_ed25519`;
- decidir se `c8_estados_central` vale para todas as tarefas;
- implantação.
