# Roteiro final de homologação — TSK-20261217-G1EB1T (janela personalizada)

**Só com:** parecer do D3 sobre o delta, autorização escrita do Renato para aplicar no HML (`lxotkjkthjviuectamtl`) e nenhuma atividade em andamento na Central.
Este roteiro não foi executado. Ele não traz segredo, não muda permissão e não tem despesa: a política deixa custo e orçamento em R$ 0.

## 0. Antes (somente leitura)
1. Conferir que nenhuma janela está aberta: `select ordem_id, fim from pts_hml.janelas where encerrada_em is null` → 0 linhas. Se houver, encerrar pela tela e esperar o ciclo.
2. Fotografar o estado atual:
   - md5 de `pts_central_janela` = `1d8882fd65d8094b28a65ab310ced0e5`;
   - md5 de `_janela_imutavel` = `b4ba97421305920bca467e6303d19b40`;
   - `canais` (D1 12/10, D2 12/10, D3 6/30, todos `ativo=false`);
   - contagem de `acionamentos_central` nas últimas 24 h por agente.
3. Conferir que a política proposta é a decidida pelo Renato: D1 teto 24 h = 12, máximo por janela = 12, custo 0 e orçamento 0; **D2 e D3 bloqueados**.

## 1. Aplicar (uma transação, pelo SQL Editor ou migração)
4. `supabase/pts_hml_janela2_g1eb1t.sql` (idempotente; J2-M1).
5. Conferir:
   - `pts_central_janela('situacao','{}')` traz saldos dos 3 agentes;
   - D2 e D3 com `bloqueado: true`;
   - os quatro gatilhos (`acionamento_guarda`, `acionamento_imutavel`, `acionamento_sem_truncate`, `politica_auditada`) presentes e ligados;
   - `select pts_hml._fixture_local()` = false.

## 2. Função e tela (depois da imagem aprovada)
6. pts-hml v2.13 (`index.ts` + `central.ts` deste ramo). O deploy só com a autorização.
7. `atividade.html` cen 6 + `custodia/ordens-core.mjs` (JANELA/2), depois da imagem aprovada pelo Renato.

## 3. Primeiro ensaio — só D1
8. Na tela, escolher **Só D1**, duração 1 h, quantidade 1, escopo = 1 tarefa de teste. Assinar com passkey.
   - O texto assinado tem de mostrar `JANELA/2 dev1-claude=1 | teto24 dev1-claude=12 | escopo TSK-… | só homologação`.
9. Emitir uma ordem dessa tarefa para o D1. Conferir:
   - um único acionamento;
   - saldo da janela 0;
   - `usados_24h` subiu 1;
   - `limite_dia` do canal continua 12.
10. Contraprovas no ar, sem acionar ninguém:
   - segunda ordem do D1 → impedimento "quantidade autorizada na janela já usada";
   - ordem de outra tarefa → impedimento "escopo";
   - tentar abrir janela com D2 ou D3 → 403 bloqueado.
11. Encerrar a janela (ou esperar o fim). O ciclo fecha e o canal volta a desligado.

## 4. Decisão
12. Ir adiante (go): as 11 conferências ok e o alerta `politica_alterada` sem registro inesperado. Parar (no-go): qualquer divergência → passo 13.

## 5. Volta
13. Encerrar a janela aberta: a volta **recusa** se houver janela aberta (G-1, J2-M4).
14. `supabase/procedimentos/g1eb1t_volta_janela2.sql`. Conferir:
   - md5 de `pts_central_janela` = `1d8882fd…` (J2-M3);
   - os gatilhos e as funções novas não existem mais;
   - `acionamentos_central` e `janelas` preservados.
15. Função de volta à v2.12 (commit 56ce71c) e tela de volta à cen 5.

## 6. Depois, com as v5.11..v5.15
Ver `supabase/integracao/g1eb1t/INTEGRACAO.md`: janela2 antes, v5.11+ por cima e o patch de `central_v511.ts`.
