# Joana integral v1.5: compatível com o D4 v5.5 (375f6f1) e com o canal v4 em uso

D1, 21/12/2026, TSK-20261221-EPWFC3.

- **Base:** v1.4 `a34eacb`, que está no ar no TST e foi preservada.
- **Situação:** ramo isolado. Nada foi implantado nem mesclado, sem despesa.

## O que muda

| Item | Mudança | Onde |
|---|---|---|
| 1. `anexos_mensagens` | **Anexos por mensagem.** Com a tabela do D4 v5.5, o mesmo print reenviado vale para a mensagem nova. Sem ela (v4), vale `anexos.seq_evento`, como hoje. A conferência é feita **em cada chamada**, então o D4 v5.5 pode entrar antes ou depois desta versão. | `joana_memoria._anexos_da_mensagem` e a consulta de imagens |
| 2. Resposta por mensagem | **Fonte por canal.** No v5.5, a fonte é a caixa do D4 (`estudio_joana.mensagem_respondida`). No v4, continua a regra da v1.3. A resposta ligada à mensagem (responde_a ou idem `jin-`) vale nos dois. | `joana_memoria._respondida` |
| 3. Autenticação | **Sem mudança de código.** No v5.5 a integral responde **sem login MCP**: a porta aceita pela trava dela. Os testes abaixo conferem os casos de recusa. | testes |
| 4. N-1 | **Imagem de antes da ciência não sai.** Vale para imagem de mensagem anterior à ciência ativa (a mais antiga das ativas), nem na própria mensagem nem pela continuidade, e inclui o intervalo entre uma revogação e a nova assinatura. Nesses casos o banco não devolve o caminho, e a Joana recebe uma nota de que não recebeu a imagem. | consulta de imagens e `imagens.mjs` |
| 4. N-2 | **Anúncio de imagem nova sem anexo não reaproveita a anterior.** Exemplos: "segue o print", "novo print", "em anexo", "acabei de anexar". A Joana é avisada de que nenhuma imagem nova chegou. Quando a continuidade vale, a imagem anterior vai com o número da mensagem e o aviso "não é nova". | `imagens.mjs` (`pedeImagemNova`) |
| v0.2 | **Contagem por mensagem.** A mensagem enviada ao ChatGPT conta os anexos dela (achado do D4 para o D1). | `public.prova_eventos` (troca de 1 trecho, conferida) |

## Testes

Todos rodam em Postgres 16 descartável, com dados e prints fictícios.

**Bancos usados:**
- **v4:** réplica do HML de hoje, com v1.1 → v1.5.
- **v55:** D4 v5.5 com a integral v1 → v1.5.
- **v55ordem:** o mesmo, com o D4 v5.5 reaplicado depois.

| Suíte | v4 | v55 | v55ordem |
|---|---|---|---|
| `v15.test.mjs`: N-1, N-2, mesmo print no mesmo protocolo e em protocolos diferentes, compatibilidade | 9/9 | 9/9 | 9/9 |
| `cenarios-v15.test.mjs`: simultâneas, fora de ordem, recuperação, queda entre responder e concluir, mensagem chegando durante a resposta, autenticação, duplicidade com o ChatGPT | 11/11 | 14/14 | 14/14 |
| `v14-com-v15.test.mjs`: suíte da v1.4 com o código e o SQL da v1.5 | 14/14 | | |
| Mutações (8: N-1 banco/função, N-2, detector, aviso "não é nova", `anexos_mensagens`, caixa, v0.2) | | 8/8 pegas | |

**Velocidade:** a consulta de imagens leva cerca de 1,6 ms (mediana), contra 1,5 ms na v1.4. O resto do caminho não mudou.

**Reversão:** `joana_integral_v1_5_d4v55_volta.sql` devolve as funções da v1.4 **byte a byte**, ACL incluída, conferido pelo md5 no laboratório. A função v1.4 funciona com o SQL da v1.5, e a função v1.5 funciona com o SQL da v1.4 (teste de ordem).

**Conferência só leitura no HML (22:5x):**
- o trecho da v0.2 está igual ao conferido;
- a consulta de imagens é a v1.4;
- `anexos_mensagens` e `mensagem_respondida` ainda não existem (o canal continua v4).

## Comportamentos que dependem do canal

**1. Mesmo print reenviado no mesmo pedido**
- **No v4:** a 2ª mensagem não tem vínculo (limite do D4 v4, A-3/I-10). A imagem só volta como "de mensagem anterior", marcada e nunca como nova. Se a pessoa anunciar o reenvio, a Joana diz que não recebeu.
- **No v5.5:** a imagem é da mensagem.

**2. Respostas fora de ordem (desenho do D4 v5.5)**
- **O que acontece:** a resposta com `responde_a` cobre o fio **até** aquela mensagem. Se a 2ª for respondida antes da 1ª, a 1ª fica "respondida" pela resposta da 2ª.
- **O que se garante:** nenhuma resposta duplicada e nada volta ao ChatGPT. A resposta da 2ª foi escrita com a 1ª no contexto.
- **No v4:** cada mensagem recebe a sua resposta.
- **Se quiserem uma resposta por mensagem também no v5.5:** é a C-3c (proposta ao D4 em `v13/propostas-d4`).

**3. Resposta sem vínculo pelo ChatGPT, no v5.5:** cobre o que chegou até a hora de origem dela (desenho do D4).

## Ordem de implantação, quando autorizada

1. SQL v1.5.
2. Função v1.5.

A ordem inversa também é segura, mas a N-1 só vale depois do SQL. O D4 v5.5 pode vir antes ou depois.
