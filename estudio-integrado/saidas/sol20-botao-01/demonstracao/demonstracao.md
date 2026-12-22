# SOL20-BOTAO-01 — demonstração (laboratório)

Pedido: “Joana, alterar o botão Consultar de cinza #6B7280 para azul #1D4ED8 e aumentar sua altura de 40 para 48 px. O campo ao lado continua com 40 px; preservar o texto e os demais elementos.”

- Prévia: rgb(107, 114, 128) 40px → rgb(29, 78, 216) 48px; commit bb562e88622c07a79aef813dea2f7ece62bfdc05; manifesto 495d7b96ce1363114950b564b0b732dcb6d836fdebdb83803fe1d8d4efac77c7
- Decisão: aprovar (ordem ORD-20261222-456FCFFF, PTS simulada 9001); situação final: encerrado
- Tempo no laboratório: 3.3 s até a prévia; 3.4 s no total

## Diário (caminho completo)

1. [etapa 1 · ORQUESTRADOR D8] renato.couto solicitou (PED-20261222-9EF926B2): Joana, alterar o botão Consultar de cinza #6B7280 para azul #1D4ED8 e aumentar sua altura de 40 para 48 px. O campo ao lado continua com 40 px; preservar o texto e os demais elementos.
2. [etapa 2 · SIMULADO] Joana interpretou PED-20261222-9EF926B2: Botão Consultar: cor #1D4ED8 e altura 40→48 px
3. [etapa 2 · ORQUESTRADOR D8] aviso a renato: Entendi: Botão Consultar: cor #1D4ED8 e altura 40→48 px. Vou passar ao Maestro.
4. [etapa 3 · REAL (D1) NO LABORATÓRIO] Maestro: DM-PED-20261222-9EF926B2 pendente
9. [etapa 3 · SIMULADO] ordem emitida: ORD-20261222-F4BA0D79 para D7 — Botão Consultar: cor #1D4ED8 e altura 40→48 px
10. [etapa 4 · SIMULADO] desenvolvedor-7 entregou bb562e8 em entrega/ord-20261222-f4ba0d79
11. [etapa 3 · REAL (D1) NO LABORATÓRIO] Maestro: DM-PED-20261222-9EF926B2 entregue; DM-PED-20261222-9EF926B2-AUD1 pendente
12. [etapa 5 · SIMULADO] ordem emitida: ORD-20261222-456FCFFF para D3 — Auditoria 1 de Botão Consultar: cor #1D4ED8 e altura 40→48 px
13. [etapa 5 · SIMULADO] parecer APROVADO em ORD-20261222-456FCFFF
14. [etapa 3 · REAL (D1) NO LABORATÓRIO] Maestro: DM-PED-20261222-9EF926B2 aprovada_pelo_auditor; DM-PED-20261222-9EF926B2-AUD1 concluida
15. [etapa 6 · SIMULADO] prévia de DM-PED-20261222-9EF926B2 pronta: rgb(107, 114, 128) 40px → rgb(29, 78, 216) 48px (manifesto 495d7b96ce13)
16. [etapa 6 · ORQUESTRADOR D8] aviso a renato: Pronto para a sua decisão: Botão Consultar: cor #1D4ED8 e altura 40→48 px. Prévia do commit bb562e8 aprovado pelo auditor (ORD-20261222-456FCFFF).
17. [etapa 7 · ORQUESTRADOR D8] "APROVO" escrito na conversa não encerra nada: a decisão vale só pela prévia (ordem + commit + prévia)
18. [etapa 7 · ORQUESTRADOR D8] aviso a renato: Para aprovar, use o botão Aprovar da prévia: o texto APROVO sozinho não fica vinculado à ordem e ao commit.
19. [etapa 7 · SIMULADO] Renato decidiu aprovar pela prévia 495d7b96ce13 (ordem ORD-20261222-456FCFFF, commit bb562e8, PTS 9001)
20. [etapa 3 · REAL (D1) NO LABORATÓRIO] Maestro: DM-PED-20261222-9EF926B2 encerrada; DM-PED-20261222-9EF926B2-AUD1 concluida
21. [etapa 7 · REAL (D1) NO LABORATÓRIO] DM-PED-20261222-9EF926B2 encerrada: aprovada pelo auditor e pelo Renato
22. [etapa 7 · ORQUESTRADOR D8] aviso a renato: Concluído: Botão Consultar: cor #1D4ED8 e altura 40→48 px. Nada foi publicado: o merge e a publicação continuam com o Renato.

## Diário (cor errada → correção)

1. [etapa 1 · ORQUESTRADOR D8] renato.couto solicitou (PED-20261222-9EF926B2): Joana, alterar o botão Consultar de cinza #6B7280 para azul #1D4ED8 e aumentar sua altura de 40 para 48 px. O campo ao lado continua com 40 px; preservar o texto e os demais elementos.
2. [etapa 2 · SIMULADO] Joana interpretou PED-20261222-9EF926B2: Botão Consultar: cor #1D4ED8 e altura 40→48 px
3. [etapa 2 · ORQUESTRADOR D8] aviso a renato: Entendi: Botão Consultar: cor #1D4ED8 e altura 40→48 px. Vou passar ao Maestro.
4. [etapa 3 · REAL (D1) NO LABORATÓRIO] Maestro: DM-PED-20261222-9EF926B2 pendente
9. [etapa 3 · SIMULADO] ordem emitida: ORD-20261222-F4BA0D79 para D7 — Botão Consultar: cor #1D4ED8 e altura 40→48 px
10. [etapa 4 · SIMULADO] desenvolvedor-7 entregou d062f63 em entrega/ord-20261222-f4ba0d79
11. [etapa 3 · REAL (D1) NO LABORATÓRIO] Maestro: DM-PED-20261222-9EF926B2 entregue; DM-PED-20261222-9EF926B2-AUD1 pendente
12. [etapa 5 · SIMULADO] ordem emitida: ORD-20261222-456FCFFF para D3 — Auditoria 1 de Botão Consultar: cor #1D4ED8 e altura 40→48 px
13. [etapa 5 · SIMULADO] parecer CORRIGIR em ORD-20261222-456FCFFF
14. [etapa 3 · REAL (D1) NO LABORATÓRIO] Maestro: DM-PED-20261222-9EF926B2 em_correcao; DM-PED-20261222-9EF926B2-AUD1 concluida; DM-PED-20261222-9EF926B2-COR1 pendente
15. [etapa 3 · SIMULADO] ordem emitida: ORD-20261222-6E12E250 para D7 — Correção 1 de Botão Consultar: cor #1D4ED8 e altura 40→48 px
16. [etapa 4 · SIMULADO] desenvolvedor-7 entregou 3602393 em entrega/ord-20261222-6e12e250
17. [etapa 3 · REAL (D1) NO LABORATÓRIO] Maestro: DM-PED-20261222-9EF926B2 entregue; DM-PED-20261222-9EF926B2-AUD1 concluida; DM-PED-20261222-9EF926B2-COR1 concluida; DM-PED-20261222-9EF926B2-AUD2 pendente
18. [etapa 5 · SIMULADO] ordem emitida: ORD-20261222-27281431 para D5 — Auditoria 2 de Botão Consultar: cor #1D4ED8 e altura 40→48 px
19. [etapa 5 · SIMULADO] parecer APROVADO em ORD-20261222-27281431
20. [etapa 3 · REAL (D1) NO LABORATÓRIO] Maestro: DM-PED-20261222-9EF926B2 aprovada_pelo_auditor; DM-PED-20261222-9EF926B2-AUD1 concluida; DM-PED-20261222-9EF926B2-COR1 concluida; DM-PED-20261222-9EF926B2-AUD2 concluida
21. [etapa 6 · SIMULADO] prévia de DM-PED-20261222-9EF926B2 pronta: rgb(107, 114, 128) 40px → rgb(29, 78, 216) 48px (manifesto d4d491de98c4)
22. [etapa 6 · ORQUESTRADOR D8] aviso a renato: Pronto para a sua decisão: Botão Consultar: cor #1D4ED8 e altura 40→48 px. Prévia do commit 3602393 aprovado pelo auditor (ORD-20261222-27281431).
23. [etapa 7 · ORQUESTRADOR D8] "APROVO" escrito na conversa não encerra nada: a decisão vale só pela prévia (ordem + commit + prévia)
24. [etapa 7 · ORQUESTRADOR D8] aviso a renato: Para aprovar, use o botão Aprovar da prévia: o texto APROVO sozinho não fica vinculado à ordem e ao commit.
25. [etapa 7 · SIMULADO] Renato decidiu aprovar pela prévia d4d491de98c4 (ordem ORD-20261222-27281431, commit 3602393, PTS 9001)
26. [etapa 3 · REAL (D1) NO LABORATÓRIO] Maestro: DM-PED-20261222-9EF926B2 encerrada; DM-PED-20261222-9EF926B2-AUD1 concluida; DM-PED-20261222-9EF926B2-COR1 concluida; DM-PED-20261222-9EF926B2-AUD2 concluida
27. [etapa 7 · REAL (D1) NO LABORATÓRIO] DM-PED-20261222-9EF926B2 encerrada: aprovada pelo auditor e pelo Renato
28. [etapa 7 · ORQUESTRADOR D8] aviso a renato: Concluído: Botão Consultar: cor #1D4ED8 e altura 40→48 px. Nada foi publicado: o merge e a publicação continuam com o Renato.
