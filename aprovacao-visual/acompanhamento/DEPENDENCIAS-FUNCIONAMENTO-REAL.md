# Monitoramento D1–D8 — o que falta para funcionar de verdade (21/12/2026)

O painel, o núcleo, o leitor de sessões e o SQL estão prontos e testados. O que depende de outros:

| # | Dependência | Quem | Sem ela | Esforço estimado |
|---|---|---|---|---|
| 1 | Integrar a linha do painel no Estúdio (patch de 1 linha já entregue: `integracao/sol-v15-acompanhamento.patch` ou `sol-v16-…`) | D7 | painel só na prévia | já pronto |
| 2 | Aplicar `sessoes/sql/sessoes-manuais.sql` no `pts_hml` (homologação) | D1, com aprovação do Renato | sessões manuais não têm onde gravar | SQL pronto e ensaiado |
| 3 | Rotas `GET /pts/v1/painel/sessoes` e `POST /pts/v1/sessoes` na função da Central | D1 | leitura/gravação indisponíveis (painel mostra "pendente") | 2 rotas finas sobre as funções |
| 4 | Ferramenta MCP `registrar_sessao_manual` | D1 | Joana e sessões Claude não registram direto | 1 ferramenta |
| 5 | Linha `SESSÃO:` no canal de conversa | D4 | quem trabalha pela conversa não registra | leitor pronto (`sessoes-manuais.js`) |
| 6 | Acrescentar `data-sessoes` (e, se aprovado, `data-sessoes-registrar`) na linha do painel | D7, após 2–3 | idem 3 | atributos |
| 7 | Combinar com cada desenvolvedor o hábito de registrar início/andamento/conclusão | Joana / Renato | D4–D8 seguem ⚪ (com envios ao ramo como prova de trabalho) | — |
| 8 | (Opcional) Maestro real publicado: estado "livre" vira 🔵 | D1 | 🔵 só por conclusão com "disponível" ou pela Central | — |
| 9 | (Opcional) Correção A-1 de largura das telas de gestão | D7 | ver `integracao/proposta-d7-gestao-largura.patch` | 1 linha |
| 10 | Teste no aparelho real (Galaxy Tab e Dell) | Renato | pendência P-09 | — |

Custos: nenhum serviço novo, nenhuma despesa. O painel só lê; a única gravação prevista é a sessão manual, pela Central, e só
quando os atributos 3 e 6 forem ligados.

Não interfere no D7 (a linha do Estúdio é a mesma; os atributos novos são opcionais) e não duplica o D8 (validação ponta a ponta
continua com o D8; aqui só há os testes do próprio painel).
