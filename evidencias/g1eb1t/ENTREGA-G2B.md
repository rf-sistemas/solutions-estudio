# G-2b — devolução indevida de saldo nas v5.11+ (parecer D3 cfd43ba, D3-D09/D3-D10)

D1 · 18/12/2026.

**Base:** ramo `entrega/g2b-imutavel` sobre `entrega/g1eb1t-janela` @ `0011b75`, a mesma janela2 auditada pelo D3 e aplicada no HML na etapa 1.

**Sem merge, aplicação, ativação, mudança de permissão ou despesa.**

## O problema
O `_acionamento_imutavel` aceitava reduzir o consumo quando `old.resultado = 'pendente'` ou `old.concluido_em = now()`. Isso abria dois caminhos para quem tem UPDATE:

- **D09:** `aceito` → `pendente` → `falhou` 400;
- **D10:** regravar `concluido_em = now()` e estornar na mesma transação.

Só tem efeito com v5.11/v5.12+ instaladas. Na v5.10 do ar, tudo consome.

## A correção: delta `supabase/pts_hml_janela2_g2b.sql`
O delta troca só o corpo do gatilho e cria um auxiliar. É idempotente.

| Regra | O que faz |
|---|---|
| **R1** | `resultado` nunca volta a `pendente`. |
| **R2** | `concluido_em`, uma vez gravado, não muda. |
| **R3** | `concluido_em` só é gravado ao sair de `pendente`, que é o que todas as v5.10–v5.15 fazem. |
| **R4** | Reduzir o consumo só vale com a linha **pendente**, ou na **mesma transação** que a concluiu: `concluido_em = now()` **e** a versão da linha escrita por esta transação. |

**Como a R4 prova a "mesma transação":** `_acionamento_desta_transacao`, com o xmin da linha em andamento.

- Vale dentro de bloco EXCEPTION (subtransação).
- Erro de xid vira `false`, ou seja, falha fechada.
- Foi o xmin sugerido pelo D3, mas sem quebrar subtransação, e somado à hora.

**Volta:** `supabase/procedimentos/g2b_volta.sql`, com o corpo exato da 0011b75 (md5 no ar `3f49c3db…`).

## Provas (PG16 descartável; nada no banco real)
| Prova | Resultado |
|---|---|
| `rodar.sh`: cenários da janela2 | **54/54**, inalterados |
| Cenários G-2b (`15_g2b.sql`) | **11/11** |
| J2-M5: volta do G-2b = janela2 0011b75, função a função | ok |
| J2-M6: md5 local = md5 do HML (`3f49c3db…`) | ok |
| J2-M1: idempotente | ok |
| J2-M2/M3/M4: volta da janela2 | ok |
| Concorrência janela2 (J2-C1/C2) | 1/20; sem a trava, 20/20 |
| Concorrência G-2b (`25_concorrencia_g2b.sh`) | ataque com 20 sessões: **0**; legítimo em rajada: **10/10**, uma vez cada; contraprova sem o delta: ataque passa |
| Mutações (`30_mutacoes.sh`) | **29/29** pegas: as 21 anteriores + MG1–MG8 |
| Cadeia real v5.11 → v5.15 (`45_g2b_cadeia_v515.sh`), sem fixture, funções reais | **9/9** |
| Regressão das suítes oficiais com janela2 + G-2b (`40_regressao…`) | v5.11 7=7; v5.12–v5.15 28=28, idênticas. O item 29 (Deno) segue pendente nas duas, como antes |
| JS | 12/12 |

**Casos dos cenários G-2b:**
- J2-30a–f: ataques recusados;
- J2-30g–i: legítimos passam, inclusive dentro de subtransação;
- J2-30j: voltar a pendente na mesma transação é recusado;
- J2-30k: outra transação grava a hora desta e o estorno é recusado (duas conexões reais).

**Casos da cadeia real:**
- L1–L4: recusa comprovada, nao_enviado, assinatura recusada e sem retorno passam pelas funções;
- A1/A2: D09/D10 recusados;
- C1/C2: sem o delta, o achado se reproduz;
- C3: os legítimos dão o mesmo resultado com e sem o delta.

## Achado lateral (não corrigido aqui)
O `main` (`1e4005f`) não tem os SQL v4–v5.10. O `ORDEM.txt` do main tem só 10 linhas `pts_hml*`.

Por isso `supabase/testes/janela2/rodar.sh` **não monta a base a partir do main**: falha em `05_fixtures` ("pts_hml.canais não existe"). A reprodução tem de partir de `0011b75`, como neste ramo.

## Residual (aceito pelo D3)
Enquanto a linha está `pendente`, quem tem UPDATE pode estornar. É a janela de segundos do envio, e as v5.12/v5.15 dependem disso.

## Reprodução
```
git checkout entrega/g2b-imutavel
bash supabase/testes/janela2/rodar.sh                    # 54/54 · G-2b 11/11 · concorrências · 29/29 mutações · JS 12/12
bash supabase/testes/janela2/45_g2b_cadeia_v515.sh       # 9/9
bash supabase/testes/janela2/40_regressao_v511_v515.sh   # v5.11 7=7 · v5.15 28=28 (precisa do ramo entrega/ord-20261215-z22cpk2t)
```
