# D1 · RT-4, C-8 e C-9 — v2 (23/12/2026) · laboratório, NÃO APLICADO NO HML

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
