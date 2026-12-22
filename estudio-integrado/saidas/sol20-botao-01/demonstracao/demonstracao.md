# SOL20-BOTAO-01 — demonstração (laboratório)

Pedido: “Joana, alterar o botão Consultar de cinza para azul #1D4ED8 e aumentar sua altura de 40 para 48 px.”

- Prévia: rgb(156, 163, 175) 40px → rgb(29, 78, 216) 48px; commit e637718f7d8736b85006fcdbc349a24c552e39bb; manifesto d6ef607052c0f15c045da428320abdc44a2f83c392feaa1c3d849ed3ec987130
- Decisão: aprovar (ordem ORD-20261222-456FCFFF, PTS simulada 9001); situação final: encerrado
- Tempo no laboratório: 3.6 s até a prévia; 3.6 s no total

## Diário (caminho completo)

1. [etapa 1 · ORQUESTRADOR D8] renato.couto solicitou (PED-20261222-9EF926B2): Joana, alterar o botão Consultar de cinza para azul #1D4ED8 e aumentar sua altura de 40 para 48 px.
2. [etapa 2 · SIMULADO] Joana interpretou PED-20261222-9EF926B2: Botão Consultar: cor #1D4ED8 e altura 40→48 px
3. [etapa 2 · ORQUESTRADOR D8] aviso a renato: Entendi: Botão Consultar: cor #1D4ED8 e altura 40→48 px. Vou passar ao Maestro.
4. [etapa 3 · REAL (D1) NO LABORATÓRIO] Maestro: DM-PED-20261222-9EF926B2 pendente
9. [etapa 3 · SIMULADO] ordem emitida: ORD-20261222-F4BA0D79 para D7 — Botão Consultar: cor #1D4ED8 e altura 40→48 px
10. [etapa 4 · SIMULADO] desenvolvedor-7 entregou e637718 em entrega/ord-20261222-f4ba0d79
11. [etapa 3 · REAL (D1) NO LABORATÓRIO] Maestro: DM-PED-20261222-9EF926B2 entregue; DM-PED-20261222-9EF926B2-AUD1 pendente
12. [etapa 5 · SIMULADO] ordem emitida: ORD-20261222-456FCFFF para D3 — Auditoria 1 de Botão Consultar: cor #1D4ED8 e altura 40→48 px
13. [etapa 5 · SIMULADO] parecer APROVADO em ORD-20261222-456FCFFF
14. [etapa 3 · REAL (D1) NO LABORATÓRIO] Maestro: DM-PED-20261222-9EF926B2 aprovada_pelo_auditor; DM-PED-20261222-9EF926B2-AUD1 concluida
15. [etapa 6 · SIMULADO] prévia de DM-PED-20261222-9EF926B2 pronta: rgb(156, 163, 175) 40px → rgb(29, 78, 216) 48px (manifesto d6ef607052c0)
16. [etapa 6 · ORQUESTRADOR D8] aviso a renato: Pronto para a sua decisão: Botão Consultar: cor #1D4ED8 e altura 40→48 px. Prévia do commit e637718 aprovado pelo auditor (ORD-20261222-456FCFFF).
17. [etapa 7 · ORQUESTRADOR D8] "APROVO" escrito na conversa não encerra nada: a decisão vale só pela prévia (ordem + commit + prévia)
18. [etapa 7 · ORQUESTRADOR D8] aviso a renato: Para aprovar, use o botão Aprovar da prévia: o texto APROVO sozinho não fica vinculado à ordem e ao commit.
19. [etapa 7 · SIMULADO] Renato decidiu aprovar pela prévia d6ef607052c0 (ordem ORD-20261222-456FCFFF, commit e637718, PTS 9001)
20. [etapa 3 · REAL (D1) NO LABORATÓRIO] Maestro: DM-PED-20261222-9EF926B2 encerrada; DM-PED-20261222-9EF926B2-AUD1 concluida
21. [etapa 7 · REAL (D1) NO LABORATÓRIO] DM-PED-20261222-9EF926B2 encerrada: aprovada pelo auditor e pelo Renato
22. [etapa 7 · ORQUESTRADOR D8] aviso a renato: Concluído: Botão Consultar: cor #1D4ED8 e altura 40→48 px. Nada foi publicado: o merge e a publicação continuam com o Renato.

## Diário (cor errada → correção)

1. [etapa 1 · ORQUESTRADOR D8] renato.couto solicitou (PED-20261222-9EF926B2): Joana, alterar o botão Consultar de cinza para azul #1D4ED8 e aumentar sua altura de 40 para 48 px.
2. [etapa 2 · SIMULADO] Joana interpretou PED-20261222-9EF926B2: Botão Consultar: cor #1D4ED8 e altura 40→48 px
3. [etapa 2 · ORQUESTRADOR D8] aviso a renato: Entendi: Botão Consultar: cor #1D4ED8 e altura 40→48 px. Vou passar ao Maestro.
4. [etapa 3 · REAL (D1) NO LABORATÓRIO] Maestro: DM-PED-20261222-9EF926B2 pendente
9. [etapa 3 · SIMULADO] ordem emitida: ORD-20261222-F4BA0D79 para D7 — Botão Consultar: cor #1D4ED8 e altura 40→48 px
10. [etapa 4 · SIMULADO] desenvolvedor-7 entregou 8912afc em entrega/ord-20261222-f4ba0d79
11. [etapa 3 · REAL (D1) NO LABORATÓRIO] Maestro: DM-PED-20261222-9EF926B2 entregue; DM-PED-20261222-9EF926B2-AUD1 pendente
12. [etapa 5 · SIMULADO] ordem emitida: ORD-20261222-456FCFFF para D3 — Auditoria 1 de Botão Consultar: cor #1D4ED8 e altura 40→48 px
13. [etapa 5 · SIMULADO] parecer CORRIGIR em ORD-20261222-456FCFFF
14. [etapa 3 · REAL (D1) NO LABORATÓRIO] Maestro: DM-PED-20261222-9EF926B2 em_correcao; DM-PED-20261222-9EF926B2-AUD1 concluida; DM-PED-20261222-9EF926B2-COR1 pendente
15. [etapa 3 · SIMULADO] ordem emitida: ORD-20261222-6E12E250 para D7 — Correção 1 de Botão Consultar: cor #1D4ED8 e altura 40→48 px
16. [etapa 4 · SIMULADO] desenvolvedor-7 entregou d408d75 em entrega/ord-20261222-6e12e250
17. [etapa 3 · REAL (D1) NO LABORATÓRIO] Maestro: DM-PED-20261222-9EF926B2 entregue; DM-PED-20261222-9EF926B2-AUD1 concluida; DM-PED-20261222-9EF926B2-COR1 concluida; DM-PED-20261222-9EF926B2-AUD2 pendente
18. [etapa 5 · SIMULADO] ordem emitida: ORD-20261222-27281431 para D5 — Auditoria 2 de Botão Consultar: cor #1D4ED8 e altura 40→48 px
19. [etapa 5 · SIMULADO] parecer APROVADO em ORD-20261222-27281431
20. [etapa 3 · REAL (D1) NO LABORATÓRIO] Maestro: DM-PED-20261222-9EF926B2 aprovada_pelo_auditor; DM-PED-20261222-9EF926B2-AUD1 concluida; DM-PED-20261222-9EF926B2-COR1 concluida; DM-PED-20261222-9EF926B2-AUD2 concluida
21. [etapa 6 · SIMULADO] prévia de DM-PED-20261222-9EF926B2 pronta: rgb(156, 163, 175) 40px → rgb(29, 78, 216) 48px (manifesto 0a8efeaaf0c7)
22. [etapa 6 · ORQUESTRADOR D8] aviso a renato: Pronto para a sua decisão: Botão Consultar: cor #1D4ED8 e altura 40→48 px. Prévia do commit d408d75 aprovado pelo auditor (ORD-20261222-27281431).
23. [etapa 7 · ORQUESTRADOR D8] "APROVO" escrito na conversa não encerra nada: a decisão vale só pela prévia (ordem + commit + prévia)
24. [etapa 7 · ORQUESTRADOR D8] aviso a renato: Para aprovar, use o botão Aprovar da prévia: o texto APROVO sozinho não fica vinculado à ordem e ao commit.
25. [etapa 7 · SIMULADO] Renato decidiu aprovar pela prévia 0a8efeaaf0c7 (ordem ORD-20261222-27281431, commit d408d75, PTS 9001)
26. [etapa 3 · REAL (D1) NO LABORATÓRIO] Maestro: DM-PED-20261222-9EF926B2 encerrada; DM-PED-20261222-9EF926B2-AUD1 concluida; DM-PED-20261222-9EF926B2-COR1 concluida; DM-PED-20261222-9EF926B2-AUD2 concluida
27. [etapa 7 · REAL (D1) NO LABORATÓRIO] DM-PED-20261222-9EF926B2 encerrada: aprovada pelo auditor e pelo Renato
28. [etapa 7 · ORQUESTRADOR D8] aviso a renato: Concluído: Botão Consultar: cor #1D4ED8 e altura 40→48 px. Nada foi publicado: o merge e a publicação continuam com o Renato.
