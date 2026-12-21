# SOL v17 — candidata (D7, 21/12/2026)

Ramo isolado `claude/d7-sol-v17`, sobre a v16 corrigida `91f208c` (PR nº 14, que segue intocado e aguardando o Renato).
Sem merge e sem publicação.

## O que entra
> Atualizada em 21/12, por volta de 17:35Z: só a Central Hoje passou para a 2.3.0 (D5 `34d179d`). Antes, por volta de 17:15Z: Central Hoje **2.2.0** (D5 `68e9a0f`) e Acompanhamento D6 `57c353b`, com atualização
> padrão de 5 min (alterável). Os resultados abaixo são do conjunto atualizado.

1. **Central Hoje 2.3.0 do D5** (solutions-tests `34d179d`; antes 2.2.0 `68e9a0f` e 2.1.0 `caca77a`, pasta `usabilidade/d5-sol-v15-bcf76d9/`): `paineis/estudio-dia.js` e `.css`
   iguais aos do pacote, mais os trechos do index de `integracao-d7/sol-v16-hoje.patch` (CSS, script, `EstudioDia.iniciar()` no fim do
   `iniciar()` e `EstudioDia.limpar()` no `sair()`). Atalho Alt+H; Esc fecha. Só leitura (rota do D4 `GET /estudio/v1/pedidos`).
2. **Acompanhamento D1–D8 do D6** (`57c353b`): pasta `aprovacao-visual/acompanhamento/` sem alteração e 1 linha do
   `integracao/sol-v16-acompanhamento.patch`, com `data-intervalo="300"` (5 min; a pessoa troca no seletor "Atualizar" e a
   escolha fica no aparelho). Inclui os ajustes de textos, indicadores (cinco situações), impedimentos vencidos só com evidência
   e alerta de dados antigos. A Central Hoje segue em 30 s. No modo demonstração não mostra dado fictício (aviso do próprio D6).
3. **Atualização e usabilidade** (lido como as mudanças da Central Hoje do D5): Joana como destino padrão para quem está no teste,
   Motor como opção separada marcada "pago" com o aviso de autorização antes do envio, pendências listadas até dispensar,
   alvos de toque de 44 px e atualização a cada 30 s com a aba visível.
4. **Canal D4**: produção continua na v4 (HML). A Central lê a rota real da v4 (teste J-15). As demandas visuais seguem com a
   conexão simulada (C-2 desligado) e passam no lab com a D4 v5.1 `fe1f0a3`.

## Testes (saídas em testes/v17/saidas/)
- D5 (2.3.0): usabilidade 27/27 (U-25, U-26 e U-27 são as diferenças da 2.3.0), integrado 5/5 e conjunto Hoje × Acompanhamento 4/4
  (testes/v17/hoje-acompanhamento-conjunto.test.mjs, cópia do D5). C-2 (trava M-08) e C-3 (caminho do iframe na prévia) seguem
  resolvidas: modos 10/10 e painéis 15/15 com P-15 (cópia com versão 17 em testes/v17/hoje-integrado.test.mjs).
- D6 acompanhamento: núcleo 25/25; e2e 11/11 numa cópia de trabalho com a A-1 desfeita e a linha sem `data-intervalo` (o teste do
  D6 aplica a correção e procura a linha original). O padrão de 5 min e a troca pela pessoa: testes/v17/acompanhamento-intervalo 2/2.
- v14/rodar.sh e etapa7/rodar.sh: todos os arquivos com fail 0 (conta 29, integração 7, modos 10, painéis 15, parecer 8, v14 10...).
- Demandas: núcleo 15/15, e2e 11/11, no Estúdio 5/5; lab D4 v5.1 2/2. Ressalvas da etapa 7 10/10.
- Joana com D4 v4 real 16/16. J-07 agora escolhe o Motor pelo botão "Motor pago" (a Central faz da Joana o padrão; antes o teste
  trocava `E.ia` direto). J-15 novo: a Central Hoje lê a rota da v4 e nunca marca "automático" sem evidência.
- Assinatura e custódia: sem diferença para o main `bcf76d9`.

## Reversão
`git revert` dos commits do ramo, ou, depois de um merge futuro, `git revert -m 1 <merge>`. Para desligar só a Central Hoje, tirar a
linha do script `paineis/estudio-dia.js`; para o acompanhamento, tirar a linha `acompanhamento-no-estudio.js`.
