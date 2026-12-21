# Joana integral v1.3: versão consolidada da TSK-20261221-EPWFC3

D1, 21/12/2026. Junta a v1.1 (trava e recuperação), a v1.2 (prints e imagens) e as correções do D8 (`dbdacd9`).

**Proposta testada em laboratório. Nada foi implantado nem mesclado; nenhuma credencial foi criada; sem despesa.**

## O que entra

| Item | Correção | Onde |
|---|---|---|
| **C-1** | A porta `responder` recebe `responde_a = seq` da mensagem e, quando configurado, `login_mcp`, o login técnico de papel `joana` (D4 v5.1+). A chave `login_mcp` entra **vazia**. Resposta `200 ja_respondida` (o ChatGPT respondeu antes) não grava nada e conclui a chamada. | `funcao/nucleo.mjs` (diff do D8, aplicado), `funcao/atender.mjs`, trava (SQL) |
| **C-3** | "Respondida" passa a valer **por mensagem**: (a) `dados.responde_a` (D4 v5.2+); (b) idem determinístico da integral na `fonte`, o que funciona **também no D4 v4 de hoje**; (c) resposta antiga sem vínculo vale só para a última mensagem antes dela. A regra vale na trava, na recuperação, na devolução e no 409 do `contexto`. | `joana_integral_v1_3_d4.sql` |
| **C-6** | `EXECUTE` explícito ao `service_role` na trava, na recuperação, nas imagens e na `joana_integral`. | idem |
| **C-2** | Já resolvida na v1.2: a imagem vai como `input_image`, em data URL, e não por URL assinada; com ciência e SHA-256 conferidos. | `funcao/imagens.mjs` (sem mudança) |

## Testes

Os cenários são os do D8, com a função falando sempre como `service_role`. Foram rodados em quatro bancos:

| Banco | Resultado |
|---|---|
| **v4**: réplica do HML de hoje (contrato `estudio_joana/4` + implantação conferida) | **9/9** |
| **v54**: D4 v5.4 `c7ad67c` como está | **11/11** (os testes conferem os defeitos do D4) |
| **v54c3b**: v5.4 + C-3b do D8 | **11/11** (idem) |
| **v54c3c**: v5.4 + C-3c (proposta deste ramo) | **11/11** (por mensagem de ponta a ponta) |

**Cenários cobertos:**
- C-6 e C-1, com e sem login;
- duas mensagens seguidas;
- respostas **fora de ordem**;
- **simultâneas** (duas seguidas, a 1ª chamada duas vezes e outra pessoa ao mesmo tempo);
- **recuperação** depois de queda;
- queda **entre a resposta e o concluir**;
- resposta antiga sem vínculo;
- a Joana do ChatGPT respondendo antes;
- texto → imagem → texto no mesmo protocolo.

**Outras verificações:**
- **Mutações 8/8** pegas.
- **Regressão:** as suítes v1.1 e v1.2 com a função v1.3 deram 10/10 e 10/10.
- **Volta:** a v1.3 volta byte a byte (`saidas/saida-volta.txt`).
- **Banco nas duas ordens:** o D4 v5.4 também reaplica por cima da v1.3.

## Compatibilidade com o que está em uso (HML, conferido só por leitura)

O canal está no `estudio_joana/4`. A Joana integral está na v1.1 ligada no TST, sem a v1.2, com US$ 0,003 gastos.

- As âncoras que a v1.3 troca existem.
- O `service_role` já tem EXECUTE pelo padrão do Supabase; a v1.3 deixa a concessão explícita.
- Com o `login_mcp` vazio, a v1.3 responde pela porta v4 como hoje. O `responde_a` é ignorado pelo v4, e a ligação por mensagem vale pelo idem.
- **Ordem de aplicação:** SQL v1.2 → SQL v1.3 → função v1.3. A v1.3 também aplica sobre a v1.1 sozinha.

## Pendências de integração com o D4

1. **C-3c (nova, proposta do D1).** A C-3b do D8 só impede que a resposta da 1ª feche a 2ª.
   - A resposta da **2ª ainda fecha a 1ª** no recebimento do v5.4, que fecha as pendentes anteriores.
   - Resultado: com respostas fora de ordem, mensagens simultâneas ou a recuperação da 1ª, a 1ª fica sem resposta. Isso está provado em `ALVO=v54c3b`.
   - Correção: a resposta com `responde_a` fecha **só a sua mensagem**. A resposta sem vínculo continua fechando o fio. Está em `propostas-d4/C3c-…sql` (com volta) e substitui a C-3b.
2. **C-4.** A caixa do ChatGPT deve pular o que `joana_memoria._integral_cuida()` cobre. Sem isso, com C-1, C-3 e C-3c, só uma resposta entra, mas as duas Joanas trabalham.
3. **Login técnico de papel `joana` para a função.** É decisão do D4 e do Renato. Sem ele, o D4 v5.x recusa (403) toda resposta da integral; o teste com login vazio prova isso. Depois de criado, o login entra em `joana_memoria.config.login_mcp`.
4. **Anexo por mensagem.** Já registrado na v1.2 (I-10): o mesmo print reenviado no mesmo pedido não fica ligado à mensagem nova.
5. **Projeção do `responde_a` na resposta** (`_para_tela`), para a tela parear mensagem e resposta (C-5, do D5 e do D7).
