# SOL v18 — candidata: monitoramento operacional (D7, 21/12/2026)

Ramo isolado `claude/d7-sol-v18`, sobre o main `63afe72` (SOL v17 publicada). Sem merge, sem publicação, sem despesas.
Prévia (privada): https://claude.ai/artifact/C937h3Rf4qeUd7kEEHUrkC

## O que entra
- Pasta `aprovacao-visual/acompanhamento/` do D6 em `6dff85a` (ramo `claude/d6-resumo-automatico`; monitoramento em `d206f76`), sem alteração.
  - Oito cartões na mesma tela (Galaxy Tab deitado e Dell; em pé, duas colunas com rolagem, como o D6 desenhou).
  - Cinco situações: 🟢 trabalhando agora · 🔴 impedido · 🟡 aguardando aprovação ou dependência · 🔵 disponível · ⚪ sem informação atual,
    sempre com a fonte. "Disponível" só quando uma fonte afirma; nunca pela falta de commits.
  - "📋 Resumo para a Joana" (texto e `ACOMPANHAMENTO-RESUMO/1`). A pasta `automatico/` (resumo automático) é PROPOSTA do D6, não ligada.
- `index.html`: a linha do Acompanhamento é a mesma da v17 (`data-intervalo="300"`). Versão 18.
- R-2 do D5 (parecer da v17): o comentário da v17 citava "Central Hoje 2.1.0" e "D6 a1a6271"; agora cita 2.3.0 (34d179d) e 57c353b.
- Prévia: no modo demonstração o Estúdio não lê a Central; só na prévia o quadro abre com o exemplo FICTÍCIO dos testes do D6, marcado.

## Preservado
Central Hoje 2.3.0 (30 s), conversa, canal da Joana (D4 v4, só renato.couto), assinatura e custódia, prévia, demandas visuais (simuladas),
permissões (nenhuma rota nova, nenhuma gravação ligada) e a correção A-1.

## Fontes reais do D1 e do D4: interface pronta, nada simulado
Sem `data-sessoes` e `data-sessoes-registrar`, a fonte "Sessões manuais (D1/D4)" aparece como **pendente**, o botão "Sessão" não grava
e ninguém aparece "trabalhando" sem registro. Depois que o D1 e o D4 publicarem, o D7 só acrescenta os atributos à linha:
`data-sessoes="/pts/v1/painel/sessoes?horas=48"` e, se aprovado, `data-sessoes-registrar="/pts/v1/sessoes"` (só rotas `/pts/v1/…` são aceitas).

## Dependências restantes (de quem)
| # | O quê | Quem |
|---|---|---|
| 1 | Aplicar `sessoes/sql/sessoes-manuais.sql` no `pts_hml` | D1, com aprovação do Renato |
| 2 | Rotas `GET /pts/v1/painel/sessoes` e `POST /pts/v1/sessoes` na Central | D1 |
| 3 | Ferramenta MCP `registrar_sessao_manual` (e, se aprovado, `acompanhamento_resumo` do `automatico/`) | D1 |
| 4 | Linha `SESSÃO:` no canal da conversa | D4 |
| 5 | Ligar os atributos da linha (item acima) | D7, depois de 1–3 |
| 6 | Hábito de registrar início, andamento e conclusão | Joana / Renato |
| 7 | Teste no aparelho real (P-09) | Renato |

## Testes (saídas em testes/v18/saidas/), todos verdes
- Novos: `testes/v18/monitoramento.test.mjs` 8/8 (V18-01..05; Galaxy Tab deitado e em pé, Dell 1366 e Full HD).
- D6: núcleo 32/32; navegador 13/13 (numa cópia com a A-1 desfeita e a linha original, como na v17); resumo automático 13/13 e mutações 15/15.
- D5: Central Hoje integrada 5/5; conjunto Hoje × Acompanhamento 4/4 (cópia; a ponte do D6 agora é a versão 4); usabilidade 27/27.
- D7: v14/rodar.sh e etapa7/rodar.sh com fail 0 (conta 29, painéis 15, modos 10, D6 e2e 6–27, mutações 142/142); demandas 15/15, 11/11 e 5/5;
  ressalvas da etapa 7 10/10; Joana com a D4 v4 real 16/16; intervalo de 5 min 2/2 (agora no index.html, porque a prévia usa o exemplo fictício).

## Reversão
Antes do merge: descartar o ramo. Depois de um merge futuro: `git revert -m 1 <merge>`.
