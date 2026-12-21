# SOL v17 — candidata (D7, 21/12/2026)

Ramo isolado `claude/d7-sol-v17`, sobre a v16 corrigida `91f208c` (PR nº 14, que segue intocado e aguardando o Renato).
Sem merge e sem publicação.

## O que entra
1. **Central Hoje 2.1.0 do D5** (solutions-tests `caca77a`, pasta `usabilidade/d5-sol-v15-bcf76d9/`): `paineis/estudio-dia.js` e `.css`
   iguais aos do pacote, mais os trechos do index de `integracao-d7/sol-v16-hoje.patch` (CSS, script, `EstudioDia.iniciar()` no fim do
   `iniciar()` e `EstudioDia.limpar()` no `sair()`). Atalho Alt+H; Esc fecha. Só leitura (rota do D4 `GET /estudio/v1/pedidos`).
2. **Acompanhamento D1–D8 do D6** (`a1a6271`): pasta `aprovacao-visual/acompanhamento/` sem alteração e 1 linha do
   `integracao/sol-v15-acompanhamento.patch`. No modo demonstração não mostra dado fictício (aviso do próprio D6).
3. **Atualização e usabilidade** (lido como as mudanças da Central Hoje do D5): Joana como destino padrão para quem está no teste,
   Motor como opção separada marcada "pago" com o aviso de autorização antes do envio, pendências listadas até dispensar,
   alvos de toque de 44 px e atualização a cada 30 s com a aba visível.
4. **Canal D4**: produção continua na v4 (HML). A Central lê a rota real da v4 (teste J-15). As demandas visuais seguem com a
   conexão simulada (C-2 desligado) e passam no lab com a D4 v5.1 `fe1f0a3`.

## Testes (saídas em testes/v17/saidas/)
- D5 usabilidade 20/20 e integrado 4/4 (cópia com versão 17 em testes/v17/hoje-integrado.test.mjs).
- D6 acompanhamento: núcleo 17/17; e2e 9/9 numa cópia de trabalho com a A-1 desfeita, porque o teste do D6 confere que a proposta
  ainda casa com o arquivo antes de aplicá-la, e a v16/v17 já tem a correção.
- v14/rodar.sh e etapa7/rodar.sh: todos os arquivos com fail 0 (conta 29, integração 7, modos 10, painéis 15, parecer 8, v14 10...).
- Demandas: núcleo 15/15, e2e 11/11, no Estúdio 5/5; lab D4 v5.1 2/2. Ressalvas da etapa 7 10/10.
- Joana com D4 v4 real 16/16. J-07 agora escolhe o Motor pelo botão "Motor pago" (a Central faz da Joana o padrão; antes o teste
  trocava `E.ia` direto). J-15 novo: a Central Hoje lê a rota da v4 e nunca marca "automático" sem evidência.
- Assinatura e custódia: sem diferença para o main `bcf76d9`.

## Reversão
`git revert` dos commits do ramo, ou, depois de um merge futuro, `git revert -m 1 <merge>`. Para desligar só a Central Hoje, tirar a
linha do script `paineis/estudio-dia.js`; para o acompanhamento, tirar a linha `acompanhamento-no-estudio.js`.
