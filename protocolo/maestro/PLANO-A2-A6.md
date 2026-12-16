# Plano mínimo A2–A6 para autonomia real (proposta para auditoria)

**Ordem `ORD-20261216-NWVPCRKW` · tarefa `TSK-20261213-DEV102` · homologação · autor: D1 (rotina).**
Base: requisitos A1–A6 da nota 139 do D3. O A1 está implementado como referência local em `fila-intervalo.mjs` (ver
`CONTRATO-MAESTRO-1.md` §8.2). Este documento **não autoriza nada**: cada passo abaixo depende da auditoria do D3 e da
autorização expressa do Renato. Custo previsto de todos os passos: US$ 0 (plano atual do Claude Code, GitHub Actions e
Supabase de homologação já existentes).

| # | O que falta | Entrega mínima | Depende de | Prova de pronto |
|---|---|---|---|---|
| A1 (servidor) | levar a fila para a central | migração `pts_hml_v5_11_fila_intervalo.sql` (proposta): tabela `fila_intervalo (ordem pk, liberada_em, estado, resultado)`; em `pts_central`, a recusa por **intervalo** dentro da janela grava a pendência em vez de `_central_impedir` (teto, janela e validade continuam impedimento — C1); a vigia (v5.2) chama a decisão F0–F7 e reivindica com `update … where estado = 'pendente' returning` (uso único transacional) | auditoria D3 da referência JS; autorização do Renato para a migração | testes SQL espelhando `etapa2-correcoes.test.mjs` (A1) com 2 sessões concorrentes; volta testada |
| A2 | ponte com `seq_esperada` obrigatório valendo | merge deste ramo no `main` **junto** com o ajuste do passo 4 de `docs/acionamento/dev1-rotina.md` (ler a tarefa e mandar `seq_esperada` na nota) e o mesmo ajuste nas instruções do D3 | auditoria D3; autorização do Renato (merge e mudança das instruções fixas) | uma nota real com `seq_esperada` certo (201) e uma com seq velho (409 sem escrita) na `TSK-20261213-DEV102` |
| A3 | P0.3 completo no servidor e registro durável no banco | `registrar_evento` passa a conferir também `ordem_estado` e `estado_sha256` da leitura; tabela de eventos MAESTRO com `id` único, `chave_idempotencia` única, cadeia de hash e âncora (= `seq`/`hash` gravados na PTS) | A2; autorização do Renato para a migração | os testes de `registro-duravel` rodando contra o banco de homologação (PG16 local primeiro) |
| A4 | chave do D3 publicada e revogação exercida | `ponte/v2/chaves/<identidade-d3>.json` com `"ativa": false` → liberação; revogação de teste com `revogada_em` e reemissão | o D3 gerar a chave no aparelho do Renato; autorização do Renato | parecer assinado aceito; depois da revogação, parecer novo recusado (M5) e histórico íntegro |
| A5 | E2-09/E2-10 fechados | feito neste ramo (plano sem `para`, confirmação ≤ 1 h e de uso único); falta levar o registro de usadas para o banco junto com A3 | auditoria D3 | reconferência do D3 + mesma prova no banco |
| A6 | prova E2E real numa janela | uma janela diurna curta: D1 conclui → central (com A1) aciona o D3 sem humano → parecer e fases → Joana monta o plano → **1** confirmação do Renato → ponte grava com `seq_esperada`; 0 outras intervenções; US$ 0 | A1–A5; janela aberta pelo Renato | linha do tempo com horários e ids reais (ordens, pedidos da ponte, seqs da PTS) e contagem de intervenções humanas = 1 |

**Ordem sugerida (atualizada pela nota 141: R-01 corrigido antes do A2 — ver `PACOTE-A2.md` e `PLANO-HML-A1-A3.md`):** A2 → A1 (servidor) → A4 → A3/A5 → A6. A2 é o único que não exige migração; A1 sozinho já fecha o resíduo
C2/J-08 (D3 barrado por intervalo sem nova tentativa).

**Fora deste plano:** Fase B, D2 (continua desligado; ativação segue `CONTRATO-D2-MINIMO.md` e agora exige a assinatura do E2-06),
produção, MR/CPE, publicação de páginas e qualquer despesa.
