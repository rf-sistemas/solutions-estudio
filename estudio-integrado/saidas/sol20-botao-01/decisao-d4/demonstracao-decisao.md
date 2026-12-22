# Demonstração integrada: decisão segura do D8 com o contrato do D4 e a tela congelada do D7

Piloto oficial: botão Consultar #6B7280 → #1D4ED8, altura 40 → 48 px (campo ao lado continua com 40 px).
Laboratório só com dados fictícios: Central do D4 @825bd24 real em Postgres descartável, Maestro do D1 @040253f real, tela do D7 @83f6ccd sem alteração.
Passkey, sessão do Renato e GitHub são do laboratório. A publicação é simulada (nada sai do laboratório).

## Resultados

| Conjunto | Resultado |
|---|---|
| Decisão segura (D-01..D-07) | 7/7 |
| Suíte CONTRATO-ALVO/1 do D3 (37 regras) | 31 OK · 2 FALHA · 4 SEM PROVA |
| Contraprova (uma regra desligada por vez) | 21 de 21 |
| Encaixe da Joana RC2 (R2-00..R2-04) | v4 5/5 · v54 5/5 |

## Telas (D7 @83f6ccd, modo de decisão do laboratório)

- 1. A Central do D4 apresentou a prévia (selo APR-, 10 min, um uso). A tela do D7 mostra as duas versões e libera o Aprovar.
  ![31-d4-aguardando-renato](telas/31-d4-aguardando-renato.png)
- 2. O Renato tocou em Aprovar. O envio saiu pelo cliente do D4 (montarDecisao + passkey fictícia); a Central releu o GitHub do laboratório e gravou a decisão 1.
  ![32-d4-aprovada](telas/32-d4-aprovada.png)
- 3. Autorização registrada (decisão 2). A Central guarda 'publicada'; o D8 e a tela mostram 'Autorizada'. Publicar continua bloqueado nesta tela e nada foi publicado.
  ![33-d4-autorizada-nao-publicada](telas/33-d4-autorizada-nao-publicada.png)
- 4. Um commit novo chegou ao ramo depois da aprovação. A Central diz 'o código mudou'; o D8 derruba aprovação e autorização, avisa o Renato e a tela recusa a leitura.
  ![34-d4-codigo-mudou-depois](telas/34-d4-codigo-mudou-depois.png)

## O que cada item da ordem mostrou

| Item | Evidência |
|---|---|
| Item 2 · contrato DECISAO-MAESTRO/1 | apresentar → decisoes → conferir → situacao da Central do D4 @825bd24 (código real, Postgres descartável). sha256 da tela no D8 = na Central: 312dec34b1b0f430… |
| Item 4 · código mudou depois | o código mudou: o ramo está em db7417f → D8: aprovação e autorização invalidadas; publicar: "sem aprovação visual vigente" |
| Item 4 · prévia alterada | a prévia guardada foi alterada (depois.png) |
| Item 4 · parecer alterado | o parecer registrado da auditoria não é mais APROVADO deste commit · o arquivo do parecer não existe mais |
| Item 5 · queda depois da gravação | decisão 1 recuperada da Central; 1 registro só |
| Item 6 · autorização ≠ publicação | Central "publicada", D8 "autorizada", tela "autorizada"; publicações antes do passo separado: 0; depois: 1, simulada |
| CA-9 · mesma identificação, outro texto | conflito guardado (44 px → 40 px) e avisado à Joana |
| CA-8 · mesmo pedido, outra identificação | Você já pediu isso em PED-20261222-3A0DE379, que ainda está aberto. É um pedido novo? Se for, confirme e eu abro outro. |
| CA-10 · aprovar e depois rejeitar | já existe decisão (aprovar) para esta versão; outra decisão só sobre uma versão nova |
| CA-4 · leitura forjada | antes_trocado: a leitura recebida não é a que o servidor relê agora (anterior) · sem_parecer: a leitura recebida não é a que o servidor relê agora (parecer) · pedido_trocado: a leitura recebida não é a que o servidor relê agora (pedido) · vencida: leitura vencida (mais de 10 minutos): abra a prévia de novo |
