# Evidências · teste automático completo Renato ↔ Joana (D8)

**Veredito: INCOMPLETO** · mensagens no teste: 0 · anteriores à assinatura (não contam): 2

F2 (outro login → 403) segue **pendente de login real**; não faz parte deste veredito.

## Prontidão (antes do teste)

| # | item | valor | situação |
|---|---|---|---|
| 1 | SQL v0.2 do D1 (md5 da função prova_eventos) | ada73bd4be94ab383e4a793b8d04e4e2 | ok |
| 2 | ciclo automático (prova_eventos_ciclo) | prova_eventos_ciclo() | ok |
| 3 | pg_net instalado | 0.20.4 | ok |
| 4 | agenda eventos-estudio ativa (passo 4) | ausente | PENDENTE |
| 5 | última execução da agenda | nenhuma | PENDENTE |
| 6 | assinaturas ativas do evento solutions.estudio.mensagem (passo 3; precisa ser 1) | 0 | PENDENTE |
| 7 | prazo da assinatura (renovação diária do ChatGPT; precisa de folga > 1 h) | sem assinatura | PENDENTE |
| 8 | login MCP da Joana ativo (papel joana) | 1 | ok |
| 9 | canal do D4 (versão do banco) | estudio_joana/4 | ok |
| 10 | cadeia de eventos do canal íntegra | {"ok": true, "status": 200, "eventos": 4, "quebras": 0} | ok |
| 11 | envios do Estúdio presos (não entregues, sem 410) | 0 | ok |
| 12 | Motor sem autorização (o teste não usa o Motor) | 0 | ok |

## Por mensagem

| protocolo | seq | tipo | entrega | leitura | resposta | confirmação | 1. | 2. | 3. | 4. | 5. | 6. | códigos |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| DEM-20261221-DQTF2EB2 | 1 | pedido | — | 26,0 s | 41,8 s | — | ok | fora | fora | fora | fora | fora | E-SEM-ASSINATURA |
| DEM-20261221-DQTF2EB2 | 3 | mensagem_solicitante | — | 39,2 s | 45,0 s | — | ok | fora | fora | fora | fora | fora | E-SEM-ASSINATURA |

Tempos contados a partir da mensagem gravada no canal (t0). Leitura = 1ª ferramenta da Joana depois da entrega (ou estudio_pedido/estudio_caixa).

## Tempo de resposta (mensagens no teste)

| etapa | n | mínimo | mediana | máximo |
|---|---|---|---|---|
| entrega | 0 | — | — | — |
| leitura | 0 | — | — | — |
| resposta | 0 | — | — | — |
| confirmacao | 0 | — | — | — |

Referência do 1º teste real (caixa manual, 21/12 03:00Z): resposta em 41,8 s (pedido) e 45,0 s (mensagem).

## Códigos encontrados

- **E-SEM-ASSINATURA**: não havia assinatura ativa do evento quando a mensagem foi enviada (passo 3 do D1 pendente ou vencido)

## Origem das evidências

- ../../../saidas/automatico/hml-acompanhar-20261221.json: sha256 3deb9634b4e21f47977a84dc73fe71a244ff7fae2d2b341e7ebfb94b0e1aa530
- ../../../saidas/automatico/hml-prontidao-20261221.json: sha256 e18c3c2473e5ef539500edc1eb1fe21110a998fd40029b757c3f9d0425419095
